import { instSet } from './data.js';
import { legato } from '../witch-voice/meta.js';
export default {
  type:'home-keys', label:'Home keyboard (melody)', kind:'track', name:'Keys', short:'Keys',
  defaults: () => ({ ...instSet(3), chord:0, bits:.15 }),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  toMidi: q => legato(q),
  play: midi => ({ t:'note', midi }),
  shiftKeys:['n']
};
