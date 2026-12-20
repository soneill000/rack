//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(t*sr));
  const mtof = m => 440*Math.pow(2,(m-69)/12);
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(fc,sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  let bpm = 170, duck = 0;
  const fadeStep = 1/(0.003*sr), inStep = 1/(0.0012*sr), edgeLen = 0.004*sr;

  // ---------- break slicer: 16 slices, choke, reverse, pitch, rolls ----------
  function Slicer(id, isMain){
    let buf = null, src = 120, kick = null, sl = 1, rollLeft = 0, rollInt = 0, rollCnt = 0, last = null, cur = 0;
    const vs = [{on:false},{on:false}];
    function start(k, rev, semi){
      if (!buf) return;
      const o = vs[cur]; if (o.on) o.fo = true;
      cur ^= 1; const v = vs[cur];
      const g = P(id+'.gate',1), sh = Math.round((P(id+'.pitch',.5)-.5)*24);
      v.rate = (bpm/src)*Math.pow(2,(semi+sh)/12);
      v.a = k*sl; v.b = Math.min(buf.length-1, v.a + sl*(0.12 + 0.88*g) + (g > 0.98 ? sl*0.5 : 0));
      v.dir = rev ? -1 : 1; v.pos = rev ? v.b-1 : v.a; v.env = 0; v.on = true; v.fo = false;
      if (isMain && kick && kick[k]) duck = 1;
    }
    return {
      load(d, s, km){ buf = d; src = s; kick = km; sl = Math.floor(d.length/16); vs[0].on = vs[1].on = false; },
      trig(k, rev, semi, n, stepS){ last = [k,rev,semi]; start(k,rev,semi); rollLeft = n-1; rollInt = stepS/n; rollCnt = rollInt; },
      stop(){ for (const v of vs) if (v.on) v.fo = true; rollLeft = 0; },
      tick(){
        if (rollLeft > 0 && --rollCnt <= 0){ start(last[0],last[1],last[2]); rollLeft--; rollCnt = rollInt; }
        let o = 0;
        for (let j=0; j<2; j++){ const v = vs[j]; if (!v.on) continue;
          if (v.fo){ v.env -= fadeStep; if (v.env <= 0){ v.on = false; continue; } }
          else if (v.env < 1){ v.env += inStep; if (v.env > 1) v.env = 1; }
          const pos = v.pos; if (pos < v.a || pos >= v.b){ v.on = false; continue; }
          const i = pos | 0, fr = pos - i, s = buf[i] + (buf[i+1]-buf[i])*fr;
          const rem = v.dir > 0 ? v.b - pos : pos - v.a;
          o += s*v.env*Math.min(1, rem/(edgeLen*v.rate)); v.pos += v.rate*v.dir;
        }
        return o;
      }
    };
  }

  // ---------- bass: Reese, deep sub, or pulse + sub-oscillator ----------
  function Bass(){
    let f = 55, ft = 55, p1 = 0, p2 = 0, p3 = 0, ps = 0, pso = 0, env = 0, tgt = 0, lph = 0, hx = 0, hy = 0, fenv = 0, cnt = 0;
    const flt = SVF(), fdc = tc(0.15); let det = .5, mot = .4, cutO = 3.6, q = .7, drv = 1, glc = .01, relc = .999, sub = .5, model = 0, envA = .3;
    return {
      sync(){ model = P('r.model',0) | 0; det = P('r.det',.5); mot = P('r.mot',.4); cutO = P('r.cut',.45)*8; q = 0.6 + Math.pow(P('r.res',.25),2)*8; envA = P('r.env',.3);
        drv = 1 + Math.pow(P('r.drive',.3),2)*12; glc = 1 - tc(0.003 + Math.pow(P('r.glide',.3),2)*0.25); relc = tc(0.01 + Math.pow(P('r.rel',.3),2)*0.6); sub = P('r.sub',.6); },
      on(m, leg){ ft = mtof(m); if (!leg || env < 0.01){ f = ft; fenv = 1; } tgt = 1; },
      off(){ tgt = 0; },
      tick(){
        if (tgt === 0 && env < 1e-5){ env = 0; return 0; }
        env = tgt ? env + (1-env)*0.02 : env*relc; fenv *= fdc;
        f += (ft-f)*glc;
        if ((cnt++ & 15) === 0) flt.set(40*Math.pow(2, Math.min(9, cutO + envA*fenv*4)), q);
        if (model === 1){
          ps += f/sr; if (ps >= 1) ps -= 1;
          const s1 = Math.sin(TAU*ps) + 0.18*det*Math.sin(2*TAU*ps);
          return Math.tanh(s1*drv)/Math.tanh(drv)*0.72*env;
        }
        lph += TAU*(0.08 + mot*1.6)/sr; if (lph > TAU) lph -= TAU;
        if (model === 2){
          const d1 = f/sr, pw = 0.5 - det*0.42*(0.55 + 0.45*Math.sin(lph*1.7));
          p1 += d1; if (p1 >= 1) p1 -= 1; let q2 = p1 + pw; if (q2 >= 1) q2 -= 1;
          const pulse = (2*p1-1-blep(p1,d1)) - (2*q2-1-blep(q2,d1));
          const dd = d1*0.5; pso += dd; if (pso >= 1) pso -= 1; let h2 = pso + .5; if (h2 >= 1) h2 -= 1;
          const sq = (pso < .5 ? 1 : -1) + blep(pso,dd) - blep(h2,dd);
          flt.run((pulse*0.5 + sq*sub*0.6)*0.5);
          return Math.tanh(flt.lp*drv)/Math.sqrt(drv)*1.4*env;
        }
        const d = (4 + det*36)*(1 + 0.7*mot*Math.sin(lph));
        const f2 = f*Math.pow(2, d/1200), f3 = f*Math.pow(2, -d*0.6/1200), d1 = f/sr, d2 = f2/sr, d3 = f3/sr;
        p1 += d1; if (p1 >= 1) p1 -= 1; p2 += d2; if (p2 >= 1) p2 -= 1; p3 += d3; if (p3 >= 1) p3 -= 1;
        const x = ((2*p1-1-blep(p1,d1)) + (2*p2-1-blep(p2,d2)) + 0.7*(2*p3-1-blep(p3,d3)))*0.3;
        flt.run(x); const y = Math.tanh(flt.lp*drv)/Math.sqrt(drv)*1.3;
        hy = y - hx + 0.987*hy; hx = y;
        ps += f/sr; if (ps >= 1) ps -= 1;
        return (hy + (y-hy)*(1-sub) + Math.sin(TAU*ps)*sub*0.9)*env;
      }
    };
  }

  // ---------- keys: polyphonic e-piano, poly pad or glass, with chorus and tremolo ----------
  function Keys(){
    const V = []; for (let i=0; i<10; i++) V.push({ on:false, m:0, f:0, pc:0, pm:0, p2:0, p3:0, env:0, tgt:0, idx:1, ti:1, dec:1, seq:false, age:0 });
    let model = 0, tone = .5, atkC = .2, relC = .999, chor = .4, trem = .3, tph = 0, cph = 0, age = 0, cw = 0, cnt = 0;
    const flt = SVF(), CB = 4096, cb = new Float32Array(CB), idxD = tc(0.5), tiD = tc(0.018), decEP = tc(2.2), decG = tc(1.1), ms = sr*0.001;
    const o = { side:0,
      sync(){ model = P('k.model',0) | 0; tone = P('k.tone',.5); atkC = 1 - tc(0.002 + Math.pow(P('k.atk',.05),2)*1.5); relC = tc(0.05 + Math.pow(P('k.rel',.35),2)*3);
        chor = P('k.chor',.4); trem = P('k.trem',.3); },
      on(m, seq){ let v = V.find(x => !x.on) || V.reduce((a,b) => a.age < b.age ? a : b);
        v.on = true; v.m = m; v.f = mtof(m); v.pc = v.pm = v.p2 = v.p3 = Math.random()*0.01; v.env = 0; v.tgt = 1; v.idx = 1; v.ti = 1; v.dec = 1; v.seq = seq; v.age = age++; },
      off(m){ for (const v of V) if (v.on && !v.seq && v.m === m) v.tgt = 0; },
      seqOff(){ for (const v of V) if (v.on && v.seq) v.tgt = 0; },
      tick(){
        if ((cnt++ & 31) === 0) flt.set(150*Math.pow(2, tone*6.5), 0.8);
        let x = 0, pad = 0;
        for (let i=0; i<10; i++){ const v = V[i]; if (!v.on) continue;
          if (v.tgt) v.env += (1 - v.env)*(model === 0 ? 0.3 : atkC); else { v.env *= relC; if (v.env < 1e-4){ v.on = false; continue; } }
          const fs = v.f/sr;
          if (model === 0){
            v.pm += fs; if (v.pm >= 1) v.pm -= 1; v.pc += fs; if (v.pc >= 1) v.pc -= 1; v.p2 += fs*14; if (v.p2 >= 1) v.p2 -= 1;
            const mod = Math.sin(TAU*v.pm)*v.idx*(0.4 + tone*2.4);
            x += (Math.sin(TAU*v.pc + mod) + Math.sin(TAU*v.p2)*v.ti*0.22)*v.env*v.dec*0.32;
            v.idx *= idxD; v.ti *= tiD; v.dec *= decEP;
          } else if (model === 1){
            const f1 = fs*1.004, f2 = fs*0.996;
            v.pc += f1; if (v.pc >= 1) v.pc -= 1; v.pm += f2; if (v.pm >= 1) v.pm -= 1; v.p3 += fs*0.5; if (v.p3 >= 1) v.p3 -= 1;
            pad += ((2*v.pc-1-blep(v.pc,f1)) + (2*v.pm-1-blep(v.pm,f2)) + (v.p3 < .5 ? 0.5 : -0.5))*v.env*0.16;
          } else {
            v.pc += fs; if (v.pc >= 1) v.pc -= 1; v.p2 += fs*2.76; if (v.p2 >= 1) v.p2 -= 1; v.p3 += fs*5.4; if (v.p3 >= 1) v.p3 -= 1;
            x += (Math.sin(TAU*v.pc) + Math.sin(TAU*v.p2)*0.35*v.idx + Math.sin(TAU*v.p3)*0.15*v.ti)*v.env*v.dec*0.3;
            v.idx *= idxD; v.ti *= tiD; v.dec *= decG;
          }
        }
        if (model === 1){ flt.run(pad); x += flt.lp; }
        tph += TAU*4.6/sr; if (tph > TAU) tph -= TAU;
        const tr = Math.sin(tph), wob = model === 0 ? trem : trem*0.4;
        x *= 1 - wob*0.35*(0.5 + 0.5*tr);
        let side = x*wob*0.45*tr;
        cb[cw] = x; cph += TAU*0.55/sr; if (cph > TAU) cph -= TAU;
        if (chor > 0.01){
          const tap = dly => { let rp = cw - dly; if (rp < 0) rp += CB; const k = rp | 0, k2 = k + 1 >= CB ? 0 : k + 1; return cb[k] + (cb[k2]-cb[k])*(rp-k); };
          const c1 = tap((7 + 2.5*Math.sin(cph))*ms), c2 = tap((7 + 2.5*Math.sin(cph + PI))*ms);
          x += (c1 + c2)*chor*0.35; side += (c1 - c2)*chor*0.5;
        }
        if (++cw >= CB) cw = 0;
        o.side = side;
        return x;
      }
    };
    return o;
  }

  // ---------- chord stabs / pads ----------
  const CHS = [[0,3,7,12],[0,3,7,10],[3,7,10,14],[0,4,7,11],[0,5,7,12]];
  function Stab(){
    const ph = new Float64Array(8), fr = new Float64Array(8); let env = 0, tgt = 0, fenv = 0, cnt = 0;
    const flt = SVF(); let cut = .45, ea = .6, fdc = .999, rel = .999, atk = .05;
    return {
      sync(){ cut = P('s.cut',.45); ea = P('s.env',.6); fdc = tc(0.03 + Math.pow(P('s.dec',.4),2)*1.2); const l = P('s.len',.35); rel = tc(0.02 + l*l*2.5); atk = l > 0.75 ? 0.0015 : 0.05; },
      on(code){ const c = code-1, root = c % 12, iv = CHS[Math.floor(c/12)] || CHS[0], dt = 1 + P('s.det',.4)*0.008;
        for (let i=0; i<4; i++){ let m = 48 + root + iv[i]; while (m < 55) m += 12; while (m > 77) m -= 12; const fq = mtof(m); fr[2*i] = fq*dt; fr[2*i+1] = fq/dt; }
        tgt = 1; fenv = 1; },
      off(){ tgt = 0; },
      tick(){
        if (tgt === 0 && env < 1e-5){ env = 0; return 0; }
        env = tgt ? env + (1-env)*atk : env*rel; fenv *= fdc;
        if ((cnt++ & 31) === 0) flt.set(80*Math.pow(2, cut*7 + ea*fenv*4), 1.1);
        let x = 0;
        for (let i=0; i<8; i++){ const d = fr[i]/sr; let q = ph[i] + d; if (q >= 1) q -= 1; ph[i] = q; x += 2*q - 1 - blep(q,d); }
        flt.run(x*0.2);
        return flt.lp*env;
      }
    };
  }

  // ---------- sequencer + mixer ----------
  const sl = [Slicer('a',true), Slicer('b',false)], bass = Bass(), keys = Keys(), stab = Stab();
  const OFF = {}, pat = [null,null,null,null,null], pend = [null,null,null,null,null];
  let playing = false, step = 0, count = 0, dkS = 1;
  const gain = [0,0,0,0,0], rf = [SVF(),SVF(),SVF(),SVF(),SVF()];
  const DB = Math.ceil(sr*2.5), dbL = new Float32Array(DB), dbR = new Float32Array(DB); let dw = 0, dlpL = 0, dlpR = 0;
  const FB = 2048, fbL = new Float32Array(FB), fbR = new Float32Array(FB); let fw = 0, fph = 0;
  const axL = [0,0,0,0], ayL = [0,0,0,0], axR = [0,0,0,0], ayR = [0,0,0,0]; let pph = 0, pa = 0, pfL = 0, pfR = 0;
  let ci = 0, chL = 0, chR = 0, wph = 0;
  const xfL = SVF(), xfR = SVF();
  const rsc = sr/44100, combs = [1557,1617,1491,1422,1277,1356].map(n => ({ b:new Float32Array(Math.round(n*rsc)), i:0, lp:0 }));
  const aps = [225,556,341].map(n => ({ b:new Float32Array(Math.round(n*rsc)), i:0 }));
  function ap(a,x){ const y = a.b[a.i]; a.b[a.i] = x + y*0.5; if (++a.i >= a.b.length) a.i = 0; return y - x*0.5; }
  function ftap(buf,d){ let rp = fw - d; if (rp < 0) rp += FB; const k = rp | 0, k2 = k + 1 >= FB ? 0 : k + 1; return buf[k] + (buf[k2]-buf[k])*(rp-k); }
  // performance: throws, tape stop, spin-back
  let thD = 0, thR = 0, thDs = 0, thRs = 0, tMode = 0, tHeld = 0, tMix = 0, tRd = 0, tRate = 1;
  const RB = Math.ceil(sr*4), rbL = new Float32Array(RB), rbR = new Float32Array(RB); let rw = 0;
  const stopC = tc(0.22);

  function silence(d){ if (d < 2) sl[d].stop(); else if (d === 2) bass.off(); else if (d === 3) keys.seqOff(); else stab.off(); }
  function tick(){
    const len = sr*15/bpm, sh = P('g.shuf',0)*0.34, st = step, sd = len*((st & 1) ? 1-sh : 1+sh);
    if (st === 0) for (let d=0; d<5; d++) if (pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; if (!pat[d]) silence(d); }
    for (let d=0; d<2; d++){ const q = pat[d]; if (!q) continue; const s = q.s[st]; if (s >= 0) sl[d].trig(s, q.r[st], q.p[st], q.n[st] || 1, sd); }
    const b = pat[2]; if (b){ const v = b.n[st]; if (v > 0) bass.on(v, b.n[(st+15) % 16] !== 0); else if (v === 0) bass.off(); }
    const kq = pat[3]; if (kq){ const v = kq.k[st]; if (Array.isArray(v)){ keys.seqOff(); for (const m of v) keys.on(m, true); } }
    const c = pat[4]; if (c){ const v = c.c[st]; if (v > 0) stab.on(v); else if (v === 0) stab.off(); }
    post({t:'s', s:st});
    count += sd; step = (st+1) & 15;
  }

  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'buf': sl[m.d].load(m.data, m.src, m.kick); break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; if (!m.data) silence(m.d); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; count = 0; wph = 0; playing = true; break;
        case 'stop': playing = false; for (let d=0; d<5; d++) silence(d); post({t:'s', s:-1}); break;
        case 'note': bass.sync(); bass.on(m.midi,false); setTimeout0 = sr*0.35; break;
        case 'kon': keys.sync(); keys.on(m.midi,false); break;
        case 'koff': keys.off(m.midi); break;
        case 'chord': stab.sync(); stab.on(m.code); setTimeout1 = sr*0.4; break;
        case 'slice': sl[m.d].trig(m.k, 0, 0, 1, sr); break;
        case 'throw': if (m.k === 'd') thD = m.v; else thR = m.v; break;
        case 'tape': if (m.v){ tMode = m.m; tHeld = 1; tRate = m.m === 1 ? 1 : -0.6; tRd = rw - (m.m === 1 ? 64 : 1); if (tRd < 0) tRd += RB; } else tHeld = 0; break;
      }
    },
    render(Lo,Ro,n){
      bass.sync(); keys.sync(); stab.sync();
      const tg=[0,0,0,0,0], pl=[0,0,0,0,0], pr=[0,0,0,0,0], snd=[0,0,0,0,0], fm=[0,0,0,0,0];
      let anySolo = false; for (let d=0; d<5; d++) if (P('m'+d+'.solo',0)) anySolo = true;
      for (let d=0; d<5; d++){
        const lv = P('m'+d+'.lvl',.75), pan = P('m'+d+'.pan',.5);
        tg[d] = (P('m'+d+'.mute',0) || (anySolo && !P('m'+d+'.solo',0))) ? 0 : lv*lv*1.3;
        pl[d] = Math.cos(pan*PI/2)*1.414; pr[d] = Math.sin(pan*PI/2)*1.414; snd[d] = P('m'+d+'.snd',0);
        const f = P('m'+d+'.flt',.5);
        if (f < 0.47){ fm[d] = 1; rf[d].set(20000*Math.pow(2, -(0.47-f)/0.47*8), 1.1); }
        else if (f > 0.53){ fm[d] = 2; rf[d].set(25*Math.pow(2, (f-0.53)/0.47*8.3), 1.1); }
      }
      const vol = P('g.vol',.75), master = vol*vol*1.2, stepLen = sr*15/bpm;
      const on = P('fx.on',1) > 0.5, rr = P('fx.ret',.75), retG = rr*rr/0.5625;
      const drv = P('fx.drive',0), dg = 1 + drv*drv*30, dm = 1/(1 + drv*0.8);
      const crush = P('fx.crush',0), chold = 1 + Math.floor(crush*crush*36), cq = Math.pow(2, 15 - crush*12);
      const ph = P('fx.ph',0), pinc = TAU*(0.05*Math.pow(120, P('fx.phr',.3)))*16/sr, pnorm = 1/(1 + ph*0.4);
      const fl = P('fx.fl',0), finc = TAU*0.22/sr, ms = sr*0.001;
      const cut = P('fx.cut',1), wob = P('fx.wob',0), hp = P('fx.hp',0) > 0.5, fq = 0.6 + Math.pow(P('fx.res',.3),2)*14;
      const fOn = cut < 0.995 || wob > 0.005, winc = TAU/(P('fx.wrate',16)*stepLen);
      const dlv = P('fx.dlv',.5)*1.2, fb = P('g.dfb',.45)*0.85;
      let dlen = Math.round(P('g.dtime',3)*stepLen); if (dlen > DB-2) dlen = DB-2; if (dlen < 1) dlen = 1;
      const rvb = P('fx.rvb',.3), rfb = 0.72 + P('fx.rsz',.5)*0.2;
      const pump = P('fx.pump',0), duckC = tc(0.16);
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        if (setTimeout0 > 0 && --setTimeout0 <= 0) bass.off();
        if (setTimeout1 > 0 && --setTimeout1 <= 0) stab.off();
        duck *= duckC; dkS += ((1 - pump*duck) - dkS)*0.02;
        thDs += (thD - thDs)*0.004; thRs += (thR - thRs)*0.004;
        const sig0 = sl[0].tick(), sig1 = sl[1].tick(), sig2 = bass.tick(), sig3 = keys.tick(), sig4 = stab.tick();
        let cl=0, cr=0, bl=0, br=0;
        for (let d=0; d<5; d++){
          gain[d] += (tg[d]-gain[d])*0.003;
          let s = d === 0 ? sig0 : d === 1 ? sig1 : d === 2 ? sig2 : d === 3 ? sig3 : sig4;
          if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; if (d > 1) s *= dkS;
          const sd2 = d === 3 ? keys.side*gain[d]*dkS : 0;
          const x = snd[d], L = s*pl[d] + sd2, R = s*pr[d] - sd2;
          cl += L*(1-x); cr += R*(1-x); bl += L*x; br += R*x;
        }
        wph += winc; if (wph > TAU) wph -= TAU;
        if (on){
          if (drv > 0.005){ bl = Math.tanh(bl*dg)*dm; br = Math.tanh(br*dg)*dm; }
          if (crush > 0.005){ if (++ci >= chold){ ci = 0; chL = Math.round(bl*cq)/cq; chR = Math.round(br*cq)/cq; } bl = chL; br = chR; }
          if (ph > 0.005){
            if ((i & 15) === 0){ pph += pinc; if (pph > TAU) pph -= TAU; const t = Math.tan(PI*300*Math.pow(8, 0.5 + 0.5*Math.sin(pph))/sr); pa = (t-1)/(t+1); }
            let x = bl + pfL*ph*0.6, y = 0;
            for (let k=0; k<4; k++){ y = pa*x + axL[k] - pa*ayL[k]; axL[k] = x; ayL[k] = y; x = y; }
            pfL = x; bl = (bl + x*ph)*pnorm;
            x = br + pfR*ph*0.6;
            for (let k=0; k<4; k++){ y = pa*x + axR[k] - pa*ayR[k]; axR[k] = x; ayR[k] = y; x = y; }
            pfR = x; br = (br + x*ph)*pnorm;
          }
          if (fl > 0.005){ fph += finc; if (fph > TAU) fph -= TAU;
            const tL = ftap(fbL, (1 + 3*(0.5 + 0.5*Math.sin(fph)))*ms), tR = ftap(fbR, (1 + 3*(0.5 + 0.5*Math.sin(fph + 1.6)))*ms);
            fbL[fw] = bl + tL*fl*0.7; fbR[fw] = br + tR*fl*0.7; bl += tL*fl; br += tR*fl; }
          else { fbL[fw] = bl; fbR[fw] = br; }
          if (++fw >= FB) fw = 0;
          if (fOn){
            if ((i & 15) === 0){ const oct = (hp ? 1-cut : cut)*8.2 + wob*3*Math.sin(wph), fc = Math.max(40, 60*Math.pow(2,oct)); xfL.set(fc,fq); xfR.set(fc,fq); }
            xfL.run(bl); xfR.run(br); bl = hp ? xfL.hp : xfL.lp; br = hp ? xfR.hp : xfR.lp;
          }
        }
        // delay and reverb: fed by the rack plus any held throw of the whole dry mix
        const dinL = bl + cl*thDs, dinR = br + cr*thDs;
        let rp = dw - dlen; if (rp < 0) rp += DB;
        const oL = dbL[rp], oR = dbR[rp]; dlpL += (oL - dlpL)*0.4; dlpR += (oR - dlpR)*0.4;
        dbL[dw] = (on ? dinL : cl*thDs) + dlpR*fb; dbR[dw] = (on ? dinR : cr*thDs) + dlpL*fb; if (++dw >= DB) dw = 0;
        const dg2 = on ? Math.max(dlv, thDs*1.1) : thDs*1.1;
        let yl = 0, yr = 0; const rv = on ? Math.max(rvb, thRs) : thRs;
        if (rv > 0.005){ const x = ((on ? bl + br : 0) + (cl + cr)*thRs)*0.3; let y = 0;
          for (let c=0; c<6; c++){ const cb = combs[c], o = cb.b[cb.i]; cb.lp += (o - cb.lp)*0.6; cb.b[cb.i] = x + cb.lp*rfb; if (++cb.i >= cb.b.length) cb.i = 0; y += o; }
          y = ap(aps[0], y*0.25); yl = ap(aps[1], y)*rv*0.9; yr = ap(aps[2], y)*rv*0.9; }
        const rg = retG*dkS;
        let L = cl + ((on ? bl : 0) + oL*dg2 + yl)*rg, R = cr + ((on ? br : 0) + oR*dg2 + yr)*rg;
        // tape stop and spin-back read the last few seconds of output
        rbL[rw] = L; rbR[rw] = R; if (++rw >= RB) rw = 0;
        tMix += ((tHeld ? 1 : 0) - tMix)*0.006;
        if (tMix > 0.001 && tMode){
          if (tHeld){ if (tMode === 1) tRate *= stopC; else if (tRate > -4) tRate -= 0.00009; }
          let k = tRd | 0; const fr = tRd - k, k2 = k + 1 >= RB ? 0 : k + 1;
          const tl = rbL[k] + (rbL[k2]-rbL[k])*fr, tr = rbR[k] + (rbR[k2]-rbR[k])*fr;
          tRd += tRate; if (tRd < 0) tRd += RB; if (tRd >= RB) tRd -= RB;
          L = L*(1-tMix) + tl*tMix; R = R*(1-tMix) + tr*tMix;
        } else if (!tHeld) tMode = 0;
        Lo[i] = Math.tanh(L*master*0.7);
        if (Ro) Ro[i] = Math.tanh(R*master*0.7);
      }
    }
  };
  var setTimeout0 = 0, setTimeout1 = 0;
}

