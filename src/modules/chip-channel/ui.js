import { $ } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
import { CHW, ARPN } from './meta.js';
export default {
  type:'chip-channel',
  panel(ctx){
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('wave', 'Wave', CHW.map((n, i) => [i, n])), ctx.picker('arp', 'Arpeggio', ARPN.map((n, i) => [i, n])), ctx.picker('aspd', 'Arp speed', [[1, '60 / sec'], [2, '30 / sec'], [3, '20 / sec']]),
      ctx.knob('dec', 'Decay'), ctx.knob('sus', 'Sustain'), ctx.knob('vib', 'Vibrato', true), ctx.knob('glide', 'Glide'), ctx.knob('pwm', 'Duty cycle'));
    const ed = noteEditor(ctx, { oct:ctx.view.oct ?? 5, tie:'Hold', audition: async midi => { await ctx.boot(); ctx.send({t:'note', midi}); } });
    return { main:[knobs, ...ed.els, $('span', 'note', 'The arpeggio cycles the chord at 60, 30 or 20 steps a second, the old trick for chords on one channel. Glide slides between held notes.')], draw:ed.draw };
  }
};
