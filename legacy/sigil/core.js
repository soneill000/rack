//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(t*sr));
  const mtof = m => 440*Math.pow(2,(m-69)/12);
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  let seed = 777; const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(fc,sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  let bpm = 66;
  const stepLen = () => sr*15/bpm;

  // ---------- drone: four voices, beating pairs, just intonation, slow drift ----------
  const JI = [1,16/15,9/8,6/5,5/4,4/3,45/32,3/2,8/5,5/3,9/5,15/8];
  function Drone(){
    const V = [0,1,2,3].map(() => ({ f:0, ft:0, on:0, amp:0, pa:0, pb:0, pc:0, dr:0, drT:0, lp:SVF() }));
    const bf = SVF(); let beat = 2, part = .45, drift = .3, swell = .3, breath = .2, glc = .0001, just = true, sph = 0, cnt = 0, last = [];
    const o = {
      sync(){ beat = P('dr.beat',.4)*6; part = P('dr.part',.45); drift = P('dr.drift',.3); swell = P('dr.swell',.3); breath = P('dr.breath',.2); glc = 1 - tc(0.2 + P('dr.glide',.5)*4);
        const j = P('dr.just',1) > 0.5; if (j !== just){ just = j; o.set(last); } },
      set(notes){ last = notes || []; const root = last.find(n => n > 0);
        for (let i=0; i<4; i++){ const n = last[i] || 0, v = V[i];
          if (n > 0){ let f = mtof(n); if (just && root){ const d = n - root, st = ((d % 12) + 12) % 12, oc = Math.floor(d/12); f = mtof(root)*JI[st]*Math.pow(2, oc); } v.ft = f; if (v.amp < 0.01) v.f = f; v.on = 1; }
          else v.on = 0; } },
      tick(){
        sph += TAU*(0.03 + swell*0.15)/sr; if (sph > TAU) sph -= TAU;
        const upd = (cnt++ & 63) === 0;
        let out = 0;
        for (let i=0; i<4; i++){ const v = V[i];
          v.amp += ((v.on ? 1 : 0) - v.amp)*0.00003; if (v.amp < 1e-4) continue;
          v.f += (v.ft - v.f)*glc;
          if (upd){ v.drT = Math.max(-0.006*drift, Math.min(0.006*drift, v.drT + rnd()*0.0004*drift)); v.lp.set(Math.min(sr*0.4, v.f*(1.5 + part*12)), 0.9); }
          v.dr += (v.drT - v.dr)*0.001; const f = v.f*(1 + v.dr);
          v.pa += f/sr; if (v.pa >= 1) v.pa -= 1; v.pb += (f + beat)/sr; if (v.pb >= 1) v.pb -= 1;
          const fc = f*0.5/sr; v.pc += fc; if (v.pc >= 1) v.pc -= 1;
          v.lp.run(2*v.pc - 1 - blep(v.pc, fc));
          out += (Math.sin(TAU*v.pa)*0.35 + Math.sin(TAU*v.pb)*0.28 + v.lp.lp*part*0.7)*v.amp*(1 - swell*0.4*(0.5 + 0.5*Math.sin(sph + i*1.7)));
        }
        if (breath > 0.01 && V[0].amp > 0.001){ if (upd) bf.set(V[0].f*3, 6); bf.run(rnd()); out += bf.bp*breath*0.9*V[0].amp; }
        return out*0.6;
      }
    };
    return o;
  }

  // ---------- loop: tape loop / resampler with varispeed, smear, jumps ----------
  function Looper(){
    let buf = null, len = 1, pos = 0, stepSpd = 1, wph = 0, jit = 0, jitT = 0, jcnt = 0, fade = 1, on = true;
    const lp = SVF();
    return {
      load(d){ buf = d; len = d.length; pos = 0; },
      jump(k){ if (!buf) return; pos = k*len/16; fade = 0; },
      speed(x){ stepSpd = x; },
      enable(v){ on = v; if (v) stepSpd = 1; },
      sync(){ lp.set(200*Math.pow(2, P('lp.tone',.7)*6.5), 0.8); },
      tick(sl){
        if (!buf || !on) return 0;
        const natural = len/(P('lp.bars',2)*16*sl);
        const sp = Math.pow(2, (P('lp.speed',.5) - .5)*4)*(P('lp.rev',0) ? -1 : 1)*stepSpd*natural;
        wph += TAU*0.6/sr; if (wph > TAU) wph -= TAU;
        const w = 1 + P('lp.wob',.25)*(0.012*Math.sin(wph) + 0.003*Math.sin(wph*11.3));
        if ((jcnt++ & 2047) === 0) jitT = rnd()*P('lp.smear',0)*sr*0.12;
        jit += (jitT - jit)*0.0006;
        pos += sp*w; while (pos >= len) pos -= len; while (pos < 0) pos += len;
        let rp = pos + jit; while (rp >= len) rp -= len; while (rp < 0) rp += len;
        const i = rp | 0, i2 = i + 1 >= len ? 0 : i + 1, s = buf[i] + (buf[i2] - buf[i])*(rp - i);
        fade = Math.min(1, fade + 1/(0.004*sr));
        const g = P('lp.grit',.25), x = Math.tanh(s*(1 + g*6))/(1 + g*2);
        lp.run(x); return lp.lp*fade;
      }
    };
  }

  // ---------- ritual percussion ----------
  function Ritual(){
    const GR = [1,1.47,2.09,2.56,3.18,4.3], GA = [1,.7,.55,.45,.35,.25], GD = [6,4.5,3.5,2.6,2,1.4];
    const gong = { ph:new Float64Array(6), a:new Float64Array(6), c:new Float64Array(6), f:80, gl:0, atk:1 };
    const bell = { pc:0, pm:0, a:0, idx:0, f:800 }, bd = tc(1.6), bi = tc(0.35);
    const bone = { p1:0, p2:0, a:0, n:0 }, boC = tc(0.018), bnC = tc(0.004), boF = SVF(); boF.set(2400, 4);
    const drum = { ph:0, a:0, sw:0, sl:0 }, drA = tc(0.35), drS = tc(0.04), drL = tc(0.02), drF = SVF(); drF.set(900, 1.2);
    const metal = { ex:0, f:[SVF(),SVF(),SVF(),SVF()] }, mxC = tc(0.006);
    const breath = { a:0, t:0, att:true, f:SVF(), sw:0 };
    return {
      trig(v, vel){
        switch(v){
          case 0: { gong.f = 55*Math.pow(2, P('rt.gong',.4)*2); const dk = 0.5 + P('rt.dec',.6)*1.2; for (let k=0; k<6; k++){ gong.a[k] = GA[k]*vel; gong.c[k] = tc(GD[k]*dk); } gong.gl = 1; gong.atk = 0; break; }
          case 1: bell.f = 520*Math.pow(2, P('rt.bell',.5)*1.5); bell.a = vel*0.5; bell.idx = 1; bell.pc = bell.pm = 0; break;
          case 2: bone.a = vel*0.6; bone.n = vel*0.8; bone.p1 = bone.p2 = 0; break;
          case 3: drum.a = vel; drum.sw = 1; drum.sl = vel*0.7; drum.ph = 0; break;
          case 4: { metal.ex = vel; const base = 900 + P('rt.metal',.5)*1800, rs = [1, 1.37, 1.93, 2.71]; metal.f.forEach((f,k) => f.set(base*rs[k], 60 + P('rt.dec',.6)*140)); break; }
          case 5: breath.a = 0; breath.t = vel*0.6; breath.att = true; breath.sw = 0; break;
        }
      },
      tick(){
        let o = 0; const nz = rnd();
        if (gong.a[0] > 1e-4 || gong.a[5] > 1e-4){
          gong.atk = Math.min(1, gong.atk + 1/(0.012*sr)); gong.gl *= 0.99995; const fm = gong.f*(1 + 0.015*gong.gl);
          for (let k=0; k<6; k++){ if (gong.a[k] < 1e-5) continue; gong.ph[k] += fm*GR[k]/sr; if (gong.ph[k] >= 1) gong.ph[k] -= 1; o += Math.sin(TAU*gong.ph[k])*gong.a[k]*gong.atk*0.35; gong.a[k] *= gong.c[k]; }
        }
        if (bell.a > 1e-4){ bell.pm += bell.f*3.5/sr; if (bell.pm >= 1) bell.pm -= 1; bell.pc += bell.f/sr; if (bell.pc >= 1) bell.pc -= 1;
          o += Math.sin(TAU*bell.pc + Math.sin(TAU*bell.pm)*bell.idx*2.2)*bell.a; bell.a *= bd; bell.idx *= bi; }
        if (bone.a > 1e-4){ bone.p1 += 920/sr; bone.p2 += 1460/sr; if (bone.p1 >= 1) bone.p1 -= 1; if (bone.p2 >= 1) bone.p2 -= 1;
          boF.run(nz*bone.n); o += (Math.sin(TAU*bone.p1) + Math.sin(TAU*bone.p2)*0.6)*bone.a*0.5 + boF.bp*0.9; bone.a *= boC; bone.n *= bnC; }
        if (drum.a > 1e-4){ drum.ph += 62*(1 + 1.2*drum.sw)/sr; if (drum.ph >= 1) drum.ph -= 1; drum.sw *= drS;
          drF.run(nz*drum.sl); o += Math.tanh(Math.sin(TAU*drum.ph)*drum.a*1.4)*0.75 + drF.bp*0.8; drum.a *= drA; drum.sl *= drL; }
        { const ex = metal.ex > 1e-4 ? nz*metal.ex : 0; metal.ex *= mxC; let m = 0; for (const f of metal.f){ f.run(ex); m += f.bp; } o += m*0.5; }
        if (breath.t > 1e-4){ if (breath.att){ breath.a += (breath.t - breath.a)*0.00012; if (breath.a > breath.t*0.95) breath.att = false; } else { breath.a *= 0.99994; if (breath.a < 1e-4) breath.t = 0; }
          breath.sw += 1/sr; breath.f.set(400 + 1800*(0.5 + 0.5*Math.sin(breath.sw*1.3)), 3); breath.f.run(nz); o += breath.f.bp*breath.a*1.2; }
        return o;
      }
    };
  }

  // ---------- chant: glottal pulse through vowel formants, choir and sub ----------
  const VOW = [[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]];
  function Chant(){
    let f = 110, ft = 110, p1 = 0, p2 = 0, ps = 0, env = 0, tgt = 0, vph = 0, glc = .01, cnt = 0, vow = 3;
    const F = [570,840,2410], fl = [SVF(),SVF(),SVF()], src = SVF();
    return {
      sync(){ glc = 1 - tc(0.004 + Math.pow(P('ch.glide',.35),2)*0.25); src.set(1800, 0.7); },
      on(m, leg, w){ ft = mtof(m); if (!leg || env < 0.01) f = ft; tgt = 1; vow = w; },
      vowel(w){ vow = w; },
      off(){ tgt = 0; },
      tick(){
        if (!tgt && env < 1e-5){ env = 0; return 0; }
        env += ((tgt ? 1 : 0) - env)*(tgt ? 0.0006 : 0.00025);
        f += (ft - f)*glc; vph += TAU*5/sr; if (vph > TAU) vph -= TAU;
        const vb = 1 + P('ch.vib',.35)*0.008*Math.sin(vph), fm = f*vb, d1 = fm/sr, d2 = fm*1.006/sr;
        p1 += d1; if (p1 >= 1) p1 -= 1; p2 += d2; if (p2 >= 1) p2 -= 1; ps += d1*0.5; if (ps >= 1) ps -= 1;
        const choir = P('ch.choir',.4), sub = P('ch.sub',.3), wh = P('ch.whisper',.15);
        let x = (2*p1 - 1 - blep(p1,d1)) + choir*(2*p2 - 1 - blep(p2,d2)) + sub*(ps < .5 ? 0.8 : -0.8);
        src.run(x); x = src.lp*(1 - wh) + rnd()*wh*1.4;
        if ((cnt++ & 31) === 0){ const sh = Math.pow(2, (P('ch.shift',.5) - .5)*0.8), T = VOW[vow] || VOW[3];
          for (let k=0; k<3; k++){ F[k] += (T[k]*sh - F[k])*0.08; fl[k].set(F[k], [9,11,13][k]); } }
        let y = 0; for (let k=0; k<3; k++){ fl[k].run(x); y += fl[k].bp*[1,0.6,0.35][k]; }
        return y*env*0.5;
      }
    };
  }

  // ---------- sequencer, mixer, effects bus ----------
  const drone = Drone(), loop = Looper(), rit = Ritual(), chant = Chant();
  const OFF = {}, pat = [null,null,null,null], pend = [null,null,null,null];
  const SPEEDS = [0, 1, 0.5, 2, -1, -0.5];
  let playing = false, step = 0, gstep = 0, count = 0, swing = 0;
  const gain = [0,0,0,0], rf = [SVF(),SVF(),SVF(),SVF()];
  const RB = Math.ceil(sr*20), ring = new Float32Array(RB); let rw = 0;
  // bus state
  let rph = 0;
  const SW = Math.round(0.07*sr), sbL = new Float32Array(SW*2+4), sbR = new Float32Array(SW*2+4); let sw = 0, sph = 0;
  function shiftTap(buf, d){ let rp = sw - d; while (rp < 0) rp += buf.length; const k = rp | 0, k2 = k + 1 >= buf.length ? 0 : k + 1; return buf[k] + (buf[k2]-buf[k])*(rp-k); }
  let ci = 0, chL = 0, chR = 0; const xfL = SVF(), xfR = SVF();
  const DB = Math.ceil(sr*3), dbL = new Float32Array(DB), dbR = new Float32Array(DB); let dw = 0, dlpL = 0, dlpR = 0;
  const rsc = sr/44100, FD = [1557,1867,2111,2357,2687,2953,3251,3571].map(n => ({ b:new Float32Array(Math.round(n*rsc*1.6)), i:0, lp:0 }));
  const yv = new Float64Array(8);

  function applyRow(d){
    if (d === 0) drone.set(pat[0] ? pat[0].n : []);
    if (d === 1) loop.enable(!!pat[1]);
    if (d === 3 && !pat[3]) chant.off();
  }
  function tick(){
    const len = stepLen(), sh = swing*0.34, st = step, sd = len*((st & 1) ? 1-sh : 1+sh);
    if (st === 0) for (let d=0; d<4; d++) if (pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; applyRow(d); }
    const lq = pat[1]; if (lq){ const s = lq.s[st]; if (s >= 0) loop.jump(s); const v = lq.v[st]; if (v > 0) loop.speed(SPEEDS[v]); }
    const rq = pat[2]; if (rq) for (let L=0; L<6; L++){ const ln = rq.len[L] || 16, x = rq.l[L][gstep % ln]; if (x && !P('rm.'+L,0) && (rnd()*0.5 + 0.5) < rq.pr[L]) rit.trig(L, x === 2 ? 1 : 0.55); }
    const cq = pat[3]; if (cq){ const v = cq.n[st]; if (v > 0) chant.on(v, cq.n[(st+15) % 16] !== 0, cq.w[st]); else if (v === -1) chant.vowel(cq.w[st]); else chant.off(); }
    post({t:'s', s:st, g:gstep});
    count += sd; step = (st+1) & 15; gstep++;
  }
  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; if (m.k === 'g.swing') swing = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'buf': loop.load(m.data); break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; applyRow(m.d); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; gstep = 0; count = 0; playing = true; break;
        case 'stop': playing = false; chant.off(); post({t:'s', s:-1, g:-1}); break;
        case 'hit': rit.trig(m.v, 1); break;
        case 'note': chant.sync(); chant.on(m.midi, false, m.w || 0); aud = sr*0.6; break;
        case 'resample': { const n = Math.min(RB-1, Math.round(m.bars*16*stepLen())), out = new Float32Array(n); let rp = rw - n; if (rp < 0) rp += RB;
          for (let i=0; i<n; i++){ out[i] = ring[rp]; if (++rp >= RB) rp = 0; }
          let pk = 0; for (let i=0; i<n; i++) pk = Math.max(pk, Math.abs(out[i])); if (pk > 0.001) for (let i=0; i<n; i++) out[i] *= 0.8/pk;
          for (let i=0; i<Math.min(256, n>>1); i++){ const g = i/256; out[i] *= g; out[n-1-i] *= g; }
          loop.load(out); post({t:'buf', data:out.slice()}); break; }
      }
    },
    render(Lo,Ro,n){
      drone.sync(); loop.sync(); chant.sync();
      const tg=[0,0,0,0], pl=[0,0,0,0], pr=[0,0,0,0], snd=[0,0,0,0], fm=[0,0,0,0];
      let anySolo = false; for (let d=0; d<4; d++) if (P('m'+d+'.solo',0)) anySolo = true;
      for (let d=0; d<4; d++){
        const lv = P('m'+d+'.lvl',.75), pan = P('m'+d+'.pan',.5);
        tg[d] = (P('m'+d+'.mute',0) || (anySolo && !P('m'+d+'.solo',0))) ? 0 : lv*lv*1.3;
        pl[d] = Math.cos(pan*PI/2)*1.414; pr[d] = Math.sin(pan*PI/2)*1.414; snd[d] = P('m'+d+'.snd',0);
        const f = P('m'+d+'.flt',.5);
        if (f < 0.47){ fm[d] = 1; rf[d].set(20000*Math.pow(2, -(0.47-f)/0.47*8), 1.1); }
        else if (f > 0.53){ fm[d] = 2; rf[d].set(25*Math.pow(2, (f-0.53)/0.47*8.3), 1.1); }
      }
      const sl = stepLen(), vol = P('g.vol',.75), master = vol*vol*1.2;
      const ringM = P('fx.ring',0), rinc = TAU*20*Math.pow(100, P('fx.rfreq',.4))/sr;
      const shM = P('fx.shift',0), ratio = Math.pow(2, P('fx.semi',-12)/12), sinc = (1 - ratio)/SW;
      const crush = P('fx.crush',0), chold = 1 + Math.floor(crush*crush*30), cq = Math.pow(2, 15 - crush*11);
      const cut = P('fx.cut',1), hp = P('fx.hp',0) > 0.5, fOn = cut < 0.995; if (fOn){ const fc = 60*Math.pow(2, (hp ? 1-cut : cut)*8.2), q = 0.6 + Math.pow(P('fx.res',.25),2)*12; xfL.set(fc,q); xfR.set(fc,q); }
      const dlv = P('fx.dlv',.4), dfb = P('g.dfb',.5)*0.9; let dlen = Math.round(P('g.dtime',6)*sl); if (dlen > DB-2) dlen = DB-2;
      const cath = P('fx.cath',.45), t60 = 2 + Math.pow(P('fx.t60',.55),2)*38, damp = 0.15 + (1 - P('fx.damp',.5))*0.7;
      const fdg = FD.map(L => Math.pow(10, -3*L.b.length/(t60*sr)));
      const rr = P('fx.ret',.75), retG = rr*rr/0.5625;
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        if (aud > 0 && --aud <= 0) chant.off();
        const sig0 = drone.tick(), sig1 = loop.tick(sl), sig2 = rit.tick(), sig3 = chant.tick();
        let cl=0, cr=0, bl=0, br=0;
        for (let d=0; d<4; d++){
          gain[d] += (tg[d]-gain[d])*0.003;
          let s = d === 0 ? sig0 : d === 1 ? sig1 : d === 2 ? sig2 : sig3;
          if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; const x = snd[d], L = s*pl[d], R = s*pr[d];
          cl += L*(1-x); cr += R*(1-x); bl += L*x; br += R*x;
        }
        // ring modulator
        if (ringM > 0.005){ rph += rinc; if (rph > TAU) rph -= TAU; const c = Math.sin(rph); bl = bl*(1 - ringM) + bl*c*ringM*1.4; br = br*(1 - ringM) + br*c*ringM*1.4; }
        // pitch shifter: two crossfaded read heads
        sbL[sw] = bl; sbR[sw] = br;
        if (shM > 0.005){ sph += sinc; if (sph >= 1) sph -= 1; if (sph < 0) sph += 1; const p2 = (sph + 0.5) % 1, w1 = Math.sin(PI*sph), w2 = Math.sin(PI*p2);
          const d1 = 2 + sph*SW, d2 = 2 + p2*SW, oL = shiftTap(sbL,d1)*w1 + shiftTap(sbL,d2)*w2, oR = shiftTap(sbR,d1)*w1 + shiftTap(sbR,d2)*w2;
          bl = bl*(1 - shM) + oL*shM; br = br*(1 - shM) + oR*shM; }
        if (++sw >= sbL.length) sw = 0;
        if (crush > 0.005){ if (++ci >= chold){ ci = 0; chL = Math.round(bl*cq)/cq; chR = Math.round(br*cq)/cq; } bl = chL; br = chR; }
        if (fOn){ xfL.run(bl); xfR.run(br); bl = hp ? xfL.hp : xfL.lp; br = hp ? xfR.hp : xfR.lp; }
        // echo
        let rp = dw - dlen; if (rp < 0) rp += DB;
        const eL = dbL[rp], eR = dbR[rp]; dlpL += (eL - dlpL)*0.35; dlpR += (eR - dlpR)*0.35;
        dbL[dw] = bl + dlpR*dfb; dbR[dw] = br + dlpL*dfb; if (++dw >= DB) dw = 0;
        // cathedral: 8-line feedback delay network
        let cL = 0, cR = 0;
        if (cath > 0.005){
          for (let k=0; k<8; k++){ const L = FD[k]; yv[k] = L.b[L.i]; }
          let a0=yv[0]+yv[1], a1=yv[0]-yv[1], a2=yv[2]+yv[3], a3=yv[2]-yv[3], a4=yv[4]+yv[5], a5=yv[4]-yv[5], a6=yv[6]+yv[7], a7=yv[6]-yv[7];
          let b0=a0+a2, b1=a1+a3, b2=a0-a2, b3=a1-a3, b4=a4+a6, b5=a5+a7, b6=a4-a6, b7=a5-a7;
          const h = [b0+b4, b1+b5, b2+b6, b3+b7, b0-b4, b1-b5, b2-b6, b3-b7], inL = bl*0.5 + eL*dlv*0.4, inR = br*0.5 + eR*dlv*0.4;
          for (let k=0; k<8; k++){ const L = FD[k]; L.lp += (h[k]*0.3535534 - L.lp)*damp; L.b[L.i] = L.lp*fdg[k] + (k & 1 ? inR : inL); if (++L.i >= L.b.length) L.i = 0; }
          cL = (yv[0] + yv[2] + yv[4] + yv[6])*0.35; cR = (yv[1] + yv[3] + yv[5] + yv[7])*0.35;
        }
        let L = cl + (bl + eL*dlv + cL*cath)*retG, R = cr + (br + eR*dlv + cR*cath)*retG;
        ring[rw] = (L + R)*0.5; if (++rw >= RB) rw = 0;
        Lo[i] = Math.tanh(L*master*0.7);
        if (Ro) Ro[i] = Math.tanh(R*master*0.7);
      }
    }
  };
  var aud = 0;
}

