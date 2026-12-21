// Step modulator: sixteen values, one per sequencer step. value() returns -1..1 (0.5 = centre).
export default { type:'step-mod', create(D, P, io){
  return { reset(){}, value(){ return P('v' + (io.cur() & 15), .5)*2 - 1; } };
}};
