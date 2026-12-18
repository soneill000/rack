import { PRESETS, SYN_DEF } from './data.js';
export const presetVals = i => Object.assign({}, SYN_DEF, PRESETS[i][1]);
export default {
  type:'ms-mono', label:'MS-style mono', kind:'track', name:'Mono', short:'Mono',
  defaults: () => presetVals(0),
  ext: () => ({ patch:[], pname:0, bay:false }),
  emptyPattern: () => ({ n:new Array(16).fill(0), a:new Array(16).fill(0) }),
  toMidi(q, P){ const out = [], g = 0.12 + (P.gate ?? .55)*0.86; for (let i=0; i<16; i++){ const n = q.n[i]; if (n <= 0) continue; let k = i + 1; while (k < 16 && q.n[k] === -1) k++; out.push([i, k - i - 1 + g, n, q.a[i] ? 120 : 90]); } return out; },
  play: midi => ({ t:'note', midi }),
  shiftKeys:['n','a']
};
