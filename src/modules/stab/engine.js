// Four-voice chord synth (saw stack, FM, pulse) with arpeggiator and its own chorus.
// Pattern: { n:[16] root midi | 0 rest | -1 tie }.
export default { type:'stab', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const CHORDS = [[0],[0,12],[0,7],[0,7,12],[0,3,7],[0,4,7],[0,5,7],[0,3,7,10],[0,3,10,14]];
  function Stab(){
    const V = [0,1,2,3].map(() => ({ f:0, pa:0, pb:0, pm:0, on:false, amp:0, fl:SVF() }));
    let fenv = 0, cnt = 0, eng = 0, det = .4, cut = .45, envA = .5, fdec = .99, atk = .01, rel = .999, fm = .4, ratio = 2;
    let arp = 0, arpr = 1, arpOn = false, notes = [], ai = -1, adir = 1, at = 0, cho = 0, cph = 0;
    const CB = 2048, cb = new Float32Array(CB); let cw = 0;
    const tap = d => { let r = cw - d; if (r < 0) r += CB; const i = r | 0, i2 = (i+1) & (CB-1); return cb[i] + (cb[i2]-cb[i])*(r-i); };
    return {
      sync(){ eng = P('eng',0); det = P('det',.4); cut = P('cut',.45); envA = P('env',.5); fdec = tc(0.03 + Math.pow(P('fdec',.35),2)*1.2);
        atk = 1/((0.001 + Math.pow(P('att',0),2)*0.6)*sr); rel = tc(0.02 + Math.pow(P('rel',.3),2)*1.8); fm = P('fm',.4); ratio = P('ratio',2);
        arp = P('arp',0); arpr = P('arpr',1); cho = P('chorus',0); },
      on(root, shape){ const iv = CHORDS[shape] || CHORDS[0]; fenv = 1;
        if (arp){ notes = iv.map(i => root + i).concat(iv.map(i => root + i + 12)); arpOn = true; ai = arp === 2 ? notes.length : -1; adir = 1; at = 0; for (let i=1; i<4; i++) V[i].on = false; return; }
        arpOn = false; V.forEach((v,i) => { if (i < iv.length){ v.f = mtof(root + iv[i]); v.on = true; } else v.on = false; }); },
      off(){ arpOn = false; for (const v of V) v.on = false; },
      tick(){
        if (arpOn && --at <= 0){ at = io.stepLen()/arpr; const n = notes.length;
          if (arp === 1) ai = (ai + 1) % n; else if (arp === 2) ai = (ai - 1 + n) % n;
          else if (arp === 3){ ai += adir; if (ai >= n){ ai = n - 2; adir = -1; } if (ai < 0){ ai = 1; adir = 1; } ai = Math.max(0, Math.min(n-1, ai)); }
          else ai = Math.floor((rnd()*0.5 + 0.5)*n) % n;
          V[0].f = mtof(notes[ai]); V[0].on = true; V[0].amp *= 0.4; fenv = 1; }
        fenv *= fdec; const upd = (cnt++ & 31) === 0; let o = 0;
        for (const v of V){
          v.amp = v.on ? Math.min(1, v.amp + atk) : v.amp*rel; if (v.amp < 1e-5) continue;
          if (upd) v.fl.set(Math.min(sr*0.42, 60*Math.pow(2, cut*8 + fenv*envA*4.5)), 1.1);
          let x;
          if (eng === 1){ v.pm += v.f*ratio/sr; if (v.pm >= 1) v.pm -= 1; v.pa += v.f/sr; if (v.pa >= 1) v.pa -= 1;
            x = Math.sin(TAU*v.pa + Math.sin(TAU*v.pm)*fm*6*(0.25 + 0.75*fenv)); }
          else { const da = v.f*(1 - det*0.007)/sr, db = v.f*(1 + det*0.007)/sr; v.pa += da; v.pb += db; if (v.pa >= 1) v.pa -= 1; if (v.pb >= 1) v.pb -= 1;
            if (eng === 2) x = ((v.pa < 0.35 + 0.15*fenv ? 1 : -1) + (v.pb < .5 ? 1 : -1))*0.5;
            else x = (2*v.pa - 1 - blep(v.pa,da) + 2*v.pb - 1 - blep(v.pb,db))*0.5; }
          v.fl.run(x); o += (eng === 1 ? x : v.fl.lp)*v.amp;
        }
        o *= arpOn ? 1.6 : 0.5;
        cb[cw] = o; cw = (cw + 1) & (CB-1);
        if (cho > 0.01){ cph += TAU*0.5/sr; if (cph > TAU) cph -= TAU; const b = 0.006*sr, dd = 0.0025*sr;
          o = o*(1 - cho*0.35) + (tap(b + dd*Math.sin(cph)) + tap(b + dd*Math.sin(cph + 2.1)))*0.5*cho; }
        return o;
      }
    };
  }

  const s = Stab();
  let gate = 0, aud = 0;
  const gateFor = (arr, st, len, frac) => arr[(st + 1) & 15] === -1 ? 1e12 : len*frac;
  return {
    sync: s.sync,
    step(q, st, sd){ const n = q.n[st], frac = 0.1 + P('gate', .35)*0.88;
      if (n > 0){ s.on(n, P('chord', 3)); gate = gateFor(q.n, st, sd, frac); } else if (n === -1) gate = gateFor(q.n, st, sd, frac); else s.off(); },
    tick(){ if (gate > 0 && --gate <= 0) s.off(); if (aud > 0 && --aud <= 0 && !io.playing()) s.off(); return s.tick(); },
    msg(m){ if (m.t === 'chord'){ s.on(m.midi, P('chord', 3)); aud = sr*0.4; } },
    stop(){ gate = 0; s.off(); }, clear(){ s.off(); }
  };
}};
