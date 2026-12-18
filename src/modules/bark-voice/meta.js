export const SYLN = ['HA','HEY','HO','GO','DA','JA','OI','KA'];
export default {
  type:'bark-voice', label:'Bark voice', kind:'track', name:'Voice', short:'Voc',
  defaults: () => ({ src:0, pitch:.45, len:.22, form:.5, rasp:.35, mega:.55, drive:.45, crush:0 }),
  emptyPattern: () => ({ v:new Array(16).fill(0) }),
  toMidi(q){ const out = []; for (let i=0; i<16; i++){ const v = q.v[i]; if (v) out.push([i, .5, 59 + v, 100]); } return out; },
  play: midi => ({ t:'say', v:midi % 8 }),
  shiftKeys:['v']
};