// ---------- sigils: intent -> distinct letters -> glyph ----------
function sigilOf(text){
  const up = (text || '').toUpperCase().replace(/[^A-Z]/g,''), seen = new Set(), uniq = [];
  for (const c of up) if (!seen.has(c)){ seen.add(c); uniq.push(c); }
  let h = 2166136261; for (const c of uniq){ h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const pts = uniq.map((c,i) => { const k = c.charCodeAt(0) - 65, a = k/26*2*Math.PI - Math.PI/2, r = 0.2 + ((k*7) % 5)*0.045 + (i % 2)*0.07; return [0.5 + Math.cos(a)*r, 0.5 + Math.sin(a)*r]; });
  return { uniq, pts, seed:(h >>> 0) };
}
function sigilSVG(text, opts){
  const o = opts || {}, s = sigilOf(text), P = s.pts, f = n => (n*100).toFixed(1);
  let g = '';
  if (P.length){
    g += '<path class="glyph" d="M' + P.map(p => f(p[0]) + ' ' + f(p[1])).join(' L') + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter" stroke-linecap="square"/>';
    g += '<circle cx="' + f(P[0][0]) + '" cy="' + f(P[0][1]) + '" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/>';
    const a = P[P.length-1], b = P.length > 1 ? P[P.length-2] : [0.5,0.5], dx = a[0]-b[0], dy = a[1]-b[1], l = Math.hypot(dx,dy) || 1, nx = -dy/l*0.05, ny = dx/l*0.05;
    g += '<path d="M' + f(a[0]+nx) + ' ' + f(a[1]+ny) + ' L' + f(a[0]-nx) + ' ' + f(a[1]-ny) + '" stroke="currentColor" stroke-width="2.2"/>';
    if (s.seed % 3 === 0){ const m = P[Math.floor(P.length/2)]; g += '<path d="M' + f(m[0]-0.05) + ' ' + f(m[1]) + ' A5 5 0 0 0 ' + f(m[0]+0.05) + ' ' + f(m[1]) + '" fill="none" stroke="currentColor" stroke-width="1.4"/>'; }
  }
  const ring = o.ring === false ? '' : '<circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" stroke-width="0.8" opacity=".55"/><circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" stroke-width="0.6" stroke-dasharray="1 3" opacity=".5"/>';
  return '<svg viewBox="0 0 100 100" aria-hidden="true">' + ring + g + '</svg>';
}
function mulberry(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }
// a seeded tape texture: low partial clusters, struck metal, reversed swells, hiss
function genTexture(seed, sr, secs){
  const rng = mulberry(seed), N = Math.round(secs*sr), out = new Float32Array(N), TAU = 2*Math.PI;
  const base = 40 + rng()*40;
  for (let c=0; c<3; c++){ const f = base*(1 + c*0.5 + rng()*0.03), am = 0.08 + rng()*0.06, lf = 0.05 + rng()*0.2, ph0 = rng()*TAU;
    for (let i=0; i<N; i++){ const t = i/sr; out[i] += Math.sin(TAU*f*t + Math.sin(TAU*0.3*t)*0.4)*am*(0.6 + 0.4*Math.sin(TAU*lf*t + ph0)); } }
  const hits = 5 + Math.floor(rng()*6);
  for (let h=0; h<hits; h++){ const t0 = Math.floor(rng()*N), f = 300 + rng()*1600, rs = [1, 1.37 + rng()*0.2, 2.1 + rng()*0.4], dec = 0.4 + rng()*1.6, rev = rng() < 0.4, n = Math.round(dec*3*sr), a = 0.25 + rng()*0.3;
    for (let i=0; i<n; i++){ const t = i/sr, e = Math.exp(-t/dec)*a; let s = 0; for (let k=0; k<3; k++) s += Math.sin(TAU*f*rs[k]*t)/(k+1); const j = rev ? (t0 + n - i) % N : (t0 + i) % N; out[j] += s*e; } }
  let lp = 0; for (let i=0; i<N; i++){ lp += ((rng()*2-1) - lp)*0.05; out[i] += lp*0.05; if (rng() < 0.0002) out[i] += (rng()-.5)*0.4; }
  let pk = 0; for (let i=0; i<N; i++) pk = Math.max(pk, Math.abs(out[i])); for (let i=0; i<N; i++) out[i] *= 0.8/pk;
  for (let i=0; i<512; i++){ const g = i/512; out[i] *= g; out[N-1-i] *= g; }
  return out;
}

// ---------- data ----------
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const ROWS = ['Drone','Loop','Ritual','Chant'];
const LANES = ['Gong','Bell','Bone','Drum','Metal','Breath'];
const VOWELS = ['a','e','i','o','u'];
const emptyDrone = () => ({ n:[0,0,0,0] });
const drone = n => ({ n:n.concat([0,0,0,0]).slice(0,4) });
const emptyLoop = () => ({ s:new Array(16).fill(-1), v:new Array(16).fill(0) });
const emptyRit = () => ({ l:LANES.map(() => new Array(16).fill(0)), len:[16,16,16,16,16,16], pr:[1,1,1,1,1,1] });
const rit = (lanes, len, pr) => { const q = emptyRit(); lanes.forEach((s,L) => { if (s) [...s].forEach((c,i) => { if (i < 16) q.l[L][i] = c === '.' ? 0 : +c; }); }); q.len = len.slice(); q.pr = pr.slice(); return q; };
const emptyChant = () => ({ n:new Array(16).fill(0), w:new Array(16).fill(3) });
const chantP = (n, w) => ({ n:n.slice(), w:w.slice() });
function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    'dr.beat':.4, 'dr.part':.45, 'dr.drift':.3, 'dr.swell':.3, 'dr.breath':.2, 'dr.glide':.5, 'dr.just':1,
    'lp.speed':.5, 'lp.rev':0, 'lp.wob':.25, 'lp.smear':0, 'lp.grit':.25, 'lp.tone':.7, 'lp.bars':2,
    'rt.gong':.4, 'rt.bell':.5, 'rt.metal':.5, 'rt.dec':.6,
    'ch.choir':.4, 'ch.sub':.3, 'ch.whisper':.15, 'ch.vib':.35, 'ch.glide':.35, 'ch.shift':.5,
    'fx.ring':0, 'fx.rfreq':.4, 'fx.shift':0, 'fx.semi':-12, 'fx.crush':0, 'fx.cut':1, 'fx.res':.25, 'fx.hp':0,
    'g.dtime':6, 'g.dfb':.5, 'fx.dlv':.4, 'fx.cath':.45, 'fx.t60':.55, 'fx.damp':.5, 'fx.ret':.75 };
  for (let L=0; L<6; L++) q['rm.'+L] = 0;
  for (let d=0; d<4; d++){ q['m'+d+'.lvl'] = [.7,.55,.75,.6][d]; q['m'+d+'.pan'] = [.5,.42,.5,.58][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.5,.35,.4,.55][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
function baseState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const D = [ drone([38,45,50]), drone([34,41,50]), drone([31,38,46]), drone([33,40,49,57]) ];
  const L2 = emptyLoop(); L2.s = [0,-1,-1,-1,4,-1,-1,-1,0,-1,12,-1,8,-1,-1,-1]; L2.v = [1,0,0,0,0,0,0,0,0,0,4,0,1,0,0,0];
  const L3 = emptyLoop(); L3.s = [0,-1,0,-1,0,-1,2,-1,8,-1,8,-1,8,9,10,11]; L3.v = [2,0,0,0,0,0,0,0,3,0,0,0,1,0,0,0];
  const R = [ rit(['2...............','..1.......1.....','1.1..1.','2.....1.2.......','1..........','........2.......'],[16,12,7,16,11,16],[1,.7,.8,1,.6,1]),
              rit(['2...............','1....','1.11.1.1','2..1..2.2..1..2.','1...1..',''],[16,5,8,16,7,16],[1,.5,.9,1,.8,1]) ];
  const C = [ chantP([50,-1,-1,-1,-1,-1,-1,0,48,-1,-1,-1,53,-1,-1,0],[0,0,4,4,4,3,3,3,3,3,0,0,2,2,4,4]),
              chantP([45,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,0],[4,4,4,3,3,3,0,0,0,1,1,1,2,2,2,2]) ];
  return { v:1, bpm:66, params:defaultParams(), skin:'zine', mode:'pattern', intent:'', charged:'SIGIL RACK',
    dev:[ { cur:0, pats:fill(D, emptyDrone) }, { cur:0, pats:fill([emptyLoop(), L2, L3], emptyLoop) }, { cur:0, pats:fill(R, emptyRit) }, { cur:0, pats:fill(C, emptyChant) } ],
    chain:[ { p:[0,-1,-1,-1], bars:4 }, { p:[0,0,-1,-1], bars:4 }, { p:[0,0,0,-1], bars:4 }, { p:[1,0,0,0], bars:4 }, { p:[2,1,1,0], bars:4 }, { p:[3,1,1,1], bars:4 }, { p:[0,0,-1,1], bars:4 }, { p:[0,-1,-1,-1], bars:4 } ] };
}
function starter(name){
  const S = baseState(), P = S.params;
  if (name === 'liturgy'){ S.bpm = 96; S.mode = 'song'; S.dev[1].cur = 1; S.dev[2].cur = 1;
    Object.assign(P, { 'fx.ring':.35, 'fx.rfreq':.55, 'fx.crush':.25, 'm2.snd':.55, 'm1.snd':.6, 'lp.grit':.55, 'lp.smear':.25, 'dr.part':.7, 'dr.beat':.7, 'fx.t60':.35, 'g.swing':.1 });
    S.chain = [ { p:[-1,1,1,-1], bars:4 }, { p:[0,1,1,-1], bars:4 }, { p:[1,2,1,0], bars:4 }, { p:[3,1,1,1], bars:4 }, { p:[-1,2,0,-1], bars:2 }, { p:[2,1,1,0], bars:4 } ]; }
  if (name === 'equinox'){ S.bpm = 58; S.mode = 'song';
    Object.assign(P, { 'fx.t60':.85, 'fx.cath':.65, 'fx.damp':.65, 'dr.beat':.25, 'dr.swell':.5, 'dr.breath':.35, 'm2.lvl':.55, 'rm.2':1, 'rm.3':1, 'rm.4':1, 'm2.snd':.7 });
    S.chain = [ { p:[0,-1,0,-1], bars:8 }, { p:[1,0,0,-1], bars:8 }, { p:[2,0,0,1], bars:8 }, { p:[3,-1,0,-1], bars:8 } ]; }
  if (name === 'rite') S.mode = 'song';
  return S;
}
//CORE>>
