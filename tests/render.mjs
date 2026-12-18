// Offline engine checks: renders each Body starter through the new host and through the original
// single-file engine, and compares levels (whole mix and each track soloed). Also checks for NaN
// at extreme settings and that every module and effect produces sound.
import fs from 'node:fs';
import { makeHost } from '../src/engine/host.js';
import { registry } from '../src/engine/registry.js';
import { projectMessages, sectionPat } from '../src/core/messages.js';
import rack from '../src/racks/body/rack.js';
import { starter } from '../src/racks/body/legacy.js';
import { renderOffline } from '../src/core/render.js';
import { makeConductor, autoValue, timeline } from '../src/core/conductor.js';
import { wav, zip, midiFile } from '../src/core/encode.js';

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
// playlist: bars switch patterns on time, the loop wraps, automation reaches the engine
{
  const p = rack.make('minimal'); p.mode = 'arrange';
  p.arr = { bars:8, loop:[2, 3], cells:{ seq:[0,0,1,2,-1,-1,-1,-1], body:[0,1,2,3,-1,-1,-1,-1] }, auto:[{ id:'seq', k:'cut', ramp:true, v:[null,null,0.1,0.9] }] };
  const sent = []; let cond;
  const h = makeHost(sr, m => { if (m.t === 's') cond.step(m.s); }, registry);
  const send = m => { sent.push(m); h.handle(m); };
  projectMessages(p, () => null).forEach(send);
  cond = makeConductor(() => p, send); cond.start(); send({t:'play'});
  const bars = [];
  for (let k=0; k<5; k++){ run((a, b, n) => h.render(a, b, n), 60/p.bpm*4); bars.push(cond.state.bar); }
  console.log('playlist bars visited', bars.join(','));
  check(bars.join(',') === '2,3,2,3,2', 'playlist loop 3–4 plays and wraps');
  const cuts = sent.filter(m => m.t === 'p' && m.k === 'cut').map(m => m.v);
  check(cuts.length > 8 && Math.min(...cuts) <= 0.11 && Math.max(...cuts) > 0.8, 'automation ramps the cutoff (' + cuts.length + ' updates)');
  check(autoValue(p.arr.auto[0], 2*16 + 8) === 0.5, 'ramp is halfway at mid-bar');
  check(timeline(p).length === 2, 'MIDI timeline covers the loop');
}
// offline render: length, tail, solo, and file encoders
{
  const p = rack.make('belgian'); p.mode = 'song';
  const r = await renderOffline(p, { sr:22050 });
  const bars = p.chain.reduce((a, e) => a + e.bars, 0), expect = Math.round(bars*16*22050*15/p.bpm + 2.5*22050);
  const s = stats(r.L, r.R); console.log('offline song', bars, 'bars', (r.L.length/22050).toFixed(1) + 's', fmt(s));
  check(r.L.length === expect && s.bad === 0 && s.rms > 0.05, 'offline render: length, finite, audible');
  const tailRms = stats(r.L.subarray(r.L.length - 4000), r.R.subarray(r.R.length - 4000)).rms;
  check(tailRms < s.rms*0.2, 'render ends with a decaying tail');
  const st = await renderOffline(p, { sr:22050, solo:'body' }); const ss = stats(st.L, st.R);
  check(ss.rms > 0.02 && ss.rms < s.rms, 'stem render (drums alone) is quieter than the mix');
  const w = wav(r); check(w.length === 44 + r.L.length*4 && String.fromCharCode(...w.subarray(0, 4)) === 'RIFF', 'WAV header and size');
  const z = zip([{ name:'a.wav', data:w.subarray(0, 100) }, { name:'b.wav', data:w.subarray(0, 50) }]);
  check(z[0] === 0x50 && z[1] === 0x4b && new DataView(z.buffer).getUint32(z.length - 22, true) === 0x06054b50, 'ZIP structure');
  const m = midiFile([{ name:'x', channel:0, notes:[[0, 24, 60, 100], [24, 24, 62, 90]] }], 120);
  check(String.fromCharCode(...m.subarray(0, 4)) === 'MThd' && m[11] === 2, 'MIDI header with tempo track + 1');
}
// audio track: a loaded clip plays on its trigger and continues across an empty pattern
{
  const h = makeHost(sr, () => {}, registry); h.handle({t:'p', id:'g', k:'vol', v:.75});
  h.handle({t:'add', kind:'track', id:'a', type:'audio-clip', params:{ 'mix.lvl':.75 }});
  const clip = new Float32Array(sr*3); for (let i=0; i<clip.length; i++) clip[i] = Math.sin(i*0.05)*0.5;
  h.handle({t:'msg', id:'a', m:{t:'buf', data:clip}});
  h.handle({t:'pat', id:'a', data:{ s:[1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0] }, now:true}); h.handle({t:'bpm', v:120}); h.handle({t:'play'});
  const a = run((x, y, n) => h.render(x, y, n), 1.9);
  h.handle({t:'pat', id:'a', data:{ s:new Array(16).fill(0) }, now:true});
  const b = run((x, y, n) => h.render(x, y, n), 0.8);
  h.handle({t:'pat', id:'a', data:null, now:true}); run((x, y, n) => h.render(x, y, n), 0.1);
  const c = run((x, y, n) => h.render(x, y, n), 0.5);
  console.log('audio clip rms: playing', a.rms.toFixed(3), 'carried on', b.rms.toFixed(3), 'cleared', c.rms.toFixed(4));
  check(a.rms > 0.1 && b.rms > 0.1 && c.rms < 1e-3, 'audio clip starts, carries on, stops');
}
// ----- Witch Rack: new modules vs the original engine, per starter and per track -----
{
  const witch = (await import('../src/racks/witch/rack.js')).default;
  const { starter:wStarter } = await import('../src/racks/witch/legacy.js');
  const { genSource } = await import('../src/modules/chop-sampler/source.js');
  const WL = new Function(fs.readFileSync(new URL('../legacy/witch/core.js', import.meta.url), 'utf8') + ';return { makeEngine };')();
  const IDS = ['drag', 'voice', 'pads', 'lead', 'b808', 'drums'];
  const src = P => genSource(P >= 4 ? 0 : P, 2, 0, 0);
  function oldW(name, sec, tweak, secs){
    const S = wStarter(name); if (tweak) tweak(S); const e = S.chain[Math.min(sec, S.chain.length - 1)];
    const eng = WL.makeEngine(sr, () => {}); for (const k in S.params) eng.handle({t:'p', k, v:S.params[k]}); eng.handle({t:'bpm', v:S.bpm});
    eng.handle({t:'buf', data:genSource(S.params['dg.src'] >= 4 ? 0 : S.params['dg.src'], S.params['dg.key'], S.bpm, sr)});
    e.p.forEach((ix, d) => eng.handle({t:'pat', d, data:ix < 0 ? null : S.dev[d].pats[ix], now:true})); eng.handle({t:'play'});
    return run((a, b, n) => eng.render(a, b, n), secs);
  }
  function newW(name, sec, tweak, secs){
    const p = witch.make(name); if (tweak) tweak(p); const e = p.chain[Math.min(sec, p.chain.length - 1)];
    const h = makeHost(sr, () => {}, registry); projectMessages(p, sectionPat(p, e)).forEach(m => h.handle(m));
    const d = p.tracks[0].params; h.handle({t:'msg', id:'drag', m:{t:'buf', data:genSource(d.src >= 4 ? 0 : d.src, d.key, p.bpm, sr)}});
    h.handle({t:'play'}); return run((a, b, n) => h.render(a, b, n), secs);
  }
  for (const [name] of witch.starters){
    const a = oldW(name, 2, null, 5), b = newW(name, 2, null, 5), r = b.rms/a.rms;
    console.log('witch', name.padEnd(10), 'old', fmt(a), '| new', fmt(b), '| ratio', r.toFixed(3));
    check(b.bad === 0 && Math.abs(r - 1) < 0.02, 'witch ' + name + ' mix level');
    IDS.forEach((id, d) => { const so = oldW(name, 2, S => { S.params['m'+d+'.solo'] = 1; }, 2.5), sn = newW(name, 2, p => { p.tracks[d].params['mix.solo'] = 1; }, 2.5);
      if (so.rms < 1e-4 && sn.rms < 1e-4) return; const q = sn.rms/so.rms; if (!(Math.abs(q - 1) <= 0.005)) console.log('    ', id, 'old', fmt(so), 'new', fmt(sn), 'bad', so.bad, sn.bad); check(Math.abs(q - 1) < 0.03, `witch ${name} ${id} level`); });
  }
}
console.log(fails ? fails + ' failure(s)' : 'all checks passed');
process.exit(fails ? 1 : 0);