// ---------- break generator (runs on the page, not in the audio thread) ----------
const STYLES = [
  { name:'Funk',     K:[0,10],        S:[4,12], G:[7,9,15],          hat:2, O:[] },
  { name:'Rolling',  K:[0,6,10],      S:[4,12], G:[2,7,9,14,15],     hat:1, O:[] },
  { name:'Tumble',   K:[0,3,10,11],   S:[4,12], G:[6,7,14,15],       hat:2, O:[15] },
  { name:'Halftime', K:[0,7,10],      S:[8],    G:[3,11,13,14],      hat:2, O:[6] },
  { name:'Two-step', K:[0,10],        S:[4,12], G:[9],               hat:2, O:[2,10] },
  { name:'Sparse',   K:[0,6],         S:[4,12], G:[9],               hat:4, O:[] }
];
function mulberry(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }
function genBreak(o, sr){
  const rng = mulberry((o.seed|0) + 7), st = STYLES[o.style|0] || STYLES[0];
  const src = Math.round(80 + o.src*60), step = 60/src/4, N = Math.round(16*step*sr), out = new Float32Array(N);
  const tune = Math.pow(2, (o.tune-.5)*0.9), TAU = 2*Math.PI;
  const at = t => ((Math.round(t*sr) % N) + N) % N;
  function kick(t0, v){ const i0 = at(t0), n = Math.round(0.45*sr); let ph = 0;
    for (let i=0; i<n; i++){ const t = i/sr, f = 50*tune*(1 + 2.4*Math.exp(-t/0.022)); ph += f/sr;
      let s = Math.sin(TAU*ph)*Math.exp(-t/0.16); if (t < 0.004) s += (rng()*2-1)*0.4*(1 - t/0.004); out[(i0+i) % N] += s*v*0.95; } }
  function snare(t0, v, ghost){ const i0 = at(t0), n = Math.round((ghost ? 0.12 : 0.32)*sr); let lp = 0, lp2 = 0, p1 = 0, p2 = 0;
    const td = ghost ? 0.03 : 0.06, nd = ghost ? 0.045 : 0.13;
    for (let i=0; i<n; i++){ const t = i/sr; p1 += 188*tune/sr; p2 += 336*tune/sr;
      const nz = rng()*2-1; lp += (nz - lp)*0.55; lp2 += (lp - lp2)*0.08; const band = lp - lp2;
      const s = (Math.sin(TAU*p1)*0.5 + Math.sin(TAU*p2)*0.3)*Math.exp(-t/td) + band*1.6*Math.exp(-t/nd);
      out[(i0+i) % N] += s*v; } }
  function hat(t0, v, open){ const i0 = at(t0), n = Math.round((open ? 0.4 : 0.07)*sr); let lp = 0; const fr = [3150,4170,5320,6400]; const ph = [0,.2,.4,.6];
    for (let i=0; i<n; i++){ const t = i/sr, nz = rng()*2-1; lp += (nz - lp)*0.3; let m = 0;
      for (let k=0; k<4; k++){ ph[k] += fr[k]*tune/sr; if (ph[k] >= 1) ph[k] -= 1; m += ph[k] < .5 ? 1 : -1; }
      out[(i0+i) % N] += ((nz - lp)*0.8 + m*0.06)*Math.exp(-t/(open ? 0.2 : 0.028))*v*0.42; } }
  const kickMask = new Array(16).fill(false);
  for (let k=0; k<16; k++){
    const t = k*step + ((k & 1) ? o.swing*step*0.42 : 0) + (rng()-.5)*0.007*(0.4 + o.swing);
    if (st.K.includes(k)){ kick(t, 0.85 + rng()*0.15); kickMask[k] = true; }
    if (st.S.includes(k)) snare(t, 0.9 + rng()*0.1, false);
    else if (st.G.includes(k) && rng() < 0.3 + o.ghost*0.7) snare(t, 0.16 + rng()*0.16, true);
    else if ((k & 1) && !st.K.includes(k) && rng() < o.ghost*0.2) snare(t, 0.12 + rng()*0.1, true);
    const every = o.hats < 0.34 ? 4 : o.hats < 0.67 ? 2 : 1;
    if (st.O.includes(k)) hat(t, 0.55, true);
    else if (k % Math.max(every, st.hat === 4 ? 4 : 1) === 0 && o.hats > 0.05) hat(t, (k % 4 === 0 ? 0.8 : k % 2 === 0 ? 0.55 : 0.32)*(0.4 + o.hats*0.6)*(0.85 + rng()*0.3), false);
  }
  if (o.room > 0.02){
    const wet = new Float32Array(N), cs = [0.023,0.029,0.037,0.041].map(s => ({ b:new Float32Array(Math.round(s*sr)), i:0, lp:0 })), fbk = 0.5 + o.room*0.32;
    for (let pass=0; pass<2; pass++) for (let i=0; i<N; i++){ const x = out[i]*0.25; let y = 0;
      for (const c of cs){ const v = c.b[c.i]; c.lp += (v - c.lp)*0.45; c.b[c.i] = x + c.lp*fbk; if (++c.i >= c.b.length) c.i = 0; y += v; }
      if (pass) wet[i] = y; }
    for (let i=0; i<N; i++) out[i] += wet[i]*o.room*0.7;
  }
  { let lp = 0; const a = 1 - Math.exp(-2*Math.PI*(14000 - o.vinyl*9000)/sr);
    for (let i=0; i<2*N; i++){ const j = i % N; let x = out[j];
      if (i >= N){ x += (rng()*2-1)*0.006*o.vinyl; if (rng() < 0.00035*o.vinyl) x += (rng() < .5 ? -1 : 1)*0.35*o.vinyl; }
      lp += (x - lp)*a; if (i >= N) out[j] = lp; } }
  if (o.grit > 0.02){ const hold = 1 + Math.floor(o.grit*3), q = Math.pow(2, 15 - o.grit*6); let h = 0;
    for (let i=0; i<N; i++){ if (i % hold === 0) h = Math.round(out[i]*q)/q; out[i] = Math.tanh(h*(1 + o.grit*2.5)); } }
  let pk = 0; for (let i=0; i<N; i++) pk = Math.max(pk, Math.abs(out[i]));
  if (pk > 0) for (let i=0; i<N; i++) out[i] *= 0.9/pk;
  return { data:out, src, kick:kickMask };
}

