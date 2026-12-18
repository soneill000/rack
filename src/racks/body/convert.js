// Converts the Body Rack's original state (v1 and v2 saves, and the starters) into a v3 project.
import { newTrack, newFx } from '../../core/project.js';
import { baseState } from './legacy.js';

const TR = ['seq', 'lead', 'body', 'stab', 'voice'];
const PRE = { sq:'seq', ld:'lead', bd:'body', st:'stab', vo:'voice' };
const KEYMAP = {
  'fx.drive':['drive','amount'], 'fx.ring':['ring','amount'], 'fx.rfreq':['ring','freq'], 'fx.crush':['crush','amount'],
  'fx.cut':['filter','cut'], 'fx.res':['filter','res'], 'fx.hp':['filter','hp'], 'fx.chorus':['chorus','amount'], 'fx.crate':['chorus','rate'],
  'g.dtime':['echo','time'], 'g.dfb':['echo','fb'], 'fx.dlv':['echo','level'], 'fx.dtone':['echo','tone'],
  'fx.verb':['verb','level'], 'fx.size':['verb','size'], 'fx.damp':['verb','bright'], 'fx.gate':['verb','gate'],
  'fx.ret':['g','ret'], 'g.vol':['g','vol'], 'g.swing':['g','swing'] };
export const FX_CHAIN = [['drive','drive'], ['ring','ring'], ['crush','crush'], ['filter','filter'], ['chorus','chorus'], ['echo','echo'], ['verb','gated-reverb']];
export const TRACKS = [['seq','ms-mono','Sequence'], ['lead','ms-mono','Lead'], ['body','body-kit','Body'], ['stab','stab','Stab'], ['voice','bark-voice','Voice']];

// flat legacy key -> [id, key]
export function mapKey(k){
  if (KEYMAP[k]) return KEYMAP[k];
  let m = /^m(\d)\.(\w+)$/.exec(k); if (m) return TR[+m[1]] ? [TR[+m[1]], 'mix.' + m[2]] : null;
  m = /^bm\.(\d)$/.exec(k); if (m) return ['body', 'mute.' + m[1]];
  m = /^(sq|ld|bd|st|vo)\.(\w+)$/.exec(k); if (m) return [PRE[m[1]], m[2]];
  return null;
}

export function fromV2(L){
  const tracks = TRACKS.map(([id, type, name]) => newTrack(type, id, name));
  const fx = FX_CHAIN.map(([id, type]) => newFx(type, id));
  const g = { vol:.75, swing:0, ret:.75, drive:.75 };
  const by = Object.fromEntries([...tracks, ...fx].map(x => [x.id, x]));
  for (const [k, v] of Object.entries(L.params || {})){ const r = mapKey(k); if (!r) continue; if (r[0] === 'g') g[r[1]] = v; else by[r[0]].params[r[1]] = v; }
  tracks.forEach((t, d) => { const dv = L.dev && L.dev[d]; if (dv){ t.cur = dv.cur || 0; t.pats = dv.pats.map(p => JSON.parse(JSON.stringify(p))); } });
  for (const [pre, id] of [['sq','seq'], ['ld','lead']]){ const t = by[id];
    t.ext = { patch:((L.patch || {})[pre] || []).map(c => c.slice()), pname:(L.pname || {})[pre] ?? 0, bay:!!(L.bay || {})[pre] }; }
  const chain = (L.chain || []).map(e => ({ p:Object.fromEntries(TR.map((id, d) => [id, e.p[d] ?? -1])), bars:e.bars }));
  return { v:3, rack:'body', bpm:L.bpm || 124, skin:L.skin, mode:L.mode || 'pattern', g, tracks, fx, chain };
}

// the first Body Rack had four rows (no Lead)
export function v1toV2(raw){
  const S2 = baseState();
  S2.bpm = raw.bpm || 124; S2.skin = raw.skin; S2.mode = raw.mode || 'pattern';
  S2.dev[0] = raw.dev[0]; S2.dev[2] = raw.dev[1]; S2.dev[3] = raw.dev[2]; S2.dev[4] = raw.dev[3];
  S2.chain = raw.chain.map(e => ({ p:[e.p[0], -1, e.p[1], e.p[2], e.p[3]], bars:e.bars }));
  const rp = raw.params || {};
  for (const k in rp){ if (/^(bd|st|vo|fx|g|bm)\./.test(k)) S2.params[k] = rp[k]; }
  [[0,0],[1,2],[2,3],[3,4]].forEach(([a, b]) => ['lvl','pan','flt','snd','mute','solo'].forEach(x => { if (('m'+a+'.'+x) in rp) S2.params['m'+b+'.'+x] = rp['m'+a+'.'+x]; }));
  ['cut','peak','hp','env','acc','drive','gate','glide','sub','det'].forEach(x => { if (('sq.'+x) in rp) S2.params['sq.'+x] = rp['sq.'+x]; });
  return S2;
}
