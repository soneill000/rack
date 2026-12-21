// Slow stereo ensemble chorus (the Dungeon Rack's): two taps around 11 ms, swept ±3 ms at 0.45 Hz a quarter-cycle apart.
export default { type:'ensemble', create(D, P){
  const { TAU, PI, sr } = D, N = 4096, bl = new Float32Array(N), br = new Float32Array(N);
  let w = 0, ph = 0, amt = 0;
  const tap = (b, d) => { let r = w - d; if (r < 0) r += N; const i = r | 0, i2 = (i + 1) & (N - 1); return b[i] + (b[i2] - b[i])*(r - i); };
  return {
    sync(){ amt = P('amount', .2); },
    process(s){
      bl[w] = s.l; br[w] = s.r;
      if (amt > 0.005){ ph += 0.45/sr; if (ph >= 1) ph -= 1; const b = 0.011*sr, dd = 0.003*sr;
        const wl = tap(bl, b + dd*Math.sin(TAU*ph)), wr = tap(br, b + dd*Math.sin(TAU*ph + PI/2));
        s.l = s.l*(1 - amt*0.4) + wl*amt*0.8; s.r = s.r*(1 - amt*0.4) + wr*amt*0.8; }
      w = (w + 1) & (N - 1);
    }
  };
}};
