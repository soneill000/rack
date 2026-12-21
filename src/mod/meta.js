// Modulation sources: defaults and controls. control = [key, label, kind, options?]; kind 'k' knob, 'p' picker, 'track' picker of tracks, 'steps' row of sixteen sliders.
const STEPS = Array.from({length:16}, (_, i) => 'v' + i);
export const MOD = {
  lfo:        { label:'LFO', defaults:{ rate:.4, shape:0, width:.5 },
                controls:[['shape','Shape','p',[[0,'Sine'],[1,'Triangle'],[2,'Saw'],[3,'Square'],[4,'Sample & hold']]],['rate','Rate','k'],['width','Width','k']] },
  'step-mod': { label:'Step mod', defaults:Object.fromEntries(STEPS.map(k => [k, .5])), controls:[['steps','Steps','steps']] },
  follower:   { label:'Follower', defaults:{ track:'', gain:.5 }, controls:[['track','Follow','track'],['gain','Gain','k']] }
};
export const modDefaults = type => ({ ...MOD[type].defaults });
export const STEP_KEYS = STEPS;
