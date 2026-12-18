import { legato } from '../witch-voice/meta.js';
export default {
  type:'sub-808', label:'808 sub', kind:'track', name:'808', short:'808',
  defaults: () => ({ dec:.55, punch:.5, drive:.35, tone:.6, glide:.4 }),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  toMidi: q => legato(q, 1),
  play: midi => ({ t:'note', midi }),
  shiftKeys:['n']
};
