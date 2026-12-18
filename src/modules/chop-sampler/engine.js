// Chop-and-screw sampler: a phrase or tape cut into 16 slices. Each step can jump to a slice,
// with a move: 1 stutter, 2 reverse, 3 tape stop, 4 gate off. Pattern { s:[16] slice | -1, f:[16] move }.
export default { type:'chop-sampler', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const urnd = () => rnd()*0.5 + 0.5;
  const stepLen = io.stepLen;
  function Drag(){
    let buf = null, len = 1, pos = 0, rate = .8, act = false, fade = 1, rev = false, stut = false, sStart = 0, sLen = 1, stopping = false, stopS = 1, stopInc = 0, gate = 1, gt = 1, wph = 0, aud = 0;
    let grit = 0, wob = .2, ci = 0, ch = 0; const lp = SVF(), hp = SVF(); hp.set(35, .7);
    return {
      load(d){ buf = d; len = d.length; pos = 0; },
      active(on){ act = on; },
      sync(){ rate = Math.pow(2, (P('screw',.5) - .75)*16/12); wob = P('wob',.25); grit = P('grit',.15); lp.set(300*Math.pow(2, P('tone',.7)*6), .75); },
      step(slice, fx, sl, preview){
        if (!buf) return;
        if (preview) aud = sl*2;
        gt = fx === 4 ? 0 : 1;
        if (slice >= 0){ pos = slice*len/16; fade = 0; }
        rev = fx === 2; stopping = fx === 3; stopS = 1; stopInc = 1/sl;
        stut = fx === 1; if (stut){ sStart = pos; sLen = Math.max(64, sl/[2,4,3][P('stut',0)]*rate); }
      },
      tick(){
        if (!buf || (!act && aud <= 0)) return 0; if (aud > 0) aud--;
        wph += 0.55/sr; if (wph >= 1) wph -= 1;
        let r = rate*(rev ? -1 : 1)*(1 + wob*0.012*Math.sin(TAU*wph));
        if (stopping){ stopS = Math.max(0, stopS - stopInc); r *= stopS*stopS; }
        pos += r;
        if (stut){ if (r > 0 && pos >= sStart + sLen) pos = sStart; if (r < 0 && pos <= sStart - sLen) pos = sStart; }
        while (pos >= len) pos -= len; while (pos < 0) pos += len;
        const i = pos | 0, i2 = i + 1 >= len ? 0 : i + 1; let y = buf[i] + (buf[i2] - buf[i])*(pos - i);
        fade = Math.min(1, fade + 1/(0.003*sr)); gate += (gt - gate)*0.01;
        if (grit > 0.01){ const hold = 1 + Math.floor(grit*grit*10), q = Math.pow(2, 13 - grit*8); if (++ci >= hold){ ci = 0; ch = Math.round(y*q)/q; } y = ch; }
        lp.run(y); hp.run(lp.lp); return hp.hp*fade*gate*1.2;
      }
    };
  }

  const d = Drag(); let has = false;
  return {
    sync(){ d.active(io.playing() && has); d.sync(); },
    pattern(q){ has = !!q; },
    step(q, st, sd){ d.step(q.s[st], q.f[st], sd); },
    tick: d.tick,
    msg(m){ if (m.t === 'buf') d.load(m.data); else if (m.t === 'slice'){ d.sync(); d.step(m.v, 0, io.stepLen()*2, true); } },
    clear(){ has = false; d.active(false); }
  };
}};
