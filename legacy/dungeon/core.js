//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(t*sr));
  const mtof = m => 440*Math.pow(2,(m-69)/12);
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  let seed = 666; const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  const urnd = () => rnd()*0.5 + 0.5;
  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(Math.max(fc,10),sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  let bpm = 72;
  const stepLen = () => sr*15/bpm;
  const FRAME = sr/60;   // the 60 Hz tick old consoles stepped their envelopes and arpeggios on

  // Karplus-Strong string for the harpsichord
  const KSN = 4096, KM = KSN - 1, scratch = new Float32Array(KSN);
  function KS(){
    const b = new Float32Array(KSN); let w = 0, D = 100, g = .996, damp = .3, lp = 0, act = 0;
    return {
      pluck(f, amp, bright, t60, pos){
        damp = 0.04 + (1 - bright)*0.6; D = Math.min(KSN - 4, Math.max(2, sr/f - damp/(1 - damp))); g = Math.pow(10, -3/(t60*f));
        const N = Math.ceil(D), Pp = Math.max(1, Math.round(N*pos)), a = 0.12 + bright*0.85; let s = 0;
        for (let k=0; k<N; k++){ s += (rnd() - s)*a; scratch[k] = s; } for (let k=N-1; k>=Pp; k--) scratch[k] -= scratch[k-Pp];
        for (let k=0; k<N; k++){ const j = (w - N + k + KSN) & KM; b[j] = b[j]*0.2 + scratch[k]*amp; } act = t60*sr*1.3; },
      damp(x){ g *= x; },
      tick(){ if (act <= 0) return 0; act--; let r = w - D; if (r < 0) r += KSN; const i = r | 0, fr = r - i; const x = b[i & KM]*(1 - fr) + b[(i+1) & KM]*fr;
        lp = x*(1 - damp) + lp*damp; const y = lp*g; b[w] = y; w = (w + 1) & KM; return y; }
    };
  }
  const VOW = [[730,1090,2440],[570,840,2410],[300,870,2240]];   // a, o, u
  const QI = [[0,4,7],[0,3,7],[0,4,7,10],[0,3,7,10],[0,2,7],[0,5,7],[0,7],[0,4,7,11],[0,3,6],[0,3,7,14]];
  const SHAPES = [[0],[0,12],[0,7],[0,7,12],[0,3,7],[0,4,7],[0,5,7],[0,3,7,10]];

  // ---------- Poly: a cheap-keyboard voice bank (used by Keys and Pad) ----------
  // 0 choir · 1 strings · 2 organ · 3 flute · 4 brass · 5 synth lead · 6 harpsichord · 7 celesta · 8 synth pad · 9 cheap keyboard
  function Poly(pre){
    const Q = (k,d) => P(pre+'.'+k, d);
    const V = [0,1,2,3,4,5].map(() => ({ f:0, ft:0, on:false, amp:0, t:0, ph:new Float64Array(5), fl:SVF(), fm:[SVF(),SVF(),SVF()], ks:KS(), ks2:KS(),
      mc:new Float64Array(4), mr:new Float64Array(4), y1:new Float64Array(4), y2:new Float64Array(4), mlive:0 }));
    let model = 0, atk = .01, rel = .999, tone = .5, vib = .3, det = .4, glc = 1, bits = 0, cnt = 0, vph = 0, tph = 0, hold = 0, hv = 0, hcnt = 0;
    const GN = [0.6,1.5,1.6,1.1,1.2,1.3,1,1,1.1,1.6];
    function strike(v){
      if (model === 6){ v.ks.pluck(v.f, .7, .85, 2.2, .08); v.ks2.pluck(v.f*2, .35, .9, 1.4, .1); return; }
      if (model === 7){ const R = [1,2,3.01,4.02], A = [1,.2,.06,.03], D = [1.8,.7,.35,.2]; for (let k=0; k<4; k++){ const w = TAU*v.f*R[k]/sr; if (v.f*R[k] > sr*.42){ v.mc[k] = 0; v.mr[k] = 0; v.y1[k] = v.y2[k] = 0; continue; }
        const rr = Math.exp(-6.9078/(D[k]*(0.5 + tone)*sr)), a = A[k]*0.5; v.mc[k] = 2*rr*Math.cos(w); v.mr[k] = rr*rr; v.y1[k] = 0; v.y2[k] = -a*Math.sin(w)/rr; } v.mlive = 3*sr; }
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
            const D = [-det*0.007, 0, det*0.007];
            for (let k=0; k<3; k++){ const d = f*(1 + D[k])/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; x += 2*v.ph[k] - 1 - blep(v.ph[k], d); }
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

  // ---------- Chip: one NES-style channel — pulse duties or the stepped triangle, 60 Hz arpeggios and envelopes ----------
  const ARPS = [[0],[0,4,7],[0,3,7],[0,12],[0,7,12],[0,5,7],[0,3,6]];
  function Chip(){
    let note = 60, cur = 60, on = false, vol = 0, ph = 0, fc = 0, frames = 0, ai = 0, vf = 0, rel = false;
    let wave = 1, arp = 0, aspd = 1, dec = 4, sus = 8, vibD = 0, glide = 0, pwm = 0, dutyI = 0;
    const DUTY = [0.125, 0.25, 0.5];
    return {
      sync(){ wave = P('ch.wave',1); arp = P('ch.arp',0); aspd = P('ch.aspd',1); dec = Math.round(1 + P('ch.dec',.3)*12); sus = Math.round(P('ch.sus',.5)*15);
        vibD = P('ch.vib',.2); glide = P('ch.glide',0); pwm = P('ch.pwm',0); },
      on(m, leg){ note = m; if (glide < 0.02 || !on) cur = m; on = true; rel = false; if (!leg){ vol = 15; frames = 0; ai = 0; } },
      off(){ rel = true; },
      kill(){ on = false; vol = 0; },
      tick(){
        if (!on) return 0;
        if (++fc >= FRAME){ fc = 0; frames++;
          if (frames % aspd === 0) ai++;
          if (rel){ vol = Math.max(0, vol - 3); if (vol === 0) on = false; }
          else if (frames % dec === 0 && vol > sus) vol--;
          if (glide >= 0.02){ const st = 0.15 + (1 - glide)*2; cur += Math.sign(note - cur)*Math.min(Math.abs(note - cur), st); }
          if (pwm > 0.02 && frames % Math.max(1, Math.round(9 - pwm*8)) === 0) dutyI = (dutyI + 1) % 3;
        }
        const A = ARPS[arp] || ARPS[0], off = A[ai % A.length];
        const vib = frames > 14 ? vibD*0.6*Math.sin(frames*0.55) : 0;
        const f = mtof(cur + off + vib); ph += f/sr; if (ph >= 1) ph -= 1;
        let s;
        if (wave === 3){ const i = Math.floor(ph*32); s = ((i < 16 ? i : 31 - i)/7.5 - 1); return s*0.5*(vol > 0 ? 1 : 0); }
        const duty = pwm > 0.02 ? DUTY[dutyI] : DUTY[wave] || 0.25;
        s = ph < duty ? 1 : -1;
        return s*(vol/15)*0.4;
      }
    };
  }

  // ---------- Bass: drone, synth bass, organ pedal, chip triangle, sub ----------
  function Bass(){
    let f = 55, ft = 55, gate = false, env = 0, fe = 0, t = 0, ph = new Float64Array(3), lph = 0;
    const fl = SVF();
    let model = 0, atk = .01, rel = .999, cut = .3, envA = .4, fdec = .999, glc = 1, drv = .2, cnt = 0;
    return {
      sync(){ model = P('bs.inst',0); atk = 1/((0.003 + Math.pow(P('bs.att',.2),2)*2.5)*sr); rel = tc(0.02 + Math.pow(P('bs.rel',.3),2)*3);
        cut = P('bs.cut',.3); envA = P('bs.env',.4); fdec = tc(0.04 + Math.pow(P('bs.dec',.3),2)*1.2); drv = P('bs.drive',.2);
        const gl = P('bs.glide',0); glc = gl < .02 ? 1 : 1 - tc(0.003 + gl*gl*0.3); },
      on(m, leg){ ft = mtof(m); if (glc === 1 || !leg || env < .02) f = ft; gate = true; if (!leg){ fe = 1; t = 0; } },
      off(){ gate = false; },
      tick(){
        env = gate ? Math.min(1, env + atk) : env*rel; if (env < 1e-5 && !gate){ env = 0; return 0; }
        f += (ft - f)*glc; fe *= fdec; t += 1/sr; lph += 0.07/sr; if (lph >= 1) lph -= 1;
        let x = 0;
        if (model === 0 || model === 1){
          const d1 = f/sr, d2 = f*1.006/sr, d3 = f*0.5/sr; ph[0] += d1; ph[1] += d2; ph[2] += d3; for (let k=0; k<3; k++) if (ph[k] >= 1) ph[k] -= 1;
          x = (2*ph[0] - 1 - blep(ph[0], d1)) + (model === 0 ? (2*ph[1] - 1 - blep(ph[1], d2)) : (ph[1] < .5 ? 1 : -1)*0.7) + (ph[2] < .5 ? .6 : -.6);
          if ((cnt++ & 15) === 0){ const sw = model === 0 ? 0.6*Math.sin(TAU*lph) : 0; fl.set(Math.min(sr*.4, 40*Math.pow(2, cut*7.5 + fe*envA*4.5 + sw)), model === 0 ? 0.9 : 1.3); }
          fl.run(x*0.4); x = Math.tanh(fl.lp*(1 + drv*5))/(1 + drv*1.2)*1.3;
        } else if (model === 2){ const d = f/sr; ph[0] += d; if (ph[0] >= 1) ph[0] -= 1; const a = TAU*ph[0]; x = (Math.sin(a) + Math.sin(2*a)*0.5*(0.4 + cut) + Math.sin(3*a)*0.15*cut)*0.55; }
        else if (model === 3){ const d = f/sr; ph[0] += d; if (ph[0] >= 1) ph[0] -= 1; const i = Math.floor(ph[0]*32); x = ((i < 16 ? i : 31 - i)/7.5 - 1)*0.6; }
        else { const d = f/sr; ph[0] += d; if (ph[0] >= 1) ph[0] -= 1; x = Math.tanh(Math.sin(TAU*ph[0])*(1 + drv*3))*0.75; }
        return x*env*0.7;
      }
    };
  }

  // ---------- Drums: dungeon war drums, Keller machine, 8-bit noise channel, cheap keyboard rhythm ----------
  function Drums(){
    let kit = 0, kf = 55, sf = 180, dec = .5, grit = .2, tpF = 73, dark = 1, fc = 0;
    const k = { ph:0, a:0, pe:0, n:0, v:0 }, s = { p1:0, ta:0, na:0, v:0 }, h = { a:0, t:9, v:0 }, o = { a:0, t:9 }, tm = { ph:new Float64Array(5), a:0, pe:0, v:0 }, pc = { a:0, p1:0, p2:0, t:9 }, cy = { a:0, t:9, ph:new Float64Array(6) };
    const kN = SVF(), sH = SVF(), sW = SVF(), hF = [SVF(),SVF(),SVF(),SVF()], hH = SVF(), cbB = SVF(), out = SVF(), clp = SVF();
    hF[0].set(3000,9); hF[1].set(4500,9); hF[2].set(6200,9); hF[3].set(8100,9); sW.set(4800,1.1); clp.set(1150,2.2); cbB.set(1200,3);
    const HF = [205.3,304.4,369.6,522.7,540,800], GR = [1,1.42,2.1,2.7,3.3,4.4], TR = [1,1.5,1.99,2.44,2.9], TA = [1,.6,.4,.25,.15];
    let lfsr = 1, lfc = 0, nzv = 1;
    let kdec = .99, sdec = .99, hdec = .99, odec = .999, tdec = .999, pdec = .99, cdec = .999, bh = 0, bv = 0;
    // 8-bit state: per-voice stepped volumes
    const n8 = { k:0, s:0, h:0, o:0, t:0, p:0, c:0, kp:0, tp:0, pp:0 };
    function lf(period, short){ if (++lfc >= period){ lfc = 0; const bit = (lfsr ^ (lfsr >> (short ? 6 : 1))) & 1; lfsr = (lfsr >> 1) | (bit << 14); nzv = (lfsr & 1) ? 1 : -1; } return nzv; }
    return {
      sync(){ kit = P('dr.kit',0); dec = P('dr.decay',.5); grit = P('dr.grit',.2); tpF = mtof(P('dr.timp',38));
        kf = (kit === 0 ? 42 : 45) + P('dr.tune',.4)*35; sf = 150 + P('dr.snare',.45)*140;
        kdec = tc(kit === 0 ? 0.5 + dec*0.9 : kit === 1 ? 0.25 + dec*0.4 : 0.1 + dec*0.12);
        sdec = tc(kit === 3 ? 0.07 : 0.12 + dec*0.25); hdec = tc(kit === 0 ? 0.15 : kit === 3 ? 0.025 : 0.04); odec = tc(kit === 0 ? 0.5 + dec*0.6 : 0.25 + dec*0.4);
        tdec = tc(kit === 0 ? 1 + dec*2.4 : kit === 3 ? 0.12 : 0.25 + dec*0.3); pdec = tc(kit === 0 ? 0.5 + dec*1.2 : kit === 1 ? 0.12 : 0.08); cdec = tc(kit === 0 ? 4 + dec*6 : 0.8 + dec*1.2);
        sH.set(kit === 1 ? 1800 : 1400, 0.8); hH.set(6800, 0.8); kN.set(kit === 0 ? 350 : 900, 0.7);
        dark = P('dr.dark',.2); out.set(18000*Math.pow(2, -dark*3.2), 0.7); },
      trig(L, vel){
        if (kit === 2){ const v = vel > .7 ? 15 : 9; if (L === 0){ n8.k = v; n8.kp = 0; } else if (L === 1) n8.s = v; else if (L === 2) n8.h = v; else if (L === 3) n8.o = v; else if (L === 4){ n8.t = v; n8.tp = 0; } else if (L === 5){ n8.p = v; n8.pp = 0; } else n8.c = v; return; }
        switch(L){
          case 0: k.a = vel; k.pe = 1; k.n = vel; k.ph = 0; break;
          case 1: s.ta = vel; s.na = vel; s.v = vel; break;
          case 2: h.a = vel; h.t = 0; h.v = vel; break;
          case 3: o.a = vel; o.t = 0; h.a = 0; break;
          case 4: tm.a = vel; tm.pe = 1; tm.v = vel; break;
          case 5: pc.a = vel; pc.t = 0; break;
          case 6: cy.a = vel; cy.t = 0; break;
        }
      },
      tick(){
        let x = 0; const nz = rnd();
        if (kit === 2){
          if (++fc >= FRAME){ fc = 0; if (n8.k) { n8.k--; n8.kp++; } if (n8.s) n8.s--; if (n8.h) n8.h = Math.max(0, n8.h - 4); if (n8.o) n8.o = Math.max(0, n8.o - 1); if (n8.t){ n8.t--; n8.tp++; } if (n8.p){ n8.p = Math.max(0, n8.p - 2); n8.pp++; } if (n8.c && (fc + Math.random()) > 0.5) n8.c--; }
          if (n8.k){ k.ph += mtof(48 - n8.kp*4 - P('dr.tune',.4)*8)/sr; if (k.ph >= 1) k.ph -= 1; const i = Math.floor(k.ph*32); x += ((i < 16 ? i : 31 - i)/7.5 - 1)*(n8.k/15)*0.6; }
          if (n8.t){ tm.ph[0] += mtof(52 - n8.tp*2)/sr; if (tm.ph[0] >= 1) tm.ph[0] -= 1; const i = Math.floor(tm.ph[0]*32); x += ((i < 16 ? i : 31 - i)/7.5 - 1)*(n8.t/15)*0.45; }
          if (n8.s) x += lf(14, false)*(n8.s/15)*0.35;
          else if (n8.h) x += lf(3, true)*(n8.h/15)*0.25;
          else if (n8.o) x += lf(3, false)*(n8.o/15)*0.22;
          else if (n8.c) x += lf(40, false)*(n8.c/15)*0.3;
          if (n8.p){ pc.p1 += mtof(84 + (n8.pp > 3 ? 5 : 0))/sr; if (pc.p1 >= 1) pc.p1 -= 1; x += (pc.p1 < .25 ? 1 : -1)*(n8.p/15)*0.15; }
          return x*1.9;
        }
        if (k.a > 1e-4){ k.pe *= kit === 0 ? 0.9994 : 0.9988; const dep = kit === 0 ? 0.5 : kit === 1 ? 3.5 : 1.5; k.ph += kf*(1 + k.pe*k.pe*dep)/sr; if (k.ph >= 1) k.ph -= 1;
          kN.run(nz); x += Math.sin(TAU*k.ph)*k.a*1.15 + kN.lp*k.n*(kit === 0 ? 0.8 : 0.3); k.a *= kdec; k.n *= 0.996; }
        if (s.ta > 1e-4 || s.na > 1e-4){
          if (kit === 1){ // clap
            s.p1 += 1/sr; const ph = s.p1 < 0.032 ? (s.p1 % 0.0105)/0.0105 : 1, e = s.p1 < 0.032 ? Math.exp(-ph*5) : 1; clp.run(nz); x += clp.bp*s.na*e*1.6; if (s.p1 >= 0.032) s.na *= 0.9996; if (s.na < 1e-4) s.p1 = 0; s.ta = 0;
          } else { s.p1 += sf/sr; if (s.p1 >= 1) s.p1 -= 1; sH.run(nz); sW.run(nz);
            x += Math.sin(TAU*s.p1)*s.ta*0.55 + sH.hp*s.na*0.6 + (kit === 0 ? sW.bp*s.na*0.9 : 0); s.ta *= 0.9985; s.na *= sdec; } }
        if (h.a > 1e-4){ h.t += 1/sr;
          if (kit === 0){ const flutter = 0.5 + 0.5*Math.sin(h.t*TAU*(28 + 10*Math.sin(h.t*7))); let j = 0; for (const f of hF){ f.run(nz); j += f.bp; } x += j*h.a*flutter*1.1; }
          else if (kit === 1){ let sq = 0; for (let i=0; i<6; i++){ cy.ph[i] += HF[i]*1.2/sr; if (cy.ph[i] >= 1) cy.ph[i] -= 1; sq += cy.ph[i] < .5 ? 1 : -1; } hH.run(sq*0.15 + nz*0.3); x += hH.hp*h.a*2; }
          else { hH.run(nz); x += hH.hp*h.a*1.2; }
          h.a *= hdec; }
        if (o.a > 1e-4){ o.t += 1/sr;
          if (kit === 0){ const fl = 0.5 + 0.5*Math.sin(o.t*TAU*18); let j = 0; for (const f of hF){ f.run(nz); j += f.bp; } x += j*o.a*fl*0.9; }
          else { let sq = 0; for (let i=0; i<6; i++){ cy.ph[i] += HF[i]*1.2/sr; if (cy.ph[i] >= 1) cy.ph[i] -= 1; sq += cy.ph[i] < .5 ? 1 : -1; } hH.run(sq*0.12 + nz*0.35); x += hH.hp*o.a*1.4; }
          o.a *= odec; }
        if (tm.a > 1e-4){ tm.pe *= 0.9996;
          if (kit === 0){ for (let q=0; q<5; q++){ tm.ph[q] += tpF*TR[q]*(1 + tm.pe*0.02)/sr; if (tm.ph[q] >= 1) tm.ph[q] -= 1; x += Math.sin(TAU*tm.ph[q])*TA[q]*tm.a*Math.pow(tm.a, q*0.3)*0.55; } }
          else { tm.ph[0] += tpF*(kit === 3 ? 2 : 1)*(1 + tm.pe*0.7)/sr; if (tm.ph[0] >= 1) tm.ph[0] -= 1; x += Math.sin(TAU*tm.ph[0])*tm.a*0.8; }
          tm.a *= tdec; }
        if (pc.a > 1e-4){ pc.t += 1/sr;
          if (kit === 0){ pc.p1 += 1180/sr; pc.p2 += 1180*2.74/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; x += (Math.sin(TAU*pc.p1) + Math.sin(TAU*pc.p2)*0.6 + nz*Math.exp(-pc.t/0.002))*pc.a*0.35; }
          else if (kit === 1){ let j = 0; for (const f of hF){ f.run(nz); j += f.bp; } x += j*pc.a*1.2; }
          else { pc.p1 += 540/sr; pc.p2 += 800/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; cbB.run(((pc.p1 < .5 ? 1 : -1) + (pc.p2 < .5 ? 1 : -1))*0.5); x += cbB.bp*pc.a*1.1; }
          pc.a *= pdec; }
        if (cy.a > 1e-4){ cy.t += 1/sr;
          if (kit === 0){ let g = 0; for (let q=0; q<6; q++){ cy.ph[q] += 78*GR[q]/sr; if (cy.ph[q] >= 1) cy.ph[q] -= 1; g += Math.sin(TAU*cy.ph[q])/(q + 1); } x += g*cy.a*Math.min(1, cy.t/0.25)*0.6; }
          else { hH.run(nz); x += hH.hp*cy.a*0.9; }
          cy.a *= cdec; }
        x = Math.tanh(x*(1 + grit*4))/(1 + grit*1.2);
        if (kit === 3){ if (++bh >= 3){ bh = 0; bv = Math.round(x*48)/48; } x = bv; }
        out.run(x); return out.lp;
      }
    };
  }

  // ---------- Atmos: cave, wind, night forest, fire, rain, storm, crypt; tape slices or a ghostly moan ----------
  function Atmos(){
    let tex = 0, lvl = .5, motion = .4, act = false, fade = 0, ph1 = 0, ph2 = 0, gust = 0, gustT = 0, crk = 0, cnt = 0, ev = 0, evT = 0;
    const f1 = SVF(), f2 = SVF(), f3 = SVF(), tone = SVF(), dr = SVF();
    const drop = { t:9, f:0, ph:0, a:0 }, cr = { ph:0, t:0, on:0, a:0 }, frog = { t:9, ph:0, f:0, a:0 }, th = { a:0 };
    let buf = null, tpos = 0, tstart = 0, tend = 0, tact = false, tfade = 0, rate = 1, rev = false, lenF = 1;
    const moan = { t:9, dur:1, f0:200, ph:0 }; const mf = [SVF(),SVF()];
    return {
      load(d){ buf = d; },
      sync(){ tex = P('at.tex',0); lvl = P('at.lvl',.5); motion = P('at.motion',.4); tone.set(400*Math.pow(2, P('at.tone',.6)*5.5), 0.7);
        rate = Math.pow(2, (P('at.pitch',.5) - .5)*2); rev = P('at.rev',0) > .5; lenF = 0.15 + P('at.len',1)*0.85; },
      active(on){ act = on; },
      slice(i){
        if (buf){ const sl = buf.length/8; tstart = i*sl; tend = tstart + sl*lenF; tpos = rev ? tend - 1 : tstart; tact = true; tfade = 0; return; }
        moan.t = 0; moan.dur = (0.8 + urnd()*1.2)*lenF; moan.f0 = mtof(43 + [0,3,5,7,10,12,15,17][i % 8]);
      },
      tick(){
        let y = 0; const nz = rnd();
        fade += ((act && tex > 0 ? 1 : 0) - fade)*0.00008;
        if (fade > 1e-4){
          const mr = 0.03 + motion*0.4; ph1 += mr/sr; if (ph1 >= 1) ph1 -= 1; ph2 += mr*0.37/sr; if (ph2 >= 1) ph2 -= 1;
          if (--gustT <= 0){ gustT = sr*(0.3 + urnd()*1.5); gust = urnd(); } crk += (gust - crk)*0.00005;
          const upd = (cnt++ & 31) === 0; let t = 0;
          if (tex === 1 || tex === 7){ // cave drips (and crypt)
            if (--evT <= 0){ evT = sr*(0.3 + urnd()*2.5)/(0.4 + motion); drop.t = 0; drop.f = 900 + urnd()*1800; drop.a = 0.45 + urnd()*0.6; }
            if (drop.t < 0.25){ drop.t += 1/sr; const f = drop.f*(1 + 1.8*Math.min(1, drop.t/0.012)); drop.ph += f/sr; if (drop.ph >= 1) drop.ph -= 1; t += Math.sin(TAU*drop.ph)*drop.a*Math.exp(-drop.t/0.045); }
            if (upd) f1.set(90, 0.7); f1.run(nz); t += f1.lp*0.5*(0.6 + 0.4*Math.sin(TAU*ph2));
            if (tex === 7){ if (urnd() > 0.99997) th.a = 0.5 + urnd()*0.4; if (th.a > 1e-3){ let j = 0; f2.set(3200, 8); f2.run(nz); f3.set(5100, 8); f3.run(nz); j = f2.bp + f3.bp; t += j*th.a*(0.5 + 0.5*Math.sin(TAU*ph1*400)); th.a *= 0.99985; } }
          } else if (tex === 2){ if (upd) f1.set(250 + 1100*(0.5 + 0.5*Math.sin(TAU*ph1))*(0.4 + crk), 2.5 + motion*3); f1.run(nz); t = f1.bp*(0.5 + crk)*1.6; }
          else if (tex === 3){ // night forest: crickets and frogs
            cr.ph += 4300/sr; if (cr.ph >= 1) cr.ph -= 1; cr.t += 1/sr; const chirp = (Math.sin(TAU*cr.t*3.1) > 0.3 ? 1 : 0)*(0.5 + 0.5*Math.sin(TAU*cr.t*42) > 0.2 ? 1 : 0);
            cr.a += (chirp - cr.a)*0.01; t += Math.sin(TAU*cr.ph)*cr.a*0.16;
            if (--evT <= 0){ evT = sr*(0.8 + urnd()*3)/(0.4 + motion); frog.t = 0; frog.f = 320 + urnd()*260; frog.a = 0.25 + urnd()*0.25; }
            if (frog.t < 0.3){ frog.t += 1/sr; frog.ph += 28/sr; if (frog.ph >= 1) frog.ph -= 1; if (upd) f2.set(frog.f, 4); f2.run(frog.ph < 0.15 ? 1 : 0); t += f2.bp*frog.a*Math.sin(PI*frog.t/0.3)*1.6; }
            if (upd) f1.set(400, 0.6); f1.run(nz); t += f1.lp*0.06;
          } else if (tex === 4){ if (upd) f1.set(180, 0.7); f1.run(nz); t = f1.lp*0.9*(0.6 + 0.4*Math.sin(TAU*ph2)); if (urnd() > 0.9993) f2.set(1500 + urnd()*3000, 3); f2.run(urnd() > 0.9993 ? rnd()*8 : 0); t += f2.bp*0.6; }
          else if (tex === 5 || tex === 6){ if (upd) f1.set(3500, 0.6); f1.run(nz); t = f1.lp*0.22; if (urnd() > 0.9985) f2.set(2000 + urnd()*4000, 6); f2.run(urnd() > 0.9985 ? rnd()*6 : 0); t += f2.bp*0.5;
            if (tex === 6){ if (urnd() > 0.99996) th.a = 0.6 + urnd()*0.4; if (th.a > 1e-3){ if (upd) f3.set(60 + 200*th.a, 0.7); f3.run(nz); t += f3.lp*th.a*3; th.a *= 0.99996; } } }
          y += t*lvl*fade*2.6;
        }
        if (tact && buf){
          const i = tpos | 0, i2 = Math.min(buf.length - 1, i + 1), s = buf[i] + (buf[i2] - buf[i])*(tpos - i);
          tfade = Math.min(1, tfade + 1/(0.004*sr)); const rem = rev ? tpos - tstart : tend - tpos, tail = Math.min(1, rem/(0.008*sr*rate));
          y += s*tfade*Math.max(0, tail)*1.2; tpos += rev ? -rate : rate; if (rem <= 0 || tpos >= buf.length - 1 || tpos < 0) tact = false;
        }
        if (moan.t < moan.dur){ moan.t += 1/sr; const k = moan.t/moan.dur, f = moan.f0*(1.15 - 0.3*k)*(1 + 0.012*Math.sin(TAU*moan.t*5.5)); moan.ph += f/sr; if (moan.ph >= 1) moan.ph -= 1;
          const x = 2*moan.ph - 1 + nz*0.25; mf[0].set(570 - 270*k, 8); mf[1].set(840 + 30*k, 10); mf[0].run(x); mf[1].run(x);
          y += (mf[0].bp + mf[1].bp*0.6)*Math.sin(PI*k)*0.8; }
        tone.run(y); return tone.lp;
      }
    };
  }

  // ---------- sequencer, mixer, effects ----------
  const NR = 6;
  const keys = Poly('k'), pad = Poly('p'), chip = Chip(), bass = Bass(), drm = Drums(), atm = Atmos();
  const OFF = {}, pat = new Array(NR).fill(null), pend = new Array(NR).fill(null);
  let playing = false, step = 0, count = 0, swing = 0, aud = [0,0,0,0];
  const gain = new Float64Array(NR), rf = [0,1,2,3,4,5].map(() => SVF());
  const xfL = SVF(), xfR = SVF(), dtL = SVF(), dtR = SVF(), ageL = SVF(), ageR = SVF(), hissF = SVF();
  const DB = Math.ceil(sr*2.6), dbL = new Float32Array(DB), dbR = new Float32Array(DB); let dw = 0;
  const rsc = sr/44100, FD = [1557,1867,2111,2357,2687,2953,3251,3571].map(n => ({ b:new Float32Array(Math.round(n*rsc*1.4)), i:0, lp:0 }));
  const yv = new Float64Array(8);
  const MW = 4096, mwL = new Float32Array(MW), mwR = new Float32Array(MW); let mw = 0, wph = 0, fph = 0, cph = 0, ci = 0, chL = 0, chR = 0;
  const mtap = (b, d) => { let r = mw - d; if (r < 0) r += MW; const i = r | 0, i2 = (i + 1) & (MW - 1); return b[i] + (b[i2] - b[i])*(r - i); };
  const CB = 4096, cbL = new Float32Array(CB), cbR = new Float32Array(CB); let cw = 0;
  const ctap = (b, d) => { let r = cw - d; if (r < 0) r += CB; const i = r | 0, i2 = (i + 1) & (CB - 1); return b[i] + (b[i2] - b[i])*(r - i); };
  hissF.set(6000, 0.7);
  const keyNotes = (m, shape) => (SHAPES[shape] || SHAPES[0]).map(i => m + i);
  function padNotes(r, q){ const root = 47 + r + P('p.reg',0)*12, iv = QI[q] || QI[0], n = iv.map(i => root + i); if (n.length < 4) n.push(root + 12); n.unshift(root - 12); return n.slice(0, 5); }

  function applyRow(d){ if (d === 0 && !pat[0]) keys.off(); if (d === 1 && !pat[1]) pad.off(); if (d === 2 && !pat[2]) chip.off(); if (d === 3 && !pat[3]) bass.off(); }
  function tick(){
    const len = stepLen(), sh = swing*0.34, st = step, sd = len*((st & 1) ? 1-sh : 1+sh);
    if (st === 0) for (let d=0; d<NR; d++) if (pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; applyRow(d); }
    const prevHeld = (q, k) => q[(st + 15) & 15] !== 0;
    const kq = pat[0]; if (kq){ const v = kq.n[st]; if (v > 0) keys.play(keyNotes(v, P('k.chord',0))); else if (v === 0) keys.off(); }
    const pq = pat[1]; if (pq){ const r = pq.r[st]; if (r > 0) pad.play(padNotes(r - 1, pq.q[st])); else if (r === -1) pad.off(); }
    const cq = pat[2]; if (cq){ const v = cq.n[st]; if (v > 0) chip.on(v, prevHeld(cq.n) && P('ch.glide',0) >= .02); else if (v === 0) chip.off(); }
    const bq = pat[3]; if (bq){ const v = bq.n[st]; if (v > 0) bass.on(v, prevHeld(bq.n)); else if (v === 0) bass.off(); }
    const dq = pat[4]; if (dq) for (let L=0; L<7; L++){ const x = dq.l[L][st]; if (x && !P('dm.'+L,0)) drm.trig(L, x === 2 ? 1 : 0.55); }
    const aq = pat[5]; if (aq){ const v = aq.v[st]; if (v > 0) atm.slice(v - 1); }
    post({t:'s', s:st});
    count += sd; step = (st + 1) & 15;
  }
  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; if (m.k === 'g.swing') swing = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'buf': atm.load(m.data); break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; applyRow(m.d); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; count = 0; playing = true; break;
        case 'stop': playing = false; keys.off(); pad.off(); chip.kill(); bass.off(); post({t:'s', s:-1}); break;
        case 'key': keys.sync(); keys.play(keyNotes(m.midi, P('k.chord',0))); aud[0] = sr*0.7; break;
        case 'chord': pad.sync(); pad.play(padNotes(m.r - 1, m.q)); aud[1] = sr*1.2; break;
        case 'chip': chip.sync(); chip.on(m.midi, false); aud[2] = sr*0.5; break;
        case 'bass': bass.sync(); bass.on(m.midi, false); aud[3] = sr*0.6; break;
        case 'hit': drm.sync(); drm.trig(m.v, 1); break;
        case 'slice': atm.sync(); atm.slice(m.v); break;
      }
    },
    render(Lo,Ro,n){
      atm.active(playing && !!pat[5]);
      keys.sync(); pad.sync(); chip.sync(); bass.sync(); drm.sync(); atm.sync();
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
      const cho = P('fx.chorus',.2), crush = P('fx.crush',0), chold = 1 + Math.floor(crush*crush*24), cq = Math.pow(2, 15 - crush*11);
      const dlv = P('fx.dlv',.3), dfb = P('g.dfb',.4)*0.88; let dlen = Math.round(P('g.dtime',6)*sl); if (dlen > DB-2) dlen = DB-2;
      const dtone = 500*Math.pow(2, P('fx.dtone',.45)*5); dtL.set(dtone, 0.7); dtR.set(dtone, 0.7);
      const hv = P('fx.hall',.55), t60 = 1.5 + Math.pow(P('fx.size',.65),2)*18, damp = 0.15 + (1 - P('fx.damp',.4))*0.65;
      const fdg = FD.map(L => Math.pow(10, -3*L.b.length/(t60*sr)));
      const rr = P('fx.ret',.75), retG = rr*rr/0.5625;
      const wow = P('fx.wow',.3), hiss = P('fx.hiss',.25), sat = P('fx.sat',.3), age = P('fx.age',.35);
      const ac = 18000*Math.pow(2, -age*2.8); ageL.set(ac, 0.7); ageR.set(ac, 0.7);
      const sig = new Float64Array(NR);
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        if (!playing){ for (let d=0; d<4; d++) if (aud[d] > 0 && --aud[d] <= 0){ if (d === 0) keys.off(); else if (d === 1) pad.off(); else if (d === 2) chip.off(); else bass.off(); } }
        sig[0] = keys.tick(); sig[1] = pad.tick(); sig[2] = chip.tick(); sig[3] = bass.tick(); sig[4] = drm.tick(); sig[5] = atm.tick();
        let cl=0, cr=0, bl=0, br=0;
        for (let d=0; d<NR; d++){
          gain[d] += (tg[d]-gain[d])*0.003;
          let s = sig[d];
          if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; const x = snd[d], L = s*pl[d], R = s*pr[d];
          cl += L*(1-x); cr += R*(1-x); bl += L*x; br += R*x;
        }
        if (crush > 0.005){ if (++ci >= chold){ ci = 0; chL = Math.round(bl*cq)/cq; chR = Math.round(br*cq)/cq; } bl = chL; br = chR; }
        if (fOn){ xfL.run(bl); xfR.run(br); bl = hp ? xfL.hp : xfL.lp; br = hp ? xfR.hp : xfR.lp; }
        cbL[cw] = bl; cbR[cw] = br;
        if (cho > 0.005){ cph += 0.45/sr; if (cph >= 1) cph -= 1; const b = 0.011*sr, dd = 0.003*sr;
          const wl = ctap(cbL, b + dd*Math.sin(TAU*cph)), wr = ctap(cbR, b + dd*Math.sin(TAU*cph + PI/2)); bl = bl*(1 - cho*0.4) + wl*cho*0.8; br = br*(1 - cho*0.4) + wr*cho*0.8; }
        cw = (cw + 1) & (CB - 1);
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
const ROWS = ['Keys','Pad','Chip','Bass','Drums','Atmosphere'];
const QN = ['Major','Minor','7','Minor 7','Sus2','Sus4','Power (5)','Major 7','Diminished','Minor add9'];
const QS = ['','m','7','m7','sus2','sus4','5','maj7','dim','m9'];
const INST = ['Choir','Strings','Organ','Flute','Brass','Synth lead','Harpsichord','Celesta','Synth pad','Cheap keyboard'];
const IPRE = [ { att:.5, rel:.55, tone:.25, vib:.35, det:.45, glide:0 }, { att:.55, rel:.5, tone:.4, vib:.25, det:.5, glide:0 }, { att:.05, rel:.15, tone:.5, vib:.35, det:0, glide:0 },
  { att:.2, rel:.3, tone:.5, vib:.4, det:.4, glide:.05 }, { att:.25, rel:.3, tone:.55, vib:.3, det:0, glide:0 }, { att:.05, rel:.25, tone:.5, vib:.3, det:.5, glide:.15 },
  { att:0, rel:.2, tone:.6, vib:0, det:0, glide:0 }, { att:0, rel:.3, tone:.6, vib:0, det:0, glide:0 }, { att:.6, rel:.6, tone:.4, vib:.1, det:.5, glide:0 }, { att:.02, rel:.15, tone:.3, vib:.2, det:0, glide:0 } ];
const SHN = ['Single','Octave','Fifth','Power','Minor','Major','Sus4','Minor 7'];
const CHW = ['Pulse 12.5%','Pulse 25%','Pulse 50%','Triangle'];
const ARPN = ['Off','Major','Minor','Octave','Power','Sus4','Diminished'];
const BSN = ['Drone','Synth bass','Organ pedal','Chip triangle','Sub'];
const BSP = [ { 'bs.att':.6, 'bs.rel':.6, 'bs.cut':.3, 'bs.env':.1, 'bs.dec':.5, 'bs.drive':.2, 'bs.glide':.1 }, { 'bs.att':.02, 'bs.rel':.12, 'bs.cut':.3, 'bs.env':.55, 'bs.dec':.25, 'bs.drive':.35, 'bs.glide':0 },
  { 'bs.att':.15, 'bs.rel':.3, 'bs.cut':.4, 'bs.env':0, 'bs.dec':.5, 'bs.drive':0, 'bs.glide':0 }, { 'bs.att':0, 'bs.rel':.05, 'bs.cut':.5, 'bs.env':0, 'bs.dec':.5, 'bs.drive':0, 'bs.glide':0 },
  { 'bs.att':.1, 'bs.rel':.3, 'bs.cut':.5, 'bs.env':0, 'bs.dec':.5, 'bs.drive':.25, 'bs.glide':.05 } ];
const KITN = ['Dungeon · war drums','Keller · dance machine','8-bit · noise channel','Cheap keyboard rhythm'];
const LANEK = [ ['War drum','Snare','Chains','Rattle','Timpani','Anvil','Gong'], ['Kick','Clap','Hat','Open hat','Tom','Tambourine','Crash'],
  ['Kick','Snare','Hat','Open hat','Tom','Blip','Crash'], ['Kick','Snare','Hat','Open hat','Tom','Cowbell','Cymbal'] ];
const KITP = [ { 'dr.tune':.35, 'dr.snare':.4, 'dr.decay':.55, 'dr.grit':.15, 'dr.dark':.3 }, { 'dr.tune':.45, 'dr.snare':.5, 'dr.decay':.4, 'dr.grit':.35, 'dr.dark':.15 },
  { 'dr.tune':.4, 'dr.snare':.5, 'dr.decay':.4, 'dr.grit':0, 'dr.dark':0 }, { 'dr.tune':.45, 'dr.snare':.5, 'dr.decay':.35, 'dr.grit':.1, 'dr.dark':.25 } ];
const TEXN = ['None','Cave drips','Wind','Night forest','Fire','Rain','Thunderstorm','Crypt'];
const emptyN = () => ({ n:new Array(16).fill(0) });
const nP = n => ({ n:n.slice() });
const emptyPad = () => ({ r:new Array(16).fill(0), q:new Array(16).fill(0) });
const padP = chords => { const g = emptyPad(); chords.forEach(([i, pc, q]) => { g.r[i] = pc < 0 ? -1 : pc + 1; g.q[i] = q || 0; }); return g; };
const emptyKit = () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) });
const kitP = lanes => { const q = emptyKit(); lanes.forEach((s,L) => { if (s) [...s].forEach((c,i) => { if (i < 16) q.l[L][i] = c === '.' ? 0 : +c; }); }); return q; };
const emptyA = () => ({ v:new Array(16).fill(0) });
const aP = v => ({ v:v.slice() });
const T = -1, H = h => new Array(h).fill(-1);
const instSet = (pre, i) => { const o = { [pre+'.inst']:i }; for (const [k,v] of Object.entries(IPRE[i])) o[pre+'.'+k] = v; return o; };
function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    ...instSet('k', 3), 'k.chord':0, 'k.bits':.15,
    ...instSet('p', 0), 'p.reg':0, 'p.bits':.15,
    'ch.wave':1, 'ch.arp':0, 'ch.aspd':1, 'ch.dec':.3, 'ch.sus':.5, 'ch.vib':.25, 'ch.glide':0, 'ch.pwm':0,
    'bs.inst':0, ...BSP[0],
    'dr.kit':0, ...KITP[0], 'dr.timp':38,
    'at.tex':1, 'at.lvl':.45, 'at.tone':.6, 'at.motion':.4, 'at.pitch':.5, 'at.rev':0, 'at.len':1,
    'fx.hall':.55, 'fx.size':.65, 'fx.damp':.4, 'g.dtime':6, 'g.dfb':.4, 'fx.dtone':.45, 'fx.dlv':.3, 'fx.chorus':.2, 'fx.crush':0, 'fx.cut':1, 'fx.res':.2, 'fx.hp':0, 'fx.ret':.75,
    'fx.wow':.3, 'fx.hiss':.25, 'fx.sat':.3, 'fx.age':.35 };
  for (let L=0; L<7; L++) q['dm.'+L] = 0;
  for (let d=0; d<NR; d++){ q['m'+d+'.lvl'] = [.65,.6,.6,.7,.7,.6][d]; q['m'+d+'.pan'] = [.56,.46,.6,.5,.5,.5][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.45,.5,.3,.25,.35,.45][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
function baseState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const K = [
    nP([62,T,T,65, 64,T,62,T, 60,T,T,T, 62,T,T,0]),
    nP([74,0,0,72, 0,0,69,0, 70,0,0,69, 0,0,65,0]),
    nP([72,T,74,76, 77,T,76,74, 72,T,T,67, 69,T,T,0]),
    nP([62,0,65,0, 69,0,67,65, 62,0,65,0, 70,T,69,0]),
    nP([62,...H(7), 61,...H(7)]) ];
  const PD = [
    padP([[0,2,1],[8,10,0]]),
    padP([[0,2,1],[4,0,0],[8,10,0],[12,9,0]]),
    padP([[0,5,0],[4,9,1],[8,10,0],[12,0,0]]),
    padP([[0,2,1],[8,10,0]]),
    padP([[0,2,1],[8,10,0],[12,9,0]]),
    padP([[0,2,1],[4,10,0],[8,0,0],[12,2,1]]) ];
  const C = [
    nP([74,0,77,0, 81,T,79,77, 76,T,74,0, 72,T,T,0]),
    nP([62,62,0,62, 58,58,0,58, 60,60,0,60, 62,T,T,0]),
    nP([74,0,74,77, 0,74,72,0, 70,0,70,72, 0,74,T,0]) ];
  const B = [
    nP([38,...H(15)]),
    nP([38,T,T,T, 36,T,T,T, 34,T,T,T, 33,T,T,T]),
    nP([41,T,T,T, 45,T,T,T, 46,T,T,T, 48,T,T,T]),
    nP([38,0,50,0, 38,0,50,0, 34,0,46,0, 34,0,46,0]),
    nP([38,0,50,0, 34,0,46,0, 36,0,48,0, 38,0,50,0]) ];
  const D = [
    kitP(['2.......2.......','','','','..........1.2...','','2...............']),
    kitP(['','','','','','1.......1.......','2...............']),
    kitP(['2.......2.......','','..1...1...1...1.','','','1...1...1...1...','']),
    kitP(['2...2...2...2...','....2.......2...','1.1.1.1.1.1.1.1.','..2...2...2...2.','','....1.......1.1.','']),
    kitP(['2.....2.2.......','....2.......2...','1.1.1.1.1.1.1.1.','','','','']),
    kitP(['2...............','','','','........1.1.2.2.','','2...............']),
    kitP(['','....1.1.2.2.2222','','','2.2.2.2.........','','']) ];
  const A = [ aP(new Array(16).fill(0)), aP([1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]), aP([0,0,0,0, 0,0,0,0, 4,0,0,0, 0,0,0,0]) ];
  return { v:1, bpm:72, params:defaultParams(), skin:'dungeon', mode:'pattern',
    dev:[ { cur:0, pats:fill(K, emptyN) }, { cur:0, pats:fill(PD, emptyPad) }, { cur:0, pats:fill(C, emptyN) }, { cur:0, pats:fill(B, emptyN) }, { cur:0, pats:fill(D, emptyKit) }, { cur:0, pats:fill(A, emptyA) } ],
    chain:[ { p:[-1,0,-1,0,-1,0], bars:2 }, { p:[-1,0,-1,0,0,0], bars:4 }, { p:[0,0,-1,0,0,0], bars:4 }, { p:[0,0,-1,0,6,0], bars:1 }, { p:[0,0,-1,0,0,1], bars:4 }, { p:[-1,0,-1,0,-1,0], bars:2 } ] };
}
const STARTERS = [
  ['crypt','Dungeon · crypt procession (flute, choir, war drums)'], ['winter','Dungeon · winter keep (strings, celesta, wind)'],
  ['comfy','Comfy synth · lantern-lit (flute, pad, crickets)'], ['keller','Keller · cellar dance (lead, organ, four-on-floor)'],
  ['quest','8-bit · quest (pulse arps, triangle bass)'], ['blackmetal','Black metal intro (drone, choir, gong, storm)'] ];
function starter(name){
  const S = baseState(), P = S.params; S.mode = 'song';
  const Cn = rows => rows.map(([p, bars]) => ({ p, bars }));
  const ki = k => Object.assign(P, { 'dr.kit':k }, KITP[k]), bi = i => Object.assign(P, { 'bs.inst':i }, BSP[i]);
  if (name === 'crypt'){ S.bpm = 72; }
  if (name === 'winter'){ S.bpm = 60; Object.assign(P, instSet('k', 7), instSet('p', 1), { 'at.tex':2, 'at.lvl':.4, 'fx.size':.8, 'fx.hall':.65 }); bi(2);
    S.chain = Cn([[[-1,1,-1,1,-1,0],2],[[1,1,-1,1,-1,0],4],[[1,1,-1,1,1,0],4],[[-1,1,-1,1,-1,0],2]]); }
  if (name === 'comfy'){ S.bpm = 84; Object.assign(P, instSet('k', 3), instSet('p', 8), { 'at.tex':3, 'at.lvl':.45, 'k.bits':.05, 'p.bits':.05, 'fx.hall':.45, 'fx.size':.45, 'g.swing':.1 }); bi(4); ki(3);
    S.chain = Cn([[[-1,2,-1,2,-1,0],2],[[2,2,-1,2,-1,0],4],[[2,2,-1,2,2,0],4],[[2,2,-1,2,2,0],4],[[-1,2,-1,2,-1,0],2]]); }
  if (name === 'keller'){ S.bpm = 126; Object.assign(P, instSet('k', 5), instSet('p', 2), { 'at.tex':7, 'at.lvl':.35, 'fx.crush':.25, 'k.bits':.3, 'p.bits':.25, 'fx.hall':.4, 'fx.size':.4, 'g.dtime':3, 'fx.dlv':.35, 'm1.lvl':.45 }); bi(1); ki(1);
    S.chain = Cn([[[-1,3,-1,3,3,0],2],[[3,3,-1,3,3,0],4],[[3,3,2,3,3,0],4],[[-1,3,-1,3,6,0],1],[[3,3,2,3,3,0],4]]); }
  if (name === 'quest'){ S.bpm = 140; Object.assign(P, { 'ch.wave':1, 'ch.arp':0, 'ch.vib':.3, 'at.tex':0, 'fx.hall':.2, 'fx.size':.3, 'fx.wow':0, 'fx.hiss':0, 'fx.sat':0, 'fx.age':0, 'fx.chorus':0, 'm1.lvl':.35, 'm2.lvl':.75 },
      instSet('p', 9)); bi(3); ki(2);
    S.chain = Cn([[[-1,-1,1,4,-1,-1],2],[[-1,-1,0,4,4,-1],4],[[-1,5,0,4,4,-1],4],[[-1,-1,1,4,4,-1],2],[[-1,5,0,4,4,-1],4]]); }
  if (name === 'blackmetal'){ S.bpm = 66; Object.assign(P, instSet('k', 2), instSet('p', 0), { 'at.tex':6, 'at.lvl':.55, 'fx.hall':.7, 'fx.size':.85, 'fx.age':.5, 'fx.sat':.55, 'fx.hiss':.4, 'p.reg':-1, 'k.bits':.25 }); bi(0); ki(0);
    S.chain = Cn([[[-1,-1,-1,0,-1,0],2],[[-1,4,-1,0,5,0],4],[[4,4,-1,0,5,2],4],[[4,4,-1,0,0,0],4],[[-1,4,-1,0,5,0],2]]); }
  return S;
}
//CORE>>
