(function(){
  const KEY = 'bodyrack.v1';
  const hot = window.claude && window.claude.hot;
  const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, fn) => { const b = $('button', cls, txt); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  const DEF = defaultParams();
  let S = baseState();
  function migrate(raw){
    const S2 = baseState();
    S2.bpm = raw.bpm || 124; S2.skin = raw.skin || 'konstrukt'; S2.mode = raw.mode || 'pattern';
    S2.dev[0] = raw.dev[0]; S2.dev[2] = raw.dev[1]; S2.dev[3] = raw.dev[2]; S2.dev[4] = raw.dev[3];
    S2.chain = raw.chain.map(e => ({ p:[e.p[0], -1, e.p[1], e.p[2], e.p[3]], bars:e.bars }));
    const rp = raw.params || {};
    for (const k in rp){ if (/^(bd|st|vo|fx|g|bm)\./.test(k)) S2.params[k] = rp[k]; }
    [[0,0],[1,2],[2,3],[3,4]].forEach(([a,b]) => ['lvl','pan','flt','snd','mute','solo'].forEach(x => { if (('m'+a+'.'+x) in rp) S2.params['m'+b+'.'+x] = rp['m'+a+'.'+x]; }));
    ['cut','peak','hp','env','acc','drive','gate','glide','sub','det'].forEach(x => { if (('sq.'+x) in rp) S2.params['sq.'+x] = rp['sq.'+x]; });
    return S2;
  }
  function load(data){
    try { const raw = data || JSON.parse(localStorage.getItem(KEY));
      if (!raw || !raw.dev || !raw.chain) return;
      if (raw.v === 1) S = migrate(raw);
      else if (raw.v === 2){ S = raw; S.params = Object.assign(defaultParams(), raw.params); S.patch = S.patch || { sq:[], ld:[] }; S.pname = S.pname || { sq:0, ld:10 }; S.bay = S.bay || { sq:false, ld:false }; }
    } catch (e) {}
  }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 400); };

  // ----- audio -----
  let ctx = null, node = null, eng = null, analyser = null, playing = false, tape = null, tapeName = '';
  function send(m, tr){ if (node && node.port) node.port.postMessage(m, tr || []); else if (eng) eng.handle(m); }
  function pushTape(){ if (!tape) return; const c = new Float32Array(tape); send({t:'buf', data:c}, [c.buffer]); }
  const sendPatch = pre => send({t:'patch', k:pre, v:S.patch[pre].map(c => c.slice())});
  function pushAll(){ for (const k in S.params) send({t:'p', k, v:S.params[k]}); send({t:'bpm', v:S.bpm}); sendPatch('sq'); sendPatch('ld'); pushTape(); applyPatterns(true); }
  async function boot(){
    if (ctx){ if (ctx.state !== 'running') await ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint:'interactive' });
    try {
      const src = 'const makeEngine=' + makeEngine.toString() + ';class BR extends AudioWorkletProcessor{constructor(){super();this.e=makeEngine(sampleRate,m=>this.port.postMessage(m));this.port.onmessage=ev=>this.e.handle(ev.data);}process(i,o){const c=o[0];this.e.render(c[0],c[1],c[0].length);return true;}}registerProcessor("body",BR);';
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], {type:'application/javascript'})));
      node = new AudioWorkletNode(ctx, 'body', { numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2] });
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
  function knob(key, label, hot){
    const w = $('div','knob' + (hot ? ' hot' : '')); w.id = 'k-' + key.replace(/\./g,'-'); w.tabIndex = 0;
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
    sel.addEventListener('change', () => { S.params[key] = +sel.value; send({t:'p', k:key, v:+sel.value}); save(); if (after) after(+sel.value); });
    selSet[key] = () => { sel.value = S.params[key]; }; selSet[key]();
    f.append(sel, $('span','',label)); return f;
  }
  const syncCtl = k => { if (knobSet[k]) knobSet[k](); if (togSet[k]) togSet[k](); if (selSet[k]) selSet[k](); };

  // ----- running light -----
  let nowEls = [], nowAt = -1;
  function setNow(s){
    if (nowAt >= 0 && nowEls[nowAt]) for (const e of nowEls[nowAt]) e.classList.remove('now');
    nowAt = s; if (s >= 0 && nowEls[s]) for (const e of nowEls[s]) e.classList.add('now');
  }

  // ----- module parts -----
  let refresh = [];
  const gapCls = i => (i % 4 === 3 && i < 15) ? ' g4' : '';
  const rot = (a, dir) => { if (dir > 0) a.unshift(a.pop()); else a.push(a.shift()); };
  function head(d, no, name, sub, tools, extras){
    const h = $('div','head'), pl = $('div','plate'); pl.append($('span','no',no), $('h2','',name), $('i','',sub)); h.append(pl);
    if (extras) h.append(...extras);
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
  const noteName = m => NOTE[m % 12] + (Math.floor(m/12) - 1);
  const shiftTools = (d, keys, empty) => [
    ['◀', () => keys.forEach(k => rot(curPat(d)[k], -1)), 'Shift pattern left'],
    ['▶', () => keys.forEach(k => rot(curPat(d)[k], 1)), 'Shift pattern right'],
    ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = empty(); }] ];
  const sect = (title, ...kids) => { const b = $('div','sect'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };

  // ----- the patchable synth panel -----
  const CABLE = ['#d0241b','#2563c9','#e2a400','#1f8a5b','#8b3fd1','#e06a1b','#6b6b6b','#0aa6b8'];
  function synthPanel(pre){
    const K = (k, l, h) => knob(pre+'.'+k, l, h), PK = (k, l, o) => picker(pre+'.'+k, l, o);
    const wrap = $('div','sects');
    wrap.append(
      sect('VCO 1', PK('w1','Wave',[[0,'Saw'],[1,'Pulse'],[2,'Triangle'],[3,'Noise']]), K('pw','Width')),
      sect('VCO 2', PK('w2','Wave',[[0,'Saw'],[1,'Square'],[2,'Triangle'],[3,'Ring mod']]),
        PK('o2p','Interval',[[-24,'−2 oct'],[-12,'−1 oct'],[-7,'−5th'],[-5,'−4th'],[0,'Unison'],[3,'+min 3rd'],[5,'+4th'],[7,'+5th'],[12,'+1 oct'],[19,'+oct+5th'],[24,'+2 oct']]),
        K('det','Fine'), toggle(pre+'.sync','Sync','btn')),
      sect('Mixer', K('l1','VCO 1'), K('l2','VCO 2'), K('sub','Sub'), K('nz','Noise')),
      sect('HP filter', K('hp','Cutoff'), K('hpq','Peak')),
      sect('LP filter', PK('ft','Model',[[0,'MS early'],[1,'MS late'],[2,'Ladder 24']]), K('cut','Cutoff',true), K('peak','Peak',true), K('env','EG 1 amt')),
      sect('EG 1 · filter', K('e1a','Attack'), K('e1d','Decay'), K('e1s','Sustain')),
      sect('EG 2 · amp', K('e2a','Attack'), K('e2d','Decay'), K('e2s','Sustain'), K('e2r','Release')),
      sect('MG · LFO', PK('lw','Wave',[[0,'Triangle'],[1,'Square'],[2,'Saw'],[3,'S & H']]), K('lr','Rate')),
      sect('Play', K('acc','Accent'), K('gate','Gate'), K('glide','Glide'), K('drive','Drive')));
    return wrap;
  }
  const bays = {};
  function patchBay(pre){
    const el = $('div','bay'); el.hidden = !S.bay[pre];
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    let armed = null;
    const outs = $('div','jrow'), ins = $('div','jrow'), list = $('div','clist');
    outs.append($('span','lab','Outputs')); ins.append($('span','lab','Inputs'));
    const jo = SRCN.map((n,i) => { const b = btn('jack out', '', () => click('o', i)); b.append($('span','hole'), $('span','',n)); b.setAttribute('aria-label', n+' output'); outs.append(b); return b; });
    const ji = DSTN.map((n,i) => { const b = btn('jack in', '', () => click('i', i)); b.append($('span','hole'), $('span','',n)); b.setAttribute('aria-label', n+' input'); ins.append(b); return b; });
    const hint = $('span','lab','Click an output, then an input, to patch a cable. Patch it again to pull it.');
    function click(t, i){
      if (armed && armed.t !== t){ const s = t === 'o' ? i : armed.i, d = t === 'i' ? i : armed.i; armed = null; toggleCable(s, d); return; }
      armed = armed && armed.t === t && armed.i === i ? null : { t, i }; draw();
    }
    function toggleCable(s, d){
      const L = S.patch[pre], k = L.findIndex(c => c[0] === s && c[1] === d);
      if (k >= 0) L.splice(k, 1); else if (L.length < 8) L.push([s, d, d === 0 ? 0.02 : 0.3]);
      sendPatch(pre); save(); draw();
    }
    function draw(){
      jo.forEach((b,i) => { b.setAttribute('aria-pressed', !!(armed && armed.t === 'o' && armed.i === i)); b.classList.toggle('used', S.patch[pre].some(c => c[0] === i)); });
      ji.forEach((b,i) => { b.setAttribute('aria-pressed', !!(armed && armed.t === 'i' && armed.i === i)); b.classList.toggle('used', S.patch[pre].some(c => c[1] === i)); });
      list.textContent = '';
      S.patch[pre].forEach((c, k) => {
        const row = $('div','cable'), sw = $('i'); sw.style.background = CABLE[k % CABLE.length];
        const r = $('input'); r.type = 'range'; r.min = -100; r.max = 100; r.step = 0.5; r.value = Math.round(c[2]*200)/2; r.setAttribute('aria-label', SRCN[c[0]]+' to '+DSTN[c[1]]+' amount');
        const out = $('output','', (c[2] >= 0 ? '+' : '') + Math.round(c[2]*100));
        r.addEventListener('input', () => { c[2] = +r.value/100; out.textContent = (c[2] >= 0 ? '+' : '') + Math.round(c[2]*100); sendPatch(pre); save(); });
        const x = btn('', '×', () => { S.patch[pre].splice(k, 1); sendPatch(pre); save(); draw(); }); x.setAttribute('aria-label','Remove cable');
        row.append(sw, $('span','', SRCN[c[0]] + ' → ' + DSTN[c[1]]), r, out, x); list.append(row);
      });
      if (!S.patch[pre].length) list.append(hint);
      drawCables();
    }
    function drawCables(){
      if (el.hidden || !el.isConnected) return;
      const R = el.getBoundingClientRect(); svg.setAttribute('viewBox', '0 0 ' + R.width + ' ' + R.height);
      const ctr = b => { const h = b.querySelector('.hole').getBoundingClientRect(); return [h.left + h.width/2 - R.left, h.top + h.height/2 - R.top]; };
      svg.innerHTML = '';
      S.patch[pre].forEach((c, k) => {
        const [x1,y1] = ctr(jo[c[0]]), [x2,y2] = ctr(ji[c[1]]), sag = 28 + Math.abs(x2 - x1)*0.12;
        const pth = document.createElementNS('http://www.w3.org/2000/svg','path');
        pth.setAttribute('d', `M${x1} ${y1} C${x1} ${y1 + (y2-y1)*0.6 + sag} ${x2} ${y2 + sag} ${x2} ${y2}`);
        pth.setAttribute('fill','none'); pth.setAttribute('stroke', CABLE[k % CABLE.length]); pth.setAttribute('stroke-width','4.5'); pth.setAttribute('stroke-linecap','round'); pth.setAttribute('opacity','.88');
        svg.append(pth);
        for (const [x,y] of [[x1,y1],[x2,y2]]){ const d = document.createElementNS('http://www.w3.org/2000/svg','circle'); d.setAttribute('cx',x); d.setAttribute('cy',y); d.setAttribute('r','6'); d.setAttribute('fill', CABLE[k % CABLE.length]); svg.append(d); }
      });
    }
    el.append(outs, ins, list, svg);
    if (window.ResizeObserver) new ResizeObserver(() => drawCables()).observe(el);
    bays[pre] = { el, draw };
    draw();
    return el;
  }
  function applyPreset(pre, i){
    const v = presetVals(i);
    for (const k in v){ const key = pre+'.'+k; S.params[key] = v[k]; send({t:'p', k:key, v:v[k]}); syncCtl(key); }
    S.patch[pre] = PRESETS[i][2].map(c => c.slice()); S.pname[pre] = i; sendPatch(pre); if (bays[pre]) bays[pre].draw(); save();
  }

  // ----- note-sequenced machines (Sequence, Lead, Stab) -----
  function noteModule(d, cfg){
    const el = $('section','panel mod ' + cfg.cls); let sel = 0, oct = cfg.oct;
    const extras = [];
    if (cfg.pre){
      const pre = cfg.pre, f = $('label','readout preset'), ps = $('select'); ps.id = 'preset-'+pre;
      PRESETS.forEach((p,i) => { const o = $('option','',p[0]); o.value = i; ps.append(o); }); ps.value = S.pname[pre];
      ps.addEventListener('change', async () => { applyPreset(pre, +ps.value); if (!playing){ await boot(); send({t:'note', d, midi:12*(oct+1) + 9}); } });
      f.append(ps, $('span','','Preset'));
      const bb = btn('btn','Patch bay', () => { S.bay[pre] = !S.bay[pre]; bb.setAttribute('aria-pressed', S.bay[pre]); bay.hidden = !S.bay[pre]; bays[pre].draw(); save(); });
      bb.id = 'bay-'+pre; bb.setAttribute('aria-pressed', !!S.bay[pre]);
      extras.push(f, bb);
    }
    const hd = head(d, cfg.no, cfg.name, cfg.sub, shiftTools(d, cfg.acc ? ['n','a'] : ['n'], cfg.empty), extras);
    const knobs = cfg.pre ? synthPanel(cfg.pre) : (() => { const k = $('div','knobs'); k.append(...cfg.knobs()); return k; })();
    const bay = cfg.pre ? patchBay(cfg.pre) : null;
    const grid = $('div','grid'); grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    grid.append($('span','lab','Note')); const els = [], acs = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { sel = i; draw(); }); b.id = 'n'+d+'-'+i; els.push(b); grid.append(b); }
    if (cfg.acc){ grid.append($('span','lab','Accent'));
      for (let i=0; i<16; i++){ const b = btn('tg' + gapCls(i), '', () => { const q = curPat(d); q.a[i] = q.a[i] ? 0 : 1; commit(d); draw(); }); acs.push(b); grid.append(b); } }
    const sc = $('div','scroll'); sc.append(grid);
    const keys = $('div','keys'), octLab = $('span','lab','');
    const put = async (v, midi) => { curPat(d).n[sel] = v; if (midi && !playing){ await boot(); cfg.audition(midi); } sel = (sel + 1) % 16; commit(d); draw(); };
    keys.append($('span','lab','Note'));
    NOTE.forEach((nm,n) => { keys.append(btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, () => { const midi = 12*(oct+1) + n; put(midi, midi); })); });
    keys.append(btn('btn','Oct −', () => { oct = Math.max(0, oct-1); draw(); }), octLab, btn('btn','Oct +', () => { oct = Math.min(6, oct+1); draw(); }),
      btn('btn','Tie', () => put(-1)), btn('btn','Rest', () => put(0)));
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const v = q.n[i], b = els[i]; b.textContent = v > 0 ? noteName(v) : v < 0 ? '—' : '·';
        b.className = 'cell' + gapCls(i) + (v === 0 ? ' rest' : v < 0 ? ' hold' : '') + (i === sel ? ' sel' : '');
        b.setAttribute('aria-label', cfg.name+' step '+(i+1)+': '+(v > 0 ? b.textContent : v < 0 ? 'tie' : 'rest'));
        if (cfg.acc){ const a = acs[i]; a.className = 'tg' + gapCls(i) + (q.a[i] ? ' on' : ''); a.textContent = q.a[i] ? '>' : ''; a.setAttribute('aria-pressed', !!q.a[i]); a.setAttribute('aria-label','Accent step '+(i+1)); } }
      octLab.textContent = 'Octave ' + oct; }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs); if (bay) main.append(bay); main.append(sc, keys);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw();
    return el;
  }

  // ----- Body: drum lanes, five kit models -----
  function kitModule(){
    const d = 2, el = $('section','panel mod mbody');
    const hd = head(d, '03', 'Body', 'drum machine · five kit models', [
      ['◀', () => curPat(d).l.forEach(a => rot(a, -1)), 'Shift pattern left'], ['▶', () => curPat(d).l.forEach(a => rot(a, 1)), 'Shift pattern right'],
      ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyKit(); }] ]);
    const names = [], mutes = [];
    const kitPick = picker('bd.kit','Kit', KITS.map((n,i) => [i,n]), async k => {
      Object.entries(KITP[k]).forEach(([key,v]) => { S.params[key] = v; send({t:'p', k:key, v}); syncCtl(key); }); save(); relabel();
      await boot(); send({t:'hit', v:0}); });
    kitPick.querySelector('select').style.width = '178px';
    const knobs = $('div','knobs'); knobs.append(kitPick, knob('bd.kick','Kick'), knob('bd.punch','Punch'), knob('bd.snare','Snare'), knob('bd.snap','Snap'), knob('bd.tom','Tom'), knob('bd.hat','Hats'), knob('bd.metal','Metal'), knob('bd.decay','Decay'), knob('bd.grit','Grit', true));
    const grid = $('div','grid'), hits = []; grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    for (let L=0; L<7; L++){
      const lane = $('div','lane');
      const nb = btn('nm', '', async () => { await boot(); send({t:'hit', v:L}); }); names.push(nb);
      const mb = toggle('bm.'+L, 'M', 'vm'); mutes.push(mb);
      lane.append(mb, nb); grid.append(lane); hits.push([]);
      for (let i=0; i<16; i++){ const b = btn('hit' + gapCls(i), '', () => { const q = curPat(d), x = q.l[L][i]; q.l[L][i] = x === 0 ? 2 : x === 2 ? 1 : 0; commit(d); draw(); }); hits[L].push(b); grid.append(b); }
    }
    const lanes = () => LANESK[S.params['bd.kit']] || LANESK[0];
    function relabel(){ lanes().forEach((n,L) => { names[L].textContent = n; names[L].setAttribute('aria-label','Play '+n); mutes[L].setAttribute('aria-label','Mute '+n); }); draw(); }
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d), ln = lanes(); hd.mark();
      for (let L=0; L<7; L++) for (let i=0; i<16; i++){ const x = q.l[L][i], b = hits[L][i]; b.className = 'hit q' + (i >> 2) + gapCls(i) + (x === 2 ? ' loud' : x === 1 ? ' soft' : '');
        b.setAttribute('aria-label', ln[L]+' step '+(i+1)+(x === 2 ? ' loud' : x === 1 ? ' soft' : ' off')); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, sc, $('span','lab','Click a step: loud, then soft, then off. Click a sound name to hear it. Changing kit loads its tuning.'));
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); relabel();
    return el;
  }

  // ----- Voice: barked syllables or tape slices -----
  function voiceModule(){
    const d = 4, el = $('section','panel mod mvoice'); let brush = 1;
    const hd = head(d, '05', 'Voice', 'barks, whispers · megaphone · or your own tape', [
      ['◀', () => rot(curPat(d).v, -1), 'Shift pattern left'], ['▶', () => rot(curPat(d).v, 1), 'Shift pattern right'], ['Clear', () => { S.dev[d].pats[S.dev[d].cur] = emptyVoice(); }] ]);
    const knobs = $('div','knobs');
    const tapeLab = $('span','lab','');
    const showTape = () => { tapeLab.textContent = tape ? 'Tape: ' + tapeName + ' — cut into 8 slices' : 'No tape loaded: Tape mode falls back to barks'; };
    knobs.append(picker('vo.src','Source',[[0,'Bark'],[1,'Tape']]), knob('vo.pitch','Pitch'), knob('vo.len','Length'), knob('vo.form','Throat'), knob('vo.rasp','Breath'), knob('vo.mega','Megaphone', true), knob('vo.drive','Drive'), knob('vo.crush','Crush'));
    const pal = $('div','keys'), pb = [];
    pal.append($('span','lab','Brush'));
    SYLN.forEach((s,i) => { const b = btn('syl', s, async () => { brush = i+1; pb.forEach((x,j) => x.setAttribute('aria-pressed', j === i)); await boot(); send({t:'say', v:i}); }); b.setAttribute('aria-pressed', i === 0); b.setAttribute('aria-label','Brush '+s); pb.push(b); pal.append(b); });
    const fl = $('label','btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'tape'; fl.append('Load tape', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return;
      try { await boot(); const au = await ctx.decodeAudioData(await f.arrayBuffer()); const n = au.length, mono = new Float32Array(n);
        for (let c=0; c<au.numberOfChannels; c++){ const ch = au.getChannelData(c); for (let i=0; i<n; i++) mono[i] += ch[i]/au.numberOfChannels; }
        tape = mono; tapeName = f.name; pushTape(); S.params['vo.src'] = 1; send({t:'p', k:'vo.src', v:1}); selSet['vo.src'](); showTape(); save(); } catch (e) { tapeLab.textContent = 'That file could not be read as audio.'; }
      inp.value = ''; });
    pal.append(fl, tapeLab);
    const grid = $('div','grid'); grid.append($('span'));
    for (let i=0; i<16; i++){ const l = $('span','led' + gapCls(i)); nowEls[i].push(l); grid.append(l); }
    grid.append($('span','lab','Shout')); const cells = [];
    for (let i=0; i<16; i++){ const b = btn('vcell' + gapCls(i), '', () => { const q = curPat(d); q.v[i] = q.v[i] === brush ? 0 : brush; commit(d); draw(); }); cells.push(b); grid.append(b); }
    const sc = $('div','scroll'); sc.append(grid);
    function draw(){ const q = curPat(d); hd.mark();
      for (let i=0; i<16; i++){ const v = q.v[i], b = cells[i]; b.textContent = v ? SYLN[v-1] : ''; b.className = 'vcell' + gapCls(i) + (v ? ' on' : ''); b.setAttribute('aria-label','Voice step '+(i+1)+': '+(v ? SYLN[v-1] : 'silent')); } }
    refresh[d] = draw;
    const main = $('div','main'); main.append(knobs, pal, sc);
    const body = $('div','body'); body.append(main, strip(d));
    el.append(hd.el, body); draw(); showTape();
    return el;
  }

  // ----- song chain -----
  let markChain = () => {};
  function songModule(){
    const el = $('section','panel mod msong'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','00'), $('h2','','Song'), $('i','','chain patterns into a track'));
    const modeB = btn('btn', '', () => { S.mode = S.mode === 'song' ? 'pattern' : 'song'; song.ci = 0; song.bars = 0; song.started = false; song.queued = false; if (S.mode === 'song') followEntry(); applyPatterns(!playing); showMode(); save(); });
    modeB.id = 'mode';
    const showMode = () => { modeB.textContent = S.mode === 'song' ? 'Playing: song chain' : 'Playing: patterns'; modeB.setAttribute('aria-pressed', S.mode === 'song'); };
    const stF = $('label','readout'), stSel = $('select'); stSel.id = 'starter'; stSel.style.width = '250px';
    STARTERS.forEach(([v,t]) => { const o = $('option','',t); o.value = v; stSel.append(o); });
    stF.append(stSel, $('span','','Starter'));
    let arm = 0; const stB = btn('btn','Load starter', () => {
      if (!arm){ stB.textContent = 'Replace everything?'; arm = setTimeout(() => { arm = 0; stB.textContent = 'Load starter'; }, 3500); return; }
      clearTimeout(arm); arm = 0; stB.textContent = 'Load starter'; const skin = S.skin, bay = S.bay; S = starter(stSel.value); S.skin = skin; S.bay = bay;
      song.ci = 0; song.sel = 0; song.bars = 0; song.started = false; song.queued = false; build(); pushAll(); save(); document.getElementById('starter').value = stSel.value; });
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
      $('span','lab','Click a row to cycle its pattern; – silences it for that section.'));
    const SH = ['Seq','Lead','Body','Stab','Voc'];
    function drawChain(){
      chain.textContent = '';
      S.chain.forEach((e,i) => {
        const box = $('div','entry');
        box.append(btn('num', String(i+1).padStart(2,'0'), () => { song.sel = i; e.p.forEach((ix,d) => { if (ix >= 0) S.dev[d].cur = ix; }); if (S.mode !== 'song') applyPatterns(false); refresh.forEach(f => f && f()); drawChain(); }));
        e.p.forEach((ix,d) => { const b = btn('ep' + (ix < 0 ? ' off' : ''), SH[d] + ' ' + (ix < 0 ? '–' : ix+1), () => { e.p[d] = e.p[d] >= 7 ? -1 : e.p[d] + 1; save(); drawChain(); if (S.mode === 'song' && i === song.ci) send({t:'pat', d, data:entryPats(e)[d], now:false}); });
          b.setAttribute('aria-label','Section '+(i+1)+' '+ROWS[d]+': '+(ix < 0 ? 'silent' : 'pattern '+(ix+1))); box.append(b); });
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
    const el = $('section','panel mod mfx'), h = $('div','head'), pl = $('div','plate'); pl.append($('span','no','FX'), $('h2','','Effects'), $('i','','fed by each machine’s FX send'));
    const rst = btn('btn','Reset effects', () => { for (const k in DEF) if (k.startsWith('fx.') || k === 'g.dtime' || k === 'g.dfb'){ S.params[k] = DEF[k]; send({t:'p', k, v:DEF[k]}); syncCtl(k); } save(); });
    h.append(pl, rst);
    const body = $('div','fxbody');
    const box = (title, ...kids) => { const b = $('div','fxbox'); b.append($('span','lab',title)); const r = $('div','grp'); r.append(...kids); b.append(r); return b; };
    body.append(
      box('Drive', knob('fx.drive','Amount', true)),
      box('Ring mod', knob('fx.ring','Amount'), knob('fx.rfreq','Freq')),
      box('Crush', knob('fx.crush','Amount')),
      box('Filter', knob('fx.cut','Cutoff'), knob('fx.res','Reso'), toggle('fx.hp','High-pass','btn')),
      box('Chorus', knob('fx.chorus','Amount'), knob('fx.crate','Rate')),
      box('Echo', picker('g.dtime','Time',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2']]), knob('g.dfb','Repeats'), knob('fx.dtone','Tone'), knob('fx.dlv','Level')),
      box('Gated reverb', knob('fx.verb','Level'), knob('fx.size','Size'), knob('fx.damp','Bright'), knob('fx.gate','Gate')),
      box('Out', knob('fx.ret','Return')));
    el.append(h, body);
    return el;
  }

  // ----- rail -----
  let scope;
  function applySkin(){ const r = document.documentElement; if (S.skin && S.skin !== 'konstrukt') r.dataset.skin = S.skin; else delete r.dataset.skin; }
  function rail(){
    const r = $('header','panel rail mrail');
    const mark = $('div','mark'); mark.append($('b','','Body Rack'), $('small','','electronic body music · cold & dark wave'));
    playBtn = btn('play', playing ? 'Stop' : 'Play', togglePlay); playBtn.id = 'play'; playBtn.setAttribute('aria-pressed', playing);
    const tempo = $('label','readout'), bpm = $('input'); bpm.type = 'number'; bpm.id = 'bpm'; bpm.min = 60; bpm.max = 200; bpm.value = S.bpm;
    bpm.addEventListener('change', () => { S.bpm = Math.min(200, Math.max(60, Math.round(+bpm.value || 124))); bpm.value = S.bpm; send({t:'bpm', v:S.bpm}); save(); });
    tempo.append(bpm, $('span','','Tempo'));
    scope = $('canvas'); scope.id = 'scope'; scope.width = 300; scope.height = 96; scope.setAttribute('aria-label','Output waveform');
    const g1 = $('div','grp'); g1.append(playBtn, tempo, knob('g.swing','Swing'));
    const g2 = $('div','grp'); g2.append(scope, knob('g.vol','Master'));
    const sk = $('label','readout'), skSel = $('select'); skSel.id = 'skin';
    [['konstrukt','Konstrukt'],['hardware','Studio hardware'],['bunker','Bunker'],['rubber','Rubber']].forEach(([v,t]) => { const o = $('option','',t); o.value = v; skSel.append(o); });
    skSel.value = S.skin; skSel.addEventListener('change', () => { S.skin = skSel.value; applySkin(); save(); Object.values(bays).forEach(b => b.draw()); });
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
      c.clearRect(0,0,scope.width,scope.height); c.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--glassink').trim(); c.lineWidth = 2; c.beginPath();
      for (let i=0; i<buf.length; i++){ const x = i/(buf.length-1)*scope.width, y = (0.5 - buf[i]*0.48)*scope.height; i ? c.lineTo(x,y) : c.moveTo(x,y); }
      c.stroke();
    })();
  }

  function build(){
    const rack = document.getElementById('rack'); rack.textContent = '';
    nowEls = Array.from({length:16}, () => []); nowAt = -1; refresh = [];
    const seq = noteModule(0, { no:'01', name:'Sequence', sub:'patchable MS-style mono · bass engine', oct:1, acc:true, empty:emptyNotes, pre:'sq', cls:'mseq',
      audition: midi => send({t:'note', d:0, midi}) });
    const ld = noteModule(1, { no:'02', name:'Lead', sub:'second MS-style mono · melodies, stings, noise', oct:4, acc:true, empty:emptyNotes, pre:'ld', cls:'mlead',
      audition: midi => send({t:'note', d:1, midi}) });
    const stb = noteModule(3, { no:'04', name:'Stab', sub:'chords · stabs, pads, arpeggios', oct:3, acc:false, empty:emptyStab, cls:'mstab',
      audition: midi => send({t:'chord', midi}),
      knobs: () => [picker('st.eng','Engine',[[0,'Saw stack'],[1,'FM'],[2,'Pulse']]), picker('st.chord','Chord', CHORDN.map((n,i) => [i,n])),
        picker('st.arp','Arp',[[0,'Off'],[1,'Up'],[2,'Down'],[3,'Up · down'],[4,'Random']]), picker('st.arpr','Arp rate',[[0.5,'1/8'],[1,'1/16'],[2,'1/32']]),
        knob('st.det','Detune'), knob('st.cut','Cutoff', true), knob('st.env','Env'), knob('st.fdec','Env decay'), knob('st.att','Attack'), knob('st.rel','Release'), knob('st.gate','Gate'), knob('st.chorus','Chorus'), knob('st.fm','FM depth'),
        picker('st.ratio','FM ratio',[[1,'1:1'],[2,'2:1'],[3,'3:1'],[0.5,'1:2'],[3.5,'7:2']])] });
    rack.append(rail(), songModule(), fxModule(), seq, ld, kitModule(), stb, voiceModule());
    const hint = $('p','hint');
    hint.innerHTML = '<kbd>Space</kbd> plays and stops. <b>Sequence</b> and <b>Lead</b> are the same patchable MS-style synth, twice. Each has two VCOs (with sync and ring mod), a high-pass into a low-pass with three filter models, two envelopes and an LFO. Open the <b>Patch bay</b> and click an output, then an input, to run a cable; every cable has its own amount. Start from a <b>Preset</b> and pull it apart. Pick a step, then a note; <b>Tie</b> holds into the next step, and accents open the filter. <b>Body</b> switches between five drum machine models. <b>Stab</b> plays chords, holds pads, or arpeggiates them, with its own chorus. <b>Voice</b> barks or whispers a syllable per step, or plays slices of your own tape. Turn up a machine’s <b>FX send</b> to feed the effects. Open the reverb’s <b>Gate</b> fully for a plain plate. <b>Song</b> chains patterns; the starters cover EBM and cold/dark wave.';
    rack.append(hint);
  }
  function start(data){
    load(data && data.S);
    applySkin(); build();
    document.addEventListener('keydown', e => { if (e.code !== 'Space' || e.target.matches('input,select,textarea')) return; e.preventDefault(); togglePlay(); });
    window.addEventListener('resize', () => Object.values(bays).forEach(b => b.draw()));
    if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
  }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
})();
