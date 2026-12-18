// The six-voice synth: model names and the settings each model starts from.
export const INST = ['Supersaw','Choir','Glass bell','Organ','Strings','PWM pad','Hoover','Saw lead','Whistle','Music box'];
export const IPRE = [ { att:.35, rel:.5, tone:.45, vib:.15, det:.5, glide:0 }, { att:.5, rel:.55, tone:.3, vib:.35, det:.45, glide:0 }, { att:.02, rel:.45, tone:.5, vib:.1, det:0, glide:0 },
  { att:.05, rel:.2, tone:.5, vib:.35, det:0, glide:0 }, { att:.55, rel:.5, tone:.4, vib:.25, det:.5, glide:0 }, { att:.55, rel:.6, tone:.4, vib:.1, det:.5, glide:0 },
  { att:.05, rel:.3, tone:.55, vib:.1, det:.6, glide:.15 }, { att:.03, rel:.25, tone:.5, vib:.3, det:.5, glide:.2 }, { att:.12, rel:.35, tone:.5, vib:.5, det:.3, glide:.25 }, { att:0, rel:.3, tone:.6, vib:0, det:0, glide:0 } ];
export const QN = ['Major','Minor','7','Minor 7','Sus2','Sus4','Power (5)','Major 7','Diminished','Minor add9','Phrygian (♭2)'];
export const QS = ['','m','7','m7','sus2','sus4','5','maj7','dim','m9','♭2'];
