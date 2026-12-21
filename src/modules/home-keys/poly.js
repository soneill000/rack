// Six-voice cheap-keyboard synth (the Dungeon Rack's Keys and Pad): choir, strings, organ, flute, brass, synth lead,
// harpsichord (Karplus-Strong), celesta (modal), synth pad, cheap keyboard; with a sample-and-hold "Cheapness" crush.
export function makePoly(D, P){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const Q = P;
  // Karplus-Strong string for the harpsichord
  const KSN = 4096, KM = KSN - 1, scratch = new Float32Array(KSN);
  function KS(){
    const b = new Float32Array(KSN); let w = 0, Dl = 100, g = .996, damp = .3, lp = 0, act = 0;
    return {
      pluck(f, amp, bright, t60, pos){
        damp = 0.04 + (1 - bright)*0.6; Dl = Math.min(KSN - 4, Math.max(2, sr/f - damp/(1 - damp))); g = Math.pow(10, -3/(t60*f));
        const N = Math.ceil(Dl), Pp = Math.max(1, Math.round(N*pos)), a = 0.12 + bright*0.85; let s = 0;
        for (let k=0; k<N; k++){ s += (rnd() - s)*a; scratch[k] = s; } for (let k=N-1; k>=Pp; k--) scratch[k] -= scratch[k-Pp];
        for (let k=0; k<N; k++){ const j = (w - N + k + KSN) & KM; b[j] = b[j]*0.2 + scratch[k]*amp; } act = t60*sr*1.3; },
      tick(){ if (act <= 0) return 0; act--; let r = w - Dl; if (r < 0) r += KSN; const i = r | 0, fr = r - i; const x = b[i & KM]*(1 - fr) + b[(i+1) & KM]*fr;
        lp = x*(1 - damp) + lp*damp; const y = lp*g; b[w] = y; w = (w + 1) & KM; return y; }
    };
  }
  const VOW = [[730,1090,2440],[570,840,2410],[300,870,2240]];   // a, o, u
  const V = [0,1,2,3,4,5].map(() => ({ f:0, ft:0, on:false, amp:0, t:0, ph:new Float64Array(5), fl:SVF(), fm:[SVF(),SVF(),SVF()], ks:KS(), ks2:KS(),
    mc:new Float64Array(4), mr:new Float64Array(4), y1:new Float64Array(4), y2:new Float64Array(4), mlive:0 }));
  let model = 0, atk = .01, rel = .999, tone = .5, vib = .3, det = .4, glc = 1, bits = 0, cnt = 0, vph = 0, tph = 0, hv = 0, hcnt = 0;
  const GN = [0.6,1.5,1.6,1.1,1.2,1.3,1,1,1.1,1.6];
  function strike(v){
    if (model === 6){ v.ks.pluck(v.f, .7, .85, 2.2, .08); v.ks2.pluck(v.f*2, .35, .9, 1.4, .1); return; }
    if (model === 7){ const R = [1,2,3.01,4.02], A = [1,.2,.06,.03], Dk = [1.8,.7,.35,.2]; for (let k=0; k<4; k++){ const w = TAU*v.f*R[k]/sr; if (v.f*R[k] > sr*.42){ v.mc[k] = 0; v.mr[k] = 0; v.y1[k] = v.y2[k] = 0; continue; }
      const rr = Math.exp(-6.9078/(Dk[k]*(0.5 + tone)*sr)), a = A[k]*0.5; v.mc[k] = 2*rr*Math.cos(w); v.mr[k] = rr*rr; v.y1[k] = 0; v.y2[k] = -a*Math.sin(w)/rr; } v.mlive = 3*sr; }
  }
  return {
    sync(){ model = Q('inst',0); atk = 1/((0.003 + Math.pow(Q('att',.3),2)*2)*sr); rel = tc(0.02 + Math.pow(Q('rel',.4),2)*3);
      tone = Q('tone',.5); vib = Q('vib',.3); det = Q('det',.4); bits = Q('bits',0);
      const gl = Q('glide',0); glc = gl < .02 ? 1 : 1 - tc(0.003 + gl*gl*0.3); },
    play(notes){ notes = notes.slice(0, 6);
      V.forEach((v,i) => { if (i < notes.length){ const f = mtof(notes[i]); v.ft = f; if (glc === 1 || !v.on || v.amp < .05){ v.f = f; v.t = 0; } else v.t = Math.min(v.t, 0.05); v.on = true; strike(v); } else v.on = false; }); },
    off(){ for (const v of V) v.on = false; },
    tick(){
      vph += 5.3/sr; if (vph >= 1) vph -= 1; tph += 6.2/sr; if (tph >= 1) tph -= 1;
      const upd = (cnt++ & 15) === 0, vs = Math.sin(TAU*vph); let o = 0;
      for (const v of V){
        if (model === 6){ o += (v.ks.tick() + v.ks2.tick())*3.2; continue; }
        if (model === 7){ if (v.mlive > 0){ v.mlive--; for (let k=0; k<4; k++){ const y = v.mc[k]*v.y1[k] - v.mr[k]*v.y2[k]; v.y2[k] = v.y1[k]; v.y1[k] = y; o += y*2.4; } } continue; }
        v.amp = v.on ? Math.min(1, v.amp + atk) : v.amp*rel; if (v.amp < 1e-5){ v.amp = 0; continue; }
        v.f += (v.ft - v.f)*glc; v.t += 1/sr;
        const vd = 1 + vib*0.007*vs*Math.min(1, Math.max(0, (v.t - 0.15)/0.4)), f = v.f*vd;
        let x = 0;
        if (model === 0 || model === 1){
          const Dt = [-det*0.007, 0, det*0.007];
          for (let k=0; k<3; k++){ const d = f*(1 + Dt[k])/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; x += 2*v.ph[k] - 1 - blep(v.ph[k], d); }
          x /= 3;
          if (model === 0){ if (upd){ const vw = tone < .5 ? VOW[0].map((a,j) => a + (VOW[1][j] - a)*tone*2) : VOW[1].map((a,j) => a + (VOW[2][j] - a)*(tone - .5)*2); for (let j=0; j<3; j++) v.fm[j].set(vw[j], [8,10,12][j]); }
            x += rnd()*0.08; let y = 0; for (let j=0; j<3; j++){ v.fm[j].run(x); y += v.fm[j].bp*[1,.6,.3][j]; } x = y*1.4; }
          else { if (upd) v.fl.set(500 + tone*5000, 0.7); v.fl.run(x); x = v.fl.lp; }
        } else if (model === 2){
          const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; const a = TAU*v.ph[0];
          x = Math.sin(a)*0.8 + Math.sin(2*a)*0.55 + Math.sin(3*a)*0.25*tone*2 + Math.sin(4*a)*0.3*tone + Math.sin(6*a)*0.15*tone + Math.sin(0.5*a)*0.4*(1 - tone);
          x *= (1 - vib*0.25*(0.5 + 0.5*Math.sin(TAU*tph)))*0.45;
        } else if (model === 3){
          const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; const a = TAU*v.ph[0];
          if (upd) v.fl.set(v.f*2, 3); const nz = rnd(); v.fl.run(nz);
          x = (Math.sin(a) + 0.08*(0.5 + tone)*Math.sin(2*a) + v.fl.bp*0.15*(0.4 + det) + nz*0.3*Math.exp(-v.t/0.03))*0.7;
        } else if (model === 4){
          const sc = 1 - 0.03*Math.exp(-v.t/0.035), d = f*sc/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; const s = 2*v.ph[0] - 1 - blep(v.ph[0], d);
          if (upd) v.fl.set(v.f*(1.3 + 8*Math.pow(v.amp, 1.6)*(0.3 + tone)), 0.8); v.fl.run(s); x = Math.tanh(v.fl.lp*1.4)*0.8;
        } else if (model === 5){
          const d1 = f*(1 - det*0.005)/sr, d2 = f*(1 + det*0.005)/sr, d3 = f*0.5/sr;
          v.ph[0] += d1; v.ph[1] += d2; v.ph[2] += d3; for (let k=0; k<3; k++) if (v.ph[k] >= 1) v.ph[k] -= 1;
          x = (2*v.ph[0] - 1 - blep(v.ph[0], d1)) + (2*v.ph[1] - 1 - blep(v.ph[1], d2)) + (v.ph[2] < .5 ? .5 : -.5);
          const fe = Math.exp(-v.t/0.25);
          if (upd) v.fl.set(Math.min(sr*.4, 300 + tone*5000 + fe*3000*tone), 1.4); v.fl.run(x*0.4); x = v.fl.lp*1.2;
        } else if (model === 8){
          const pw = 0.5 + 0.3*Math.sin(TAU*tph*0.11 + v.f*0.01), d1 = f/sr, d2 = f*(1 + det*0.006)/sr;
          v.ph[0] += d1; v.ph[1] += d2; for (let k=0; k<2; k++) if (v.ph[k] >= 1) v.ph[k] -= 1;
          x = (v.ph[0] < pw ? 1 : -1) + (v.ph[1] < 1 - pw ? 1 : -1);
          if (upd) v.fl.set(300 + tone*3500, 0.8); v.fl.run(x*0.35); x = v.fl.lp*1.2;
        } else {
          const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1;
          x = (v.ph[0] < 0.25 + tone*0.25 ? 1 : -1)*0.4*(0.5 + 0.5*Math.exp(-v.t/0.4));
        }
        o += x*v.amp*GN[model];
      }
      o *= 0.42;
      if (bits > 0.01){ const hr = 1 + Math.floor(bits*bits*7); if (++hcnt >= hr){ hcnt = 0; const q = Math.pow(2, 14 - bits*8); hv = Math.round(o*q)/q; } o = hv; }
      return o;
    }
  };
}
