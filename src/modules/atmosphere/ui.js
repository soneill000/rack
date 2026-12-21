// Panel for the Atmosphere: texture knobs, a slice brush with Load tape, and a row of slice steps.
import { $, btn } from '../../ui/controls.js';
import { ledRow, gapCls } from '../../ui/editors.js';
import { TEXN } from './meta.js';
export default {
  type:'atmosphere',
  panel(ctx){
    const t = ctx.track; let brush = 1;
    const tapeLab = $('span', 'note', '');
    const showTape = () => { const tp = ctx.tape(); tapeLab.textContent = tp ? 'Tape: ' + tp.name + ', cut into eight slices.' : 'No tape loaded: each slice calls up a ghostly moan instead. Load a narration, a film line or a field recording of your own.'; };
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('tex', 'Texture', TEXN.map((n, i) => [i, n])), ctx.knob('lvl', 'Texture', true), ctx.knob('tone', 'Tone'), ctx.knob('motion', 'Motion'),
      ctx.knob('pitch', 'Tape speed'), ctx.toggle('rev', 'Reverse', 'btn'), ctx.knob('len', 'Slice'));
    const pal = $('div', 'keys'), pb = [];
    pal.append($('span', 'lab', 'Slice'));
    for (let i=0; i<8; i++){ const b = btn('pk', String(i + 1), async () => { brush = i + 1; pb.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); await ctx.boot(); ctx.send({t:'slice', v:i}); });
      b.setAttribute('aria-pressed', i === 0); b.setAttribute('aria-label', 'Slice brush ' + (i + 1)); pb.push(b); pal.append(b); }
    const fl = $('label', 'btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'tape-' + t.id; fl.append('Load tape', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      try { await ctx.loadTape(f); showTape(); } catch (e) { tapeLab.textContent = 'That file could not be read as audio.'; } });
    pal.append(fl);
    const grid = $('div', 'grid'); ledRow(ctx, grid);
    grid.append($('span', 'lab', 'Slices')); const cells = [];
    for (let i=0; i<16; i++){ const b = btn('cell' + gapCls(i), '', () => { const q = ctx.pat(); q.v[i] = q.v[i] === brush ? 0 : brush; ctx.commit(); draw(); }); cells.push(b); grid.append(b); }
    const sc = $('div', 'scroll'); sc.append(grid);
    function draw(){ const q = ctx.pat();
      for (let i=0; i<16; i++){ const v = q.v[i], b = cells[i]; b.textContent = v ? String(v) : ''; b.className = 'cell' + gapCls(i) + (v ? ' on' : ' rest'); b.setAttribute('aria-label', 'Tape step ' + (i + 1) + ': ' + (v ? 'slice ' + v : 'silent')); }
      showTape(); }
    return { main:[knobs, pal, sc, tapeLab, $('span', 'note', 'The texture plays whenever this row has a pattern in the song, so it can come and go by verse.')], draw };
  }
};
