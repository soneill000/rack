import { $ } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
import { INST } from '../poly-pad/data.js';
import { instSet } from '../poly-pad/meta.js';
export default {
  type:'poly-lead',
  panel(ctx){
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('inst', 'Voice', INST.map((n, i) => [i, n]), i => ctx.apply(instSet(i))), ctx.knob('att', 'Attack'), ctx.knob('rel', 'Release'), ctx.knob('tone', 'Tone', true),
      ctx.knob('vib', 'Vibrato'), ctx.knob('det', 'Detune'), ctx.knob('glide', 'Glide'), ctx.knob('bits', 'Crush'));
    const ed = noteEditor(ctx, { oct:ctx.view.oct ?? 5, tie:'Hold', audition: async midi => { await ctx.boot(); ctx.send({t:'note', midi}); } });
    return { main:[knobs, ...ed.els], draw:ed.draw };
  }
};
