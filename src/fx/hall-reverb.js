// A huge, dark eight-line FDN hall (up to ~20 s). Feeds on the bus and any echo left on s.el / s.er.
export default { type:'hall-reverb', create(D, P){
  const { sr } = D, sc = sr/44100;
  const FD = [1557,1867,2111,2357,2687,2953,3251,3571].map(n => ({ b:new Float32Array(Math.round(n*sc*1.4)), i:0, lp:0 }));
  const y = new Float64Array(8), h = new Float64Array(8), fdg = new Float64Array(8);
  let lvl = 0, damp = .5;
  return {
    sync(){ lvl = P('level', .6); const t60 = 1.5 + Math.pow(P('size', .75), 2)*18; damp = 0.15 + (1 - P('bright', .4))*0.65;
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
      s.l += (y[0] + y[2] + y[4] + y[6])*0.35*lvl; s.r += (y[1] + y[3] + y[5] + y[7])*0.35*lvl;
    }
  };
}};
