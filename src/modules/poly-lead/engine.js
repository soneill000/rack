// Melody line on the six-voice synth, with glide between held notes. Pattern { n:[16] midi | 0 rest | -1 hold }.
import { makePoly } from '../poly-pad/poly.js';
export default { type:'poly-lead', create(D, P, io){
  const v = makePoly(D, P, 2.4); let aud = 0;
  return {
    sync: v.sync,
    step(q, st){ const n = q.n[st]; if (n > 0) v.play([n], q.n[(st + 15) & 15] !== 0); else if (n === 0) v.off(); },
    tick(){ if (aud > 0 && !io.playing() && --aud <= 0) v.off(); return v.tick(); },
    msg(m){ if (m.t === 'note'){ v.play([m.midi], false); aud = D.sr*0.6; } },
    stop(){ v.off(); }, clear(){ v.off(); }
  };
}};
