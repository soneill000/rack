import { $ } from '../../ui/controls.js';
import { drumEditor } from '../../ui/editors.js';
import { KITN, LANEN } from './meta.js';
export default {
  type:'trap-kit',
  panel(ctx){
    const hit = async L => { await ctx.boot(); ctx.send({t:'hit', v:L}); };
    // off → loud → soft → roll 2 → 3 → 4 → off
    const ed = drumEditor(ctx, { lanes: () => LANEN, hit, mute: L => ctx.toggle('mute.' + L, 'M', 'vm'), next:[2, 3, 1, 4, 5, 0] });
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('kit', 'Kit', KITN.map((n, i) => [i, n]), () => hit(1), 214),
      ctx.knob('kick', 'Kick'), ctx.knob('snare', 'Snare'), ctx.knob('hat', 'Hats'), ctx.knob('dec', 'Decay'), ctx.knob('grit', 'Grit', true), ctx.knob('dust', 'Dust'));
    return { main:[knobs, ...ed.els, $('span', 'note', 'Click a step: loud, soft, then rolls of 2, 3 and 4 hits inside the step, then off. The last lane is a reversed cymbal swell in the trap and dust kits, a crash in the others.')], draw:ed.draw };
  }
};
