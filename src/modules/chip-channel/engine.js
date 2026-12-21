// One NES-style channel: pulse duties or the stepped triangle, with 60 Hz arpeggios, volume envelopes and vibrato.
// Pattern { n:[16] midi | 0 release | -1 hold }. With Glide on, a held note slides into the next.
export default { type:'chip-channel', create(D, P, io){
  const { sr, mtof } = D;
  const FRAME = sr/60;   // the 60 Hz tick old consoles stepped their envelopes and arpeggios on
  const ARPS = [[0],[0,4,7],[0,3,7],[0,12],[0,7,12],[0,5,7],[0,3,6]];
  const DUTY = [0.125, 0.25, 0.5];
  let note = 60, cur = 60, on = false, vol = 0, ph = 0, fc = 0, frames = 0, ai = 0, rel = false;
  let wave = 1, arp = 0, aspd = 1, dec = 4, sus = 8, vibD = 0, glide = 0, pwm = 0, dutyI = 0, aud = 0;
  const ch = {
    on(m, leg){ note = m; if (glide < 0.02 || !on) cur = m; on = true; rel = false; if (!leg){ vol = 15; frames = 0; ai = 0; } },
    off(){ rel = true; },
    kill(){ on = false; vol = 0; },
    tick(){
      if (!on) return 0;
      if (++fc >= FRAME){ fc = 0; frames++;
        if (frames % aspd === 0) ai++;
        if (rel){ vol = Math.max(0, vol - 3); if (vol === 0) on = false; }
        else if (frames % dec === 0 && vol > sus) vol--;
        if (glide >= 0.02){ const st = 0.15 + (1 - glide)*2; cur += Math.sign(note - cur)*Math.min(Math.abs(note - cur), st); }
        if (pwm > 0.02 && frames % Math.max(1, Math.round(9 - pwm*8)) === 0) dutyI = (dutyI + 1) % 3;
      }
      const A = ARPS[arp] || ARPS[0], off = A[ai % A.length];
      const vib = frames > 14 ? vibD*0.6*Math.sin(frames*0.55) : 0;
      const f = mtof(cur + off + vib); ph += f/sr; if (ph >= 1) ph -= 1;
      let s;
      if (wave === 3){ const i = Math.floor(ph*32); s = ((i < 16 ? i : 31 - i)/7.5 - 1); return s*0.5*(vol > 0 ? 1 : 0); }
      const duty = pwm > 0.02 ? DUTY[dutyI] : DUTY[wave] || 0.25;
      s = ph < duty ? 1 : -1;
      return s*(vol/15)*0.4;
    }
  };
  return {
    sync(){ wave = P('wave',1); arp = P('arp',0); aspd = P('aspd',1); dec = Math.round(1 + P('dec',.3)*12); sus = Math.round(P('sus',.5)*15);
      vibD = P('vib',.2); glide = P('glide',0); pwm = P('pwm',0); },
    step(q, st){ const v = q.n[st]; if (v > 0) ch.on(v, q.n[(st + 15) & 15] !== 0 && P('glide', 0) >= .02); else if (v === 0) ch.off(); },
    tick(){ if (aud > 0 && !io.playing() && --aud <= 0) ch.off(); return ch.tick(); },
    msg(m){ if (m.t === 'note'){ ch.on(m.midi, false); aud = sr*0.5; } },
    stop(){ ch.kill(); }, clear(){ ch.off(); }
  };
}};
