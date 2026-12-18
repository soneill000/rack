// Shared 16-step pattern editors. Each returns { els, draw } and works on ctx.pat() (the
// track's current pattern), calling ctx.commit() after an edit.
import { $, btn } from './controls.js';

export const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
export const noteName = m => NOTE[m % 12] + (Math.floor(m/12) - 1);
export const gapCls = i => (i % 4 === 3 && i < 15) ? ' g4' : '';

// a row of step LEDs at the top of a grid
export function ledRow(ctx, grid){ grid.append($('span')); for (let i=0; i<16; i++){ const l = $('span', 'led' + gapCls(i)); ctx.led(i, l); grid.append(l); } }

// Notes: { n:[16] midi | 0 rest | -1 tie, a?:[16] accent }. Pick a step, then play a key.
export function noteEditor(ctx, { acc = false, oct = 3, tie = 'Tie', audition }){
  const name = ctx.track.name; let sel = 0;
  const grid = $('div', 'grid'); ledRow(ctx, grid);
  grid.append($('span', 'lab', 'Note')); const els = [], acs = [];
  for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { sel = i; draw(); }); b.id = 'n-' + ctx.track.id + '-' + i; els.push(b); grid.append(b); }
  if (acc){ grid.append($('span', 'lab', 'Accent'));
    for (let i=0; i<16; i++){ const b = btn('tg' + gapCls(i), '', () => { const q = ctx.pat(); q.a[i] = q.a[i] ? 0 : 1; ctx.commit(); draw(); }); acs.push(b); grid.append(b); } }
  const sc = $('div', 'scroll'); sc.append(grid);
  const keys = $('div', 'keys'), octLab = $('span', 'lab', '');
  const put = async (v, midi) => { ctx.pat().n[sel] = v; if (midi && !ctx.playing()) await audition(midi); sel = (sel + 1) % 16; ctx.commit(); draw(); };
  keys.append($('span', 'lab', 'Note'));
  NOTE.forEach((nm, n) => keys.append(btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, () => { const midi = 12*(oct + 1) + n; put(midi, midi); })));
  keys.append(btn('btn', 'Oct −', () => { oct = Math.max(0, oct - 1); draw(); }), octLab, btn('btn', 'Oct +', () => { oct = Math.min(7, oct + 1); draw(); }),
    btn('btn', tie, () => put(-1)), btn('btn', 'Rest', () => put(0)));
  function draw(){ const q = ctx.pat();
    for (let i=0; i<16; i++){ const v = q.n[i], b = els[i]; b.textContent = v > 0 ? noteName(v) : v < 0 ? '—' : '·';
      b.className = 'cell' + gapCls(i) + (v === 0 ? ' rest' : v < 0 ? ' hold' : '') + (i === sel ? ' sel' : '');
      b.setAttribute('aria-label', name + ' step ' + (i + 1) + ': ' + (v > 0 ? b.textContent : v < 0 ? tie.toLowerCase() : 'rest'));
      if (acc){ const a = acs[i]; a.className = 'tg' + gapCls(i) + (q.a[i] ? ' on' : ''); a.textContent = q.a[i] ? '>' : ''; a.setAttribute('aria-pressed', !!q.a[i]); a.setAttribute('aria-label', 'Accent step ' + (i + 1)); } }
    octLab.textContent = 'Octave ' + oct; }
  return { els:[sc, keys], draw };
}

// Drum lanes: { l:[lanes][16] 0 off | 1 soft | 2 loud | 3.. rolls }. Click follows `next` (default loud → soft → off).
const ROLL = ['', '', '', '2', '3', '4'], DESC = ['off', 'soft', 'loud', 'roll of 2', 'roll of 3', 'roll of 4'];
export function drumEditor(ctx, { lanes, hit, mute, next = [2, 0, 1] }){
  const grid = $('div', 'grid'), hits = [], names = [], mutes = []; ledRow(ctx, grid);
  const N = lanes().length;
  for (let L=0; L<N; L++){
    const lane = $('div', 'lane');
    const nb = btn('nm', '', () => hit(L)); names.push(nb);
    const mb = mute(L); mutes.push(mb);
    lane.append(mb, nb); grid.append(lane); hits.push([]);
    for (let i=0; i<16; i++){ const b = btn('hit' + gapCls(i), '', () => { const q = ctx.pat(), x = q.l[L][i]; q.l[L][i] = next[x] ?? 0; ctx.commit(); draw(); }); hits[L].push(b); grid.append(b); }
  }
  const sc = $('div', 'scroll'); sc.append(grid);
  function draw(){ const q = ctx.pat(), ln = lanes();
    ln.forEach((n, L) => { names[L].textContent = n; names[L].setAttribute('aria-label', 'Play ' + n); mutes[L].setAttribute('aria-label', 'Mute ' + n); });
    for (let L=0; L<N; L++) for (let i=0; i<16; i++){ const x = q.l[L][i], b = hits[L][i]; b.className = 'hit q' + (i >> 2) + gapCls(i) + (x === 2 ? ' loud' : x === 1 ? ' soft' : x >= 3 ? ' roll' : '');
      if (x >= 3 || b.textContent) b.textContent = ROLL[x] || '';
      b.setAttribute('aria-label', ln[L] + ' step ' + (i + 1) + ' ' + DESC[x]); } }
  return { els:[sc], draw };
}

