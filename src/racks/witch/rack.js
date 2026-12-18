// The Witch Rack: witch house — slowed, screwed, drowned in reverb.
import { normalize } from '../../core/project.js';
import { baseState, starter, STARTERS } from './legacy.js';
import { fromLegacy } from './convert.js';

const SIGIL = `<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter">
  <circle cx="50" cy="50" r="46" stroke-width="1.4"/><circle cx="50" cy="50" r="40" stroke-width="1" stroke-dasharray="2 4"/>
  <polygon points="14,28 86,28 50,90"/><polygon points="50,10 82,66 18,66" stroke-width="1.2" opacity=".55"/>
  <line x1="50" y1="34" x2="50" y2="72"/><line x1="40" y1="46" x2="60" y2="46"/><circle cx="50" cy="46" r="5" fill="currentColor" stroke="none"/>
  <path d="M30 22 l3 -6 l3 6 M64 22 l3 -6 l3 6" stroke-width="1.4"/><circle cx="50" cy="94" r="2" fill="currentColor" stroke="none"/></svg>`;

export default {
  id:'witch', title:'WITCH R▲CK', tagline:'slowed · screwed · drowned in reverb',
  storageKey:'rack.witch.v3', legacyStorageKey:'witchrack.v1',
  tempo:[50, 200], defaultSkin:'coven',
  skins:[['coven','Coven'], ['vhs','VHS'], ['pastel','Pastel goth'], ['blown','Blown out']],
  panels:{
    drag:  { sub:'chop & screw sampler', short:'Drag', aria:'Drag' },
    voice: { sub:'wails, moans, chants, whispers, screams', short:'Voice', oct:4, aria:'Voice' },
    pads:  { sub:'held chords · supersaw, choir, glass, hoover', short:'Pads', aria:'Pads' },
    lead:  { sub:'glass bells, hoovers, whistles, music box', short:'Lead', oct:5, aria:'Lead' },
    b808:  { sub:'long sub that slides and distorts', short:'808', oct:2, aria:'808' },
    drums: { sub:'trap, dust, blown out, club · with hat rolls', short:'Drum', aria:'Drums' }
  },
  numbers:['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ','Ⅵ','Ⅶ','Ⅷ','Ⅸ','Ⅹ','Ⅺ','Ⅻ'],
  song:{ no:'▽', name:'SÉ▲NCE', sub:'patterns set in order, part by part', cls:'', aria:'Séance: song chain' },
  fxPanel:{ no:'▽', name:'THE V◯ID', sub:'pump, blow-out, screw, haze, and the tape it all dies on', cls:'', aria:'The Void: effects' },
  rail:{ cls:'', art:SIGIL, osd:true, play:['Pl▲y', 'St◯p'] },
  starters:STARTERS,
  make(name){ return normalize(fromLegacy(name ? starter(name) : baseState()), this); },
  migrate(raw){
    if (!raw) return null;
    if (raw.v === 3 && raw.rack === 'witch' && Array.isArray(raw.tracks)) return normalize(raw, this);
    if (raw.v === 1 && raw.dev && raw.dev.length === 6 && raw.chain && raw.params && 'dg.screw' in raw.params) return normalize(fromLegacy(raw), this);
    return null;
  },
  hint:'Press <kbd>Space</kbd> to play or stop. <b>Drag</b> chops a haunted phrase (or your own tape) into sixteen slices and jumps, stutters, reverses and winds it down; Screw slows the whole thing. <b>Voice</b> wails, moans and screams through a formant throat. <b>Pads</b> hold chords on supersaws, choirs or glass. <b>Lead</b> plays the bell or hoover line. <b>808</b> is the long sliding sub. <b>Drums</b> ratchet the hats into rolls. Everything sinks into <b>the Void</b>: the pump, a pitch-down send, blow-out distortion, a huge reverb, a tape stop you hold down, and a worn VHS.'
};
