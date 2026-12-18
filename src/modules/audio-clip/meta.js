export default {
  type:'audio-clip', label:'Audio track', kind:'track', name:'Audio', short:'Aud',
  defaults: () => ({ gain:.8, pitch:.5, start:0, retrig:0 }),
  emptyPattern: () => ({ s:new Array(16).fill(0) }),
  toMidi: () => [],
  play: () => ({ t:'audition' }),
  shiftKeys:['s']
};
