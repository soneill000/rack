//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(Math.max(1e-4, t)*sr));
  const mtof = m => 440*Math.pow(2,(m-69)/12);
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  let seed = 333; const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  const urnd = () => rnd()*0.5 + 0.5;
  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(Math.max(fc,10),sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  let bpm = 140;
  const stepLen = () => sr*15/bpm;

  // ---------- Drag: the chop-and-screw sampler ----------
  // each step can jump to one of 16 slices; fx per step: 1 stutter, 2 reverse, 3 tape-stop, 4 gate
  function Drag(){
    let buf = null, len = 1, pos = 0, rate = .8, act = false, fade = 1, rev = false, stut = false, sStart = 0, sLen = 1, stopping = false, stopS = 1, stopInc = 0, gate = 1, gt = 1, wph = 0, aud = 0;
    let grit = 0, wob = .2, ci = 0, ch = 0; const lp = SVF(), hp = SVF(); hp.set(35, .7);
    return {
      load(d){ buf = d; len = d.length; pos = 0; },
      active(on){ act = on; },
      sync(){ rate = Math.pow(2, (P('dg.screw',.5) - .75)*16/12); wob = P('dg.wob',.25); grit = P('dg.grit',.15); lp.set(300*Math.pow(2, P('dg.tone',.7)*6), .75); },
      step(slice, fx, sl, preview){
        if (!buf) return;
        if (preview) aud = sl*2;
        gt = fx === 4 ? 0 : 1;
        if (slice >= 0){ pos = slice*len/16; fade = 0; }
        rev = fx === 2; stopping = fx === 3; stopS = 1; stopInc = 1/sl;
        stut = fx === 1; if (stut){ sStart = pos; sLen = Math.max(64, sl/[2,4,3][P('dg.stut',0)]*rate); }
      },
      tick(){
        if (!buf || (!act && aud <= 0)) return 0; if (aud > 0) aud--;
        wph += 0.55/sr; if (wph >= 1) wph -= 1;
        let r = rate*(rev ? -1 : 1)*(1 + wob*0.012*Math.sin(TAU*wph));
        if (stopping){ stopS = Math.max(0, stopS - stopInc); r *= stopS*stopS; }
        pos += r;
        if (stut){ if (r > 0 && pos >= sStart + sLen) pos = sStart; if (r < 0 && pos <= sStart - sLen) pos = sStart; }
        while (pos >= len) pos -= len; while (pos < 0) pos += len;
        const i = pos | 0, i2 = i + 1 >= len ? 0 : i + 1; let y = buf[i] + (buf[i2] - buf[i])*(pos - i);
        fade = Math.min(1, fade + 1/(0.003*sr)); gate += (gt - gate)*0.01;
        if (grit > 0.01){ const hold = 1 + Math.floor(grit*grit*10), q = Math.pow(2, 13 - grit*8); if (++ci >= hold){ ci = 0; ch = Math.round(y*q)/q; } y = ch; }
        lp.run(y); hp.run(lp.lp); return hp.hp*fade*gate*1.2;
      }
    };
  }

  // ---------- Voice: wail, moan, chant, whisper, scream, cry ----------
  const VOW = [[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]];
  function Voice(){
    let f = 220, ft = 220, gate = false, env = 0, t = 0, p1 = 0, p2 = 0, p3 = 0, vph = 0, jit = 0, cnt = 0, glc = .01;
    const fl = [SVF(),SVF(),SVF()], src = SVF(), F = [700,1100,2400];
    let mode = 0, oct = 0, vow = 0, shift = 1, breath = .2, drv = .2, layer = 0, vib = .5;
    return {
      sync(){ mode = P('vo.mode',0); oct = P('vo.oct',0); vow = P('vo.vowel',0); shift = Math.pow(2, (P('vo.form',.5) - .5)*1.1); breath = P('vo.breath',.2); drv = P('vo.drive',.2); layer = P('vo.layer',.3); vib = P('vo.vib',.5);
        const gl = P('vo.glide',.3); glc = 1 - tc(0.004 + gl*gl*0.3); src.set(2200, .7); },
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

  // ---------- Poly: pads and lead ----------
  // 0 supersaw · 1 choir · 2 glass (FM bell) · 3 organ · 4 strings · 5 PWM pad · 6 hoover · 7 saw lead · 8 whistle · 9 music box
  function Poly(pre, outG){
    const Q = (k,d) => P(pre+'.'+k, d);
    const V = [0,1,2,3,4,5].map(() => ({ f:0, ft:0, on:false, amp:0, t:0, ph:new Float64Array(8), fl:SVF(), fm:[SVF(),SVF(),SVF()],
      mc:new Float64Array(3), mr:new Float64Array(3), y1:new Float64Array(3), y2:new Float64Array(3), mlive:0 }));
    let model = 0, atk = .01, rel = .999, tone = .5, vib = .3, det = .4, glc = 1, bits = 0, cnt = 0, vph = 0, tph = 0, hv = 0, hcnt = 0;
    const SS = [-1,-.66,-.33,0,.33,.66,1], GN = [2,0.7,1.1,1.5,2,1.2,1.1,1.3,1.1,1.8];
    function strike(v){ if (model !== 9) return; const R = [1,3.92,9.5], A = [1,.3,.12], D = [1.6,.5,.2];
      for (let k=0; k<3; k++){ const fk = Math.min(v.f*R[k], sr*.42), w = TAU*fk/sr, rr = Math.exp(-6.9078/(D[k]*(0.5 + tone)*sr)), a = A[k]*0.7; v.mc[k] = 2*rr*Math.cos(w); v.mr[k] = rr*rr; v.y1[k] = 0; v.y2[k] = -a*Math.sin(w)/rr; } v.mlive = 3*sr; }
    return {
      sync(){ model = Q('inst',0); atk = 1/((0.003 + Math.pow(Q('att',.3),2)*2.5)*sr); rel = tc(0.02 + Math.pow(Q('rel',.4),2)*3);
        tone = Q('tone',.5); vib = Q('vib',.3); det = Q('det',.4); bits = Q('bits',0); const gl = Q('glide',0); glc = gl < .02 ? 1 : 1 - tc(0.003 + gl*gl*0.3); },
      play(notes, leg){ notes = notes.slice(0, 6);
        V.forEach((v,i) => { if (i < notes.length){ const f = mtof(notes[i]); v.ft = f; if (glc === 1 || !leg || v.amp < .05){ v.f = f; v.t = 0; } v.on = true; if (!leg || glc === 1) strike(v); } else v.on = false; }); },
      off(){ for (const v of V) v.on = false; },
      tick(){
        vph += 5.3/sr; if (vph >= 1) vph -= 1; tph += 0.31/sr; if (tph >= 1) tph -= 1;
        const upd = (cnt++ & 15) === 0, vs = Math.sin(TAU*vph); let o = 0;
        for (const v of V){
          if (model === 9){ if (v.mlive > 0){ v.mlive--; for (let k=0; k<3; k++){ const y = v.mc[k]*v.y1[k] - v.mr[k]*v.y2[k]; v.y2[k] = v.y1[k]; v.y1[k] = y; o += y; } } continue; }
          v.amp = v.on ? Math.min(1, v.amp + atk) : v.amp*rel; if (v.amp < 1e-5){ v.amp = 0; continue; }
          v.f += (v.ft - v.f)*glc; v.t += 1/sr;
          const f = v.f*(1 + vib*0.006*vs*Math.min(1, Math.max(0, (v.t - 0.15)/0.4)));
          let x = 0;
          if (model === 0){ for (let k=0; k<7; k++){ const d = f*(1 + SS[k]*det*0.012)/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; x += (2*v.ph[k] - 1 - blep(v.ph[k], d))*(k === 3 ? 1 : 0.75); }
            x /= 5; if (upd) v.fl.set(400 + tone*9000, 0.7); v.fl.run(x); x = v.fl.lp; }
          else if (model === 1 || model === 4){ const D = [-det*0.007, 0, det*0.007];
            for (let k=0; k<3; k++){ const d = f*(1 + D[k])/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; x += 2*v.ph[k] - 1 - blep(v.ph[k], d); } x /= 3;
            if (model === 1){ if (upd){ const vw = VOW[0].map((a,j) => a + (VOW[3][j] - a)*tone); for (let j=0; j<3; j++) v.fm[j].set(vw[j], [8,10,12][j]); }
              x += rnd()*0.08; let y = 0; for (let j=0; j<3; j++){ v.fm[j].run(x); y += v.fm[j].bp*[1,.6,.3][j]; } x = y*1.3; }
            else { if (upd) v.fl.set(500 + tone*5000, 0.7); v.fl.run(x); x = v.fl.lp; } }
          else if (model === 2){ const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; v.ph[1] += d*3; if (v.ph[1] >= 1) v.ph[1] -= 1;
            x = Math.sin(TAU*v.ph[0] + Math.sin(TAU*v.ph[1])*(0.3 + tone*2.5)*Math.exp(-v.t/0.5))*0.8; }
          else if (model === 3){ const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; const a = TAU*v.ph[0];
            x = (Math.sin(a)*0.8 + Math.sin(2*a)*0.55 + Math.sin(3*a)*0.25*tone*2 + Math.sin(4*a)*0.3*tone + Math.sin(0.5*a)*0.4*(1 - tone))*0.45; }
          else if (model === 5){ const pw = 0.5 + 0.3*Math.sin(TAU*tph + v.f*0.01), d1 = f/sr, d2 = f*(1 + det*0.006)/sr; v.ph[0] += d1; v.ph[1] += d2; for (let k=0; k<2; k++) if (v.ph[k] >= 1) v.ph[k] -= 1;
            x = (v.ph[0] < pw ? 1 : -1) + (v.ph[1] < 1 - pw ? 1 : -1); if (upd) v.fl.set(300 + tone*3500, 0.8); v.fl.run(x*0.35); x = v.fl.lp*1.2; }
          else if (model === 6){ const dip = Math.pow(2, -5*Math.exp(-v.t/0.09)/12), D = [-det*0.01, 0, det*0.01, -1];
            for (let k=0; k<4; k++){ const fr = k === 3 ? f*0.5*dip : f*(1 + D[k])*dip, d = fr/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; let q = v.ph[k] + 0.5 + 0.2*Math.sin(TAU*tph*3 + k); q -= Math.floor(q);
              x += (2*v.ph[k] - 1) - (2*q - 1); }
            if (upd) v.fl.set(500 + tone*6000, 0.9); v.fl.run(x*0.25); x = v.fl.lp; }
          else if (model === 7){ const d1 = f*(1 - det*0.005)/sr, d2 = f*(1 + det*0.005)/sr; v.ph[0] += d1; v.ph[1] += d2; for (let k=0; k<2; k++) if (v.ph[k] >= 1) v.ph[k] -= 1;
            x = (2*v.ph[0] - 1 - blep(v.ph[0], d1)) + (2*v.ph[1] - 1 - blep(v.ph[1], d2)); if (upd) v.fl.set(Math.min(sr*.4, 400 + tone*6000 + Math.exp(-v.t/0.25)*2500*tone), 1.4); v.fl.run(x*0.45); x = v.fl.lp*1.1; }
          else { const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; if (upd) v.fl.set(f*2, 4); const nz = rnd(); v.fl.run(nz); x = Math.sin(TAU*v.ph[0])*0.8 + v.fl.bp*0.1*(0.3 + det); }
          o += x*v.amp*GN[model];
        }
        o *= 0.4*outG;
        if (bits > 0.01){ const hr = 1 + Math.floor(bits*bits*7); if (++hcnt >= hr){ hcnt = 0; const q = Math.pow(2, 14 - bits*8); hv = Math.round(o*q)/q; } o = hv; }
        return o;
      }
    };
  }

  // ---------- 808: sliding, distorted sub ----------
  function B808(){
    let f = 55, ft = 55, a = 0, pe = 0, ph = 0, ck = 0, dec = .999, glc = .01, sliding = false, choke = false;
    let punch = .5, drv = .3; const lp = SVF();
    return {
      sync(){ dec = tc(0.15 + Math.pow(P('b8.dec',.55),2)*3.5); punch = P('b8.punch',.5); drv = P('b8.drive',.3); glc = 1 - tc(0.01 + Math.pow(P('b8.glide',.4),2)*0.25); lp.set(80*Math.pow(2, P('b8.tone',.6)*7), .7); },
      on(m, slide){ ft = mtof(m); if (slide && a > 0.05){ sliding = true; } else { sliding = false; f = ft; pe = 1; ck = 1; a = 1; ph = 0; } choke = false; },
      choke(){ choke = true; },
      tick(){
        if (a < 1e-5) return 0;
        if (sliding) f += (ft - f)*glc;
        pe *= 0.9985; ck *= 0.97;
        ph += f*(1 + pe*punch*2)/sr; if (ph >= 1) ph -= 1;
        let s = Math.sin(TAU*ph) + rnd()*ck*punch*0.3;
        s = Math.tanh(s*(1 + drv*9))/(1 + drv*1.4);
        a *= choke ? 0.997 : dec;
        lp.run(s); return lp.lp*a*1.05;
      }
    };
  }

  // ---------- Drums: trap, screwed dust, blown out, club; hi-hat rolls by ratchet ----------
  function Drums(){
    let kit = 0, kf = 50, sf = 190, hatT = 1, dec = .5, grit = .2, dust = 0, bh = 0, bv = 0, crk = 0;
    const k = { ph:0, a:0, pe:0, ck:0 }, s = { p1:0, p2:0, ta:0, na:0 }, c = { t:9, a:0 }, h = { a:0 }, o = { a:0 }, pc = { a:0, p1:0, p2:0 }, fx = { a:0, t:9, len:1, rev:true };
    const sH = SVF(), sR = SVF(), cB = SVF(), hH = SVF(), oH = SVF(), pB = SVF(), fxH = SVF(), out = SVF(), dl = SVF();
    const HF = [205.3,304.4,369.6,522.7,540,800], hp6 = new Float64Array(6);
    const rt = [0,1,2,3,4,5,6].map(() => ({ n:0, iv:0, c:0, v:0 }));
    let kdec = .99, sdec = .99, hdec = .99, odec = .999, pdec = .99, cdec = .999;
    cB.set(1150, 2.2);
    function hit(L, v){
      switch(L){
        case 0: k.a = v; k.pe = 1; k.ck = v; k.ph = 0; post({t:'k'}); break;
        case 1: s.ta = v; s.na = v; break;
        case 2: c.t = 0; c.a = v; break;
        case 3: h.a = v; o.a *= 0.2; break;
        case 4: o.a = v; break;
        case 5: pc.a = v; break;
        case 6: fx.a = v; fx.t = 0; break;
      }
    }
    return {
      sync(){ kit = P('dk.kit',0); dec = P('dk.dec',.5); grit = P('dk.grit',.25) + (kit === 2 ? 0.45 : 0); dust = P('dk.dust',0) + (kit === 1 ? 0.35 : 0);
        kf = 42 + P('dk.kick',.45)*40; sf = 150 + P('dk.snare',.5)*160; hatT = 0.7 + P('dk.hat',.5)*0.8;
        kdec = tc((kit === 3 ? 0.35 : 0.22) + dec*0.35); sdec = tc((kit === 1 ? 0.16 : 0.12) + dec*0.2); hdec = tc(0.03 + dec*0.03); odec = tc(0.2 + dec*0.5); pdec = tc(0.05 + dec*0.08); cdec = tc(0.8 + dec*1.5);
        sH.set(kit === 2 ? 2400 : 1700, .8); sR.set(1850, 8); hH.set(7000*hatT, .8); oH.set(6500*hatT, .8); fxH.set(3800, .7); pB.set(kit === 1 ? 1200 : 1800, 3);
        out.set(kit === 1 ? 5000 + (1 - dust)*8000 : 18000, .7); dl.set(2500, 4); fx.len = stepLen()*(kit === 1 ? 6 : 4); fx.rev = kit !== 2 && kit !== 3; },
      trig(L, cell, sd){
        if (!cell) return;
        if (cell <= 2){ hit(L, cell === 2 ? 1 : 0.55); return; }
        const n = cell - 1; const r = rt[L]; r.n = n; r.iv = sd/n; r.c = 0; r.v = 0.6;   // n hits spread across the step
      },
      tick(){
        for (let L=0; L<7; L++){ const r = rt[L]; if (r.n > 0 && --r.c <= 0){ hit(L, r.v); r.v = Math.min(1, r.v + 0.12); r.n--; r.c = r.iv; } }
        let x = 0; const nz = rnd();
        if (k.a > 1e-4){ k.pe *= kit === 3 ? 0.9985 : 0.9988; const dep = kit === 3 ? 4 : 3; k.ph += kf*(1 + k.pe*k.pe*dep)/sr; if (k.ph >= 1) k.ph -= 1;
          x += Math.sin(TAU*k.ph)*k.a*1.2 + nz*k.ck*0.35; k.a *= kdec; k.ck *= 0.996; }
        if (s.ta > 1e-4 || s.na > 1e-4){ s.p1 += sf/sr; s.p2 += sf*1.76/sr; if (s.p1 >= 1) s.p1 -= 1; if (s.p2 >= 1) s.p2 -= 1; sH.run(nz);
          x += (Math.sin(TAU*s.p1) + .5*Math.sin(TAU*s.p2))*s.ta*.5 + sH.hp*s.na*.7;
          if (kit === 2){ sR.run(nz*s.na); x += sR.bp*2.2; }
          s.ta *= 0.9984; s.na *= sdec; }
        if (c.a > 1e-4){ c.t += 1/sr; const ph = c.t < 0.032 ? (c.t % 0.0105)/0.0105 : 1, e = c.t < 0.032 ? Math.exp(-ph*5) : 1; cB.run(nz); x += cB.bp*c.a*e*1.6; if (c.t >= 0.032) c.a *= sdec; }
        if (h.a > 1e-4 || o.a > 1e-4){ let q = 0; for (let i=0; i<6; i++){ hp6[i] += HF[i]*1.2*hatT/sr; if (hp6[i] >= 1) hp6[i] -= 1; q += hp6[i] < .5 ? 1 : -1; }
          const src = kit === 1 ? nz*0.5 : q*0.15 + nz*0.3;
          if (h.a > 1e-4){ hH.run(src); x += hH.hp*h.a*2.2; h.a *= hdec; }
          if (o.a > 1e-4){ oH.run(src); x += oH.hp*o.a*1.4; o.a *= odec; } }
        if (pc.a > 1e-4){
          if (kit === 1){ pc.p1 += 540/sr; pc.p2 += 800/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; pB.run(((pc.p1 < .5 ? 1 : -1) + (pc.p2 < .5 ? 1 : -1))*.5); x += pB.bp*pc.a*1.1; }
          else if (kit === 2){ pc.p1 += 1180/sr; pc.p2 += 1180*2.74/sr; if (pc.p1 >= 1) pc.p1 -= 1; if (pc.p2 >= 1) pc.p2 -= 1; x += (Math.sin(TAU*pc.p1) + .6*Math.sin(TAU*pc.p2))*pc.a*.4; }
          else { pc.p1 += (kit === 3 ? 2500 : 1700)/sr; if (pc.p1 >= 1) pc.p1 -= 1; pB.run(nz); x += Math.sin(TAU*pc.p1)*pc.a*.6 + pB.bp*pc.a*.5; }
          pc.a *= pdec; }
        if (fx.a > 1e-4){ fx.t += 1; let q = 0; for (let i=0; i<6; i++){ hp6[i] += HF[i]*2.2/sr; if (hp6[i] >= 1) hp6[i] -= 1; q += hp6[i] < .5 ? 1 : -1; } fxH.run(q*0.1 + nz*0.3);
          if (fx.rev){ const k2 = fx.t/fx.len; if (k2 >= 1) fx.a = 0; else x += fxH.hp*fx.a*Math.pow(k2, 2.5)*1.2; }
          else { x += fxH.hp*fx.a*1.1; fx.a *= cdec; } }
        if (dust > 0.01){ if (urnd() > 0.9993) crk = (0.3 + urnd()*0.7)*dust; dl.run(crk*rnd()); x += dl.bp*0.8 + crk*rnd()*0.15; crk *= 0.9; }
        x = Math.tanh(x*(1 + grit*5))/(1 + grit*1.3);
        if (kit === 1){ if (++bh >= 2){ bh = 0; bv = Math.round(x*64)/64; } x = bv; }
        out.run(x); return out.lp;
      }
    };
  }

  // ---------- sequencer, mixer, effects ----------
  const NR = 6;
  const drag = Drag(), voice = Voice(), pads = Poly('p', 1), lead = Poly('l', 2.4), b8 = B808(), drm = Drums();
  const OFF = {}, pat = new Array(NR).fill(null), pend = new Array(NR).fill(null);
  let playing = false, step = 0, count = 0, swing = 0, aud = [0,0,0,0,0], pump = 0, pumpEnv = 0;
  const gain = new Float64Array(NR), rf = [0,1,2,3,4,5].map(() => SVF());
  const xfL = SVF(), xfR = SVF(), dtL = SVF(), dtR = SVF(), ageL = SVF(), ageR = SVF(), hissF = SVF();
  const DB = Math.ceil(sr*2.6), dbL = new Float32Array(DB), dbR = new Float32Array(DB); let dw = 0;
  const rsc = sr/44100, FD = [1557,1867,2111,2357,2687,2953,3251,3571].map(n => ({ b:new Float32Array(Math.round(n*rsc*1.4)), i:0, lp:0 }));
  const yv = new Float64Array(8);
  const SW = Math.round(0.07*sr), sbL = new Float32Array(SW*2 + 4), sbR = new Float32Array(SW*2 + 4); let swp = 0, sph = 0;
  const stap = (b, d) => { let r = swp - d; while (r < 0) r += b.length; const i = r | 0, i2 = i + 1 >= b.length ? 0 : i + 1; return b[i] + (b[i2] - b[i])*(r - i); };
  const MW = 4096, mwL = new Float32Array(MW), mwR = new Float32Array(MW); let mw = 0, wph = 0, fph = 0, ci = 0, chL = 0, chR = 0;
  const mtap = (b, d) => { let r = mw - d; if (r < 0) r += MW; const i = r | 0, i2 = (i + 1) & (MW - 1); return b[i] + (b[i2] - b[i])*(r - i); };
  const TS = Math.ceil(sr*6), tsL = new Float32Array(TS), tsR = new Float32Array(TS); let tsw = 0, tsr = 0, tsS = 1, tsOn = false;
  hissF.set(6000, 0.7);
  const QI = [[0,4,7],[0,3,7],[0,4,7,10],[0,3,7,10],[0,2,7],[0,5,7],[0,7],[0,4,7,11],[0,3,6],[0,3,7,14],[0,1,7]];
  function padNotes(r, q){ const root = 47 + r + P('p.reg',0)*12, iv = QI[q] || QI[0], n = iv.map(i => root + i); if (n.length < 4) n.push(root + 12); n.unshift(root - 12); return n.slice(0, 6); }
  function applyRow(d){ if (d === 1 && !pat[1]) voice.off(); if (d === 2 && !pat[2]) pads.off(); if (d === 3 && !pat[3]) lead.off(); }
  function tick(){
    const len = stepLen(), sh = swing*0.34, st = step, sd = len*((st & 1) ? 1-sh : 1+sh);
    if (st === 0) for (let d=0; d<NR; d++) if (pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; applyRow(d); }
    const prev = a => a[(st + 15) & 15];
    const g = pat[0]; if (g) drag.step(g.s[st], g.f[st], sd);
    const v = pat[1]; if (v){ const n = v.n[st]; if (n > 0) voice.on(n, prev(v.n) !== 0); else if (n === 0) voice.off(); }
    const pq = pat[2]; if (pq){ const r = pq.r[st]; if (r > 0) pads.play(padNotes(r - 1, pq.q[st]), false); else if (r === -1) pads.off(); }
    const l = pat[3]; if (l){ const n = l.n[st]; if (n > 0) lead.play([n], prev(l.n) !== 0); else if (n === 0) lead.off(); }
    const b = pat[4]; if (b){ const n = b.n[st]; if (n > 0){ b8.on(n, prev(b.n) === -1 || (prev(b.n) > 0 && P('b8.glide',.4) > 0.8)); pumpEnv = 1; } else if (n === 0) b8.choke(); }
    const k = pat[5]; if (k) for (let L=0; L<7; L++){ const x = k.l[L][st]; if (x && !P('dm.'+L,0)){ drm.trig(L, x, sd); if (L === 0) pumpEnv = 1; } }
    post({t:'s', s:st});
    count += sd; step = (st + 1) & 15;
  }
  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; if (m.k === 'g.swing') swing = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'buf': drag.load(m.data); break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; applyRow(m.d); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; count = 0; playing = true; break;
        case 'stop': playing = false; voice.off(); pads.off(); lead.off(); b8.choke(); post({t:'s', s:-1}); break;
        case 'tstop': tsOn = !!m.on; if (!tsOn){ tsS = 1; } break;
        case 'slice': drag.sync(); drag.step(m.v, 0, stepLen()*2, true); break;
        case 'voice': voice.sync(); voice.on(m.midi, false); aud[1] = sr*0.9; break;
        case 'chord': pads.sync(); pads.play(padNotes(m.r - 1, m.q), false); aud[2] = sr*1.2; break;
        case 'lead': lead.sync(); lead.play([m.midi], false); aud[3] = sr*0.6; break;
        case 'b8': b8.sync(); b8.on(m.midi, false); break;
        case 'hit': drm.sync(); drm.trig(m.v, 2, stepLen()); break;
      }
    },
    render(Lo,Ro,n){
      drag.active(playing && !!pat[0]);
      drag.sync(); voice.sync(); pads.sync(); lead.sync(); b8.sync(); drm.sync();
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
      const pumpD = P('fx.pump',.3), pumpR = tc(0.08 + P('fx.prel',.4)*0.45);
      const blow = P('fx.blow',0), bdg = 1 + blow*blow*16, crush = blow > 0.5 ? (blow - 0.5)*2 : 0, chold = 1 + Math.floor(crush*crush*14), cq = Math.pow(2, 14 - crush*9);
      const shM = P('fx.shift',.5), ratio = Math.pow(2, P('fx.semi',-12)/12), sinc = (1 - ratio)/SW;
      const cut = P('fx.cut',1), hp = P('fx.hp',0) > 0.5, fOn = cut < 0.995; if (fOn){ const fc = 60*Math.pow(2, (hp ? 1-cut : cut)*8.2), q = 0.6 + Math.pow(P('fx.res',.2),2)*12; xfL.set(fc,q); xfR.set(fc,q); }
      const dlv = P('fx.dlv',.3), dfb = P('g.dfb',.45)*0.88; let dlen = Math.round(P('g.dtime',6)*sl); if (dlen > DB-2) dlen = DB-2;
      const dtone = 500*Math.pow(2, P('fx.dtone',.45)*5); dtL.set(dtone, 0.7); dtR.set(dtone, 0.7);
      const hv = P('fx.verb',.6), t60 = 1.5 + Math.pow(P('fx.size',.75),2)*18, damp = 0.15 + (1 - P('fx.damp',.4))*0.65;
      const fdg = FD.map(L => Math.pow(10, -3*L.b.length/(t60*sr)));
      const rr = P('fx.ret',.75), retG = rr*rr/0.5625;
      const wow = P('fx.wow',.25), hiss = P('fx.hiss',.2), sat = P('fx.sat',.3), age = P('fx.age',.25);
      const ac = 18000*Math.pow(2, -age*2.8); ageL.set(ac, 0.7); ageR.set(ac, 0.7);
      const tsInc = 1/((0.25 + P('fx.stop',.4)*1.5)*sr);
      const sig = new Float64Array(NR);
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        if (!playing){ for (let d=1; d<4; d++) if (aud[d] > 0 && --aud[d] <= 0){ if (d === 1) voice.off(); else if (d === 2) pads.off(); else lead.off(); } }
        pump += (pumpEnv - pump)*0.25; pumpEnv *= pumpR;
        const duck = 1 - pumpD*Math.min(1, pump);
        sig[0] = drag.tick()*duck; sig[1] = voice.tick()*duck; sig[2] = pads.tick()*duck; sig[3] = lead.tick()*duck; sig[4] = b8.tick(); sig[5] = drm.tick();
        let cl=0, cr=0, bl=0, br=0;
        for (let d=0; d<NR; d++){
          gain[d] += (tg[d]-gain[d])*0.003;
          let s = sig[d];
          if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; const x = snd[d], L = s*pl[d], R = s*pr[d];
          cl += L*(1-x); cr += R*(1-x); bl += L*x; br += R*x;
        }
        if (blow > 0.005){ bl = Math.tanh(bl*bdg)/Math.sqrt(bdg)*1.4; br = Math.tanh(br*bdg)/Math.sqrt(bdg)*1.4;
          if (crush > 0.005){ if (++ci >= chold){ ci = 0; chL = Math.round(bl*cq)/cq; chR = Math.round(br*cq)/cq; } bl = chL; br = chR; } }
        // pitch-down: two crossfaded read heads
        sbL[swp] = bl; sbR[swp] = br;
        if (shM > 0.005){ sph += sinc; if (sph >= 1) sph -= 1; if (sph < 0) sph += 1; const p2 = (sph + 0.5) % 1, w1 = Math.sin(PI*sph), w2 = Math.sin(PI*p2);
          const d1 = 2 + sph*SW, d2 = 2 + p2*SW, oL = stap(sbL,d1)*w1 + stap(sbL,d2)*w2, oR = stap(sbR,d1)*w1 + stap(sbR,d2)*w2;
          bl = bl*(1 - shM) + oL*shM; br = br*(1 - shM) + oR*shM; }
        if (++swp >= sbL.length) swp = 0;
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
        // tape stop: the whole mix winds down while held
        tsL[tsw] = L; tsR[tsw] = R;
        if (tsOn){ tsS = Math.max(0, tsS - tsInc); tsr += tsS*tsS; if (tsr >= TS) tsr -= TS; const j = tsr | 0, j2 = j + 1 >= TS ? 0 : j + 1, fr = tsr - j;
          const g = tsS > 0.01 ? 1 : 0; L = (tsL[j]*(1 - fr) + tsL[j2]*fr)*g; R = (tsR[j]*(1 - fr) + tsR[j2]*fr)*g; }
        else tsr = tsw;
        if (++tsw >= TS) tsw = 0;
        mwL[mw] = L; mwR[mw] = R;
        if (wow > 0.005){ wph += 0.5/sr; if (wph >= 1) wph -= 1; fph += 6.5/sr; if (fph >= 1) fph -= 1;
          const d = 0.006*sr + wow*(0.0028*sr*Math.sin(TAU*wph) + 0.00035*sr*Math.sin(TAU*fph)) + 0.0032*sr*wow; L = mtap(mwL, d); R = mtap(mwR, d); }
        mw = (mw + 1) & (MW - 1);
        if (sat > 0.005){ const kk = 1 + sat*2.5; L = Math.tanh(L*kk)/(1 + sat*0.9); R = Math.tanh(R*kk)/(1 + sat*0.9); }
        if (hiss > 0.005){ hissF.run(rnd()); L += hissF.hp*hiss*0.03; R += hissF.hp*hiss*0.03*(0.8 + 0.2*urnd()); }
        if (age > 0.005){ ageL.run(L); ageR.run(R); L = ageL.lp; R = ageR.lp; }
        Lo[i] = Math.tanh(L*master*0.8);
        if (Ro) Ro[i] = Math.tanh(R*master*0.8);
      }
    }
  };
}

