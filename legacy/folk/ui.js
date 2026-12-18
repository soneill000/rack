(function(){
  const KEY = 'folkrack.v1';
  const hot = window.claude && window.claude.hot;
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, fn) => { const b = $('button', cls, txt); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  const DEF = defaultParams();
  let S = baseState();
  function load(data){
    try { const raw = data || JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1 && raw.dev && raw.dev.length === NR && raw.chain){ S = raw; const old = raw.params || {}; S.params = Object.assign(defaultParams(), old, old['dv.0'] === undefined ? kitParams(Math.min(2, old['dr.kit'] || 0)) : {}); }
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
      const src = 'const makeEngine=' + makeEngine.toString() + ';class FR extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("folk",FR);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'folk', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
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
  function knob(key, label, hotK, fmt){
    const w = $('div','knob' + (hotK ? ' hot' : '')); w.id = 'k-' + key.replace(/\./g,'-'); w.tabIndex = 0;
    w.setAttribute('role','slider'); w.setAttribute('aria-label',label); w.setAttribute('aria-valuemin',0); w.setAttribute('aria-valuemax',100);
    const lab = $('span','',label); w.append($('div','cap'), lab);
    const set = (v, user) => { v = Math.min(1, Math.max(0, v)); S.params[key] = v; w.style.setProperty('--v', v); w.setAttribute('aria-valuenow', Math.round(v*100)); if (fmt){ lab.textContent = fmt(v); w.setAttribute('aria-valuetext', fmt(v)); } if (user){ send({t:'p', k:key, v}); save(); } };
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
    const h = $('div','head'), pl = $('div','plate'); pl.append($('span','no', ROMAN[d] + '.'), $('h2','',name), $('i','',sub)); h.append(pl);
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

  // ----- I. Guitar: chords and strums -----
  function guitarModule(){
    const d = 0, el = $('section','panel mod mgtr'); let root = 9, qual = 1, sel = 0;
    const hd = head(d, 'Guitar', 'strummed, fingerpicked, twelve-string', shiftTools(d, ['r','q','s'], emptyGtr));
    const knobs = $('div','knobs');
    knobs.append(picker('gt.type','Strings',[[0,'Steel'],[1,'Nylon']]), picker('gt.capo','Capo',[0,1,2,3,4,5,7].map(c => [c, c ? 'Fret ' + c : 'None'])),
      knob('gt.bright','Bright'), knob('gt.decay','Ring', true), knob('gt.body','Body'), knob('gt.speed','Strum'), knob('gt.twelve','12-string'));
    const grid = $('div','grid'); ledRow(grid);
    grid.append($('span','lab','Chord')); const cc = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', async () => {
        const q = curPat(d); if (q.r[i] === root + 1 && q.q[i] === qual){ q.r[i] = 0; } else { q.r[i] = root + 1; q.q[i] = qual; if (!playing){ await boot(); send({t:'strum', r:root+1, q:qual, s:1}); } }
        commit(d); draw(); }); cc.push(b); grid.append(b); }
    grid.append($('span','lab','Strum')); const ss = [];
    for (let i=0; i<16; i++){ const b = btn('tg' + gapCls(i), '', () => { const q = curPat(d); q.s[i] = (q.s[i] + 1) % 6; commit(d); draw(); });
      b.addEventListener('contextmenu', e => { e.preventDefault(); const q = curPat(d); q.s[i] = (q.s[i] + 5) % 6; commit(d); draw(); }); ss.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'); keys.append($('span','lab','Chord brush'));
    const rk = NOTE.map((nm,n) => { const b = btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, async () => { root = n; mark(); await boot(); send({t:'strum', r:n+1, q:qual, s:1}); }); keys.append(b); return b; });
    const qf = $('label','readout'), qsel = $('select'); qsel.id = 'gt-quality'; QN.forEach((n,i) => { const o = $('option','',n); o.value = i; qsel.append(o); }); qsel.value = qual;
    qsel.addEventListener('change', async () => { qual = +qsel.value; await boot(); send({t:'strum', r:root+1, q:qual, s:1}); }); qf.append(qsel, $('span','','Quality')); keys.append(qf);
    const legend = $('span','ornament','Strum keys cycle · rest, ↓ down, ↑ up, × muted chop, B bass note, P fingerpick (right-click goes back). A chord holds until the next one.');
    const mark = () => rk.forEach((b,i) => b.setAttribute('aria-pressed', i === root));
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const r = q.r[i], b = cc[i]; b.textContent = r ? NOTE[r-1] + QS[q.q[i]] : ''; b.className = 'cell' + gapCls(i) + (r ? '' : ' rest');
        b.setAttribute('aria-label','Chord at step '+(i+1)+': '+(r ? NOTE[r-1]+' '+QN[q.q[i]] : 'none'));
        const s = q.s[i], t = ss[i]; t.textContent = s ? STRUM[s] : ''; t.className = 'tg' + gapCls(i) + (s === 4 || s === 5 ? ' alt' : s ? ' on' : ''); t.setAttribute('aria-label','Strum at step '+(i+1)+': '+STRUMN[s]); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys, legend);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw(); mark();
    return el;
  }

  // ----- note-sequenced instruments (Melody, Bells, Reed & brass) -----
  function noteModule(d, cfg){
    const el = $('section','panel mod ' + cfg.cls); let sel = 0, oct = cfg.oct;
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
    keys.append(btn('btn','Oct −', () => { oct = Math.max(1, oct-1); draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(7, oct+1); draw(); }));
    if (cfg.tie) keys.append(btn('btn','Hold', () => put(-1)));
    keys.append(btn('btn','Rest', () => put(0)));
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const v = q.n[i], b = els[i]; b.textContent = v > 0 ? noteName(v) : v < 0 ? '—' : '·';
        b.className = 'cell' + gapCls(i) + (v === 0 ? ' rest' : v < 0 ? ' hold' : '') + (i === sel ? ' sel' : '');
        b.setAttribute('aria-label', cfg.name+' step '+(i+1)+': '+(v > 0 ? b.textContent : v < 0 ? 'hold' : 'rest')); }
      octLab.textContent = 'Octave ' + oct; }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys);
    if (cfg.note) main.append($('span','ornament', cfg.note));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- V. Drums: kits, and any voice on any lane -----
  function drumModule(){
    const d = 4, el = $('section','panel mod mdr'); let lane = 0;
    const hd = head(d, 'Drums', 'nine kits · any voice on any lane', [
      ['◀', () => curPat(d).l.forEach(a => rot(a, -1)), 'Shift pattern left'], ['▶', () => curPat(d).l.forEach(a => rot(a, 1)), 'Shift pattern right'],
      ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyKit(); }] ]);
    const names = [], mutes = [];
    const kitPick = picker('dr.kit','Kit', KITN.map((n,i) => [i,n]), async k => { applySet(kitParams(k)); relabel(); editor(); await boot(); send({t:'hit', v:0}); }, 200);
    const knobs = $('div','knobs');
    knobs.append(kitPick, knob('dr.decay','All decay'), knob('dr.roll','Roll speed'), knob('dr.human','Humanize'), knob('dr.felt','Felt', true));
    const grid = $('div','grid'), hits = []; ledRow(grid);
    for (let L=0; L<7; L++){
      const ln = $('div','lane');
      const nb = btn('nm', '', async () => { lane = L; editor(); relabel(); await boot(); send({t:'hit', v:L}); }); names.push(nb);
      const mb = toggle('dm.'+L, 'M', 'vm'); mutes.push(mb);
      ln.append(mb, nb); grid.append(ln); hits.push([]);
      for (let i=0; i<16; i++){ const b = btn('hit' + gapCls(i), '', () => { const q = curPat(d), x = q.l[L][i]; q.l[L][i] = x === 0 ? 2 : x === 2 ? 1 : 0; commit(d); draw(); }); hits[L].push(b); grid.append(b); }
    }
    const vname = L => DVN[S.params['dv.'+L]] || DVN[0];
    function relabel(){ for (let L=0; L<7; L++){ const n = vname(L); names[L].textContent = n; names[L].classList.toggle('picked', L === lane); names[L].setAttribute('aria-label','Edit and play lane '+(L+1)+': '+n); mutes[L].setAttribute('aria-label','Mute '+n); } draw(); }
    const sc = $('div','scroll'); sc.append(grid);
    // the lane editor
    const ed = $('div','laned');
    const semis = v => { const n = Math.round((v - .5)*24); return 'Tune ' + (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n); };
    function editor(){
      ed.textContent = '';
      const t = $('span','lab','Lane ' + (lane + 1));
      const f = $('label','readout'), sel = $('select'); sel.id = 'lane-voice'; sel.style.width = '190px';
      DVG.forEach(([g, ids]) => { const og = document.createElement('optgroup'); og.label = g; ids.forEach(i => { const o = $('option','',DVN[i]); o.value = i; og.append(o); }); sel.append(og); });
      sel.value = S.params['dv.'+lane];
      sel.addEventListener('change', async () => { applySet({ ['dv.'+lane]:+sel.value, ['dt.'+lane]:.5, ['dd.'+lane]:.5, ['dx.'+lane]:.5 }); relabel(); editor(); await boot(); send({t:'hit', v:lane}); });
      f.append(sel, $('span','','Voice'));
      const hear = btn('btn','Hear', async () => { await boot(); send({t:'hit', v:lane}); });
      const rst = btn('btn','Reset lane', () => { applySet({ ['dt.'+lane]:.5, ['dd.'+lane]:.5, ['dg.'+lane]:.75, ['dx.'+lane]:.5 }); });
      ed.append(t, f, knob('dt.'+lane, 'Tune', true, semis), knob('dd.'+lane, 'Decay'), knob('dg.'+lane, 'Level'), knob('dx.'+lane, 'Tone'), hear, rst);
    }
    function draw(){ const q = curPat(d); hd.mark();
      for (let L=0; L<7; L++){ const n = vname(L); for (let i=0; i<16; i++){ const x = q.l[L][i], b = hits[L][i]; b.className = 'hit' + gapCls(i) + (x === 2 ? ' loud' : x === 1 ? ' soft' : '');
        b.setAttribute('aria-label', n+' step '+(i+1)+(x === 2 ? ' loud' : x === 1 ? ' soft' : ' off')); } } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, ed, $('span','ornament','Click a lane name to hear it and edit it below: swap its voice, tune it in semitones, lengthen or choke it, darken or thin it. Steps go loud, soft, off. A roll fills its step; a soft suspended cymbal or gong swells in. Humanize loosens timing and velocity.'));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); relabel(); editor();
    return el;
  }

  // ----- VI. Ether: textures and tape -----
  function etherModule(){
    const d = 5, el = $('section','panel mod meth'); let brush = 1;
    const hd = head(d, 'Ether', 'weather, rooms, radio · and your own tape', [
      ['◀', () => rot(curPat(d).v, -1), 'Shift pattern left'], ['▶', () => rot(curPat(d).v, 1), 'Shift pattern right'], ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyE(); }] ]);
    const tapeLab = $('span','ornament','');
    const showTape = () => { tapeLab.textContent = tape ? 'Tape: ' + tapeName + ', cut into eight slices.' : 'No tape loaded: slices tune a shortwave set instead. Load a spoken word or field recording of your own.'; };
    const knobs = $('div','knobs');
    knobs.append(picker('et.tex','Texture', TEXN.map((n,i) => [i,n])), knob('et.lvl','Texture', true), knob('et.tone','Tone'), knob('et.motion','Motion'),
      knob('et.pitch','Tape speed'), toggle('et.rev','Reverse','btn'), knob('et.len','Slice'), knob('et.crush','Crush'));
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
    const main = $('div','main'); main.append(knobs, pal, sc, tapeLab, $('span','ornament','The texture plays whenever this row has a pattern in the song, so it can come and go by section.'));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw(); showTape();
    return el;
  }

  // ----- song chain -----
  let markChain = () => {};
  function songModule(){
    const el = $('section','panel mod msong'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','❧'), $('h2','','The Song'), $('i','','patterns set in order, verse by verse'));
    const modeB = btn('btn', '', () => { S.mode = S.mode === 'song' ? 'pattern' : 'song'; song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(!playing); showMode(); save(); });
    modeB.id = 'mode';
    const showMode = () => { modeB.textContent = S.mode === 'song' ? 'Playing: song chain' : 'Playing: patterns'; modeB.setAttribute('aria-pressed', S.mode === 'song'); };
    const stF = $('label','readout'), stSel = $('select'); stSel.id = 'starter'; stSel.style.width = '280px';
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
      $('span','ornament','Click a row to cycle its pattern; – leaves that instrument out of the verse.'));
    const SH = ['Gtr','Mel','Bell','Reed','Drum','Eth'];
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
    const el = $('section','panel mod mfx'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','❧'), $('h2','','The Room'), $('i','','hall, echo, and the cassette it all ends up on'));
    const rst = btn('btn','Reset room', () => { for (const k in DEF) if (k.startsWith('fx.') || k === 'g.dtime' || k === 'g.dfb'){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); syncCtl(k); } save(); });
    h.append(pl, rst);
    const body = $('div','fxbody');
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    body.append(
      box('Hall', knob('fx.hall','Level', true), knob('fx.size','Size'), knob('fx.damp','Bright')),
      box('Echo', picker('g.dtime','Time',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2'],[12,'3/4']]), knob('g.dfb','Repeats'), knob('fx.dtone','Tone'), knob('fx.dlv','Level')),
      box('Filter', knob('fx.cut','Cutoff'), knob('fx.res','Reso'), toggle('fx.hp','High-pass','btn')),
      box('Cassette · whole mix', knob('fx.wow','Wow'), knob('fx.sat','Saturate'), knob('fx.hiss','Hiss'), knob('fx.age','Age')),
      box('Return', knob('fx.ret','Level')));
    el.append(h, body);
    return el;
  }

  // ----- rail -----
  let scope;
  function applySkin(){ const r = document.documentElement; if (S.skin && S.skin !== 'broadside') r.dataset.skin = S.skin; else delete r.dataset.skin; }
  function rail(){
    const r = $('header','panel rail mrail');
    const mark = $('div','mark'); mark.append($('b','','Folk Rack'), $('small','','strings, bells and drums for the dark folk'));
    playBtn = btn('play', playing ? 'Stop' : 'Play', togglePlay); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed', playing);
    const tempo = $('label','readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 40; bpm.max = 180; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(180, Math.max(40, Math.round(+bpm.value || 84))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 92; scope.setAttribute('aria-label','Output waveform');
    const g1 = $('div','grp'); g1.append(playBtn, tempo, knob('g.swing','Swing'));
    const g2 = $('div','grp'); g2.append(scope, knob('g.vol','Master'));
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['broadside','Broadside'],['hearth','Hearth'],['workshop','Workshop']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); });
    sk.append(skSel, $('span','','Skin')); g2.append(sk);
    let armed = 0; const reset = btn('btn','Reset', () => {
      if (!armed){ reset.textContent = 'Erase all?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Reset'; }, 3000); return; }
      clearTimeout(armed); armed = 0; const skin = S.skin; S = baseState(); S.skin = skin; build(); pushAll(); save(); });
    reset.id = 'reset';
    r.append(mark, g1, g2, reset);
    return r;
  }
  let scopeRun = false;
  function drawScope(){
    if (scopeRun) return; scopeRun = true;
    const buf = new Float32Array(512);
    (function loop(){
      requestAnimationFrame(loop); if (!scope || !scope.isConnected) return;
      const c = scope.getContext('2d'); analyser.getFloatTimeDomainData(buf);
      c.clearRect(0,0,scope.width,scope.height); c.strokeStyle = getComputedStyle(scope).getPropertyValue('--glassink').trim() || '#1d1610'; c.lineWidth = 2; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length-1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x,y) : c.moveTo(x,y); }
      c.stroke();
    })();
  }

  function build(){
    const rack = document.getElementById('rack'); rack.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; refresh = [];
    const mel = noteModule(1, { cls:'mmel', name:'Melody', sub:'cello, string section, harp, dulcimer, piano', oct:3, tie:true,
      audition: midi => send({t:'note', midi}),
      note:'Cello and strings are bowed: a note sustains through Hold steps until a Rest. Harp, dulcimer and piano are plucked and ring on their own.',
      knobs: () => [picker('ml.inst','Instrument', MLI.map((n,i) => [i,n]), i => applySet(MLP[i])), knob('ml.att','Attack'), knob('ml.rel','Release'), knob('ml.vib','Vibrato'),
        knob('ml.bright','Bright', true), knob('ml.body','Body'), knob('ml.oct','Octave'), knob('ml.glide','Glide')] });
    const bel = noteModule(2, { cls:'mbel', name:'Bells', sub:'glockenspiel, chimes, church bell, music box, bowls', oct:5,
      audition: midi => send({t:'bell', midi}),
      note:'Wind chimes play on their own while this row is in the song, in the pentatonic minor of the key you choose.',
      knobs: () => [picker('bl.inst','Instrument', BLI.map((n,i) => [i,n])), picker('bl.chord','Strike', CHN.map((n,i) => [i,n])), knob('bl.decay','Decay', true), knob('bl.bright','Bright'), knob('bl.strike','Mallet'),
        knob('bl.wind','Wind chimes'), picker('bl.key','Chime key', NOTE.map((n,i) => [i,n]))] });
    const rb = noteModule(3, { cls:'mrb', name:'Reed & Brass', sub:'trumpet, horn, accordion, harmonium, hurdy-gurdy, recorder', oct:4, tie:true,
      audition: midi => send({t:'reed', midi}),
      note:'The drone holds a root and fifth under everything while this row is in the song; it takes the voice of the chosen instrument.',
      knobs: () => [picker('rb.inst','Instrument', RBI.map((n,i) => [i,n]), i => applySet(RBP[i])), picker('rb.chord','Voicing', CHN.map((n,i) => [i,n])), knob('rb.att','Attack'), knob('rb.rel','Release'),
        knob('rb.bright','Bright', true), knob('rb.vib','Vibrato'), knob('rb.det','Musette'), knob('rb.bel','Bellows'), knob('rb.drone','Drone'), picker('rb.dkey','Drone key', NOTE.map((n,i) => [i,n]))] });
    rack.append(rail(), songModule(), fxModule(), guitarModule(), mel, bel, rb, drumModule(), etherModule());
    const hint = $('p','hint');
    hint.innerHTML = 'Press <kbd>Space</kbd> to play or stop. The <b>Guitar</b> works from chords: choose a root and quality, click the steps where the chord changes, then fill the strum row with down and up strokes, a muted chop, a bass note or fingerpicked strings. The <b>Melody</b> bows or plucks a line. The <b>Bells</b> ring out and can scatter wind chimes. <b>Reed & Brass</b> carries the fanfares and the drones. The <b>Drums</b> march, tick like an old machine, or beat a frame drum. The <b>Ether</b> lays weather and radio underneath and plays slices of a tape you load. Everything then runs through the <b>Room</b> and onto a worn cassette.';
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
