// Panel for the Body drum machine: kit model, tuning knobs, seven drum lanes.
import { drumEditor } from '../../ui/editors.js';
import { KITS, LANESK, KITP } from './data.js';
import { $ } from '../../ui/controls.js';

export default {
  type:'body-kit',
  panel(ctx){
    const hit = async L => { await ctx.boot(); ctx.send({t:'hit', v:L}); };
    const ed = drumEditor(ctx, { lanes: () => LANESK[ctx.track.params.kit] || LANESK[0], hit, mute: L => ctx.toggle('mute.' + L, 'M', 'vm') });
    const kitPick = ctx.picker('kit', 'Kit', KITS.map((n, i) => [i, n]), k => { ctx.apply(KITP[k]); ed.draw(); hit(0); }, 178);
    const knobs = $('div', 'knobs');
    knobs.append(kitPick, ctx.knob('kick','Kick'), ctx.knob('punch','Punch'), ctx.knob('snare','Snare'), ctx.knob('snap','Snap'), ctx.knob('tom','Tom'),
      ctx.knob('hat','Hats'), ctx.knob('metal','Metal'), ctx.knob('decay','Decay'), ctx.knob('grit','Grit', true));
    return { main:[knobs, ...ed.els, $('span', 'lab', 'Click a step: loud, then soft, then off. Click a sound name to hear it. Changing kit loads its tuning.')], draw:ed.draw };
  }
};
