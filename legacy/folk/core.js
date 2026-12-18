//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(t*sr));
  const mtof = m => 440*Math.pow(2,(m-69)/12);
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  let seed = 93; const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  const urnd = () => rnd()*0.5 + 0.5;
  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(Math.max(fc,10),sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  let bpm = 90;
  const stepLen = () => sr*15/bpm;

  // ---------- Karplus-Strong string: plucked, picked, hammered ----------
  const KSN = 4096, KM = KSN - 1, scratch = new Float32Array(KSN);
  function KS(){
    const b = new Float32Array(KSN); let w = 0, D = 100, g = .996, damp = .3, lp = 0, act = 0;
    return {
      pluck(f, amp, bright, t60, pos, keep){
        damp = 0.04 + (1 - bright)*0.6;
        D = Math.min(KSN - 4, Math.max(2, sr/f - damp/(1 - damp)));
        g = Math.pow(10, -3/(Math.max(0.02, t60)*f));
        const N = Math.ceil(D), Pp = Math.max(1, Math.round(N*pos)), a = 0.12 + bright*0.85;
        let s = 0; for (let k=0; k<N; k++){ s += (rnd() - s)*a; scratch[k] = s; }
        for (let k=N-1; k>=Pp; k--) scratch[k] -= scratch[k-Pp];
        for (let k=0; k<N; k++){ const j = (w - N + k + KSN) & KM; b[j] = b[j]*keep + scratch[k]*amp; }
        act = Math.min(1e9, t60*sr*1.3);
      },
      damp(x){ g *= x; act = Math.min(act, sr*1.5); },
      tick(){
        if (act <= 0) return 0; act--;
        let r = w - D; if (r < 0) r += KSN; const i = r | 0, fr = r - i;
        const x = b[i & KM]*(1 - fr) + b[(i+1) & KM]*fr;
        lp = x*(1 - damp) + lp*damp; const y = lp*g; b[w] = y; w = (w + 1) & KM; return y;
      }
    };
  }

  // ---------- Guitar: six strings (plus optional octave courses), strums, bass notes, fingerpicking ----------
  const TUNE = [40,45,50,55,59,64];
  const QI = [[0,4,7],[0,3,7],[0,4,7,10],[0,3,7,10],[0,2,7],[0,5,7],[0,7],[0,4,7,11],[0,3,6]];
  function voicing(pc, q, capo){
    const set = (QI[q] || QI[0]).map(i => (pc + i) % 12), out = []; let root = false;
    for (let s=0; s<6; s++){ const open = TUNE[s] + capo; let note = -1;
      for (let fr=0; fr<=4; fr++){ const m = open + fr; if (set.includes(m % 12)){ if (!root && m % 12 !== pc) continue; note = m; break; } }
      if (note >= 0 && note % 12 === pc) root = true;
      out.push(note); }
    return out;
  }
  const PICK = [0,1,2,3,2,1];
  function Guitar(){
    const S = [0,1,2,3,4,5].map(() => KS()), O = [0,1,2,3,4,5].map(() => KS());
    const pend = []; let pickI = 0;
    const bA = SVF(), bB = SVF(), bC = SVF();
    let nylon = 0, bright = .5, t60 = 2, body = .5, speed = .01, capo = 0, twelve = 0;
    function fire(e){
      const s = e[1], m = e[2], vel = e[3];
      if (e[4] === 1){ S[s].pluck(mtof(m), vel*0.55, 0.15, 0.05, 0.2, 0); return; }
      S[s].pluck(mtof(m), vel, bright, t60*(1 - s*0.05), nylon ? 0.18 : 0.12, 0.2);
      if (twelve > 0.02) O[s].pluck(mtof(m + (s < 4 ? 12 : 0))*1.0025, vel*0.75, Math.min(1, bright + 0.15), t60*0.75, 0.1, 0.2);
    }
    return {
      sync(){ nylon = P('gt.type',0) > 0.5; bright = P('gt.bright',.55)*(nylon ? 0.62 : 1); t60 = (0.5 + Math.pow(P('gt.decay',.5),1.5)*7)*(nylon ? 0.7 : 1);
        body = P('gt.body',.5); speed = (0.003 + P('gt.speed',.35)*0.045)*sr; capo = P('gt.capo',0); twelve = P('gt.twelve',0);
        bA.set(nylon ? 98 : 108, 3); bB.set(nylon ? 200 : 225, 3.5); bC.set(nylon ? 390 : 470, 2.5); },
      strum(r, q, mode, vel){
        const v = r > 0 ? voicing(r-1, q, capo) : [-1,-1,-1,-1,-1,-1];
        if (mode === 3){ for (let s=0; s<6; s++){ S[s].damp(0.93); O[s].damp(0.93); pend.push([s*speed*0.3, s, v[s] > 0 ? v[s] : TUNE[s] + capo, vel, 1]); } return; }
        const voiced = []; for (let i=0; i<6; i++) if (v[i] > 0) voiced.push(i);
        if (!voiced.length) return;
        if (mode === 4){ pend.push([0, voiced[0], v[voiced[0]], vel, 0]); pickI = 0; return; }
        if (mode === 5){ const up = voiced.length > 1 ? voiced.slice(1) : voiced; const s = up[PICK[pickI % PICK.length] % up.length]; pickI++; pend.push([0, s, v[s], vel*0.85, 0]); return; }
        const order = mode === 2 ? [5,4,3,2,1,0] : [0,1,2,3,4,5]; let t = 0;
        for (const s of order){ if (v[s] < 0 || (mode === 2 && s < 2)) continue; pend.push([t, s, v[s], vel*(mode === 2 ? 0.68 : 1)*(0.85 + urnd()*0.15), 0]); t += speed*(0.8 + urnd()*0.4); }
      },
      tick(){
        for (let i=pend.length-1; i>=0; i--){ const e = pend[i]; if ((e[0] -= 1) <= 0){ fire(e); pend.splice(i,1); } }
        let o = 0; for (let s=0; s<6; s++){ o += S[s].tick(); if (twelve > 0.02) o += O[s].tick()*twelve; }
        bA.run(o); bB.run(o); bC.run(o);
        return (o*(1 - body*0.45) + (bA.bp*0.9 + bB.bp*0.7 + bC.bp*0.45)*body*1.3)*0.85;
      }
    };
  }

  // ---------- Melody: bowed cello / string section (mono, legato) or plucked harp, dulcimer, piano (poly) ----------
  function Melody(){
    let f = 110, ft = 110, gate = false, env = 0, vibT = 0, nph = 0; const ph = new Float64Array(6);
    const bf = [SVF(),SVF(),SVF(),SVF()], src = SVF();
    const PL = [0,1,2,3,4,5,6,7].map(() => ({ a:KS(), b:KS() })); let pi = 0;
    let model = 0, atk = .001, rel = .999, vib = .4, bright = .5, body = .5, oct = 0, glc = 1, relK = .4;
    return {
      sync(){ model = P('ml.inst',0); atk = 1/((0.005 + Math.pow(P('ml.att',.4),2)*1.6)*sr); relK = P('ml.rel',.4); rel = tc(0.02 + relK*relK*3);
        vib = P('ml.vib',.4); bright = P('ml.bright',.5); body = P('ml.body',.5); oct = P('ml.oct',0);
        const gl = P('ml.glide',.1); glc = gl < .02 ? 1 : 1 - tc(0.003 + gl*gl*0.3);
        const B = model === 0 ? [220,520,1150,2700] : [300,720,1650,3300];
        bf.forEach((x,i) => x.set(B[i], [4,5,5,4][i])); src.set(700 + bright*7000, 0.7); },
      on(m, leg){
        const fr = mtof(m);
        if (model < 2){ ft = fr; if (!leg || env < .01){ f = fr; vibT = 0; } gate = true; return; }
        const v = PL[pi]; pi = (pi + 1) % PL.length;
        const T = (model === 2 ? 3.4 : model === 3 ? 2.2 : 4.5)*(0.4 + relK*1.6);
        if (model === 2) v.a.pluck(fr, .8, 0.25 + bright*0.6, T, 0.3, 0.15);
        else if (model === 3){ v.a.pluck(fr, .55, .55 + bright*.45, T, .07, .15); v.b.pluck(fr*1.004, .55, .55 + bright*.45, T, .07, .15); }
        else { v.a.pluck(fr, .8, .2 + bright*.5, T, .12, .1); v.b.pluck(fr*1.0016, .45, .2 + bright*.5, T*0.8, .12, .1); }
        if (oct > 0.05){ const w = PL[pi]; pi = (pi + 1) % PL.length; w.a.pluck(fr*2, .5*oct, .5 + bright*.4, T*.7, .2, .15); }
      },
      off(){ gate = false; if (model === 4) PL.forEach(v => { v.a.damp(0.992); v.b.damp(0.992); }); },
      kill(){ gate = false; },
      tick(){
        let o = 0;
        if (model < 2){
          env = gate ? Math.min(1, env + atk) : env*rel;
          if (gate || env > 1e-5){
            f += (ft - f)*glc; vibT += 1/sr; nph += 5.3/sr; if (nph >= 1) nph -= 1;
            const vd = vib*0.007*Math.min(1, Math.max(0, (vibT - 0.18)/0.45)), fv = f*(1 + vd*Math.sin(TAU*nph));
            const DT = model === 0 ? [0, 0.0035] : [-0.009,-0.004,0,0.005,0.01]; let x = 0;
            for (let k=0; k<DT.length; k++){ const d = fv*(1 + DT[k])/sr; ph[k] += d; if (ph[k] >= 1) ph[k] -= 1; x += 2*ph[k] - 1 - blep(ph[k], d); }
            x /= DT.length;
            if (oct > 0.05){ const d = fv*(model === 0 ? 0.5 : 2)/sr; ph[5] += d; if (ph[5] >= 1) ph[5] -= 1; x += (2*ph[5] - 1 - blep(ph[5], d))*oct*0.5; }
            x += rnd()*0.05*(0.3 + bright);
            src.run(x); const s = src.lp; let y = 0; for (let i=0; i<4; i++){ bf[i].run(s); y += bf[i].bp*[1,.8,.6,.35][i]; }
            o += (s*(1 - body)*0.7 + y*body)*env*0.9;
          }
        }
        for (const v of PL) o += (v.a.tick() + v.b.tick())*1.4;
        return o*0.85;
      }
    };
  }

  // ---------- Bells: modal synthesis (damped resonators), plus wind chimes ----------
  const BI = [
    { r:[1,2.76,5.40,8.93], a:[1,.35,.15,.06], d:[1.6,.6,.3,.15] },                       // glockenspiel
    { r:[1,2,3,4.15,5.43], a:[.3,.7,1,.6,.35], d:[7,5.5,4.5,3,2], div:2 },                 // tubular chimes
    { r:[.5,1,1.19,1.5,2,2.5,2.66], a:[.55,.8,.7,.45,1,.35,.25], d:[10,8,7,6,4.5,3.5,3], div:2 }, // church bell
    { r:[1,3,5.04,6.9], a:[1,.45,.18,.08], d:[3,1.4,.8,.5] },                              // handbell
    { r:[1,3.92,9.5,15.2], a:[1,.3,.12,.05], d:[1.4,.45,.2,.12] },                          // music box
    { r:[1,1.004,2.71,2.716,5.15,5.16,8.3], a:[1,.9,.5,.45,.22,.2,.08], d:[10,10,7,7,4,4,2.5] }, // singing bowl
    { r:[1,2,3.01,4.02], a:[1,.2,.06,.03], d:[1.8,.7,.35,.2] } ];                           // celesta
  const WIND = { r:[1,2.76,5.40,8.93], a:[1,.4,.2,.1], d:[3.2,1.5,.8,.4] };
  const PENTA = [0,3,5,7,10];
  const CHORDS = [[0],[0,12],[0,7],[0,7,12],[0,3,7],[0,4,7],[0,5,7],[0,3,7,10]];
  function Bells(){
    const NV = 28, V = []; for (let i=0; i<NV; i++) V.push({ n:0, c:new Float64Array(8), r:new Float64Array(8), y1:new Float64Array(8), y2:new Float64Array(8), live:0 });
    let vi = 0, dec = 1, bright = .5, strike = .4, wind = 0, key = 9, nzA = 0, windT = 1, windOn = false;
    const nzF = SVF(); nzF.set(3500, 0.7);
    function hit(f, vel, B){
      const v = V[vi]; vi = (vi + 1) % NV; v.n = 0; let maxT = 0;
      for (let k=0; k<B.r.length; k++){ const fk = f*B.r[k]; if (fk > sr*0.42) break;
        const w = TAU*fk/sr, T = B.d[k]*dec, rr = Math.exp(-6.9078/(T*sr)), A = vel*B.a[k]*Math.pow(0.35 + bright*1.3, k)*0.7;
        v.c[k] = 2*rr*Math.cos(w); v.r[k] = rr*rr; v.y1[k] = 0; v.y2[k] = -A*Math.sin(w)/rr; v.n = k + 1; maxT = Math.max(maxT, T); }
      v.live = maxT*sr; nzA = Math.max(nzA, strike*vel*0.35);
    }
    return {
      sync(){ dec = 0.3 + Math.pow(P('bl.decay',.5),1.3)*2; bright = P('bl.bright',.5); strike = P('bl.strike',.35); wind = P('bl.wind',0); key = P('bl.key',9); },
      strike(m, shape, vel){ const B = BI[P('bl.inst',0)] || BI[0]; const iv = CHORDS[shape] || CHORDS[0];
        for (const i of iv) hit(mtof(m + i)/(B.div || 1), vel*(i ? 0.7 : 1), B); },
      winds(on){ windOn = on; },
      tick(){
        if (windOn && wind > 0.01 && --windT <= 0){ windT = sr*(-Math.log(Math.max(1e-4, urnd())))/(wind*5);
          const m = 84 + key + PENTA[Math.floor(urnd()*5) % 5] + (urnd() > 0.6 ? 12 : 0); hit(mtof(m), 0.15 + urnd()*0.3, WIND); }
        let o = 0;
        for (const v of V){ if (v.live <= 0) continue; v.live--;
          for (let k=0; k<v.n; k++){ const y = v.c[k]*v.y1[k] - v.r[k]*v.y2[k]; v.y2[k] = v.y1[k]; v.y1[k] = y; o += y; } }
        if (nzA > 1e-4){ nzF.run(rnd()); o += nzF.hp*nzA; nzA *= 0.996; }
        return o;
      }
    };
  }

  // ---------- Reed & brass: trumpet, horn, accordion, harmonium, hurdy-gurdy, recorder; chords and a held drone ----------
  function Reed(){
    const V = [0,1,2,3,4,5].map(() => ({ f:0, on:false, amp:0, p:new Float64Array(3), fl:SVF(), fb:SVF(), t:0 }));
    let model = 0, atk = .001, rel = .999, bright = .5, vib = .3, det = .3, bel = .3, droneL = 0, dkey = 2, cnt = 0, vph = 0, wph = 0, sph = 0, droneOn = false;
    return {
      sync(){ model = P('rb.inst',0); atk = 1/((0.004 + Math.pow(P('rb.att',.25),2)*1.2)*sr); rel = tc(0.02 + Math.pow(P('rb.rel',.3),2)*2.5);
        bright = P('rb.bright',.5); vib = P('rb.vib',.3); det = P('rb.det',.3); bel = P('rb.bel',.3); droneL = P('rb.drone',0); dkey = P('rb.dkey',2);
        const dOn = droneOn && droneL > 0.01; V[4].f = mtof(36 + dkey); V[5].f = mtof(43 + dkey); V[4].on = V[5].on = dOn; },
      on(root, shape){ const iv = CHORDS[shape] || CHORDS[0]; for (let i=0; i<4; i++){ const v = V[i]; if (i < iv.length){ v.f = mtof(root + iv[i]); if (!v.on || v.amp < 0.05) v.t = 0; v.on = true; } else v.on = false; } },
      off(){ for (let i=0; i<4; i++) V[i].on = false; },
      drone(on){ droneOn = on; },
      tick(){
        vph += 5.2/sr; if (vph >= 1) vph -= 1; wph += 7.5/sr; if (wph >= 1) wph -= 1; sph += 0.45/sr; if (sph >= 1) sph -= 1;
        const upd = (cnt++ & 15) === 0, vibS = Math.sin(TAU*vph), wheel = Math.sin(TAU*wph);
        let o = 0;
        for (let i=0; i<6; i++){
          const v = V[i];
          v.amp = v.on ? Math.min(1, v.amp + atk) : v.amp*rel; if (v.amp < 1e-5){ v.amp = 0; continue; }
          const tv = v.t; v.t += 1/sr;
          const vf = 1 + vib*0.006*vibS*Math.min(1, tv/0.35), g = i >= 4 ? droneL : 1;
          let x = 0;
          if (model <= 1){
            const scoop = model === 0 ? 1 - 0.03*Math.exp(-tv/0.035) : 1, f0 = v.f*vf*scoop, d = f0/sr;
            v.p[0] += d; if (v.p[0] >= 1) v.p[0] -= 1; const s = 2*v.p[0] - 1 - blep(v.p[0], d);
            if (upd) v.fl.set(v.f*(model === 0 ? 1.3 + 9*Math.pow(v.amp,1.6)*(0.3 + bright) : 1 + 3.5*Math.pow(v.amp,1.5)*(0.3 + bright)), 0.8);
            v.fl.run(s); x = Math.tanh(v.fl.lp*1.4)*(model === 0 ? 0.9 : 1.1);
          } else if (model === 2 || model === 3){
            const dd = det*(model === 2 ? 0.005 : 0.0015), pw = model === 2 ? 0.28 : 0.38, fr = [v.f*vf*(1 - dd), v.f*vf*(1 + dd), v.f*vf*0.5], lv = [1, 1, model === 2 ? 0.45 : 0.3];
            for (let k=0; k<3; k++){ const d = fr[k]/sr; v.p[k] += d; if (v.p[k] >= 1) v.p[k] -= 1; let q = v.p[k] - pw; if (q < 0) q += 1; x += ((v.p[k] < pw ? 1 : -1) + blep(v.p[k], d) - blep(q, d))*lv[k]; }
            if (upd) v.fl.set(model === 2 ? 900 + bright*4000 : 700 + bright*2600, 0.75);
            v.fl.run(x*0.35); x = v.fl.lp*(1 - bel*0.3*(0.5 + 0.5*Math.sin(TAU*sph + i)));
          } else if (model === 4){
            const d = v.f*vf/sr; v.p[0] += d; if (v.p[0] >= 1) v.p[0] -= 1; const s = 2*v.p[0] - 1 - blep(v.p[0], d);
            if (upd){ v.fl.set(1150, 2.2); v.fb.set(500 + bright*3000, 0.7); }
            v.fl.run(s); v.fb.run(s);
            const buzz = Math.pow(Math.max(0, wheel), 14)*bel*rnd()*2.2;
            x = (v.fl.bp*0.9 + v.fb.lp*0.45 + buzz)*0.7;
          } else {
            const d = v.f*vf/sr; v.p[0] += d; if (v.p[0] >= 1) v.p[0] -= 1; const a = TAU*v.p[0];
            if (upd) v.fl.set(v.f*2, 3);
            const nz = rnd(); v.fl.run(nz);
            x = Math.sin(a) + 0.1*(0.5 + bright)*Math.sin(2*a) + 0.04*bright*Math.sin(3*a) + v.fl.bp*0.12*(0.4 + bel) + nz*0.35*Math.exp(-tv/0.025);
            x *= 0.6;
          }
          o += x*v.amp*g;
        }
        return o*0.42;
      }
    };
  }

  // ---------- Drums: seven lanes, each any of 34 percussion voices, each with its own tune, decay, level and tone ----------
  const TR = [1,1.5,1.99,2.44,2.9], TA = [1,.6,.4,.25,.15], HF = [205.3,304.4,369.6,522.7,540,800], GR = [1,1.42,2.1,2.7,3.3,4.4];
  const inc = (s, i, f) => { s.ph[i] += f/sr; if (s.ph[i] >= 1) s.ph[i] -= 1; return s.ph[i]; };
  const sq6 = (s, mul) => { let q = 0; for (let i=0; i<6; i++) q += inc(s, i, HF[i]*mul) < 0.5 ? 1 : -1; return q; };
  const modal = (s, f, R, A, T, v) => { s.mn = R.length; for (let k=0; k<R.length; k++){ const fk = Math.min(f*R[k], sr*0.42), w = TAU*fk/sr, rr = Math.exp(-6.9078/(T[k]*s.dm*sr)), a = v*A[k]*0.35;
    s.mc[k] = 2*rr*Math.cos(w); s.mr[k] = rr*rr; s.y1[k] = 0; s.y2[k] = -a*Math.sin(w)/rr; } s.live = Math.max(...T)*s.dm*sr; };
  const modalTick = s => { let o = 0; for (let k=0; k<s.mn; k++){ const y = s.mc[k]*s.y1[k] - s.mr[k]*s.y2[k]; s.y2[k] = s.y1[k]; s.y1[k] = y; o += y; } return o; };
  const clapE = (t) => t < 0.032 ? Math.exp(-((t % 0.0105)/0.0105)*5) : 1;
  // trig(s, vel, len) sets up the voice; tick(s, noise) returns one sample
  const DV = [
    /* 0 Bass drum */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(0.8*s.dm); s.k2 = tc(0.05); s.f[0].set(260*s.r, .7); },
      tick(s,z){ s.pe *= .9994; s.f[0].run(z); const o = Math.sin(TAU*inc(s,0,48*s.r*(1 + s.pe*s.pe*.3)))*s.a*1.1 + s.f[0].lp*s.n*.7; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 1 Kick (machine) */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(0.32*s.dm); s.k2 = tc(0.002); },
      tick(s,z){ s.pe *= .9988; const o = Math.sin(TAU*inc(s,0,50*s.r*(1 + s.pe*s.pe*3.2)))*s.a*1.15 + z*s.n*.3; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 2 Taiko */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(0.9*s.dm); s.k2 = tc(0.03); s.f[0].set(420*s.r, 1.4); },
      tick(s,z){ s.pe *= .9992; s.f[0].run(z); const p = inc(s,0,68*s.r*(1 + s.pe*.35)); const o = (Math.sin(TAU*p) + .35*Math.sin(TAU*inc(s,1,68*s.r*1.59)))*s.a + s.f[0].bp*s.n*1.6; s.a *= s.k1; s.n *= s.k2; return o*.9; } },
    /* 3 Bodhrán */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(0.3*s.dm); s.k2 = tc(0.04); s.f[0].set(700*s.r, 1.5); },
      tick(s,z){ s.pe *= .999; s.f[0].run(z); const o = Math.sin(TAU*inc(s,0,78*s.r*(1 + s.pe*1.2)))*s.a + s.f[0].bp*s.n*.9; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 4 Frame drum */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(0.45*s.dm); s.k2 = tc(0.02); s.f[0].set(1200*s.r, .7); },
      tick(s,z){ s.pe *= .999; s.f[0].run(z); const p = inc(s,0,95*s.r*(1 + s.pe*.5)); const o = (Math.sin(TAU*p) + .3*Math.sin(TAU*inc(s,1,95*s.r*2.03)))*s.a*.9 + s.f[0].lp*s.n*.5; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 5 Floor tom */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(0.5*s.dm); s.k2 = tc(0.03); s.f[0].set(900*s.r, 1); },
      tick(s,z){ s.pe *= .9993; s.f[0].run(z); const o = Math.sin(TAU*inc(s,0,92*s.r*(1 + s.pe*.6)))*s.a + s.f[0].bp*s.n*.4; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 6 Timpani */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(2.2*s.dm); s.k2 = tc(0.02); s.f[0].set(500, .7); },
      tick(s,z){ s.pe *= .9997; let o = 0; for (let k=0; k<5; k++) o += Math.sin(TAU*inc(s,k,73.42*s.r*TR[k]*(1 + s.pe*.02)))*TA[k]*Math.pow(s.a, 1 + k*.3);
        s.f[0].run(z); o = o*.55 + s.f[0].lp*s.n*.5; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 7 Tom (machine) */ { trig(s,v){ s.a = v; s.pe = 1; s.k1 = tc(0.28*s.dm); },
      tick(s,z){ s.pe *= .9993; const o = Math.sin(TAU*inc(s,0,125*s.r*(1 + s.pe*.8)))*s.a*.85; s.a *= s.k1; return o; } },
    /* 8 Snare (military) */ { trig(s,v){ s.a = Math.max(s.a, v); s.n = Math.max(s.n, v); s.a2 = Math.max(s.a2, v); s.k1 = tc(0.07); s.k2 = tc(0.2*s.dm); s.k3 = tc(0.45*s.dm); s.f[0].set(1400*s.r, .8); s.f[1].set(4800*s.r, 1.1); },
      tick(s,z){ s.f[0].run(z); s.f[1].run(z); const o = (Math.sin(TAU*inc(s,0,190*s.r)) + .5*Math.sin(TAU*inc(s,1,334*s.r)))*s.a*.45 + s.f[0].hp*s.n*.55 + s.f[1].bp*s.a2*.9; s.a *= s.k1; s.n *= s.k2; s.a2 *= s.k3; return o; } },
    /* 9 Snare (machine) */ { trig(s,v){ s.a = v; s.n = v; s.k1 = tc(0.06); s.k2 = tc(0.16*s.dm); s.f[0].set(1800*s.r, .8); },
      tick(s,z){ s.f[0].run(z); const o = (Math.sin(TAU*inc(s,0,185*s.r)) + .4*Math.sin(TAU*inc(s,1,330*s.r)))*s.a*.5 + s.f[0].hp*s.n*.7; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 10 Brush snare */ { trig(s,v){ s.a = v; s.t = 0; s.n = 0; s.k2 = tc(0.25*s.dm); s.f[0].set(3200*s.r, .9); s.v = v; },
      tick(s,z){ s.t += 1/sr; s.f[0].run(z); if (s.t < 0.02) s.n = s.v*s.t/0.02; else s.n *= s.k2; s.a *= .999; return s.f[0].bp*s.n*1.1 + Math.sin(TAU*inc(s,0,180*s.r))*s.a*.12; } },
    /* 11 Snare roll */ { trig(s,v,len){ s.roll = len; s.rc = 0; s.rv = v; s.k1 = tc(0.07); s.k2 = tc(0.15*s.dm); s.k3 = tc(0.3*s.dm); s.f[0].set(1400*s.r, .8); s.f[1].set(4800*s.r, 1.1); },
      tick(s,z){ if (s.roll > 0){ s.roll--; if (--s.rc <= 0){ s.rc = sr/s.rr*(0.85 + urnd()*.3); const v = s.rv*(0.42 + urnd()*.25); s.a = Math.max(s.a, v); s.n = Math.max(s.n, v); s.a2 = Math.max(s.a2, v); } }
        s.f[0].run(z); s.f[1].run(z); const o = Math.sin(TAU*inc(s,0,190*s.r))*s.a*.4 + s.f[0].hp*s.n*.55 + s.f[1].bp*s.a2*.9; s.a *= s.k1; s.n *= s.k2; s.a2 *= s.k3; return o; } },
    /* 12 Rim · sidestick */ { trig(s,v){ s.a = v; s.n = v; s.k1 = tc(0.035*s.dm); s.k2 = tc(0.004); s.f[0].set(3000*s.r, 1.5); },
      tick(s,z){ s.f[0].run(z); const o = Math.sin(TAU*inc(s,0,1700*s.r))*s.a*.6 + s.f[0].bp*s.n*1.2; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 13 Hand clap */ { trig(s,v){ s.t = 0; s.n = v; s.k2 = tc(0.15*s.dm); s.f[0].set(1150*s.r, 2.2); },
      tick(s,z){ s.t += 1/sr; s.f[0].run(z); const o = s.f[0].bp*s.n*clapE(s.t)*1.6; if (s.t >= 0.032) s.n *= s.k2; return o; } },
    /* 14 Stomp */ { trig(s,v){ s.a = v; s.n = v; s.pe = 1; s.k1 = tc(0.18*s.dm); s.k2 = tc(0.03); s.f[0].set(300*s.r, .8); },
      tick(s,z){ s.pe *= .998; s.f[0].run(z); const o = Math.sin(TAU*inc(s,0,55*s.r*(1 + s.pe*.8)))*s.a*.9 + s.f[0].lp*s.n*1.2; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 15 Tambourine */ { trig(s,v){ s.n = v; s.v = v; s.t = 0; s.k2 = tc(0.14*s.dm); s.f[0].set(6000*s.r,6); s.f[1].set(8600*s.r,6); s.f[2].set(11000*Math.min(1.3,s.r),6); },
      tick(s,z){ s.t += 1/sr; let j = 0; for (let k=0; k<3; k++){ s.f[k].run(z); j += s.f[k].bp; } if (s.t > 0.028 && s.t < 0.0285) s.n = Math.max(s.n, s.v*.5); const o = j*s.n*1.6; s.n *= s.k2; return o; } },
    /* 16 Shaker */ { trig(s,v){ s.v = v; s.t = 0; s.n = 0; s.k2 = tc(0.08*s.dm); s.f[0].set(4500*s.r, 1.2); },
      tick(s,z){ s.t += 1/sr; s.f[0].run(z); if (s.t < 0.018) s.n = s.v*s.t/0.018; else s.n *= s.k2; return s.f[0].bp*s.n*2.2; } },
    /* 17 Jingle bells */ { trig(s,v){ s.v = v; s.t = 0; s.n = v; s.k2 = tc(0.05); s.rc = 0; for (let k=0; k<3; k++) s.f[k].set([5200,7300,9100][k]*s.r, 14); },
      tick(s,z){ s.t += 1/sr; if (s.t < 0.18*s.dm && --s.rc <= 0){ s.rc = sr*(0.012 + urnd()*0.02); s.n = Math.max(s.n, s.v*(0.4 + urnd()*.5)); }
        let j = 0; for (let k=0; k<3; k++){ s.f[k].run(z); j += s.f[k].bp; } const o = j*s.n*2.2; s.n *= s.k2; return o; } },
    /* 18 Triangle */ { trig(s,v){ modal(s, 2200*s.r, [1,2.66,4.33,6.02], [1,.5,.3,.15], [3,2.4,1.8,1.2], v); }, tick(s){ return modalTick(s)*.9; } },
    /* 19 Finger cymbals */ { trig(s,v){ modal(s, 3200*s.r, [1,1.5,2.31,3.12,3.9], [1,.6,.5,.3,.2], [2.2,1.8,1.4,1,0.8], v); }, tick(s){ return modalTick(s)*.8; } },
    /* 20 Claves */ { trig(s,v){ s.a = v; s.k1 = tc(0.05*s.dm); }, tick(s){ const o = Math.sin(TAU*inc(s,0,2500*s.r))*s.a*.75; s.a *= s.k1; return o; } },
    /* 21 Woodblock */ { trig(s,v){ s.a = v; s.n = v; s.k1 = tc(0.06*s.dm); s.k2 = tc(0.003); s.f[0].set(900*s.r, 6); },
      tick(s,z){ s.f[0].run(z*s.n); const o = (Math.sin(TAU*inc(s,0,900*s.r)) + .4*Math.sin(TAU*inc(s,1,900*s.r*2.62)))*s.a*.6 + s.f[0].bp*.8; s.a *= s.k1; s.n *= s.k2; return o; } },
    /* 22 Castanets */ { trig(s,v){ s.v = v; s.t = 0; s.n = v; s.k2 = tc(0.006*s.dm); s.f[0].set(3000*s.r, 3); },
      tick(s,z){ s.t += 1/sr; if (s.t > 0.024 && s.t < 0.0245) s.n = s.v*.8; s.f[0].run(z); const o = s.f[0].bp*s.n*2.4; s.n *= s.k2; return o; } },
    /* 23 Cowbell */ { trig(s,v){ s.a = v; s.k1 = tc(0.16*s.dm); s.f[0].set(1200*s.r, 3); },
      tick(s){ s.f[0].run(((inc(s,0,540*s.r) < .5 ? 1 : -1) + (inc(s,1,800*s.r) < .5 ? 1 : -1))*.5); const o = s.f[0].bp*s.a*1.1; s.a *= s.k1; return o; } },
    /* 24 Bones · spoons */ { trig(s,v){ s.v = v; s.t = 0; s.a = v; s.k1 = tc(0.012*s.dm); },
      tick(s){ s.t += 1/sr; for (const c of [0.03, 0.055]) if (s.t > c && s.t < c + 0.0005) s.a = Math.max(s.a, s.v*.7); const o = (Math.sin(TAU*inc(s,0,1500*s.r)) + .5*Math.sin(TAU*inc(s,1,3900*s.r)))*s.a*.55; s.a *= s.k1; return o; } },
    /* 25 Log drum */ { trig(s,v){ s.a = v; s.k1 = tc(0.25*s.dm); },
      tick(s){ const o = (Math.sin(TAU*inc(s,0,290*s.r)) + .3*Math.sin(TAU*inc(s,1,290*s.r*3.92)))*s.a*.7; s.a *= s.k1; return o; } },
    /* 26 Hi-hat closed */ { trig(s,v){ s.a = v; s.k1 = tc(0.04*s.dm); s.f[0].set(7000*Math.min(1.5,s.r), .8); },
      tick(s,z){ s.f[0].run(sq6(s, 1.2*s.r)*.15 + z*.3); const o = s.f[0].hp*s.a*2; s.a *= s.k1; return o; } },
    /* 27 Hi-hat open */ { trig(s,v){ s.a = v; s.k1 = tc(0.4*s.dm); s.f[0].set(7000*Math.min(1.5,s.r), .8); },
      tick(s,z){ s.f[0].run(sq6(s, 1.2*s.r)*.12 + z*.35); const o = s.f[0].hp*s.a*1.4; s.a *= s.k1; return o; } },
    /* 28 Suspended cymbal (soft hits swell) */ { trig(s,v){ s.a = v; s.t = 0; s.sw = v < .9; s.k1 = tc(2.5*s.dm); s.f[0].set(3800*Math.min(1.5,s.r), .7); },
      tick(s,z){ s.t += 1/sr; const e = s.sw ? Math.min(1, s.t/0.7) : 1; s.f[0].run(sq6(s, 2.1*s.r)*.09 + z*.25); const o = s.f[0].hp*s.a*e*1.1; if (e >= 1) s.a *= s.k1; return o; } },
    /* 29 Crash */ { trig(s,v){ s.a = v; s.k1 = tc(1.3*s.dm); s.f[0].set(4200*Math.min(1.5,s.r), .7); },
      tick(s,z){ s.f[0].run(sq6(s, 2.3*s.r)*.1 + z*.3); const o = s.f[0].hp*s.a*1.1; s.a *= s.k1; return o; } },
    /* 30 Gong */ { trig(s,v){ s.a = v; s.t = 0; s.k1 = tc(7*s.dm); },
      tick(s){ s.t += 1/sr; let g = 0; for (let k=0; k<6; k++) g += Math.sin(TAU*inc(s,k,82*s.r*GR[k]))/(k + 1); const o = g*s.a*Math.min(1, s.t/0.25)*.6; if (s.t > 0.25) s.a *= s.k1; return o; } },
    /* 31 Anvil */ { trig(s,v){ modal(s, 1180*s.r, [1,2.74,5.1], [1,.6,.3], [0.9,0.6,0.35], v); s.n = v; s.k2 = tc(0.002); }, tick(s,z){ const o = modalTick(s)*1.1 + z*s.n*.5; s.n *= s.k2; return o; } },
    /* 32 Chains */ { trig(s,v){ s.v = v; s.t = 0; s.n = v; s.k2 = tc(0.45*s.dm); for (let k=0; k<4; k++) s.f[k].set([3000,4500,6200,8100][k]*s.r, 9); },
      tick(s,z){ s.t += 1/sr; const fl = 0.5 + 0.5*Math.sin(s.t*TAU*(28 + 10*Math.sin(s.t*7))); let j = 0; for (let k=0; k<4; k++){ s.f[k].run(z); j += s.f[k].bp; } const o = j*s.n*fl*1.1; s.n *= s.k2; return o; } },
    /* 33 Thunder sheet */ { trig(s,v){ s.a = v; s.t = 0; s.k1 = tc(2.5*s.dm); s.f[0].set(160*s.r, .9); s.f[1].set(1400*s.r, 4); },
      tick(s,z){ s.t += 1/sr; s.f[0].run(z); s.f[1].run(z); const w = 0.6 + 0.4*Math.sin(TAU*s.t*(3 + 2*Math.sin(s.t*1.3))); const o = (s.f[0].lp*2.2 + s.f[1].bp*.5*w)*s.a*Math.min(1, s.t/0.04); s.a *= s.k1; return o; } }
  ];
  const GV = new Float64Array(34).fill(1); [[26,2.6],[27,1.9],[28,1.9],[29,1.8],[12,1.7],[20,1.4],[18,1.5],[19,1.5],[24,1.5],[21,1.3],[22,1.2],[9,1.3],[10,1.4]].forEach(([i,g]) => GV[i] = g);
  function Drums(){
    const L = [0,1,2,3,4,5,6].map(() => ({ type:0, r:1, dm:1, g:1, ph:new Float64Array(6), f:[SVF(),SVF(),SVF(),SVF()], tf:SVF(), tm:0,
      a:0, n:0, a2:0, pe:0, t:9, v:0, k1:.99, k2:.99, k3:.99, sw:false, roll:0, rc:0, rv:0, rr:20, live:0, del:-1, dv:0, dlen:0,
      mn:0, mc:new Float64Array(6), mr:new Float64Array(6), y1:new Float64Array(6), y2:new Float64Array(6) }));
    const out = SVF(); let gdec = 1, human = 0, rollR = 20;
    function fire(s, vel, len){ s.ph.fill(0); s.t = 0; s.live = sr*12; DV[s.type].trig(s, vel, len); }
    return {
      sync(){ gdec = Math.pow(2, (P('dr.decay',.5) - .5)*2); human = P('dr.human',0); rollR = 14 + P('dr.roll',.5)*24;
        out.set(18000*Math.pow(2, -P('dr.felt',.2)*3.2), 0.7);
        L.forEach((s,i) => { s.type = P('dv.'+i,0); s.r = Math.pow(2, (P('dt.'+i,.5) - .5)*24/12); s.dm = Math.pow(2, (P('dd.'+i,.5) - .5)*3)*gdec; const lv = P('dg.'+i,.75); s.g = lv*lv*1.6; s.rr = rollR;
          const t = P('dx.'+i,.5); if (t < .47){ s.tm = 1; s.tf.set(20000*Math.pow(2, -(.47 - t)/.47*6), .7); } else if (t > .53){ s.tm = 2; s.tf.set(20*Math.pow(2, (t - .53)/.47*7), .7); } else s.tm = 0; }); },
      trig(i, vel, len){ const s = L[i]; if (!s) return;
        if (human > 0.01){ vel *= 1 - human*0.35*urnd(); s.del = Math.floor(human*0.012*sr*urnd()); s.dv = vel; s.dlen = len; if (s.del > 0) return; }
        fire(s, vel, len); },
      tick(){
        let o = 0; const z = rnd();
        for (const s of L){
          if (s.del > 0 && --s.del === 0) fire(s, s.dv, s.dlen);
          if (s.live <= 0) continue; s.live--;
          let y = DV[s.type].tick(s, z);
          if (s.tm){ s.tf.run(y); y = s.tm === 1 ? s.tf.lp : s.tf.hp; }
          o += y*s.g*GV[s.type];
        }
        out.run(o); return out.lp;
      }
    };
  }

  // ---------- Ether: field textures under everything, plus tape slices (or shortwave bursts) ----------
  function Ether(){
    let tex = 0, lvl = .5, motion = .4, ph1 = 0, ph2 = 0, gust = 0, gustT = 0, act = false, fade = 0, crk = 0, bellT = sr*2, cnt = 0;
    const f1 = SVF(), f2 = SVF(), f3 = SVF(), tone = SVF(); const bellV = { c:new Float64Array(5), r:new Float64Array(5), y1:new Float64Array(5), y2:new Float64Array(5), live:0 };
    let fbv = 0, hum = 0;
    let buf = null, tpos = 0, tstart = 0, tend = 0, tact = false, tfade = 0, rate = 1, rev = false, crush = 0, lenF = 1, ci = 0, ch = 0;
    const sw = { t:0, dur:0, f0:0, f1:0, ph:0 };
    function bell(){ const R = [.5,1,1.19,1.5,2], A = [.5,.8,.6,.4,.7], m = [50,53,55,57,62][Math.floor(urnd()*5) % 5], f = mtof(m)/2;
      for (let k=0; k<5; k++){ const w = TAU*f*R[k]/sr, T = 6 - k, rr = Math.exp(-6.9078/(T*sr)), a = A[k]*0.12; bellV.c[k] = 2*rr*Math.cos(w); bellV.r[k] = rr*rr; bellV.y1[k] = 0; bellV.y2[k] = -a*Math.sin(w)/rr; }
      bellV.live = 6*sr; }
    return {
      load(d){ buf = d; },
      sync(){ tex = P('et.tex',0); lvl = P('et.lvl',.5); motion = P('et.motion',.4); tone.set(400*Math.pow(2, P('et.tone',.6)*5.5), 0.7);
        rate = Math.pow(2, (P('et.pitch',.5) - .5)*2); rev = P('et.rev',0) > 0.5; crush = P('et.crush',0); lenF = 0.15 + P('et.len',1)*0.85; },
      active(on){ act = on; },
      slice(i){
        if (buf){ const sl = buf.length/8; tstart = i*sl; tend = tstart + sl*lenF; tpos = rev ? tend - 1 : tstart; tact = true; tfade = 0; return; }
        sw.t = 0; sw.dur = 0.25 + urnd()*0.5*lenF; sw.f0 = 300 + urnd()*2500; sw.f1 = 300 + urnd()*2500;
      },
      tick(){
        let y = 0; const nz = rnd();
        fade += ((act && tex > 0 ? 1 : 0) - fade)*0.00008;
        if (fade > 1e-4){
          const mr = 0.03 + motion*0.4; ph1 += mr/sr; if (ph1 >= 1) ph1 -= 1; ph2 += mr*0.37/sr; if (ph2 >= 1) ph2 -= 1;
          if (--gustT <= 0){ gustT = sr*(0.3 + urnd()*1.5); gust = urnd(); }
          crk += (gust - crk)*0.00005;
          const upd = (cnt++ & 31) === 0; let t = 0;
          if (tex === 1){ if (upd) f1.set(250 + 1100*(0.5 + 0.5*Math.sin(TAU*ph1))*(0.4 + crk), 2.5 + motion*3); f1.run(nz); t = f1.bp*(0.5 + crk)*1.6; }
          else if (tex === 2){ if (upd){ f1.set(3500, 0.6); } f1.run(nz); t = f1.lp*0.22; if (urnd() > 0.9985){ f2.set(2000 + urnd()*4000, 6); } f2.run(urnd() > 0.9985 ? rnd()*6 : 0); t += f2.bp*0.5; }
          else if (tex === 3){ if (upd) f1.set(180, 0.7); f1.run(nz); t = f1.lp*0.9*(0.6 + 0.4*Math.sin(TAU*ph2)); if (urnd() > 0.9993) f2.set(1500 + urnd()*3000, 3); f2.run(urnd() > 0.9993 ? rnd()*8 : 0); t += f2.bp*0.6; if (urnd() > 0.99997) t += rnd()*0.8; }
          else if (tex === 4){ const sw2 = 0.5 + 0.5*Math.sin(TAU*ph1*0.6); if (upd) f1.set(180 + sw2*sw2*1600, 0.7); f1.run(nz); t = f1.lp*(0.25 + sw2*0.9); }
          else if (tex === 5){ if (--bellT <= 0){ bellT = sr*(2.5 + urnd()*6/(0.3 + motion)); bell(); }
            if (bellV.live > 0){ bellV.live--; let s = 0; for (let k=0; k<5; k++){ const q = bellV.c[k]*bellV.y1[k] - bellV.r[k]*bellV.y2[k]; bellV.y2[k] = bellV.y1[k]; bellV.y1[k] = q; s += q; } if (upd) f1.set(1100, 0.7); f1.run(s); t = f1.lp*2.2; }
            if (upd) f2.set(300, 0.7); f2.run(nz); t += f2.lp*0.15; }
          else if (tex === 6){ if (upd){ f1.set(2500, 0.7); f2.set(700 + 2400*(0.5 + 0.5*Math.sin(TAU*ph2)), 12); } f1.run(nz); f2.run(nz);
            hum += (440 + 1800*(0.5 + 0.5*Math.sin(TAU*ph1)))/sr; if (hum >= 1) hum -= 1;
            t = f1.hp*0.25*(urnd() > 0.002 ? 1 : 0) + Math.sin(TAU*hum)*0.12*(0.5 + 0.5*Math.sin(TAU*ph2*7)) + f2.bp*0.6; }
          else if (tex === 7){ hum += 55/sr; if (hum >= 1) hum -= 1; if (upd) f1.set(90 + 400*crk, 4); f1.run(fbv);
            fbv = Math.tanh((nz*0.6 + (hum < 0.5 ? 0.3 : -0.3) + f1.bp*1.8)*(4 + motion*10)); t = fbv*0.45; }
          y += t*lvl*fade;
        }
        if (tact && buf){
          const i = tpos | 0, i2 = Math.min(buf.length - 1, i + 1), s = buf[i] + (buf[i2] - buf[i])*(tpos - i);
          tfade = Math.min(1, tfade + 1/(0.004*sr)); const rem = rev ? tpos - tstart : tend - tpos, tail = Math.min(1, rem/(0.008*sr*rate));
          y += s*tfade*Math.max(0, tail)*1.2;
          tpos += rev ? -rate : rate; if (rem <= 0 || tpos >= buf.length - 1 || tpos < 0) tact = false;
        }
        if (sw.t < sw.dur){ sw.t += 1/sr; const k = sw.t/sw.dur, f = sw.f0*Math.pow(sw.f1/sw.f0, k); sw.ph += f/sr; if (sw.ph >= 1) sw.ph -= 1;
          const e = Math.sin(PI*k); y += (Math.sin(TAU*sw.ph)*0.35 + nz*0.25*(0.5 + 0.5*Math.sin(TAU*sw.t*31)))*e*0.6; }
        tone.run(y); y = tone.lp;
        if (crush > 0.01){ const hold = 1 + Math.floor(crush*crush*20), q = Math.pow(2, 12 - crush*8); if (++ci >= hold){ ci = 0; ch = Math.round(y*q)/q; } y = ch; }
        return y;
      }
    };
  }

  // ---------- sequencer, mixer, effects ----------
  const NR = 6;
  const gtr = Guitar(), mel = Melody(), bel = Bells(), reed = Reed(), drm = Drums(), eth = Ether();
  const OFF = {}, pat = new Array(NR).fill(null), pend = new Array(NR).fill(null);
  let playing = false, step = 0, count = 0, swing = 0, audM = 0, audR = 0;
  const gain = new Float64Array(NR), rf = [0,1,2,3,4,5].map(() => SVF());
  const xfL = SVF(), xfR = SVF(), dtL = SVF(), dtR = SVF(), ageL = SVF(), ageR = SVF(), hissF = SVF();
  const DB = Math.ceil(sr*2.6), dbL = new Float32Array(DB), dbR = new Float32Array(DB); let dw = 0;
  const rsc = sr/44100, FD = [1557,1867,2111,2357,2687,2953,3251,3571].map(n => ({ b:new Float32Array(Math.round(n*rsc*1.3)), i:0, lp:0 }));
  const yv = new Float64Array(8);
  const MW = 4096, mwL = new Float32Array(MW), mwR = new Float32Array(MW); let mw = 0, wph = 0, fph = 0;
  const mtap = (b, d) => { let r = mw - d; if (r < 0) r += MW; const i = r | 0, i2 = (i + 1) & (MW - 1); return b[i] + (b[i2] - b[i])*(r - i); };
  hissF.set(6000, 0.7);

  function applyRow(d){ if (d === 1 && !pat[1]) mel.off(); if (d === 3 && !pat[3]) reed.off(); }
  function chordAt(q, st){ for (let k=0; k<16; k++){ const j = (st - k + 16) & 15; if (q.r[j] > 0) return [q.r[j], q.q[j]]; } return [0, 0]; }
  function tick(){
    const len = stepLen(), sh = swing*0.34, st = step, sd = len*((st & 1) ? 1-sh : 1+sh);
    if (st === 0) for (let d=0; d<NR; d++) if (pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; applyRow(d); }
    const g = pat[0]; if (g && g.s[st]){ const [r, q] = chordAt(g, st); gtr.strum(r, q, g.s[st], 1); }
    const m = pat[1]; if (m){ const v = m.n[st]; if (v > 0) mel.on(v, m.n[(st + 15) & 15] !== 0); else if (v === 0) mel.off(); }
    const b = pat[2]; if (b){ const v = b.n[st]; if (v > 0) bel.strike(v, P('bl.chord',0), 1); }
    const r = pat[3]; if (r){ const v = r.n[st]; if (v > 0) reed.on(v, P('rb.chord',0)); else if (v === 0) reed.off(); }
    const k = pat[4]; if (k) for (let L=0; L<7; L++){ const x = k.l[L][st]; if (x && !P('dm.'+L,0)) drm.trig(L, x === 2 ? 1 : 0.55, sd); }
    const e = pat[5]; if (e){ const v = e.v[st]; if (v > 0) eth.slice(v - 1); }
    post({t:'s', s:st});
    count += sd; step = (st + 1) & 15;
  }
  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; if (m.k === 'g.swing') swing = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'buf': eth.load(m.data); break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; applyRow(m.d); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; count = 0; playing = true; break;
        case 'stop': playing = false; mel.kill(); mel.off(); reed.off(); post({t:'s', s:-1}); break;
        case 'strum': gtr.sync(); gtr.strum(m.r, m.q, m.s || 1, 1); break;
        case 'note': mel.sync(); mel.on(m.midi, false); audM = sr*0.6; break;
        case 'bell': bel.sync(); bel.strike(m.midi, P('bl.chord',0), 1); break;
        case 'reed': reed.sync(); reed.on(m.midi, P('rb.chord',0)); audR = sr*0.6; break;
        case 'hit': drm.sync(); drm.trig(m.v, 1, stepLen()*2); break;
        case 'slice': eth.sync(); eth.slice(m.v); break;
      }
    },
    render(Lo,Ro,n){
      reed.drone(playing && !!pat[3]); bel.winds(playing && !!pat[2]); eth.active(playing && !!pat[5]);
      gtr.sync(); mel.sync(); bel.sync(); reed.sync(); drm.sync(); eth.sync();
      const tg = new Float64Array(NR), pl = new Float64Array(NR), pr = new Float64Array(NR), snd = new Float64Array(NR), fm = new Int8Array(NR);
      let anySolo = false; for (let d=0; d<NR; d++) if (P('m'+d+'.solo',0)) anySolo = true;
      for (let d=0; d<NR; d++){
        const lv = P('m'+d+'.lvl',.75), pan = P('m'+d+'.pan',.5);
        tg[d] = (P('m'+d+'.mute',0) || (anySolo && !P('m'+d+'.solo',0))) ? 0 : lv*lv*1.3;
        pl[d] = Math.cos(pan*PI/2)*1.414; pr[d] = Math.sin(pan*PI/2)*1.414; snd[d] = P('m'+d+'.snd',0);
        const f = P('m'+d+'.flt',.5);
        if (f < 0.47){ fm[d] = 1; rf[d].set(20000*Math.pow(2, -(0.47-f)/0.47*8), 1.1); }
        else if (f > 0.53){ fm[d] = 2; rf[d].set(25*Math.pow(2, (f-0.53)/0.47*8.3), 1.1); }
      }
      const sl = stepLen(), vol = P('g.vol',.75), master = vol*vol*1.2;
      const cut = P('fx.cut',1), hp = P('fx.hp',0) > 0.5, fOn = cut < 0.995; if (fOn){ const fc = 60*Math.pow(2, (hp ? 1-cut : cut)*8.2), q = 0.6 + Math.pow(P('fx.res',.2),2)*12; xfL.set(fc,q); xfR.set(fc,q); }
      const dlv = P('fx.dlv',.3), dfb = P('g.dfb',.35)*0.88; let dlen = Math.round(P('g.dtime',6)*sl); if (dlen > DB-2) dlen = DB-2;
      const dtone = 500*Math.pow(2, P('fx.dtone',.45)*5); dtL.set(dtone, 0.7); dtR.set(dtone, 0.7);
      const hv = P('fx.hall',.5), t60 = 1 + Math.pow(P('fx.size',.55),2)*14, damp = 0.15 + (1 - P('fx.damp',.45))*0.65;
      const fdg = FD.map(L => Math.pow(10, -3*L.b.length/(t60*sr)));
      const rr = P('fx.ret',.75), retG = rr*rr/0.5625;
      const wow = P('fx.wow',.25), hiss = P('fx.hiss',.15), sat = P('fx.sat',.25), age = P('fx.age',.3);
      const ac = 18000*Math.pow(2, -age*2.8); ageL.set(ac, 0.7); ageR.set(ac, 0.7);
      const sig = new Float64Array(NR);
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        if (audM > 0 && --audM <= 0 && !playing) mel.off();
        if (audR > 0 && --audR <= 0 && !playing) reed.off();
        sig[0] = gtr.tick(); sig[1] = mel.tick(); sig[2] = bel.tick(); sig[3] = reed.tick(); sig[4] = drm.tick(); sig[5] = eth.tick();
        let cl=0, cr=0, bl=0, br=0;
        for (let d=0; d<NR; d++){
          gain[d] += (tg[d]-gain[d])*0.003;
          let s = sig[d];
          if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; const x = snd[d], L = s*pl[d], R = s*pr[d];
          cl += L*(1-x); cr += R*(1-x); bl += L*x; br += R*x;
        }
        if (fOn){ xfL.run(bl); xfR.run(br); bl = hp ? xfL.hp : xfL.lp; br = hp ? xfR.hp : xfR.lp; }
        let rp = dw - dlen; if (rp < 0) rp += DB;
        const eL = dbL[rp], eR = dbR[rp]; dtL.run(eL); dtR.run(eR);
        dbL[dw] = bl + dtR.lp*dfb; dbR[dw] = br + dtL.lp*dfb; if (++dw >= DB) dw = 0;
        let vL = 0, vR = 0;
        if (hv > 0.005){
          for (let k=0; k<8; k++){ const L = FD[k]; yv[k] = L.b[L.i]; }
          const a0=yv[0]+yv[1], a1=yv[0]-yv[1], a2=yv[2]+yv[3], a3=yv[2]-yv[3], a4=yv[4]+yv[5], a5=yv[4]-yv[5], a6=yv[6]+yv[7], a7=yv[6]-yv[7];
          const b0=a0+a2, b1=a1+a3, b2=a0-a2, b3=a1-a3, b4=a4+a6, b5=a5+a7, b6=a4-a6, b7=a5-a7;
          const h = [b0+b4, b1+b5, b2+b6, b3+b7, b0-b4, b1-b5, b2-b6, b3-b7], inL = bl*0.5 + eL*dlv*0.3, inR = br*0.5 + eR*dlv*0.3;
          for (let k=0; k<8; k++){ const L = FD[k]; L.lp += (h[k]*0.3535534 - L.lp)*damp; L.b[L.i] = L.lp*fdg[k] + (k & 1 ? inR : inL); if (++L.i >= L.b.length) L.i = 0; }
          vL = (yv[0] + yv[2] + yv[4] + yv[6])*0.35; vR = (yv[1] + yv[3] + yv[5] + yv[7])*0.35;
        }
        let L = cl + (bl + eL*dlv + vL*hv)*retG, R = cr + (br + eR*dlv + vR*hv)*retG;
        // cassette: wow and flutter, saturation, hiss, age
        mwL[mw] = L; mwR[mw] = R;
        if (wow > 0.005){ wph += 0.55/sr; if (wph >= 1) wph -= 1; fph += 6.5/sr; if (fph >= 1) fph -= 1;
          const d = 0.006*sr + wow*(0.0028*sr*Math.sin(TAU*wph) + 0.00035*sr*Math.sin(TAU*fph)) + 0.0032*sr*wow; L = mtap(mwL, d); R = mtap(mwR, d); }
        mw = (mw + 1) & (MW - 1);
        if (sat > 0.005){ const k = 1 + sat*2.5; L = Math.tanh(L*k)/(1 + sat*0.9); R = Math.tanh(R*k)/(1 + sat*0.9); }
        if (hiss > 0.005){ hissF.run(rnd()); L += hissF.hp*hiss*0.03; R += hissF.hp*hiss*0.03*(0.8 + 0.2*urnd()); }
        if (age > 0.005){ ageL.run(L); ageR.run(R); L = ageL.lp; R = ageR.lp; }
        Lo[i] = Math.tanh(L*master*0.8);
        if (Ro) Ro[i] = Math.tanh(R*master*0.8);
      }
    }
  };
}

// ---------- data ----------
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const NR = 6;
const ROWS = ['Guitar','Melody','Bells','Reed & brass','Drums','Ether'];
const QN = ['Major','Minor','7','Minor 7','Sus2','Sus4','Power (5)','Major 7','Diminished'];
const QS = ['','m','7','m7','sus2','sus4','5','maj7','dim'];
const STRUM = ['·','↓','↑','×','B','P'];
const STRUMN = ['rest','down strum','up strum','muted chop','bass note','fingerpick'];
const MLI = ['Cello','String section','Harp','Dulcimer','Piano'];
const MLP = [ { 'ml.att':.42, 'ml.rel':.4, 'ml.vib':.45, 'ml.bright':.45, 'ml.body':.6, 'ml.oct':0, 'ml.glide':.12 },
  { 'ml.att':.55, 'ml.rel':.5, 'ml.vib':.3, 'ml.bright':.5, 'ml.body':.5, 'ml.oct':.3, 'ml.glide':.08 },
  { 'ml.att':.1, 'ml.rel':.55, 'ml.vib':0, 'ml.bright':.5, 'ml.body':.5, 'ml.oct':0, 'ml.glide':0 },
  { 'ml.att':.1, 'ml.rel':.45, 'ml.vib':0, 'ml.bright':.65, 'ml.body':.5, 'ml.oct':0, 'ml.glide':0 },
  { 'ml.att':.1, 'ml.rel':.5, 'ml.vib':0, 'ml.bright':.4, 'ml.body':.5, 'ml.oct':0, 'ml.glide':0 } ];
const BLI = ['Glockenspiel','Tubular chimes','Church bell','Handbell','Music box','Singing bowl','Celesta'];
const RBI = ['Trumpet','Horn','Accordion','Harmonium','Hurdy-gurdy','Recorder'];
const RBP = [ { 'rb.att':.18, 'rb.rel':.25, 'rb.bright':.6, 'rb.vib':.35, 'rb.det':.1, 'rb.bel':.2 },
  { 'rb.att':.35, 'rb.rel':.35, 'rb.bright':.45, 'rb.vib':.2, 'rb.det':.1, 'rb.bel':.2 },
  { 'rb.att':.2, 'rb.rel':.25, 'rb.bright':.5, 'rb.vib':0, 'rb.det':.55, 'rb.bel':.35 },
  { 'rb.att':.45, 'rb.rel':.45, 'rb.bright':.35, 'rb.vib':0, 'rb.det':.25, 'rb.bel':.2 },
  { 'rb.att':.2, 'rb.rel':.3, 'rb.bright':.5, 'rb.vib':.15, 'rb.det':0, 'rb.bel':.55 },
  { 'rb.att':.15, 'rb.rel':.2, 'rb.bright':.4, 'rb.vib':.4, 'rb.det':0, 'rb.bel':.35 } ];
const CHN = ['Single','Octave','Fifth','Power','Minor','Major','Sus4','Minor 7'];
const DVN = ['Bass drum','Kick (machine)','Taiko','Bodhrán','Frame drum','Floor tom','Timpani','Tom (machine)','Snare (military)','Snare (machine)','Brush snare','Snare roll',
  'Rim · sidestick','Hand clap','Stomp','Tambourine','Shaker','Jingle bells','Triangle','Finger cymbals','Claves','Woodblock','Castanets','Cowbell','Bones · spoons','Log drum',
  'Hi-hat closed','Hi-hat open','Suspended cymbal','Crash','Gong','Anvil','Chains','Thunder sheet'];
const DVG = [['Drums',[0,1,2,3,4,5,6,7]],['Snares & claps',[8,9,10,11,12,13,14]],['Hand percussion',[15,16,17,20,21,22,23,24,25]],['Metal & ring',[18,19,26,27,28,29,30,31,32,33]]];
// each lane: [voice, tune (0.5 = as built; 1/24 per semitone), decay, level, tone]
const KITS = [
  ['Martial · orchestral', [[0,.5,.5,.8,.5],[8,.5,.5,.75,.5],[11,.5,.5,.7,.5],[6,.5,.5,.75,.5],[15,.5,.5,.6,.5],[4,.5,.5,.7,.5],[28,.5,.5,.65,.5]]],
  ['Drum machine · 80s', [[1,.5,.5,.8,.5],[9,.5,.5,.75,.5],[13,.5,.5,.7,.5],[7,.5,.5,.7,.5],[26,.5,.5,.6,.5],[27,.5,.5,.55,.5],[29,.5,.5,.6,.5]]],
  ['Ritual · frame drums', [[3,.5,.55,.8,.5],[12,.5,.5,.65,.5],[11,.5,.4,.55,.4],[5,.38,.6,.75,.5],[16,.5,.5,.6,.5],[4,.42,.6,.75,.5],[30,.5,.6,.7,.5]]],
  ['War · taiko and stomps', [[2,.5,.6,.85,.5],[2,.71,.45,.7,.5],[14,.5,.5,.8,.5],[6,.38,.6,.75,.5],[32,.5,.5,.55,.5],[13,.5,.5,.65,.5],[30,.42,.6,.75,.5]]],
  ['Folk percussion', [[3,.5,.5,.8,.5],[24,.5,.5,.65,.5],[15,.5,.5,.6,.5],[21,.5,.5,.65,.5],[16,.5,.5,.55,.5],[18,.5,.5,.55,.5],[14,.5,.5,.75,.5]]],
  ['Hand drums', [[4,.38,.6,.85,.45],[12,.62,.45,.65,.5],[22,.5,.5,.6,.5],[25,.5,.5,.7,.5],[16,.5,.5,.55,.5],[19,.5,.5,.5,.5],[15,.5,.5,.55,.5]]],
  ['Bells and metal', [[18,.5,.55,.6,.5],[19,.5,.5,.55,.5],[17,.5,.5,.6,.5],[31,.5,.5,.6,.5],[23,.5,.5,.6,.5],[28,.5,.5,.6,.5],[30,.5,.6,.7,.5]]],
  ['Brushes · chamber', [[0,.5,.4,.65,.35],[10,.5,.55,.75,.5],[11,.5,.35,.45,.35],[5,.5,.5,.6,.4],[26,.5,.4,.4,.4],[20,.5,.5,.5,.5],[28,.5,.6,.55,.42]]],
  ['Industrial · collapse', [[1,.42,.55,.85,.5],[9,.46,.5,.8,.5],[32,.5,.6,.6,.5],[31,.4,.6,.65,.5],[33,.5,.55,.75,.5],[13,.5,.5,.7,.5],[29,.45,.55,.65,.5]]] ];
const KITN = KITS.map(k => k[0]);
function kitParams(k){ const q = { 'dr.kit':k }; (KITS[k] || KITS[0])[1].forEach(([v,t,dd,g,x], i) => { q['dv.'+i] = v; q['dt.'+i] = t; q['dd.'+i] = dd; q['dg.'+i] = g; q['dx.'+i] = x; }); return q; }
const TEXN = ['None','Wind','Rain','Fire','Sea','Distant bells','Shortwave','Noise wall'];
const emptyGtr = () => ({ r:new Array(16).fill(0), q:new Array(16).fill(0), s:new Array(16).fill(0) });
const gtrP = (chords, strum) => { const g = emptyGtr(); chords.forEach(([i, pc, q]) => { g.r[i] = pc + 1; g.q[i] = q; }); g.s = strum.slice(); return g; };
const emptyN = () => ({ n:new Array(16).fill(0) });
const nP = n => ({ n:n.slice() });
const emptyKit = () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) });
const kitP = lanes => { const q = emptyKit(); lanes.forEach((s,L) => { if (s) [...s].forEach((c,i) => { if (i < 16) q.l[L][i] = c === '.' ? 0 : +c; }); }); return q; };
const emptyE = () => ({ v:new Array(16).fill(0) });
const eP = v => ({ v:v.slice() });
const T = -1, H = h => new Array(h).fill(-1);
function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    'gt.type':0, 'gt.bright':.55, 'gt.decay':.5, 'gt.body':.5, 'gt.speed':.35, 'gt.capo':0, 'gt.twelve':0,
    'ml.inst':0, ...MLP[0],
    'bl.inst':0, 'bl.chord':0, 'bl.decay':.5, 'bl.bright':.5, 'bl.strike':.35, 'bl.wind':0, 'bl.key':9,
    'rb.inst':3, 'rb.chord':0, ...RBP[3], 'rb.drone':0, 'rb.dkey':9,
    ...kitParams(0), 'dr.decay':.5, 'dr.roll':.5, 'dr.felt':.25, 'dr.human':.15,
    'et.tex':0, 'et.lvl':.5, 'et.tone':.6, 'et.motion':.4, 'et.pitch':.5, 'et.rev':0, 'et.crush':0, 'et.len':1,
    'fx.cut':1, 'fx.res':.2, 'fx.hp':0, 'g.dtime':6, 'g.dfb':.35, 'fx.dtone':.45, 'fx.dlv':.3, 'fx.hall':.5, 'fx.size':.55, 'fx.damp':.45, 'fx.ret':.75,
    'fx.wow':.25, 'fx.hiss':.15, 'fx.sat':.25, 'fx.age':.3 };
  for (let L=0; L<7; L++) q['dm.'+L] = 0;
  for (let d=0; d<NR; d++){ q['m'+d+'.lvl'] = [.75,.62,.6,.55,.7,.6][d]; q['m'+d+'.pan'] = [.45,.58,.62,.4,.5,.5][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.3,.4,.5,.35,.35,.45][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
// strums: 0 rest, 1 down, 2 up, 3 mute, 4 bass, 5 pick
const FOLK = [1,0,1,2,0,2,1,2, 1,0,1,2,0,2,1,2];
const PICKP = [4,5,5,5, 4,5,5,5, 4,5,5,5, 4,5,5,5];
const EIGHT = [1,0,2,0, 1,0,2,0, 1,0,2,0, 1,0,2,0];
function baseState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const G = [
    gtrP([[0,9,1],[4,5,0],[8,0,0],[12,7,0]], PICKP),                         // Am F C G, fingerpicked
    gtrP([[0,2,1],[8,10,0]], FOLK),                                          // Dm Bb, folk strum
    gtrP([[0,0,0],[8,9,0]], FOLK),                                           // C A
    gtrP([[0,4,1],[8,0,0]], EIGHT),                                          // Em C
    gtrP([[0,7,0],[8,2,0]], EIGHT),                                          // G D
    gtrP([[0,7,0],[4,0,0],[8,2,0],[12,7,0]], PICKP),                         // G C D G, fingerpicked
    gtrP([[0,2,6]], [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,3]),                    // D5, sparse
    gtrP([[0,9,1],[4,5,0],[8,0,0],[12,7,0]], EIGHT) ];                       // Am F C G, strummed
  const M = [
    nP([45,T,T,T, 41,T,T,T, 48,T,T,T, 43,T,T,T]),
    nP([50,...H(7), 46,...H(7)]),
    nP([48,...H(7), 45,...H(7)]),
    nP([52,...H(7), 48,...H(7)]),
    nP([55,...H(7), 50,...H(7)]),
    nP([55,59,62,67, 60,64,67,72, 62,66,69,74, 55,59,62,67]),
    nP([38,...H(15)]),
    nP([69,T,T,72, T,T,71,T, 67,T,T,T, 64,T,T,0]) ];
  const B = [
    nP([81,0,0,0, 77,0,0,0, 76,0,0,0, 74,0,0,0]),
    nP([62,0,0,0, 0,0,0,0, 58,0,0,0, 0,0,0,0]),
    nP([76,0,79,0, 83,0,79,0, 72,0,76,0, 79,0,76,0]),
    nP([79,0,83,0, 84,0,0,0, 81,0,78,0, 79,0,0,0]),
    nP([50,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]) ];
  const R = [
    nP([57,T,T,T, 53,T,T,T, 60,T,T,T, 55,T,T,T]),
    nP([62,0,62,65, 69,T,T,0, 70,T,69,T, 67,T,65,0]),
    nP([64,T,0,64, 67,T,0,0, 69,T,T,T, 61,T,T,0]),
    nP([76,74,71,T, 67,T,0,0, 72,71,67,T, 64,T,T,0]),
    nP([74,T,72,71, 72,T,71,69, 71,T,69,67, 69,T,T,0]),
    nP([62,T,T,64, 65,T,64,T, 62,T,T,T, 60,T,62,T]) ];
  const K = [
    kitP(['','','','','','2.......1.......','']),
    kitP(['2.......2.......','....2.......2.1.','..............2.','2...........1...','..1...1...1...1.','','']),
    kitP(['2...2...2...2...','2.1.2.1.2.1.2.11','........2...2.2.','2.......2...2.2.','','','2...............']),
    kitP(['2...2...2...2...','....2.......2...','','','1111111111111111','','']),
    kitP(['2.......2.......','','','','..2...2...2...2.','1...1...1...1...','']),
    kitP(['2.......2.......','','','','1.1.1.1.1.1.1.1.','2..1..2.2..1..1.','2...............']),
    kitP(['','','1111111122222222','','','','...............2']) ];
  const E = [ eP(new Array(16).fill(0)), eP([1,0,0,0, 0,0,0,0, 3,0,0,0, 0,0,0,0]), eP([5,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]) ];
  return { v:1, bpm:84, params:defaultParams(), skin:'broadside', mode:'pattern',
    dev:[ { cur:0, pats:fill(G, emptyGtr) }, { cur:0, pats:fill(M, emptyN) }, { cur:0, pats:fill(B, emptyN) }, { cur:0, pats:fill(R, emptyN) }, { cur:0, pats:fill(K, emptyKit) }, { cur:0, pats:fill(E, emptyE) } ],
    chain:[ { p:[0,-1,-1,-1,-1,-1], bars:2 }, { p:[0,-1,0,-1,-1,-1], bars:4 }, { p:[0,0,0,0,-1,-1], bars:4 }, { p:[7,0,0,0,0,-1], bars:4 }, { p:[0,7,0,0,0,-1], bars:4 }, { p:[0,0,-1,0,-1,-1], bars:2 } ] };
}
const STARTERS = [
  ['apocalyptic','Apocalyptic folk · fingerpicking, chimes, cello'],
  ['martial','Martial folk · strummed minor, snare rolls, trumpet'],
  ['synthfolk','Synth folk · drum machine, strings, cascading trumpet'],
  ['pastoral','Pastoral · harp, recorder, music box'],
  ['ritual','Ritual drone · hurdy-gurdy, bowls, frame drums'],
  ['collapse','Collapse · the noise side, tape and wall'] ];
function starter(name){
  const S = baseState(), P = S.params; S.mode = 'song';
  const C = rows => rows.map(([p, bars]) => ({ p, bars }));
  const mi = i => Object.assign(P, { 'ml.inst':i }, MLP[i]), ri = i => Object.assign(P, { 'rb.inst':i }, RBP[i]), ki = k => Object.assign(P, kitParams(k));
  if (name === 'apocalyptic'){ S.bpm = 76; mi(0); ri(3); Object.assign(P, { 'bl.inst':0, 'bl.wind':.25, 'bl.key':9, 'rb.drone':.35, 'rb.dkey':9, 'et.tex':1, 'et.lvl':.35, 'fx.hall':.6, 'fx.size':.65, 'gt.twelve':.35, 'm3.lvl':.45 }); ki(0);
    S.chain = C([[[0,-1,-1,-1,-1,0],2],[[0,-1,0,-1,-1,0],4],[[0,0,0,0,0,0],4],[[7,0,0,0,0,1],4],[[0,7,0,0,-1,0],4],[[0,-1,0,-1,-1,0],2]]); }
  if (name === 'martial'){ S.bpm = 104; mi(1); ri(0); ki(0); Object.assign(P, { 'bl.inst':1, 'fx.hall':.55, 'fx.size':.6, 'm4.snd':.4, 'm3.lvl':.6, 'gt.bright':.6, 'fx.age':.25 });
    S.chain = C([[[1,-1,-1,-1,1,-1],2],[[1,-1,1,-1,1,-1],4],[[1,1,1,1,1,-1],4],[[2,2,-1,2,1,-1],4],[[1,1,1,1,2,-1],4],[[-1,-1,-1,-1,6,-1],1],[[1,1,1,1,1,-1],4]]); }
  if (name === 'synthfolk'){ S.bpm = 118; mi(1); ri(0); ki(1); Object.assign(P, { 'bl.inst':0, 'g.dtime':3, 'fx.dlv':.45, 'g.dfb':.45, 'fx.hall':.4, 'fx.size':.45, 'm1.lvl':.5, 'm4.lvl':.65, 'fx.wow':.15 });
    S.chain = C([[[3,-1,-1,-1,3,-1],2],[[3,3,-1,-1,3,-1],4],[[3,3,2,3,3,-1],4],[[4,4,2,3,3,-1],4],[[3,3,2,3,3,-1],4]]); }
  if (name === 'pastoral'){ S.bpm = 92; mi(2); ri(5); ki(0); Object.assign(P, { 'bl.inst':4, 'gt.type':1, 'g.swing':.12, 'fx.hall':.45, 'fx.size':.45, 'm1.lvl':.55, 'm3.lvl':.55, 'fx.age':.35 });
    S.chain = C([[[5,-1,-1,-1,-1,-1],2],[[5,5,-1,-1,-1,-1],4],[[5,5,3,4,4,-1],4],[[5,5,3,-1,4,-1],4],[[5,-1,3,4,-1,-1],2]]); }
  if (name === 'ritual'){ S.bpm = 64; mi(0); ri(4); ki(2); Object.assign(P, { 'bl.inst':5, 'bl.decay':.75, 'bl.wind':.15, 'bl.key':2, 'rb.drone':.6, 'rb.dkey':2, 'et.tex':3, 'et.lvl':.45, 'fx.hall':.7, 'fx.size':.8, 'm1.lvl':.5, 'gt.twelve':.4 });
    S.chain = C([[[-1,-1,4,5,-1,0],4],[[-1,6,4,5,5,0],4],[[6,6,4,5,5,2],8],[[-1,-1,4,5,-1,0],4]]); }
  if (name === 'collapse'){ S.bpm = 90; ri(0); ki(1); Object.assign(P, { 'et.tex':7, 'et.lvl':.55, 'et.crush':.35, 'et.motion':.6, 'dr.felt':0, 'fx.sat':.7, 'fx.age':.15, 'fx.hall':.5, 'g.dtime':4, 'fx.dlv':.5, 'g.dfb':.6, 'm5.lvl':.7, 'm4.snd':.5 });
    S.chain = C([[[0,-1,-1,-1,-1,-1],2],[[0,-1,-1,-1,-1,1],2],[[-1,-1,-1,-1,0,1],4],[[-1,-1,1,-1,3,2],4],[[-1,-1,-1,1,3,1],4]]); }
  return S;
}
//CORE>>
