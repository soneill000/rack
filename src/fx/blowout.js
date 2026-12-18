// Blow-out: hard saturation, and above halfway a sample-rate and bit crush on top.
export default { type:'blowout', create(D, P){
  let a = 0, dg = 1, cr = 0, hold = 1, q = 1, i = 0, hl = 0, hr = 0;
  return {
    sync(){ a = P('amount', 0); dg = 1 + a*a*16; cr = a > 0.5 ? (a - 0.5)*2 : 0; hold = 1 + Math.floor(cr*cr*14); q = Math.pow(2, 14 - cr*9); },
    process(s){ if (a <= 0.005) return; const k = Math.sqrt(dg); s.l = Math.tanh(s.l*dg)/k*1.4; s.r = Math.tanh(s.r*dg)/k*1.4;
      if (cr > 0.005){ if (++i >= hold){ i = 0; hl = Math.round(s.l*q)/q; hr = Math.round(s.r*q)/q; } s.l = hl; s.r = hr; } }
  };
}};
