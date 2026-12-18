// Panel for the chop-and-screw sampler: source (rendered phrase or your tape), key, screw, slices and moves.
import { $, btn } from '../../ui/controls.js';
import { NOTE, ledRow, gapCls } from '../../ui/editors.js';
import { SRCN, DFX, DFXN } from './meta.js';
import { genSource } from './source.js';

export default {
  type:'chop-sampler',
  panel(ctx){
    const t = ctx.track, app = ctx.app, P = t.params; let brush = 0, fxb = 1;
    const tapeLab = $('span', 'note', '');
    const showTape = () => { const tp = ctx.tape();
      tapeLab.textContent = P.src === 4 ? (tp && !tp.generated ? 'Tape: ' + tp.name + ', cut into sixteen slices.' : 'No tape loaded yet, so the ghost choir stands in. Load a song, a film line or a voice memo.')
        : 'The phrase is rendered at the current tempo and key, two bars long, cut into sixteen slices.'; };
    // the generated phrase is kept like any clip, so export and reloads hear the same thing
    async function regen(){
      if (P.src === 4 && ctx.tape() && !ctx.tape().generated) return;
      await ctx.boot(); const ac = app.ctx();
      const data = genSource(P.src === 4 ? 0 : P.src, P.key, app.S.bpm, ac.sampleRate);
      app.loadTapeData(t.id, data, SRCN[P.src === 4 ? 0 : P.src], { generated:true }); showTape();
    }
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('src', 'Source', SRCN.map((n, i) => [i, n]), regen, 130), ctx.picker('key', 'Key', NOTE.map((n, i) => [i, n + ' minor']), regen, 96),
      ctx.knob('screw', 'Screw', true), ctx.knob('wob', 'Warble'), ctx.knob('grit', 'Grit'), ctx.knob('tone', 'Tone'),
      ctx.picker('stut', 'Stutter', [[0, '½ step'], [1, '¼ step'], [2, '⅓ step']], null, 84));
    const pal = $('div', 'keys'), pb = []; pal.append($('span', 'lab', 'Slice'));
    for (let i=0; i<16; i++){ const b = btn('pk', String(i + 1), async () => { brush = i; pb.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); await ctx.boot(); ctx.send({t:'slice', v:i}); });
      b.setAttribute('aria-pressed', i === 0); b.setAttribute('aria-label', 'Slice brush ' + (i + 1)); pb.push(b); pal.append(b); }
    const fl = $('label', 'btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'tape-' + t.id; fl.append('Load tape', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      try { await ctx.loadTape(f); ctx.apply({ src:4 }); showTape(); } catch (e) { tapeLab.textContent = 'That file could not be read as audio.'; } });
    pal.append(fl);
    const fpal = $('div', 'keys'), fb = []; fpal.append($('span', 'lab', 'Move'));
    [1, 2, 3, 4].forEach(k => { const b = btn('btn', DFX[k] + ' ' + DFXN[k], () => { fxb = k; fb.forEach((x, j) => x.setAttribute('aria-pressed', j === k - 1)); }); b.setAttribute('aria-pressed', k === 1); fb.push(b); fpal.append(b); });
    const grid = $('div', 'grid'); ledRow(ctx, grid);
    grid.append($('span', 'lab', 'Slice')); const cs = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { const q = ctx.pat(); q.s[i] = q.s[i] === brush ? -1 : brush; ctx.commit(); draw(); }); cs.push(b); grid.append(b); }
    grid.append($('span', 'lab', 'Move')); const cf = [];
    for (let i=0; i<16; i++){ const b = btn('cell fx' + gapCls(i), '', () => { const q = ctx.pat(); q.f[i] = q.f[i] === fxb ? 0 : fxb; ctx.commit(); draw(); }); cf.push(b); grid.append(b); }
    const sc = $('div', 'scroll'); sc.append(grid);
    function draw(){ const q = ctx.pat();
      for (let i=0; i<16; i++){ const s = q.s[i], f = q.f[i];
        cs[i].textContent = s >= 0 ? String(s + 1) : ''; cs[i].className = 'cell' + gapCls(i) + (s >= 0 ? ' on' : ' rest'); cs[i].setAttribute('aria-label', 'Step ' + (i + 1) + ': ' + (s >= 0 ? 'jump to slice ' + (s + 1) : 'keep playing'));
        cf[i].textContent = DFX[f]; cf[i].setAttribute('aria-label', 'Step ' + (i + 1) + ' move: ' + DFXN[f]); } }
    showTape();
    // render the phrase when audio starts (and again when the tempo changes) unless a clip is already here
    app.hooks.onBoot.set(t.id, () => { if (!ctx.tape()) regen(); });
    app.hooks.onBpm.set(t.id, () => { if (!ctx.tape() || ctx.tape().generated) regen(); });
    return { main:[knobs, pal, sc, fpal, tapeLab, $('span', 'note', 'A slice number makes the playhead jump there; empty steps let it run on. Pick a move and click the lower row to stutter, reverse, wind the tape down, or gate it off. Screw slows and lowers the whole sampler.')], draw };
  }
};
