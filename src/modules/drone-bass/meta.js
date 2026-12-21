import { legato } from '../witch-voice/meta.js';
export const BSN = ['Drone','Synth bass','Organ pedal','Chip triangle','Sub'];
export const BSP = [ { att:.6, rel:.6, cut:.3, env:.1, dec:.5, drive:.2, glide:.1 }, { att:.02, rel:.12, cut:.3, env:.55, dec:.25, drive:.35, glide:0 },
  { att:.15, rel:.3, cut:.4, env:0, dec:.5, drive:0, glide:0 }, { att:0, rel:.05, cut:.5, env:0, dec:.5, drive:0, glide:0 },
  { att:.1, rel:.3, cut:.5, env:0, dec:.5, drive:.25, glide:.05 } ];
export const bassSet = i => ({ inst:i, ...BSP[i] });
export default {
  type:'drone-bass', label:'Drone bass', kind:'track', name:'Bass', short:'Bass',
  defaults: () => bassSet(0),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  toMidi: q => legato(q),
  play: midi => ({ t:'note', midi }),
  shiftKeys:['n']
};
