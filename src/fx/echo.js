// Ping-pong tape echo with darkening repeats. Time is in sixteenth steps.
// (max: buffer length in seconds, 2.5 unless a rack says otherwise.) Adds the echo to the bus and leaves it on s.el / s.er for a following reverb to feed on.
export default { type:'echo', create(D, P, io){
  const { sr } = D, N = Math.ceil(sr*P('max', 2.5)), bl = new Float32Array(N), br = new Float32Array(N), tl = D.SVF(), tr = D.SVF();
  let w = 0, len = 1, fb = 0, lvl = 0;
  return {
    sync(){ lvl = P('level', .35); fb = P('fb', .4)*0.88; len = Math.min(N - 2, Math.round(P('time', 3)*io.stepLen()));
      const t = P('tbase', 600)*Math.pow(2, P('tone', .5)*5); tl.set(t, 0.7); tr.set(t, 0.7); },
    process(s){
      let r = w - len; if (r < 0) r += N;
      const el = bl[r], er = br[r]; tl.run(el); tr.run(er);
      bl[w] = s.l + tr.lp*fb; br[w] = s.r + tl.lp*fb; if (++w >= N) w = 0;
      s.el = el*lvl; s.er = er*lvl; s.l += s.el; s.r += s.er;
    }
  };
}};
