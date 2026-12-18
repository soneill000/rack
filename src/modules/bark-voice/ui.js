// Panel for the bark voice: source, throat and megaphone knobs, a syllable brush, tape loading.
import { $ } from '../../ui/controls.js';
import { slotEditor } from '../../ui/editors.js';
import { SYLN } from './meta.js';

export default {
  type:'bark-voice',
  panel(ctx){
    const t = ctx.track;
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('src','Source',[[0,'Bark'],[1,'Tape']]), ctx.knob('pitch','Pitch'), ctx.knob('len','Length'), ctx.knob('form','Throat'),
      ctx.knob('rasp','Breath'), ctx.knob('mega','Megaphone', true), ctx.knob('drive','Drive'), ctx.knob('crush','Crush'));
    const tapeLab = $('span', 'lab', '');
    const showTape = () => { const tp = ctx.tape(); tapeLab.textContent = tp ? 'Tape: ' + tp.name + ' — cut into 8 slices' : 'No tape loaded: Tape mode falls back to barks'; };
    const fl = $('label', 'btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'tape-' + t.id; fl.append('Load tape', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return;
      try { await ctx.loadTape(f); ctx.apply({ src:1 }); showTape(); } catch (e) { tapeLab.textContent = 'That file could not be read as audio.'; }
      inp.value = ''; });
    const ed = slotEditor(ctx, { key:'v', names:SYLN, label:'Brush', row:'Shout', extras:[fl, tapeLab],
      preview: async i => { await ctx.boot(); ctx.send({t:'say', v:i}); } });
    showTape();
    return { main:[knobs, ...ed.els], draw:ed.draw };
  }
};
