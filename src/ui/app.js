// The rack application: storage, audio, transport, song chain and panels, for any rack template.
import { $, btn, makeControls } from './controls.js';
import { PANELS } from '../modules/ui.js';
import { MODULES } from '../modules/meta.js';
import { FX } from '../fx/meta.js';
import { trackDefaults, fxDefaults, clone, newTrack, newFx, newMod } from '../core/project.js';
import { MOD, STEP_KEYS } from '../mod/meta.js';
import { projectMessages, sectionPat } from '../core/messages.js';
import { makeConductor, barPat } from '../core/conductor.js';
import { arrangePanel } from './arrange.js';
import { filePanel } from './files.js';
import { makeMidi } from './midi.js';
import { putClip, delClip, allClips } from './audiostore.js';
import { makeHost } from '../engine/host.js';
import { registry } from '../engine/registry.js';

export function startApp(racks, workletSrc, opts = {}){
  if (!Array.isArray(racks)) racks = [racks];
  const RACKS = Object.fromEntries(racks.map(r => [r.id, r]));
  const pageId = opts.page || racks.map(r => r.id).join('+');
  const hot = window.claude && window.claude.hot;
  let S = racks[0].make();
  const R = () => RACKS[S.rack] || racks[0];

  // ----- storage: each rack (built-in or one of yours) keeps its own project in a slot -----
  const MINE = 'rack.mine', CUR = 'rack.current.' + pageId;
  const ls = { get(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const slotKey = slot => RACKS[slot] ? RACKS[slot].storageKey : 'rack.slot.' + slot;
  const mine = () => (ls.get(MINE) || []).filter(m => RACKS[m.rack]);
  function migrate(raw){
    if (!raw) return null;
    if (raw.rack && RACKS[raw.rack]) return RACKS[raw.rack].migrate(raw);
    for (const r of racks){ const p = r.migrate(raw); if (p) return p; }
    return null;
  }
  function readSlot(slot){
    let raw = ls.get(slotKey(slot));
    if (!raw && RACKS[slot] && RACKS[slot].legacyStorageKey) raw = ls.get(RACKS[slot].legacyStorageKey);
    const p = migrate(raw); if (p) p.slot = slot; return p;
  }
  function load(data){
    const p = data ? migrate(data) : null;
    if (p){ S = p; return; }
    const slot = ls.get(CUR) || racks[0].id;
    S = readSlot(slot) || (RACKS[slot] ? RACKS[slot].make() : racks[0].make());
    S.slot = S.slot || slot;
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { ls.set(slotKey(S.slot || S.rack), S); ls.set(CUR, S.slot || S.rack); }, 400); };
  const saveNow = () => { clearTimeout(saveT); ls.set(slotKey(S.slot || S.rack), S); ls.set(CUR, S.slot || S.rack); };

  // ----- audio -----
  let ctx = null, node = null, eng = null, analyser = null, playing = false;
  const tapes = new Map();   // track id -> { data, name }
  function send(m, tr){ if (node && node.port) node.port.postMessage(m, tr || []); else if (eng) eng.handle(m); }
  function pushTapes(){ for (const [id, tp] of tapes){ const c = new Float32Array(tp.data); send({t:'msg', id, m:{t:'buf', data:c}}, [c.buffer]); } }
  function pushAll(){
    // rebuild the engine's tracks and effects from the project
    send({t:'reset'}); if (playing) send({t:'play'});
    projectMessages(S, sectionPat(S, null)).forEach(m => send(m));
    pushTapes(); applyPatterns(true);
  }
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    try {
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([workletSrc], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'rack', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
      node.port.onmessage = ev => onEngine(ev.data);
    } catch (err) {
      eng = makeHost(ctx.sampleRate, onEngine, registry);
      node = ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = ev => eng.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), ev.outputBuffer.length);
    }
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    node.connect(analyser); analyser.connect(ctx.destination);
    pushAll();
    if (hooks.onBoot) hooks.onBoot.forEach(f => f());
    if (ctx.state !== 'running') await ctx.resume();
    drawScope();
  }
  async function loadTape(id, file){
    await boot(); const au = await ctx.decodeAudioData(await file.arrayBuffer()); const n = au.length, mono = new Float32Array(n);
    for (let c=0; c<au.numberOfChannels; c++){ const ch = au.getChannelData(c); for (let i=0; i<n; i++) mono[i] += ch[i]/au.numberOfChannels; }
    tapes.set(id, { data:mono, name:file.name, sr:ctx.sampleRate }); putClip(S.uid, id, tapes.get(id)); const c = new Float32Array(mono); send({t:'msg', id, m:{t:'buf', data:c}}, [c.buffer]);
  }
  function sendClip(id){ const tp = tapes.get(id); if (!tp) return; const c = new Float32Array(tp.data); send({t:'msg', id, m:{t:'buf', data:c}}, [c.buffer]); }
  async function restoreAudio(){
    const uid = S.uid, got = await allClips(uid); if (uid !== S.uid) return;
    for (const [id, c] of got) if (!tapes.has(id) && S.tracks.some(t => t.id === id)){ tapes.set(id, c); sendClip(id); }
    if (got.length) build();
  }
  function onEngine(m){ if (m.t === 's') onStep(m.s); }
  let playBtn;
  async function togglePlay(){
    await boot();
    playing = !playing;
    if (playing){ t0 = performance.now(); cond.start(playFrom); playFrom = null; send({t:'play'}); midi.play(); } else { send({t:'stop'}); cond.stop(); midi.stop(); }
    if (hooks.play) hooks.play(playing);
    const [pLab, sLab] = R().rail.play || ['Play', 'Stop'];
    playBtn.setAttribute('aria-pressed', playing); playBtn.textContent = playing ? sLab : pLab; playBtn.setAttribute('aria-label', playing ? 'Stop' : 'Play');
    markChain();
  }

  // ----- patterns and song chain -----
  const hooks = {};
  let playFrom = null;
  const cond = makeConductor(() => S, send, { section: () => followEntry(), bar: b => hooks.bar && hooks.bar(b) });
  const song = cond.state; song.sel = 0;
  const track = id => S.tracks.find(t => t.id === id);
  const curPat = t => t.pats[t.cur];
  // which pattern each track plays right now
  function current(){
    if (S.mode === 'song' && S.chain.length) return sectionPat(S, S.chain[Math.min(song.ci, S.chain.length - 1)]);
    if (S.mode === 'arrange' && S.arr) return barPat(S, song.bar || 0);
    return sectionPat(S, null);
  }
  function applyPatterns(now){ const of = current(); for (const t of S.tracks) send({t:'pat', id:t.id, data:of(t), now}); }
  function commit(t){
    if (S.mode === 'song'){ const e = S.chain[song.ci]; if (e && e.p[t.id] === t.cur) send({t:'pat', id:t.id, data:curPat(t), now:true}); }
    else if (S.mode === 'arrange'){ const row = S.arr.cells[t.id]; if (row && row[song.bar || 0] === t.cur) send({t:'pat', id:t.id, data:curPat(t), now:true}); }
    else send({t:'pat', id:t.id, data:curPat(t), now:true});
    save();
  }
  function onStep(s){ setNow(s); cond.step(s); midi.step(s); }
  function followEntry(){ if (S.mode !== 'song') return; const e = S.chain[song.ci]; if (e) for (const t of S.tracks){ const ix = e.p[t.id] ?? -1; if (ix >= 0) t.cur = ix; } redrawAll(); markChain(); }

  // ----- controls -----
  const C = makeControls({ send, save });
  const G = { id:'g', get params(){ return S.g; }, defaults:{ vol:.75, swing:0, ret:.75, drive:.75 } };
  const target = x => ({ id:x.id, params:x.params, defaults:(x.type in MOD) ? MOD[x.type].defaults : (x.type in FX) ? fxDefaults(x) : trackDefaults(x) });

  // ----- running light -----
  let nowEls = [], nowAt = -1;
  function setNow(s){
    if (nowAt >= 0 && nowEls[nowAt]) for (const e of nowEls[nowAt]) e.classList.remove('now');
    nowAt = s; if (s >= 0 && nowEls[s]) for (const e of nowEls[s]) e.classList.add('now');
  }

  // ----- track panels -----
  let redraw = new Map();
  const redrawAll = () => redraw.forEach(f => f());
  const rot = (a, dir) => { if (dir > 0) a.unshift(a.pop()); else a.push(a.shift()); };
  function strip(tg){
    const s = $('div', 'strip');
    s.append(C.knob(tg, 'mix.lvl', 'Level'), C.knob(tg, 'mix.pan', 'Pan'), C.knob(tg, 'mix.flt', 'LP · HP'), C.knob(tg, 'mix.snd', 'FX send'));
    const sw = $('div', 'sw'); sw.append(C.toggle(tg, 'mix.mute', 'Mute'), C.toggle(tg, 'mix.solo', 'Solo', 'solo')); s.append(sw);
    return s;
  }
  function trackPanel(t){
    const view = viewOf(t), ui = PANELS[t.type], tg = target(t);
    const el = $('section', 'panel mod' + (view.cls ? ' ' + view.cls : '')); el.dataset.track = t.id;
    const pctx = {
      track:t, view,
      knob:(k, l, h) => C.knob(tg, k, l, h), toggle:(k, l, c) => C.toggle(tg, k, l, c), picker:(k, l, o, a, w) => C.picker(tg, k, l, o, a, w),
      apply: obj => C.apply(tg, obj), send: m => send({t:'msg', id:t.id, m}), boot, playing: () => playing,
      pat: () => curPat(t), commit: () => commit(t), save, led:(i, e) => nowEls[i].push(e),
      tape: () => tapes.get(t.id), loadTape: f => loadTape(t.id, f), app:api, redraw: () => draw()
    };
    const built = ui.panel(pctx);
    // head: number, name, sub-title, module extras, pattern slots, shift/clear
    const h = $('div', 'head'), pl = $('div', 'plate'), nm = $('h2', '', t.name);
    // the name is editable in place
    nm.contentEditable = 'true'; nm.spellcheck = false; nm.setAttribute('aria-label', view.aria ? view.aria + ' (track name)' : 'Track name');
    nm.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); nm.blur(); } });
    nm.addEventListener('blur', () => { const v = nm.textContent.trim().slice(0, 24); if (v && v !== t.name){ t.name = v; save(); drawChainSoon(); } else nm.textContent = t.name; });
    pl.append($('span', 'no', view.no), nm, $('i', '', view.sub)); h.append(pl);
    if (built.headExtras) h.append(...built.headExtras);
    const pats = $('div', 'pats'); pats.append($('span', 'lab', 'Pattern')); const bs = [];
    for (let i=0; i<8; i++){ const b = btn('pat', String(i + 1), () => { t.cur = i; if (S.mode !== 'song') send({t:'pat', id:t.id, data:curPat(t), now:false}); save(); draw(); });
      b.id = 'pat-' + t.id + '-' + i; b.setAttribute('aria-label', t.name + ' pattern ' + (i + 1)); bs.push(b); pats.append(b); }
    h.append(pats);
    const shift = dir => { const q = curPat(t); for (const k of Object.keys(q)){ const a = q[k]; if (Array.isArray(a[0])) a.forEach(x => rot(x, dir)); else rot(a, dir); } };
    for (const [label, fn, aria] of [['◀', () => shift(-1), 'Shift pattern left'], ['▶', () => shift(1), 'Shift pattern right'], ['Clear', () => { t.pats[t.cur] = MODULES[t.type].emptyPattern(); }]]){
      const b = btn('btn', label, () => { fn(); commit(t); draw(); }); if (aria) b.setAttribute('aria-label', aria); h.append(b); }
    const main = $('div', 'main'); main.append(...built.main);
    const st = strip(tg); st.append(trackTools(t, view));
    const body = $('div', 'body'); body.append(main, st);
    el.append(h, body, pedals(t));
    function draw(){ bs.forEach((b, i) => b.setAttribute('aria-pressed', i === t.cur)); built.draw(); }
    redraw.set(t.id, draw); draw();
    if (built.redrawBay) bayDraws.push(built.redrawBay);
    return el;
  }
  let bayDraws = [];

  // ----- building the rack: add, remove, reorder, duplicate, restyle -----
  const lookFor = t => (t.view && t.view.cls) || (R().panels[t.id] || {}).cls || (R().lookFor || {})[t.type] || '';
  function viewOf(t){
    const base = R().panels[t.id] || {}, m = MODULES[t.type], i = S.tracks.indexOf(t);
    return { ...base, cls:lookFor(t), no:R().numbers ? (R().numbers[i] || String(i + 1)) : String(i + 1).padStart(2, '0'), sub:base.sub || m.label, short:(t.view && t.view.short) || base.short || m.short };
  }
  const uid = base => { let n = 1, id = base; const has = id => (S.mods || []).some(m => m.id === id) || S.tracks.some(t => t.id === id || (t.ins || []).some(f => f.id === id)) || S.fx.some(f => f.id === id) || S.master.some(f => f.id === id); while (has(id)) id = base + '-' + (++n); return id; };
  const ids = kind => (kind === 'fx' ? S.fx : kind === 'master' ? S.master : S.tracks).map(x => x.id);
  function structural(){ pruneCables(); build(); save(); }
  function addTrack(type, after){
    const m = MODULES[type], n = S.tracks.filter(t => t.type === type).length;
    const t = newTrack(type, uid(type), m.name + (n ? ' ' + (n + 1) : '')); t.view = { cls:(R().lookFor || {})[type] || '' };
    const at = after == null ? S.tracks.length : after + 1; S.tracks.splice(at, 0, t);
    sendTrack(t, at); structural(); return t;
  }
  function sendTrack(t, at){
    send({t:'add', kind:'track', id:t.id, type:t.type, params:{ ...t.params }, at});
    if (t.ext && t.ext.patch) send({t:'msg', id:t.id, m:{t:'patch', v:t.ext.patch.map(c => c.slice())}});
    send({t:'pat', id:t.id, data:current()(t), now:true});
  }
  function dupTrack(t){
    const i = S.tracks.indexOf(t), c = clone(t); c.id = uid(t.type); c.name = (t.name + ' 2').slice(0, 24); c.view = { ...(t.view || {}), cls:lookFor(t) };
    for (const f of c.ins || []) f.id = uid(f.type);
    S.tracks.splice(i + 1, 0, c); for (const e of S.chain) e.p[c.id] = e.p[t.id] ?? -1;
    if (S.arr && S.arr.cells[t.id]) S.arr.cells[c.id] = S.arr.cells[t.id].slice();
    const tp = tapes.get(t.id); if (tp){ tapes.set(c.id, tp); putClip(S.uid, c.id, tp); sendClip(c.id); }
    sendTrack(c, i + 1); structural();
  }
  function removeTrack(t){
    S.tracks.splice(S.tracks.indexOf(t), 1); for (const e of S.chain) delete e.p[t.id]; tapes.delete(t.id); delClip(S.uid, t.id);
    if (S.arr){ delete S.arr.cells[t.id]; const gone = new Set([t.id, ...(t.ins || []).map(f => f.id)]); S.arr.auto = S.arr.auto.filter(l => !gone.has(l.id)); }
    send({t:'remove', id:t.id}); structural();
  }
  function moveIn(list, x, dir, kind){ const i = list.indexOf(x), j = i + dir; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; send({t:'order', kind, ids:ids(kind)}); structural(); }
  function armed(label, fn){ let a = 0; const b = btn('btn', label, () => { if (!a){ b.textContent = 'Sure?'; a = setTimeout(() => { a = 0; b.textContent = label; }, 3000); return; } clearTimeout(a); fn(); }); return b; }
  function trackTools(t, view){
    const w = $('div', 'ttools');
    if (R().looks && R().looks.length){
      const f = $('label', 'readout look'), sel = $('select'); sel.id = 'look-' + t.id;
      R().looks.forEach(([v, txt]) => { const o = $('option', '', txt); o.value = v; sel.append(o); }); sel.value = view.cls;
      sel.addEventListener('change', () => { t.view = { ...(t.view || {}), cls:sel.value }; structural(); });
      f.append(sel, $('span', '', 'Look')); w.append(f);
    }
    const up = btn('btn', '▲', () => moveIn(S.tracks, t, -1, 'track')), dn = btn('btn', '▼', () => moveIn(S.tracks, t, 1, 'track'));
    up.setAttribute('aria-label', 'Move ' + t.name + ' up'); dn.setAttribute('aria-label', 'Move ' + t.name + ' down');
    const dup = btn('btn', 'Duplicate', () => dupTrack(t)); dup.setAttribute('aria-label', 'Duplicate ' + t.name);
    const rm = armed('Remove', () => removeTrack(t)); rm.setAttribute('aria-label', 'Remove ' + t.name); rm.id = 'rm-' + t.id;
    const duck = C.toggle(target(t), 'mix.duck', 'Duck', 'btn'); duck.setAttribute('aria-label', 'Duck ' + t.name + ' under the sidechain pump');
    w.append(up, dn, dup, rm, duck);
    return w;
  }
  // ----- modulation: sources (LFO, step mod, follower) and the cables that patch them to knobs -----
  const ownerName = id => { const t = S.tracks.find(x => x.id === id); if (t) return t.name; for (const x of S.tracks){ const f = (x.ins || []).find(y => y.id === id); if (f) return x.name + ' · ' + FX[f.type].label; }
    const f = [...S.fx, ...S.master].find(y => y.id === id); if (f) return FX[f.type].label; const m = (S.mods || []).find(y => y.id === id); if (m) return MOD[m.type].label; return id === 'g' ? 'Master' : id; };
  const sendCables = () => send({t:'cables', v:S.cables.map(c => ({ ...c }))});
  function markMods(){ for (const k of C.knobs) k.el.classList.toggle('modded', S.cables.some(c => c.dst === k.t.id && c.k === k.key)); }
  function modBox(m){
    const def = MOD[m.type], tg = target(m), b = $('div', 'fxbox modbox'), r = $('div', 'grp');
    b.dataset.mod = m.id;
    const top = $('div', 'fxtop'), x = btn('fxt', '×', () => { S.mods.splice(S.mods.indexOf(m), 1); send({t:'remove', id:m.id}); structural(); });
    x.setAttribute('aria-label', 'Remove ' + def.label);
    top.append($('span', 'lab', def.label), x); b.append(top);
    for (const [k, label, ckind, opts] of def.controls){
      if (ckind === 'p') r.append(C.picker(tg, k, label, opts));
      else if (ckind === 'track'){
        const f = $('label', 'readout'), sel = $('select'); sel.id = 's-' + m.id + '-track';
        const o0 = $('option', '', '— pick a track —'); o0.value = ''; sel.append(o0);
        for (const t of S.tracks){ const o = $('option', '', t.name); o.value = t.id; sel.append(o); }
        sel.value = m.params.track || ''; sel.addEventListener('change', () => C.setFrom(tg, 'track', sel.value));
        f.append(sel, $('span', '', label)); r.append(f);
      } else if (ckind === 'steps'){
        const row = $('div', 'modsteps');
        STEP_KEYS.forEach((k2, i) => { const inp = $('input'); inp.type = 'range'; inp.min = 0; inp.max = 1; inp.step = .01; inp.value = m.params[k2]; inp.id = 'mod-step-' + m.id + '-' + i;
          inp.setAttribute('aria-label', 'Step ' + (i + 1)); inp.addEventListener('input', () => C.setFrom(tg, k2, +inp.value)); row.append(inp); });
        r.append(row);
      } else r.append(C.knob(tg, k, label));
    }
    b.append(r); return b;
  }
  function modPanel(){
    const v = R().fxPanel;
    const el = $('section', 'panel mod modulation ' + v.cls), h = $('div', 'head'), pl = $('div', 'plate');
    pl.append($('span', 'no', 'MOD'), $('h2', '', 'Modulation'), $('i', '', 'patch a source to any knob'));
    const af = $('label', 'readout'), asel = $('select'); asel.id = 'add-mod';
    Object.entries(MOD).forEach(([type, d]) => { const o = $('option', '', d.label); o.value = type; asel.append(o); });
    af.append(asel, $('span', '', 'Source'));
    const addB = btn('btn', 'Add source', () => { const m = newMod(asel.value, uid(asel.value)); if (m.type === 'follower' && S.tracks[0]) m.params.track = S.tracks[0].id;
      S.mods.push(m); send({t:'add', kind:'mod', id:m.id, type:m.type, params:{ ...m.params }}); structural(); }); addB.id = 'add-mod-btn';
    h.append(pl, af, addB);
    const body = $('div', 'fxbody modbody'); for (const m of S.mods) body.append(modBox(m));
    // cables
    const cab = $('div', 'cabbar');
    const sf = $('label', 'readout'), ssel = $('select'); ssel.id = 'cable-src'; sf.append(ssel, $('span', '', 'From'));
    const df = $('label', 'readout'), dsel = $('select'); dsel.id = 'cable-dst'; dsel.style.width = '230px'; df.append(dsel, $('span', '', 'To knob'));
    const fill = () => {
      const sv = ssel.value, dv = dsel.value; ssel.textContent = ''; dsel.textContent = '';
      for (const m of S.mods){ const o = $('option', '', MOD[m.type].label + ' · ' + m.id); o.value = m.id; ssel.append(o); }
      const seen = new Set();
      for (const k of C.knobs){ const key = k.t.id + '|' + k.key; if (seen.has(key)) continue; seen.add(key);
        const o = $('option', '', ownerName(k.t.id) + ' · ' + k.label); o.value = key; dsel.append(o); }
      if ([...ssel.options].some(o => o.value === sv)) ssel.value = sv; if ([...dsel.options].some(o => o.value === dv)) dsel.value = dv;
    };
    dsel.addEventListener('pointerdown', fill); dsel.addEventListener('focus', fill); ssel.addEventListener('focus', fill);
    const addC = btn('btn', 'Patch cable', () => { fill(); if (!ssel.value || !dsel.value) return; const [dst, k] = dsel.value.split('|');
      if (S.cables.some(c => c.src === ssel.value && c.dst === dst && c.k === k)) return;
      S.cables.push({ src:ssel.value, dst, k, amt:.5 }); sendCables(); save(); drawCables(); markMods(); }); addC.id = 'cable-add';
    cab.append(sf, df, addC);
    const list = $('div', 'mcables');
    function drawCables(){
      list.textContent = '';
      if (!S.cables.length){ list.append($('span', 'lab', S.mods.length ? 'No cables yet: pick a source and a knob, then patch.' : 'Add a source, then patch it to a knob.')); return; }
      S.cables.forEach((c, i) => {
        const row = $('div', 'mcable'), kn = C.knobs.find(x => x.t.id === c.dst && x.key === c.k);
        const m = S.mods.find(x => x.id === c.src);
        row.append($('span', 'cn', (m ? MOD[m.type].label + ' · ' + m.id : c.src) + ' → ' + ownerName(c.dst) + ' · ' + (kn ? kn.label : c.k)));
        const amt = $('input'); amt.type = 'range'; amt.min = -1; amt.max = 1; amt.step = .01; amt.value = c.amt; amt.id = 'cable-amt-' + i; amt.setAttribute('aria-label', 'Cable amount');
        const out = $('span', 'amt', (c.amt*100).toFixed(0) + '%');
        amt.addEventListener('input', () => { c.amt = +amt.value; out.textContent = (c.amt*100).toFixed(0) + '%'; sendCables(); save(); });
        const x = btn('fxt', '×', () => { S.cables.splice(i, 1); sendCables(); save(); drawCables(); markMods(); }); x.setAttribute('aria-label', 'Remove cable'); x.id = 'cable-rm-' + i;
        row.append(amt, out, x); list.append(row);
      });
    }
    el.append(h, body, cab, list); fill(); drawCables(); setTimeout(() => { fill(); drawCables(); markMods(); }, 0);
    return el;
  }
  // drop cables whose source or target is gone
  function pruneCables(){
    const dst = new Set(['g', ...S.tracks.flatMap(t => [t.id, ...(t.ins || []).map(f => f.id)]), ...S.fx.map(f => f.id), ...S.master.map(f => f.id), ...S.mods.map(m => m.id)]);
    const n = S.cables.length; S.cables = S.cables.filter(c => S.mods.some(m => m.id === c.src) && dst.has(c.dst));
    if (S.cables.length !== n) sendCables();
  }

  // one effect box, built from its control list; used by the effects panel and the pedal strip
  function fxBox(f, mv, rm){
    const def = FX[f.type], tg = target(f), b = $('div', 'fxbox'), r = $('div', 'grp');
    b.dataset.fx = f.id;
    const top = $('div', 'fxtop'), lt = btn('fxt', '◀', () => mv(-1)), rt = btn('fxt', '▶', () => mv(1)), x = btn('fxt', '×', rm);
    lt.setAttribute('aria-label', 'Move ' + def.label + ' earlier'); rt.setAttribute('aria-label', 'Move ' + def.label + ' later'); x.setAttribute('aria-label', 'Remove ' + def.label);
    top.append($('span', 'lab', def.label + (def.master ? ' · whole mix' : '')), lt, rt, x); b.append(top);
    for (const [k, label, ckind, opts] of def.controls)
      r.append(ckind === 't' ? C.toggle(tg, k, label, 'btn') : ckind === 'p' ? C.picker(tg, k, label, opts) : ckind === 'hold' ? holdButton(f, label) : C.knob(tg, k, label, ckind === 'hot'));
    b.append(r); return b;
  }
  // pedals: effects on one track, in front of its channel strip
  function pedals(t){
    t.ins = t.ins || [];
    const w = $('div', 'pedals'), row = $('div', 'fxbody pedalrow'); w.dataset.pedals = t.id;
    const lab = $('span', 'lab', 'Pedals');
    const af = $('label', 'readout'), asel = $('select'); asel.id = 'add-pedal-' + t.id;
    Object.entries(FX).filter(([, d]) => !d.master && !d.busOnly).forEach(([type, d]) => { const o = $('option', '', d.label); o.value = type; asel.append(o); });
    af.append(asel, $('span', '', 'Pedal'));
    const add = btn('btn', 'Add pedal', () => { const f = newFx(asel.value, uid(asel.value)); t.ins.push(f); send({t:'add', kind:'insert', track:t.id, id:f.id, type:f.type, params:{ ...f.params }}); structural(); });
    add.id = 'add-pedal-btn-' + t.id; add.setAttribute('aria-label', 'Add pedal to ' + t.name);
    const bar = $('div', 'pedalbar'); bar.append(lab, af, add);
    t.ins.forEach((f, i) => row.append(fxBox(f,
      dir => { const j = i + dir; if (j < 0 || j >= t.ins.length) return; [t.ins[i], t.ins[j]] = [t.ins[j], t.ins[i]]; send({t:'order', kind:'insert', track:t.id, ids:t.ins.map(x => x.id)}); structural(); },
      () => { t.ins.splice(i, 1); send({t:'remove', id:f.id}); if (S.arr) S.arr.auto = S.arr.auto.filter(l => l.id !== f.id); structural(); })));
    w.append(bar, row); return w;
  }
  function addPanel(){
    const el = $('section', 'panel mod madd'), h = $('div', 'head'), pl = $('div', 'plate');
    pl.append($('span', 'no', '+'), $('h2', '', 'Add a module'), $('i', '', 'build the rack your own way'));
    const f = $('label', 'readout'), sel = $('select'); sel.id = 'add-type';
    Object.values(MODULES).forEach(m => { const o = $('option', '', m.label); o.value = m.type; sel.append(o); });
    f.append(sel, $('span', '', 'Module'));
    const add = btn('btn', 'Add to rack', () => { const t = addTrack(sel.value); const e = document.querySelector('section[data-track="' + t.id + '"]'); if (e) e.scrollIntoView({ block:'center' }); }); add.id = 'add-track';
    h.append(pl, f, add); el.append(h);
    return el;
  }

  // ----- song chain -----
  let showModeFns = [];
  function setMode(m){
    if (m === 'arrange' && !S.arr) S.arr = newArr();
    S.mode = m; Object.assign(song, { ci:0, bars:0, started:false, queued:false, bar:0 });
    if (m === 'song') followEntry(); applyPatterns(!playing); if (playing) cond.start(); showModeFns.forEach(f => f()); if (hooks.mode) hooks.mode(); save();
  }
  const newArr = () => ({ bars:16, loop:null, cells:{}, auto:[] });
  let markChain = () => {}, drawChainSoon = () => {};
  function songPanel(){
    const v = R().song;
    const el = $('section', 'panel mod ' + v.cls), h = $('div', 'head'), pl = $('div', 'plate'); pl.append($('span', 'no', v.no), $('h2', '', v.name), $('i', '', v.sub));
    if (v.aria) pl.querySelector('h2').setAttribute('aria-label', v.aria);
    const modeB = btn('btn', '', () => { setMode(S.mode === 'pattern' ? 'song' : S.mode === 'song' ? 'arrange' : 'pattern'); });
    modeB.id = 'mode';
    const showMode = () => { modeB.textContent = 'Playing: ' + ({ pattern:'patterns', song:'song chain', arrange:'playlist' })[S.mode]; modeB.setAttribute('aria-pressed', S.mode !== 'pattern'); };
    showModeFns.push(showMode);
    const stF = $('label', 'readout'), stSel = $('select'); stSel.id = 'starter'; stSel.style.width = '250px';
    R().starters.forEach(([val, txt]) => { const o = $('option', '', txt); o.value = val; stSel.append(o); });
    stF.append(stSel, $('span', '', 'Starter'));
    let arm = 0; const stB = btn('btn', 'Load starter', () => {
      if (!arm){ stB.textContent = 'Replace everything?'; arm = setTimeout(() => { arm = 0; stB.textContent = 'Load starter'; }, 3500); return; }
      clearTimeout(arm); arm = 0; stB.textContent = 'Load starter';
      const skin = S.skin, bays = Object.fromEntries(S.tracks.filter(t => t.ext).map(t => [t.id, t.ext.bay]));
      const val = stSel.value, keep = { slot:S.slot, uid:S.uid, title:S.title }; S = R().make(val); Object.assign(S, keep); S.skin = skin; for (const t of S.tracks) if (t.ext && t.id in bays) t.ext.bay = bays[t.id];
      Object.assign(song, { ci:0, sel:0, bars:0, started:false, queued:false }); build(); pushAll(); save(); document.getElementById('starter').value = val; });
    stB.id = 'load-starter';
    h.append(pl, stF, stB, modeB);
    const chain = $('div', 'chain'), tools = $('div', 'ctools');
    const structural = fn => () => { fn(); save(); drawChain(); };
    tools.append(
      btn('btn', 'Add from current', structural(() => { S.chain.splice(song.sel + 1, 0, { p:Object.fromEntries(S.tracks.map(t => [t.id, t.params['mix.mute'] ? -1 : t.cur])), bars:4 }); song.sel++; })),
      btn('btn', 'Duplicate', structural(() => { const e = S.chain[song.sel]; if (e){ S.chain.splice(song.sel + 1, 0, clone(e)); song.sel++; } })),
      btn('btn', 'Move left', structural(() => { const i = song.sel; if (i > 0){ [S.chain[i-1], S.chain[i]] = [S.chain[i], S.chain[i-1]]; song.sel--; } })),
      btn('btn', 'Move right', structural(() => { const i = song.sel; if (i < S.chain.length - 1){ [S.chain[i+1], S.chain[i]] = [S.chain[i], S.chain[i+1]]; song.sel++; } })),
      btn('btn', 'Remove', structural(() => { if (S.chain.length > 1){ S.chain.splice(song.sel, 1); song.sel = Math.min(song.sel, S.chain.length - 1); if (song.ci >= S.chain.length) song.ci = 0; } })),
      $('span', 'lab', 'Click a row to cycle its pattern; – silences it for that section.'));
    function drawChain(){
      chain.textContent = '';
      S.chain.forEach((e, i) => {
        const box = $('div', 'entry');
        box.append(btn('num', String(i + 1).padStart(2, '0'), () => { song.sel = i; for (const t of S.tracks){ const ix = e.p[t.id] ?? -1; if (ix >= 0) t.cur = ix; } if (S.mode !== 'song') applyPatterns(false); redrawAll(); drawChain(); }));
        for (const t of S.tracks){
          const ix = e.p[t.id] ?? -1, short = viewOf(t).short;
          const b = btn('ep' + (ix < 0 ? ' off' : ''), short + ' ' + (ix < 0 ? '–' : ix + 1), () => {
            e.p[t.id] = ix >= 7 ? -1 : ix + 1; save(); drawChain();
            if (S.mode === 'song' && i === song.ci && playing) send({t:'pat', id:t.id, data:sectionPat(S, e)(t), now:false}); });
          b.setAttribute('aria-label', 'Section ' + (i + 1) + ' ' + t.name + ': ' + (ix < 0 ? 'silent' : 'pattern ' + (ix + 1))); box.append(b);
        }
        const bars = $('div', 'bars'); bars.append(btn('', '−', () => { e.bars = Math.max(1, e.bars - 1); save(); drawChain(); }), $('span', '', e.bars + ' bar' + (e.bars > 1 ? 's' : '')), btn('', '+', () => { e.bars = Math.min(64, e.bars + 1); save(); drawChain(); }));
        box.append(bars); chain.append(box);
      });
      markChain();
    }
    markChain = () => { [...chain.children].forEach((b, i) => { b.classList.toggle('cur', playing && S.mode === 'song' && i === song.ci); b.classList.toggle('sel', i === song.sel); }); };
    hooks.chainDraw = drawChain;
    drawChainSoon = drawChain;
    el.append(h, chain, tools); showMode(); drawChain();
    return el;
  }

  // ----- effects: the send bus, then effects on the whole mix; one box per effect, built from its control list -----
  function fxPanel(){
    const v = R().fxPanel;
    const el = $('section', 'panel mod ' + v.cls), h = $('div', 'head'), pl = $('div', 'plate'); pl.append($('span', 'no', v.no), $('h2', '', v.name), $('i', '', v.sub));
    if (v.aria) pl.querySelector('h2').setAttribute('aria-label', v.aria);
    const rst = btn('btn', 'Reset effects', () => { for (const f of [...S.fx, ...S.master]) C.apply(target(f), fxDefaults(f)); C.apply(G, { ret:G.defaults.ret }); });
    const af = $('label', 'readout'), asel = $('select'); asel.id = 'add-fx';
    Object.entries(FX).forEach(([type, d]) => { const o = $('option', '', d.label + (d.master ? ' (whole mix)' : '')); o.value = type; asel.append(o); });
    af.append(asel, $('span', '', 'Effect'));
    const addB = btn('btn', 'Add effect', () => { const type = asel.value, kind = FX[type].master ? 'master' : 'fx', f = newFx(type, uid(type));
      (kind === 'master' ? S.master : S.fx).push(f); send({t:'add', kind, id:f.id, type:f.type, params:{ ...f.params }}); structural(); }); addB.id = 'add-fx-btn';
    h.append(pl, af, addB, rst);
    const body = $('div', 'fxbody');
    const box = (f, list, kind) => body.append(fxBox(f, dir => moveIn(list, f, dir, kind),
      () => { list.splice(list.indexOf(f), 1); send({t:'remove', id:f.id}); if (S.arr) S.arr.auto = S.arr.auto.filter(l => l.id !== f.id); structural(); }));
    for (const f of S.fx) box(f, S.fx, 'fx');
    const out = $('div', 'fxbox'), r = $('div', 'grp'); out.append($('span', 'lab', 'Out')); r.append(C.knob(G, 'ret', 'Return')); out.append(r); body.append(out);
    for (const f of S.master) box(f, S.master, 'master');
    el.append(h, body);
    const notes = [...S.fx, ...S.master].map(f => FX[f.type].note).filter(Boolean);
    if (notes.length) el.append($('span', 'note', notes.join(' ')));
    return el;
  }
  // press and hold (pointer or Enter/Space) sends {t:'hold', on}
  function holdButton(f, label){
    const b = btn('btn hold', label); b.setAttribute('aria-pressed', false); b.id = 'hold-' + f.id;
    const on = async e => { if (e) e.preventDefault(); await boot(); b.setAttribute('aria-pressed', true); send({t:'msg', id:f.id, m:{t:'hold', on:true}}); };
    const off = () => { if (b.getAttribute('aria-pressed') !== 'true') return; b.setAttribute('aria-pressed', false); send({t:'msg', id:f.id, m:{t:'hold', on:false}}); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat){ e.stopPropagation(); on(e); } });
    b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') off(); });
    return b;
  }

  // ----- rail -----
  let scope, bpmT = 0, osd = null, t0 = 0;
  function applySkin(){ const r = document.documentElement; r.dataset.rack = R().id; if (S.skin && S.skin !== R().defaultSkin) r.dataset.skin = S.skin; else delete r.dataset.skin; }
  function rail(){
    const r = $('header', 'panel rail ' + (R().rail.cls || ''));
    const mark = $('div', 'mark'); mark.append($('b', '', S.title || R().title), $('small', '', R().tagline));
    const [pLab, sLab] = R().rail.play || ['Play', 'Stop'];
    playBtn = btn('play', playing ? sLab : pLab, togglePlay); playBtn.setAttribute('aria-label', playing ? 'Stop' : 'Play'); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed', playing);
    const [lo, hi] = R().tempo;
    const tempo = $('label', 'readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = lo; bpm.max = hi; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(hi, Math.max(lo, Math.round(+bpm.value || 120))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); clearTimeout(bpmT); bpmT = setTimeout(() => hooks.onBpm && hooks.onBpm.forEach(f => f()), 250); });
    tempo.append(bpm, $('span', '', 'Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 96; scope.setAttribute('aria-label', 'Output waveform');
    const g1 = $('div', 'grp'); g1.append(playBtn, tempo, C.knob(G, 'swing', 'Swing'));
    const g2 = $('div', 'grp'); g2.append(scope, C.knob(G, 'vol', 'Master'));
    const sk = $('label', 'readout'), skSel = $('select'); skSel.id = 'skin';
    R().skins.forEach(([val, txt]) => { const o = $('option', '', txt); o.value = val; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); bayDraws.forEach(f => f()); });
    sk.append(skSel, $('span', '', 'Skin')); g2.append(sk);
    let armed = 0; const reset = btn('btn', 'Reset', () => {
      if (!armed){ reset.textContent = 'Erase all?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Reset'; }, 3000); return; }
      clearTimeout(armed); armed = 0; const skin = S.skin, keep = { slot:S.slot, uid:S.uid, title:S.title }; S = R().make(); Object.assign(S, keep); S.skin = skin; build(); pushAll(); save(); });
    reset.id = 'reset';
    if (R().rail.osd){ osd = $('div', 'osd'); osd.setAttribute('aria-hidden', 'true'); r.append(osd); }
    if (R().rail.art){ const a = $('div', 'sigil'); a.innerHTML = R().rail.art; r.append(a); }
    r.append(mark, g1, g2, reset, rackPicker());
    return r;
  }
  // ----- rack picker: switch racks, start an empty one, save the current one as your own -----
  async function switchSlot(slot, make){
    saveNow();
    const p = make ? make() : (readSlot(slot) || RACKS[slot].make()); p.slot = slot;
    if (playing) await togglePlay();
    await api.setProject(p); saveNow();
  }
  function rackPicker(){
    const w = $('div', 'rackpick'), f = $('label', 'readout'), sel = $('select'); sel.id = 'rack-pick';
    const g1 = document.createElement('optgroup'); g1.label = 'Racks';
    racks.forEach(r => { const o = $('option', '', r.title); o.value = r.id; g1.append(o); }); sel.append(g1);
    const my = mine();
    if (my.length){ const g2 = document.createElement('optgroup'); g2.label = 'My racks'; my.forEach(m => { const o = $('option', '', m.name); o.value = m.id; g2.append(o); }); sel.append(g2); }
    sel.value = S.slot || S.rack;
    sel.addEventListener('change', () => switchSlot(sel.value));
    f.append(sel, $('span', '', 'Rack'));
    // naming happens inline: the sandbox has no prompt()
    const name = $('input'); name.type = 'text'; name.id = 'rack-name'; name.placeholder = 'Name your rack'; name.maxLength = 32; name.hidden = true;
    let pendingMode = null;
    const ok = btn('btn', 'OK', () => commitName()); ok.hidden = true; ok.id = 'rack-name-ok';
    function ask(mode){ pendingMode = mode; name.hidden = ok.hidden = false; name.value = mode === 'rename' ? (S.title || '') : ''; name.focus(); }
    function commitName(){
      const nm = name.value.trim().slice(0, 32) || 'My rack'; name.hidden = ok.hidden = true;
      const list = ls.get(MINE) || [];
      if (pendingMode === 'rename'){ const m = list.find(x => x.id === S.slot); if (m) m.name = nm; ls.set(MINE, list); S.title = nm; saveNow(); build(); return; }
      const id = 'mine-' + Date.now().toString(36);
      list.push({ id, name:nm, rack:S.rack }); ls.set(MINE, list);
      if (pendingMode === 'save'){ const c = clone(S); c.title = nm; c.uid = null; const clips = [...tapes]; switchSlot(id, () => { const p = migrate(c); p.title = nm; return p; }).then(() => clips.forEach(([tid, cl]) => api.loadTapeData(tid, cl.data, cl.name))); }
      else switchSlot(id, () => { const p = R().make(); p.tracks = []; p.chain = []; p.arr = newArr(); p.mode = 'pattern'; p.title = nm; p.skin = S.skin; return p; });
    }
    name.addEventListener('keydown', e => { if (e.key === 'Enter') commitName(); if (e.key === 'Escape'){ name.hidden = ok.hidden = true; } });
    const saveAs = btn('btn', 'Save as my rack', () => ask('save')); saveAs.id = 'rack-save-as';
    const empty = btn('btn', 'New empty rack', () => ask('empty')); empty.id = 'rack-new';
    w.append(f, saveAs, empty);
    if (String(S.slot).startsWith('mine-')){
      const rn = btn('btn', 'Rename', () => ask('rename')); rn.id = 'rack-rename';
      let arm = 0; const del = btn('btn', 'Delete rack', () => {
        if (!arm){ del.textContent = 'Sure?'; arm = setTimeout(() => { arm = 0; del.textContent = 'Delete rack'; }, 3000); return; }
        clearTimeout(arm); ls.set(MINE, (ls.get(MINE) || []).filter(m => m.id !== S.slot)); try { localStorage.removeItem(slotKey(S.slot)); } catch (e) {}
        S.slot = null; switchSlot(S.rack); });
      del.id = 'rack-delete'; w.append(rn, del);
    }
    w.append(name, ok);
    return w;
  }
  let scopeRun = false;
  function drawScope(){
    if (scopeRun) return; scopeRun = true;
    const buf = new Float32Array(512);
    (function loop(){
      requestAnimationFrame(loop);
      if (osd && osd.isConnected){ const t = playing ? Math.floor((performance.now() - t0)/1000) : 0, p = n => String(n).padStart(2, '0');
        const txt = (playing ? 'PLAY ▶  ' : 'STOP ■  ') + p(Math.floor(t/3600)) + ':' + p(Math.floor(t/60) % 60) + ':' + p(t % 60); if (osd.textContent !== txt) osd.textContent = txt; }
      if (!scope || !scope.isConnected) return;
      const c = scope.getContext('2d'); analyser.getFloatTimeDomainData(buf);
      c.clearRect(0, 0, scope.width, scope.height); c.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--glassink').trim(); c.lineWidth = 2; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length - 1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke();
    })();
  }

  function build(){
    const root = document.getElementById('rack'); root.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; hooks.onBoot = new Map(); hooks.onBpm = new Map(); redraw = new Map(); bayDraws = []; C.reset();
    applySkin();
    showModeFns = [];
    root.append(rail(), filePanel(api), songPanel(), arrangePanel(api), fxPanel(), modPanel(), ...S.tracks.map(trackPanel), addPanel());
    markMods();
    const hint = $('p', 'hint'); hint.innerHTML = R().hint; root.append(hint);
  }
  // what the playlist, file and MIDI panels need from the app
  const api = {
    get S(){ return S; }, set S(v){ S = v; }, get rack(){ return R(); }, migrate, send, save, boot, build, pushAll, hooks, song, cond, C, tapes,
    playing: () => playing, togglePlay, setMode, redrawAll, applyPatterns, target, newArr,
    playFromBar(b){ if (S.mode !== 'arrange') setMode('arrange'); if (playing) cond.jump(b); else { playFrom = b; togglePlay(); } },
    ctx: () => ctx, loadTapeData(id, data, name, extra){ tapes.set(id, { data, name, sr:ctx ? ctx.sampleRate : 48000, ...(extra || {}) }); putClip(S.uid, id, tapes.get(id)); sendClip(id); },
    // swap in another project: its clips come from the browser's store (or the file it was opened from)
    async setProject(p, clips){ S = p; tapes.clear(); if (clips) for (const [id, c] of clips){ tapes.set(id, c); await putClip(S.uid, id, c); } build(); pushAll(); save(); await restoreAudio(); },
    focus: () => focusId, workletSrc
  };
  let focusId = null;
  document.addEventListener('pointerdown', e => { const sec = e.target.closest && e.target.closest('section[data-track]'); if (sec) focusId = sec.dataset.track; }, true);
  const midi = makeMidi(api);
  api.midi = midi;
  function start(data){
    load(data && data.S);
    restoreAudio();
    build();
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select,textarea,[contenteditable="true"]')) return; e.preventDefault(); togglePlay(); });
    window.addEventListener('resize', () => bayDraws.forEach(f => f()));
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
  // exposed for tests and the console
  window.rack = { get project(){ return S; }, send, boot };
}
