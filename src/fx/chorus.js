// Stereo chorus: two modulated taps a quarter-cycle apart.
export default { type:'chorus', create(D, P){
  const { TAU, PI, sr } = D, N = 4096, bl = new Float32Array(N), br = new Float32Array(N);
  let w = 0, ph = 0, amt = 0, inc = 0; const base = 0.012*sr, dep = 0.0035*sr;
  const tap = (b, d) => { let r = w - d; if (r < 0) r += N; const i = r | 0, i2 = (i + 1) & (N - 1); return b[i] + (b[i2] - b[i])*(r - i); };
  return {
    sync(){ amt = P('amount', 0); inc = TAU*(0.15 + P('rate', .35)*1.6)/sr; },
    process(s){
      bl[w] = s.l; br[w] = s.r;
      if (amt > 0.005){ ph += inc; if (ph > TAU) ph -= TAU;
        const wl = tap(bl, base + dep*Math.sin(ph)), wr = tap(br, base + dep*Math.sin(ph + PI/2));
        s.l = s.l*(1 - amt*0.4) + wl*amt*0.8; s.r = s.r*(1 - amt*0.4) + wr*amt*0.8; }
      w = (w + 1) & (N - 1);
    }
  };
}};
