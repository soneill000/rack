// Every sound module and effect the engine can instantiate, by type.
import msMono from '../modules/ms-mono/engine.js';
import bodyKit from '../modules/body-kit/engine.js';
import stab from '../modules/stab/engine.js';
import barkVoice from '../modules/bark-voice/engine.js';
import audioClip from '../modules/audio-clip/engine.js';
import drive from '../fx/drive.js';
import ring from '../fx/ring.js';
import crush from '../fx/crush.js';
import filter from '../fx/filter.js';
import chorus from '../fx/chorus.js';
import echo from '../fx/echo.js';
import gatedReverb from '../fx/gated-reverb.js';
export const registry = Object.fromEntries([msMono, bodyKit, stab, barkVoice, audioClip, drive, ring, crush, filter, chorus, echo, gatedReverb].map(m => [m.type, m]));
