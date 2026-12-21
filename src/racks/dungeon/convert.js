// Converts the Dungeon Rack's original state (its saves and starters) into a v3 project.
import { newTrack, newFx } from '../../core/project.js';
import { defaultParams } from './legacy.js';

const TR = ['keys', 'pad', 'chip', 'bass', 'drums', 'atmos'];
const PRE = { k:'keys', p:'pad', ch:'chip', bs:'bass', dr:'drums', at:'atmos' };
// effect keys move to their effect; instrument keys (k.*, p.*, ch.*, bs.*, dr.*, at.*) keep their names on their track
const KEYMAP = {
  'fx.crush':['crush','amount'], 'fx.cut':['filter','cut'], 'fx.res':['filter','res'], 'fx.hp':['filter','hp'], 'fx.chorus':['chorus','amount'],
  'g.dtime':['echo','time'], 'g.dfb':['echo','fb'], 'fx.dtone':['echo','tone'], 'fx.dlv':['echo','level'],
  'fx.hall':['hall','level'], 'fx.size':['hall','size'], 'fx.damp':['hall','bright'],
  'fx.wow':['tape','wow'], 'fx.sat':['tape','sat'], 'fx.hiss':['tape','hiss'], 'fx.age':['tape','age'],
  'fx.ret':['g','ret'], 'g.vol':['g','vol'], 'g.swing':['g','swing'] };
export const TRACKS = [['keys','home-keys','Keys'], ['pad','home-pad','Pad'], ['chip','chip-channel','Chip'], ['bass','drone-bass','Bass'], ['drums','dungeon-kit','Drums'], ['atmos','atmosphere','Atmosphere']];
// the original bus order: crush → filter → chorus → echo → hall; then the cassette on the whole mix
const FXC = [['crush','crush', { hmax:24 }], ['filter','filter', { res:.2 }], ['chorus','ensemble'], ['echo','echo', { tbase:500, max:2.6 }], ['hall','hall-reverb']];
const MASTER = [['tape','cassette']];

export function mapKey(k){
  if (KEYMAP[k]) return KEYMAP[k];
  let m = /^m(\d)\.(\w+)$/.exec(k); if (m) return TR[+m[1]] ? [TR[+m[1]], 'mix.' + m[2]] : null;
  m = /^dm\.(\d)$/.exec(k); if (m) return ['drums', 'mute.' + m[1]];
  m = /^(k|p|ch|bs|dr|at)\.(\w+)$/.exec(k); if (m) return [PRE[m[1]], m[2]];
  return null;
}
export function fromLegacy(L){
  const tracks = TRACKS.map(([id, type, name]) => newTrack(type, id, name));
  const fx = FXC.map(([id, type, p]) => newFx(type, id, p)), master = MASTER.map(([id, type]) => newFx(type, id));
  const g = { vol:.75, swing:0, ret:.75, drive:.8, seed:666 };
  const by = Object.fromEntries([...tracks, ...fx, ...master].map(x => [x.id, x]));
  // the original filled missing keys from its defaults on load
  for (const [k, v] of Object.entries({ ...defaultParams(), ...(L.params || {}) })){ const r = mapKey(k); if (!r) continue; if (r[0] === 'g') g[r[1]] = v; else by[r[0]].params[r[1]] = v; }
  tracks.forEach((t, d) => { const dv = L.dev && L.dev[d]; if (dv){ t.cur = dv.cur || 0; t.pats = dv.pats.map(p => JSON.parse(JSON.stringify(p))); } });
  const chain = (L.chain || []).map(e => ({ p:Object.fromEntries(TR.map((id, d) => [id, e.p[d] ?? -1])), bars:e.bars }));
  return { v:3, rack:'dungeon', bpm:L.bpm || 72, skin:L.skin, mode:L.mode || 'pattern', g, tracks, fx, master, chain };
}
