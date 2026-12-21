// Held chords on the cheap-keyboard synth. Pattern { r:[16] root+1 | 0 nothing | -1 release, q:[16] quality }.
import { makePoly } from '../home-keys/poly.js';
import { QI } from '../home-keys/data.js';
export default { type:'home-pad', create(D, P, io){
  const v = makePoly(D, P); let aud = 0;
  const notes = (r, q) => { const root = 47 + r + P('reg', 0)*12, iv = QI[q] || QI[0], n = iv.map(i => root + i); if (n.length < 4) n.push(root + 12); n.unshift(root - 12); return n.slice(0, 5); };
  return {
    sync: v.sync,
    step(q, st){ const r = q.r[st]; if (r > 0) v.play(notes(r - 1, q.q[st])); else if (r === -1) v.off(); },
    tick(){ if (aud > 0 && !io.playing() && --aud <= 0) v.off(); return v.tick(); },
    msg(m){ if (m.t === 'chord'){ v.play(notes(m.r - 1, m.q)); aud = D.sr*1.2; } },
    stop(){ v.off(); }, clear(){ v.off(); }
  };
}};
