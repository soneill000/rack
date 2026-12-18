import { instSet } from '../poly-pad/meta.js';
import { legato } from '../witch-voice/meta.js';
export default {
  type:'poly-lead', label:'Poly lead', kind:'track', name:'Lead', short:'Lead',
  defaults: () => ({ ...instSet(2), bits:0 }),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  toMidi: q => legato(q),
  play: midi => ({ t:'note', midi }),
  shiftKeys:['n']
};