// ---------- data ----------
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const QUAL = ['m','m7','m9','maj7','sus4'];
const ROWS = ['Break A','Break B','Bass','Keys','Stabs'];
const emptySlice = () => ({ s:new Array(16).fill(-1), r:new Array(16).fill(0), p:new Array(16).fill(0), n:new Array(16).fill(1) });
const straight = () => { const q = emptySlice(); for (let i=0; i<16; i++) q.s[i] = i; return q; };
const emptyLine = () => ({ n:new Array(16).fill(0) });
const emptyChord = () => ({ c:new Array(16).fill(0) });
const emptyKeys = () => ({ k:new Array(16).fill(0).map(() => []) });
const keyPat = (a, b) => { const q = emptyKeys(); q.k[0] = a; for (let i=1; i<8; i++) q.k[i] = -1; q.k[8] = b; for (let i=9; i<16; i++) q.k[i] = -1; return q; };
const VOX = { Em9:[52,55,59,62,66], Cmaj7:[48,52,55,59,64], Am9:[57,60,64,67,71], D9:[50,54,57,60,64], Gmaj7:[55,59,62,66,69], Bm7:[59,62,66,69] };
const ch = (root, q) => 1 + NOTE.indexOf(root) + 12*QUAL.indexOf(q);
function defaultParams(){
  const q = { 'g.vol':.75, 'g.shuf':0, 'g.dtime':3, 'g.dfb':.45,
    'fx.on':1, 'fx.ret':.75, 'fx.drive':0, 'fx.crush':0, 'fx.ph':0, 'fx.phr':.3, 'fx.fl':0, 'fx.cut':1, 'fx.res':.3, 'fx.wob':0, 'fx.wrate':16, 'fx.hp':0, 'fx.dlv':.45, 'fx.rvb':.3, 'fx.rsz':.55, 'fx.pump':.35,
    'a.pitch':.5, 'a.gate':1, 'b.pitch':.5, 'b.gate':1,
    'ga.style':0, 'ga.src':.6, 'ga.swing':.3, 'ga.ghost':.55, 'ga.hats':.6, 'ga.room':.35, 'ga.grit':.45, 'ga.vinyl':.3, 'ga.tune':.38, 'ga.seed':11,
    'gb.style':1, 'gb.src':.6, 'gb.swing':.35, 'gb.ghost':.8, 'gb.hats':.95, 'gb.room':.25, 'gb.grit':.55, 'gb.vinyl':.4, 'gb.tune':.5, 'gb.seed':23,
    'r.model':0, 'r.det':.5, 'r.mot':.4, 'r.cut':.45, 'r.res':.25, 'r.env':.3, 'r.drive':.3, 'r.glide':.3, 'r.rel':.3, 'r.sub':.6,
    'k.model':0, 'k.tone':.5, 'k.atk':.05, 'k.rel':.35, 'k.chor':.4, 'k.trem':.3, 'k.oct':3,
    's.cut':.45, 's.env':.6, 's.dec':.4, 's.len':.35, 's.det':.4 };
  for (let d=0; d<5; d++){ q['m'+d+'.lvl'] = [.8,.55,.72,.6,.55][d]; q['m'+d+'.pan'] = .5; q['m'+d+'.flt'] = [.5,.66,.5,.5,.5][d]; q['m'+d+'.snd'] = [.08,.12,0,.3,.45][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
function defaultState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const a2 = straight(); a2.s = [0,1,2,3,4,5,6,7,0,1,10,11,4,4,4,4]; a2.n = [1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,4]; a2.p = [0,0,0,0,0,0,0,0,0,0,0,0,0,2,4,7];
  const a3 = straight(); a3.s = [0,1,2,3,4,5,6,7,8,9,10,11,15,14,13,12]; a3.r = [0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1];
  const b1 = straight();
  const b2 = straight(); b2.s = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].map(i => i % 8); b2.p = new Array(16).fill(0).map((_,i) => i >= 8 ? 5 : 0);
  const r1 = emptyLine(); r1.n = [28,-1,-1,-1,-1,-1,-1,0,31,-1,-1,0,26,-1,28,-1];
  const r2 = emptyLine(); r2.n = [28,-1,-1,0,28,-1,-1,0,35,-1,33,-1,31,-1,-1,-1];
  const s1 = emptyChord(); s1.c = [ch('E','m9'),-1,-1,-1,0,0,0,0,0,0,ch('C','maj7'),-1,-1,0,0,0];
  const s2 = emptyChord(); s2.c = [ch('A','m9'),-1,0,0,0,0,ch('E','m9'),-1,0,0,0,0,0,0,ch('D','sus4'),0];
  return { v:1, bpm:170, params:defaultParams(), fxOpen:true, skin:'sound', mode:'pattern',
    dev:[ { cur:0, pats:fill([straight(), a2, a3], straight) }, { cur:0, pats:fill([b1, b2], straight) },
          { cur:0, pats:fill([r1, r2], emptyLine) }, { cur:0, pats:fill([keyPat(VOX.Em9, VOX.Cmaj7), keyPat(VOX.Am9, VOX.D9)], emptyKeys) }, { cur:0, pats:fill([s1, s2], emptyChord) } ],
    chain:[ { p:[0,-1,-1,-1,0], bars:2 }, { p:[0,0,0,-1,0], bars:4 }, { p:[1,0,1,-1,1], bars:2 }, { p:[0,1,0,0,0], bars:4 }, { p:[2,-1,1,1,1], bars:2 } ],
    wav:[null,null] };
}
function liquidState(){
  const S = defaultState(), P = S.params;
  Object.assign(P, { 'ga.style':1, 'ga.grit':.2, 'ga.vinyl':.22, 'ga.swing':.22, 'ga.ghost':.78, 'ga.room':.3, 'ga.tune':.45, 'ga.hats':.7, 'ga.seed':5,
    'gb.style':4, 'gb.hats':.95, 'gb.grit':.3, 'gb.ghost':.6, 'gb.seed':8, 'r.model':1, 'r.det':.3, 'r.drive':.25, 'r.glide':.25, 'r.rel':.25,
    'k.model':0, 'k.tone':.45, 'k.chor':.45, 'k.trem':.4, 'k.rel':.4, 's.len':.9, 's.cut':.35, 's.env':.2, 's.det':.6,
    'm2.lvl':.72, 'm3.lvl':.62, 'm3.snd':.3, 'm4.lvl':.38, 'm4.snd':.6, 'fx.rvb':.38, 'fx.rsz':.75, 'fx.pump':.3, 'fx.dlv':.35 });
  S.bpm = 174; S.mode = 'song';
  const r1 = emptyLine(); r1.n = [40,-1,-1,-1,-1,-1,-1,0,36,-1,-1,-1,-1,-1,-1,0];
  const r2 = emptyLine(); r2.n = [45,-1,-1,-1,-1,-1,-1,0,38,-1,-1,-1,-1,-1,43,-1];
  const s1 = emptyChord(); s1.c = [ch('E','m9'),-1,-1,-1,-1,-1,-1,-1,ch('C','maj7'),-1,-1,-1,-1,-1,-1,-1];
  const s2 = emptyChord(); s2.c = [ch('A','m9'),-1,-1,-1,-1,-1,-1,-1,ch('D','sus4'),-1,-1,-1,-1,-1,-1,-1];
  S.dev[2].pats[0] = r1; S.dev[2].pats[1] = r2; S.dev[4].pats[0] = s1; S.dev[4].pats[1] = s2;
  S.chain = [ { p:[-1,-1,-1,0,0], bars:4 }, { p:[-1,0,0,0,-1], bars:4 }, { p:[0,0,0,0,-1], bars:4 }, { p:[0,0,1,1,-1], bars:4 },
              { p:[1,0,1,1,1], bars:2 }, { p:[0,0,0,0,0], bars:4 }, { p:[-1,-1,0,1,1], bars:4 } ];
  return S;
}
function migrate(raw){
  if (raw.dev.length === 4){
    raw.dev.splice(3, 0, defaultState().dev[3]);
    raw.chain.forEach(e => { if (e.p.length === 4) e.p.splice(3, 0, -1); });
    for (const k of ['lvl','pan','flt','snd','mute','solo']) if (raw.params['m3.'+k] !== undefined){ raw.params['m4.'+k] = raw.params['m3.'+k]; delete raw.params['m3.'+k]; }
  }
  return raw;
}
//CORE>>
