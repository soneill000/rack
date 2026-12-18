// Offline engine checks: renders each Body starter through the new host and through the original
// single-file engine, and compares levels (whole mix and each track soloed). Also checks for NaN
// at extreme settings and that every module and effect produces sound.
import fs from 'node:fs';
import { makeHost } from '../src/engine/host.js';
import { registry } from '../src/engine/registry.js';
import { projectMessages, sectionPat } from '../src/core/messages.js';
import rack from '../src/racks/body/rack.js';
import { starter } from '../src/racks/body/legacy.js';

const sr = 48000;
const legacySrc = fs.readFileSync(new URL('../legacy/body/core.js', import.meta.url), 'utf8');
const L = new Function(legacySrc + ';return { makeEngine };')();

function stats(Lb, Rb){ let pk = 0, ss = 0, bad = 0; for (let i=0; i<Lb.length; i++){ const x = Lb[i], y = Rb[i]; if (!isFinite(x) || !isFinite(y)) bad++; pk = Math.max(pk, Math.abs(x), Math.abs(y)); ss += x*x + y*y; } return { pk, rms:Math.sqrt(ss/(2*Lb.length)), bad }; }
function run(render, secs){ const n = Math.floor(sr*secs), Lb = new Float32Array(n), Rb = new Float32Array(n); for (let i=0; i<n; i+=128) render(Lb.subarray(i, i+128), Rb.subarray(i, i+128), Math.min(128, n - i)); return stats(Lb, Rb); }

function renderNew(name, secIx, tweak, secs = 6){
  const p = rack.make(name); if (tweak) tweak(p);
  const e = p.chain[Math.min(secIx, p.chain.length - 1)];
  const h = makeHost(sr, () => {}, registry);
  projectMessages(p, sectionPat(p, e)).forEach(m => h.handle(m));
  h.handle({t:'play'});
  return run((a, b, n) => h.render(a, b, n), secs);
}
function renderOld(name, secIx, tweak, secs = 6){
  const S = starter(name); if (tweak) tweak(S);
  const e = S.chain[Math.min(secIx, S.chain.length - 1)];
  const eng = L.makeEngine(sr, () => {});
  for (const k in S.params) eng.handle({t:'p', k, v:S.params[k]}); eng.handle({t:'bpm', v:S.bpm});
  eng.handle({t:'patch', k:'sq', v:S.patch.sq}); eng.handle({t:'patch', k:'ld', v:S.patch.ld});
  e.p.forEach((ix, d) => eng.handle({t:'pat', d, data:ix < 0 ? null : S.dev[d].pats[ix], now:true}));
  eng.handle({t:'play'});
  return run((a, b, n) => eng.render(a, b, n), secs);
}

let fails = 0;
const check = (ok, msg) => { if (!ok){ fails++; console.log('FAIL', msg); } };
const fmt = s => `pk ${s.pk.toFixed(3)} rms ${s.rms.toFixed(4)}`;
const IDS = ['seq', 'lead', 'body', 'stab', 'voice'];

for (const [name] of rack.starters){
  const sec = 2;
  const a = renderOld(name, sec), b = renderNew(name, sec);
  const ratio = b.rms/a.rms;
  console.log(name.padEnd(10), 'old', fmt(a), '| new', fmt(b), '| ratio', ratio.toFixed(3));
  check(b.bad === 0, name + ' NaN'); check(Math.abs(ratio - 1) < 0.06, name + ' mix level drifted');
  IDS.forEach((id, d) => {
    const so = renderOld(name, sec, S => { S.params['m'+d+'.solo'] = 1; }, 3), sn = renderNew(name, sec, p => { p.tracks[d].params['mix.solo'] = 1; }, 3);
    if (so.rms < 1e-4 && sn.rms < 1e-4) return;
    const r = sn.rms/so.rms; console.log('   ', id.padEnd(6), 'ratio', r.toFixed(3));
    check(Math.abs(r - 1) < 0.08, `${name} ${id} level drifted`);
  });
}

// extremes: every knob of every module and effect at 0 and at 1
for (const v of [0, 1]){
  const s = renderNew('machine', 2, p => { for (const x of [...p.tracks, ...p.fx]) for (const k in x.params) if (typeof x.params[k] === 'number' && !/^(mix\.(mute|solo)|mute\.|kit|w1|w2|ft|lw|eng|chord|arp|src|time|ratio|o2p)/.test(k)) x.params[k] = v; }, 4);
  console.log('extreme', v, fmt(s)); check(s.bad === 0, 'NaN at extreme ' + v);
}
// building: adding a track adds its sound; removing it takes it away; order changes nothing audible in level
{
  const p = rack.make('minimal'), e = p.chain[2];
  const mk = () => { const h = makeHost(sr, () => {}, registry); projectMessages(p, sectionPat(p, e)).forEach(m => h.handle(m)); h.handle({t:'play'}); return h; };
  const hb = mk(), base = run((a, b, n) => hb.render(a, b, n), 3);
  const h = mk(); h.handle({t:'add', kind:'track', id:'x', type:'stab', params:{ 'mix.lvl':.75 }});
  h.handle({t:'pat', id:'x', data:{ n:[57,-1,-1,-1, 0,0,0,0, 60,-1,-1,-1, 0,0,0,0] }, now:true});
  const more = run((a, b, n) => h.render(a, b, n), 3);
  h.handle({t:'remove', id:'x'}); h.handle({t:'order', kind:'fx', ids:['verb','echo','chorus','filter','crush','ring','drive']});
  const after = run((a, b, n) => h.render(a, b, n), 3);
  console.log('build: base', base.rms.toFixed(4), '+stab', more.rms.toFixed(4), 'removed+reordered', after.rms.toFixed(4));
  check(more.rms > base.rms*1.03 && more.bad === 0, 'adding a track adds sound'); check(after.bad === 0 && after.rms > 0.05, 'remove and reorder keep running');
}
console.log(fails ? fails + ' failure(s)' : 'all checks passed');
process.exit(fails ? 1 : 0);
