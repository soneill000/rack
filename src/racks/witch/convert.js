// Converts the Witch Rack's original state (its saves and starters) into a v3 project.
import { newTrack, newFx } from '../../core/project.js';

const TR = ['drag', 'voice', 'pads', 'lead', 'b808', 'drums'];
const PRE = { dg:'drag', vo:'voice', p:'pads', l:'lead', b8:'b808', dk:'drums' };
const KEYMAP = {
  'fx.pump':['pump','depth'], 'fx.prel':['pump','release'], 'fx.blow':['blow','amount'], 'fx.shift':['screw','amount'], 'fx.semi':['screw','semi'],
  'fx.cut':['filter','cut'], 'fx.res':['filter','res'], 'fx.hp':['filter','hp'],
  'g.dtime':['echo','time'], 'g.dfb':['echo','fb'], 'fx.dtone':['echo','tone'], 'fx.dlv':['echo','level'],
  'fx.verb':['haze','level'], 'fx.size':['haze','size'], 'fx.damp':['haze','bright'],
  'fx.stop':['tapestop','speed'], 'fx.wow':['vhs','wow'], 'fx.sat':['vhs','sat'], 'fx.hiss':['vhs','hiss'], 'fx.age':['vhs','age'],
  'fx.ret':['g','ret'], 'g.vol':['g','vol'], 'g.swing':['g','swing'] };
export const TRACKS = [['drag','chop-sampler','DR▲G'], ['voice','witch-voice','V◯ICE'], ['pads','poly-pad','P▲DS'], ['lead','poly-lead','L3▲D'], ['b808','sub-808','8Ø8'], ['drums','trap-kit','†DRUMS†']];
const FXC = [['pump','pump'], ['blow','blowout'], ['screw','pitch-down'], ['filter','filter', { res:.2 }], ['echo','echo', { tbase:500 }], ['haze','hall-reverb']];
const MASTER = [['tapestop','tape-stop'], ['vhs','vhs']];
const DUCK = ['drag', 'voice', 'pads', 'lead'];

export function mapKey(k){
  if (KEYMAP[k]) return KEYMAP[k];
  let m = /^m(\d)\.(\w+)$/.exec(k); if (m) return TR[+m[1]] ? [TR[+m[1]], 'mix.' + m[2]] : null;
  m = /^dm\.(\d)$/.exec(k); if (m) return ['drums', 'mute.' + m[1]];
  m = /^(dg|vo|p|l|b8|dk)\.(\w+)$/.exec(k); if (m) return [PRE[m[1]], m[2]];
  return null;
}
export function fromLegacy(L){
  const tracks = TRACKS.map(([id, type, name]) => newTrack(type, id, name));
  for (const t of tracks) if (DUCK.includes(t.id)) t.params['mix.duck'] = 1;
  const fx = FXC.map(([id, type, p]) => newFx(type, id, p)), master = MASTER.map(([id, type]) => newFx(type, id));
  const g = { vol:.75, swing:0, ret:.75, drive:.8, seed:333 };
  const by = Object.fromEntries([...tracks, ...fx, ...master].map(x => [x.id, x]));
  for (const [k, v] of Object.entries(L.params || {})){ const r = mapKey(k); if (!r) continue; if (r[0] === 'g') g[r[1]] = v; else by[r[0]].params[r[1]] = v; }
  tracks.forEach((t, d) => { const dv = L.dev && L.dev[d]; if (dv){ t.cur = dv.cur || 0; t.pats = dv.pats.map(p => JSON.parse(JSON.stringify(p))); } });
  const chain = (L.chain || []).map(e => ({ p:Object.fromEntries(TR.map((id, d) => [id, e.p[d] ?? -1])), bars:e.bars }));
  return { v:3, rack:'witch', bpm:L.bpm || 140, skin:L.skin, mode:L.mode || 'pattern', g, tracks, fx, master, chain };
}
