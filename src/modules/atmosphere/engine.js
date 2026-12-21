// Atmosphere: a texture (cave drips, wind, night forest, fire, rain, thunderstorm, crypt) that plays while this track
// has a pattern and the transport runs, plus eight slices of a loaded tape — or, with no tape, a ghostly formant moan.
// Pattern { v:[16] 0 nothing | 1..8 slice }.
export default { type:'atmosphere', create(D, P, io){
  const { sr, PI, TAU, mtof, rnd, SVF } = D;
  const urnd = () => rnd()*0.5 + 0.5;
  let tex = 0, lvl = .5, motion = .4, act = false, fade = 0, ph1 = 0, ph2 = 0, gust = 0, gustT = 0, crk = 0, cnt = 0, evT = 0, has = false;
  const f1 = SVF(), f2 = SVF(), f3 = SVF(), tone = SVF();
  const drop = { t:9, f:0, ph:0, a:0 }, cr = { ph:0, t:0, on:0, a:0 }, frog = { t:9, ph:0, f:0, a:0 }, th = { a:0 };
  let buf = null, tpos = 0, tstart = 0, tend = 0, tact = false, tfade = 0, rate = 1, rev = false, lenF = 1;
  const moan = { t:9, dur:1, f0:200, ph:0 }; const mf = [SVF(),SVF()];
  function slice(i){
    if (buf){ const sl = buf.length/8; tstart = i*sl; tend = tstart + sl*lenF; tpos = rev ? tend - 1 : tstart; tact = true; tfade = 0; return; }
    moan.t = 0; moan.dur = (0.8 + urnd()*1.2)*lenF; moan.f0 = mtof(43 + [0,3,5,7,10,12,15,17][i % 8]);
  }
  function tick(){
    let y = 0; const nz = rnd();
    fade += ((act && tex > 0 ? 1 : 0) - fade)*0.00008;
    if (fade > 1e-4){
      const mr = 0.03 + motion*0.4; ph1 += mr/sr; if (ph1 >= 1) ph1 -= 1; ph2 += mr*0.37/sr; if (ph2 >= 1) ph2 -= 1;
      if (--gustT <= 0){ gustT = sr*(0.3 + urnd()*1.5); gust = urnd(); } crk += (gust - crk)*0.00005;
      const upd = (cnt++ & 31) === 0; let t = 0;
      if (tex === 1 || tex === 7){ // cave drips (and crypt)
        if (--evT <= 0){ evT = sr*(0.3 + urnd()*2.5)/(0.4 + motion); drop.t = 0; drop.f = 900 + urnd()*1800; drop.a = 0.45 + urnd()*0.6; }
        if (drop.t < 0.25){ drop.t += 1/sr; const f = drop.f*(1 + 1.8*Math.min(1, drop.t/0.012)); drop.ph += f/sr; if (drop.ph >= 1) drop.ph -= 1; t += Math.sin(TAU*drop.ph)*drop.a*Math.exp(-drop.t/0.045); }
        if (upd) f1.set(90, 0.7); f1.run(nz); t += f1.lp*0.5*(0.6 + 0.4*Math.sin(TAU*ph2));
        if (tex === 7){ if (urnd() > 0.99997) th.a = 0.5 + urnd()*0.4; if (th.a > 1e-3){ let j = 0; f2.set(3200, 8); f2.run(nz); f3.set(5100, 8); f3.run(nz); j = f2.bp + f3.bp; t += j*th.a*(0.5 + 0.5*Math.sin(TAU*ph1*400)); th.a *= 0.99985; } }
      } else if (tex === 2){ if (upd) f1.set(250 + 1100*(0.5 + 0.5*Math.sin(TAU*ph1))*(0.4 + crk), 2.5 + motion*3); f1.run(nz); t = f1.bp*(0.5 + crk)*1.6; }
      else if (tex === 3){ // night forest: crickets and frogs
        cr.ph += 4300/sr; if (cr.ph >= 1) cr.ph -= 1; cr.t += 1/sr; const chirp = (Math.sin(TAU*cr.t*3.1) > 0.3 ? 1 : 0)*(0.5 + 0.5*Math.sin(TAU*cr.t*42) > 0.2 ? 1 : 0);
        cr.a += (chirp - cr.a)*0.01; t += Math.sin(TAU*cr.ph)*cr.a*0.16;
        if (--evT <= 0){ evT = sr*(0.8 + urnd()*3)/(0.4 + motion); frog.t = 0; frog.f = 320 + urnd()*260; frog.a = 0.25 + urnd()*0.25; }
        if (frog.t < 0.3){ frog.t += 1/sr; frog.ph += 28/sr; if (frog.ph >= 1) frog.ph -= 1; if (upd) f2.set(frog.f, 4); f2.run(frog.ph < 0.15 ? 1 : 0); t += f2.bp*frog.a*Math.sin(PI*frog.t/0.3)*1.6; }
        if (upd) f1.set(400, 0.6); f1.run(nz); t += f1.lp*0.06;
      } else if (tex === 4){ if (upd) f1.set(180, 0.7); f1.run(nz); t = f1.lp*0.9*(0.6 + 0.4*Math.sin(TAU*ph2)); if (urnd() > 0.9993) f2.set(1500 + urnd()*3000, 3); f2.run(urnd() > 0.9993 ? rnd()*8 : 0); t += f2.bp*0.6; }
      else if (tex === 5 || tex === 6){ if (upd) f1.set(3500, 0.6); f1.run(nz); t = f1.lp*0.22; if (urnd() > 0.9985) f2.set(2000 + urnd()*4000, 6); f2.run(urnd() > 0.9985 ? rnd()*6 : 0); t += f2.bp*0.5;
        if (tex === 6){ if (urnd() > 0.99996) th.a = 0.6 + urnd()*0.4; if (th.a > 1e-3){ if (upd) f3.set(60 + 200*th.a, 0.7); f3.run(nz); t += f3.lp*th.a*3; th.a *= 0.99996; } } }
      y += t*lvl*fade*2.6;
    }
    if (tact && buf){
      const i = tpos | 0, i2 = Math.min(buf.length - 1, i + 1), s = buf[i] + (buf[i2] - buf[i])*(tpos - i);
      tfade = Math.min(1, tfade + 1/(0.004*sr)); const rem = rev ? tpos - tstart : tend - tpos, tail = Math.min(1, rem/(0.008*sr*rate));
      y += s*tfade*Math.max(0, tail)*1.2; tpos += rev ? -rate : rate; if (rem <= 0 || tpos >= buf.length - 1 || tpos < 0) tact = false;
    }
    if (moan.t < moan.dur){ moan.t += 1/sr; const k = moan.t/moan.dur, f = moan.f0*(1.15 - 0.3*k)*(1 + 0.012*Math.sin(TAU*moan.t*5.5)); moan.ph += f/sr; if (moan.ph >= 1) moan.ph -= 1;
      const x = 2*moan.ph - 1 + nz*0.25; mf[0].set(570 - 270*k, 8); mf[1].set(840 + 30*k, 10); mf[0].run(x); mf[1].run(x);
      y += (mf[0].bp + mf[1].bp*0.6)*Math.sin(PI*k)*0.8; }
    tone.run(y); return tone.lp;
  }
  return {
    sync(){ act = io.playing() && has;
      tex = P('tex',0); lvl = P('lvl',.5); motion = P('motion',.4); tone.set(400*Math.pow(2, P('tone',.6)*5.5), 0.7);
      rate = Math.pow(2, (P('pitch',.5) - .5)*2); rev = P('rev',0) > .5; lenF = 0.15 + P('len',1)*0.85; },
    pattern(data){ has = !!data; },
    step(q, st){ const v = q.v[st]; if (v > 0) slice(v - 1); },
    tick,
    msg(m){ if (m.t === 'slice') slice(m.v); else if (m.t === 'buf') buf = m.data; }
  };
}};
