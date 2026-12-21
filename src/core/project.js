// A project (v3): everything needed to rebuild a rack's sound and patterns.
// { v:3, rack, bpm, skin, mode:'pattern'|'song', g:{vol,swing,ret,drive},
//   tracks:[{ id, type, name, params, cur, pats:[8], ext?, ins?:[{ id, type, params }] }],   ins = pedals before the channel strip fx:[{ id, type, params }],
//   mods?:[{ id, type, params }]   modulation sources (lfo, step-mod, follower)
//   cables?:[{ src, dst, k, amt }]   amt -1..1 added to knob k of target dst, per audio block
//   chain:[{ p:{ [trackId]: patternIndex | -1 }, bars }],
//   arr?:{ bars, loop:[a,b]|null, cells:{ [trackId]:[pattern per bar | -1] }, auto:[{ id, k, label, ramp, v:[value per bar | null] }] },
//   midi?:{ cc:{ [channel:cc]: [id, key] }, clock } }
import { MODULES, MIX_DEF } from '../modules/meta.js';
import { FX } from '../fx/meta.js';
import { MOD } from '../mod/meta.js';

export const clone = o => JSON.parse(JSON.stringify(o));

// a fresh track of a module type, with defaults and empty patterns
export function newTrack(type, id, name, params = {}){
  const m = MODULES[type];
  const t = { id, type, name, params:{ ...m.defaults(), ...MIX_DEF, ...params }, cur:0, pats:Array.from({length:8}, () => m.emptyPattern()) };
  if (m.ext) t.ext = m.ext();
  t.ins = [];
  return t;
}
export function newMod(type, id, params = {}){ return { id, type, params:{ ...MOD[type].defaults, ...params } }; }
export function newFx(type, id, params = {}){ return { id, type, params:{ ...FX[type].defaults, ...params } }; }

// defaults a control resets to on double-click
export const trackDefaults = t => ({ ...MODULES[t.type].defaults(), ...MIX_DEF });
export const fxDefaults = f => FX[f.type].defaults;
export const MIX_KEYS = ['mix.lvl','mix.pan','mix.flt','mix.snd','mix.mute','mix.solo','mix.duck'];

// fill anything missing from an older or partial save
export function normalize(p, rack){
  if (!p.uid) p.uid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  p.g = { vol:.75, swing:0, ret:.75, drive:.75, ...(p.g || {}) };
  for (const t of p.tracks){
    const m = MODULES[t.type]; if (!m) continue;
    t.params = { ...m.defaults(), ...MIX_DEF, ...t.params };
    while (t.pats.length < 8) t.pats.push(m.emptyPattern());
    if (m.ext) t.ext = { ...m.ext(), ...(t.ext || {}) };
    t.ins = (t.ins || []).filter(f => FX[f.type]); for (const f of t.ins) f.params = { ...FX[f.type].defaults, ...f.params };
    t.cur = Math.min(7, Math.max(0, t.cur | 0));
  }
  p.master = p.master || [];
  p.mods = (p.mods || []).filter(m => MOD[m.type]); for (const m of p.mods) m.params = { ...MOD[m.type].defaults, ...m.params };
  p.cables = (p.cables || []).filter(c => c && c.src && c.dst && p.mods.some(m => m.id === c.src));
  for (const f of [...p.fx, ...p.master]) f.params = { ...FX[f.type].defaults, ...f.params };
  p.mode = ['song', 'arrange'].includes(p.mode) ? p.mode : 'pattern';
  if (p.arr){ p.arr = { bars:16, loop:null, cells:{}, auto:[], ...p.arr }; if (!p.arr.auto) p.arr.auto = []; }
  else if (p.mode === 'arrange') p.mode = 'pattern';
  p.skin = p.skin || rack.defaultSkin;
  return p;
}
