// Master: while held (msg {t:'hold', on}), the whole mix winds down like a tape machine losing power.
export default { type:'tape-stop', create(D, P){
  const { sr } = D, N = Math.ceil(sr*6), bl = new Float32Array(N), br = new Float32Array(N);
  let w = 0, r = 0, speed = 1, on = false, inc = 0;
  return {
    sync(){ inc = 1/((0.25 + P('speed', .4)*1.5)*sr); },
    msg(m){ if (m.t === 'hold'){ on = !!m.on; if (!on) speed = 1; } },
    process(s){
      bl[w] = s.l; br[w] = s.r;
      if (on){ speed = Math.max(0, speed - inc); r += speed*speed; if (r >= N) r -= N; const j = r | 0, j2 = j + 1 >= N ? 0 : j + 1, f = r - j, g = speed > 0.01 ? 1 : 0;
        s.l = (bl[j]*(1 - f) + bl[j2]*f)*g; s.r = (br[j]*(1 - f) + br[j2]*f)*g; }
      else r = w;
      if (++w >= N) w = 0;
    }
  };
}};
