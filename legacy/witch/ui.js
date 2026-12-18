(function(){
  const KEY = 'witchrack.v1';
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
  let ctx = null, node = null, eng = null, analyser = null, playing = false, tape = null, tapeName = '', bufT = 0;
  function send(m, tr){ if (node && node.port) node.port.postMessage(m, tr || []); else if (eng) eng.handle(m); }
  // the sampler's source: your tape, or a short phrase rendered here at the current tempo and key
  function pushBuf(){ if (!ctx) return; const src = S.params['dg.src'];
    const data = src === 4 && tape ? new Float32Array(tape) : genSource(src === 4 ? 0 : src, S.params['dg.key'], S.bpm, ctx.sampleRate);
    send({t:'buf', data}, [data.buffer]); }
  const pushBufSoon = () => { clearTimeout(bufT); bufT = setTimeout(pushBuf, 250); };
  function pushAll(){ for (const k in S.params) send({t:'p', k, v:S.params[k]}); send({t:'bpm', v:S.bpm}); pushBuf(); applyPatterns(true); }
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    try {
      const src = 'const makeEngine=' + makeEngine.toString() + ';class WR extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("witch",WR);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'witch', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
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
  let playBtn, t0 = 0;
  async function togglePlay(){
    await boot();
    playing = !playing;
    if (playing){ t0 = performance.now(); song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(true); send({t:'play'}); } else send({t:'stop'});
    playBtn.setAttribute('aria-pressed', playing); playBtn.textContent = playing ? 'St◯p' : 'Pl▲y'; playBtn.setAttribute('aria-label', playing ? 'Stop' : 'Play');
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
  const NUM = ['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ'];
  const gapCls = i => (i % 4 === 3 && i < 15) ? ' g4' : '';
  const rot = (a, dir) => { if (dir > 0) a.unshift(a.pop()); else a.push(a.shift()); };
  function head(d, sub, tools){
    const h = $('div','head'), pl = $('div','plate'), h2 = $('h2','',GLYPH[d]); h2.setAttribute('aria-label', ROWS[d]);
    pl.append($('span','no', NUM[d]), h2, $('i','',sub)); h.append(pl);
    const pats = $('div','pats'); pats.append($('span','lab','Pattern')); const bs = [];
    for (let i=0; i<8; i++){ const b = btn('pat', String(i+1), () => { S.dev[d].cur = i; if (S.mode !== 'song') send({t:'pat', d, data:curPat(d), now:false}); save(); refresh[d](); });
      b.id = 'pat-'+d+'-'+i; b.setAttribute('aria-label', ROWS[d]+' pattern '+(i+1)); bs.push(b); pats.append(b); }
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
  function wrap(d, hd, main){ const el = $('section','panel mod'), body = $('div','body'); body.append(main, strip(d)); el.append(hd.el, body); return el; }

  // ----- Ⅰ. Drag: chop and screw -----
  function dragModule(){
    const d = 0; let brush = 0, fxb = 1;
    const hd = head(d, 'chop & screw sampler', shiftTools(d, ['s','f'], emptyDrag));
    const tapeLab = $('span','note','');
    const showTape = () => { tapeLab.textContent = S.params['dg.src'] === 4 ? (tape ? 'Tape: ' + tapeName + ', cut into sixteen slices.' : 'No tape loaded yet, so the ghost choir stands in. Load a song, a film line or a voice memo.')
      : 'The phrase is rendered for you at the current tempo and key, two bars long, cut into sixteen slices.'; };
    const knobs = $('div','knobs');
    knobs.append(picker('dg.src','Source', SRCN.map((n,i) => [i,n]), () => { pushBuf(); showTape(); }, 130),
      picker('dg.key','Key', NOTE.map((n,i) => [i, n + ' minor']), pushBuf, 96),
      knob('dg.screw','Screw', true), knob('dg.wob','Warble'), knob('dg.grit','Grit'), knob('dg.tone','Tone'),
      picker('dg.stut','Stutter', [[0,'½ step'],[1,'¼ step'],[2,'⅓ step']], null, 84));
    const pal = $('div','keys'), pb = [];
    pal.append($('span','lab','Slice'));
    for (let i=0; i<16; i++){ const b = btn('pk', String(i+1), async () => { brush = i; pb.forEach((x,j) => x.setAttribute('aria-pressed', j === i)); await boot(); send({t:'slice', v:i}); });
      b.setAttribute('aria-pressed', i === 0); b.setAttribute('aria-label','Slice brush '+(i+1)); pb.push(b); pal.append(b); }
    const fl = $('label','btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'tape'; fl.append('Load tape', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return;
      try { await boot(); const au = await ctx.decodeAudioData(await f.arrayBuffer()); const n = au.length, mono = new Float32Array(n);
        for (let c=0; c<au.numberOfChannels; c++){ const ch = au.getChannelData(c); for (let i=0; i<n; i++) mono[i] += ch[i]/au.numberOfChannels; }
        tape = mono; tapeName = f.name; applySet({'dg.src':4}); pushBuf(); showTape(); } catch (e) { tapeLab.textContent = 'That file could not be read as audio.'; }
      inp.value = ''; });
    pal.append(fl);
    const fpal = $('div','keys'), fb = []; fpal.append($('span','lab','Move'));
    [1,2,3,4].forEach(k => { const b = btn('btn', DFX[k] + ' ' + DFXN[k], () => { fxb = k; fb.forEach((x,j) => x.setAttribute('aria-pressed', j === k-1)); }); b.setAttribute('aria-pressed', k === 1); fb.push(b); fpal.append(b); });
    const grid = $('div','grid'); ledRow(grid);
    grid.append($('span','lab','Slice')); const cs = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { const q = curPat(d); q.s[i] = q.s[i] === brush ? -1 : brush; commit(d); draw(); }); cs.push(b); grid.append(b); }
    grid.append($('span','lab','Move')); const cf = [];
    for (let i=0; i<16; i++){ const b = btn('cell fx' + gapCls(i), '', () => { const q = curPat(d); q.f[i] = q.f[i] === fxb ? 0 : fxb; commit(d); draw(); }); cf.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const s = q.s[i], f = q.f[i];
        cs[i].textContent = s >= 0 ? String(s+1) : ''; cs[i].className = 'cell' + gapCls(i) + (s >= 0 ? ' on' : ' rest'); cs[i].setAttribute('aria-label','Step '+(i+1)+': '+(s >= 0 ? 'jump to slice '+(s+1) : 'keep playing'));
        cf[i].textContent = DFX[f]; cf[i].setAttribute('aria-label','Step '+(i+1)+' move: '+DFXN[f]); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, pal, sc, fpal, tapeLab,
      $('span','note','A slice number makes the playhead jump there; empty steps let it run on. Pick a move and click the lower row to stutter, reverse, wind the tape down, or gate it off. Screw slows and lowers the whole sampler; at the middle it sits four semitones down.'));
    const el = wrap(d, hd, main); draw(); showTape(); return el;
  }

  // ----- note-sequenced rows (Voice, Lead, 808) -----
  function noteModule(d, cfg){
    let sel = 0, oct = cfg.oct;
    const hd = head(d, cfg.sub, shiftTools(d, ['n'], emptyN));
    const knobs = $('div','knobs'); knobs.append(...cfg.knobs());
    const grid = $('div','grid'); ledRow(grid);
    grid.append($('span','lab','Note')); const els = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { sel = i; draw(); }); b.id = 'n'+d+'-'+i; els.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'), octLab = $('span','lab','');
    const put = async (v, midi) => { curPat(d).n[sel] = v; if (midi && !playing){ await boot(); cfg.audition(midi); } sel = (sel + 1) % 16; commit(d); draw(); };
    keys.append($('span','lab','Note'));
    NOTE.forEach((nm,n) => { keys.append(btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, () => { const midi = 12*(oct+1) + n; put(midi, midi); })); });
    keys.append(btn('btn','Oct −', () => { oct = Math.max(0, oct-1); draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(7, oct+1); draw(); }),
      btn('btn', cfg.holdName || 'Hold', () => put(-1)), btn('btn','Rest', () => put(0)));
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const v = q.n[i], b = els[i]; b.textContent = v > 0 ? noteName(v) : v < 0 ? '—' : '·';
        b.className = 'cell' + gapCls(i) + (v === 0 ? ' rest' : v < 0 ? ' hold' : '') + (i === sel ? ' sel' : '');
        b.setAttribute('aria-label', ROWS[d]+' step '+(i+1)+': '+(v > 0 ? b.textContent : v < 0 ? 'hold' : 'rest')); }
      octLab.textContent = 'Octave ' + oct; }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys);
    if (cfg.note) main.append($('span','note', cfg.note));
    const el = wrap(d, hd, main); draw(); return el;
  }

  // ----- Ⅲ. Pads: chords that hold -----
  function padModule(){
    const d = 2; let root = 2, qual = 1;
    const hd = head(d, 'held chords · supersaw, choir, glass, hoover', shiftTools(d, ['r','q'], emptyPad));
    const knobs = $('div','knobs');
    knobs.append(picker('p.inst','Voice', INST.map((n,i) => [i,n]), i => applySet(instSet('p', i))), picker('p.reg','Register',[[-1,'Low'],[0,'Middle'],[1,'High']]),
      knob('p.att','Swell'), knob('p.rel','Release'), knob('p.tone','Tone', true), knob('p.vib','Vibrato'), knob('p.det','Detune'), knob('p.bits','Crush'));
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
    const main = $('div','main'); main.append(knobs, sc, keys, $('span','note','Click a step to place the brush chord; click again for × (let go), again to clear. A chord holds until the next one. The Phrygian ♭2 chord is the cheapest way to sound haunted.'));
    const el = wrap(d, hd, main); draw(); mark(); return el;
  }

  // ----- Ⅵ. Drums -----
  function drumModule(){
    const d = 5;
    const hd = head(d, 'trap, dust, blown out, club · with hat rolls', [
      ['◀', () => curPat(d).l.forEach(a => rot(a, -1)), 'Shift pattern left'], ['▶', () => curPat(d).l.forEach(a => rot(a, 1)), 'Shift pattern right'],
      ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyKit(); }] ]);
    const knobs = $('div','knobs');
    knobs.append(picker('dk.kit','Kit', KITN.map((n,i) => [i,n]), async () => { await boot(); send({t:'hit', v:1}); }, 214),
      knob('dk.kick','Kick'), knob('dk.snare','Snare'), knob('dk.hat','Hats'), knob('dk.dec','Decay'), knob('dk.grit','Grit', true), knob('dk.dust','Dust'));
    const grid = $('div','grid'), hits = []; ledRow(grid);
    const NEXT = [2,0,1,4,5,0];   // off → loud → soft → roll 2 → 3 → 4 → off
    for (let L=0; L<7; L++){
      const lane = $('div','lane');
      const nb = btn('nm', LANEN[L], async () => { await boot(); send({t:'hit', v:L}); }); nb.setAttribute('aria-label','Play '+LANEN[L]);
      const mb = toggle('dm.'+L, 'M', 'vm'); mb.setAttribute('aria-label','Mute '+LANEN[L]);
      lane.append(mb, nb); grid.append(lane); hits.push([]);
      for (let i=0; i<16; i++){ const b = btn('hit' + gapCls(i), '', () => { const q = curPat(d), x = q.l[L][i]; q.l[L][i] = x === 1 ? 3 : NEXT[x]; commit(d); draw(); }); hits[L].push(b); grid.append(b); }
    }
    const sc = $('div','scroll'); sc.append(grid);
    const DESC = ['off','soft','loud','roll of 2','roll of 3','roll of 4'];
    function draw(){ const q = curPat(d); hd.mark();
      for (let L=0; L<7; L++) for (let i=0; i<16; i++){ const x = q.l[L][i], b = hits[L][i]; b.className = 'hit' + gapCls(i) + (x === 2 ? ' loud' : x === 1 ? ' soft' : x >= 3 ? ' roll' : '');
        b.textContent = x >= 3 ? CELL[x] : ''; b.setAttribute('aria-label', LANEN[L]+' step '+(i+1)+' '+DESC[x]); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, $('span','note','Click a step: loud, soft, then rolls of 2, 3 and 4 hits inside the step, then off. Rolls on the hats are the trap stutter; on the snare they are a build. The last lane is a reversed cymbal swell in the trap and dust kits, a crash in the others.'));
    const el = wrap(d, hd, main); draw(); return el;
  }

  // ----- song chain -----
  let markChain = () => {};
  function songModule(){
    const el = $('section','panel mod'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','▽'), $('h2','','SÉ▲NCE'), $('i','','patterns set in order, part by part'));
    pl.querySelector('h2').setAttribute('aria-label','Séance: song chain');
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
      $('span','note','Click a row to cycle its pattern; – leaves that instrument out of the part.'));
    const SH = ['Drag','Voice','Pads','Lead','808','Drum'];
    function drawChain(){
      chain.textContent = '';
      S.chain.forEach((e,i) => {
        const box = $('div','entry');
        box.append(btn('num', String(i+1).padStart(2,'0'), () => { song.sel = i; e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); if (S.mode !== 'song') applyPatterns(false); refresh.forEach(f => f && f()); drawChain(); }));
        e.p.forEach((ix,d) => { const b = btn('ep' + (ix < 0 ? ' off' : ''), SH[d] + ' ' + (ix < 0 ? '–' : ix+1), () => { e.p[d] = e.p[d] >= 7 ? -1 : e.p[d] + 1; save(); drawChain(); if (S.mode === 'song' && i === song.ci) send({t:'pat', d, data:entryPats(e)[d], now:false}); });
          b.setAttribute('aria-label','Part '+(i+1)+' '+ROWS[d]+': '+(ix < 0 ? 'silent' : 'pattern '+(ix+1))); box.append(b); });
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
    const el = $('section','panel mod'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','▽'), $('h2','','THE V◯ID'), $('i','','pump, blow-out, screw, haze, and the tape it all dies on'));
    pl.querySelector('h2').setAttribute('aria-label','The Void: effects');
    const rst = btn('btn','Reset void', () => { for (const k in DEF) if (k.startsWith('fx.') || k === 'g.dtime' || k === 'g.dfb'){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); syncCtl(k); } save(); });
    h.append(pl, rst);
    const body = $('div','fxbody');
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    // tape stop: hold to wind the whole mix down, let go to snap back
    const ts = btn('btn hold','Hold: tape stop'); ts.id = 'tapestop';
    const on = async e => { if (e) e.preventDefault(); await boot(); ts.setAttribute('aria-pressed', true); send({t:'tstop', on:true}); };
    const off = () => { if (ts.getAttribute('aria-pressed') !== 'true') return; ts.setAttribute('aria-pressed', false); send({t:'tstop', on:false}); };
    ts.setAttribute('aria-pressed', false);
    ts.addEventListener('pointerdown', on); ts.addEventListener('pointerup', off); ts.addEventListener('pointerleave', off); ts.addEventListener('pointercancel', off);
    ts.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat){ e.stopPropagation(); on(e); } });
    ts.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') off(); });
    body.append(
      box('Sidechain pump', knob('fx.pump','Depth', true), knob('fx.prel','Release')),
      box('Screw · send', knob('fx.shift','Amount', true), picker('fx.semi','Down',[[-5,'−5 st'],[-7,'−7 st'],[-12,'−1 oct'],[-19,'−19 st'],[-24,'−2 oct']], null, 76)),
      box('Blow out · send', knob('fx.blow','Amount', true)),
      box('Filter · send', knob('fx.cut','Cutoff'), knob('fx.res','Reso'), toggle('fx.hp','High-pass','btn')),
      box('Echo', picker('g.dtime','Time',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2'],[12,'3/4']], null, 66), knob('g.dfb','Repeats'), knob('fx.dtone','Tone'), knob('fx.dlv','Level')),
      box('Haze reverb', knob('fx.verb','Level', true), knob('fx.size','Size'), knob('fx.damp','Bright')),
      box('Tape stop · whole mix', ts, knob('fx.stop','Wind-down')),
      box('VHS · whole mix', knob('fx.wow','Wow'), knob('fx.sat','Saturate'), knob('fx.hiss','Hiss'), knob('fx.age','Age')),
      box('Return', knob('fx.ret','Level')));
    el.append(h, body, $('span','note','The pump ducks the drag, voice, pads and lead under every kick and 808 hit. Screw pitches whatever you send to the bus down, a slowed-and-lowered layer under the dry sound.'));
    return el;
  }

  // ----- rail -----
  let scope, osd;
  const SIGIL = `<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter">
    <circle cx="50" cy="50" r="46" stroke-width="1.4"/><circle cx="50" cy="50" r="40" stroke-width="1" stroke-dasharray="2 4"/>
    <polygon points="14,28 86,28 50,90"/><polygon points="50,10 82,66 18,66" stroke-width="1.2" opacity=".55"/>
    <line x1="50" y1="34" x2="50" y2="72"/><line x1="40" y1="46" x2="60" y2="46"/><circle cx="50" cy="46" r="5" fill="currentColor" stroke="none"/>
    <path d="M30 22 l3 -6 l3 6 M64 22 l3 -6 l3 6" stroke-width="1.4"/><circle cx="50" cy="94" r="2" fill="currentColor" stroke="none"/></svg>`;
  function applySkin(){ const r = document.documentElement; if (S.skin && S.skin !== 'coven') r.dataset.skin = S.skin; else delete r.dataset.skin; }
  function rail(){
    const r = $('header','panel rail');
    const sig = $('div','sigil'); sig.innerHTML = SIGIL;
    const mark = $('div','mark'), b = $('b','','WITCH R▲CK'); b.setAttribute('aria-label','Witch Rack');
    mark.append(b, $('small','','slowed · screwed · drowned in reverb'));
    osd = $('div','osd','STOP ■  00:00:00'); osd.setAttribute('aria-hidden','true');
    playBtn = btn('play', playing ? 'St◯p' : 'Pl▲y', togglePlay); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed', playing); playBtn.setAttribute('aria-label', playing ? 'Stop' : 'Play');
    const tempo = $('label','readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 50; bpm.max = 200; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(200, Math.max(50, Math.round(+bpm.value || 140))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); pushBufSoon(); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 92; scope.setAttribute('aria-label','Output waveform');
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['coven','Coven'],['vhs','VHS'],['pastel','Pastel goth'],['blown','Blown out']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); });
    sk.append(skSel, $('span','','Skin'));
    let armed = 0; const reset = btn('btn','Reset', () => {
      if (!armed){ reset.textContent = 'Erase all?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Reset'; }, 3000); return; }
      clearTimeout(armed); armed = 0; const skin = S.skin; S = baseState(); S.skin = skin; build(); pushAll(); save(); });
    reset.id = 'reset';
    const ctl = $('div','ctl'); ctl.append(playBtn, tempo, knob('g.swing','Swing'), scope, knob('g.vol','Master'), sk, reset);
    r.append(osd, sig, mark, ctl);
    return r;
  }
  let scopeRun = false;
  function drawScope(){
    if (scopeRun) return; scopeRun = true;
    const buf = new Float32Array(512);
    (function loop(){
      requestAnimationFrame(loop);
      if (osd && osd.isConnected){ const t = playing ? Math.floor((performance.now() - t0)/1000) : 0, p = n => String(n).padStart(2,'0');
        const txt = (playing ? 'PLAY ▶  ' : 'STOP ■  ') + p(Math.floor(t/3600)) + ':' + p(Math.floor(t/60) % 60) + ':' + p(t % 60); if (osd.textContent !== txt) osd.textContent = txt; }
      if (!scope || !scope.isConnected) return;
      const c = scope.getContext('2d'); analyser.getFloatTimeDomainData(buf);
      c.clearRect(0,0,scope.width,scope.height); c.strokeStyle = getComputedStyle(scope).getPropertyValue('--glassink').trim() || '#d9b8ff'; c.lineWidth = 2; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length-1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x,y) : c.moveTo(x,y); }
      c.stroke();
    })();
  }

  function build(){
    const rack = document.getElementById('rack'); rack.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; refresh = [];
    const voice = noteModule(1, { sub:'wails, moans, chants, whispers, screams', oct:4,
      audition: midi => send({t:'voice', midi}),
      note:'A held note keeps the same breath and glides into the next one. Wail swoops up and sinks, Moan sags, Chant doubles itself, Whisper is all air, Scream tears, Cry sobs. The octave layer adds a lower, demonic double.',
      knobs: () => [picker('vo.mode','Mode', VOM.map((n,i) => [i,n])), picker('vo.vowel','Vowel', VOWN.map((n,i) => [i,n]), null, 60), picker('vo.oct','Octave',[[-1,'−1'],[0,'0'],[1,'+1']], null, 60),
        knob('vo.form','Throat', true), knob('vo.breath','Breath'), knob('vo.drive','Distort'), knob('vo.vib','Vibrato'), knob('vo.glide','Glide'), knob('vo.layer','Octave layer')] });
    const lead = noteModule(3, { sub:'glass bells, hoovers, whistles, music box', oct:5,
      audition: midi => send({t:'lead', midi}),
      knobs: () => [picker('l.inst','Voice', INST.map((n,i) => [i,n]), i => applySet(instSet('l', i))), knob('l.att','Attack'), knob('l.rel','Release'), knob('l.tone','Tone', true),
        knob('l.vib','Vibrato'), knob('l.det','Detune'), knob('l.glide','Glide'), knob('l.bits','Crush')] });
    const b8 = noteModule(4, { sub:'long sub that slides and distorts', oct:2, holdName:'Slide',
      audition: midi => send({t:'b8', midi}),
      note:'Put a Slide (—) after a note and the next note glides there without a new hit. Every 808 hit also pumps the sidechain.',
      knobs: () => [knob('b8.dec','Decay'), knob('b8.punch','Punch'), knob('b8.drive','Distort', true), knob('b8.tone','Tone'), knob('b8.glide','Slide time')] });
    rack.append(rail(), songModule(), fxModule(), dragModule(), voice, padModule(), lead, b8, drumModule());
    const hint = $('p','hint');
    hint.innerHTML = 'Press <kbd>Space</kbd> to play or stop. <b>Drag</b> chops a haunted phrase (or your own tape) into sixteen slices and jumps, stutters, reverses and winds it down; Screw slows the whole thing. <b>Voice</b> wails, moans and screams through a formant throat. <b>Pads</b> hold chords on supersaws, choirs or glass. <b>Lead</b> plays the bell or hoover line. <b>808</b> is the long sliding sub. <b>Drums</b> ratchet the hats into rolls. Everything sinks into <b>the Void</b>: the pump, a pitch-down send, blow-out distortion, a huge reverb, a tape stop you hold down, and a worn VHS.';
    rack.append(hint);
  }
  function start(data){
    load(data && data.S);
    applySkin(); build();
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select,textarea,button')) return; e.preventDefault(); togglePlay(); });
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
