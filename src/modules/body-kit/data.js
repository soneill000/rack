// Kit models: names, lane labels per model, and each model's tuning.
export const KITS = ['Body · analog','Digital · early sampled','Rhythm box · preset','Industrial','Darkwave · club'];
export const LANESK = [
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Metal'],
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Cowbell'],
  ['Kick','Snare','Clave','Bongo','Hat','Cymbal','Cowbell'],
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Anvil'],
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Ride'] ];
export const KITP = [
  { 'kick':.4, 'punch':.6, 'snare':.45, 'snap':.6, 'tom':.45, 'hat':.5, 'metal':.45, 'decay':.45, 'grit':.3 },
  { 'kick':.45, 'punch':.5, 'snare':.55, 'snap':.75, 'tom':.5, 'hat':.6, 'metal':.5, 'decay':.35, 'grit':.15 },
  { 'kick':.35, 'punch':.4, 'snare':.6, 'snap':.35, 'tom':.5, 'hat':.7, 'metal':.55, 'decay':.4, 'grit':0 },
  { 'kick':.3, 'punch':.75, 'snare':.35, 'snap':.8, 'tom':.3, 'hat':.4, 'metal':.35, 'decay':.55, 'grit':.45 },
  { 'kick':.4, 'punch':.55, 'snare':.5, 'snap':.7, 'tom':.45, 'hat':.55, 'metal':.6, 'decay':.55, 'grit':.1 } ];