// ---------- sources for the sampler: short haunted phrases rendered on the spot ----------
function genSource(kind, key, bpm, sr){
  const bars = 2, N = Math.round(bars*16*15/bpm*sr), out = new Float32Array(N), TAU = 2*Math.PI;
  const mtof = m => 440*Math.pow(2,(m-69)/12), stepS = 15/bpm;
  let s = 99 + kind*7 + key; const r = () => { s = (s*16807) % 2147483647; return s/2147483647; };
  const prog = [[0,3,7],[-4,0,3],[-7,-4,0],[-5,-2,2]];   // i, VI, iv, v (minor)
  const add = (t0, dur, f, amp, fn) => { const a = Math.floor(t0*sr), n = Math.floor(dur*sr); for (let i=0; i<n && a+i<N; i++) out[a+i] += fn(i/sr, f, dur)*amp; };
  if (kind === 0){ // ghost choir: formant-ish 'ah' chords, slow swell
    prog.forEach((ch, ci) => ch.forEach((iv, k) => add(ci*8*stepS, 8*stepS + 0.25, mtof(57 + key + iv + (k === 0 ? -12 : 0)), 0.18, (t, f, d) => {
      const e = Math.min(1, t/0.35)*Math.min(1, (d - t)/0.3); let x = 0; for (let h=1; h<24; h++){ const fh = f*h*(1 + 0.004*Math.sin(t*5.2 + k)); if (fh > 9000) break;
        const g = Math.exp(-Math.pow((fh - 730)/220, 2)) + 0.6*Math.exp(-Math.pow((fh - 1090)/260, 2)) + 0.3*Math.exp(-Math.pow((fh - 2440)/400, 2)) + 0.05/h; x += Math.sin(TAU*fh*t)*g; } return x*e; })));
  } else if (kind === 1){ // music box arpeggio
    for (let i=0; i<32; i++){ const ch = prog[Math.floor(i/8)], m = 72 + key + ch[i % 3] + (i % 6 === 5 ? 12 : 0); add(i*stepS, 1.4, mtof(m), 0.32, (t, f) => (Math.sin(TAU*f*t) + 0.25*Math.sin(TAU*f*3.92*t)*Math.exp(-t*6))*Math.exp(-t*2.6)); }
  } else if (kind === 2){ // church organ hymn
    prog.forEach((ch, ci) => ch.concat([ch[0] - 12]).forEach(iv => add(ci*8*stepS, 8*stepS, mtof(60 + key + iv), 0.16, (t, f, d) => { const e = Math.min(1, t/0.05)*Math.min(1, (d - t)/0.05);
      return (Math.sin(TAU*f*t) + 0.5*Math.sin(TAU*2*f*t) + 0.25*Math.sin(TAU*3*f*t) + 0.2*Math.sin(TAU*4*f*t))*e*(1 - 0.15*Math.sin(TAU*6*t)); })));
  } else { // detuned saw arpeggio
    for (let i=0; i<32; i++){ const ch = prog[Math.floor(i/8)], m = 64 + key + ch[(i*2) % 3] + (i % 4 === 3 ? 12 : 0); add(i*stepS, stepS*0.9, mtof(m), 0.2, (t, f, d) => {
      let x = 0; for (const dt of [-0.008, 0, 0.007]){ const ph = (f*(1 + dt)*t) % 1; x += 2*ph - 1; } return x*Math.exp(-t*7)*Math.min(1, (d - t)/0.01); }); }
  }
  // haze: lowpass and normalise
  let lp = 0, pk = 0; for (let i=0; i<N; i++){ lp += (out[i] - lp)*0.35; out[i] = lp; pk = Math.max(pk, Math.abs(lp)); }
  if (pk > 0) for (let i=0; i<N; i++) out[i] *= 0.8/pk;
  for (let i=0; i<256; i++){ const g = i/256; out[i] *= g; out[N-1-i] *= g; }
  return out;
}

