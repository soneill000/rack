// Bus effects: defaults and controls. control = [key, label, kind, options?]; kind 'k' knob, 'hot' knob, 't' toggle, 'p' picker.
export const FX = {
  drive:          { label:'Drive', defaults:{ amount:0 }, controls:[['amount','Amount','hot']] },
  ring:           { label:'Ring mod', defaults:{ amount:0, freq:.4 }, controls:[['amount','Amount','k'],['freq','Freq','k']] },
  crush:          { label:'Crush', defaults:{ amount:0 }, controls:[['amount','Amount','k']] },
  filter:         { label:'Filter', defaults:{ cut:1, res:.3, hp:0 }, controls:[['cut','Cutoff','k'],['res','Reso','k'],['hp','High-pass','t']] },
  chorus:         { label:'Chorus', defaults:{ amount:0, rate:.35 }, controls:[['amount','Amount','k'],['rate','Rate','k']] },
  echo:           { label:'Echo', defaults:{ time:3, fb:.4, tone:.5, level:.35 },
                    controls:[['time','Time','p',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2']]],['fb','Repeats','k'],['tone','Tone','k'],['level','Level','k']] },
  'gated-reverb': { label:'Gated reverb', defaults:{ level:.35, size:.5, bright:.5, gate:.4 },
                    controls:[['level','Level','k'],['size','Size','k'],['bright','Bright','k'],['gate','Gate','k']] }
};
