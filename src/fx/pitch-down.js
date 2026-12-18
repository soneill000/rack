// Screw: pitch the send down with two crossfaded read heads, mixed under the dry send.
export default { type:'pitch-down', create(D, P){
  const { sr, PI } = D, SW = Math.round(0.07*sr), N = SW*2 + 4, bl = new Float32Array(N), br = new Float32Array(N);
  let w = 0, ph = 0, amt = 0, inc = 0;
  const tap = (b, d) => { let r = w - d; while (r < 0) r += N; const i = r | 0, i2 = i + 1 >= N ? 0 : i + 1; return b[i] + (b[i2] - b[i])*(r - i); };
  return {
    sync(){ amt = P('amount', 0); inc = (1 - Math.pow(2, P('semi', -12)/12))/SW; },
    process(s){
      bl[w] = s.l; br[w] = s.r;
      if (amt > 0.005){ ph += inc; if (ph >= 1) ph -= 1; if (ph < 0) ph += 1; const p2 = (ph + 0.5) % 1, w1 = Math.sin(PI*ph), w2 = Math.sin(PI*p2);
        const d1 = 2 + ph*SW, d2 = 2 + p2*SW, ol = tap(bl, d1)*w1 + tap(bl, d2)*w2, or = tap(br, d1)*w1 + tap(br, d2)*w2;
        s.l = s.l*(1 - amt) + ol*amt; s.r = s.r*(1 - amt) + or*amt; }
      if (++w >= N) w = 0;
    }
  };
}};
