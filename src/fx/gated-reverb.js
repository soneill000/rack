// Eight-line Hadamard FDN reverb whose output is gated by the incoming dry signal.
// Gate fully open = a plain plate. Feeds on the dry bus plus any echo left on s.el / s.er.
export default { type:'gated-reverb', create(D, P){
  const { sr } = D, sc = sr/44100;
  const FD = [887,1063,1223,1381,1559,1733,1901,2053].map(n => ({ b:new Float32Array(Math.round(n*sc*1.2)), i:0, lp:0 }));
  const y = new Float64Array(8), h = new Float64Array(8), fdg = new Float64Array(8);
  let lvl = 0, damp = .5, gOpen = false, gLen = 1, hold = 0, gg = 0;
  return {
    sync(){ lvl = P('level', .35); const t60 = 0.3 + Math.pow(P('size', .5), 2)*4; damp = 0.25 + (1 - P('bright', .5))*0.6;
      const gt = P('gate', .4); gOpen = gt > 0.95; gLen = (0.06 + gt*0.6)*sr;
      for (let k=0; k<8; k++) fdg[k] = Math.pow(10, -3*FD[k].b.length/(t60*sr)); },
    process(s){
      if (lvl <= 0.005) return;
      const el = s.el || 0, er = s.er || 0, dl = s.l - el, dr = s.r - er;
      for (let k=0; k<8; k++){ const L = FD[k]; y[k] = L.b[L.i]; }
      const a0=y[0]+y[1], a1=y[0]-y[1], a2=y[2]+y[3], a3=y[2]-y[3], a4=y[4]+y[5], a5=y[4]-y[5], a6=y[6]+y[7], a7=y[6]-y[7];
      const b0=a0+a2, b1=a1+a3, b2=a0-a2, b3=a1-a3, b4=a4+a6, b5=a5+a7, b6=a4-a6, b7=a5-a7;
      h[0]=b0+b4; h[1]=b1+b5; h[2]=b2+b6; h[3]=b3+b7; h[4]=b0-b4; h[5]=b1-b5; h[6]=b2-b6; h[7]=b3-b7;
      const inL = dl*0.5 + el*0.3, inR = dr*0.5 + er*0.3;
      for (let k=0; k<8; k++){ const L = FD[k]; L.lp += (h[k]*0.3535534 - L.lp)*damp; L.b[L.i] = L.lp*fdg[k] + (k & 1 ? inR : inL); if (++L.i >= L.b.length) L.i = 0; }
      if (gOpen) gg = 1; else { if (Math.abs(dl) + Math.abs(dr) > 0.04) hold = gLen; const t = hold > 0 ? 1 : 0; if (hold > 0) hold--; gg += (t - gg)*(t ? 0.02 : 0.0025); }
      s.l += (y[0] + y[2] + y[4] + y[6])*0.4*gg*lvl; s.r += (y[1] + y[3] + y[5] + y[7])*0.4*gg*lvl;
    }
  };
}};
