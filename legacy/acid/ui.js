(function(){
  const KEY = 'acidrack.v1';
  const hot = window.claude && window.claude.hot;
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const DEF = defaultParams();
  let S = defaultState(); S.fxOpen = true; S.skin = 'enamel'; S.mode = 'pattern'; S.songOpen = true; S.chain = defaultChain();
  let scopeCol = '#ffb454';
  const applySkin = () => { const r = document.documentElement; if (S.skin && S.skin !== 'enamel') r.dataset.skin = S.skin; else delete r.dataset.skin; scopeCol = getComputedStyle(r).getPropertyValue('--amber').trim() || '#ffb454'; };
  function load(data){
    try {
      const raw = data || JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1 && raw.dev && raw.dev.length === 4){ S = raw; S.params = Object.assign(defaultParams(), raw.params); if (S.fxOpen === undefined) S.fxOpen = true; if (!S.skin) S.skin = 'enamel'; if (!S.chain) S.chain = defaultChain(); if (!S.mode) S.mode = 'pattern'; if (S.songOpen === undefined) S.songOpen = true; }
    } catch (e) {}
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 400); };

  // ----- audio plumbing -----
  let ctx = null, node = null, eng = null, analyser = null, playing = false;
  const queue = [];
  function send(m){ if (node && node.port) node.port.postMessage(m); else if (eng) eng.handle(m); else queue.push(m); }
  function onEngine(m){ if (m.t === 's') onStep(m.s); }
  function pushAll(){
    for (const k in S.params) send({t:'p', k, v:S.params[k]});
    send({t:'bpm', v:S.bpm});
    applyPatterns(true);
  }
  // ----- song chain: sections of patterns that play in order -----
  const song = { ci:0, bars:0, started:false, queued:false, next:0, sel:0 };
  const entryPats = e => e.p.map((ix,d) => ix < 0 ? null : S.dev[d].pats[ix]);
  function applyPatterns(now){
    if (S.mode === 'song' && S.chain.length) entryPats(S.chain[Math.min(song.ci, S.chain.length-1)]).forEach((data,d) => send({t:'pat', d, data, now}));
    else for (let d=0; d<4; d++) send({t:'pat', d, data:S.dev[d].pats[S.dev[d].cur], now});
  }
  function onStep(s){
    setNow(s);
    if (s < 0 || S.mode !== 'song' || !S.chain.length) return;
    if (s === 0){ if (song.started){ song.bars++; if (song.queued){ song.ci = song.next; song.bars = 0; song.queued = false; followEntry(); } } else song.started = true; }
    if (s === 8 && !song.queued){ const e = S.chain[song.ci]; if (e && song.bars + 1 >= e.bars){ song.next = (song.ci + 1) % S.chain.length; entryPats(S.chain[song.next]).forEach((data,d) => send({t:'pat', d, data, now:false})); song.queued = true; } }
  }
  function followEntry(){ const e = S.chain[song.ci]; if (e) e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); refresh.forEach(f => f()); markChain(); }
  let markChain = () => {}, drawChain = () => {};
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    queue.length = 0;
    try {
      const src = 'const makeEngine=' + makeEngine.toString() + ';class RackP extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("rack",RackP);';
      const url = URL.createObjectURL(new Blob([src], {type:'application/javascript'}));
      await ctx.audioWorklet.addModule(url);
      node = new AudioWorkletNode(ctx, 'rack', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
      node.port.onmessage = ev => onEngine(ev.data);
    } catch (err) {
      eng = makeEngine(ctx.sampleRate, onEngine);
      node = ctx.createScriptProcessor(1024, 0, 2);
      node.onaudioprocess = ev => eng.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), ev.outputBuffer.length);
    }
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    node.connect(analyser); analyser.connect(ctx.destination);
    pushAll();
    if (ctx.state !== 'running') await ctx.resume();
    drawScope();
  }
  async function togglePlay(){
    await boot();
    playing = !playing;
    if (playing){ song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(true); }
    send({t: playing ? 'play' : 'stop'});
    playBtn.setAttribute('aria-pressed', playing);
    playBtn.textContent = playing ? 'Stop' : 'Play';
    markChain();
  }

  // ----- controls -----
  const knobSet = {};
  function knob(key, label){
    const w = $('div','knob'); w.id = 'k-' + key.replace(/\./g,'-'); w.tabIndex = 0;
    w.setAttribute('role','slider'); w.setAttribute('aria-label',label); w.setAttribute('aria-valuemin',0); w.setAttribute('aria-valuemax',100);
    w.append($('div','cap'), $('span','',label));
    const set = (v, user) => {
      v = Math.min(1, Math.max(0, v)); S.params[key] = v;
      w.style.setProperty('--v', v); w.setAttribute('aria-valuenow', Math.round(v*100));
      if (user){ send({t:'p', k:key, v}); save(); }
    };
    let y0 = 0, v0 = 0;
    w.addEventListener('pointerdown', e => { w.setPointerCapture(e.pointerId); y0 = e.clientY; v0 = S.params[key]; e.preventDefault(); w.focus(); });
    w.addEventListener('pointermove', e => { if (w.hasPointerCapture(e.pointerId)) set(v0 + (y0 - e.clientY)/(e.shiftKey ? 600 : 150), true); });
    w.addEventListener('dblclick', () => set(DEF[key], true));
    w.addEventListener('wheel', e => { e.preventDefault(); set(S.params[key] - e.deltaY*0.0008, true); }, {passive:false});
    w.addEventListener('keydown', e => { const d = {ArrowUp:.02, ArrowRight:.02, ArrowDown:-.02, ArrowLeft:-.02}[e.key]; if (d){ e.preventDefault(); set(S.params[key] + d, true); } });
    knobSet[key] = () => set(S.params[key]);
    set(S.params[key]);
    return w;
  }
  const togSet = {};
  function toggle(key, label, cls){
    const b = $('button', cls || '', label); b.id = 't-' + key.replace(/\./g,'-'); b.type = 'button';
    const show = () => { b.setAttribute('aria-pressed', !!S.params[key]); if (key.endsWith('.wave')) b.textContent = S.params[key] ? 'SQUARE' : 'SAW'; };
    b.addEventListener('click', () => { S.params[key] = S.params[key] ? 0 : 1; show(); send({t:'p', k:key, v:S.params[key]}); save(); });
    togSet[key] = show; show();
    return b;
  }
  const selSet = {};
  function picker(key, label, opts){
    const f = $('label','readout'), sel = $('select'); sel.id = 's-' + key.replace(/\./g,'-');
    opts.forEach(([v,t]) => { const o = $('option','',t); o.value = v; sel.append(o); });
    sel.addEventListener('change', () => { S.params[key] = +sel.value; send({t:'p', k:key, v:+sel.value}); save(); });
    selSet[key] = () => { sel.value = S.params[key]; }; selSet[key]();
    f.append(sel, $('span','',label));
    return f;
  }
  const curPat = d => S.dev[d].pats[S.dev[d].cur];
  const commit = d => { if (S.mode === 'song'){ const e = S.chain[song.ci]; if (e && e.p[d] === S.dev[d].cur) send({t:'pat', d, data:curPat(d), now:true}); } else send({t:'pat', d, data:curPat(d), now:true}); save(); };

  // ----- running light -----
  const nowEls = Array.from({length:16}, () => []);
  let nowAt = -1;
  function setNow(s){
    if (nowAt >= 0) for (const e of nowEls[nowAt]) e.classList.remove('now');
    nowAt = s;
    if (s >= 0) for (const e of nowEls[s]) e.classList.add('now');
    if (s >= 0 && (s & 3) === 0) document.documentElement.classList.toggle('beat');
  }

  // ----- shared panel parts -----
  const refresh = [];
  function head(d, name, sub, tools){
    const h = $('div','head'), t = $('h2','',name); t.append($('i','',sub)); h.append(t);
    const pats = $('div','pats'); pats.append($('span','lab','Pattern'));
    const btns = [];
    for (let i=0; i<8; i++){
      const b = $('button','pat',String(i+1)); b.type = 'button'; b.id = 'pat-'+d+'-'+i; b.setAttribute('aria-label', name+' pattern '+(i+1));
      b.addEventListener('click', () => { S.dev[d].cur = i; if (S.mode !== 'song') send({t:'pat', d, data:curPat(d), now:false}); save(); refresh[d](); });
      btns.push(b); pats.append(b);
    }
    h.append(pats);
    for (const [label, fn] of tools){ const b = $('button','tool',label); b.type = 'button'; b.addEventListener('click', () => { fn(); commit(d); refresh[d](); }); h.append(b); }
    return { el:h, mark: () => btns.forEach((b,i) => b.setAttribute('aria-pressed', i === S.dev[d].cur)) };
  }
  function strip(d){
    const s = $('div','strip');
    s.append(knob('m'+d+'.lvl','Level'), knob('m'+d+'.pan','Pan'), knob('m'+d+'.flt','LP · HP'), knob('m'+d+'.snd','FX mix'));
    const sw = $('div','sw'); sw.append(toggle('m'+d+'.dist','Dist'), toggle('m'+d+'.mute','Mute'), toggle('m'+d+'.solo','Solo','solo')); s.append(sw);
    return s;
  }

  // ----- bass line panel -----
  function bassPanel(d){
    const id = 'b'+d, el = $('section','dev '+id);
    let sel = 0;
    const hd = head(d, 'Bass Line '+(d+1), 'mono synth', [
      ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyBass(); }],
      ['Random', () => { const q = emptyBass(), sc = [0,3,5,7,10,0,7,0], root = Math.floor(Math.random()*12);
        for (let i=0; i<16; i++){ q.on[i] = Math.random() < .72 ? 1 : 0; q.n[i] = (root + sc[Math.floor(Math.random()*sc.length)]) % 12; q.o[i] = Math.random() < .2 ? 1 : Math.random() < .3 ? -1 : 0; q.ac[i] = Math.random() < .28 ? 1 : 0; q.sl[i] = Math.random() < .2 ? 1 : 0; }
        S.dev[d].pats[S.dev[d].cur] = q; }]
    ]);
    const knobs = $('div','knobs'); knobs.append(toggle(id+'.wave','SAW','wave'));
    for (const k of BASS_KNOBS) knobs.append(knob(id+'.'+k[0], k[1]));
    const lanes = $('div','lanes'), cells = { note:[], on:[], ac:[], sl:[] };
    lanes.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led'); nowEls[i].push(l); lanes.append(l); }
    const lane = (label, mk) => { lanes.append($('span','lab',label)); for (let i=0; i<16; i++) lanes.append(mk(i)); };
    lane('Note', i => { const b = $('button','note'); b.type = 'button'; b.id = id+'-n-'+i; b.addEventListener('click', () => { sel = i; draw(); }); cells.note.push(b); return b; });
    const tg = (field, cls, word) => i => { const b = $('button','tg '+cls); b.type = 'button'; b.id = id+'-'+field+'-'+i; b.setAttribute('aria-label', word+' step '+(i+1));
      b.addEventListener('click', () => { const q = curPat(d); q[field][i] = q[field][i] ? 0 : 1; commit(d); draw(); }); cells[field].push(b); return b; };
    lane('Gate', tg('on','','Gate')); lane('Accent', tg('ac','acc','Accent')); lane('Slide', tg('sl','sld','Slide'));
    const sc = $('div','scroll'); sc.append(lanes);
    const keys = $('div','keys'); keys.append($('span','lab','Step note'));
    NOTE.forEach((nm,n) => { const b = $('button','pk'+(nm.length > 1 ? ' blk' : ''), nm); b.type = 'button'; b.id = id+'-key-'+n;
      b.addEventListener('click', async () => { const q = curPat(d); q.n[sel] = n; q.on[sel] = 1;
        if (!playing){ await boot(); send({t:'note', d, midi:36 + n + 12*q.o[sel]}); }
        sel = (sel+1) % 16; commit(d); draw(); });
      keys.append(b); });
    const oct = (label, dv) => { const b = $('button','tool',label); b.type = 'button'; b.addEventListener('click', () => { const q = curPat(d); q.o[sel] = Math.max(-1, Math.min(1, q.o[sel] + dv)); commit(d); draw(); }); keys.append(b); };
    oct('Oct −', -1); oct('Oct +', 1);
    function draw(){
      const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){
        const b = cells.note[i]; b.textContent = NOTE[q.n[i]] + (2 + q.o[i]);
        b.classList.toggle('rest', !q.on[i]); b.classList.toggle('sel', i === sel);
        b.setAttribute('aria-label', 'Step '+(i+1)+' '+(q.on[i] ? b.textContent : 'rest'));
        for (const f of ['on','ac','sl']){ cells[f][i].classList.toggle('on', !!q[f][i]); cells[f][i].setAttribute('aria-pressed', !!q[f][i]); }
      }
    }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- rhythm panel -----
  function drumPanel(d){
    const def = DRUMS[d-2], el = $('section','dev '+def.id), three = d === 3;
    let sel = 0;
    const hd = head(d, def.name, def.sub, [
      ['Clear lane', () => { curPat(d).l[sel].fill(0); }],
      ['Clear all', () => { S.dev[d].pats[S.dev[d].cur] = drumPat(def); }]
    ]);
    const voices = $('div','voices'), vEls = [];
    def.voices.forEach((v,ix) => {
      const box = $('div','voice'), nb = $('button','vname',v.name); nb.type = 'button'; nb.id = def.id+'-v-'+v.id;
      nb.addEventListener('click', async () => { sel = ix; draw(); if (!playing && v.id !== 'ac'){ await boot(); send({t:'aud', d, v:ix}); } });
      const vk = $('div','vk'); for (const k of v.k) vk.append(knob(def.id+'.'+v.id+'.'+k[0], k[1]));
      const vh = $('div','vh'); vh.append(nb);
      if (v.id !== 'ac'){ const mb = toggle(def.id+'.'+v.id+'.mute','M','vm'); mb.setAttribute('aria-label','Mute '+v.name); vh.append(mb); }
      box.append(vh, vk); voices.append(box); vEls.push(box);
    });
    const leds = $('div','ledrow'), steps = $('div','steps'), keys = [];
    for (let i=0; i<16; i++){
      const l = $('span','led'); nowEls[i].push(l); leds.append(l);
      const b = $('button','key'); b.type = 'button'; b.id = def.id+'-s-'+i;
      b.addEventListener('click', () => { const lane = curPat(d).l[sel], x = lane[i];
        lane[i] = (three && def.voices[sel]) ? (x === 0 ? 2 : x === 2 ? 1 : 0) : (x ? 0 : 1); commit(d); draw(); });
      keys.push(b); steps.append(b);
    }
    const sc = $('div','scroll'); sc.append(leds, steps);
    function draw(){
      const q = curPat(d); hd.mark();
      vEls.forEach((b,ix) => { b.classList.toggle('sel', ix === sel); b.classList.toggle('has', q.l[ix].some(Boolean)); });
      for (let i=0; i<16; i++){ const x = q.l[sel][i], b = keys[i];
        b.className = 'key' + (x ? (three ? (x === 2 ? ' on hard' : ' soft') : ' on') : '');
        b.setAttribute('aria-label', def.voices[sel].name+' step '+(i+1)+(x ? (three ? (x === 2 ? ' loud' : ' soft') : ' on') : ' off')); }
    }
    refresh[d] = draw;
    const main = $('div','main'); main.append(voices, sc);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- transport rail -----
  let playBtn, scope;
  function rail(){
    const r = $('header','rail');
    const mark = $('div','mark'); mark.append($('b','','Acid Rack'), $('small','','2 bass lines · 2 rhythm machines'));
    playBtn = $('button','play','Play'); playBtn.type = 'button'; playBtn.id = 'play'; playBtn.setAttribute('aria-pressed','false'); playBtn.addEventListener('click', togglePlay);
    const tempo = $('label','readout'); const bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 60; bpm.max = 200; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(200, Math.max(60, Math.round(+bpm.value || 128))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 92; scope.setAttribute('aria-label','Output waveform');
    const g1 = $('div','grp'); g1.append(playBtn, tempo, knob('g.shuf','Shuffle'));
    const g3 = $('div','grp'); g3.append($('span','cap-t','Dist'), knob('g.dist','Amount'), knob('g.dtone','Tone'));
    const g4 = $('div','grp'); g4.append(scope, knob('g.vol','Master'));
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['enamel','Enamel'],['mono','Mono'],['gear','Hardware'],['rave','Rave'],['uv','Blacklight']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); });
    sk.append(skSel, $('span','','Skin')); g4.append(sk);
    const reset = $('button','ghost','Reset'); reset.type = 'button'; reset.id = 'reset'; let armed = 0;
    reset.addEventListener('click', () => {
      if (!armed){ reset.textContent = 'Erase all?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Reset'; }, 3000); return; }
      clearTimeout(armed); armed = 0; reset.textContent = 'Reset';
      const open = S.fxOpen, skin = S.skin, sOpen = S.songOpen; S = defaultState(); S.fxOpen = open; S.skin = skin; S.songOpen = sOpen; S.mode = 'pattern'; S.chain = defaultChain(); song.sel = 0; song.ci = 0; bpm.value = S.bpm;
      for (const k in knobSet) knobSet[k](); for (const k in togSet) togSet[k](); for (const k in selSet) selSet[k]();
      refresh.forEach(f => f()); drawChain(); pushAll(); save();
    });
    r.append(mark, g1, g3, g4, reset);
    return r;
  }
  // ----- song panel -----
  function songPanel(){
    const el = $('section','fx songp'), h = $('div','head'), t = $('h2','','Song'); t.append($('i','','chain patterns into a track'));
    const body = $('div','fxbody songbody');
    const fold = $('button','ghost',''); fold.type = 'button'; fold.id = 'song-fold';
    const showFold = () => { body.hidden = !S.songOpen; fold.textContent = S.songOpen ? 'Hide' : 'Show'; fold.setAttribute('aria-expanded', !!S.songOpen); };
    fold.addEventListener('click', () => { S.songOpen = !S.songOpen; showFold(); save(); });
    const modeB = $('button','ghost',''); modeB.type = 'button'; modeB.id = 'mode';
    const showMode = () => { modeB.textContent = S.mode === 'song' ? 'Playing: song chain' : 'Playing: patterns'; modeB.setAttribute('aria-pressed', S.mode === 'song'); };
    modeB.addEventListener('click', () => { S.mode = S.mode === 'song' ? 'pattern' : 'song'; song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(!playing); showMode(); markChain(); save(); });
    h.append(t, modeB, fold);
    const chain = $('div','chain'), tools = $('div','ctools');
    const tb = (label, fn) => { const b = $('button','ghost',label); b.type = 'button'; b.addEventListener('click', () => { fn(); save(); drawChain(); }); return b; };
    tools.append(
      tb('Add from current', () => { S.chain.splice(song.sel + 1, 0, { p:[0,1,2,3].map(d => S.params['m'+d+'.mute'] ? -1 : S.dev[d].cur), bars:4 }); song.sel++; }),
      tb('Duplicate', () => { const e = S.chain[song.sel]; if (e){ S.chain.splice(song.sel + 1, 0, { p:e.p.slice(), bars:e.bars }); song.sel++; } }),
      tb('Move left', () => { const i = song.sel; if (i > 0){ [S.chain[i-1], S.chain[i]] = [S.chain[i], S.chain[i-1]]; song.sel--; } }),
      tb('Move right', () => { const i = song.sel; if (i < S.chain.length-1){ [S.chain[i+1], S.chain[i]] = [S.chain[i], S.chain[i+1]]; song.sel++; } }),
      tb('Remove', () => { if (S.chain.length > 1){ S.chain.splice(song.sel, 1); song.sel = Math.min(song.sel, S.chain.length-1); if (song.ci >= S.chain.length) song.ci = 0; } }),
      $('span','lab','Click a pattern number to cycle it; – turns that row off for the section. A section is the patterns selected when you add it.'));
    const SH = ['BL1','BL2','RA','RB'], NAMES = ['Bass Line 1','Bass Line 2','Rhythm A','Rhythm B'];
    drawChain = () => {
      chain.textContent = '';
      S.chain.forEach((e,i) => {
        const box = $('div','entry');
        const num = $('button','num','Section ' + (i+1)); num.type = 'button';
        num.addEventListener('click', () => { song.sel = i; e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); if (S.mode !== 'song') applyPatterns(false); refresh.forEach(f => f()); drawChain(); });
        box.append(num);
        e.p.forEach((ix,d) => { const b = $('button','ep r' + d + (ix < 0 ? ' off' : ''), SH[d] + ' ' + (ix < 0 ? '–' : ix+1)); b.type = 'button';
          b.setAttribute('aria-label', 'Section '+(i+1)+' '+NAMES[d]+': '+(ix < 0 ? 'off' : 'pattern '+(ix+1)));
          b.addEventListener('click', () => { e.p[d] = e.p[d] >= 7 ? -1 : e.p[d] + 1; save(); drawChain(); if (S.mode === 'song' && i === song.ci) send({t:'pat', d, data:entryPats(e)[d], now:false}); });
          box.append(b); });
        const bars = $('div','bars');
        const mk = (t, dv) => { const b = $('button','',t); b.type = 'button'; b.setAttribute('aria-label', (dv > 0 ? 'Longer' : 'Shorter') + ' section ' + (i+1)); b.addEventListener('click', () => { e.bars = Math.max(1, Math.min(32, e.bars + dv)); save(); drawChain(); }); return b; };
        bars.append(mk('−', -1), $('span','', e.bars + ' bar' + (e.bars > 1 ? 's' : '')), mk('+', 1));
        box.append(bars); chain.append(box);
      });
      markChain();
    };
    markChain = () => { [...chain.children].forEach((b,i) => { b.classList.toggle('cur', playing && S.mode === 'song' && i === song.ci); b.classList.toggle('sel', i === song.sel); }); };
    body.append(chain, tools);
    el.append(h, body); showMode(); showFold(); drawChain();
    return el;
  }
  // ----- effects rack -----
  function fxRack(){
    const el = $('section','fx'), h = $('div','head'), t = $('h2','','Effects Rack'); t.append($('i','','fed by each row\u2019s FX mix'));
    const body = $('div','fxbody');
    const fold = $('button','ghost',''); fold.type = 'button'; fold.id = 'fx-fold';
    const showFold = () => { body.hidden = !S.fxOpen; fold.textContent = S.fxOpen ? 'Hide' : 'Show'; fold.setAttribute('aria-expanded', !!S.fxOpen); };
    fold.addEventListener('click', () => { S.fxOpen = !S.fxOpen; showFold(); save(); });
    const rst = $('button','ghost','Reset rack'); rst.type = 'button';
    rst.addEventListener('click', () => { for (const k in DEF) if (k.startsWith('fx.') || k === 'g.dtime' || k === 'g.dfb'){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); if (knobSet[k]) knobSet[k](); if (togSet[k]) togSet[k](); if (selSet[k]) selSet[k](); } save(); });
    const sw = $('span','sw'); sw.append(toggle('fx.on','Rack on'));
    h.append(t, sw, rst, fold);
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    const hpw = $('span','sw'); hpw.append(toggle('fx.hp','High-pass'));
    body.append(
      box('Drive', knob('fx.drive','Amount')),
      box('Crush', knob('fx.crush','Amount')),
      box('Phaser', knob('fx.ph','Amount'), knob('fx.phr','Rate')),
      box('Flanger', knob('fx.fl','Amount')),
      box('Filter', knob('fx.cut','Cutoff'), knob('fx.res','Reso'), knob('fx.wob','Wobble'), picker('fx.wrate','Wobble rate',[[4,'1/4'],[8,'1/2'],[16,'1 bar'],[32,'2 bars'],[64,'4 bars']]), hpw),
      box('Delay', picker('g.dtime','Time',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2']]), knob('g.dfb','Repeats'), knob('fx.dlv','Level')),
      box('Reverb', knob('fx.rsz','Size'), knob('fx.rvb','Level')),
      box('Pump', knob('fx.pump','Duck')),
      box('Out', knob('fx.ret','Return')));
    el.append(h, body); showFold();
    return el;
  }
  function drawScope(){
    const c = scope.getContext('2d'), buf = new Float32Array(512);
    (function loop(){
      requestAnimationFrame(loop);
      analyser.getFloatTimeDomainData(buf);
      c.clearRect(0,0,scope.width,scope.height); c.strokeStyle = scopeCol; c.lineWidth = 2; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length-1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x,y) : c.moveTo(x,y); }
      c.stroke();
    })();
  }

  function start(data){
    load(data && data.S); applySkin();
    const rack = document.getElementById('rack');
    rack.append(rail(), songPanel(), fxRack(), bassPanel(0), bassPanel(1), drumPanel(2), drumPanel(3));
    const hint = $('p','hint');
    hint.innerHTML = '<kbd>Space</kbd> plays and stops. Drag a knob up or down, hold <kbd>Shift</kbd> for fine moves, double-click to reset it. On a bass line, pick a note cell and press a key to set it; the cursor steps forward. On a rhythm machine, pick a voice, then press step keys. On Rhythm B a step cycles loud, soft, off. Each row\u2019s <b>LP · HP</b> knob is a DJ filter: centre is off, left closes a low-pass, right opens a high-pass. <b>FX mix</b> moves that row from dry into the Effects Rack; at full it runs entirely through the rack. <b>Pump</b> ducks the bass lines and the rack on every kick. The small <b>M</b> beside a drum voice mutes just that voice. In <b>Song</b>, switch to the song chain and the rack steps through its sections by itself; each section picks a pattern per row or turns the row off.';
    rack.append(hint);
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select')) return; e.preventDefault(); togglePlay(); });
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