// Slots: { [key]:[16] 0 empty | 1..n }. Pick a brush, click steps to paint or erase.
export function slotEditor(ctx, { key, names, label, row, cellCls = 'vcell', preview, extras = [] }){
  let brush = 1;
  const pal = $('div', 'keys'), pb = []; pal.append($('span', 'lab', label));
  names.forEach((s, i) => { const b = btn('syl', s, () => { brush = i + 1; pb.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); preview(i); });
    b.setAttribute('aria-pressed', i === 0); b.setAttribute('aria-label', label + ' ' + s); pb.push(b); pal.append(b); });
  pal.append(...extras);
  const grid = $('div', 'grid'); ledRow(ctx, grid);
  grid.append($('span', 'lab', row)); const cells = [];
  for (let i=0; i<16; i++){ const b = btn(cellCls + gapCls(i), '', () => { const q = ctx.pat(); q[key][i] = q[key][i] === brush ? 0 : brush; ctx.commit(); draw(); }); cells.push(b); grid.append(b); }
  const sc = $('div', 'scroll'); sc.append(grid);
  function draw(){ const q = ctx.pat();
    for (let i=0; i<16; i++){ const v = q[key][i], b = cells[i]; b.textContent = v ? names[v - 1] : ''; b.className = cellCls + gapCls(i) + (v ? ' on' : '');
      b.setAttribute('aria-label', ctx.track.name + ' step ' + (i + 1) + ': ' + (v ? names[v - 1] : 'silent')); } }
  return { els:[pal, sc], draw };
}

// Chords: { r:[16] root+1 | 0 nothing | -1 release, q:[16] quality }. Pick a root and quality, then click steps.
export function chordEditor(ctx, { names, short, audition }){
  let root = 2, qual = 1;
  const grid = $('div', 'grid'); ledRow(ctx, grid);
  grid.append($('span', 'lab', 'Chord')); const cc = [];
  for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', async () => {
      const q = ctx.pat();
      if (q.r[i] === root + 1 && q.q[i] === qual) q.r[i] = -1;
      else if (q.r[i] === -1) q.r[i] = 0;
      else { q.r[i] = root + 1; q.q[i] = qual; if (!ctx.playing()) await audition(root + 1, qual); }
      ctx.commit(); draw(); }); cc.push(b); grid.append(b); }
  const sc = $('div', 'scroll'); sc.append(grid);
  const keys = $('div', 'keys'); keys.append($('span', 'lab', 'Chord brush'));
  const rk = NOTE.map((nm, n) => { const b = btn('pk' + (nm.length > 1 ? ' blk' : ''), nm, async () => { root = n; mark(); await audition(n + 1, qual); }); keys.append(b); return b; });
  const qf = $('label', 'readout'), qsel = $('select'); qsel.id = 'quality-' + ctx.track.id; names.forEach((n, i) => { const o = $('option', '', n); o.value = i; qsel.append(o); }); qsel.value = qual;
  qsel.addEventListener('change', async () => { qual = +qsel.value; await audition(root + 1, qual); }); qf.append(qsel, $('span', '', 'Quality')); keys.append(qf);
  const mark = () => rk.forEach((b, i) => b.setAttribute('aria-pressed', i === root));
  function draw(){ const q = ctx.pat();
    for (let i=0; i<16; i++){ const r = q.r[i], b = cc[i]; b.textContent = r > 0 ? NOTE[r - 1] + short[q.q[i]] : r < 0 ? '×' : ''; b.className = 'cell' + gapCls(i) + (r > 0 ? '' : r < 0 ? ' rel' : ' rest');
      b.setAttribute('aria-label', 'Chord at step ' + (i + 1) + ': ' + (r > 0 ? NOTE[r - 1] + ' ' + names[q.q[i]] : r < 0 ? 'release' : 'none')); } }
  mark();
  return { els:[sc, keys], draw };
}
