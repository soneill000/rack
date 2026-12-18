// Seven-lane drums with four kits (trap, screwed dust, blown out, club). A step can be a roll of 2, 3 or 4 hits.
// Pattern { l:[7][16] 0 off | 1 soft | 2 loud | 3..5 roll of 2..4 }. The kick lane pumps the sidechain.
export default { type:'trap-kit', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const urnd = () => rnd()*0.5 + 0.5;
  const stepLen = io.stepLen;
  function Drums(){
    let kit = 0, kf = 50, sf = 190, hatT = 1, dec = .5, grit = .2, dust = 0, bh = 0, bv = 0, crk = 0;
    const k = { ph:0, a:0, pe:0, ck:0 }, s = { p1:0, p2:0, ta:0, na:0 }, c = { t:9, a:0 }, h = { a:0 }, o = { a:0 }, pc = { a:0, p1:0, p2:0 }, fx = { a:0, t:9, len:1, rev:true };
    const sH = SVF(), sR = SVF(), cB = SVF(), hH = SVF(), oH = SVF(), pB = SVF(), fxH = SVF(), out = SVF(), dl = SVF();
    const HF = [205.3,304.4,369.6,522.7,540,800], hp6 = new Float64Array(6);
    const rt = [0,1,2,3,4,5,6].map(() => ({ n:0, iv:0, c:0, v:0 }));
    let kdec = .99, sdec = .99, hdec = .99, odec = .999, pdec = .99, cdec = .999;
    cB.set(1150, 2.2);
    function hit(L, v){
      switch(L){
        case 0: k.a = v; k.pe = 1; k.ck = v; k.ph = 0; break;
        case 1: s.ta = v; s.na = v; break;
        case 2: c.t = 0; c.a = v; break;
        case 3: h.a = v; o.a *= 0.2; break;
        case 4: o.a = v; break;
        case 5: pc.a = v; break;
        case 6: fx.a = v; fx.t = 0; break;
      }
    }
    return {
      sync(){ kit = P('kit',0); dec = P('dec',.5); grit = P('grit',.25) + (kit === 2 ? 0.45 : 0); dust = P('dust',0) + (kit === 1 ? 0.35 : 0);
        kf = 42 + P('kick',.45)*40; sf = 150 + P('snare',.5)*160; hatT = 0.7 + P('hat',.5)*0.8;
        kdec = tc((kit === 3 ? 0.35 : 0.22) + dec*0.35); sdec = tc((kit === 1 ? 0.16 : 0.12) + dec*0.2); hdec = tc(0.03 + dec*0.03); odec = tc(0.2 + dec*0.5); pdec = tc(0.05 + dec*0.08); cdec = tc(0.8 + dec*1.5);
        sH.set(kit === 2 ? 2400 : 1700, .8); sR.set(1850, 8); hH.set(7000*hatT, .8); oH.set(6500*hatT, .8); fxH.set(3800, .7); pB.set(kit === 1 ? 1200 : 1800, 3);
        out.set(kit === 1 ? 5000 + (1 - dust)*8000 : 18000, .7); dl.set(2500, 4); fx.len = stepLen()*(kit === 1 ? 6 : 4); fx.rev = kit !== 2 && kit !== 3; },
      trig(L, cell, sd){
        if (!cell) return;
        if (cell <= 2){ hit(L, cell === 2 ? 1 : 0.55); return; }
        const n = cell - 1; const r = rt[L]; r.n = n; r.iv = sd/n; r.c = 0; r.v = 0.6;   // n hits spread across the step
      },
      tick(){
        for (let L=0; L<7; L++){ const r = rt[L]; if (r.n > 0 && --r.c <= 0){ hit(L, r.v); r.v = Math.min(1, r.v + 0.12); r.n--; r.c = r.iv; } }
        let x = 0; const nz = rnd();
        if (k.a > 1e-4){ k.pe *= kit === 3 ? 0.9985 : 0.9988; const dep = kit === 3 ? 4 : 3; k.ph += kf*(1 + k.pe*k.pe*dep)/sr; if (k.ph >= 1) k.ph -= 1;
          x += Math.sin(TAU*k.ph)*k.a*1.2 + nz*k.ck*0.35; k.a *= kdec; k.ck *= 0.996; }
        if (s.ta > 1e-4 || s.na > 1e-4){ s.p1 += sf/sr; s.p2 += sf*1.76/sr; if (s.p1 >= 1) s.p1 -= 1; if (s.p2 >= 1) s.p2 -= 1; sH.run(nz);
          x += (Math.sin(TAU*s.p1) + .5*Math.sin(TAU*s.p2))*s.ta*.5 + sH.hp*s.na*.7;
          if (kit === 2){ sR.run(nz*s.na); x += sR.bp*2.2; }
          s.ta *= 0.9984; s.na *= sdec; }
        if (c.a > 1e-4){ c.t += 1/sr; const ph = c.t < 0.032 ? (c.t % 0.0105)/0.0105 : 1, e = c.t < 0.032 ? Math.exp(-ph*5) : 1; cB.run(nz); x += cB.bp*c.a*e*1.6; if (c.t >= 0.032) c.a *= sdec; }
        if (h.a > 1e-4 || o.a > 1e-4){ let q = 0; for (let i=0; i<6; i++){ hp6[i] += HF[i]*1.2*hatT/sr; if (hp6[i] >= 1) hp6[i] -= 1; q += hp6[i] < .5 ? 1 : -1; }
          const src = kit === 1 ? nz*0.5 : q*0.15 + nz*0.3;
          if (h.a > 1e-4){ hH.run(src); x += hH.hp*h.a*2.2; h.a *= hdec; }
          if (o.a > 1e-4){ oH.run(src); x += oH.hp*o.a*1.4; o.a *= odec; } }
        if (pc.a > 1e-4){
          if (kit === 1){ pc.p1 += 540/sr; pc.p2 += 800/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; pB.run(((pc.p1 < .5 ? 1 : -1) + (pc.p2 < .5 ? 1 : -1))*.5); x += pB.bp*pc.a*1.1; }
          else if (kit === 2){ pc.p1 += 1180/sr; pc.p2 += 1180*2.74/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; x += (Math.sin(TAU*pc.p1) + .6*Math.sin(TAU*pc.p2))*pc.a*.4; }
          else { pc.p1 += (kit === 3 ? 2500 : 1700)/sr; if (pc.p1 >= 1) pc.p1 -= 1; pB.run(nz); x += Math.sin(TAU*pc.p1)*pc.a*.6 + pB.bp*pc.a*.5; }
          pc.a *= pdec; }
        if (fx.a > 1e-4){ fx.t += 1; let q = 0; for (let i=0; i<6; i++){ hp6[i] += HF[i]*2.2/sr; if (hp6[i] >= 1) hp6[i] -= 1; q += hp6[i] < .5 ? 1 : -1; } fxH.run(q*0.1 + nz*0.3);
          if (fx.rev){ const k2 = fx.t/fx.len; if (k2 >= 1) fx.a = 0; else x += fxH.hp*fx.a*Math.pow(k2, 2.5)*1.2; }
          else { x += fxH.hp*fx.a*1.1; fx.a *= cdec; } }
        if (dust > 0.01){ if (urnd() > 0.9993) crk = (0.3 + urnd()*0.7)*dust; dl.run(crk*rnd()); x += dl.bp*0.8 + crk*rnd()*0.15; crk *= 0.9; }
        x = Math.tanh(x*(1 + grit*5))/(1 + grit*1.3);
        if (kit === 1){ if (++bh >= 2){ bh = 0; bv = Math.round(x*64)/64; } x = bv; }
        out.run(x); return out.lp;
      }
    };
  }

  const k = Drums();
  return {
    sync: k.sync,
    step(q, st, sd){ for (let L=0; L<7; L++){ const x = q.l[L][st]; if (x && !P('mute.'+L, 0)){ k.trig(L, x, sd); if (L === 0) io.kick(); } } },
    tick: k.tick,
    msg(m){ if (m.t === 'hit') k.trig(m.v, 2, io.stepLen()); }
  };
}};
