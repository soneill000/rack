import { $ } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
import { INST, SHN, instSet } from './data.js';
export default {
  type:'home-keys',
  panel(ctx){
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('inst', 'Voice', INST.map((n, i) => [i, n]), i => ctx.apply(instSet(i))), ctx.picker('chord', 'Voicing', SHN.map((n, i) => [i, n])),
      ctx.knob('att', 'Attack'), ctx.knob('rel', 'Release'), ctx.knob('tone', 'Tone', true), ctx.knob('vib', 'Vibrato'), ctx.knob('det', 'Ensemble'), ctx.knob('glide', 'Glide'), ctx.knob('bits', 'Cheapness'));
    const ed = noteEditor(ctx, { oct:ctx.view.oct ?? 4, tie:'Hold', audition: async midi => { await ctx.boot(); ctx.send({t:'note', midi}); } });
    return { main:[knobs, ...ed.els, $('span', 'note', 'A note holds through Hold steps until a Rest. Turn up Cheapness for the sample-rate grit of an old home keyboard.')], draw:ed.draw };
  }
};
