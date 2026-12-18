// Held chords on the six-voice synth. Pattern { r:[16] root+1 | 0 nothing | -1 release, q:[16] quality }.
import { makePoly, QI } from './poly.js';
export default { type:'poly-pad', create(D, P, io){
  const v = makePoly(D, P, 1); let aud = 0;
  const notes = (r, q) => { const root = 47 + r + P('reg', 0)*12, iv = QI[q] || QI[0], n = iv.map(i => root + i); if (n.length < 4) n.push(root + 12); n.unshift(root - 12); return n.slice(0, 6); };
  return {
    sync: v.sync,
    step(q, st){ const r = q.r[st]; if (r > 0) v.play(notes(r - 1, q.q[st]), false); else if (r === -1) v.off(); },
    tick(){ if (aud > 0 && !io.playing() && --aud <= 0) v.off(); return v.tick(); },
    msg(m){ if (m.t === 'chord'){ v.play(notes(m.r - 1, m.q), false); aud = D.sr*1.2; } },
    stop(){ v.off(); }, clear(){ v.off(); }
  };
}};
