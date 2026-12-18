// Mod-matrix names and the preset bank for the MS-style mono.
export const SRCN = ['LFO','EG 1','EG 2','Noise','Random','Accent','Key','VCO 2'];
export const DSTN = ['Pitch','VCO 2 pitch','Pulse width','LP cutoff','HP cutoff','Peak','Amp','Drive'];
export const SYN_DEF = { w1:0, pw:.5, w2:0, o2p:0, det:.3, l1:1, l2:.4, sub:.3, nz:0, sync:0, hp:.1, hpq:.1, ft:0, cut:.35, peak:.55, env:.55,
  e1a:0, e1d:.3, e1s:0, e2a:0, e2d:.5, e2s:.8, e2r:.08, lw:0, lr:.5, acc:.6, gate:.55, glide:0, drive:.35 };
// [name, settings, cables [source, destination, amount]]
export const PRESETS = [
  ['DAF run', { w1:0, l2:.35, det:.35, sub:.3, ft:0, cut:.35, peak:.55, env:.55, e1d:.3 }, []],
  ['Body pulse', { w1:1, pw:.35, o2p:-12, l2:.5, det:.2, sub:0, ft:1, cut:.3, peak:.35, env:.6, e1d:.22, e2d:.35, e2s:.6, gate:.5, drive:.25, acc:.5 }, []],
  ['Gallop growl', { w2:1, l2:.6, det:.5, sub:.4, ft:2, cut:.32, peak:.45, env:.55, e1d:.28, drive:.6 }, []],
  ['Screamer', { o2p:12, l2:.25, sub:.2, ft:0, cut:.28, peak:.9, env:.8, e1d:.25, drive:.7, acc:1, gate:.5 }, [[5,5,.25]]],
  ['Ring clang', { w1:1, w2:3, o2p:7, l1:.5, l2:.9, det:.1, ft:0, cut:.45, peak:.5, env:.5, e1d:.25, drive:.5 }, [[0,1,.06]]],
  ['Hollow square', { w1:1, pw:.5, w2:2, o2p:-12, l2:.5, sub:0, ft:1, cut:.42, peak:.2, env:.3, e1d:.4, e1s:.3, e2d:.6, e2s:.75, e2r:.25, gate:.85, drive:.1, acc:.3 }, []],
  ['Darkwave saw', { l2:.8, det:.55, sub:.35, ft:2, cut:.3, peak:.3, env:.35, e1d:.5, e1s:.2, e2d:.7, e2s:.85, e2r:.2, glide:.1, gate:.9, drive:.3, lr:.3 }, [[0,3,.05]]],
  ['Sync sweep', { o2p:12, l1:.3, l2:1, sync:1, ft:0, cut:.55, peak:.4, env:.4, e1d:.45, drive:.4 }, [[1,1,.4]]],
  ['Wobble', { w2:1, o2p:-12, l2:.5, ft:2, cut:.3, peak:.6, env:.2, e2s:1, gate:.95, lw:0, lr:.55 }, [[0,3,.3]]],
  ['S&H bleeps', { w1:1, pw:.3, l2:0, sub:0, ft:0, cut:.45, peak:.7, env:.3, e1d:.15, lw:3, lr:.62, gate:.5 }, [[0,3,.45]]],
  ['Cold lead', { w1:1, pw:.3, o2p:12, l2:.35, det:.2, sub:0, ft:1, cut:.55, peak:.25, env:.35, e1a:.15, e1d:.5, e1s:.4, e2a:.12, e2d:.6, e2s:.85, e2r:.4, glide:.18, gate:.9, lr:.45, drive:.15, acc:.3 }, [[0,0,.012]]],
  ['Minimal synth lead', { w1:1, pw:.5, w2:2, o2p:12, l2:.4, sub:0, ft:1, cut:.7, peak:.15, env:.2, e1d:.3, e2d:.4, e2s:.7, e2r:.2, gate:.6, drive:.1 }, []],
  ['Brass lead', { l2:.9, det:.55, sub:0, ft:2, cut:.4, peak:.25, env:.5, e1a:.25, e1d:.5, e1s:.5, e2a:.1, e2s:.9, e2r:.3, gate:.9, glide:.05 }, [[0,0,.008]]],
  ['Wind & static', { w1:3, l2:0, sub:0, nz:.6, hp:.45, hpq:.6, ft:0, cut:.6, peak:.85, env:.3, e2a:.3, e2s:.8, e2r:.5, gate:.95, lr:.25 }, [[0,3,.3],[4,3,.25]]],
  ['Sub drone', { w1:2, w2:2, o2p:-12, l2:.6, sub:.6, ft:2, cut:.25, peak:.2, env:.1, e2a:.2, e2s:1, e2r:.6, gate:1 }, []],
  ['Cross-mod snarl', { w2:1, o2p:7, l2:.3, ft:0, cut:.4, peak:.6, env:.4, e1d:.3, drive:.5 }, [[7,3,.25],[7,0,.03]]] ];
export const presetVals = i => Object.assign({}, SYN_DEF, PRESETS[i][1]);
