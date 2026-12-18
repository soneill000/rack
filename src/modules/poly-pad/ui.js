import { $ } from '../../ui/controls.js';
import { chordEditor } from '../../ui/editors.js';
import { INST, QN, QS } from './data.js';
import { instSet } from './meta.js';
export default {
  type:'poly-pad',
  panel(ctx){
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('inst', 'Voice', INST.map((n, i) => [i, n]), i => ctx.apply(instSet(i))), ctx.picker('reg', 'Register', [[-1, 'Low'], [0, 'Middle'], [1, 'High']]),
      ctx.knob('att', 'Swell'), ctx.knob('rel', 'Release'), ctx.knob('tone', 'Tone', true), ctx.knob('vib', 'Vibrato'), ctx.knob('det', 'Detune'), ctx.knob('bits', 'Crush'));
    const ed = chordEditor(ctx, { names:QN, short:QS, audition: async (r, q) => { await ctx.boot(); ctx.send({t:'chord', r, q}); } });
    return { main:[knobs, ...ed.els, $('span', 'note', 'Click a step to place the brush chord; click again for × (let go), again to clear. A chord holds until the next one. The Phrygian ♭2 chord is the cheapest way to sound haunted.')], draw:ed.draw };
  }
};