// ---------- data ----------
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const NR = 6;
const ROWS = ['Drag','Voice','Pads','Lead','808','Drums'];
const GLYPH = ['DR▲G','V◯ICE','P▲DS','L3▲D','8Ø8','†DRUMS†'];
const SRCN = ['Ghost choir','Music box','Organ hymn','Detuned arp','Your tape'];
const DFX = ['','⟲','◀','↘','×'];
const DFXN = ['plays on','stutter','reverse','tape stop','gate off'];
const VOM = ['Wail','Moan','Chant','Whisper','Scream','Cry'];
const VOWN = ['a','e','i','o','u'];
const INST = ['Supersaw','Choir','Glass bell','Organ','Strings','PWM pad','Hoover','Saw lead','Whistle','Music box'];
const IPRE = [ { att:.35, rel:.5, tone:.45, vib:.15, det:.5, glide:0 }, { att:.5, rel:.55, tone:.3, vib:.35, det:.45, glide:0 }, { att:.02, rel:.45, tone:.5, vib:.1, det:0, glide:0 },
  { att:.05, rel:.2, tone:.5, vib:.35, det:0, glide:0 }, { att:.55, rel:.5, tone:.4, vib:.25, det:.5, glide:0 }, { att:.55, rel:.6, tone:.4, vib:.1, det:.5, glide:0 },
  { att:.05, rel:.3, tone:.55, vib:.1, det:.6, glide:.15 }, { att:.03, rel:.25, tone:.5, vib:.3, det:.5, glide:.2 }, { att:.12, rel:.35, tone:.5, vib:.5, det:.3, glide:.25 }, { att:0, rel:.3, tone:.6, vib:0, det:0, glide:0 } ];
