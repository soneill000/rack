import { $ } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
import { VOM, VOWN } from './meta.js';
export default {
  type:'witch-voice',
  panel(ctx){
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('mode', 'Mode', VOM.map((n, i) => [i, n])), ctx.picker('vowel', 'Vowel', VOWN.map((n, i) => [i, n]), null, 60), ctx.picker('oct', 'Octave', [[-1, '−1'], [0, '0'], [1, '+1']], null, 60),
      ctx.knob('form', 'Throat', true), ctx.knob('breath', 'Breath'), ctx.knob('drive', 'Distort'), ctx.knob('vib', 'Vibrato'), ctx.knob('glide', 'Glide'), ctx.knob('layer', 'Octave layer'));
    const ed = noteEditor(ctx, { oct:ctx.view.oct ?? 4, tie:'Hold', audition: async midi => { await ctx.boot(); ctx.send({t:'note', midi}); } });
    return { main:[knobs, ...ed.els, $('span', 'note', 'A held note keeps the same breath and glides into the next one. Wail swoops up and sinks, Moan sags, Chant doubles itself, Whisper is all air, Scream tears, Cry sobs. The octave layer adds a lower double.')], draw:ed.draw };
  }
};
