import { IPRE } from './data.js';
import { QI } from './poly.js';
export const instSet = i => ({ inst:i, ...IPRE[i] });
export default {
  type:'poly-pad', label:'Poly pads (chords)', kind:'track', name:'Pads', short:'Pads',
  defaults: () => ({ ...instSet(0), reg:0, bits:.1 }),
  emptyPattern: () => ({ r:new Array(16).fill(0), q:new Array(16).fill(0) }),
  toMidi(q, P){ const out = []; for (let i=0; i<16; i++){ const r = q.r[i]; if (r <= 0) continue; let k = i + 1; while (k < 16 && q.r[k] === 0) k++;
    const root = 47 + (r - 1) + (P.reg || 0)*12; for (const x of [-12, ...(QI[q.q[i]] || QI[0])]) out.push([i, k - i, root + x, 90]); } return out; },
  play: midi => ({ t:'chord', r:(midi % 12) + 1, q:1 }),
  shiftKeys:['r','q']
};
