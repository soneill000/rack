// LFO: a modulation source. value() returns -1..1 once per audio block.
export default { type:'lfo', create(D, P, io){
  let ph = 0, hold = 0, seed = 12345;
  const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  return {
    reset(){ ph = 0; hold = rnd(); },
    value(len){
      const hz = 0.05*Math.pow(2, P('rate', .4)*8.6), shape = P('shape', 0) | 0, prev = ph;
      ph += hz*len/D.sr; if (ph >= 1){ ph -= Math.floor(ph); if (shape === 4) hold = rnd(); }
      switch (shape){
        case 1: return 1 - 4*Math.abs(ph - .5);
        case 2: return 2*ph - 1;
        case 3: return ph < P('width', .5) ? 1 : -1;
        case 4: return hold;
        default: return Math.sin(D.TAU*ph);
      }
    }
  };
}};
