// Melody on the cheap-keyboard synth; Voicing turns each note into a shape (octave, fifth, triad…).
// Pattern { n:[16] midi | 0 rest | -1 hold }.
import { makePoly } from './poly.js';
import { SHAPES } from './data.js';
export default { type:'home-keys', create(D, P, io){
  const v = makePoly(D, P); let aud = 0;
  const notes = m => (SHAPES[P('chord', 0)] || SHAPES[0]).map(i => m + i);
  return {
    sync: v.sync,
    step(q, st){ const n = q.n[st]; if (n > 0) v.play(notes(n)); else if (n === 0) v.off(); },
    tick(){ if (aud > 0 && !io.playing() && --aud <= 0) v.off(); return v.tick(); },
    msg(m){ if (m.t === 'note'){ v.play(notes(m.midi)); aud = D.sr*0.7; } },
    stop(){ v.off(); }, clear(){ v.off(); }
  };
}};
