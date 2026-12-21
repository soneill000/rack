// Three-band filter bank: low, mid and high levels around a movable centre. At 0.5 each band passes unchanged; 0 mutes it, 1 doubles it.
export default { type:'filter-bank', create(D, P){
  const lo = [D.SVF(), D.SVF()], hi = [D.SVF(), D.SVF()]; let on = false, gl = 1, gm = 1, gh = 1;
  return {
    sync(){ const a = P('low', .5), b = P('mid', .5), c = P('high', .5);
      on = Math.abs(a - .5) > .005 || Math.abs(b - .5) > .005 || Math.abs(c - .5) > .005;
      gl = a*2; gm = b*2; gh = c*2;
      const mid = 200*Math.pow(2, P('freq', .5)*5), q = .7;
      for (const f of lo) f.set(mid*.4, q); for (const f of hi) f.set(mid*2.5, q); },
    process(s){ if (!on) return;
      lo[0].run(s.l); hi[0].run(s.l); s.l = lo[0].lp*gl + (s.l - lo[0].lp - hi[0].hp)*gm + hi[0].hp*gh;
      lo[1].run(s.r); hi[1].run(s.r); s.r = lo[1].lp*gl + (s.r - lo[1].lp - hi[1].hp)*gm + hi[1].hp*gh; }
  };
}};
