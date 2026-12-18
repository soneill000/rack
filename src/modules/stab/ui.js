// Panel for the chord stab: engine, chord shape, arpeggiator, tone; a note grid of chord roots.
import { $ } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
import { CHORDN } from './meta.js';

export default {
  type:'stab',
  panel(ctx){
    const K = (k, l, h) => ctx.knob(k, l, h);
    const knobs = $('div', 'knobs');
    knobs.append(ctx.picker('eng','Engine',[[0,'Saw stack'],[1,'FM'],[2,'Pulse']]), ctx.picker('chord','Chord', CHORDN.map((n, i) => [i, n])),
      ctx.picker('arp','Arp',[[0,'Off'],[1,'Up'],[2,'Down'],[3,'Up · down'],[4,'Random']]), ctx.picker('arpr','Arp rate',[[0.5,'1/8'],[1,'1/16'],[2,'1/32']]),
      K('det','Detune'), K('cut','Cutoff', true), K('env','Env'), K('fdec','Env decay'), K('att','Attack'), K('rel','Release'), K('gate','Gate'), K('chorus','Chorus'), K('fm','FM depth'),
      ctx.picker('ratio','FM ratio',[[1,'1:1'],[2,'2:1'],[3,'3:1'],[0.5,'1:2'],[3.5,'7:2']]));
    const ed = noteEditor(ctx, { oct:ctx.view.oct ?? 3, audition: async midi => { await ctx.boot(); ctx.send({t:'chord', midi}); } });
    return { main:[knobs, ...ed.els], draw:ed.draw };
  }
};
