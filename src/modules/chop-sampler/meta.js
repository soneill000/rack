export const SRCN = ['Ghost choir','Music box','Organ hymn','Detuned arp','Your tape'];
export const DFX = ['','⟲','◀','↘','×'];
export const DFXN = ['plays on','stutter','reverse','tape stop','gate off'];
export default {
  type:'chop-sampler', label:'Chop & screw sampler', kind:'track', name:'Drag', short:'Drag',
  defaults: () => ({ src:0, key:2, screw:.5, wob:.25, grit:.15, tone:.7, stut:0 }),
  emptyPattern: () => ({ s:new Array(16).fill(-1), f:new Array(16).fill(0) }),
  toMidi(q){ const out = []; for (let i=0; i<16; i++) if (q.s[i] >= 0) out.push([i, .5, 48 + q.s[i], 100]); return out; },
  play: midi => ({ t:'slice', v:midi % 16 }),
  shiftKeys:['s','f']
};
