// Shared DSP building blocks. One instance per engine (per sample rate).
export function makeDSP(sr){
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(Math.max(1e-6, t)*sr));
  const mtof = m => 440*Math.pow(2, (m - 69)/12);
  // polyBLEP residual for band-limited saw/pulse edges
  const blep = (t, dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  // seeded noise in [-1, 1)
  const makeRnd = (seed = 1) => () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  // topology-preserving-transform state-variable filter
  function SVF(){
    let a=0, b=0, g=0, k=1, a1=0, a2=0, a3=0;
    const o = { lp:0, bp:0, hp:0,
      set(fc, q){ g = Math.tan(PI*Math.min(Math.max(fc, 10), sr*0.45)/sr); k = 1/q; a1 = 1/(1 + g*(g + k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x - b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1 - a; b = 2*v2 - b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  // one shared noise source; a rack can choose its seed so renders repeat exactly
  let state = 242;
  const rnd = () => { state = (state*1664525 + 1013904223) >>> 0; return state/2147483648 - 1; };
  return { sr, PI, TAU, tc, mtof, blep, makeRnd, rnd, reseed: v => { state = v >>> 0; }, SVF };
}
