import msMono from './ms-mono/meta.js';
import bodyKit from './body-kit/meta.js';
import stab from './stab/meta.js';
import barkVoice from './bark-voice/meta.js';
import audioClip from './audio-clip/meta.js';
export const MODULES = Object.fromEntries([msMono, bodyKit, stab, barkVoice, audioClip].map(m => [m.type, m]));
export const MIX_DEF = { 'mix.lvl':.75, 'mix.pan':.5, 'mix.flt':.5, 'mix.snd':0, 'mix.mute':0, 'mix.solo':0 };
