// The Body Rack: EBM, cold wave and dark wave. A rack is a template: which modules, in what order,
// with what starting patterns, starters, skins and words.
import { normalize } from '../../core/project.js';
import { baseState, starter, STARTERS } from './legacy.js';
import { fromV2, v1toV2 } from './convert.js';

export default {
  id:'body', title:'Body Rack', tagline:'electronic body music · cold & dark wave',
  storageKey:'rack.body.v3', legacyStorageKey:'bodyrack.v1',
  tempo:[60, 200], defaultSkin:'konstrukt',
  skins:[['konstrukt','Konstrukt'], ['hardware','Studio hardware'], ['bunker','Bunker'], ['rubber','Rubber']],
  // how each track's panel is presented (numbers, names, per-module skin class)
  panels:{
    seq:   { no:'01', sub:'patchable MS-style mono · bass engine', cls:'mseq', short:'Seq', oct:1 },
    lead:  { no:'02', sub:'second MS-style mono · melodies, stings, noise', cls:'mlead', short:'Lead', oct:4 },
    body:  { no:'03', sub:'drum machine · five kit models', cls:'mbody', short:'Body' },
    stab:  { no:'04', sub:'chords · stabs, pads, arpeggios', cls:'mstab', short:'Stab', oct:3 },
    voice: { no:'05', sub:'barks, whispers · megaphone · or your own tape', cls:'mvoice', short:'Voc' }
  },
  // per-module looks (used by the Studio hardware skin); a new track starts with its type's look
  looks:[['mseq','Sequencer'], ['mlead','Lead synth'], ['mbody','Drum machine'], ['mstab','Poly'], ['mvoice','Sampler']],
  lookFor:{ 'ms-mono':'mseq', 'body-kit':'mbody', 'stab':'mstab', 'bark-voice':'mvoice', 'audio-clip':'mvoice' },
  song:{ no:'00', name:'Song', sub:'chain patterns into a track', cls:'msong' },
  fxPanel:{ no:'FX', name:'Effects', sub:'fed by each machine’s FX send', cls:'mfx' },
  rail:{ cls:'mrail' },
  starters:STARTERS,
  make(name){ return normalize(fromV2(name ? starter(name) : baseState()), this); },
  migrate(raw){
    if (!raw) return null;
    if (raw.v === 3 && raw.rack === 'body' && Array.isArray(raw.tracks)) return normalize(raw, this);
    if (raw.dev && raw.chain){ if (raw.v === 1) return normalize(fromV2(v1toV2(raw)), this); if (raw.v === 2) return normalize(fromV2(raw), this); }
    return null;
  },
  hint:'<kbd>Space</kbd> plays and stops. <b>Sequence</b> and <b>Lead</b> are the same patchable MS-style synth, twice. Each has two VCOs (with sync and ring mod), a high-pass into a low-pass with three filter models, two envelopes and an LFO. Open the <b>Patch bay</b> and click an output, then an input, to run a cable; every cable has its own amount. Start from a <b>Preset</b> and pull it apart. Pick a step, then a note; <b>Tie</b> holds into the next step, and accents open the filter. <b>Body</b> switches between five drum machine models. <b>Stab</b> plays chords, holds pads, or arpeggiates them, with its own chorus. <b>Voice</b> barks or whispers a syllable per step, or plays slices of your own tape. Turn up a machine’s <b>FX send</b> to feed the effects. Open the reverb’s <b>Gate</b> fully for a plain plate. <b>Song</b> chains patterns; the starters cover EBM and cold/dark wave.'
};
