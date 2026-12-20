(function(){
  const KEY = 'dubrack.v1';
  const hot = window.claude && window.claude.hot;
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, fn) => { const b = $('button', cls, txt); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  const DEF = defaultParams();
  let S = defaultState();
  function load(data){
    try { const raw = data || JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1 && raw.dev && raw.chain){ S = raw; S.params = Object.assign(defaultParams(), raw.params); }
    } catch (e) {}
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 400); };

  // ----- audio -----
  let ctx = null, node = null, eng = null, analyser = null, playing = false;
  function send(m){ if (node && node.port) node.port.postMessage(m); else if (eng) eng.handle(m); }
  function onEngine(m){ if (m.t === 's') onStep(m.s); }
  function pushAll(){ for (const k in S.params) send({t:'p', k, v:S.params[k]}); send({t:'bpm', v:S.bpm}); applyPatterns(true); }
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    try {
      const src = 'const makeEngine=' + makeEngine.toString() + ';class DR extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("dub",DR);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'dub', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
      node.port.onmessage = ev => onEngine(ev.data);
    } catch (err) {
      eng = makeEngine(ctx.sampleRate, onEngine);
      node = ctx.createScriptProcessor(1024, 0, 2);
      node.onaudioprocess = ev => eng.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), ev.outputBuffer.length);
    }
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
    node.connect(analyser); analyser.connect(ctx.destination);
    pushAll();
    if (ctx.state !== 'running') await ctx.resume();
    drawVU();
  }
  let playBtn;
  async function togglePlay(){
    await boot();
    playing = !playing;
    if (playing){ song.ci = 0; song.bars = 0; song.started = false; song.queued = false; applyPatterns(true); send({t:'play'}); } else send({t:'stop'});
    playBtn.setAttribute('aria-pressed', playing); playBtn.textContent = playing ? 'Stop' : 'Play';
    markChain();
  }

  // ----- patterns and song chain -----
  const song = { ci:0, bars:0, started:false, queued:false, next:0, sel:0 };
  const curPat = d => S.dev[d].pats[S.dev[d].cur];
  const entryPats = e => e.p.map((ix,d) => ix < 0 ? null : S.dev[d].pats[ix]);
  function applyPatterns(now){
    if (S.mode === 'song' && S.chain.length){ entryPats(S.chain[Math.min(song.ci, S.chain.length-1)]).forEach((data,d) => send({t:'pat', d, data, now})); }
    else for (let d=0; d<4; d++) send({t:'pat', d, data:curPat(d), now});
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
  function followEntry(){ const e = S.chain[song.ci]; if (e) e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); refresh.forEach(f => f()); markChain(); }

  // ----- controls -----
  const knobSet = {}, togSet = {}, selSet = {};
  function knob(key, label, cls){
    const w = $('div','knob' + (cls ? ' ' + cls : '')); w.id = 'k-' + key.replace(/\./g,'-'); w.tabIndex = 0;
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
  function picker(key, label, opts){
    const f = $('label','readout'), sel = $('select'); sel.id = 's-' + key.replace(/\./g,'-');
    opts.forEach(([v,t]) => { const o = $('option','',t); o.value = v; sel.append(o); });
    sel.addEventListener('change', () => { S.params[key] = +sel.value; send({t:'p', k:key, v:+sel.value}); save(); });
    selSet[key] = () => { sel.value = S.params[key]; }; selSet[key]();
    f.append(sel, $('span','',label)); return f;
  }
  function hold(label, id, down, up, cls){
    const b = btn('hold' + (cls ? ' ' + cls : ''), label); b.id = id;
    const on = async e => { e.preventDefault(); await boot(); b.classList.add('on'); down(); };
    const off = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); up(); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    b.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat){ e.stopPropagation(); on(e); } });
    b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' '){ e.stopPropagation(); off(); } });
    return b;
  }

  // ----- running light -----
  let nowEls = [], nowAt = -1;
  function setNow(s){
    if (nowAt >= 0 && nowEls[nowAt]) for (const e of nowEls[nowAt]) e.classList.remove('now');
    nowAt = s; if (s >= 0 && nowEls[s]) for (const e of nowEls[s]) e.classList.add('now');
  }

  // ----- shared module parts -----
  let refresh = [];
  const gapCls = i => (i % 4 === 3 && i < 15) ? ' g4' : '';
  function head(d, name, sub, tools){
    const h = $('div','head'), pl = $('div','plate'); pl.append($('h2','',name), $('i','',sub)); h.append(pl);
    const pats = $('div','pats'); pats.append($('span','lab','Pattern')); const bs = [];
    for (let i=0; i<8; i++){ const b = btn('pat', String(i+1), () => { S.dev[d].cur = i; if (S.mode !== 'song') send({t:'pat', d, data:curPat(d), now:false}); save(); refresh[d](); });
      b.id = 'pat-'+d+'-'+i; b.setAttribute('aria-label', name+' pattern '+(i+1)); bs.push(b); pats.append(b); }
    h.append(pats);
    for (const [label, fn] of tools) h.append(btn('btn', label, () => { fn(); commit(d); refresh[d](); }));
    return { el:h, mark: () => bs.forEach((b,i) => b.setAttribute('aria-pressed', i === S.dev[d].cur)) };
  }
  function strip(d){
    const s = $('div','strip');
    s.append(knob('m'+d+'.lvl','Level'), knob('m'+d+'.pan','Pan'), knob('m'+d+'.flt','LP · HP','k-flt'), knob('m'+d+'.echo','Echo','k-echo'), knob('m'+d+'.spr','Spring','k-spr'));
    const sw = $('div','sw'); sw.append(toggle('m'+d+'.mute','Drop'), toggle('m'+d+'.solo','Solo','solo')); s.append(sw);
    s.append(hold('Echo throw', 'throw-'+d, () => send({t:'throw', r:d, v:1}), () => send({t:'throw', r:d, v:0})));
    return s;
  }

  // ----- drums -----
  function drumModule(){
    const d = 0, el = $('section','panel mod md');
    const hd = head(d, 'Drums', 'one drop · rockers · steppers', [['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyDrums(); }]]);
    const knobs = $('div','knobs');
    knobs.append(knob('d.ktune','Kick'), knob('d.kdec','Boom'), knob('d.rim','Rim'), knob('d.stone','Snare'), knob('d.snap','Snap'), knob('d.hdec','Hat'), knob('d.odec','Open'), knob('d.ttune','Tom'));
    const grid = $('div','grid'); grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    const hits = [];
    VOICES.forEach((nm,v) => {
      const lane = $('div','lane'), lb = btn('lab', nm, async () => { if (!playing){ await boot(); send({t:'drum', v}); } });
      lb.style.background = 'transparent'; lb.style.padding = '0';
      const mb = toggle('dm.'+v, 'M', 'vm'); mb.setAttribute('aria-label','Mute '+nm);
      lane.append(lb, mb); grid.append(lane); hits.push([]);
      for (let i=0; i<16; i++){ const b = btn('hit' + gapCls(i), '', () => { const q = curPat(d), x = q.l[v][i]; q.l[v][i] = x === 0 ? 2 : x === 2 ? 1 : 0; commit(d); draw(); });
        hits[v].push(b); grid.append(b); }
    });
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d); hd.mark();
      for (let v=0; v<VOICES.length; v++) for (let i=0; i<16; i++){ const x = q.l[v][i], b = hits[v][i]; b.className = 'hit' + gapCls(i) + (x === 2 ? ' loud' : x === 1 ? ' soft' : ''); b.setAttribute('aria-label', VOICES[v]+' step '+(i+1)+(x === 2 ? ' loud' : x === 1 ? ' soft' : ' off')); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- bass / melodica / skank rows -----
  function noteModule(d){
    const isChord = d === 2, f = isChord ? 'c' : 'n', el = $('section','panel mod ' + ['','mb','mk','mm'][d]);
    let sel = 0, oct = d === 1 ? 2 : 4, qual = 1;
    const subs = ['', 'round and heavy', 'offbeat chops', 'lead line'];
    const hd = head(d, ROWS[d], subs[d], [['Clear', () => { S.dev[d].pats[S.dev[d].cur] = isChord ? emptyChord() : emptyLine(); }]]);
    const knobs = $('div','knobs');
    if (d === 1) knobs.append(knob('b.tone','Tone'), knob('b.drive','Drive'), knob('b.glide','Glide'), knob('b.rel','Release'));
    if (d === 2) knobs.append(picker('k.model','Voice',[[0,'Guitar'],[1,'Organ']]), knob('k.chop','Chop'), knob('k.tone','Tone'));
    if (d === 3) knobs.append(knob('m.tone','Tone'), knob('m.vib','Vibrato'), knob('m.breath','Breath'), knob('m.glide','Glide'));
    const grid = $('div','grid'); grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    grid.append($('span','lab', isChord ? 'Chord' : 'Note'));
    const els = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { sel = i; draw(); }); b.id = ['','bn','kc','mn'][d] + '-' + i; els.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'), octLab = $('span','lab','');
    const put = async (v, aud) => { curPat(d)[f][sel] = v; if (aud && !playing){ await boot(); send(aud); } sel = (sel + 1) % 16; commit(d); draw(); };
    keys.append($('span','lab', isChord ? 'Root' : 'Note'));
    NOTE.forEach((nm,n) => { const b = btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, () => {
      if (isChord){ const code = 1 + n + 12*qual; put(code, {t:'chord', code}); } else { const midi = 12*(oct+1) + n; put(midi, {t:'note', r:d, midi}); } });
      b.id = ['','bk','kk','mk'][d] + '-key-' + n; keys.append(b); });
    const qb = [];
    if (isChord) ['maj','min','7','m7'].forEach((q,i) => { const b = btn('btn', q, () => { qual = i; qb.forEach((x,j) => x.setAttribute('aria-pressed', j === qual)); }); b.setAttribute('aria-pressed', i === qual); qb.push(b); keys.append(b); });
    else keys.append(btn('btn','Oct −', () => { oct = Math.max(1, oct-1); const v = curPat(d).n[sel]; if (v > 24){ curPat(d).n[sel] = v - 12; commit(d); } draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(6, oct+1); const v = curPat(d).n[sel]; if (v > 0 && v < 96){ curPat(d).n[sel] = v + 12; commit(d); } draw(); }));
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

  // ----- song chain -----
  let markChain = () => {};
  function songModule(){
    const el = $('section','panel mod msong'), h = $('div','head'), pl = $('div','plate'); pl.append($('h2','','Song'), $('i','','chain sections; drop rows out'));
    const modeB = btn('btn', '', () => { S.mode = S.mode === 'song' ? 'pattern' : 'song'; song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(!playing); showMode(); save(); });
    modeB.id = 'mode';
    const showMode = () => { modeB.textContent = S.mode === 'song' ? 'Playing: song chain' : 'Playing: patterns'; modeB.setAttribute('aria-pressed', S.mode === 'song'); };
    const stF = $('label','readout'), stSel = $('select'); stSel.id = 'starter';
    [['onedrop','One drop dub'],['steppers','Steppers']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; stSel.append(o); });
    stF.append(stSel, $('span','','Starter'));
    let arm = 0; const stB = btn('btn','Load starter', () => {
      if (!arm){ stB.textContent = 'Replace patterns?'; arm = setTimeout(() => { arm = 0; stB.textContent = 'Load starter'; }, 3500); return; }
      clearTimeout(arm); arm = 0; const skin = S.skin; S = stSel.value === 'steppers' ? steppersState() : defaultState(); S.skin = skin;
      song.ci = 0; song.sel = 0; song.bars = 0; song.started = false; song.queued = false; build(); pushAll(); save(); });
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
      $('span','lab','Click a pattern number to cycle it; – drops that row out of the section.'));
    const SH = ['Dr','Bs','Sk','Me'];
    function drawChain(){
      chain.textContent = '';
      S.chain.forEach((e,i) => {
        const box = $('div','entry');
        box.append(btn('num', 'Section ' + (i+1), () => { song.sel = i; e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); if (S.mode !== 'song') applyPatterns(false); refresh.forEach(f => f()); drawChain(); }));
        e.p.forEach((ix,d) => { const b = btn('ep r' + d + (ix < 0 ? ' off' : ''), SH[d] + ' ' + (ix < 0 ? '–' : ix+1), () => { e.p[d] = e.p[d] >= 7 ? -1 : e.p[d] + 1; save(); drawChain(); if (S.mode === 'song' && i === song.ci) send({t:'pat', d, data:entryPats(e)[d], now:false}); });
          b.setAttribute('aria-label', 'Section '+(i+1)+' '+ROWS[d]+': '+(ix < 0 ? 'dropped' : 'pattern '+(ix+1))); box.append(b); });
        const bars = $('div','bars'); bars.append(btn('', '−', () => { e.bars = Math.max(1, e.bars - 1); save(); drawChain(); }), $('span','', e.bars + ' bar' + (e.bars > 1 ? 's' : '')), btn('', '+', () => { e.bars = Math.min(32, e.bars + 1); save(); drawChain(); }));
        box.append(bars); chain.append(box);
      });
      markChain();
    }
    markChain = () => { [...chain.children].forEach((b,i) => { b.classList.toggle('cur', playing && S.mode === 'song' && i === song.ci); b.classList.toggle('sel', i === song.sel); }); };
    el.append(h, chain, tools); showMode(); drawChain();
    return el;
  }

  // ----- effects: echo, spring, siren, master -----
  function fxModule(){
    const el = $('section','panel mod mfx'), h = $('div','head'), pl = $('div','plate'); pl.append($('h2','','Effects'), $('i','','the desk is the instrument'));
    const rst = btn('btn','Reset effects', () => { for (const k in DEF) if (/^(e|s|sr|x)\./.test(k)){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); if (knobSet[k]) knobSet[k](); if (selSet[k]) selSet[k](); } save(); });
    h.append(pl, rst);
    const row = $('div','fxrow');
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    row.append(
      box('Tape echo', picker('e.time','Time',[[1,'1/16'],[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2']]), knob('e.rate','Rate','k-echo'), knob('e.fb','Repeats','k-echo'), knob('e.tone','Tone','k-echo'), knob('e.cut','Bass cut','k-echo'), knob('e.wow','Wow','k-echo'),
        picker('e.heads','Heads',[[1,'1 head'],[2,'2 heads'],[3,'3 heads']]), knob('e.ret','Return','k-echo')),
      box('Spring', knob('s.decay','Decay','k-spr'), knob('s.drip','Drip','k-spr'), knob('s.tone','Tone','k-spr'), knob('s.ret','Return','k-spr'), hold('Kick spring','kick', () => send({t:'kick'}), () => {})),
      box('Siren', hold('Siren','siren', () => send({t:'siren', v:1}), () => send({t:'siren', v:0}), 'big'), knob('sr.pitch','Pitch','k-sir'), knob('sr.rate','Rate','k-sir'), knob('sr.depth','Depth','k-sir'),
        picker('sr.shape','Shape',[[0,'Wail'],[1,'Two-tone'],[2,'Rise'],[3,'Fall']]), knob('sr.lvl','Level','k-sir'), knob('sr.echo','Echo','k-echo'), knob('sr.spring','Spring','k-spr')),
      box('Master filter', knob('x.hp','Sweep','k-flt'), knob('x.res','Reso','k-flt')));
    el.append(h, row);
    return el;
  }

  // ----- rail + VU meter -----
  let vu;
  function applySkin(){ const r = document.documentElement; if (S.skin === 'roots') r.dataset.skin = 'roots'; else delete r.dataset.skin; }
  function rail(){
    const r = $('header','panel rail mod');
    const mark = $('div','mark'); mark.append($('b','','Dub Rack'), $('small','','drums · bass · skank · melodica · echo · spring · siren'));
    playBtn = btn('play', playing ? 'Stop' : 'Play', togglePlay); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed', playing);
    const tempo = $('label','readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 55; bpm.max = 160; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(160, Math.max(55, Math.round(+bpm.value || 74))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    vu = $('canvas'); vu.id = 'vu'; vu.width = 300; vu.height = 124; vu.setAttribute('aria-label','Output level meter');
    const g1 = $('div','grp'); g1.append(playBtn, tempo, knob('g.shuf','Swing'));
    const g2 = $('div','grp'); g2.append(vu, knob('g.vol','Master'));
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['console','Console'],['roots','Roots']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); });
    sk.append(skSel, $('span','','Skin')); g2.append(sk);
    let armed = 0; const reset = btn('btn','Reset', () => {
      if (!armed){ reset.textContent = 'Erase all?'; armed = setTimeout(() => { armed = 0; reset.textContent = 'Reset'; }, 3000); return; }
      clearTimeout(armed); armed = 0; const skin = S.skin; S = defaultState(); S.skin = skin; build(); pushAll(); save(); });
    reset.id = 'reset';
    r.append(mark, g1, g2, reset);
    drawVUFace(0);
    return r;
  }
  function drawVUFace(level){
    const c = vu.getContext('2d'), W = vu.width, H = vu.height, cx = W/2, cy = H*1.05, rad = H*0.88;
    c.fillStyle = '#f1e6c8'; c.fillRect(0,0,W,H);
    c.lineWidth = 2; c.strokeStyle = '#2a261c'; c.beginPath(); c.arc(cx, cy, rad, Math.PI*1.22, Math.PI*1.78); c.stroke();
    c.strokeStyle = '#c0392b'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, rad, Math.PI*1.66, Math.PI*1.78); c.stroke();
    c.fillStyle = '#2a261c'; c.font = '600 15px "Saira Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('VU', cx, H*0.62);
    for (let k=0; k<=10; k++){ const a = Math.PI*(1.22 + 0.56*k/10); c.beginPath(); c.moveTo(cx + Math.cos(a)*(rad-8), cy + Math.sin(a)*(rad-8)); c.lineTo(cx + Math.cos(a)*rad, cy + Math.sin(a)*rad); c.lineWidth = 2; c.strokeStyle = k >= 8 ? '#c0392b' : '#2a261c'; c.stroke(); }
    const a = Math.PI*(1.22 + 0.56*Math.min(1.05, level)); c.strokeStyle = '#111'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a)*(rad+2), cy + Math.sin(a)*(rad+2)); c.stroke();
  }
  let vuRun = false;
  function drawVU(){
    if (vuRun) return; vuRun = true;
    const buf = new Float32Array(1024); let lvl = 0;
    (function loop(){
      requestAnimationFrame(loop); if (!vu || !vu.isConnected) return;
      analyser.getFloatTimeDomainData(buf); let s = 0; for (let i=0; i<buf.length; i++) s += buf[i]*buf[i];
      const rms = Math.sqrt(s/buf.length), target = Math.min(1.05, rms*2.6);
      lvl += (target - lvl)*(target > lvl ? 0.35 : 0.08); drawVUFace(lvl);
    })();
  }

  function build(){
    const rack = document.getElementById('rack'); rack.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; refresh = [];
    rack.append(rail(), songModule(), fxModule(), drumModule(), noteModule(1), noteModule(2), noteModule(3));
    const hint = $('p','hint');
    hint.innerHTML = '<kbd>Space</kbd> plays and stops. Dub is mixed live: hold a channel’s <b>Echo throw</b> to fling it into the tape echo, toggle <b>Drop</b> to pull a channel out, and sweep the echo <b>Rate</b> while it repeats to bend the pitch of the tail. Push <b>Repeats</b> past three-quarters and the echo runs away on its own; pull it back before it eats the mix. Hold <b>Siren</b> for the siren, tap <b>Kick spring</b> for the crash of a knocked reverb tank, and use the <b>Master filter</b> for the big high-pass sweep. Drum steps cycle loud, soft, off; the small <b>M</b> mutes one drum.';
    rack.append(hint);
  }
  function start(data){
    load(data && data.S); applySkin(); build();
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select') || e.target.classList.contains('hold')) return; e.preventDefault(); togglePlay(); });
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
