// Sample-rate and bit-depth reduction. (hmax: longest hold in samples at full amount, 30 unless a rack says otherwise.)
export default { type:'crush', create(D, P){
  let a = 0, hold = 1, q = 1, i = 0, hl = 0, hr = 0;
  return {
    sync(){ a = P('amount', 0); hold = 1 + Math.floor(a*a*P('hmax', 30)); q = Math.pow(2, 15 - a*11); },
    process(s){ if (a <= 0.005) return; if (++i >= hold){ i = 0; hl = Math.round(s.l*q)/q; hr = Math.round(s.r*q)/q; } s.l = hl; s.r = hr; }
  };
}};
