// Seven-lane drum machine with five kit models (analog, early digital, rhythm box, industrial, 909-ish).
// Pattern: { l:[7][16] 0 off | 1 soft | 2 loud }.
export default { type:'body-kit', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const KM = [
    { kp:1, kc:1, kd:1, st:.55, sn:1, sd:1, hn:.15, hd:1, cm:0, tm:1, mm:0, bits:0, ind:0 },     // Body: analog 808-ish
    { kp:.45, kc:1.6, kd:.8, st:.35, sn:1.25, sd:.75, hn:.85, hd:.7, cm:0, tm:1, mm:1, bits:1, ind:0 }, // Digital: early sampled machines
    { kp:.25, kc:0, kd:.55, st:1, sn:.45, sd:.5, hn:1, hd:.45, cm:1, tm:2.1, mm:1, bits:0, ind:0 },     // Rhythm box: preset organ-top box
    { kp:1.3, kc:2, kd:1.5, st:.5, sn:1.4, sd:1.2, hn:.7, hd:1, cm:0, tm:.8, mm:3, bits:0, ind:1 },    // Industrial
    { kp:1, kc:.8, kd:1.35, st:.45, sn:1.3, sd:1.2, hn:.5, hd:1.3, cm:0, tm:1, mm:2, bits:0, ind:0 }    // Darkwave: 909-ish
  ];
  function Kit(){
    const k = { ph:0, a:0, pe:0, ck:0 }, s = { p1:0, p2:0, ta:0, na:0 }, c = { t:9, a:0, ph:0 }, t = { ph:0, a:0, pe:0 };
    const hat = { a:0, o:0, ph:new Float64Array(6) }, m = { a:0, p1:0, p2:0 };
    const sHP = SVF(), cBP = SVF(), hBP = SVF(), hHP = SVF(), mR = [SVF(),SVF(),SVF()], cbBP = SVF();
    const HF = [205.3,304.4,369.6,522.7,540,800];
    let km = KM[0], kf = 50, kdec = .99, pdep = 4, sdec = .99, tdec = .99, sf = 185, snap = .6, tf = 110, hf = 1, hcl = .99, odec = .999, mf = 400, mdec = .999, grit = 0, bh = 0, bv = 0;
    const kpe = tc(0.035), ckd = tc(0.0015), sTd = tc(0.07), cTail = tc(0.14), tpe = tc(0.05), clv = tc(0.025);
    cBP.set(1150, 2.2);
    return {
      sync(){ km = KM[P('kit',0)] || KM[0];
        kf = 38 + P('kick',.4)*40; pdep = (2 + P('punch',.6)*6)*km.kp; const dk = P('decay',.45);
        kdec = tc((0.12 + dk*0.45)*km.kd); sdec = tc((0.08 + dk*0.3)*km.sd); tdec = tc((0.12 + dk*0.4)*(km.tm > 2 ? .4 : 1)); odec = tc((0.18 + dk*0.5)*km.hd); hcl = tc(0.035*km.hd);
        mdec = tc((0.12 + dk*0.7)*(km.mm === 1 ? .35 : km.mm === 2 ? 2.2 : km.mm === 3 ? 1.4 : 1));
        sf = 140 + P('snare',.45)*120; snap = P('snap',.6); sHP.set((900 + snap*1600)*(km.bits ? 1.5 : 1), 0.8);
        tf = (70 + P('tom',.45)*170)*km.tm; hf = 0.8 + P('hat',.5)*0.5; hBP.set(9500*hf, 1.2); hHP.set(6500*hf, 0.8);
        mf = 220 + P('metal',.45)*900; const rq = km.mm === 3 ? 2 : 1; mR[0].set(mf*2.3, 14*rq); mR[1].set(mf*3.71, 18*rq); mR[2].set(mf*5.43, 22*rq);
        cbBP.set(mf*1.9, 3);
        grit = P('grit',.3) + km.ind*0.25; },
      trig(v, vel){
        switch(v){
          case 0: k.a = vel; k.pe = 1; k.ck = vel*km.kc; k.ph = 0; break;
          case 1: s.ta = vel; s.na = vel; break;
          case 2: c.t = 0; c.a = vel; c.ph = 0; break;
          case 3: t.a = vel; t.pe = 1; t.ph = 0; break;
          case 4: hat.a = vel*0.8; hat.o = 0; break;
          case 5: hat.o = vel*0.8; hat.a = 0; break;
          case 6: m.a = vel; break;
        }
      },
      tick(){
        let o = 0; const nz = rnd();
        if (k.a > 1e-4){ k.pe *= kpe; k.ph += kf*(1 + k.pe*pdep)/sr; if (k.ph >= 1) k.ph -= 1; o += Math.sin(TAU*k.ph)*k.a*1.25 + nz*k.ck*0.3; k.a *= kdec; k.ck *= ckd; }
        if (s.ta > 1e-4 || s.na > 1e-4){ s.p1 += sf/sr; s.p2 += sf*1.78/sr; if (s.p1 >= 1) s.p1 -= 1; if (s.p2 >= 1) s.p2 -= 1;
          sHP.run(nz); o += (Math.sin(TAU*s.p1) + Math.sin(TAU*s.p2)*0.5)*s.ta*km.st + sHP.hp*s.na*(0.5 + snap*0.6)*km.sn; s.ta *= sTd; s.na *= sdec;
          if (km.ind) o += Math.sin(TAU*s.p2*3.3)*s.na*0.25; }
        if (c.a > 1e-4){
          if (km.cm === 1){ c.ph += 2500/sr; if (c.ph >= 1) c.ph -= 1; o += Math.sin(TAU*c.ph)*c.a*0.8; c.a *= clv; }
          else { c.t += 1/sr; const ph = c.t < 0.032 ? (c.t % 0.0105)/0.0105 : 1; const e = c.t < 0.032 ? Math.exp(-ph*5) : 1; if (c.t >= 0.032) c.a *= cTail;
            cBP.run(nz); o += cBP.bp*c.a*e*1.6; } }
        if (t.a > 1e-4){ t.pe *= tpe; t.ph += tf*(1 + t.pe*0.8)/sr; if (t.ph >= 1) t.ph -= 1; o += Math.sin(TAU*t.ph)*t.a*0.8; t.a *= tdec; }
        if (hat.a > 1e-4 || hat.o > 1e-4){ let sq = 0; for (let i=0; i<6; i++){ hat.ph[i] += HF[i]*hf/sr; if (hat.ph[i] >= 1) hat.ph[i] -= 1; sq += hat.ph[i] < 0.5 ? 1 : -1; }
          hBP.run(sq*0.17*(1 - km.hn) + nz*(0.15 + km.hn*0.5)); hHP.run(hBP.bp); o += hHP.hp*(hat.a*2.6 + hat.o*1.6); hat.a *= hcl; hat.o *= odec; }
        if (m.a > 1e-4){
          m.p1 += mf/sr; m.p2 += mf*1.47/sr; if (m.p1 >= 1) m.p1 -= 1; if (m.p2 >= 1) m.p2 -= 1;
          const q1 = m.p1 < .5 ? 1 : -1, q2 = m.p2 < .5 ? 1 : -1;
          if (km.mm === 1){ cbBP.run((q1 + q2)*0.5); o += cbBP.bp*m.a*0.9; }
          else if (km.mm === 2){ let sq = 0; for (let i=0; i<6; i++) sq += hat.ph[i] < 0.5 ? 1 : -1; hBP.run(sq*0.1 + nz*0.05); o += (hBP.bp*0.8 + q1*q2*0.05)*m.a; }
          else { const r = q1*q2, ex = r*m.a; let mm = 0; for (const f of mR){ f.run(ex); mm += f.bp; } o += (r*0.2 + mm*0.1)*m.a; }
          m.a *= mdec; }
        let y = Math.tanh(o*(1 + grit*5))/(1 + grit*1.4);
        if (km.bits){ if (++bh >= 2){ bh = 0; bv = Math.round(y*96)/96; } y = bv; }
        return y;
      }
    };
  }

  const k = Kit();
  return {
    sync: k.sync,
    step(q, st){ for (let L=0; L<7; L++){ const x = q.l[L][st]; if (x && !P('mute.'+L, 0)) k.trig(L, x === 2 ? 1 : 0.55); } },
    tick: k.tick,
    msg(m){ if (m.t === 'hit') k.trig(m.v, 1); }
  };
}};
