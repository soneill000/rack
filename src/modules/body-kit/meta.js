import { KITP } from './data.js';
export default {
  type:'body-kit', label:'Body drum machine', kind:'track', name:'Drums', short:'Drum',
  defaults: () => { const q = { kit:0, ...KITP[0] }; for (let L=0; L<7; L++) q['mute.'+L] = 0; return q; },
  emptyPattern: () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) }),
  toMidi(q, P){ const GM = [36, 38, 39, 45, 42, 46, 56], out = []; for (let L=0; L<7; L++){ if (P['mute.'+L]) continue; for (let i=0; i<16; i++){ const x = q.l[L][i]; if (x) out.push([i, .25, GM[L], x === 2 ? 115 : 70]); } } return out; },
  drums:true,
  play: midi => ({ t:'hit', v:[36, 38, 39, 45, 42, 46, 56].indexOf(midi) >= 0 ? [36, 38, 39, 45, 42, 46, 56].indexOf(midi) : midi % 7 }),
  shiftKeys:['l']
};
