import { instSet, QI } from '../home-keys/data.js';
export default {
  type:'home-pad', label:'Home keyboard (chords)', kind:'track', name:'Pad', short:'Pad',
  defaults: () => ({ ...instSet(0), reg:0, bits:.15 }),
  emptyPattern: () => ({ r:new Array(16).fill(0), q:new Array(16).fill(0) }),
  toMidi(q, P){ const out = []; for (let i=0; i<16; i++){ const r = q.r[i]; if (r <= 0) continue; let k = i + 1; while (k < 16 && q.r[k] === 0) k++;
    const root = 47 + (r - 1) + (P.reg || 0)*12, iv = QI[q.q[i]] || QI[0], n = iv.map(x => root + x); if (n.length < 4) n.push(root + 12); n.unshift(root - 12);
    for (const m of n.slice(0, 5)) out.push([i, k - i, m, 90]); } return out; },
  play: midi => ({ t:'chord', r:(midi % 12) + 1, q:1 }),
  shiftKeys:['r','q']
};
