// The cheap-keyboard voice bank shared by Home keys and Home pad: model names, the settings each starts from, voicings and chords.
export const INST = ['Choir','Strings','Organ','Flute','Brass','Synth lead','Harpsichord','Celesta','Synth pad','Cheap keyboard'];
export const IPRE = [ { att:.5, rel:.55, tone:.25, vib:.35, det:.45, glide:0 }, { att:.55, rel:.5, tone:.4, vib:.25, det:.5, glide:0 }, { att:.05, rel:.15, tone:.5, vib:.35, det:0, glide:0 },
  { att:.2, rel:.3, tone:.5, vib:.4, det:.4, glide:.05 }, { att:.25, rel:.3, tone:.55, vib:.3, det:0, glide:0 }, { att:.05, rel:.25, tone:.5, vib:.3, det:.5, glide:.15 },
  { att:0, rel:.2, tone:.6, vib:0, det:0, glide:0 }, { att:0, rel:.3, tone:.6, vib:0, det:0, glide:0 }, { att:.6, rel:.6, tone:.4, vib:.1, det:.5, glide:0 }, { att:.02, rel:.15, tone:.3, vib:.2, det:0, glide:0 } ];
export const instSet = i => ({ inst:i, ...IPRE[i] });
// Keys voicings: a single note becomes a shape
export const SHN = ['Single','Octave','Fifth','Power','Minor','Major','Sus4','Minor 7'];
export const SHAPES = [[0],[0,12],[0,7],[0,7,12],[0,3,7],[0,4,7],[0,5,7],[0,3,7,10]];
// Pad chord qualities
export const QN = ['Major','Minor','7','Minor 7','Sus2','Sus4','Power (5)','Major 7','Diminished','Minor add9'];
export const QS = ['','m','7','m7','sus2','sus4','5','maj7','dim','m9'];
export const QI = [[0,4,7],[0,3,7],[0,4,7,10],[0,3,7,10],[0,2,7],[0,5,7],[0,7],[0,4,7,11],[0,3,6],[0,3,7,14]];
