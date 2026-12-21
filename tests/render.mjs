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
import { FX } from '../src/fx/meta.js';
import { MOD } from '../src/mod/meta.js';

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
// ----- Dungeon Rack: new modules vs the original engine, per starter, per track, per voice and kit, and at the extremes -----
// Both engines get the same original state (the new one through convert.js), and every sample is compared.
{
  const dungeon = (await import('../src/racks/dungeon/rack.js')).default;
  const { starter:dStarter } = await import('../src/racks/dungeon/legacy.js');
  const { fromLegacy } = await import('../src/racks/dungeon/convert.js');
  const { normalize } = await import('../src/core/project.js');
  const DL = new Function(fs.readFileSync(new URL('../legacy/dungeon/core.js', import.meta.url), 'utf8') + ';return { makeEngine };')();
  const IDS = ['keys', 'pad', 'chip', 'bass', 'drums', 'atmos'];
  const tape = new Float32Array(sr*2); for (let i=0; i<tape.length; i++) tape[i] = Math.sin(i*0.031)*Math.sin(i*0.0007)*0.6;
  const bufs = (render, secs) => { const n = Math.floor(sr*secs), Lb = new Float32Array(n), Rb = new Float32Array(n); for (let i=0; i<n; i+=128) render(Lb.subarray(i, i+128), Rb.subarray(i, i+128), Math.min(128, n - i)); return [Lb, Rb]; };
  // the 8-bit kit's crash decays on Math.random() (as in the original); give both engines the same sequence
  const realRandom = Math.random, seedRandom = () => { let x = 12345; Math.random = () => (x = (x*1103515245 + 12345) >>> 0)/4294967296; };
  function both(name, sec, tweak, secs, withTape){
    seedRandom();
    const S = dStarter(name); if (tweak) tweak(S); const e = S.chain[Math.min(sec, S.chain.length - 1)];
    const eng = DL.makeEngine(sr, () => {}); for (const k in S.params) eng.handle({t:'p', k, v:S.params[k]}); eng.handle({t:'bpm', v:S.bpm});
    if (withTape) eng.handle({t:'buf', data:tape});
    e.p.forEach((ix, d) => eng.handle({t:'pat', d, data:ix < 0 ? null : S.dev[d].pats[ix], now:true})); eng.handle({t:'play'});
    const [aL, aR] = bufs((a, b, n) => eng.render(a, b, n), secs);
    const p = normalize(fromLegacy(S), dungeon), pe = p.chain[Math.min(sec, p.chain.length - 1)];
    const h = makeHost(sr, () => {}, registry); projectMessages(p, sectionPat(p, pe)).forEach(m => h.handle(m));
    if (withTape) h.handle({t:'msg', id:'atmos', m:{t:'buf', data:tape}});
    seedRandom(); h.handle({t:'play'});
    const [bL, bR] = bufs((a, b, n) => h.render(a, b, n), secs);
    Math.random = realRandom;
    let diff = 0; for (let i=0; i<aL.length; i++) diff = Math.max(diff, Math.abs(aL[i] - bL[i]), Math.abs(aR[i] - bR[i]));
    return { a:stats(aL, aR), b:stats(bL, bR), diff };
  }
  const same = (r, msg) => { check(r.b.bad === 0 && r.diff < 1e-6 && (r.a.rms < 1e-6 || Math.abs(r.b.rms/r.a.rms - 1) < 0.0005), `${msg} (max diff ${r.diff.toExponential(1)})`); return r; };
  for (const [name] of dungeon.starters){
    const r = same(both(name, 2, null, 5), 'dungeon ' + name + ' mix');
    console.log('dungeon', name.padEnd(10), 'old', fmt(r.a), '| new', fmt(r.b), '| ratio', (r.b.rms/r.a.rms).toFixed(3), '| max diff', r.diff.toExponential(1));
    IDS.forEach((id, d) => { const q = both(name, 2, S => { S.params['m'+d+'.solo'] = 1; }, 2.5); if (q.a.rms < 1e-4 && q.b.rms < 1e-4) return;
      console.log('   ', id.padEnd(6), 'ratio', (q.b.rms/q.a.rms).toFixed(3), '| max diff', q.diff.toExponential(1)); same(q, `dungeon ${name} ${id}`); });
  }
  // every Keys / Pad voice, every bass voice, every kit, every texture, the tape slices, with the song's other sections
  const sweep = [];
  for (let i=0; i<10; i++) sweep.push(['keys voice ' + i, 'crypt', 1, S => { Object.assign(S.params, { 'k.inst':i, 'p.inst':i }); }]);
  for (let i=0; i<5; i++) sweep.push(['bass voice ' + i, 'keller', 2, S => { S.params['bs.inst'] = i; }]);
  for (let k=0; k<4; k++) sweep.push(['kit ' + k, 'keller', 3, S => { S.params['dr.kit'] = k; S.dev[4].pats[S.chain[3].p[4]].l[6] = [2,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0]; }]);
  for (let t=0; t<8; t++) sweep.push(['texture ' + t, 'winter', 2, S => { S.params['at.tex'] = t; S.params['at.motion'] = .9; }]);
  for (const [w, a] of [[0, 1], [2, 3], [3, 6]]) sweep.push([`chip wave ${w} arp ${a}`, 'quest', 2, S => { Object.assign(S.params, { 'ch.wave':w, 'ch.arp':a, 'ch.glide':.4, 'ch.pwm':w === 2 ? .6 : 0 }); }]);
  sweep.push(['tape slices', 'blackmetal', 2, S => { S.params['at.rev'] = 1; S.params['at.pitch'] = .3; S.dev[5].pats[2].v = [1,0,3,0, 5,0,0,2, 8,0,0,0, 4,0,6,0]; }, true]);
  sweep.push(['moan slices', 'blackmetal', 2, S => { S.dev[5].pats[2].v = [1,0,3,0, 5,0,0,2, 8,0,0,0, 4,0,6,0]; }]);
  sweep.push(['echo 3/4 at 40 bpm', 'crypt', 2, S => { S.bpm = 40; S.params['g.dtime'] = 12; S.params['fx.dlv'] = .8; }]);
  sweep.push(['filter hp, crush, swing', 'comfy', 3, S => { Object.assign(S.params, { 'fx.cut':.4, 'fx.hp':1, 'fx.res':.7, 'fx.crush':.6, 'g.swing':.6, 'm2.flt':.2, 'm3.flt':.8 }); }]);
  for (const [label, name, sec, tw, tp] of sweep){ const r = same(both(name, sec, tw, 3, tp), 'dungeon ' + label); console.log('    ', label.padEnd(24), 'rms', r.b.rms.toFixed(4), '| ratio', (r.b.rms/(r.a.rms || 1)).toFixed(3), '| max diff', r.diff.toExponential(1)); }
  // extremes: every continuous knob at 0 and at 1 (discrete pickers and mutes left alone)
  const DISCRETE = /\.(inst|chord|reg|wave|arp|aspd|kit|timp|tex|mute|solo)$|^dm\.|^g\.dtime$/;
  for (const v of [0, 1]){
    const r = both('keller', 2, S => { for (const k in S.params) if (!DISCRETE.test(k)) S.params[k] = v; }, 3);
    console.log('dungeon extreme', v, fmt(r.b), '| max diff', r.diff.toExponential(1)); check(r.b.bad === 0, 'dungeon NaN at extreme ' + v); same(r, 'dungeon extreme ' + v);
  }
  // an old save (localStorage dungeonrack.v1) migrates
  const S = dStarter('winter'); S.params['fx.hall'] = .9; S.params['dm.2'] = 1; S.params['m4.snd'] = .66; S.dev[0].cur = 3; S.skin = 'keller'; delete S.params['at.len'];
  const p = dungeon.migrate(JSON.parse(JSON.stringify(S))), tr = Object.fromEntries(p.tracks.map(t => [t.id, t])), fx = Object.fromEntries(p.fx.map(f => [f.id, f]));
  check(p && p.rack === 'dungeon' && p.bpm === 60 && fx.hall.params.level === .9 && tr.drums.params['mute.2'] === 1 && tr.drums.params['mix.snd'] === .66 && tr.keys.cur === 3
    && tr.keys.params.inst === 7 && tr.atmos.params.len === 1 && p.skin === 'keller' && p.master[0].type === 'cassette' && p.chain[1].p.keys === 1, 'dungeon old save migrates');
}

