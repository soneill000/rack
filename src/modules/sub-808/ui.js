import { $ } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
export default {
  type:'sub-808',
  panel(ctx){
    const knobs = $('div', 'knobs');
    knobs.append(ctx.knob('dec', 'Decay'), ctx.knob('punch', 'Punch'), ctx.knob('drive', 'Distort', true), ctx.knob('tone', 'Tone'), ctx.knob('glide', 'Slide time'));
    const ed = noteEditor(ctx, { oct:ctx.view.oct ?? 2, tie:'Slide', audition: async midi => { await ctx.boot(); ctx.send({t:'note', midi}); } });
    return { main:[knobs, ...ed.els, $('span', 'note', 'Put a Slide (—) after a note and the next note glides there without a new hit. Every 808 hit also pumps the sidechain.')], draw:ed.draw };
  }
};
