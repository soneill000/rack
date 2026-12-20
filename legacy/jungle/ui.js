(function(){
  const KEY = 'junglerack.v1';
  const hot = window.claude && window.claude.hot;
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, fn) => { const b = $('button', cls, txt); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  const DEF = defaultParams();
  let S = defaultState();
  function load(data){
    try { const raw = data || JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1 && raw.dev && raw.chain){ S = migrate(raw); S.params = Object.assign(defaultParams(), raw.params); S.wav = [null,null]; }
    } catch (e) {}
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { const c = Object.assign({}, S, { wav:[null,null] }); localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }, 400); };

  // ----- audio -----
  let ctx = null, node = null, eng = null, analyser = null, playing = false, scopeCol = '#ffc21a';
  const breaks = [null,null], loaded = [null,null];
  function send(m, tr){ if (node && node.port) node.port.postMessage(m, tr || []); else if (eng) eng.handle(m); }
  const SR = () => ctx ? ctx.sampleRate : 48000;
  function genOpts(d){ const g = d ? 'gb.' : 'ga.', P = S.params; return { style:P[g+'style'], src:P[g+'src'], swing:P[g+'swing'], ghost:P[g+'ghost'], hats:P[g+'hats'], room:P[g+'room'], grit:P[g+'grit'], vinyl:P[g+'vinyl'], tune:P[g+'tune'], seed:P[g+'seed'] }; }
  function regen(d){
    if (loaded[d]) return;
    breaks[d] = genBreak(genOpts(d), SR());
    pushBuf(d); drawWave(d);
  }
  function pushBuf(d){ const b = loaded[d] || breaks[d]; if (!b) return; const copy = new Float32Array(b.data); send({t:'buf', d, data:copy, src:b.src, kick:b.kick}, [copy.buffer]); }
  const genT = [0,0];
  const regenSoon = d => { clearTimeout(genT[d]); genT[d] = setTimeout(() => regen(d), 120); };
  function onEngine(m){ if (m.t === 's') onStep(m.s); }
  function pushAll(){
    for (const k in S.params) send({t:'p', k, v:S.params[k]});
    send({t:'bpm', v:S.bpm});
    for (let d=0; d<2; d++) pushBuf(d);
    applyPatterns(true);
  }
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    try {
      const src = 'const makeEngine=' + makeEngine.toString() + ';class JR extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("jungle",JR);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'jungle', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
      node.port.onmessage = ev => onEngine(ev.data);
    } catch (err) {
      eng = makeEngine(ctx.sampleRate, onEngine);
      node = ctx.createScriptProcessor(1024, 0, 2);
      node.onaudioprocess = ev => eng.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), ev.outputBuffer.length);
    }
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    node.connect(analyser); analyser.connect(ctx.destination);
    if (ctx.sampleRate !== 48000) for (let d=0; d<2; d++) if (!loaded[d]) breaks[d] = genBreak(genOpts(d), ctx.sampleRate);
    pushAll();
    if (ctx.state !== 'running') await ctx.resume();
    drawScope();
  }
  let playBtn;
  async function togglePlay(){
    await boot();
    playing = !playing;
    if (playing){ song.ci = 0; song.bars = 0; song.started = false; song.queued = false; applyPatterns(true); send({t:'play'}); }
    else send({t:'stop'});
    playBtn.setAttribute('aria-pressed', playing); playBtn.textContent = playing ? 'Stop' : 'Play';
    markChain();
  }

  // ----- patterns and the song chain -----
  const song = { ci:0, bars:0, started:false, queued:false, next:0, sel:0 };
  const curPat = d => S.dev[d].pats[S.dev[d].cur];
  function entryPats(e){ return e.p.map((ix,d) => ix < 0 ? null : S.dev[d].pats[ix]); }
  function applyPatterns(now){
    if (S.mode === 'song' && S.chain.length){ const e = S.chain[Math.min(song.ci, S.chain.length-1)]; entryPats(e).forEach((data,d) => send({t:'pat', d, data, now})); }
    else for (let d=0; d<5; d++) send({t:'pat', d, data:curPat(d), now});
  }
  function commit(d){
    if (S.mode === 'song'){ const e = S.chain[song.ci]; if (e && e.p[d] === S.dev[d].cur) send({t:'pat', d, data:curPat(d), now:true}); }
    else send({t:'pat', d, data:curPat(d), now:true});
    save();
  }
  function onStep(s){
    setNow(s);
    if (s < 0 || S.mode !== 'song' || !S.chain.length) return;
    if (s === 0){
      if (song.started){ song.bars++; if (song.queued){ song.ci = song.next; song.bars = 0; song.queued = false; followEntry(); } }
      else song.started = true;
    }
    if (s === 8 && !song.queued){ const e = S.chain[song.ci]; if (e && song.bars + 1 >= e.bars){ song.next = (song.ci + 1) % S.chain.length; entryPats(S.chain[song.next]).forEach((data,d) => send({t:'pat', d, data, now:false})); song.queued = true; } }
  }
  function followEntry(){ const e = S.chain[song.ci]; if (e) e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); refresh.forEach(f => f()); markChain(); }

  // ----- controls -----
  const knobSet = {}, togSet = {}, selSet = {};
  function knob(key, label, after){
    const w = $('div','knob'); w.id = 'k-' + key.replace(/\./g,'-'); w.tabIndex = 0;
    w.setAttribute('role','slider'); w.setAttribute('aria-label',label); w.setAttribute('aria-valuemin',0); w.setAttribute('aria-valuemax',100);
    w.append($('div','cap'), $('span','',label));
    const set = (v, user) => { v = Math.min(1, Math.max(0, v)); S.params[key] = v; w.style.setProperty('--v', v); w.setAttribute('aria-valuenow', Math.round(v*100)); if (user){ send({t:'p', k:key, v}); save(); if (after) after(); } };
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
  function picker(key, label, opts, after){
    const f = $('label','readout'), sel = $('select'); sel.id = 's-' + key.replace(/\./g,'-');
    opts.forEach(([v,t]) => { const o = $('option','',t); o.value = v; sel.append(o); });
    sel.addEventListener('change', () => { S.params[key] = +sel.value; send({t:'p', k:key, v:+sel.value}); save(); if (after) after(); });
    selSet[key] = () => { sel.value = S.params[key]; }; selSet[key]();
    f.append(sel, $('span','',label)); return f;
  }

  // ----- running light -----
  let nowEls = [], nowAt = -1;
  let lastStep = 0;
  function setNow(s){
    lastStep = performance.now();
    if (nowAt >= 0 && nowEls[nowAt]) for (const e of nowEls[nowAt]) e.classList.remove('now');
    nowAt = s;
    if (s >= 0 && nowEls[s]) for (const e of nowEls[s]) e.classList.add('now');
    for (let d=0; d<2; d++) waveCursor(d, s);
  }

  // ----- shared module parts -----
  let refresh = [];
  function head(d, cls, name, sub, tools){
    const h = $('div','head'), pl = $('div','plate'); pl.append($('h2','',name), $('i','',sub)); h.append(pl);
    const pats = $('div','pats'); pats.append($('span','lab','Pattern')); const bs = [];
    for (let i=0; i<8; i++){ const b = btn('pat', String(i+1), () => { S.dev[d].cur = i; if (S.mode !== 'song') send({t:'pat', d, data:curPat(d), now:false}); save(); refresh[d](); });
      b.id = 'pat-'+d+'-'+i; b.setAttribute('aria-label', name+' pattern '+(i+1)); bs.push(b); pats.append(b); }
    h.append(pats);
    for (const [label, fn] of tools) h.append(btn('btn', label, () => { fn(); commit(d); refresh[d](); }));
    return { el:h, mark: () => bs.forEach((b,i) => b.setAttribute('aria-pressed', i === S.dev[d].cur)) };
  }
  function strip(d, extra){
    const s = $('div','strip');
    s.append(knob('m'+d+'.lvl','Level'), knob('m'+d+'.pan','Pan'), knob('m'+d+'.flt','LP · HP'), knob('m'+d+'.snd','FX mix'));
    if (extra) s.append(...extra);
    const sw = $('div','sw'); sw.append(toggle('m'+d+'.mute','Mute'), toggle('m'+d+'.solo','Solo','solo')); s.append(sw);
    return s;
  }
  const gapCls = i => (i % 4 === 3 && i < 15) ? ' g4' : '';

  // ----- break module -----
  const waves = [null,null];
  function breakModule(d){
    const key = d ? 'b' : 'a', g = d ? 'gb.' : 'ga.', el = $('section','panel mod ' + (d ? 'mb' : 'ma'));
    const hd = head(d, '', ROWS[d], d ? 'top loop' : 'main break', [
      ['Straight', () => { S.dev[d].pats[S.dev[d].cur] = straight(); }],
      ['Chop', () => { const q = straight(); for (let i=0; i<16; i++){ const r = Math.random(); if (r < .35) q.s[i] = [0,2,4,6,8,10,12,14][Math.floor(Math.random()*8)]; else if (r < .45) q.s[i] = -1; if (Math.random() < .1) q.r[i] = 1; } if (Math.random() < .7){ const k = 12 + Math.floor(Math.random()*2)*2; q.s[14] = q.s[15] = k; q.n[15] = 4; } S.dev[d].pats[S.dev[d].cur] = q; }],
      ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptySlice(); }]
    ]);
    // generator
    const gen = $('details','gen'); gen.open = d === 0; const sm = $('summary','','Break generator'); gen.append(sm);
    const row = $('div','genrow');
    const fname = $('span','fname','');
    const showName = () => { fname.textContent = loaded[d] ? 'Using ' + loaded[d].name : 'Generated · ' + (breaks[d] ? breaks[d].src : '') + ' BPM source'; };
    const newBtn = btn('btn','New break', () => { S.params[g+'seed'] = Math.floor(Math.random()*1e6); loaded[d] = null; regen(d); showName(); save(); });
    const fl = $('label','btn file','Load WAV'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'wav-'+d; fl.append(inp);
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      try { await boot(); const ab = await f.arrayBuffer(); const au = await ctx.decodeAudioData(ab);
        const n = au.length, mono = new Float32Array(n); for (let c=0; c<au.numberOfChannels; c++){ const ch = au.getChannelData(c); for (let i=0; i<n; i++) mono[i] += ch[i]/au.numberOfChannels; }
        const dur = n/au.sampleRate, bars = dur > 3.2 ? 2 : 1;
        loaded[d] = { data:mono, src:240*bars/dur, kick:null, name:f.name }; pushBuf(d); drawWave(d); showName();
      } catch (e) { fname.textContent = 'That file could not be read as audio. Try a WAV or MP3 loop.'; }
      inp.value = '';
    });
    const regenK = k => () => { loaded[d] = null; regenSoon(d); setTimeout(showName, 160); };
    row.append(picker(g+'style','Style', STYLES.map((s,i) => [i, s.name]), regenK()),
      knob(g+'src','Source', regenK()), knob(g+'swing','Swing', regenK()), knob(g+'ghost','Ghosts', regenK()), knob(g+'hats','Hats', regenK()),
      knob(g+'room','Room', regenK()), knob(g+'grit','Grit', regenK()), knob(g+'vinyl','Vinyl', regenK()), knob(g+'tune','Tune', regenK()), newBtn, fl, fname);
    gen.append(row);
    // grid
    const grid = $('div','grid'), wave = $('canvas','wave'); wave.width = 900; wave.height = 128; wave.setAttribute('aria-label', ROWS[d]+' waveform');
    waves[d] = { cv:wave, base:null };
    grid.append($('span','lab','Wave'), wave);
    grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    const mx = [];
    for (let r=0; r<16; r++){
      grid.append($('span','lab', r % 4 === 0 ? 'Slice ' + (r+1) : ''));
      mx.push([]);
      for (let i=0; i<16; i++){ const b = btn('mx' + gapCls(i), '', async () => { const q = curPat(d); q.s[i] = q.s[i] === r ? -1 : r; if (!playing){ await boot(); send({t:'slice', d, k:r}); } commit(d); draw(); });
        b.setAttribute('aria-label', 'Step '+(i+1)+' slice '+(r+1)); mx[r].push(b); grid.append(b); }
    }
    const lane = (label, mk) => { grid.append($('span','lab',label)); const a = []; for (let i=0; i<16; i++){ const b = mk(i); b.className += gapCls(i); a.push(b); grid.append(b); } return a; };
    const PITCH = [0,2,5,7,12,-12,-7,-5,-2];
    const rev = lane('Reverse', i => btn('tg','', () => { const q = curPat(d); q.r[i] = q.r[i] ? 0 : 1; commit(d); draw(); }));
    const roll = lane('Roll', i => btn('tg','', () => { const q = curPat(d); q.n[i] = (q.n[i] % 4) + 1; commit(d); draw(); }));
    const pit = lane('Pitch', i => btn('tg','', () => { const q = curPat(d); q.p[i] = PITCH[(PITCH.indexOf(q.p[i]) + 1) % PITCH.length]; commit(d); draw(); }));
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){
      const q = curPat(d); hd.mark();
      for (let r=0; r<16; r++) for (let i=0; i<16; i++){ const b = mx[r][i]; b.className = 'mx' + gapCls(i) + (q.s[i] === r ? ' on' : (r === i ? ' diag' : '')); b.setAttribute('aria-pressed', q.s[i] === r); }
      for (let i=0; i<16; i++){
        rev[i].className = 'tg' + gapCls(i) + (q.r[i] ? ' on' : ''); rev[i].textContent = q.r[i] ? '◀' : ''; rev[i].setAttribute('aria-label','Reverse step '+(i+1)+(q.r[i] ? ' on' : ' off'));
        roll[i].className = 'tg' + gapCls(i) + (q.n[i] > 1 ? ' on' : ''); roll[i].textContent = q.n[i] > 1 ? '×' + q.n[i] : ''; roll[i].setAttribute('aria-label','Roll step '+(i+1)+': '+q.n[i]);
        pit[i].className = 'tg' + gapCls(i) + (q.p[i] ? ' on' : ''); pit[i].textContent = q.p[i] ? (q.p[i] > 0 ? '+' : '') + q.p[i] : ''; pit[i].setAttribute('aria-label','Pitch step '+(i+1)+': '+q.p[i]);
      }
    }
    refresh[d] = draw;
    const main = $('div','main'); main.append(gen, sc);
    const body = $('div','body'); body.append(main, strip(d, [knob(key+'.pitch','Pitch'), knob(key+'.gate','Gate')]));
    el.append(hd.el, body); draw(); setTimeout(showName, 0);
    return el;
  }
  function drawWave(d){
    const w = waves[d], b = loaded[d] || breaks[d]; if (!w || !b) return;
    const cv = w.cv, c = cv.getContext('2d'), W = cv.width, H = cv.height, data = b.data, per = data.length/W;
    const col = getComputedStyle(cv.closest('.mod')).getPropertyValue('--acc').trim() || '#ffc21a';
    c.clearRect(0,0,W,H); c.fillStyle = col; c.globalAlpha = 0.85;
    for (let x=0; x<W; x++){ let mn = 1, mx = -1; const a = Math.floor(x*per), e = Math.floor((x+1)*per); for (let i=a; i<e; i++){ const v = data[i]; if (v < mn) mn = v; if (v > mx) mx = v; } c.fillRect(x, (0.5 - mx*0.46)*H, 1, Math.max(1, (mx-mn)*0.46*H)); }
    c.globalAlpha = 0.35; c.fillStyle = col; for (let k=1; k<16; k++) c.fillRect(Math.round(k*W/16), 0, k % 4 ? 1 : 2, H);
    c.globalAlpha = 1; w.base = c.getImageData(0,0,W,H);
  }
  function waveCursor(d, s){
    const w = waves[d]; if (!w || !w.base) return; const c = w.cv.getContext('2d'); c.putImageData(w.base, 0, 0);
    if (s < 0) return; const q = S.mode === 'song' ? entryPats(S.chain[song.ci] || {p:[0,0,0,0]})[d] : curPat(d); if (!q) return; const k = q.s[s]; if (k < 0) return;
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.22; c.fillRect(k*w.cv.width/16, 0, w.cv.width/16, w.cv.height); c.globalAlpha = 1;
  }

  // ----- Reese and stab modules -----
  function lineModule(d){
    const isChord = d === 4, f = isChord ? 'c' : 'n', el = $('section','panel mod ' + (isChord ? 'ms' : 'mr'));
    let sel = 0, oct = 1, qual = 1;
    const hd = head(d, '', ROWS[d], isChord ? 'chords and pads' : 'reese · sub · pulse', [['Clear', () => { S.dev[d].pats[S.dev[d].cur] = isChord ? emptyChord() : emptyLine(); }]]);
    const knobs = $('div','knobs');
    if (isChord) knobs.append(knob('s.cut','Cutoff'), knob('s.env','Env'), knob('s.dec','Decay'), knob('s.len','Length'), knob('s.det','Detune'));
    else knobs.append(picker('r.model','Model',[[0,'Reese'],[1,'Deep sub'],[2,'Pulse + sub']]), knob('r.det','Detune'), knob('r.mot','Motion'), knob('r.cut','Cutoff'), knob('r.res','Reso'), knob('r.env','Env'), knob('r.drive','Drive'), knob('r.glide','Glide'), knob('r.rel','Release'), knob('r.sub','Sub'));
    const grid = $('div','grid'); grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    grid.append($('span','lab', isChord ? 'Chord' : 'Note'));
    const els = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { sel = i; draw(); }); b.id = (isChord ? 'c' : 'n') + '-' + i; els.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'), octLab = $('span','lab','');
    const put = async (v, aud) => { curPat(d)[f][sel] = v; if (aud && !playing){ await boot(); send(aud); } sel = (sel + 1) % 16; commit(d); draw(); };
    keys.append($('span','lab', isChord ? 'Root' : 'Note'));
    NOTE.forEach((nm,n) => { const b = btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, () => {
      if (isChord){ const code = 1 + n + 12*qual; put(code, {t:'chord', code}); } else { const midi = 12*(oct+1) + n; put(midi, {t:'note', midi}); } });
      b.id = f + '-key-' + n; keys.append(b); });
    const qb = [];
    if (isChord) QUAL.forEach((q,i) => { const b = btn('btn', q, () => { qual = i; qb.forEach((x,j) => x.setAttribute('aria-pressed', j === qual)); }); b.setAttribute('aria-pressed', i === qual); qb.push(b); keys.append(b); });
    else keys.append(btn('btn','Oct −', () => { oct = Math.max(0, oct-1); const v = curPat(d).n[sel]; if (v > 12){ curPat(d).n[sel] = v - 12; commit(d); } draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(3, oct+1); const v = curPat(d).n[sel]; if (v > 0 && v < 60){ curPat(d).n[sel] = v + 12; commit(d); } draw(); }));
    keys.append(btn('btn','Hold', () => put(-1)), btn('btn','Rest', () => put(0)));
    const name = v => isChord ? NOTE[(v-1) % 12] + QUAL[Math.floor((v-1)/12)] : NOTE[v % 12] + (Math.floor(v/12) - 1);
    function draw(){
      const a = curPat(d)[f]; hd.mark();
      for (let i=0; i<16; i++){ const v = a[i], b = els[i];
        b.textContent = v > 0 ? name(v) : v < 0 ? '–' : '·';
        b.className = 'cell' + gapCls(i) + (v === 0 ? ' rest' : v < 0 ? ' hold' : '') + (i === sel ? ' sel' : '');
        b.setAttribute('aria-label', ROWS[d]+' step '+(i+1)+': '+(v > 0 ? b.textContent : v < 0 ? 'hold' : 'rest')); }
      if (!isChord) octLab.textContent = 'Octave ' + oct;
    }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- keys module: chord grid + playable keyboard -----
  const live = { oct:4, rec:false, held:new Set() };
  let keysPiano = null;
  async function liveOn(m){
    if (live.held.has(m)) return; live.held.add(m); await boot(); send({t:'kon', midi:m}); if (keysPiano) keysPiano(m, true);
    if (live.rec && playing && nowAt >= 0){
      const dur = 60/S.bpm/4*1000; let st = nowAt; if (performance.now() - lastStep > dur/2) st = (st + 1) % 16;
      const q = curPat(3); let v = q.k[st]; if (!Array.isArray(v)) v = [];
      if (!v.includes(m)) v.push(m); q.k[st] = v; commit(3); if (refresh[3]) refresh[3]();
    }
  }
  function liveOff(m){ if (!live.held.has(m)) return; live.held.delete(m); send({t:'koff', midi:m}); if (keysPiano) keysPiano(m, false); }
  function keysModule(){
    const d = 3, el = $('section','panel mod mk');
    const hd = head(d, '', ROWS[d], 'e-piano · pad · glass', [['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyKeys(); }]]);
    const knobs = $('div','knobs');
    knobs.append(picker('k.model','Model',[[0,'E-piano'],[1,'Poly pad'],[2,'Glass']]), knob('k.tone','Tone'), knob('k.atk','Attack'), knob('k.rel','Release'), knob('k.chor','Chorus'), knob('k.trem','Tremolo'),
      picker('k.oct','Grid range',[[2,'C2–B3'],[3,'C3–B4'],[4,'C4–B5']], () => buildGrid()));
    const sc = $('div','scroll'), gridBox = $('div');
    sc.append(gridBox);
    let cells = [], ties = [];
    const prevChord = i => { const k = curPat(d).k; for (let j=i-1; j>=0; j--) if (Array.isArray(k[j])) return k[j]; return []; };
    function buildGrid(){
      gridBox.textContent = ''; cells = []; ties = [];
      const grid = $('div','grid kgrid'), base = 12*(S.params['k.oct']+1);
      grid.append($('span'));
      for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
      for (let r=23; r>=0; r--){
        const m = base + r, nm = NOTE[m % 12], black = nm.length > 1;
        grid.append($('span','lab' + (black ? ' blkrow' : ''), nm === 'C' ? 'C' + (Math.floor(m/12)-1) : (nm === 'E' || nm === 'G' || nm === 'A') ? nm : ''));
        const row = [];
        for (let i=0; i<16; i++){ const b = btn('mx kx' + (black ? ' blk' : '') + gapCls(i), '', async () => {
            const q = curPat(d); let v = q.k[i]; v = Array.isArray(v) ? v : prevChord(i).slice();
            const at = v.indexOf(m); if (at >= 0) v.splice(at, 1); else { v.push(m); if (!playing){ await boot(); send({t:'kon', midi:m}); setTimeout(() => send({t:'koff', midi:m}), 300); } }
            q.k[i] = v; commit(d); draw(); });
          b.setAttribute('aria-label', 'Step '+(i+1)+' '+nm+(Math.floor(m/12)-1)); row.push(b); grid.append(b); }
        cells.push({ m, row });
      }
      grid.append($('span','lab','Hold'));
      for (let i=0; i<16; i++){ const b = btn('tg' + gapCls(i), '', () => { const q = curPat(d); q.k[i] = q.k[i] === -1 ? [] : -1; commit(d); draw(); }); ties.push(b); grid.append(b); }
      gridBox.append(grid); draw();
    }
    function draw(){
      const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){
        const v = q.k[i], tie = v === -1, notes = tie ? prevChord(i) : v;
        for (const c of cells){ const b = c.row[i], on = notes.includes(c.m); b.classList.toggle('on', on && !tie); b.classList.toggle('tie', on && tie); b.setAttribute('aria-pressed', on); }
        ties[i].classList.toggle('on', tie); ties[i].textContent = tie ? '–' : ''; ties[i].setAttribute('aria-label','Hold step '+(i+1)+(tie ? ' on' : ' off'));
      }
    }
    refresh[d] = draw;
    // playable keyboard
    const kb = $('div','kbd'), piano = $('div','piano'), keyEls = {};
    const recB = btn('btn','Record', () => { live.rec = !live.rec; recB.setAttribute('aria-pressed', live.rec); }); recB.id = 'rec'; recB.setAttribute('aria-pressed', false);
    const octLab = $('span','lab','');
    function buildPiano(){
      piano.textContent = ''; for (const k in keyEls) delete keyEls[k];
      const base = 12*(live.oct+1); let wi = 0;
      for (let n=0; n<25; n++){
        const m = base + n, black = NOTE[m % 12].length > 1;
        const k = $('button', black ? 'bk' : 'wk'); k.type = 'button'; k.setAttribute('aria-label', 'Play ' + NOTE[m % 12] + (Math.floor(m/12)-1));
        if (black) k.style.left = 'calc(' + (wi*100/15) + '% - 1.6%)'; else wi++;
        k.addEventListener('pointerdown', e => { e.preventDefault(); k.setPointerCapture(e.pointerId); liveOn(m); });
        const up = () => liveOff(m); k.addEventListener('pointerup', up); k.addEventListener('pointercancel', up); k.addEventListener('lostpointercapture', up);
        keyEls[m] = k; piano.append(k);
      }
      octLab.textContent = 'Keyboard C' + live.oct + '–C' + (live.oct+2);
    }
    keysPiano = (m, on) => { if (keyEls[m]) keyEls[m].classList.toggle('on', on); };
    const shift = dv => () => { for (const m of [...live.held]) liveOff(m); live.oct = Math.max(1, Math.min(6, live.oct + dv)); buildPiano(); };
    const ctl = $('div','keys'); ctl.append(recB, btn('btn','Oct −', shift(-1)), octLab, btn('btn','Oct +', shift(1)), $('span','lab','Computer keys: A W S E D F T G Y H U J K, Z / X shift octave'));
    kb.append(ctl, piano); buildPiano();
    const main = $('div','main'); main.append(knobs, sc, kb);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); buildGrid();
    keysModule.shift = dv => shift(dv)();
    return el;
  }

  // ----- song chain -----
  let markChain = () => {};
  function songModule(){
    const el = $('section','panel mod msong'), h = $('div','head'), pl = $('div','plate'); pl.append($('h2','','Song'), $('i','','chain patterns into a track'));
    const modeB = btn('btn', '', () => { S.mode = S.mode === 'song' ? 'pattern' : 'song'; song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(!playing); showMode(); save(); });
    modeB.id = 'mode';
    const showMode = () => { modeB.textContent = S.mode === 'song' ? 'Playing: song chain' : 'Playing: patterns'; modeB.setAttribute('aria-pressed', S.mode === 'song'); };
    const stF = $('label','readout'), stSel = $('select'); stSel.id = 'starter';
    [['jungle','Rolling jungle'],['liquid','Liquid']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; stSel.append(o); });
    stF.append(stSel, $('span','','Starter'));
    let arm = 0; const stB = btn('btn','Load starter', () => {
      if (!arm){ stB.textContent = 'Replace patterns?'; arm = setTimeout(() => { arm = 0; stB.textContent = 'Load starter'; }, 3500); return; }
      clearTimeout(arm); arm = 0; const skin = S.skin, open = S.fxOpen; S = stSel.value === 'liquid' ? liquidState() : defaultState(); S.skin = skin; S.fxOpen = open;
      loaded[0] = loaded[1] = null; for (let d=0; d<2; d++) breaks[d] = genBreak(genOpts(d), SR()); song.ci = 0; song.sel = 0; song.bars = 0; song.started = false; song.queued = false;
      build(); pushAll(); save(); });
    stB.id = 'load-starter';
    h.append(pl, stF, stB, modeB);
    const chain = $('div','chain'), tools = $('div','ctools');
    const structural = fn => () => { fn(); save(); drawChain(); };
    tools.append(
      btn('btn','Add from current', structural(() => { S.chain.splice(song.sel + 1, 0, { p:[0,1,2,3,4].map(d => S.params['m'+d+'.mute'] ? -1 : S.dev[d].cur), bars:4 }); song.sel++; })),
      btn('btn','Duplicate', structural(() => { const e = S.chain[song.sel]; if (e){ S.chain.splice(song.sel + 1, 0, { p:e.p.slice(), bars:e.bars }); song.sel++; } })),
      btn('btn','Move left', structural(() => { const i = song.sel; if (i > 0){ [S.chain[i-1], S.chain[i]] = [S.chain[i], S.chain[i-1]]; song.sel--; } })),
      btn('btn','Move right', structural(() => { const i = song.sel; if (i < S.chain.length-1){ [S.chain[i+1], S.chain[i]] = [S.chain[i], S.chain[i+1]]; song.sel++; } })),
      btn('btn','Remove', structural(() => { if (S.chain.length > 1){ S.chain.splice(song.sel, 1); song.sel = Math.min(song.sel, S.chain.length-1); if (song.ci >= S.chain.length) song.ci = 0; } })),
      $('span','lab','Click a pattern number to cycle it; – turns that row off for the section.'));
    const RC = ['ra','rb','rr','rk','rs'], SH = ['A','B','Bs','K','S'];
    function drawChain(){
      chain.textContent = '';
      S.chain.forEach((e,i) => {
        const box = $('div','entry'); box.dataset.i = i;
        const num = btn('num', 'Section ' + (i+1), () => { song.sel = i; e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); if (S.mode !== 'song') applyPatterns(false); refresh.forEach(f => f()); drawChain(); });
        box.append(num);
        e.p.forEach((ix,d) => { const b = btn('ep ' + RC[d] + (ix < 0 ? ' off' : ''), SH[d] + ' ' + (ix < 0 ? '–' : ix+1), () => { e.p[d] = e.p[d] >= 7 ? -1 : e.p[d] + 1; save(); drawChain(); if (S.mode === 'song' && i === song.ci) send({t:'pat', d, data:entryPats(e)[d], now:false}); });
          b.setAttribute('aria-label', 'Section '+(i+1)+' '+ROWS[d]+': '+(ix < 0 ? 'off' : 'pattern '+(ix+1))); box.append(b); });
        const bars = $('div','bars'), lab = $('span','', e.bars + ' bar' + (e.bars > 1 ? 's' : ''));
        bars.append(btn('', '−', () => { e.bars = Math.max(1, e.bars - 1); save(); drawChain(); }), lab, btn('', '+', () => { e.bars = Math.min(32, e.bars + 1); save(); drawChain(); }));
        box.append(bars); chain.append(box);
      });
      markChain();
    }
    markChain = () => { [...chain.children].forEach((b,i) => { b.classList.toggle('cur', playing && S.mode === 'song' && i === song.ci); b.classList.toggle('sel', i === song.sel); }); };
    el.append(h, chain, tools); showMode(); drawChain();
    return el;
  }

  // ----- effects rack -----
  function fxRack(){
    const el = $('section','panel mod mfx'), h = $('div','head'), pl = $('div','plate'); pl.append($('h2','','Effects'), $('i','','fed by each row’s FX mix'));
    const body = $('div','fxbody'), fold = btn('btn','', () => { S.fxOpen = !S.fxOpen; showFold(); save(); }); fold.id = 'fx-fold';
    const showFold = () => { body.hidden = !S.fxOpen; fold.textContent = S.fxOpen ? 'Hide' : 'Show'; fold.setAttribute('aria-expanded', !!S.fxOpen); };
    const rst = btn('btn','Reset rack', () => { for (const k in DEF) if (k.startsWith('fx.') || k === 'g.dtime' || k === 'g.dfb'){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); if (knobSet[k]) knobSet[k](); if (togSet[k]) togSet[k](); if (selSet[k]) selSet[k](); } save(); });
    const sw = $('span','sw'); sw.append(toggle('fx.on','Rack on'));
    h.append(pl, sw, rst, fold);
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    const hpw = $('span','sw'); hpw.append(toggle('fx.hp','High-pass'));
    body.append(
      box('Drive', knob('fx.drive','Amount')), box('Crush', knob('fx.crush','Amount')),
      box('Phaser', knob('fx.ph','Amount'), knob('fx.phr','Rate')), box('Flanger', knob('fx.fl','Amount')),
      box('Filter', knob('fx.cut','Cutoff'), knob('fx.res','Reso'), knob('fx.wob','Wobble'), picker('fx.wrate','Wobble rate',[[4,'1/4'],[8,'1/2'],[16,'1 bar'],[32,'2 bars'],[64,'4 bars']]), hpw),
      box('Delay', picker('g.dtime','Time',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2']]), knob('g.dfb','Repeats'), knob('fx.dlv','Level')),
      box('Reverb', knob('fx.rsz','Size'), knob('fx.rvb','Level')),
      box('Pump', knob('fx.pump','Duck')), box('Out', knob('fx.ret','Return')));
    el.append(h, body); showFold();
    return el;
  }

  // ----- transport + performance -----
  let scope;
  function applySkin(){ const r = document.documentElement; if (S.skin === 'xerox' || S.skin === 'studio') r.dataset.skin = S.skin; else delete r.dataset.skin; scopeCol = getComputedStyle(r).getPropertyValue('--amber').trim() || '#ffc21a'; if (S.skin === 'xerox') scopeCol = '#f2efe6'; for (let d=0; d<2; d++) drawWave(d); }
  function rail(){
    const r = $('header','panel rail mod');
    const mark = $('div','mark'); mark.append($('b','','Jungle Rack'), $('small','','2 break slicers · bass · keys · stabs'));
    playBtn = btn('play','Play', togglePlay); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed','false');
    const tempo = $('label','readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 120; bpm.max = 190; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(190, Math.max(120, Math.round(+bpm.value || 170))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 92; scope.setAttribute('aria-label','Output waveform');
    const g1 = $('div','grp'); g1.append(playBtn, tempo, knob('g.shuf','Shuffle'));
    const perf = $('div','perf');
    const hold = (label, id, down, up) => { const b = btn('hold', label); b.id = id;
      const on = async e => { e.preventDefault(); await boot(); b.classList.add('on'); down(); };
      const off = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); up(); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
      b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat){ e.stopPropagation(); on(e); } });
      b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' '){ e.stopPropagation(); off(); } });
      return b; };
    perf.append(hold('Delay throw','th-d', () => send({t:'throw', k:'d', v:1}), () => send({t:'throw', k:'d', v:0})),
      hold('Reverb throw','th-r', () => send({t:'throw', k:'r', v:1}), () => send({t:'throw', k:'r', v:0})),
      hold('Tape stop','tape', () => send({t:'tape', m:1, v:1}), () => send({t:'tape', m:1, v:0})),
      hold('Spin back','spin', () => send({t:'tape', m:2, v:1}), () => send({t:'tape', m:2, v:0})));
    const g4 = $('div','grp'); g4.append(scope, knob('g.vol','Master'));
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['sound','Soundsystem'],['studio','Studio'],['xerox','Xerox flyer']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); });
    sk.append(skSel, $('span','','Skin')); g4.append(sk);
    let armed = 0; const reset = btn('btn','Reset', () => {
      if (!armed){ reset.textContent = 'Erase all?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Reset'; }, 3000); return; }
      clearTimeout(armed); armed = 0; const skin = S.skin; S = defaultState(); S.skin = skin; loaded[0] = loaded[1] = null; for (let d=0; d<2; d++) breaks[d] = genBreak(genOpts(d), SR()); build(); pushAll(); save(); });
    reset.id = 'reset';
    r.append(mark, g1, perf, g4, reset);
    return r;
  }
  function drawScope(){
    const c = scope.getContext('2d'), buf = new Float32Array(512);
    (function loop(){
      requestAnimationFrame(loop); if (!scope.isConnected) return;
      analyser.getFloatTimeDomainData(buf);
      c.clearRect(0,0,scope.width,scope.height); c.strokeStyle = scopeCol; c.lineWidth = 2; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length-1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x,y) : c.moveTo(x,y); }
      c.stroke();
    })();
  }

  function build(){
    const rack = document.getElementById('rack'); rack.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; refresh = [];
    rack.append(rail(), songModule(), fxRack(), breakModule(0), breakModule(1), lineModule(2), keysModule(), lineModule(4));
    const hint = $('p','hint');
    hint.innerHTML = '<kbd>Space</kbd> plays and stops. Each break is cut into 16 slices: click the <b>slice grid</b> to choose which slice plays on each step (the faint diagonal is the original order), then add <b>Reverse</b>, <b>Roll</b> and <b>Pitch</b> per step. Change any generator knob and the break is rebuilt; <b>New break</b> rolls a fresh one in the same style, and <b>Load WAV</b> chops your own one- or two-bar loop instead. The hold buttons work while pressed: throws send the whole mix into the delay or reverb, tape stop slows everything to a halt, spin back rewinds the last few seconds. In <b>Song</b>, switch to the song chain to step through sections automatically, or load the <b>Liquid</b> starter. Play <b>Keys</b> with the mouse or your computer keyboard; arm <b>Record</b> while the rack plays to drop what you play onto the grid.';
    rack.append(hint);
    for (let d=0; d<2; d++) drawWave(d);
    if (analyser) drawScope();
  }
  function start(data){
    load(data && data.S);
    for (let d=0; d<2; d++) breaks[d] = genBreak(genOpts(d), SR());
    applySkin(); build(); applySkin();
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select') || e.target.classList.contains('hold')) return; e.preventDefault(); togglePlay(); });
    const QW = 'awsedftgyhujkolp;';
    document.addEventListener('keydown', e => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,select,textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'x'){ if (keysModule.shift) keysModule.shift(k === 'z' ? -1 : 1); return; }
      const i = QW.indexOf(k); if (i >= 0){ e.preventDefault(); liveOn(12*(live.oct+1) + i); }
    });
    document.addEventListener('keyup', e => { const i = QW.indexOf(e.key.toLowerCase()); if (i >= 0) liveOff(12*(live.oct+1) + i); });
    window.addEventListener('blur', () => { for (const m of [...live.held]) liveOff(m); });
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
