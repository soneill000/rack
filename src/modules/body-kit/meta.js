import { KITP } from './data.js';
export default {
  type:'body-kit', label:'Body drum machine', kind:'track', name:'Drums', short:'Drum',
  defaults: () => { const q = { kit:0, ...KITP[0] }; for (let L=0; L<7; L++) q['mute.'+L] = 0; return q; },
  emptyPattern: () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) }),
  shiftKeys:['l']
};
