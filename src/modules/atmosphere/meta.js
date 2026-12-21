export const TEXN = ['None','Cave drips','Wind','Night forest','Fire','Rain','Thunderstorm','Crypt'];
export default {
  type:'atmosphere', label:'Atmosphere (textures and tape)', kind:'track', name:'Atmosphere', short:'Atm',
  defaults: () => ({ tex:1, lvl:.45, tone:.6, motion:.4, pitch:.5, rev:0, len:1 }),
  emptyPattern: () => ({ v:new Array(16).fill(0) }),
  toMidi(q){ const out = []; for (let i=0; i<16; i++) if (q.v[i]) out.push([i, .5, 59 + q.v[i], 100]); return out; },
  play: midi => ({ t:'slice', v:midi % 8 }),
  shiftKeys:['v']
};
