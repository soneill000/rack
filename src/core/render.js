// Offline render: plays one pass of the project through the same host and conductor as live playback,
// faster than real time, in slices so the page stays responsive. Returns { L, R, sr }.
import { makeHost } from '../engine/host.js';
import { registry } from '../engine/registry.js';
import { projectMessages, sectionPat } from './messages.js';
import { makeConductor } from './conductor.js';

export async function renderOffline(project, { sr = 48000, tapes = new Map(), solo = null, tail = 2.5, onProgress } = {}){
  const p = JSON.parse(JSON.stringify(project));
  if (solo) for (const t of p.tracks) t.params['mix.solo'] = t.id === solo ? 1 : 0;
  let cond;
  const h = makeHost(sr, m => { if (m.t === 's' && cond) cond.step(m.s); }, registry);
  const send = m => h.handle(m);
  projectMessages(p, sectionPat(p, null)).forEach(send);
  for (const [id, tp] of tapes) send({t:'msg', id, m:{t:'buf', data:new Float32Array(tp.data)}});
  cond = makeConductor(() => p, send);
  cond.start(); send({t:'play'});
  const body = Math.round(cond.length()*16*sr*15/p.bpm), n = body + Math.round(tail*sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  let i = 0, ended = false;
  while (i < n){
    const end = Math.min(n, i + sr);   // one second per slice
    while (i < end){
      if (!ended && i >= body){ ended = true; for (const t of p.tracks) send({t:'pat', id:t.id, data:null, now:true}); }
      const k = Math.min(128, end - i, ended || i + 128 <= body ? 128 : body - i);
      h.render(L.subarray(i, i + k), R.subarray(i, i + k), k); i += k;
    }
    if (onProgress) onProgress(i/n);
    await new Promise(r => setTimeout(r, 0));
  }
  return { L, R, sr };
}
