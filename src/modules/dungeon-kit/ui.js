import { $ } from '../../ui/controls.js';
import { drumEditor, noteName } from '../../ui/editors.js';
import { KITN, LANEK, KITP } from './meta.js';
export default {
  type:'dungeon-kit',
  panel(ctx){
    const P = ctx.track.params;
    const hit = async L => { await ctx.boot(); ctx.send({t:'hit', v:L}); };
    // off → loud → soft → off
    const ed = drumEditor(ctx, { lanes: () => LANEK[P.kit] || LANEK[0], hit, mute: L => ctx.toggle('mute.' + L, 'M', 'vm') });
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('kit', 'Kit', KITN.map((n, i) => [i, n]), k => { ctx.apply(KITP[k]); ed.draw(); hit(0); }, 184),
      ctx.knob('tune', 'Kick'), ctx.knob('snare', 'Snare'), ctx.knob('decay', 'Decay'), ctx.picker('timp', 'Timpani · tom', [31,33,36,38,40,41,43,45].map(m => [m, noteName(m)]), null, 96),
      ctx.knob('grit', 'Grit', true), ctx.knob('dark', 'Darkness'));
    return { main:[knobs, ...ed.els, $('span', 'note', 'Click a step for loud, again for soft, again for off. Click a name to hear it. The 8-bit kit steps its volume sixty times a second, like the consoles did.')], draw:ed.draw };
  }
};
