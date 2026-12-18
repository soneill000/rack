import { PRESETS, SYN_DEF } from './data.js';
export const presetVals = i => Object.assign({}, SYN_DEF, PRESETS[i][1]);
export default {
  type:'ms-mono', label:'MS-style mono', kind:'track', name:'Mono', short:'Mono',
  defaults: () => presetVals(0),
  ext: () => ({ patch:[], pname:0, bay:false }),
  emptyPattern: () => ({ n:new Array(16).fill(0), a:new Array(16).fill(0) }),
  shiftKeys:['n','a']
};
