export const VOM = ['Wail','Moan','Chant','Whisper','Scream','Cry'];
export const VOWN = ['a','e','i','o','u'];
const legato = (q, g = 0.95) => { const out = []; for (let i=0; i<16; i++){ const n = q.n[i]; if (n <= 0) continue; let k = i + 1; while (k < 16 && q.n[k] === -1) k++; out.push([i, k - i - 1 + g, n, 100]); } return out; };
export { legato };
export default {
  type:'witch-voice', label:'Formant voice', kind:'track', name:'Voice', short:'Voice',
  defaults: () => ({ mode:0, oct:0, vowel:0, form:.45, breath:.25, drive:.2, layer:.35, vib:.5, glide:.3 }),
  emptyPattern: () => ({ n:new Array(16).fill(0) }),
  toMidi: q => legato(q),
  play: midi => ({ t:'note', midi }),
  shiftKeys:['n']
};
