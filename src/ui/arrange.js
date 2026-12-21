// The playlist: a pattern per track per bar (FL-style), a loop region, and automation lanes.
// Paint with each track's current pattern: tap an empty bar to place it, tap it again to clear.
import { $, btn } from './controls.js';
import { FX } from '../fx/meta.js';

export function arrangePanel(api){
  const S = () => api.S;
  const el = $('section', 'panel mod marr'), h = $('div', 'head'), pl = $('div', 'plate');
  pl.append($('span', 'no', 'PL'), $('h2', '', 'Playlist'), $('i', '', 'patterns laid out bar by bar · loop · automation'));
  const arr = () => { if (!S().arr) S().arr = api.newArr(); return S().arr; };
  const save = () => api.save();

  // ----- header controls -----
  const barsLab = $('span', 'lab', '');
  const bars = $('div', 'bars arr-len');
  bars.append(btn('', '−', () => { const a = arr(); a.bars = Math.max(1, a.bars - 4); if (a.loop) a.loop = [Math.min(a.loop[0], a.bars - 1), Math.min(a.loop[1], a.bars - 1)]; save(); draw(); }), barsLab,
    btn('', '+', () => { arr().bars = Math.min(256, arr().bars + 4); save(); draw(); }));
  const loopB = btn('btn', 'Loop', () => { const a = arr(); a.loop = a.loop ? null : [0, Math.min(3, a.bars - 1)]; save(); draw(); }); loopB.id = 'arr-loop';
  const fromChain = btn('btn', 'Fill from song chain', () => {
    const p = S(), a = arr(); let b = 0; a.cells = {};
    for (const e of p.chain) for (let k=0; k<e.bars; k++, b++) for (const t of p.tracks){ (a.cells[t.id] = a.cells[t.id] || [])[b] = e.p[t.id] ?? -1; }
    a.bars = Math.max(4, Math.ceil(b/4)*4); save(); draw(); });
  fromChain.id = 'arr-from-chain';
  const clearB = btn('btn', 'Clear playlist', () => { const a = arr(); a.cells = {}; a.auto = []; save(); draw(); });
  const tip = $('span', 'lab', 'Pick a pattern in a track, then tap bars to paint it. Tap a bar number to play from there.');
  const loopCtl = $('div', 'bars arr-loopctl');
  const step = (i, d) => { const a = arr(); a.loop[i] = Math.min(a.bars - 1, Math.max(0, a.loop[i] + d)); if (a.loop[0] > a.loop[1]) a.loop[1 - i] = a.loop[i]; save(); draw(); };
  function drawLoop(){ const a = arr(); loopCtl.textContent = ''; loopCtl.hidden = !a.loop; if (!a.loop) return;
    loopCtl.append($('span', 'lab', 'from'), btn('', '−', () => step(0, -1)), $('span', '', String(a.loop[0] + 1)), btn('', '+', () => step(0, 1)),
      $('span', 'lab', 'to'), btn('', '−', () => step(1, -1)), $('span', '', String(a.loop[1] + 1)), btn('', '+', () => step(1, 1))); }
  h.append(pl, $('span', 'lab', 'Length'), bars, loopB, loopCtl, fromChain, clearB);

  // ----- automation lane picker -----
  const af = $('label', 'readout'), asel = $('select'); asel.id = 'auto-param'; asel.style.width = '220px';
  af.append(asel, $('span', '', 'Automate'));
  const nameOf = id => id === 'g' ? 'Master' : (S().tracks.find(t => t.id === id) || {}).name || (FX[(S().fx.find(f => f.id === id) || {}).type] || {}).label
    || (() => { for (const t of S().tracks){ const f = (t.ins || []).find(x => x.id === id); if (f) return t.name + ' · ' + FX[f.type].label; } })() || id;
  function fillPicker(){
    asel.textContent = '';
    const seen = new Set();
    for (const k of api.C.knobs){ const key = k.t.id + '|' + k.key; if (seen.has(key)) continue; seen.add(key);
      const o = $('option', '', nameOf(k.t.id) + ' · ' + k.label); o.value = key; asel.append(o); }
  }
  const addLane = btn('btn', 'Add lane', () => { const [id, k] = asel.value.split('|'); const a = arr();
    if (!a.auto.some(l => l.id === id && l.k === k)) a.auto.push({ id, k, label:asel.selectedOptions[0].textContent, ramp:false, v:[] }); save(); draw(); });
  addLane.id = 'auto-add';
  const tools = $('div', 'ctools'); tools.append(af, addLane, tip);

  const scroll = $('div', 'scroll arr-scroll'), grid = $('div', 'arr');
  scroll.append(grid);
  let cols = [];   // column elements per bar, for the playhead
  function draw(){
    const p = S(), a = arr(), N = a.bars;
    barsLab.textContent = N + ' bars'; loopB.setAttribute('aria-pressed', !!a.loop); drawLoop();
    grid.textContent = ''; grid.style.gridTemplateColumns = `118px repeat(${N}, 30px)`; cols = Array.from({length:N}, () => []);
    // ruler: tap to play from a bar; loop edges are shown and dragged here
    grid.append($('span', 'lab', 'Bar'));
    for (let b=0; b<N; b++){
      const inLoop = a.loop && b >= a.loop[0] && b <= a.loop[1];
      const r = btn('ruler' + (inLoop ? ' loop' : '') + (b % 4 === 0 ? ' four' : ''), String(b + 1), () => api.playFromBar(b));
      r.setAttribute('aria-label', 'Play from bar ' + (b + 1));
      cols[b].push(r); grid.append(r);
    }
    for (const t of p.tracks){
      const row = a.cells[t.id] = a.cells[t.id] || [];
      const nm = $('span', 'arr-name', t.name); grid.append(nm);
      for (let b=0; b<N; b++){
        const ix = row[b] ?? -1;
        const c = btn('acell' + (ix >= 0 ? ' on' : '') + (b % 4 === 0 ? ' four' : ''), ix >= 0 ? String(ix + 1) : '', () => {
          const cur = row[b] ?? -1; row[b] = cur === t.cur ? -1 : t.cur;
          for (let k=0; k<N; k++) if (row[k] == null) row[k] = -1;
          save(); draw(); if (api.playing() && S().mode === 'arrange' && b === (api.song.bar || 0)) api.applyPatterns(true); });
        c.setAttribute('aria-label', t.name + ' bar ' + (b + 1) + ': ' + (ix >= 0 ? 'pattern ' + (ix + 1) : 'empty'));
        c.dataset.track = t.id; c.dataset.bar = b;
        cols[b].push(c); grid.append(c);
      }
    }
    // automation lanes: drag up and down in a bar to set its value; double-click clears
    for (const lane of a.auto){
      const lab = $('span', 'arr-name lane-name'), rm = btn('fxt', '×', () => { a.auto.splice(a.auto.indexOf(lane), 1); save(); draw(); });
      rm.setAttribute('aria-label', 'Remove lane ' + lane.label);
      const rp = btn('fxt', '⟋', () => { lane.ramp = !lane.ramp; save(); draw(); }); rp.setAttribute('aria-label', 'Ramp between bars'); rp.setAttribute('aria-pressed', !!lane.ramp);
      lab.append($('span', '', lane.label), rp, rm); grid.append(lab);
      for (let b=0; b<N; b++){
        const v = lane.v[b], c = $('div', 'auto' + (b % 4 === 0 ? ' four' : '')), f = $('i');
        f.style.height = v == null ? '0' : Math.round(v*100) + '%'; c.append(f); c.tabIndex = 0;
        c.setAttribute('role', 'slider'); c.setAttribute('aria-label', lane.label + ' bar ' + (b + 1)); c.setAttribute('aria-valuenow', v == null ? '' : Math.round(v*100));
        const setY = e => { const R = c.getBoundingClientRect(); lane.v[b] = Math.min(1, Math.max(0, 1 - (e.clientY - R.top)/R.height)); f.style.height = Math.round(lane.v[b]*100) + '%'; };
        c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); setY(e); e.preventDefault(); });
        c.addEventListener('pointermove', e => { if (c.hasPointerCapture(e.pointerId)) setY(e); });
        c.addEventListener('pointerup', save);
        c.addEventListener('dblclick', () => { lane.v[b] = null; save(); draw(); });
        c.addEventListener('keydown', e => { const d = { ArrowUp:.05, ArrowDown:-.05 }[e.key]; if (d){ e.preventDefault(); lane.v[b] = Math.min(1, Math.max(0, (lane.v[b] ?? .5) + d)); save(); draw(); } if (e.key === 'Delete' || e.key === 'Backspace'){ lane.v[b] = null; save(); draw(); } });
        cols[b].push(c); grid.append(c);
      }
    }
    fillPicker();
    mark(api.playing() && S().mode === 'arrange' ? (api.song.bar || 0) : -1);
  }
  let at = -1;
  function mark(b){ if (at >= 0 && cols[at]) cols[at].forEach(e => e.classList.remove('now')); at = b; if (b >= 0 && cols[b]) cols[b].forEach(e => e.classList.add('now')); }
  api.hooks.bar = b => { mark(b); const e = cols[b] && cols[b][0]; if (e && api.S.mode === 'arrange'){ const R = scroll.getBoundingClientRect(), x = e.offsetLeft; if (x < scroll.scrollLeft || x > scroll.scrollLeft + R.width - 60) scroll.scrollLeft = x - 120; } };
  api.hooks.play = on => { if (!on) mark(-1); };
  api.hooks.arrDraw = draw;
  el.append(h, scroll, tools);
  // knobs are built after this panel, so fill the lane picker once the page is laid out
  requestAnimationFrame(draw);
  return el;
}
