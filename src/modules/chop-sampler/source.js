// Short haunted phrases for the sampler, rendered at the current tempo and key (two bars, in minor).
export function genSource(kind, key, bpm, sr){
  const bars = 2, N = Math.round(bars*16*15/bpm*sr), out = new Float32Array(N), TAU = 2*Math.PI;
  const mtof = m => 440*Math.pow(2,(m-69)/12), stepS = 15/bpm;
  let s = 99 + kind*7 + key; const r = () => { s = (s*16807) % 2147483647; return s/2147483647; };
  const prog = [[0,3,7],[-4,0,3],[-7,-4,0],[-5,-2,2]];   // i, VI, iv, v (minor)
  const add = (t0, dur, f, amp, fn) => { const a = Math.floor(t0*sr), n = Math.floor(dur*sr); for (let i=0; i<n && a+i<N; i++) out[a+i] += fn(i/sr, f, dur)*amp; };
  if (kind === 0){ // ghost choir: formant-ish 'ah' chords, slow swell
    prog.forEach((ch, ci) => ch.forEach((iv, k) => add(ci*8*stepS, 8*stepS + 0.25, mtof(57 + key + iv + (k === 0 ? -12 : 0)), 0.18, (t, f, d) => {
      const e = Math.min(1, t/0.35)*Math.min(1, (d - t)/0.3); let x = 0; for (let h=1; h<24; h++){ const fh = f*h*(1 + 0.004*Math.sin(t*5.2 + k)); if (fh > 9000) break;
        const g = Math.exp(-Math.pow((fh - 730)/220, 2)) + 0.6*Math.exp(-Math.pow((fh - 1090)/260, 2)) + 0.3*Math.exp(-Math.pow((fh - 2440)/400, 2)) + 0.05/h; x += Math.sin(TAU*fh*t)*g; } return x*e; })));
  } else if (kind === 1){ // music box arpeggio
    for (let i=0; i<32; i++){ const ch = prog[Math.floor(i/8)], m = 72 + key + ch[i % 3] + (i % 6 === 5 ? 12 : 0); add(i*stepS, 1.4, mtof(m), 0.32, (t, f) => (Math.sin(TAU*f*t) + 0.25*Math.sin(TAU*f*3.92*t)*Math.exp(-t*6))*Math.exp(-t*2.6)); }
  } else if (kind === 2){ // church organ hymn
    prog.forEach((ch, ci) => ch.concat([ch[0] - 12]).forEach(iv => add(ci*8*stepS, 8*stepS, mtof(60 + key + iv), 0.16, (t, f, d) => { const e = Math.min(1, t/0.05)*Math.min(1, (d - t)/0.05);
      return (Math.sin(TAU*f*t) + 0.5*Math.sin(TAU*2*f*t) + 0.25*Math.sin(TAU*3*f*t) + 0.2*Math.sin(TAU*4*f*t))*e*(1 - 0.15*Math.sin(TAU*6*t)); })));
  } else { // detuned saw arpeggio
    for (let i=0; i<32; i++){ const ch = prog[Math.floor(i/8)], m = 64 + key + ch[(i*2) % 3] + (i % 4 === 3 ? 12 : 0); add(i*stepS, stepS*0.9, mtof(m), 0.2, (t, f, d) => {
      let x = 0; for (const dt of [-0.008, 0, 0.007]){ const ph = (f*(1 + dt)*t) % 1; x += 2*ph - 1; } return x*Math.exp(-t*7)*Math.min(1, (d - t)/0.01); }); }
  }
  // haze: lowpass and normalise
  let lp = 0, pk = 0; for (let i=0; i<N; i++){ lp += (out[i] - lp)*0.35; out[i] = lp; pk = Math.max(pk, Math.abs(lp)); }
  if (pk > 0) for (let i=0; i<N; i++) out[i] *= 0.8/pk;
  for (let i=0; i<256; i++){ const g = i/256; out[i] *= g; out[N-1-i] *= g; }
  return out;
}

