export const CHORDS = [[0],[0,12],[0,7],[0,7,12],[0,3,7],[0,4,7],[0,5,7],[0,3,7,10],[0,3,10,14]];
export const CHORDN = ['Single','Octave','Fifth','Power','Minor','Major','Sus4','Minor 7','Minor 9'];
export default {
  type:'stab', label:'Chord stab', kind:'track', name:'Stab', short:'Stab',
  defaults: () => ({ eng:0, chord:3, det:.4, cut:.45, env:.5, fdec:.35, att:0, rel:.3, gate:.35, fm:.4, ratio:2, arp:0, arpr:1, chorus:.2 }),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  toMidi(q, P){ const iv = CHORDS[P.chord ?? 3] || [0], g = 0.1 + (P.gate ?? .35)*0.88, out = []; for (let i=0; i<16; i++){ const n = q.n[i]; if (n <= 0) continue; let k = i + 1; while (k < 16 && q.n[k] === -1) k++; for (const x of iv) out.push([i, k - i - 1 + g, n + x, 96]); } return out; },
  play: midi => ({ t:'chord', midi }),
  shiftKeys:['n']
};
