// Master: a worn VHS / cassette — wow and flutter, saturation, hiss, and a closing top end.
const vhs = { type:'vhs', create(D, P){
  const { sr, TAU, SVF, rnd } = D, N = 4096, bl = new Float32Array(N), br = new Float32Array(N), al = SVF(), ar = SVF(), hf = SVF();
  let w = 0, wph = 0, fph = 0, wow = 0, wr = .5, sat = 0, hiss = 0, age = 0; hf.set(6000, 0.7);
  const tap = (b, d) => { let r = w - d; if (r < 0) r += N; const i = r | 0, i2 = (i + 1) & (N - 1); return b[i] + (b[i2] - b[i])*(r - i); };
  return {
    sync(){ wow = P('wow', .25); wr = P('wowhz', .5); sat = P('sat', .3); hiss = P('hiss', .2); age = P('age', .25); const c = 18000*Math.pow(2, -age*2.8); al.set(c, 0.7); ar.set(c, 0.7); },
    process(s){
      let L = s.l, R = s.r; bl[w] = L; br[w] = R;
      if (wow > 0.005){ wph += wr/sr; if (wph >= 1) wph -= 1; fph += 6.5/sr; if (fph >= 1) fph -= 1;
        const d = 0.006*sr + wow*(0.0028*sr*Math.sin(TAU*wph) + 0.00035*sr*Math.sin(TAU*fph)) + 0.0032*sr*wow; L = tap(bl, d); R = tap(br, d); }
      w = (w + 1) & (N - 1);
      if (sat > 0.005){ const k = 1 + sat*2.5; L = Math.tanh(L*k)/(1 + sat*0.9); R = Math.tanh(R*k)/(1 + sat*0.9); }
      if (hiss > 0.005){ hf.run(rnd()); L += hf.hp*hiss*0.03; R += hf.hp*hiss*0.03*(0.8 + 0.2*(rnd()*0.5 + 0.5)); }
      if (age > 0.005){ al.run(L); ar.run(R); L = al.lp; R = ar.lp; }
      s.l = L; s.r = R;
    }
  };
}};
export default vhs;
// The same machine as a cassette deck (the Dungeon Rack’s), with its own name and a slightly faster wow.
export const cassette = { type:'cassette', create:vhs.create };