// ---- pedals (per-track inserts) ----
{
  const name = rack.starters[0][0];
  const go = (tweak, msgs, secs = 3) => {
    const p = rack.make(name); const e = p.chain[Math.min(2, p.chain.length - 1)]; if (tweak) tweak(p);
    const h = makeHost(sr, () => {}, registry); projectMessages(p, sectionPat(p, e)).forEach(m => h.handle(m)); (msgs || []).forEach(m => h.handle(m)); h.handle({t:'play'});
    const n = Math.floor(sr*secs), Lb = new Float32Array(n), Rb = new Float32Array(n); for (let i=0; i<n; i+=128) h.render(Lb.subarray(i, i+128), Rb.subarray(i, i+128), Math.min(128, n - i));
    return { Lb, Rb, ...stats(Lb, Rb) };
  };
  const diff = (a, b) => { let d = 0; for (let i=0; i<a.Lb.length; i++) d = Math.max(d, Math.abs(a.Lb[i] - b.Lb[i]), Math.abs(a.Rb[i] - b.Rb[i])); return d; };
  const first = p => p.tracks[0].id;
  const ins = (type, params) => p => { p.tracks[0].ins = [{ id:'ped-' + type, type, params:{ ...FX[type].defaults, ...params } }]; };
  const base = go();
  check(diff(base, go(ins('filter', {}))) === 0, 'open filter pedal is a bypass');
  check(diff(base, go(ins('filter-bank', {}))) === 0, 'flat filter bank is a bypass');
  const closed = go(ins('filter', { cut:.15, res:0 }));
  check(closed.bad === 0 && closed.rms < base.rms, 'closed filter pedal quietens the mix'); console.log('pedal closed filter', fmt(base), '->', fmt(closed));
  const bank = go(ins('filter-bank', { low:0, mid:.5, high:.5 }));
  check(bank.bad === 0 && diff(base, bank) > 0, 'filter bank low cut changes the sound'); console.log('pedal filter bank   ', fmt(bank));
  for (const type of ['drive', 'crush', 'ring', 'chorus', 'echo', 'gated-reverb', 'hall-reverb', 'blowout', 'pitch-down']){
    const r = go(ins(type, Object.fromEntries(Object.entries(FX[type].defaults).map(([k, v]) => [k, typeof v === 'number' && v <= 1 ? 1 : v]))));
    check(r.bad === 0 && r.pk > 0, type + ' pedal at max makes sound without NaN');
  }
  // two pedals in series differ from either alone; reordering and removing at runtime
  const two = go(p => { p.tracks[0].ins = [{ id:'a', type:'filter', params:{ cut:.3, res:.2, hp:0 } }, { id:'b', type:'drive', params:{ amount:.8 } }]; });
  check(two.bad === 0 && diff(base, two) > 0, 'two pedals in series');
  const removed = go(ins('filter', { cut:.15 }), [{t:'remove', id:'ped-filter'}]);
  check(diff(base, removed) === 0, 'removing a pedal restores the plain sound');
  const id0 = first(rack.make(name));
  const reorder = go(p => { p.tracks[0].ins = [{ id:'a', type:'drive', params:{ amount:.8 } }, { id:'b', type:'filter', params:{ cut:.3, res:.2, hp:0 } }]; }, [{t:'order', kind:'insert', track:id0, ids:['b', 'a']}]);
  check(reorder.bad === 0 && diff(two, reorder) === 0, 'insert order message reorders the chain');
  // removing a track takes its pedals with it; old saves load with no pedals
  const rt = go(ins('filter', { cut:.1 }), [{t:'remove', id:id0}, {t:'p', id:'ped-filter', k:'cut', v:.5}]); check(rt.bad === 0, 'removing a track with pedals');
  const old = rack.make(name); delete old.tracks[0].ins; const norm = rack.migrate(JSON.parse(JSON.stringify(old))); check(Array.isArray(norm.tracks[0].ins) && norm.tracks[0].ins.length === 0, 'old save loads with no pedals');
  console.log('pedals ok');
}

