export const CHORDN = ['Single','Octave','Fifth','Power','Minor','Major','Sus4','Minor 7','Minor 9'];
export default {
  type:'stab', label:'Chord stab', kind:'track', name:'Stab', short:'Stab',
  defaults: () => ({ eng:0, chord:3, det:.4, cut:.45, env:.5, fdec:.35, att:0, rel:.3, gate:.35, fm:.4, ratio:2, arp:0, arpr:1, chorus:.2 }),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  shiftKeys:['n']
};
