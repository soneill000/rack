(function(){
  const KEY = 'sigilrack.v1';
  const hot = window.claude && window.claude.hot;
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, fn) => { const b = $('button', cls, txt); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  const DEF = defaultParams();
  let S = baseState();
  function load(data){
    try { const raw = data || JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1 && raw.dev && raw.chain){ S = raw; S.params = Object.assign(defaultParams(), raw.params); if (!S.skinPicked && S.skin === 'void') S.skin = 'zine'; }
    } catch (e) {}
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 400); };

  // ----- audio -----
  let ctx = null, node = null, eng = null, analyser = null, playing = false, loopBuf = null, loopSrc = 'texture';
  function send(m, tr){ if (node && node.port) node.port.postMessage(m, tr || []); else if (eng) eng.handle(m); }
  const SR = () => ctx ? ctx.sampleRate : 48000;
  const texSecs = () => 2*16*15/S.bpm;
  function newTexture(){ loopBuf = genTexture(sigilOf(S.charged).seed, SR(), texSecs()); loopSrc = 'texture'; pushBuf(); drawWave(); }
  function pushBuf(){ if (!loopBuf) return; const c = new Float32Array(loopBuf); send({t:'buf', data:c}, [c.buffer]); }
  function onEngine(m){ if (m.t === 's') onStep(m.s, m.g); if (m.t === 'buf'){ loopBuf = m.data; loopSrc = 'resampled'; drawWave(); if (showSrc) showSrc(); } }
  function pushAll(){ for (const k in S.params) send({t:'p', k, v:S.params[k]}); send({t:'bpm', v:S.bpm}); pushBuf(); applyPatterns(true); }
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    try {
      const src = 'const makeEngine=' + makeEngine.toString() + ';class SR extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("sigil",SR);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'sigil', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
      node.port.onmessage = ev => onEngine(ev.data);
    } catch (err) {
      eng = makeEngine(ctx.sampleRate, onEngine);
      node = ctx.createScriptProcessor(2048, 0, 2);
      node.onaudioprocess = ev => eng.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), ev.outputBuffer.length);
    }
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    node.connect(analyser); analyser.connect(ctx.destination);
    if (loopSrc === 'texture') loopBuf = genTexture(sigilOf(S.charged).seed, ctx.sampleRate, texSecs());
    pushAll();
    if (ctx.state !== 'running') await ctx.resume();
    drawScope();
  }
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
    else for (let d=0; d<4; d++) send({t:'pat', d, data:curPat(d), now});
  }
  function commit(d){
    if (S.mode === 'song'){ const e = S.chain[song.ci]; if (e && e.p[d] === S.dev[d].cur) send({t:'pat', d, data:curPat(d), now:true}); }
    else send({t:'pat', d, data:curPat(d), now:true});
    save();
  }
  let gNow = -1;
  function onStep(s, g){
    gNow = g; setNow(s);
    if (s >= 0 && s % 4 === 0) document.documentElement.classList.toggle('beat');
    if (s < 0 || S.mode !== 'song' || !S.chain.length) return;
    if (s === 0){ if (song.started){ song.bars++; if (song.queued){ song.ci = song.next; song.bars = 0; song.queued = false; followEntry(); } } else song.started = true; }
    if (s === 8 && !song.queued){ const e = S.chain[song.ci]; if (e && song.bars + 1 >= e.bars){ song.next = (song.ci + 1) % S.chain.length; entryPats(S.chain[song.next]).forEach((data,d) => send({t:'pat', d, data, now:false})); song.queued = true; } }
  }
  function followEntry(){ const e = S.chain[song.ci]; if (e) e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); refresh.forEach(f => f && f()); markChain(); }

  // ----- controls -----
  const knobSet = {}, togSet = {}, selSet = {};
  function knob(key, label){
    const w = $('div','knob'); w.id = 'k-' + key.replace(/\./g,'-'); w.tabIndex = 0;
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
  function picker(key, label, opts, after){
    const f = $('label','readout'), sel = $('select'); sel.id = 's-' + key.replace(/\./g,'-');
    opts.forEach(([v,t]) => { const o = $('option','',t); o.value = v; sel.append(o); });
    sel.addEventListener('change', () => { S.params[key] = +sel.value; send({t:'p', k:key, v:+sel.value}); save(); if (after) after(); });
    selSet[key] = () => { sel.value = S.params[key]; }; selSet[key]();
    f.append(sel, $('span','',label)); return f;
  }
  const sig = (text, cls) => { const d = $('span', cls || ''); d.innerHTML = sigilSVG(text); return d.firstChild; };

  // ----- running light -----
  let nowEls = [], nowAt = -1, ritDraw = null;
  function setNow(s){
    if (nowAt >= 0 && nowEls[nowAt]) for (const e of nowEls[nowAt]) e.classList.remove('now');
    nowAt = s; if (s >= 0 && nowEls[s]) for (const e of nowEls[s]) e.classList.add('now');
    if (ritDraw) ritDraw(); waveCursor(s);
  }

  // ----- module parts -----
  let refresh = [];
  const gapCls = i => (i % 4 === 3 && i < 15) ? ' g4' : '';
  function head(d, name, sub, tools){
    const h = $('div','head'), pl = $('div','plate'); pl.append(sig(name), $('h2','',name), $('i','',sub)); h.append(pl);
    const pats = $('div','pats'); pats.append($('span','lab','Pattern')); const bs = [];
    for (let i=0; i<8; i++){ const b = btn('pat', String(i+1), () => { S.dev[d].cur = i; if (S.mode !== 'song') send({t:'pat', d, data:curPat(d), now:false}); save(); refresh[d](); });
      b.id = 'pat-'+d+'-'+i; b.setAttribute('aria-label', name+' pattern '+(i+1)); bs.push(b); pats.append(b); }
    h.append(pats);
    for (const [label, fn] of tools) h.append(btn('btn', label, () => { fn(); commit(d); refresh[d](); }));
    return { el:h, mark: () => bs.forEach((b,i) => b.setAttribute('aria-pressed', i === S.dev[d].cur)) };
  }
  function strip(d){
    const s = $('div','strip');
    s.append(knob('m'+d+'.lvl','Level'), knob('m'+d+'.pan','Pan'), knob('m'+d+'.flt','LP · HP'), knob('m'+d+'.snd','FX mix'));
    const sw = $('div','sw'); sw.append(toggle('m'+d+'.mute','Mute'), toggle('m'+d+'.solo','Solo','solo')); s.append(sw);
    return s;
  }
  const noteName = m => NOTE[m % 12] + (Math.floor(m/12) - 1);

  // ----- drone -----
  function droneModule(){
    const d = 0, el = $('section','panel mod m0'); let slot = 0, oct = 2;
    const hd = head(d, 'Drone', 'the ground · held tones that beat against each other', [['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyDrone(); }]]);
    const knobs = $('div','knobs');
    knobs.append(knob('dr.beat','Beating'), knob('dr.part','Partials'), knob('dr.drift','Drift'), knob('dr.swell','Swell'), knob('dr.breath','Breath'), knob('dr.glide','Glide'), toggle('dr.just','Just tuning','btn'));
    const slots = $('div','slots'), sb = [];
    slots.append($('span','lab','Voices'));
    for (let i=0; i<4; i++){ const b = btn('slot','', () => { slot = i; draw(); }); b.id = 'slot-'+i; sb.push(b); slots.append(b); }
    const keys = $('div','keys'), octLab = $('span','lab','');
    keys.append($('span','lab','Note'));
    NOTE.forEach((nm,n) => { const b = btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, async () => { curPat(d).n[slot] = 12*(oct+1) + n; slot = (slot + 1) % 4; await boot(); commit(d); draw(); }); keys.append(b); });
    keys.append(btn('btn','Oct −', () => { oct = Math.max(0, oct-1); draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(5, oct+1); draw(); }), btn('btn','Empty voice', () => { curPat(d).n[slot] = 0; commit(d); draw(); }));
    function draw(){ const q = curPat(d); hd.mark(); sb.forEach((b,i) => { const n = q.n[i]; b.textContent = n > 0 ? noteName(n) : '—'; b.classList.toggle('sel', i === slot); b.setAttribute('aria-label','Voice '+(i+1)+': '+(n > 0 ? noteName(n) : 'empty')); }); octLab.textContent = 'Octave ' + oct; }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, slots, keys);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- loop -----
  let wave = null, waveBase = null, showSrc = null;
  function loopModule(){
    const d = 1, el = $('section','panel mod m1');
    const hd = head(d, 'Loop', 'tape loop · resampler · what was heard returns', [['Free run', () => { S.dev[d].pats[S.dev[d].cur] = emptyLoop(); }]]);
    const knobs = $('div','knobs');
    const src = $('span','lab','');
    showSrc = () => { src.textContent = loopSrc === 'texture' ? 'Source: born of the charged glyph' : loopSrc === 'resampled' ? 'Source: the rack, heard back' : 'Source: ' + loopSrc; };
    const fl = $('label','btn'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'wav'; inp.style.cssText = 'position:absolute;opacity:0;width:1px;height:1px'; fl.style.position = 'relative'; fl.append('Load audio', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return;
      try { await boot(); const au = await ctx.decodeAudioData(await f.arrayBuffer()); const n = au.length, mono = new Float32Array(n);
        for (let c=0; c<au.numberOfChannels; c++){ const ch = au.getChannelData(c); for (let i=0; i<n; i++) mono[i] += ch[i]/au.numberOfChannels; }
        loopBuf = mono; loopSrc = f.name; pushBuf(); drawWave(); showSrc(); } catch (e) { src.textContent = 'That file could not be read as audio.'; }
      inp.value = ''; });
    knobs.append(knob('lp.speed','Speed'), toggle('lp.rev','Reverse','btn'), knob('lp.wob','Wow'), knob('lp.smear','Smear'), knob('lp.grit','Saturate'), knob('lp.tone','Tone'),
      picker('lp.bars','Loop spans',[[1,'1 bar'],[2,'2 bars'],[4,'4 bars']]));
    const ops = $('div','keys');
    const rb = $('label','readout'), rsel = $('select'); rsel.id = 'resample-bars'; [[1,'1 bar'],[2,'2 bars'],[4,'4 bars']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; rsel.append(o); }); rsel.value = 2; rb.append(rsel, $('span','','Capture'));
    ops.append(btn('btn','Resample the rack', async () => { await boot(); send({t:'resample', bars:+rsel.value}); }), rb, btn('btn','New texture', () => { newTexture(); showSrc(); }), fl, src);
    const grid = $('div','grid'); wave = $('canvas','wave'); wave.width = 900; wave.height = 120; wave.setAttribute('aria-label','Loop waveform');
    grid.append($('span','lab','Tape'), wave, $('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    const mx = [];
    for (let r=0; r<16; r++){ grid.append($('span','lab', r % 4 === 0 ? 'Jump to ' + (r+1) : ''));
      mx.push([]); for (let i=0; i<16; i++){ const b = btn('mx' + gapCls(i), '', () => { const q = curPat(d); q.s[i] = q.s[i] === r ? -1 : r; commit(d); draw(); }); b.setAttribute('aria-label','Step '+(i+1)+' jump to '+(r+1)); mx[r].push(b); grid.append(b); } }
    grid.append($('span','lab','Speed'));
    const SPN = ['', '×1', '½', '×2', '◀', '◀½'], sp = [];
    for (let i=0; i<16; i++){ const b = btn('tg' + gapCls(i), '', () => { const q = curPat(d); q.v[i] = (q.v[i] + 1) % 6; commit(d); draw(); }); sp.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d); hd.mark();
      for (let r=0; r<16; r++) for (let i=0; i<16; i++){ const b = mx[r][i]; b.className = 'mx' + gapCls(i) + (q.s[i] === r ? ' on' : (r === i ? ' diag' : '')); b.setAttribute('aria-pressed', q.s[i] === r); }
      for (let i=0; i<16; i++){ const v = q.v[i]; sp[i].className = 'tg' + gapCls(i) + (v ? ' on' : ''); sp[i].textContent = SPN[v]; sp[i].setAttribute('aria-label','Speed step '+(i+1)+': '+(v ? SPN[v] : 'unchanged')); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, ops, sc);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw(); showSrc();
    return el;
  }
  function drawWave(){
    if (!wave || !loopBuf) return; const c = wave.getContext('2d'), W = wave.width, H = wave.height, data = loopBuf, per = data.length/W;
    const col = getComputedStyle(document.documentElement).getPropertyValue('--c1').trim() || '#7a5cd6';
    c.clearRect(0,0,W,H); c.fillStyle = col;
    for (let x=0; x<W; x++){ let mn = 1, mx = -1; const a = Math.floor(x*per), e = Math.floor((x+1)*per); for (let i=a; i<e; i+=2){ const v = data[i]; if (v < mn) mn = v; if (v > mx) mx = v; } c.fillRect(x, (0.5 - mx*0.46)*H, 1, Math.max(1, (mx-mn)*0.46*H)); }
    c.globalAlpha = 0.3; for (let k=1; k<16; k++) c.fillRect(Math.round(k*W/16), 0, 1, H); c.globalAlpha = 1;
    waveBase = c.getImageData(0,0,W,H);
  }
  function waveCursor(s){ if (!wave || !waveBase) return; const c = wave.getContext('2d'); c.putImageData(waveBase,0,0); if (s < 0) return; c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(s*wave.width/16, 0, wave.width/16, wave.height); }

  // ----- ritual -----
  function ritualModule(){
    const d = 2, el = $('section','panel mod m2');
    const hd = head(d, 'Ritual', 'iron, bone and skin, each turning on its own wheel', [['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyRit(); }]]);
    const knobs = $('div','knobs'); knobs.append(knob('rt.gong','Gong'), knob('rt.bell','Bell'), knob('rt.metal','Metal'), knob('rt.dec','Decay'));
    const grid = $('div','grid'), hits = [], lens = [], probs = [];
    LANES.forEach((nm,L) => {
      const lane = $('div','lane');
      const nb = btn('nm', nm, async () => { await boot(); send({t:'hit', v:L}); }); nb.setAttribute('aria-label','Sound '+nm);
      const mb = toggle('rm.'+L, 'M', 'vm'); mb.setAttribute('aria-label','Mute '+nm);
      const lv = $('span','lenv',''); lens.push(lv);
      const dn = btn('mini','‹', () => { const q = curPat(d); q.len[L] = Math.max(1, q.len[L]-1); commit(d); draw(); }), up = btn('mini','›', () => { const q = curPat(d); q.len[L] = Math.min(16, q.len[L]+1); commit(d); draw(); });
      dn.setAttribute('aria-label', nm+' shorter cycle'); up.setAttribute('aria-label', nm+' longer cycle');
      const pr = $('input','prob'); pr.type = 'range'; pr.min = 0; pr.max = 100; pr.id = 'prob-'+L; pr.setAttribute('aria-label', nm+' chance');
      pr.addEventListener('input', () => { curPat(d).pr[L] = pr.value/100; commit(d); }); probs.push(pr);
      lane.append(nb, mb, dn, lv, up, pr); grid.append(lane); hits.push([]);
      for (let i=0; i<16; i++){ const b = btn('hit' + gapCls(i), '', () => { const q = curPat(d), x = q.l[L][i]; q.l[L][i] = x === 0 ? 2 : x === 2 ? 1 : 0; commit(d); draw(); }); hits[L].push(b); grid.append(b); }
    });
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d); hd.mark();
      for (let L=0; L<6; L++){ const ln = q.len[L]; lens[L].textContent = ln; probs[L].value = Math.round(q.pr[L]*100);
        const at = gNow >= 0 ? gNow % ln : -1;
        for (let i=0; i<16; i++){ const x = q.l[L][i], b = hits[L][i]; b.className = 'hit' + gapCls(i) + (x === 2 ? ' loud' : x === 1 ? ' soft' : '') + (i >= ln ? ' out' : '') + (i === at ? ' now' : '');
          b.setAttribute('aria-label', LANES[L]+' step '+(i+1)+(x === 2 ? ' loud' : x === 1 ? ' soft' : ' off')+(i >= ln ? ', outside the cycle' : '')); } } }
    refresh[d] = draw; ritDraw = () => { if (playing) draw(); };
    const main = $('div','main'); main.append(knobs, sc);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- chant -----
  function chantModule(){
    const d = 3, el = $('section','panel mod m3'); let sel = 0, oct = 3, vow = 3;
    const hd = head(d, 'Chant', 'the voice · vowels, choir, sub', [['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyChant(); }]]);
    const knobs = $('div','knobs'); knobs.append(knob('ch.choir','Choir'), knob('ch.sub','Sub'), knob('ch.whisper','Whisper'), knob('ch.vib','Vibrato'), knob('ch.glide','Glide'), knob('ch.shift','Throat'));
    const grid = $('div','grid'); grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    grid.append($('span','lab','Note')); const els = [], ws = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { sel = i; draw(); }); b.id = 'cn-'+i; els.push(b); grid.append(b); }
    grid.append($('span','lab','Vowel'));
    for (let i=0; i<16; i++){ const b = btn('tg' + gapCls(i), '', () => { const q = curPat(d); q.w[i] = (q.w[i] + 1) % 5; commit(d); draw(); }); ws.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'), octLab = $('span','lab','');
    const put = async (v, aud) => { const q = curPat(d); q.n[sel] = v; if (v > 0) q.w[sel] = vow; if (aud && !playing){ await boot(); send(aud); } sel = (sel + 1) % 16; commit(d); draw(); };
    keys.append($('span','lab','Note'));
    NOTE.forEach((nm,n) => { const b = btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, () => { const midi = 12*(oct+1) + n; put(midi, {t:'note', midi, w:vow}); }); keys.append(b); });
    keys.append(btn('btn','Oct −', () => { oct = Math.max(1, oct-1); draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(5, oct+1); draw(); }));
    const vb = []; VOWELS.forEach((v,i) => { const b = btn('btn', v, () => { vow = i; vb.forEach((x,j) => x.setAttribute('aria-pressed', j === vow)); }); b.setAttribute('aria-pressed', i === vow); b.setAttribute('aria-label','Vowel '+v); vb.push(b); keys.append(b); });
    keys.append(btn('btn','Hold', () => put(-1)), btn('btn','Rest', () => put(0)));
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const v = q.n[i], b = els[i]; b.textContent = v > 0 ? noteName(v) : v < 0 ? '–' : '·';
        b.className = 'cell' + gapCls(i) + (v === 0 ? ' rest' : v < 0 ? ' hold' : '') + (i === sel ? ' sel' : ''); b.setAttribute('aria-label','Chant step '+(i+1)+': '+(v > 0 ? b.textContent : v < 0 ? 'hold' : 'rest'));
        ws[i].textContent = v !== 0 ? VOWELS[q.w[i]] : ''; ws[i].className = 'tg' + gapCls(i) + (v !== 0 ? ' on' : ''); ws[i].setAttribute('aria-label','Vowel step '+(i+1)+': '+VOWELS[q.w[i]]); }
      octLab.textContent = 'Octave ' + oct; }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, keys);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- intent: write it, reduce it, charge it, forget it -----
  let railSig = null;
  function intentModule(){
    const el = $('section','panel mod mint'), h = $('div','head'), pl = $('div','plate'); pl.append(sig('Invocation'), $('h2','','Invocation'), $('i','','state the will · reduce it to a glyph · charge it · cast it into forgetting')); h.append(pl);
    const wrap = $('div','intent'), big = $('div','bigsig'), right = $('div'); right.style.display = 'grid'; right.style.gap = '8px';
    const ta = $('textarea'); ta.id = 'intent'; ta.placeholder = 'Write the statement of will — plainly, and as if already done'; ta.value = S.intent; ta.setAttribute('aria-label','Statement of will');
    const letters = $('div','letters');
    const show = () => { const t = ta.value || S.charged; big.innerHTML = sigilSVG(t); letters.textContent = sigilOf(t).uniq.join(' ') || '—'; };
    ta.addEventListener('input', () => { S.intent = ta.value; show(); save(); });
    const row = $('div','row');
    const charge = btn('btn','Charge', async () => { if (!ta.value.trim()){ status.textContent = 'Nothing is stated. Nothing can be charged.'; return; } S.charged = ta.value; save(); newTexture(); if (railSig) railSig(); if (showSrc) showSrc(); status.textContent = 'Charged. The glyph is sealed into the tape; the loop now turns on it.'; });
    charge.id = 'charge';
    const forget = btn('btn','Forget', () => { ta.value = ''; S.intent = ''; save(); show(); status.textContent = 'Cast down into forgetting. The words are gone from the waking mind; the glyph keeps working.'; });
    const status = $('span','lab','');
    row.append(charge, forget, status);
    right.append(ta, letters, row); wrap.append(big, right); el.append(h, wrap); show();
    return el;
  }

  // ----- song chain -----
  let markChain = () => {};
  function songModule(){
    const el = $('section','panel mod msong'), h = $('div','head'), pl = $('div','plate'); pl.append(sig('Working'), $('h2','','The Working'), $('i','','the stages of the rite, blackening to reddening'));
    const modeB = btn('btn', '', () => { S.mode = S.mode === 'song' ? 'pattern' : 'song'; song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(!playing); showMode(); save(); });
    modeB.id = 'mode';
    const showMode = () => { modeB.textContent = S.mode === 'song' ? 'Following the working' : 'Holding single patterns'; modeB.setAttribute('aria-pressed', S.mode === 'song'); };
    const stF = $('label','readout'), stSel = $('select'); stSel.id = 'starter';
    [['rite','Nigredo · drone rite'],['equinox','Albedo · equinox'],['liturgy','Rubedo · industrial liturgy']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; stSel.append(o); });
    stF.append(stSel, $('span','','Stage of the work'));
    let arm = 0; const stB = btn('btn','Summon', () => {
      if (!arm){ stB.textContent = 'Overwrite the working?'; arm = setTimeout(() => { arm = 0; stB.textContent = 'Summon'; }, 3500); return; }
      clearTimeout(arm); arm = 0; const skin = S.skin, ch = S.charged; S = starter(stSel.value); S.skin = skin; S.charged = ch;
      song.ci = 0; song.sel = 0; song.bars = 0; song.started = false; song.queued = false; loopSrc = 'texture'; loopBuf = genTexture(sigilOf(S.charged).seed, SR(), texSecs()); build(); pushAll(); save(); });
    stB.id = 'load-starter';
    h.append(pl, stF, stB, modeB);
    const chain = $('div','chain'), tools = $('div','ctools');
    const structural = fn => () => { fn(); save(); drawChain(); };
    tools.append(
      btn('btn','Add from current', structural(() => { S.chain.splice(song.sel + 1, 0, { p:[0,1,2,3].map(d => S.params['m'+d+'.mute'] ? -1 : S.dev[d].cur), bars:4 }); song.sel++; })),
      btn('btn','Duplicate', structural(() => { const e = S.chain[song.sel]; if (e){ S.chain.splice(song.sel + 1, 0, { p:e.p.slice(), bars:e.bars }); song.sel++; } })),
      btn('btn','Move left', structural(() => { const i = song.sel; if (i > 0){ [S.chain[i-1], S.chain[i]] = [S.chain[i], S.chain[i-1]]; song.sel--; } })),
      btn('btn','Move right', structural(() => { const i = song.sel; if (i < S.chain.length-1){ [S.chain[i+1], S.chain[i]] = [S.chain[i], S.chain[i+1]]; song.sel++; } })),
      btn('btn','Remove', structural(() => { if (S.chain.length > 1){ S.chain.splice(song.sel, 1); song.sel = Math.min(song.sel, S.chain.length-1); if (song.ci >= S.chain.length) song.ci = 0; } })),
      $('span','lab','Click a pattern to cycle it. – leaves that rite silent for the stage.'));
    const SH = ['Dr','Lp','Rt','Ch'];
    const roman = n => { let r = ''; for (const [v,l] of [[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']]) while (n >= v){ r += l; n -= v; } return r; };
    function drawChain(){
      chain.textContent = '';
      S.chain.forEach((e,i) => {
        const box = $('div','entry');
        box.append(btn('num', 'Stage ' + roman(i+1), () => { song.sel = i; e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); if (S.mode !== 'song') applyPatterns(false); refresh.forEach(f => f && f()); drawChain(); }));
        e.p.forEach((ix,d) => { const b = btn('ep r' + d + (ix < 0 ? ' off' : ''), SH[d] + ' ' + (ix < 0 ? '–' : ix+1), () => { e.p[d] = e.p[d] >= 7 ? -1 : e.p[d] + 1; save(); drawChain(); if (S.mode === 'song' && i === song.ci) send({t:'pat', d, data:entryPats(e)[d], now:false}); });
          b.setAttribute('aria-label','Stage '+(i+1)+' '+ROWS[d]+': '+(ix < 0 ? 'silent' : 'pattern '+(ix+1))); box.append(b); });
        const bars = $('div','bars'); bars.append(btn('','−', () => { e.bars = Math.max(1, e.bars - 1); save(); drawChain(); }), $('span','', e.bars + ' bar' + (e.bars > 1 ? 's' : '')), btn('','+', () => { e.bars = Math.min(64, e.bars + 1); save(); drawChain(); }));
        box.append(bars); chain.append(box);
      });
      markChain();
    }
    markChain = () => { [...chain.children].forEach((b,i) => { b.classList.toggle('cur', playing && S.mode === 'song' && i === song.ci); b.classList.toggle('sel', i === song.sel); }); };
    el.append(h, chain, tools); showMode(); drawChain();
    return el;
  }

  // ----- effects bus -----
  function fxModule(){
    const el = $('section','panel mod mfx'), h = $('div','head'), pl = $('div','plate'); pl.append(sig('Effects'), $('h2','','The Outer Circle'), $('i','','effects, fed by each rite’s FX mix'));
    const rst = btn('btn','Reset effects', () => { for (const k in DEF) if (k.startsWith('fx.') || k === 'g.dtime' || k === 'g.dfb'){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); if (knobSet[k]) knobSet[k](); if (togSet[k]) togSet[k](); if (selSet[k]) selSet[k](); } save(); });
    h.append(pl, rst);
    const body = $('div','fxbody');
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    body.append(
      box('Ring mod', knob('fx.ring','Amount'), knob('fx.rfreq','Freq')),
      box('Pitch shift', knob('fx.shift','Amount'), picker('fx.semi','Interval',[[-12,'−12'],[-7,'−7'],[-5,'−5'],[7,'+7'],[12,'+12']])),
      box('Crush', knob('fx.crush','Amount')),
      box('Filter', knob('fx.cut','Cutoff'), knob('fx.res','Reso'), toggle('fx.hp','High-pass','btn')),
      box('Echo', picker('g.dtime','Time',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2'],[12,'3/4']]), knob('g.dfb','Repeats'), knob('fx.dlv','Level')),
      box('Cathedral', knob('fx.cath','Level'), knob('fx.t60','Decay'), knob('fx.damp','Bright')),
      box('Out', knob('fx.ret','Return')));
    el.append(h, body);
    return el;
  }

  // ----- rail -----
  let scope;
  function applySkin(){ const r = document.documentElement; if (S.skin && S.skin !== 'void') r.dataset.skin = S.skin; else delete r.dataset.skin; if (loopBuf) drawWave(); }
  function rail(){
    const r = $('header','panel rail mod mint');
    const mark = $('div','mark'), ms = $('span'); const t = $('div'); t.append($('b','','Sigil Rack'), $('small','','an engine for the inner planes'));
    railSig = () => { ms.innerHTML = sigilSVG(S.charged); }; railSig(); mark.append(ms, t);
    playBtn = btn('play', playing ? 'Stop' : 'Play', togglePlay); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed', playing);
    const tempo = $('label','readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 30; bpm.max = 180; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(180, Math.max(30, Math.round(+bpm.value || 66))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 92; scope.setAttribute('aria-label','Output waveform');
    const g1 = $('div','grp'); g1.append(playBtn, tempo, knob('g.swing','Swing'));
    const g2 = $('div','grp'); g2.append(scope, knob('g.vol','Master'));
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['zine','Xerox'],['void','Void'],['vellum','Vellum']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; S.skinPicked = true; applySkin(); save(); });
    sk.append(skSel, $('span','','Skin')); g2.append(sk);
    let armed = 0; const reset = btn('btn','Banish all', () => {
      if (!armed){ reset.textContent = 'Erase every working?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Banish all'; }, 3000); return; }
      clearTimeout(armed); armed = 0; const skin = S.skin; S = baseState(); S.skin = skin; loopSrc = 'texture'; loopBuf = genTexture(sigilOf(S.charged).seed, SR(), texSecs()); build(); pushAll(); save(); });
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
      c.clearRect(0,0,scope.width,scope.height); c.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim(); c.lineWidth = 1.5; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length-1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x,y) : c.moveTo(x,y); }
      c.stroke();
    })();
  }

  function build(){
    const rack = document.getElementById('rack'); rack.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; refresh = []; ritDraw = null;
    rack.append(rail(), intentModule(), songModule(), fxModule(), droneModule(), loopModule(), ritualModule(), chantModule());
    const hint = $('p','hint');
    hint.innerHTML = '<kbd>Space</kbd> plays and stops. First the <b>Invocation</b>: write the will as if already done, <b>Charge</b> it so the glyph seeds the tape, then cast the words into forgetting. The <b>Drone</b> is the ground — up to four held tones; <b>Just tuning</b> sets them in pure ratios and <b>Beating</b> sets each against a twin so the chord breathes. The <b>Loop</b> returns what was heard: begin from the glyph’s texture, <b>Resample the rack</b> to take back what just sounded, or bring your own audio, then turn it, reverse it, smear it. Each <b>Ritual</b> lane turns on its own wheel (‹ ›) and its own chance, so iron, bone and skin fall in and out of step. The <b>Chant</b> sings each step on a vowel. <b>The Working</b> carries the rite through its stages; the three starters move from blackening, through whitening, to reddening.';
    rack.append(hint);
    if (loopBuf) drawWave();
  }
  function start(data){
    load(data && data.S);
    loopBuf = genTexture(sigilOf(S.charged).seed, SR(), texSecs());
    applySkin(); build();
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select,textarea')) return; e.preventDefault(); togglePlay(); });
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
