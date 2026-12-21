import { $ } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
import { BSN, bassSet } from './meta.js';
export default {
  type:'drone-bass',
  panel(ctx){
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('inst', 'Voice', BSN.map((n, i) => [i, n]), i => ctx.apply(bassSet(i))), ctx.knob('cut', 'Cutoff', true), ctx.knob('env', 'Env'), ctx.knob('dec', 'Env decay'),
      ctx.knob('att', 'Attack'), ctx.knob('rel', 'Release'), ctx.knob('glide', 'Glide'), ctx.knob('drive', 'Drive'));
    const ed = noteEditor(ctx, { oct:ctx.view.oct ?? 2, tie:'Hold', audition: async midi => { await ctx.boot(); ctx.send({t:'note', midi}); } });
    return { main:[knobs, ...ed.els], draw:ed.draw };
  }
};
