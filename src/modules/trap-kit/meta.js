export const KITN = ['Trap · 808','Screwed · dust','Blown out · harsh','Club · four on the floor'];
export const LANEN = ['Kick','Snare','Clap','Hat','Open hat','Perc','Riser'];
const GM = [36, 38, 39, 42, 46, 37, 49];
export default {
  type:'trap-kit', label:'Trap drums', kind:'track', name:'Drums', short:'Drum', drums:true,
  defaults: () => { const q = { kit:0, kick:.45, snare:.5, hat:.5, dec:.5, grit:.2, dust:0 }; for (let L=0; L<7; L++) q['mute.'+L] = 0; return q; },
  emptyPattern: () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) }),
  toMidi(q, P){ const out = []; for (let L=0; L<7; L++){ if (P['mute.'+L]) continue; for (let i=0; i<16; i++){ const x = q.l[L][i]; if (!x) continue;
    const n = x <= 2 ? 1 : x - 1; for (let r=0; r<n; r++) out.push([i + r/n, .2/n, GM[L], x === 1 ? 70 : 110]); } } return out; },
  play: midi => ({ t:'hit', v:GM.indexOf(midi) >= 0 ? GM.indexOf(midi) : midi % 7 }),
  shiftKeys:['l']
};
