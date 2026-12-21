// Seven-lane drums with four kits: dungeon war drums, a Keller dance machine, an 8-bit noise channel (volumes stepped at 60 Hz),
// and a cheap home-keyboard rhythm. Pattern { l:[7][16] 0 off | 1 soft | 2 loud }.
export default { type:'dungeon-kit', create(D, P, io){
  const { sr, TAU, tc, mtof, rnd, SVF } = D;
  const FRAME = sr/60;
  let kit = 0, kf = 55, sf = 180, dec = .5, grit = .2, tpF = 73, dark = 1, fc = 0;
  const k = { ph:0, a:0, pe:0, n:0, v:0 }, s = { p1:0, ta:0, na:0, v:0 }, h = { a:0, t:9, v:0 }, o = { a:0, t:9 }, tm = { ph:new Float64Array(5), a:0, pe:0, v:0 }, pc = { a:0, p1:0, p2:0, t:9 }, cy = { a:0, t:9, ph:new Float64Array(6) };
  const kN = SVF(), sH = SVF(), sW = SVF(), hF = [SVF(),SVF(),SVF(),SVF()], hH = SVF(), cbB = SVF(), out = SVF(), clp = SVF();
  hF[0].set(3000,9); hF[1].set(4500,9); hF[2].set(6200,9); hF[3].set(8100,9); sW.set(4800,1.1); clp.set(1150,2.2); cbB.set(1200,3);
  const HF = [205.3,304.4,369.6,522.7,540,800], GR = [1,1.42,2.1,2.7,3.3,4.4], TR = [1,1.5,1.99,2.44,2.9], TA = [1,.6,.4,.25,.15];
  let lfsr = 1, lfc = 0, nzv = 1;
  let kdec = .99, sdec = .99, hdec = .99, odec = .999, tdec = .999, pdec = .99, cdec = .999, bh = 0, bv = 0;
  // 8-bit state: per-voice stepped volumes
  const n8 = { k:0, s:0, h:0, o:0, t:0, p:0, c:0, kp:0, tp:0, pp:0 };
  function lf(period, short){ if (++lfc >= period){ lfc = 0; const bit = (lfsr ^ (lfsr >> (short ? 6 : 1))) & 1; lfsr = (lfsr >> 1) | (bit << 14); nzv = (lfsr & 1) ? 1 : -1; } return nzv; }
  function trig(L, vel){
    if (kit === 2){ const v = vel > .7 ? 15 : 9; if (L === 0){ n8.k = v; n8.kp = 0; } else if (L === 1) n8.s = v; else if (L === 2) n8.h = v; else if (L === 3) n8.o = v; else if (L === 4){ n8.t = v; n8.tp = 0; } else if (L === 5){ n8.p = v; n8.pp = 0; } else n8.c = v; return; }
    switch(L){
      case 0: k.a = vel; k.pe = 1; k.n = vel; k.ph = 0; break;
      case 1: s.ta = vel; s.na = vel; s.v = vel; break;
      case 2: h.a = vel; h.t = 0; h.v = vel; break;
      case 3: o.a = vel; o.t = 0; h.a = 0; break;
      case 4: tm.a = vel; tm.pe = 1; tm.v = vel; break;
      case 5: pc.a = vel; pc.t = 0; break;
      case 6: cy.a = vel; cy.t = 0; break;
    }
  }
  function tick(){
    let x = 0; const nz = rnd();
    if (kit === 2){
      // (the crash's random decay is the original's, unseeded)
      if (++fc >= FRAME){ fc = 0; if (n8.k) { n8.k--; n8.kp++; } if (n8.s) n8.s--; if (n8.h) n8.h = Math.max(0, n8.h - 4); if (n8.o) n8.o = Math.max(0, n8.o - 1); if (n8.t){ n8.t--; n8.tp++; } if (n8.p){ n8.p = Math.max(0, n8.p - 2); n8.pp++; } if (n8.c && (fc + Math.random()) > 0.5) n8.c--; }
      if (n8.k){ k.ph += mtof(48 - n8.kp*4 - P('tune',.4)*8)/sr; if (k.ph >= 1) k.ph -= 1; const i = Math.floor(k.ph*32); x += ((i < 16 ? i : 31 - i)/7.5 - 1)*(n8.k/15)*0.6; }
      if (n8.t){ tm.ph[0] += mtof(52 - n8.tp*2)/sr; if (tm.ph[0] >= 1) tm.ph[0] -= 1; const i = Math.floor(tm.ph[0]*32); x += ((i < 16 ? i : 31 - i)/7.5 - 1)*(n8.t/15)*0.45; }
      if (n8.s) x += lf(14, false)*(n8.s/15)*0.35;
      else if (n8.h) x += lf(3, true)*(n8.h/15)*0.25;
      else if (n8.o) x += lf(3, false)*(n8.o/15)*0.22;
      else if (n8.c) x += lf(40, false)*(n8.c/15)*0.3;
      if (n8.p){ pc.p1 += mtof(84 + (n8.pp > 3 ? 5 : 0))/sr; if (pc.p1 >= 1) pc.p1 -= 1; x += (pc.p1 < .25 ? 1 : -1)*(n8.p/15)*0.15; }
      return x*1.9;
    }
    if (k.a > 1e-4){ k.pe *= kit === 0 ? 0.9994 : 0.9988; const dep = kit === 0 ? 0.5 : kit === 1 ? 3.5 : 1.5; k.ph += kf*(1 + k.pe*k.pe*dep)/sr; if (k.ph >= 1) k.ph -= 1;
      kN.run(nz); x += Math.sin(TAU*k.ph)*k.a*1.15 + kN.lp*k.n*(kit === 0 ? 0.8 : 0.3); k.a *= kdec; k.n *= 0.996; }
    if (s.ta > 1e-4 || s.na > 1e-4){
      if (kit === 1){ // clap
        s.p1 += 1/sr; const ph = s.p1 < 0.032 ? (s.p1 % 0.0105)/0.0105 : 1, e = s.p1 < 0.032 ? Math.exp(-ph*5) : 1; clp.run(nz); x += clp.bp*s.na*e*1.6; if (s.p1 >= 0.032) s.na *= 0.9996; if (s.na < 1e-4) s.p1 = 0; s.ta = 0;
      } else { s.p1 += sf/sr; if (s.p1 >= 1) s.p1 -= 1; sH.run(nz); sW.run(nz);
        x += Math.sin(TAU*s.p1)*s.ta*0.55 + sH.hp*s.na*0.6 + (kit === 0 ? sW.bp*s.na*0.9 : 0); s.ta *= 0.9985; s.na *= sdec; } }
    if (h.a > 1e-4){ h.t += 1/sr;
      if (kit === 0){ const flutter = 0.5 + 0.5*Math.sin(h.t*TAU*(28 + 10*Math.sin(h.t*7))); let j = 0; for (const f of hF){ f.run(nz); j += f.bp; } x += j*h.a*flutter*1.1; }
      else if (kit === 1){ let sq = 0; for (let i=0; i<6; i++){ cy.ph[i] += HF[i]*1.2/sr; if (cy.ph[i] >= 1) cy.ph[i] -= 1; sq += cy.ph[i] < .5 ? 1 : -1; } hH.run(sq*0.15 + nz*0.3); x += hH.hp*h.a*2; }
      else { hH.run(nz); x += hH.hp*h.a*1.2; }
      h.a *= hdec; }
    if (o.a > 1e-4){ o.t += 1/sr;
      if (kit === 0){ const fl = 0.5 + 0.5*Math.sin(o.t*TAU*18); let j = 0; for (const f of hF){ f.run(nz); j += f.bp; } x += j*o.a*fl*0.9; }
      else { let sq = 0; for (let i=0; i<6; i++){ cy.ph[i] += HF[i]*1.2/sr; if (cy.ph[i] >= 1) cy.ph[i] -= 1; sq += cy.ph[i] < .5 ? 1 : -1; } hH.run(sq*0.12 + nz*0.35); x += hH.hp*o.a*1.4; }
      o.a *= odec; }
    if (tm.a > 1e-4){ tm.pe *= 0.9996;
      if (kit === 0){ for (let q=0; q<5; q++){ tm.ph[q] += tpF*TR[q]*(1 + tm.pe*0.02)/sr; if (tm.ph[q] >= 1) tm.ph[q] -= 1; x += Math.sin(TAU*tm.ph[q])*TA[q]*tm.a*Math.pow(tm.a, q*0.3)*0.55; } }
      else { tm.ph[0] += tpF*(kit === 3 ? 2 : 1)*(1 + tm.pe*0.7)/sr; if (tm.ph[0] >= 1) tm.ph[0] -= 1; x += Math.sin(TAU*tm.ph[0])*tm.a*0.8; }
      tm.a *= tdec; }
    if (pc.a > 1e-4){ pc.t += 1/sr;
      if (kit === 0){ pc.p1 += 1180/sr; pc.p2 += 1180*2.74/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; x += (Math.sin(TAU*pc.p1) + Math.sin(TAU*pc.p2)*0.6 + nz*Math.exp(-pc.t/0.002))*pc.a*0.35; }
      else if (kit === 1){ let j = 0; for (const f of hF){ f.run(nz); j += f.bp; } x += j*pc.a*1.2; }
      else { pc.p1 += 540/sr; pc.p2 += 800/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; cbB.run(((pc.p1 < .5 ? 1 : -1) + (pc.p2 < .5 ? 1 : -1))*0.5); x += cbB.bp*pc.a*1.1; }
      pc.a *= pdec; }
    if (cy.a > 1e-4){ cy.t += 1/sr;
      if (kit === 0){ let g = 0; for (let q=0; q<6; q++){ cy.ph[q] += 78*GR[q]/sr; if (cy.ph[q] >= 1) cy.ph[q] -= 1; g += Math.sin(TAU*cy.ph[q])/(q + 1); } x += g*cy.a*Math.min(1, cy.t/0.25)*0.6; }
      else { hH.run(nz); x += hH.hp*cy.a*0.9; }
      cy.a *= cdec; }
    x = Math.tanh(x*(1 + grit*4))/(1 + grit*1.2);
    if (kit === 3){ if (++bh >= 3){ bh = 0; bv = Math.round(x*48)/48; } x = bv; }
    out.run(x); return out.lp;
  }
  return {
    sync(){ kit = P('kit',0); dec = P('decay',.5); grit = P('grit',.2); tpF = mtof(P('timp',38));
      kf = (kit === 0 ? 42 : 45) + P('tune',.4)*35; sf = 150 + P('snare',.45)*140;
      kdec = tc(kit === 0 ? 0.5 + dec*0.9 : kit === 1 ? 0.25 + dec*0.4 : 0.1 + dec*0.12);
      sdec = tc(kit === 3 ? 0.07 : 0.12 + dec*0.25); hdec = tc(kit === 0 ? 0.15 : kit === 3 ? 0.025 : 0.04); odec = tc(kit === 0 ? 0.5 + dec*0.6 : 0.25 + dec*0.4);
      tdec = tc(kit === 0 ? 1 + dec*2.4 : kit === 3 ? 0.12 : 0.25 + dec*0.3); pdec = tc(kit === 0 ? 0.5 + dec*1.2 : kit === 1 ? 0.12 : 0.08); cdec = tc(kit === 0 ? 4 + dec*6 : 0.8 + dec*1.2);
      sH.set(kit === 1 ? 1800 : 1400, 0.8); hH.set(6800, 0.8); kN.set(kit === 0 ? 350 : 900, 0.7);
      dark = P('dark',.2); out.set(18000*Math.pow(2, -dark*3.2), 0.7); },
    step(q, st){ for (let L=0; L<7; L++){ const x = q.l[L][st]; if (x && !P('mute.'+L, 0)) trig(L, x === 2 ? 1 : 0.55); } },
    tick,
    msg(m){ if (m.t === 'hit') trig(m.v, 1); }
  };
}};