const QN = ['Major','Minor','7','Minor 7','Sus2','Sus4','Power (5)','Major 7','Diminished','Minor add9','Phrygian (♭2)'];
const QS = ['','m','7','m7','sus2','sus4','5','maj7','dim','m9','♭2'];
const KITN = ['Trap · 808','Screwed · dust','Blown out · harsh','Club · four on the floor'];
const LANEN = ['Kick','Snare','Clap','Hat','Open hat','Perc','Riser'];
const CELL = ['','·','●','2','3','4'];
const emptyDrag = () => ({ s:new Array(16).fill(-1), f:new Array(16).fill(0) });
const dragP = (s, f) => ({ s:s.slice(), f:(f || new Array(16).fill(0)).slice() });
const emptyN = () => ({ n:new Array(16).fill(0) });
const nP = n => ({ n:n.slice() });
const emptyPad = () => ({ r:new Array(16).fill(0), q:new Array(16).fill(0) });
const padP = chords => { const g = emptyPad(); chords.forEach(([i, pc, q]) => { g.r[i] = pc < 0 ? -1 : pc + 1; g.q[i] = q || 0; }); return g; };
const emptyKit = () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) });
const kitP = lanes => { const q = emptyKit(); lanes.forEach((s,L) => { if (s) [...s].forEach((c,i) => { if (i < 16) q.l[L][i] = c === '.' ? 0 : +c; }); }); return q; };
const T = -1, H = h => new Array(h).fill(-1);
const instSet = (pre, i) => { const o = { [pre+'.inst']:i }; for (const [k,v] of Object.entries(IPRE[i])) o[pre+'.'+k] = v; return o; };
function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    'dg.src':0, 'dg.key':2, 'dg.screw':.5, 'dg.wob':.25, 'dg.grit':.15, 'dg.tone':.7, 'dg.stut':0,
    'vo.mode':0, 'vo.oct':0, 'vo.vowel':0, 'vo.form':.45, 'vo.breath':.25, 'vo.drive':.2, 'vo.layer':.35, 'vo.vib':.5, 'vo.glide':.3,
    ...instSet('p', 0), 'p.reg':0, 'p.bits':.1,
    ...instSet('l', 2), 'l.bits':0,
    'b8.dec':.55, 'b8.punch':.5, 'b8.drive':.35, 'b8.tone':.6, 'b8.glide':.4,
    'dk.kit':0, 'dk.kick':.45, 'dk.snare':.5, 'dk.hat':.5, 'dk.dec':.5, 'dk.grit':.2, 'dk.dust':0,
    'fx.pump':.35, 'fx.prel':.4, 'fx.blow':0, 'fx.shift':0, 'fx.semi':-12, 'fx.cut':1, 'fx.res':.2, 'fx.hp':0,
    'g.dtime':6, 'g.dfb':.45, 'fx.dtone':.45, 'fx.dlv':.3, 'fx.verb':.6, 'fx.size':.75, 'fx.damp':.4, 'fx.ret':.75, 'fx.stop':.4,
    'fx.wow':.25, 'fx.hiss':.2, 'fx.sat':.3, 'fx.age':.25 };
  for (let L=0; L<7; L++) q['dm.'+L] = 0;
  for (let d=0; d<NR; d++){ q['m'+d+'.lvl'] = [.65,.6,.55,.5,.75,.7][d]; q['m'+d+'.pan'] = [.45,.52,.5,.58,.5,.5][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.55,.6,.5,.45,.05,.25][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
// key of D minor throughout: D=2
function baseState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const DG = [
    dragP([0,-1,-1,-1, 4,-1,-1,-1, 8,-1,-1,-1, 12,-1,-1,-1]),
    dragP([0,-1,0,-1, 4,-1,4,4, 8,-1,8,-1, 12,13,14,15], [0,0,0,0, 0,0,1,0, 0,0,2,0, 0,0,0,3]),
    dragP([0,-1,2,-1, 0,-1,6,-1, 8,-1,10,8, 12,-1,12,12], [0,0,0,0, 0,0,0,0, 0,0,1,0, 2,0,1,1]),
    dragP([0,-1,-1,-1, -1,-1,-1,-1, 8,-1,-1,-1, -1,-1,-1,-1], [0,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,3]) ];
  const VO = [
    nP([62,...H(7), 65,T,T,T, 64,T,T,0]),
    nP([0,0,0,0, 69,...H(7), 67,T,T,0]),
    nP([57,T,T,T, T,T,T,T, 53,T,T,T, 55,T,T,0]),
    nP([74,T,0,74, T,0,77,T, 76,T,T,74, T,T,0,0]) ];
  const PD = [
    padP([[0,2,1],[8,10,0]]),
    padP([[0,2,1],[4,10,0],[8,7,1],[12,9,0]]),
    padP([[0,2,10],[8,2,1]]),
    padP([[0,2,9],[8,10,7]]) ];
  const LD = [
    nP([74,0,0,77, 0,0,76,0, 74,0,0,72, 0,0,69,0]),
    nP([86,T,84,T, 81,T,T,T, 82,T,81,T, 77,T,T,0]),
    nP([74,0,77,0, 81,0,77,0, 74,0,77,0, 82,0,81,0]),
    nP([62,T,T,T, 63,T,T,T, 62,T,T,T, 60,T,T,0]) ];
  const B = [
    nP([38,T,T,T, T,T,0,0, 38,T,T,46, T,T,45,T]),
    nP([38,T,T,0, 0,0,38,T, 34,T,T,T, 36,T,33,T]),
    nP([38,0,38,0, 38,0,38,0, 34,0,34,0, 36,0,36,0]),
    nP([26,...H(15)]) ];
  const K = [
    kitP(['2.....2...2.....','........2.......','........2.......','2222322242223222','..............2.','.....1.......1..','']),
    kitP(['2..2......2.....','........2.......','','2.2.2.2.2.2.2.2.','','','2...............']),
    kitP(['2...2...2...2...','....2.......2...','....2.......2...','2.2.2.2.2.2.2.2.','..2...2...2...2.','...1...1...1..2.','']),
    kitP(['2..............2','........2.......','........1.......','1.1.1.1.4.1.1.51','','','............2...']),
    kitP(['2.....2.2.....22','....2.......2.2.','........2.......','2222222222224444','','..1...1...1...1.','2...............']) ];
  return { v:1, bpm:140, params:defaultParams(), skin:'coven', mode:'pattern',
    dev:[ { cur:0, pats:fill(DG, emptyDrag) }, { cur:0, pats:fill(VO, emptyN) }, { cur:0, pats:fill(PD, emptyPad) }, { cur:0, pats:fill(LD, emptyN) }, { cur:0, pats:fill(B, emptyN) }, { cur:0, pats:fill(K, emptyKit) } ],
    chain:[ { p:[0,-1,0,-1,-1,-1], bars:2 }, { p:[1,-1,0,-1,0,0], bars:4 }, { p:[1,0,0,0,0,0], bars:4 }, { p:[2,0,1,1,1,0], bars:4 }, { p:[3,-1,0,-1,-1,1], bars:2 }, { p:[1,0,1,1,0,4], bars:4 } ] };
}
const STARTERS = [
  ['drag','Drag · slow and cavernous (screwed choir, 808, rolls)'], ['harsh','Harsh · blown out (distorted kit, screams)'],
  ['howls','Howls · occult (moans and wails over drones)'], ['screwgaze','Screwgaze · dreamy (music box, glass, whispers)'], ['club','Club · witch house you can dance to'] ];
function starter(name){
  const S = baseState(), P = S.params; S.mode = 'song';
  const C = rows => rows.map(([p, bars]) => ({ p, bars }));
  if (name === 'drag'){ S.bpm = 136; }
  if (name === 'harsh'){ S.bpm = 150; Object.assign(P, { 'dk.kit':2, 'dk.grit':.45, 'b8.drive':.8, 'fx.blow':.55, 'vo.mode':4, 'vo.drive':.7, 'dg.src':3, 'dg.grit':.45, 'fx.sat':.55, ...instSet('p', 6), ...instSet('l', 7), 'fx.verb':.45, 'fx.size':.5 });
    S.chain = C([[[2,-1,-1,-1,2,2],2],[[2,1,0,-1,2,2],4],[[2,1,0,0,2,2],4],[[-1,-1,0,-1,-1,3],1],[[1,3,3,2,2,4],4]]); }
  if (name === 'howls'){ S.bpm = 120; Object.assign(P, { 'vo.mode':1, 'vo.layer':.55, 'vo.oct':-1, 'dg.src':2, 'dg.screw':.35, ...instSet('p', 1), ...instSet('l', 8), 'p.reg':-1, 'fx.verb':.75, 'fx.size':.9, 'fx.shift':.35, 'm1.snd':.7, 'dk.kit':1, 'fx.age':.4 });
    S.chain = C([[[3,-1,2,-1,3,-1],4],[[3,2,2,-1,3,1],4],[[3,2,2,3,3,1],4],[[-1,0,2,-1,3,-1],2],[[3,2,3,3,3,1],4]]); }
  if (name === 'screwgaze'){ S.bpm = 128; Object.assign(P, { 'dg.src':1, 'dg.screw':.45, 'vo.mode':3, 'vo.oct':1, ...instSet('p', 5), ...instSet('l', 9), 'fx.verb':.7, 'fx.size':.8, 'dk.kit':1, 'b8.drive':.15, 'fx.pump':.45, 'g.swing':.1 });
    S.chain = C([[[0,-1,1,-1,-1,-1],2],[[0,-1,1,0,0,0],4],[[1,3,1,0,1,0],4],[[2,3,1,0,1,3],4],[[0,-1,1,0,-1,-1],2]]); }
  if (name === 'club'){ S.bpm = 124; Object.assign(P, { 'dk.kit':3, 'dg.src':3, 'dg.screw':.75, ...instSet('p', 0), ...instSet('l', 6), 'fx.pump':.55, 'fx.verb':.45, 'fx.size':.55, 'g.dtime':3 });
    S.chain = C([[[2,-1,-1,-1,-1,2],2],[[2,-1,0,-1,2,2],4],[[2,0,1,2,2,2],4],[[-1,0,1,-1,-1,4],1],[[2,0,1,2,2,2],4]]); }
  return S;
}
//CORE>>
