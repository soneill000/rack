import { legato } from '../witch-voice/meta.js';
export const CHW = ['Pulse 12.5%','Pulse 25%','Pulse 50%','Triangle'];
export const ARPN = ['Off','Major','Minor','Octave','Power','Sus4','Diminished'];
export default {
  type:'chip-channel', label:'Chip channel (8-bit)', kind:'track', name:'Chip', short:'Chip',
  defaults: () => ({ wave:1, arp:0, aspd:1, dec:.3, sus:.5, vib:.25, glide:0, pwm:0 }),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  toMidi: q => legato(q),
  play: midi => ({ t:'note', midi }),
  shiftKeys:['n']
};
