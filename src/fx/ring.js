// Ring modulator against a sine, wet/dry by amount.
export default { type:'ring', create(D, P){
  const { TAU, sr } = D; let ph = 0, inc = 0, m = 0;
  return {
    sync(){ m = P('amount', 0); inc = TAU*30*Math.pow(60, P('freq', .4))/sr; },
    process(s){ if (m <= 0.005) return; ph += inc; if (ph > TAU) ph -= TAU; const c = Math.sin(ph);
      s.l = s.l*(1 - m) + s.l*c*m*1.4; s.r = s.r*(1 - m) + s.r*c*m*1.4; }
  };
}};