// ---- modulation cables ----
{
  const name = rack.starters[0][0];
  const go = (tweak, secs = 3) => {
    const p = rack.make(name); const e = p.chain[Math.min(2, p.chain.length - 1)]; if (tweak) tweak(p);
    const h = makeHost(sr, () => {}, registry); projectMessages(p, sectionPat(p, e)).forEach(m => h.handle(m)); h.handle({t:'play'});
    const n = Math.floor(sr*secs), Lb = new Float32Array(n), Rb = new Float32Array(n); for (let i=0; i<n; i+=128) h.render(Lb.subarray(i, i+128), Rb.subarray(i, i+128), Math.min(128, n - i));
    return { Lb, Rb, ...stats(Lb, Rb) };
  };
  const diff = (a, b) => { let d = 0; for (let i=0; i<a.Lb.length; i++) d = Math.max(d, Math.abs(a.Lb[i] - b.Lb[i]), Math.abs(a.Rb[i] - b.Rb[i])); return d; };
  const id0 = rack.make(name).tracks[0].id, id1 = rack.make(name).tracks[2].id;   // sequence, and the drum machine
  const mod = (type, id, params) => p => { (p.mods = p.mods || []).push({ id, type, params:{ ...MOD[type].defaults, ...params } }); };
  const wire = (...cs) => p => { p.cables = (p.cables || []).concat(cs); };
  const both = (...fns) => p => fns.forEach(f => f(p));
  const base = go();
  check(diff(base, go(mod('lfo', 'l1', {}))) === 0, 'a source with no cable changes nothing');
  check(diff(base, go(both(mod('lfo', 'l1', {}), wire({ src:'l1', dst:id0, k:'mix.lvl', amt:0 })))) === 0, 'a cable with amount 0 changes nothing');
  const lv = go(both(mod('lfo', 'l1', { rate:.7 }), wire({ src:'l1', dst:id0, k:'mix.lvl', amt:-.6 })));
  check(lv.bad === 0 && diff(base, lv) > 0.001, 'LFO on a track level changes the sound'); console.log('cable lfo -> level   ', fmt(base), '->', fmt(lv));
  const flt = go(both(mod('step-mod', 's1', { v0:1, v4:0, v8:1, v12:0 }), wire({ src:'s1', dst:id1, k:'mix.flt', amt:.8 })));
  check(flt.bad === 0 && diff(base, flt) > 0.001, 'step mod on a strip filter changes the sound');
  const fol = go(both(mod('follower', 'f1', { track:id0, gain:.8 }), wire({ src:'f1', dst:id1, k:'mix.lvl', amt:-.7 })));
  check(fol.bad === 0 && diff(base, fol) > 0.001, 'follower ducks another track');
  const ped = go(both(p => { p.tracks[0].ins = [{ id:'pf', type:'filter', params:{ cut:.5, res:.3, hp:0 } }]; }, mod('lfo', 'l1', { rate:.6 }), wire({ src:'l1', dst:'pf', k:'cut', amt:.45 })));
  check(ped.bad === 0 && ped.rms > 0, 'a cable reaches a pedal knob');
  // taking the cables away restores the knob exactly
  const drop = (() => { const p = rack.make(name); const e = p.chain[Math.min(2, p.chain.length - 1)]; mod('lfo', 'l1', {})(p); wire({ src:'l1', dst:id0, k:'mix.lvl', amt:-.6 })(p);
    const h = makeHost(sr, () => {}, registry); projectMessages(p, sectionPat(p, e)).forEach(m => h.handle(m)); h.handle({t:'cables', v:[]}); h.handle({t:'play'});
    const n = sr*3, Lb = new Float32Array(n), Rb = new Float32Array(n); for (let i=0; i<n; i+=128) h.render(Lb.subarray(i, i+128), Rb.subarray(i, i+128), Math.min(128, n - i)); return { Lb, Rb }; })();
  check(diff(base, drop) === 0, 'removing the cables restores the plain sound');
  // a knob moved by hand keeps its value underneath the cable; max amount stays in range
  const wild = go(both(mod('lfo', 'l1', { rate:1, shape:3 }), wire({ src:'l1', dst:id0, k:'mix.lvl', amt:1 }, { src:'l1', dst:id0, k:'mix.lvl', amt:1 }, { src:'l1', dst:id1, k:'mix.pan', amt:1 })));
  check(wild.bad === 0 && wild.pk < 4, 'stacked cables stay in range');
  const oldSave = rack.make(name); delete oldSave.mods; delete oldSave.cables; const norm = rack.migrate(JSON.parse(JSON.stringify(oldSave)));
  check(Array.isArray(norm.mods) && norm.mods.length === 0 && Array.isArray(norm.cables), 'old save loads with no modulation');
  console.log('modulation ok');
}
console.log(fails ? fails + ' failure(s)' : 'all checks passed');
process.exit(fails ? 1 : 0);
