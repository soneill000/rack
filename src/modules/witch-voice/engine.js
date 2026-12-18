// Formant voice: wail, moan, chant, whisper, scream, cry. Pattern { n:[16] midi | 0 rest | -1 hold }.
export default { type:'witch-voice', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const urnd = () => rnd()*0.5 + 0.5;
  const stepLen = io.stepLen;
  const VOW = [[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]];
  function Voice(){
    let f = 220, ft = 220, gate = false, env = 0, t = 0, p1 = 0, p2 = 0, p3 = 0, vph = 0, jit = 0, cnt = 0, glc = .01;
    const fl = [SVF(),SVF(),SVF()], src = SVF(), F = [700,1100,2400];
    let mode = 0, oct = 0, vow = 0, shift = 1, breath = .2, drv = .2, layer = 0, vib = .5;
    return {
      sync(){ mode = P('mode',0); oct = P('oct',0); vow = P('vowel',0); shift = Math.pow(2, (P('form',.5) - .5)*1.1); breath = P('breath',.2); drv = P('drive',.2); layer = P('layer',.3); vib = P('vib',.5);
        const gl = P('glide',.3); glc = 1 - tc(0.004 + gl*gl*0.3); src.set(2200, .7); },
      on(m, leg){ ft = mtof(m + oct*12); if (!leg || env < .02){ f = ft; t = 0; } gate = true; },
      off(){ gate = false; },
      tick(){
        if (!gate && env < 1e-5){ env = 0; return 0; }
        const atk = mode === 0 || mode === 1 ? 0.0004 : mode === 3 ? 0.0008 : 0.0015;
        env += ((gate ? 1 : 0) - env)*(gate ? atk : 0.00018);
        t += 1/sr; f += (ft - f)*glc;
        vph += (mode === 1 ? 4 : mode === 5 ? 6.5 : 5.4)/sr; if (vph >= 1) vph -= 1;
        if ((cnt & 63) === 0) jit += (rnd()*0.5 - jit)*0.4;
        let bend = 0;
        if (mode === 0) bend = -2*Math.exp(-t/0.12) + 0.6*Math.sin(Math.min(1, t/2)*PI)*0.5;
        else if (mode === 1) bend = 1 - Math.min(4, t*3.2);
        else if (mode === 4) bend = jit*1.5 + 1.5*Math.exp(-t/0.08);
        else if (mode === 5) bend = (Math.sin(TAU*vph) > 0.6 ? 0.8 : 0) - Math.min(2, t*1.2);
        const vd = vib*(mode === 0 ? 0.03 : mode === 1 ? 0.012 : mode === 2 ? 0.005 : mode === 5 ? 0.02 : 0.008)*Math.sin(TAU*vph)*Math.min(1, t/0.25);
        const fv = f*Math.pow(2, bend/12)*(1 + vd), d1 = fv/sr, d2 = fv*1.007/sr, d3 = fv*0.5/sr;
        p1 += d1; if (p1 >= 1) p1 -= 1; p2 += d2; if (p2 >= 1) p2 -= 1; p3 += d3; if (p3 >= 1) p3 -= 1;
        const nz = rnd();
        let x = 2*p1 - 1 - blep(p1,d1);
        if (mode === 2) x = (x + (2*p2 - 1 - blep(p2,d2)))*0.6;
        x += layer*(2*p3 - 1 - blep(p3,d3))*0.8;
        src.run(x); x = src.lp;
        const br = mode === 3 ? 1 : mode === 4 ? Math.max(.45, breath) : breath;
        x = x*(1 - br) + nz*br*1.3;
        if ((cnt++ & 31) === 0){
          let k = Math.min(1, t/(mode === 1 ? 1.4 : 0.9)); k = k*k*(3 - 2*k);
          const A = VOW[vow], B = mode === 0 ? VOW[3] : mode === 1 ? VOW[4] : mode === 5 ? VOW[0] : mode === 3 ? VOW[1] : VOW[vow];
          const sc = shift*(mode === 4 ? 1.25 : 1);
          for (let j=0; j<3; j++){ F[j] = (A[j] + (B[j] - A[j])*k)*sc; fl[j].set(F[j], mode === 4 ? [4,5,6][j] : [9,11,13][j]); } }
        let y = 0; for (let j=0; j<3; j++){ fl[j].run(x); y += fl[j].bp*[1,.65,.4][j]; }
        let a = env;
        if (mode === 5) a *= 0.55 + 0.45*Math.max(0, Math.sin(TAU*vph*1.0));
        const dd = mode === 4 ? Math.max(drv, .6) : drv;
        y = Math.tanh(y*(1.2 + dd*10))/(1 + dd*2);
        return y*a*0.85;
      }
    };
  }

  const v = Voice(); let aud = 0;
  return {
    sync: v.sync,
    step(q, st){ const n = q.n[st]; if (n > 0) v.on(n, q.n[(st + 15) & 15] !== 0); else if (n === 0) v.off(); },
    tick(){ if (aud > 0 && !io.playing() && --aud <= 0) v.off(); return v.tick(); },
    msg(m){ if (m.t === 'note'){ v.on(m.midi, false); aud = sr*0.9; } },
    stop(){ v.off(); }, clear(){ v.off(); }
  };
}};
