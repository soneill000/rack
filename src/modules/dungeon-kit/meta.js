export const KITN = ['Dungeon · war drums','Keller · dance machine','8-bit · noise channel','Cheap keyboard rhythm'];
export const LANEK = [ ['War drum','Snare','Chains','Rattle','Timpani','Anvil','Gong'], ['Kick','Clap','Hat','Open hat','Tom','Tambourine','Crash'],
  ['Kick','Snare','Hat','Open hat','Tom','Blip','Crash'], ['Kick','Snare','Hat','Open hat','Tom','Cowbell','Cymbal'] ];
export const KITP = [ { tune:.35, snare:.4, decay:.55, grit:.15, dark:.3 }, { tune:.45, snare:.5, decay:.4, grit:.35, dark:.15 },
  { tune:.4, snare:.5, decay:.4, grit:0, dark:0 }, { tune:.45, snare:.5, decay:.35, grit:.1, dark:.25 } ];
const GM = [36, 38, 42, 46, 45, 56, 49];
export default {
  type:'dungeon-kit', label:'Dungeon drums (four kits)', kind:'track', name:'Drums', short:'Drum', drums:true,
  defaults: () => { const q = { kit:0, ...KITP[0], timp:38 }; for (let L=0; L<7; L++) q['mute.'+L] = 0; return q; },
  emptyPattern: () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) }),
  toMidi(q, P){ const out = []; for (let L=0; L<7; L++){ if (P['mute.'+L]) continue; for (let i=0; i<16; i++){ const x = q.l[L][i]; if (x) out.push([i, .25, GM[L], x === 2 ? 115 : 70]); } } return out; },
  play: midi => ({ t:'hit', v:GM.indexOf(midi) >= 0 ? GM.indexOf(midi) : midi % 7 }),
  shiftKeys:['l']
};
