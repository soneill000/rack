(function(){
  const KEY = 'dungeonrack.v1';
  const hot = window.claude && window.claude.hot;
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, fn) => { const b = $('button', cls, txt); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  const DEF = defaultParams();
  let S = baseState();
  function load(data){
    try { const raw = data || JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1 && raw.dev && raw.dev.length === NR && raw.chain){ S = raw; S.params = Object.assign(defaultParams(), raw.params); }
    } catch (e) {}
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 400); };

  // ----- audio -----
  let ctx = null, node = null, eng = null, analyser = null, playing = false, tape = null, tapeName = '';
  function send(m, tr){ if (node && node.port) node.port.postMessage(m, tr || []); else if (eng) eng.handle(m); }
  function pushTape(){ if (!tape) return; const c = new Float32Array(tape); send({t:'buf', data:c}, [c.buffer]); }
  function pushAll(){ for (const k in S.params) send({t:'p', k, v:S.params[k]}); send({t:'bpm', v:S.bpm}); pushTape(); applyPatterns(true); }
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    try {
      const src = 'const makeEngine=' + makeEngine.toString() + ';class DR extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("dungeon",DR);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'dungeon', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
      node.port.onmessage = ev => onEngine(ev.data);
    } catch (err) {
      eng = makeEngine(ctx.sampleRate, onEngine);
      node = ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = ev => eng.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), ev.outputBuffer.length);
    }
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    node.connect(analyser); analyser.connect(ctx.destination);
    pushAll();
    if (ctx.state !== 'running') await ctx.resume();
    drawScope();
  }
  function onEngine(m){ if (m.t === 's') onStep(m.s); }
  let playBtn;
  async function togglePlay(){
    await boot();
    playing = !playing;
    if (playing){ song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(true); send({t:'play'}); } else send({t:'stop'});
    playBtn.setAttribute('aria-pressed', playing); playBtn.textContent = playing ? 'Stop' : 'Play';
    markChain();
  }

  // ----- patterns and song chain -----
  const song = { ci:0, bars:0, started:false, queued:false, next:0, sel:0 };
  const curPat = d => S.dev[d].pats[S.dev[d].cur];
  const entryPats = e => e.p.map((ix,d) => ix < 0 ? null : S.dev[d].pats[ix]);
  function applyPatterns(now){
    if (S.mode === 'song' && S.chain.length) entryPats(S.chain[Math.min(song.ci, S.chain.length-1)]).forEach((data,d) => send({t:'pat', d, data, now}));
    else for (let d=0; d<NR; d++) send({t:'pat', d, data:curPat(d), now});
  }
  function commit(d){
    if (S.mode === 'song'){ const e = S.chain[song.ci]; if (e && e.p[d] === S.dev[d].cur) send({t:'pat', d, data:curPat(d), now:true}); }
    else send({t:'pat', d, data:curPat(d), now:true});
    save();
  }
  function onStep(s){
    setNow(s);
    if (s < 0 || S.mode !== 'song' || !S.chain.length) return;
    if (s === 0){ if (song.started){ song.bars++; if (song.queued){ song.ci = song.next; song.bars = 0; song.queued = false; followEntry(); } } else song.started = true; }
    if (s === 8 && !song.queued){ const e = S.chain[song.ci]; if (e && song.bars + 1 >= e.bars){ song.next = (song.ci + 1) % S.chain.length; entryPats(S.chain[song.next]).forEach((data,d) => send({t:'pat', d, data, now:false})); song.queued = true; } }
  }
  function followEntry(){ const e = S.chain[song.ci]; if (e) e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); refresh.forEach(f => f && f()); markChain(); }

  // ----- controls -----
  const knobSet = {}, togSet = {}, selSet = {};
  function knob(key, label, hotK){
    const w = $('div','knob' + (hotK ? ' hot' : '')); w.id = 'k-' + key.replace(/\./g,'-'); w.tabIndex = 0;
    w.setAttribute('role','slider'); w.setAttribute('aria-label',label); w.setAttribute('aria-valuemin',0); w.setAttribute('aria-valuemax',100);
    w.append($('div','cap'), $('span','',label));
    const set = (v, user) => { v = Math.min(1, Math.max(0, v)); S.params[key] = v; w.style.setProperty('--v', v); w.setAttribute('aria-valuenow', Math.round(v*100)); if (user){ send({t:'p', k:key, v}); save(); } };
    let y0 = 0, v0 = 0;
    w.addEventListener('pointerdown', e => { w.setPointerCapture(e.pointerId); y0 = e.clientY; v0 = S.params[key]; e.preventDefault(); w.focus(); });
    w.addEventListener('pointermove', e => { if (w.hasPointerCapture(e.pointerId)) set(v0 + (y0 - e.clientY)/(e.shiftKey ? 600 : 150), true); });
    w.addEventListener('dblclick', () => set(DEF[key], true));
    w.addEventListener('wheel', e => { e.preventDefault(); set(S.params[key] - e.deltaY*0.0008, true); }, {passive:false});
    w.addEventListener('keydown', e => { const d = {ArrowUp:.02, ArrowRight:.02, ArrowDown:-.02, ArrowLeft:-.02}[e.key]; if (d){ e.preventDefault(); set(S.params[key] + d, true); } });
    knobSet[key] = () => set(S.params[key]); set(S.params[key]);
    return w;
  }
  function toggle(key, label, cls){
    const b = btn(cls || '', label, () => { S.params[key] = S.params[key] ? 0 : 1; show(); send({t:'p', k:key, v:S.params[key]}); save(); });
    b.id = 't-' + key.replace(/\./g,'-'); const show = () => b.setAttribute('aria-pressed', !!S.params[key]);
    togSet[key] = show; show(); return b;
  }
  function picker(key, label, opts, after, width){
    const f = $('label','readout'), sel = $('select'); sel.id = 's-' + key.replace(/\./g,'-'); if (width) sel.style.width = width + 'px';
    opts.forEach(([v,t]) => { const o = $('option','',t); o.value = v; sel.append(o); });
    sel.addEventListener('change', () => { S.params[key] = +sel.value; send({t:'p', k:key, v:+sel.value}); save(); if (after) after(+sel.value); });
    selSet[key] = () => { sel.value = S.params[key]; }; selSet[key]();
    f.append(sel, $('span','',label)); return f;
  }
  const syncCtl = k => { if (knobSet[k]) knobSet[k](); if (togSet[k]) togSet[k](); if (selSet[k]) selSet[k](); };
  const applySet = obj => { for (const [k,v] of Object.entries(obj)){ S.params[k] = v; send({t:'p', k, v}); syncCtl(k); } save(); };

  // ----- running light -----
  let nowEls = [], nowAt = -1;
  function setNow(s){
    if (nowAt >= 0 && nowEls[nowAt]) for (const e of nowEls[nowAt]) e.classList.remove('now');
    nowAt = s; if (s >= 0 && nowEls[s]) for (const e of nowEls[s]) e.classList.add('now');
  }

  // ----- module parts -----
  let refresh = [];
  const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX'];
  const gapCls = i => (i % 4 === 3 && i < 15) ? ' g4' : '';
  const rot = (a, dir) => { if (dir > 0) a.unshift(a.pop()); else a.push(a.shift()); };
  function head(d, name, sub, tools){
    const h = $('div','head'), pl = $('div','plate'); pl.append($('span','no', ROMAN[d]), $('h2','',name), $('i','',sub)); h.append(pl);
    const pats = $('div','pats'); pats.append($('span','lab','Pattern')); const bs = [];
    for (let i=0; i<8; i++){ const b = btn('pat', String(i+1), () => { S.dev[d].cur = i; if (S.mode !== 'song') send({t:'pat', d, data:curPat(d), now:false}); save(); refresh[d](); });
      b.id = 'pat-'+d+'-'+i; b.setAttribute('aria-label', name+' pattern '+(i+1)); bs.push(b); pats.append(b); }
    h.append(pats);
    for (const [label, fn, aria] of tools){ const b = btn('btn', label, () => { fn(); commit(d); refresh[d](); }); if (aria) b.setAttribute('aria-label', aria); h.append(b); }
    return { el:h, mark: () => bs.forEach((b,i) => b.setAttribute('aria-pressed', i === S.dev[d].cur)) };
  }
  function strip(d){
    const s = $('div','strip');
    s.append(knob('m'+d+'.lvl','Level'), knob('m'+d+'.pan','Pan'), knob('m'+d+'.flt','LP · HP'), knob('m'+d+'.snd','FX send'));
    const sw = $('div','sw'); sw.append(toggle('m'+d+'.mute','Mute'), toggle('m'+d+'.solo','Solo','solo')); s.append(sw);
    return s;
  }
  const ledRow = grid => { grid.append($('span')); for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); } };
  const noteName = m => NOTE[m % 12] + (Math.floor(m/12) - 1);
  const shiftTools = (d, keys, empty) => [
    ['◀', () => keys.forEach(k => rot(curPat(d)[k], -1)), 'Shift pattern left'],
    ['▶', () => keys.forEach(k => rot(curPat(d)[k], 1)), 'Shift pattern right'],
    ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = empty(); }] ];

  // ----- note-sequenced instruments (Keys, Chip, Bass) -----
  function noteModule(d, cfg){
    const el = $('section','panel mod'); let sel = 0, oct = cfg.oct;
    const hd = head(d, cfg.name, cfg.sub, shiftTools(d, ['n'], emptyN));
    const knobs = $('div','knobs'); knobs.append(...cfg.knobs());
    const grid = $('div','grid'); ledRow(grid);
    grid.append($('span','lab','Note')); const els = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { sel = i; draw(); }); b.id = 'n'+d+'-'+i; els.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'), octLab = $('span','lab','');
    const put = async (v, midi) => { curPat(d).n[sel] = v; if (midi && !playing){ await boot(); cfg.audition(midi); } sel = (sel + 1) % 16; commit(d); draw(); };
    keys.append($('span','lab','Note'));
    NOTE.forEach((nm,n) => { keys.append(btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, () => { const midi = 12*(oct+1) + n; put(midi, midi); })); });
    keys.append(btn('btn','Oct −', () => { oct = Math.max(1, oct-1); draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(7, oct+1); draw(); }),
      btn('btn','Hold', () => put(-1)), btn('btn','Rest', () => put(0)));
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const v = q.n[i], b = els[i]; b.textContent = v > 0 ? noteName(v) : v < 0 ? '—' : '·';
        b.className = 'cell' + gapCls(i) + (v === 0 ? ' rest' : v < 0 ? ' hold' : '') + (i === sel ? ' sel' : '');
        b.setAttribute('aria-label', cfg.name+' step '+(i+1)+': '+(v > 0 ? b.textContent : v < 0 ? 'hold' : 'rest')); }
      octLab.textContent = 'Octave ' + oct; }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys);
    if (cfg.note) main.append($('span','note', cfg.note));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- II. Pad: chords that hold -----
  function padModule(){
    const d = 1, el = $('section','panel mod'); let root = 2, qual = 1;
    const hd = head(d, 'Pad', 'held chords · choir, strings, organ', shiftTools(d, ['r','q'], emptyPad));
    const knobs = $('div','knobs');
    knobs.append(picker('p.inst','Voice', INST.map((n,i) => [i,n]), i => applySet(instSet('p', i))), picker('p.reg','Register',[[-1,'Low'],[0,'Middle'],[1,'High']]),
      knob('p.att','Swell'), knob('p.rel','Release'), knob('p.tone','Tone', true), knob('p.vib','Vibrato'), knob('p.det','Ensemble'), knob('p.bits','Cheapness'));
    const grid = $('div','grid'); ledRow(grid);
    grid.append($('span','lab','Chord')); const cc = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', async () => {
        const q = curPat(d);
        if (q.r[i] === root + 1 && q.q[i] === qual) q.r[i] = -1;
        else if (q.r[i] === -1) q.r[i] = 0;
        else { q.r[i] = root + 1; q.q[i] = qual; if (!playing){ await boot(); send({t:'chord', r:root+1, q:qual}); } }
        commit(d); draw(); }); cc.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'); keys.append($('span','lab','Chord brush'));
    const rk = NOTE.map((nm,n) => { const b = btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, async () => { root = n; mark(); await boot(); send({t:'chord', r:n+1, q:qual}); }); keys.append(b); return b; });
    const qf = $('label','readout'), qsel = $('select'); qsel.id = 'pad-quality'; QN.forEach((n,i) => { const o = $('option','',n); o.value = i; qsel.append(o); }); qsel.value = qual;
    qsel.addEventListener('change', async () => { qual = +qsel.value; await boot(); send({t:'chord', r:root+1, q:qual}); }); qf.append(qsel, $('span','','Quality')); keys.append(qf);
    const mark = () => rk.forEach((b,i) => b.setAttribute('aria-pressed', i === root));
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const r = q.r[i], b = cc[i]; b.textContent = r > 0 ? NOTE[r-1] + QS[q.q[i]] : r < 0 ? '×' : ''; b.className = 'cell' + gapCls(i) + (r > 0 ? '' : r < 0 ? ' rel' : ' rest');
        b.setAttribute('aria-label','Chord at step '+(i+1)+': '+(r > 0 ? NOTE[r-1]+' '+QN[q.q[i]] : r < 0 ? 'release' : 'none')); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys, $('span','note','Click a step to place the brush chord; click again for × (let go), again to clear. A chord holds until the next one.'));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw(); mark();
    return el;
  }

  // ----- V. Drums -----
  function drumModule(){
    const d = 4, el = $('section','panel mod');
    const hd = head(d, 'Drums', 'war drums, cellar machine, noise channel', [
      ['◀', () => curPat(d).l.forEach(a => rot(a, -1)), 'Shift pattern left'], ['▶', () => curPat(d).l.forEach(a => rot(a, 1)), 'Shift pattern right'],
      ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyKit(); }] ]);
    const names = [], mutes = [];
    const kitPick = picker('dr.kit','Kit', KITN.map((n,i) => [i,n]), async k => { applySet(KITP[k]); relabel(); await boot(); send({t:'hit', v:0}); }, 184);
    const knobs = $('div','knobs');
    knobs.append(kitPick, knob('dr.tune','Kick'), knob('dr.snare','Snare'), knob('dr.decay','Decay'), picker('dr.timp','Timpani · tom',[31,33,36,38,40,41,43,45].map(m => [m, noteName(m)]), null, 96), knob('dr.grit','Grit', true), knob('dr.dark','Darkness'));
    const grid = $('div','grid'), hits = []; ledRow(grid);
    for (let L=0; L<7; L++){
      const lane = $('div','lane');
      const nb = btn('nm', '', async () => { await boot(); send({t:'hit', v:L}); }); names.push(nb);
      const mb = toggle('dm.'+L, 'M', 'vm'); mutes.push(mb);
      lane.append(mb, nb); grid.append(lane); hits.push([]);
      for (let i=0; i<16; i++){ const b = btn('hit' + gapCls(i), '', () => { const q = curPat(d), x = q.l[L][i]; q.l[L][i] = x === 0 ? 2 : x === 2 ? 1 : 0; commit(d); draw(); }); hits[L].push(b); grid.append(b); }
    }
    const lanes = () => LANEK[S.params['dr.kit']] || LANEK[0];
    function relabel(){ lanes().forEach((n,L) => { names[L].textContent = n; names[L].setAttribute('aria-label','Play '+n); mutes[L].setAttribute('aria-label','Mute '+n); }); draw(); }
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d), ln = lanes(); hd.mark();
      for (let L=0; L<7; L++) for (let i=0; i<16; i++){ const x = q.l[L][i], b = hits[L][i]; b.className = 'hit' + gapCls(i) + (x === 2 ? ' loud' : x === 1 ? ' soft' : '');
        b.setAttribute('aria-label', ln[L]+' step '+(i+1)+(x === 2 ? ' loud' : x === 1 ? ' soft' : ' off')); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, $('span','note','Click a step for loud, again for soft, again for off. Click a name to hear it. The 8-bit kit steps its volume sixty times a second, like the consoles did.'));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); relabel();
    return el;
  }

  // ----- VI. Atmosphere -----
  function atmosModule(){
    const d = 5, el = $('section','panel mod'); let brush = 1;
    const hd = head(d, 'Atmosphere', 'caves, forests, storms · and your own tape', [
      ['◀', () => rot(curPat(d).v, -1), 'Shift pattern left'], ['▶', () => rot(curPat(d).v, 1), 'Shift pattern right'], ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyA(); }] ]);
    const tapeLab = $('span','note','');
    const showTape = () => { tapeLab.textContent = tape ? 'Tape: ' + tapeName + ', cut into eight slices.' : 'No tape loaded: each slice calls up a ghostly moan instead. Load a narration, a film line or a field recording of your own.'; };
    const knobs = $('div','knobs');
    knobs.append(picker('at.tex','Texture', TEXN.map((n,i) => [i,n])), knob('at.lvl','Texture', true), knob('at.tone','Tone'), knob('at.motion','Motion'),
      knob('at.pitch','Tape speed'), toggle('at.rev','Reverse','btn'), knob('at.len','Slice'));
    const pal = $('div','keys'), pb = [];
    pal.append($('span','lab','Slice'));
    for (let i=0; i<8; i++){ const b = btn('pk', String(i+1), async () => { brush = i+1; pb.forEach((x,j) => x.setAttribute('aria-pressed', j === i)); await boot(); send({t:'slice', v:i}); }); b.setAttribute('aria-pressed', i === 0); b.setAttribute('aria-label','Slice brush '+(i+1)); pb.push(b); pal.append(b); }
    const fl = $('label','btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'tape'; fl.append('Load tape', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return;
      try { await boot(); const au = await ctx.decodeAudioData(await f.arrayBuffer()); const n = au.length, mono = new Float32Array(n);
        for (let c=0; c<au.numberOfChannels; c++){ const ch = au.getChannelData(c); for (let i=0; i<n; i++) mono[i] += ch[i]/au.numberOfChannels; }
        tape = mono; tapeName = f.name; pushTape(); showTape(); } catch (e) { tapeLab.textContent = 'That file could not be read as audio.'; }
      inp.value = ''; });
    pal.append(fl);
    const grid = $('div','grid'); ledRow(grid);
    grid.append($('span','lab','Slices')); const cells = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { const q = curPat(d); q.v[i] = q.v[i] === brush ? 0 : brush; commit(d); draw(); }); cells.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const v = q.v[i], b = cells[i]; b.textContent = v ? String(v) : ''; b.className = 'cell' + gapCls(i) + (v ? ' on' : ' rest'); b.setAttribute('aria-label','Tape step '+(i+1)+': '+(v ? 'slice '+v : 'silent')); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, pal, sc, tapeLab, $('span','note','The texture plays whenever this row has a pattern in the song, so it can come and go by verse.'));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw(); showTape();
    return el;
  }

  // ----- song chain -----
  let markChain = () => {};
  function songModule(){
    const el = $('section','panel mod'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','✠'), $('h2','','The Chronicle'), $('i','','patterns set in order, verse by verse'));
    const modeB = btn('btn', '', () => { S.mode = S.mode === 'song' ? 'pattern' : 'song'; song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(!playing); showMode(); save(); });
    modeB.id = 'mode';
    const showMode = () => { modeB.textContent = S.mode === 'song' ? 'Playing: song chain' : 'Playing: patterns'; modeB.setAttribute('aria-pressed', S.mode === 'song'); };
    const stF = $('label','readout'), stSel = $('select'); stSel.id = 'starter'; stSel.style.width = '300px';
    STARTERS.forEach(([v,t]) => { const o = $('option','',t); o.value = v; stSel.append(o); });
    stF.append(stSel, $('span','','Starter'));
    let arm = 0; const stB = btn('btn','Load starter', () => {
      if (!arm){ stB.textContent = 'Replace everything?'; arm = setTimeout(() => { arm = 0; stB.textContent = 'Load starter'; }, 3500); return; }
      clearTimeout(arm); arm = 0; const v = stSel.value, skin = S.skin; S = starter(v); S.skin = skin;
      song.ci = 0; song.sel = 0; song.bars = 0; song.started = false; song.queued = false; build(); pushAll(); save(); document.getElementById('starter').value = v; });
    stB.id = 'load-starter';
    h.append(pl, stF, stB, modeB);
    const chain = $('div','chain'), tools = $('div','ctools');
    const structural = fn => () => { fn(); save(); drawChain(); };
    tools.append(
      btn('btn','Add from current', structural(() => { S.chain.splice(song.sel + 1, 0, { p:[0,1,2,3,4,5].map(d => S.params['m'+d+'.mute'] ? -1 : S.dev[d].cur), bars:4 }); song.sel++; })),
      btn('btn','Duplicate', structural(() => { const e = S.chain[song.sel]; if (e){ S.chain.splice(song.sel + 1, 0, { p:e.p.slice(), bars:e.bars }); song.sel++; } })),
      btn('btn','Move left', structural(() => { const i = song.sel; if (i > 0){ [S.chain[i-1], S.chain[i]] = [S.chain[i], S.chain[i-1]]; song.sel--; } })),
      btn('btn','Move right', structural(() => { const i = song.sel; if (i < S.chain.length-1){ [S.chain[i+1], S.chain[i]] = [S.chain[i], S.chain[i+1]]; song.sel++; } })),
      btn('btn','Remove', structural(() => { if (S.chain.length > 1){ S.chain.splice(song.sel, 1); song.sel = Math.min(song.sel, S.chain.length-1); if (song.ci >= S.chain.length) song.ci = 0; } })),
      $('span','note','Click a row to cycle its pattern; – leaves that instrument out of the verse.'));
    const SH = ['Keys','Pad','Chip','Bass','Drum','Atm'];
    function drawChain(){
      chain.textContent = '';
      S.chain.forEach((e,i) => {
        const box = $('div','entry');
        box.append(btn('num', ROMAN[i] || String(i+1), () => { song.sel = i; e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); if (S.mode !== 'song') applyPatterns(false); refresh.forEach(f => f && f()); drawChain(); }));
        e.p.forEach((ix,d) => { const b = btn('ep' + (ix < 0 ? ' off' : ''), SH[d] + ' ' + (ix < 0 ? '–' : ix+1), () => { e.p[d] = e.p[d] >= 7 ? -1 : e.p[d] + 1; save(); drawChain(); if (S.mode === 'song' && i === song.ci) send({t:'pat', d, data:entryPats(e)[d], now:false}); });
          b.setAttribute('aria-label','Verse '+(i+1)+' '+ROWS[d]+': '+(ix < 0 ? 'silent' : 'pattern '+(ix+1))); box.append(b); });
        const bars = $('div','bars'); bars.append(btn('','−', () => { e.bars = Math.max(1, e.bars - 1); save(); drawChain(); }), $('span','', e.bars + ' bar' + (e.bars > 1 ? 's' : '')), btn('','+', () => { e.bars = Math.min(64, e.bars + 1); save(); drawChain(); }));
        box.append(bars); chain.append(box);
      });
      markChain();
    }
    markChain = () => { [...chain.children].forEach((b,i) => { b.classList.toggle('cur', playing && S.mode === 'song' && i === song.ci); b.classList.toggle('sel', i === song.sel); }); };
    el.append(h, chain, tools); showMode(); drawChain();
    return el;
  }

  // ----- effects -----
  function fxModule(){
    const el = $('section','panel mod'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','✠'), $('h2','','The Vault'), $('i','','cathedral, echo, chorus, and the cassette it was dubbed to'));
    const rst = btn('btn','Reset vault', () => { for (const k in DEF) if (k.startsWith('fx.') || k === 'g.dtime' || k === 'g.dfb'){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); syncCtl(k); } save(); });
    h.append(pl, rst);
    const body = $('div','fxbody');
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    body.append(
      box('Hall', knob('fx.hall','Level', true), knob('fx.size','Size'), knob('fx.damp','Bright')),
      box('Echo', picker('g.dtime','Time',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2'],[12,'3/4']]), knob('g.dfb','Repeats'), knob('fx.dtone','Tone'), knob('fx.dlv','Level')),
      box('Chorus', knob('fx.chorus','Amount')),
      box('Crush', knob('fx.crush','Amount')),
      box('Filter', knob('fx.cut','Cutoff'), knob('fx.res','Reso'), toggle('fx.hp','High-pass','btn')),
      box('Cassette · whole mix', knob('fx.wow','Wow'), knob('fx.sat','Saturate'), knob('fx.hiss','Hiss'), knob('fx.age','Age')),
      box('Return', knob('fx.ret','Level')));
    el.append(h, body);
    return el;
  }

  // ----- scenes drawn under the title, one per skin -----
  function scene(){
    const W = 1200, H = 110; let s = '';
    let sd = 7; const r = () => { sd = (sd*16807) % 2147483647; return sd/2147483647; };
    // Dungeon: mountains, a torchlit castle, moon
    let castle = `<circle cx="1010" cy="30" r="16" fill="#e8dcbd" opacity=".55"/><polygon points="0,110 0,72 120,40 230,70 330,34 470,74 560,52 700,80 820,44 960,72 1080,46 1200,70 1200,110" fill="#2a2a22"/>`;
    castle += `<g fill="#0a0a08"><rect x="300" y="44" width="26" height="66"/><polygon points="296,44 313,18 330,44"/><rect x="520" y="70" width="380" height="40"/>`;
    for (let x=520; x<900; x+=14) castle += `<rect x="${x}" y="62" width="8" height="9"/>`;
    castle += `<rect x="640" y="26" width="96" height="84"/>`; for (let x=640; x<736; x+=14) castle += `<rect x="${x}" y="18" width="8" height="9"/>`;
    castle += `<rect x="598" y="14" width="34" height="96"/><polygon points="592,14 615,-14 638,14"/><rect x="746" y="34" width="30" height="76"/><polygon points="741,34 761,8 781,34"/><rect x="868" y="50" width="26" height="60"/><polygon points="864,50 881,28 898,50"/>`;
    castle += `<path d="M0 110 L0 98 Q200 86 420 100 T820 98 T1200 96 L1200 110Z"/></g>`;
    castle += `<g fill="#f0a64a"><rect x="610" y="34" width="5" height="9"/><rect x="684" y="46" width="6" height="10"/><rect x="756" y="52" width="5" height="8"/><rect x="310" y="60" width="4" height="7"/><rect x="879" y="64" width="4" height="7" opacity=".7"/></g>`;
    castle += `<path d="M676 110 v-22 a12 12 0 0 1 24 0 v22z" fill="#1d1408"/>`;
    // Kvlt: full moon, fog and a pine forest
    let forest = `<circle cx="930" cy="40" r="30" fill="#f4f4f4"/><circle cx="938" cy="34" r="30" fill="#060606" opacity=".08"/><rect x="0" y="40" width="${W}" height="70" fill="url(#fog)"/>`;
    sd = 11; forest += `<g fill="#000">`;
    for (let x=-10; x<W+20; x += 12 + r()*18){ const h = 40 + r()*62, w = 14 + r()*12, y = H - h; let pts = [];
      const tiers = 5; for (let t=0; t<tiers; t++){ const ty = y + h*t/tiers, tw = w*(0.35 + 0.65*(t+1)/tiers); pts.push(`${x - tw},${ty + h/tiers + 4} ${x},${ty} ${x + tw},${ty + h/tiers + 4}`); }
      forest += pts.map(pp => `<polygon points="${pp}"/>`).join('') + `<rect x="${x-1.5}" y="${H-10}" width="3" height="10"/>`; }
    forest += `</g>`;
    // Keller: a cellar arch, moss and fly agaric toadstools by candlelight
    let cellar = `<path d="M40 110 V60 a60 60 0 0 1 120 0 V110Z" fill="#120a06"/><path d="M40 110 V60 a60 60 0 0 1 120 0 V110" fill="none" stroke="#5a3424" stroke-width="10" stroke-dasharray="14 3"/>`;
    cellar += `<path d="M0 110 V94 Q140 80 300 92 T640 88 T980 92 T1200 86 V110Z" fill="#2e4a1f"/><path d="M0 110 V100 Q200 92 420 100 T860 98 T1200 96 V110Z" fill="#1d3214"/>`;
    sd = 5; const shroom = (x, sz) => { const cw = 20*sz, ch = 13*sz, sh = 22*sz, y = 100 - sh*0.2;
      let g = `<rect x="${x - 3.5*sz}" y="${y - sh}" width="${7*sz}" height="${sh}" rx="${3*sz}" fill="#f2e6cc"/><path d="M${x - cw} ${y - sh + 2} a${cw} ${ch} 0 0 1 ${2*cw} 0 z" fill="#d6392b"/>`;
      for (let k=0; k<5; k++) g += `<circle cx="${x - cw*0.7 + r()*cw*1.4}" cy="${y - sh - r()*ch*0.7}" r="${(1.2 + r()*1.6)*sz}" fill="#fff"/>`;
      return g; };
    [[260,1],[300,.65],[520,1.4],[575,.8],[810,1.1],[850,.6],[1060,1.3],[1110,.75],[700,.55]].forEach(([x,z]) => cellar += shroom(x, z));
    cellar += `<rect x="960" y="70" width="10" height="26" fill="#efe2c2"/><path d="M965 70 q-6 -9 0 -18 q6 9 0 18z" fill="#f6b552"/><circle cx="965" cy="62" r="20" fill="#f6b552" opacity=".12"/>`;
    // Quest: an 8-bit castle, trees and stars
    let quest = `<g shape-rendering="crispEdges">`;
    sd = 3; for (let i=0; i<40; i++) quest += `<rect x="${Math.floor(r()*W)}" y="${Math.floor(r()*60)}" width="3" height="3" fill="#fff" opacity="${0.4 + r()*0.6}"/>`;
    quest += `<rect x="0" y="92" width="${W}" height="18" fill="#2f9e2f"/><rect x="0" y="92" width="${W}" height="4" fill="#7bdc5a"/>`;
    for (let x=0; x<W; x+=16) quest += `<rect x="${x+4}" y="100" width="4" height="4" fill="#1d6e1d"/>`;
    quest += `<g fill="#9aa0b4"><rect x="560" y="44" width="120" height="48"/><rect x="540" y="28" width="28" height="64"/><rect x="672" y="28" width="28" height="64"/><rect x="600" y="16" width="40" height="76"/></g>`;
    for (const [x,y,w] of [[540,20,28],[672,20,28],[600,8,40],[560,36,120]]) for (let k=0; k<w; k+=8) quest += `<rect x="${x+k}" y="${y}" width="5" height="8" fill="#9aa0b4"/>`;
    quest += `<rect x="610" y="64" width="20" height="28" fill="#1b1b2e"/><rect x="548" y="40" width="8" height="10" fill="#ffd23a"/><rect x="684" y="40" width="8" height="10" fill="#ffd23a"/><rect x="614" y="30" width="12" height="12" fill="#ffd23a"/>`;
    for (const x of [160,220,900,980,1060]){ quest += `<rect x="${x+12}" y="72" width="8" height="20" fill="#7a4a1c"/><rect x="${x}" y="48" width="32" height="28" fill="#1f8a2e"/><rect x="${x+6}" y="40" width="20" height="10" fill="#1f8a2e"/><rect x="${x+4}" y="52" width="6" height="6" fill="#56c449"/>`; }
    quest += `<g transform="translate(380 70)"><rect x="4" y="0" width="12" height="6" fill="#d83a2a"/><rect x="2" y="6" width="16" height="8" fill="#f2c79a"/><rect x="0" y="14" width="20" height="10" fill="#2a4fd8"/><rect x="2" y="24" width="6" height="0" fill="#000"/><rect x="20" y="10" width="4" height="14" fill="#cfd3dc"/></g>`;
    quest += `</g>`;
    // Crypt: a pixel graveyard under a purple moon — skeletons and demons in grey and white
    const PAL = { W:'#ecebf2', L:'#c7c3d3', G:'#8f8a9e', D:'#55506a', P:'#b65cff', K:'#000' };
    const spr = (map, x, y, s) => map.map((row, j) => [...row].map((c, i) => c === '.' ? '' : `<rect x="${x + i*s}" y="${y + j*s}" width="${s}" height="${s}" fill="${PAL[c]}"/>`).join('')).join('');
    const SKEL = ['...WWWW...','..WWWWWW..','..WPWWPW..','..WWWWWW..','...WDWD...','....WW....','.WWWWWWWW.','W..WGGW..W','W..GWWG..W','...WGGW...','....WW....','...WWWW...','...W..W...','...W..W...','...L..L...','..WW..WW..'];
    const SKEL2 = ['...WWWW...','..WWWWWW..','..WPWWPW..','..WWWWWW..','...WDWD...','W...WW...W','WWWWWWWWWW','...WGGW...','...GWWG...','...WGGW...','....WW....','...WWWW...','..W....W..','..W....W..','.L......L.','WW......WW'];
    const DEMON = ['W..........W','WW........WW','.WG.GGGG.GW.','..GGGGGGGG..','..GPGGGGPG..','..GGGWWGGG..','...GWGGWG...','D..GGGGGG..D','DD.GLGGLG.DD','DDDGGGGGGDDD','DD.GGGGGG.DD','D...GGGG...D','....G..G....','...GG..GG...'];
    const BAT = ['G.......G','GG.GGG.GG','.GGPGPGG.','..G.G.G..'];
    const STONE = ['.LLLLLL.','LLLLLLLL','LLDDDDLL','LLLLLLLL','LLDDDDLL','LLLLLLLL','LLLLLLLL'];
    let graveyard = `<g shape-rendering="crispEdges">`;
    sd = 9; for (let i=0; i<46; i++) graveyard += `<rect x="${Math.floor(r()*W)}" y="${Math.floor(r()*64)}" width="3" height="3" fill="${r() > .5 ? '#cfa8ff' : '#7a44d6'}" opacity="${0.4 + r()*0.6}"/>`;
    for (let j=-6; j<=6; j++){ const w = Math.round(Math.sqrt(36 - j*j))*4; graveyard += `<rect x="${990 - w}" y="${30 + j*4}" width="${w*2}" height="4" fill="#b65cff"/>`; }
    graveyard += `<rect x="984" y="26" width="6" height="6" fill="#8a3fe0"/><rect x="996" y="36" width="9" height="6" fill="#8a3fe0"/><rect x="978" y="40" width="3" height="3" fill="#8a3fe0"/>`;
    graveyard += `<rect x="0" y="92" width="${W}" height="18" fill="#1f0b38"/><rect x="0" y="92" width="${W}" height="3" fill="#6a34c4"/>`;
    for (let x=0; x<W; x+=18) graveyard += `<rect x="${x+6}" y="100" width="3" height="3" fill="#3a1670"/>`;
    for (const x of [130,340,600,930,1150]) graveyard += spr(STONE, x, 64, 4);
    graveyard += spr(SKEL, 240, 28, 4) + spr(SKEL2, 710, 28, 4) + spr(SKEL, 1030, 28, 4);
    graveyard += spr(DEMON, 440, 36, 4) + spr(DEMON, 820, 36, 4);
    graveyard += spr(BAT, 170, 12, 3) + spr(BAT, 560, 6, 3) + spr(BAT, 650, 26, 3) + spr(BAT, 1110, 10, 3);
    graveyard += `</g>`;
    s = `<svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".28"/></linearGradient></defs>
      <g class="s-dungeon">${castle}</g><g class="s-kvlt">${forest}</g><g class="s-keller">${cellar}</g><g class="s-quest">${quest}</g><g class="s-crypt">${graveyard}</g></svg>`;
    return s;
  }

  // ----- rail -----
  let scope;
  function applySkin(){ const r = document.documentElement; if (S.skin && S.skin !== 'dungeon') r.dataset.skin = S.skin; else delete r.dataset.skin; }
  function rail(){
    const r = $('header','panel rail');
    const mark = $('div','mark'); mark.append($('b','','Dungeon Rack'), $('small','','for keeps, cellars and the forgotten cartridges'));
    playBtn = btn('play', playing ? 'Stop' : 'Play', togglePlay); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed', playing);
    const tempo = $('label','readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 40; bpm.max = 200; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(200, Math.max(40, Math.round(+bpm.value || 72))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 92; scope.setAttribute('aria-label','Output waveform');
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['dungeon','Dungeon'],['kvlt','Kvlt'],['keller','Keller'],['quest','Quest (8-bit)'],['crypt8','Crypt (8-bit)']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); });
    sk.append(skSel, $('span','','Skin'));
    let armed = 0; const reset = btn('btn','Reset', () => {
      if (!armed){ reset.textContent = 'Erase all?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Reset'; }, 3000); return; }
      clearTimeout(armed); armed = 0; const skin = S.skin; S = baseState(); S.skin = skin; build(); pushAll(); save(); });
    reset.id = 'reset';
    const ctl = $('div','ctl'); ctl.append(playBtn, tempo, knob('g.swing','Swing'), scope, knob('g.vol','Master'), sk, reset);
    const sc = $('div'); sc.style.display = 'contents'; sc.innerHTML = scene();
    r.append(mark, ctl, sc);
    return r;
  }
  let scopeRun = false;
  function drawScope(){
    if (scopeRun) return; scopeRun = true;
    const buf = new Float32Array(512);
    (function loop(){
      requestAnimationFrame(loop); if (!scope || !scope.isConnected) return;
      const c = scope.getContext('2d'); analyser.getFloatTimeDomainData(buf);
      c.clearRect(0,0,scope.width,scope.height); c.strokeStyle = getComputedStyle(scope).getPropertyValue('--glassink').trim() || '#f0a64a'; c.lineWidth = 2; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length-1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x,y) : c.moveTo(x,y); }
      c.stroke();
    })();
  }

  function build(){
    const rack = document.getElementById('rack'); rack.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; refresh = [];
    const keys = noteModule(0, { name:'Keys', sub:'the cheap keyboard on the bedroom desk', oct:4,
      audition: midi => send({t:'key', midi}),
      note:'A note holds through Hold steps until a Rest. Turn up Cheapness for the sample-rate grit of an old home keyboard.',
      knobs: () => [picker('k.inst','Voice', INST.map((n,i) => [i,n]), i => applySet(instSet('k', i))), picker('k.chord','Voicing', SHN.map((n,i) => [i,n])),
        knob('k.att','Attack'), knob('k.rel','Release'), knob('k.tone','Tone', true), knob('k.vib','Vibrato'), knob('k.det','Ensemble'), knob('k.glide','Glide'), knob('k.bits','Cheapness')] });
    const chip = noteModule(2, { name:'Chip', sub:'one console channel · pulse or triangle', oct:5,
      audition: midi => send({t:'chip', midi}),
      note:'The arpeggio cycles the chord at 60, 30 or 20 steps a second, the old trick for chords on one channel. Glide slides between held notes.',
      knobs: () => [picker('ch.wave','Wave', CHW.map((n,i) => [i,n])), picker('ch.arp','Arpeggio', ARPN.map((n,i) => [i,n])), picker('ch.aspd','Arp speed',[[1,'60 / sec'],[2,'30 / sec'],[3,'20 / sec']]),
        knob('ch.dec','Decay'), knob('ch.sus','Sustain'), knob('ch.vib','Vibrato', true), knob('ch.glide','Glide'), knob('ch.pwm','Duty cycle')] });
    const bass = noteModule(3, { name:'Bass', sub:'drone, synth bass, pedal, triangle, sub', oct:2,
      audition: midi => send({t:'bass', midi}),
      knobs: () => [picker('bs.inst','Voice', BSN.map((n,i) => [i,n]), i => applySet(BSP[i])), knob('bs.cut','Cutoff', true), knob('bs.env','Env'), knob('bs.dec','Env decay'),
        knob('bs.att','Attack'), knob('bs.rel','Release'), knob('bs.glide','Glide'), knob('bs.drive','Drive')] });
    rack.append(rail(), songModule(), fxModule(), keys, padModule(), chip, bass, drumModule(), atmosModule());
    const hint = $('p','hint');
    hint.innerHTML = 'Press <kbd>Space</kbd> to play or stop. The <b>Keys</b> play the melody on a cheap keyboard voice: flute, choir, harpsichord, organ, brass or a Keller-style saw lead. The <b>Pad</b> holds chords: choose a root and quality, click where the chord changes, and mark × where it should let go. The <b>Chip</b> is a single console channel with stepped volume and fast arpeggios. The <b>Bass</b> drones, pumps or plays a triangle line. The <b>Drums</b> switch between war drums, a cellar dance machine, an 8-bit noise channel and a home keyboard rhythm. The <b>Atmosphere</b> brings the cave, the forest or the storm, and plays slices of a tape you load. Everything sinks into the <b>Vault</b> and onto a worn cassette.';
    rack.append(hint);
  }
  function start(data){
    load(data && data.S);
    applySkin(); build();
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select,textarea')) return; e.preventDefault(); togglePlay(); });
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
