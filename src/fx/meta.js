// Bus effects: defaults and controls. control = [key, label, kind, options?]; kind 'k' knob, 'hot' knob, 't' toggle, 'p' picker, 'hold' a press-and-hold button sending {t:'hold', on}. master:true = runs on the whole mix.
export const FX = {
  drive:          { label:'Drive', defaults:{ amount:0 }, controls:[['amount','Amount','hot']] },
  ring:           { label:'Ring mod', defaults:{ amount:0, freq:.4 }, controls:[['amount','Amount','k'],['freq','Freq','k']] },
  crush:          { label:'Crush', defaults:{ amount:0 }, controls:[['amount','Amount','k']] },
  filter:         { label:'Filter', defaults:{ cut:1, res:.3, hp:0 }, controls:[['cut','Cutoff','k'],['res','Reso','k'],['hp','High-pass','t']] },
  'filter-bank':  { label:'Filter bank', defaults:{ low:.5, mid:.5, high:.5, freq:.5 }, controls:[['low','Low','k'],['mid','Mid','k'],['high','High','k'],['freq','Centre','k']] },
  chorus:         { label:'Chorus', defaults:{ amount:0, rate:.35 }, controls:[['amount','Amount','k'],['rate','Rate','k']] },
  echo:           { label:'Echo', defaults:{ time:3, fb:.4, tone:.5, level:.35 },
                    controls:[['time','Time','p',[[2,'1/8'],[3,'3/16'],[4,'1/4'],[6,'3/8'],[8,'1/2'],[12,'3/4']]],['fb','Repeats','k'],['tone','Tone','k'],['level','Level','k']] },
  'gated-reverb': { label:'Gated reverb', defaults:{ level:.35, size:.5, bright:.5, gate:.4 },
                    controls:[['level','Level','k'],['size','Size','k'],['bright','Bright','k'],['gate','Gate','k']] },
  'hall-reverb':  { label:'Haze reverb', defaults:{ level:.6, size:.75, bright:.4 }, controls:[['level','Level','hot'],['size','Size','k'],['bright','Bright','k']] },
  pump:           { label:'Sidechain pump', busOnly:true, defaults:{ depth:.35, release:.4 }, controls:[['depth','Depth','hot'],['release','Release','k']],
                    note:'Ducks every track with Duck on, at each kick and 808 hit.' },
  'pitch-down':   { label:'Screw', defaults:{ amount:0, semi:-12 }, controls:[['amount','Amount','hot'],['semi','Down','p',[[-5,'−5 st'],[-7,'−7 st'],[-12,'−1 oct'],[-19,'−19 st'],[-24,'−2 oct']]]] },
  blowout:        { label:'Blow out', defaults:{ amount:0 }, controls:[['amount','Amount','hot']] },
  'tape-stop':    { label:'Tape stop', master:true, defaults:{ speed:.4 }, controls:[['hold','Hold: tape stop','hold'],['speed','Wind-down','k']] },
  ensemble:       { label:'Ensemble', defaults:{ amount:.2 }, controls:[['amount','Amount','k']] },
  vhs:            { label:'VHS', master:true, defaults:{ wow:.25, sat:.3, hiss:.2, age:.25 }, controls:[['wow','Wow','k'],['sat','Saturate','k'],['hiss','Hiss','k'],['age','Age','k']] },
  cassette:       { label:'Cassette', master:true, defaults:{ wow:.3, sat:.3, hiss:.25, age:.35, wowhz:.55 }, controls:[['wow','Wow','k'],['sat','Saturate','k'],['hiss','Hiss','k'],['age','Age','k']] }
};
