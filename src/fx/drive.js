// Saturating drive on the FX bus.
export default { type:'drive', create(D, P){
  let dg = 1, on = false;
  return {
    sync(){ const a = P('amount', 0); on = a > 0.005; dg = 1 + a*a*14; },
    process(s){ if (!on) return; const k = Math.sqrt(dg); s.l = Math.tanh(s.l*dg)/k*1.4; s.r = Math.tanh(s.r*dg)/k*1.4; }
  };
}};
