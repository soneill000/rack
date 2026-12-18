import msMono from './ms-mono/ui.js';
import bodyKit from './body-kit/ui.js';
import stab from './stab/ui.js';
import barkVoice from './bark-voice/ui.js';
import audioClip from './audio-clip/ui.js';
export const PANELS = Object.fromEntries([msMono, bodyKit, stab, barkVoice, audioClip].map(m => [m.type, m]));
