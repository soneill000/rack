//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(t*sr));
  const mtof = m => 440*Math.pow(2,(m-69)/12);
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  let seed = 4242; const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(fc,sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  function Tone(){ let ph=0,a=0,sw=0,ac=0,sc=0,f0=100,amt=0;
    return { trig(f,lvl,dec,swAmt,swT){ f0=f; a=lvl; ac=tc(dec); amt=swAmt; sw=1; sc=tc(swT); ph=0; },
      tick(){ if (a < 1e-4) return 0; ph += f0*(1+amt*sw)/sr; if (ph >= 1) ph -= 1; sw *= sc; const o = Math.sin(TAU*ph)*a; a *= ac; return o; } }; }
  function Burst(){ let a=0,ac=0; return { trig(l,d){ a=l; ac=tc(d); }, tick(){ if (a < 1e-4) return 0; const o=a; a*=ac; return o; }, choke(){ ac=tc(0.005); } }; }
  let bpm = 74;

  // ---------- reggae kit ----------
  function Kit(){
    const kick=Tone(), r1=Tone(), r2=Tone(), s1=Tone(), s2=Tone(), tom=Tone();
    const rimN=Burst(), snE=Burst(), hat=Burst(), oh=Burst(), sh=Burst();
    const snF=SVF(), hatF=SVF(), shF=SVF(), rimF=SVF(); snF.set(1800,.7); hatF.set(7200,1); shF.set(5800,1.6); rimF.set(2600,3);
    const mfr = [205,304,370,523,540,800], mph = [0,.1,.2,.3,.4,.5];
    return {
      trig(v, vel){
        switch(v){
          case 0: kick.trig(46*Math.pow(2,(P('d.ktune',.4)-.5)*0.8), vel*1.1, 0.12 + P('d.kdec',.55)*0.5, 1.6, 0.03); break;
          case 1: { const t = 0.8 + P('d.rim',.5)*0.45; r1.trig(1650*t, vel*.5, .012, 0, 1); r2.trig(470*t, vel*.55, .028, 0, 1); rimN.trig(vel*.7, .006); break; }
          case 2: { const f = Math.pow(2,(P('d.stone',.5)-.5)*0.7), sn = P('d.snap',.5); s1.trig(215*f, vel*.5, .07, .4, .01); s2.trig(400*f, vel*.3, .05, .4, .01); snE.trig(vel*(.35 + sn*.7), .07 + sn*.12); break; }
          case 3: hat.trig(vel*.5, .02 + P('d.hdec',.3)*.06); oh.choke(); break;
          case 4: oh.trig(vel*.42, .12 + P('d.odec',.4)*.5); break;
          case 5: sh.trig(vel*.4, .04); break;
          case 6: tom.trig(150*Math.pow(2,(P('d.ttune',.5)-.5)), vel*.85, .22, .55, .05); break;
        }
      },
      tick(){
        const nz = rnd(); let m = 0;
        for (let i=0; i<6; i++){ mph[i] += mfr[i]*1.6/sr; if (mph[i] >= 1) mph[i] -= 1; m += mph[i] < .5 ? 1 : -1; }
        let o = Math.tanh(kick.tick()*1.3)*0.95 + tom.tick();
        const r = r1.tick() + r2.tick(), rn = rimN.tick(); if (r || rn){ rimF.run(nz*rn); o += Math.tanh(r*2)*0.55 + rimF.bp*1.2; }
        o += s1.tick() + s2.tick();
        const se = snE.tick(); if (se){ snF.run(nz); o += snF.hp*se*0.6; }
        const he = hat.tick() + oh.tick(); if (he){ hatF.run(m*0.12 + nz*0.6); o += hatF.hp*he; }
        const she = sh.tick(); if (she){ shF.run(nz); o += shF.bp*she*1.2; }
        return o;
      }
    };
  }

  // ---------- dub bass ----------
  function DubBass(){
    let f = 55, ft = 55, ph = 0, env = 0, tgt = 0, tone = .3, drv = 1, glc = .01, relc = .999; const flt = SVF();
    return {
      sync(){ tone = P('b.tone',.3); drv = 1 + Math.pow(P('b.drive',.25),2)*8; glc = 1 - tc(0.002 + Math.pow(P('b.glide',.1),2)*0.2); relc = tc(0.02 + Math.pow(P('b.rel',.3),2)*0.5); flt.set(90*Math.pow(2, tone*5.5), 0.75); },
      on(m, leg){ ft = mtof(m); if (!leg || env < 0.01) f = ft; tgt = 1; },
      off(){ tgt = 0; },
      tick(){
        if (!tgt && env < 1e-5){ env = 0; return 0; }
        env = tgt ? env + (1-env)*0.012 : env*relc; f += (ft-f)*glc; ph += f/sr; if (ph >= 1) ph -= 1;
        const tri = 1 - 4*Math.abs(ph - 0.5), x = Math.sin(TAU*ph)*(1 - tone*0.6) + tri*tone*0.7 + Math.sin(2*TAU*ph)*0.1;
        flt.run(x); return Math.tanh(flt.lp*drv)/Math.tanh(drv)*0.85*env;
      }
    };
  }

  // ---------- skank: plucked strings (Karplus-Strong) or organ bubble ----------
  const QS = [[0,4,7],[0,3,7],[0,4,7,10],[0,3,7,10]];
  function Skank(){
    const ML = Math.ceil(sr/60), S = []; for (let i=0; i<4; i++) S.push({ b:new Float32Array(ML), len:100, i:0, on:false, pend:0, f:0, mute:false, amp:0 });
    const org = [0,0,0,0].map(() => ({ f:0, p:[0,0,0,0] }));
    let model = 0, fb = .99, tone = .5, oenv = 0, otgt = 0, click = 0, hx = 0, hy = 0, lph = 0, notes = 0;
    function excite(s){ let lp = 0; const a = 0.15 + tone*0.8; for (let j=0; j<s.len; j++){ const v = rnd(); lp += (v - lp)*a; s.b[j] = lp*s.amp; } s.i = 0; s.on = true; s.mute = false; }
    return {
      sync(){ model = P('k.model',0) | 0; const c = P('k.chop',.4); fb = 0.9 + (1 - c)*0.098; tone = P('k.tone',.55); },
      on(code){ const c = code-1, root = c % 12, iv = QS[Math.floor(c/12)] || QS[0]; notes = iv.length;
        for (let i=0; i<4; i++){ const n = iv[Math.min(i, iv.length-1)] + (i >= iv.length ? 12 : 0); let m = 55 + ((root + n) % 12); if (i > 0 && m <= 55) m += 12; const f = mtof(m);
          const s = S[i]; s.f = f; s.len = Math.max(8, Math.min(ML-1, Math.round(sr/f))); s.amp = 0.6; s.pend = 1 + Math.round(i*0.0045*sr);
          org[i].f = f; }
        otgt = 1; click = 1; },
      off(){ for (const s of S) s.mute = true; otgt = 0; },
      tick(){
        let o = 0;
        if (model === 0){
          for (let k=0; k<4; k++){ const s = S[k];
            if (s.pend > 0 && --s.pend === 0) excite(s);
            if (!s.on) continue;
            const i = s.i, n = i + 1 >= s.len ? 0 : i + 1, y = s.b[i];
            s.b[i] = (y + s.b[n])*0.5*(s.mute ? 0.86 : fb); s.i = n; o += y;
            if (s.mute && Math.abs(y) < 1e-5) s.on = false;
          }
          hy = o - hx + 0.97*hy; hx = o;
          return Math.tanh(hy*4)*0.75;
        }
        oenv += (otgt - oenv)*(otgt ? 0.02 : 0.004); if (oenv < 1e-5 && !otgt) return 0;
        lph += TAU*6.2/sr; if (lph > TAU) lph -= TAU; const vib = 1 + 0.0025*Math.sin(lph);
        for (let k=0; k<Math.max(3, notes); k++){ const v = org[k], f = v.f*vib;
          v.p[0] += f/sr; v.p[1] += 2*f/sr; v.p[2] += 3*f/sr; v.p[3] += 4*f/sr;
          for (let j=0; j<4; j++) if (v.p[j] >= 1) v.p[j] -= 1;
          o += Math.sin(TAU*v.p[0]) + Math.sin(TAU*v.p[1])*(0.3 + tone*0.6) + Math.sin(TAU*v.p[2])*0.4*tone + Math.sin(TAU*v.p[3])*click*0.6; }
        click *= 0.9993;
        return o*oenv*0.24*(1 - 0.15*Math.sin(lph*0.9));
      }
    };
  }

  // ---------- melodica ----------
  function Melodica(){
    let f = 440, ft = 440, p1 = 0, env = 0, tgt = 0, va = 0, vph = 0, glc = .01, vib = .5, br = .4;
    const f1 = SVF(), f2 = SVF();
    return {
      sync(){ const t = P('m.tone',.5); f1.set(900 + t*700, 2.2); f2.set(2300 + t*1200, 3); glc = 1 - tc(0.003 + Math.pow(P('m.glide',.3),2)*0.15); vib = P('m.vib',.5); br = P('m.breath',.4); },
      on(m, leg){ ft = mtof(m); if (!leg || env < 0.01){ f = ft; va = 0; } tgt = 1; },
      off(){ tgt = 0; },
      tick(){
        if (!tgt && env < 1e-5){ env = 0; return 0; }
        env += ((tgt ? 1 : 0) - env)*(tgt ? 0.0015 : 0.0012); va += (1 - va)*0.00006; f += (ft - f)*glc;
        vph += TAU*5.4/sr; if (vph > TAU) vph -= TAU;
        const fm = f*(1 + va*vib*0.007*Math.sin(vph)), dt = fm/sr; p1 += dt; if (p1 >= 1) p1 -= 1;
        let p2 = p1 + .5; if (p2 >= 1) p2 -= 1;
        const saw = 2*p1 - 1 - blep(p1,dt), sq = (p1 < .5 ? 1 : -1) + blep(p1,dt) - blep(p2,dt);
        const x = saw*0.6 + sq*0.35 + rnd()*br*0.25*env;
        f1.run(x); f2.run(x);
        return (x*0.18 + f1.bp*0.8 + f2.bp*0.5)*env*1.3;
      }
    };
  }

  // ---------- dub siren ----------
  function Siren(){
    let held = 0, env = 0, ph = 0, lph = 0; const flt = SVF(); flt.set(3200, .8);
    return {
      set(v){ held = v; if (v) lph = 0; },
      tick(){
        env += ((held ? 1 : 0) - env)*(held ? 0.01 : 0.0009); if (env < 1e-4) return 0;
        lph += 0.3*Math.pow(2, P('sr.rate',.4)*5)/sr; if (lph >= 1) lph -= 1;
        const sh = P('sr.shape',0) | 0, l = sh === 0 ? 0.5 + 0.5*Math.sin(TAU*lph) : sh === 1 ? (lph < .5 ? 1 : 0) : sh === 2 ? lph : 1 - lph;
        const f = 220*Math.pow(2, P('sr.pitch',.5)*3 + l*P('sr.depth',.6)*1.6), dt = f/sr;
        ph += dt; if (ph >= 1) ph -= 1; let p2 = ph + .5; if (p2 >= 1) p2 -= 1;
        flt.run((ph < .5 ? 1 : -1) + blep(ph,dt) - blep(p2,dt));
        return flt.lp*env*0.3;
      }
    };
  }

  // ---------- sequencer + desk ----------
  const kit = Kit(), bass = DubBass(), skank = Skank(), mel = Melodica(), siren = Siren();
  const OFF = {}, pat = [null,null,null,null], pend = [null,null,null,null];
  let playing = false, step = 0, count = 0;
  const gain = [0,0,0,0], rf = [SVF(),SVF(),SVF(),SVF()], thr = [0,0,0,0], ths = [0,0,0,0];
  // tape echo
  const EB = Math.ceil(sr*4.2), eb = new Float32Array(EB); let ew = 0, dCur = sr*0.3, elp = 0, ehl = 0, wph = 0, fph2 = 0;
  const dSm = 1 - tc(0.12);
  function etap(d){ let rp = ew - d; while (rp < 0) rp += EB; const k = rp | 0, k2 = k + 1 >= EB ? 0 : k + 1; return eb[k] + (eb[k2]-eb[k])*(rp-k); }
  // springs
  function Spring(len, ap){ return { b:new Float32Array(Math.round(len*sr)), i:0, ax:new Float32Array(ap), ay:new Float32Array(ap), lp:0, fbv:0 }; }
  const springs = [Spring(0.0371, 10), Spring(0.0433, 10)];
  let kickS = 0;
  function springTick(s, x, g, a, lpA){
    let v = x + s.fbv*g;
    for (let k=0; k<s.ax.length; k++){ const y = a*v + s.ax[k] - a*s.ay[k]; s.ax[k] = v; s.ay[k] = y; v = y; }
    const out = s.b[s.i]; s.b[s.i] = v; if (++s.i >= s.b.length) s.i = 0;
    s.lp += (out - s.lp)*lpA; s.fbv = s.lp; return s.lp;
  }
  const big = [SVF(), SVF()];
  const VOX = 7;

  function silence(d){ if (d === 1) bass.off(); else if (d === 2) skank.off(); else if (d === 3) mel.off(); }
  function tick(){
    const len = sr*15/bpm, sh = P('g.shuf',0)*0.34, st = step, sd = len*((st & 1) ? 1-sh : 1+sh);
    if (st === 0) for (let d=0; d<4; d++) if (pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; if (!pat[d]) silence(d); }
    const dq = pat[0]; if (dq) for (let v=0; v<VOX; v++){ const x = dq.l[v][st]; if (x && !P('dm.'+v,0)) kit.trig(v, x === 2 ? 1 : 0.5); }
    const b = pat[1]; if (b){ const v = b.n[st]; if (v > 0) bass.on(v, b.n[(st+15) % 16] !== 0); else if (v === 0) bass.off(); }
    const k = pat[2]; if (k){ const v = k.c[st]; if (v > 0) skank.on(v); else if (v === 0) skank.off(); }
    const m = pat[3]; if (m){ const v = m.n[st]; if (v > 0) mel.on(v, m.n[(st+15) % 16] !== 0); else if (v === 0) mel.off(); }
    post({t:'s', s:st});
    count += sd; step = (st+1) & 15;
  }
  let aud = [0,0,0];
  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; if (!m.data) silence(m.d); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; count = 0; playing = true; break;
        case 'stop': playing = false; for (let d=0; d<4; d++) silence(d); post({t:'s', s:-1}); break;
        case 'drum': kit.trig(m.v, 1); break;
        case 'note': if (m.r === 1){ bass.sync(); bass.on(m.midi,false); aud[0] = sr*0.4; } else { mel.sync(); mel.on(m.midi,false); aud[2] = sr*0.5; } break;
        case 'chord': skank.sync(); skank.on(m.code); aud[1] = sr*0.18; break;
        case 'siren': siren.set(m.v); break;
        case 'kick': kickS = 1; break;
        case 'throw': thr[m.r] = m.v; break;
      }
    },
    render(Lo,Ro,n){
      bass.sync(); skank.sync(); mel.sync();
      const tg=[0,0,0,0], pl=[0,0,0,0], pr=[0,0,0,0], es=[0,0,0,0], ss=[0,0,0,0], fm=[0,0,0,0];
      let anySolo = false; for (let d=0; d<4; d++) if (P('m'+d+'.solo',0)) anySolo = true;
      for (let d=0; d<4; d++){
        const lv = P('m'+d+'.lvl',.75), pan = P('m'+d+'.pan',.5);
        tg[d] = (P('m'+d+'.mute',0) || (anySolo && !P('m'+d+'.solo',0))) ? 0 : lv*lv*1.3;
        pl[d] = Math.cos(pan*PI/2)*1.414; pr[d] = Math.sin(pan*PI/2)*1.414; es[d] = P('m'+d+'.echo',0); ss[d] = P('m'+d+'.spr',0);
        const f = P('m'+d+'.flt',.5);
        if (f < 0.47){ fm[d] = 1; rf[d].set(20000*Math.pow(2, -(0.47-f)/0.47*8), 1.1); }
        else if (f > 0.53){ fm[d] = 2; rf[d].set(25*Math.pow(2, (f-0.53)/0.47*8.3), 1.1); }
      }
      const stepLen = sr*15/bpm, vol = P('g.vol',.75), master = vol*vol*1.2;
      let dT = P('e.time',3)*stepLen*Math.pow(2, (P('e.rate',.5)-.5)*2); if (dT > EB/3.2) dT = EB/3.2;
      const efb = P('e.fb',.55)*1.15, lpA = 1 - Math.exp(-TAU*(700 + Math.pow(P('e.tone',.45),2)*11000)/sr), hpA = 1 - Math.exp(-TAU*(40 + Math.pow(P('e.cut',.35),2)*700)/sr);
      const wow = P('e.wow',.3), heads = P('e.heads',1) | 0, eret = Math.pow(P('e.ret',.7),2)*1.6;
      const sg = 0.55 + P('s.decay',.6)*0.4, sa = 0.35 + P('s.drip',.6)*0.5, slp = 1 - Math.exp(-TAU*(1200 + P('s.tone',.5)*5000)/sr), sret = Math.pow(P('s.ret',.5),2)*2.2;
      const sirL = Math.pow(P('sr.lvl',.6),2)*1.4, sirE = P('sr.echo',.7), sirS = P('sr.spring',.3);
      const hpK = P('x.hp',0), bigOn = hpK > 0.01; if (bigOn){ const fc = 20*Math.pow(2, hpK*7.2), q = 0.7 + Math.pow(P('x.res',.3),2)*9; big[0].set(fc,q); big[1].set(fc,q); }
      const kC = tc(0.035);
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        if (aud[0] > 0 && --aud[0] <= 0) bass.off(); if (aud[1] > 0 && --aud[1] <= 0) skank.off(); if (aud[2] > 0 && --aud[2] <= 0) mel.off();
        const sig = [kit.tick(), bass.tick(), skank.tick(), mel.tick()];
        let L = 0, R = 0, ein = 0, sin = 0;
        for (let d=0; d<4; d++){
          gain[d] += (tg[d]-gain[d])*0.003; ths[d] += (thr[d] - ths[d])*0.01;
          let s = sig[d]; if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; L += s*pl[d]; R += s*pr[d];
          ein += s*Math.max(es[d], ths[d]); sin += s*ss[d];
        }
        const sv = siren.tick()*sirL; L += sv; R += sv; ein += sv*sirE; sin += sv*sirS;
        // tape echo with drifting heads and saturating feedback
        dCur += (dT - dCur)*dSm/16; wph += TAU*0.6/sr; fph2 += TAU*6.5/sr; if (wph > TAU) wph -= TAU; if (fph2 > TAU) fph2 -= TAU;
        const dd = dCur*(1 + wow*(0.004*Math.sin(wph) + 0.0012*Math.sin(fph2)));
        const y1 = etap(dd), y2 = heads > 1 ? etap(dd*2) : 0, y3 = heads > 2 ? etap(dd*3) : 0;
        elp += (y1 - elp)*lpA; ehl += (elp - ehl)*hpA;
        eb[ew] = Math.tanh(ein + (elp - ehl)*efb); if (++ew >= EB) ew = 0;
        L += (y1 + y3*0.6)*eret; R += (y1*0.8 + y2*0.75)*eret;
        // spring tank, with a kick button
        let kin = 0; if (kickS > 1e-4){ kin = rnd()*kickS*0.9 + kickS*0.5; kickS *= kC; }
        const sx = Math.tanh(sin*0.8 + kin);
        L += springTick(springs[0], sx, sg, sa, slp)*sret; R += springTick(springs[1], sx, sg, sa*0.92, slp)*sret;
        if (bigOn){ big[0].run(L); big[1].run(R); L = big[0].hp; R = big[1].hp; }
        Lo[i] = Math.tanh(L*master*0.7);
        if (Ro) Ro[i] = Math.tanh(R*master*0.7);
      }
    }
  };
}

// ---------- data ----------
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const QUAL = ['','m','7','m7'];
const ROWS = ['Drums','Bass','Skank','Melodica'];
const VOICES = ['Kick','Rim','Snare','Hat','Open hat','Shaker','Tom'];
const ch = (root, q) => 1 + NOTE.indexOf(root) + 12*QUAL.indexOf(q);
const emptyDrums = () => ({ l:VOICES.map(() => new Array(16).fill(0)) });
const drums = lanes => { const q = emptyDrums(); lanes.forEach((s,v) => { if (s) [...s].forEach((c,i) => q.l[v][i] = c === '.' ? 0 : +c); }); return q; };
const emptyLine = () => ({ n:new Array(16).fill(0) });
const line = a => ({ n:a.slice() });
const emptyChord = () => ({ c:new Array(16).fill(0) });
const chords = a => ({ c:a.slice() });
function defaultParams(){
  const q = { 'g.vol':.75, 'g.shuf':.22,
    'd.ktune':.4, 'd.kdec':.55, 'd.rim':.5, 'd.stone':.5, 'd.snap':.5, 'd.hdec':.3, 'd.odec':.4, 'd.ttune':.5,
    'b.tone':.3, 'b.drive':.25, 'b.glide':.1, 'b.rel':.3, 'k.model':0, 'k.chop':.4, 'k.tone':.55, 'm.tone':.5, 'm.vib':.5, 'm.breath':.4, 'm.glide':.3,
    'e.time':3, 'e.rate':.5, 'e.fb':.55, 'e.tone':.45, 'e.cut':.35, 'e.wow':.3, 'e.heads':1, 'e.ret':.7,
    's.decay':.6, 's.drip':.6, 's.tone':.5, 's.ret':.5,
    'sr.pitch':.5, 'sr.rate':.4, 'sr.depth':.6, 'sr.shape':0, 'sr.lvl':.6, 'sr.echo':.7, 'sr.spring':.3, 'x.hp':0, 'x.res':.3 };
  for (let v=0; v<7; v++) q['dm.'+v] = 0;
  for (let d=0; d<4; d++){ q['m'+d+'.lvl'] = [.8,.8,.55,.5][d]; q['m'+d+'.pan'] = [.5,.5,.42,.6][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.echo'] = [0,0,.25,.35][d]; q['m'+d+'.spr'] = [.15,0,.2,.25][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
function defaultState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const D = [
    drums(['........2.......','........2.......','','1.2.1.2.1.2.1.2.','..............1.','.1.1.1.1.1.1.1.1','']),
    drums(['2.......2.1.....','....2.......2...','','1.2.1.2.1.2.1.2.','..1...1...1...1.','.1.1.1.1.1.1.1.1','']),
    drums(['2...2...2...2...','','........2.......','2121212121212121','','.1.1.1.1.1.1.1.1','']),
    drums(['........2.......','........2.......','............1212','1.2.1.2.1.2.....','','','..........2.2.22'])
  ];
  const B = [ line([0,0,45,-1,-1,0,48,0,0,0,52,-1,50,-1,48,0]), line([38,-1,-1,0,0,0,41,0,0,0,45,-1,43,-1,41,0]), line([45,-1,45,0,48,-1,45,0,52,-1,50,0,48,-1,45,0]) ];
  const K = [ chords([0,0,0,0,ch('A','m'),0,0,0,0,0,0,0,ch('A','m'),0,0,0]), chords([0,0,0,0,ch('D','m'),0,0,0,0,0,0,0,ch('D','m'),0,0,0]),
              chords([0,0,ch('A','m'),0,0,0,ch('A','m'),0,0,0,ch('D','m'),0,0,0,ch('E','m'),0]) ];
  const M = [ line([69,-1,-1,-1,72,-1,71,-1,69,-1,-1,-1,0,0,64,-1]), line([62,-1,65,-1,69,-1,-1,-1,67,-1,65,-1,64,-1,-1,0]) ];
  return { v:1, bpm:74, params:defaultParams(), skin:'console', mode:'pattern',
    dev:[ { cur:0, pats:fill(D, emptyDrums) }, { cur:0, pats:fill(B, emptyLine) }, { cur:0, pats:fill(K, emptyChord) }, { cur:0, pats:fill(M, emptyLine) } ],
    chain:[ { p:[0,0,-1,-1], bars:2 }, { p:[0,0,0,-1], bars:4 }, { p:[0,0,0,0], bars:4 }, { p:[0,-1,0,0], bars:2 }, { p:[1,1,1,1], bars:4 }, { p:[3,0,-1,-1], bars:1 }, { p:[0,0,0,0], bars:4 }, { p:[-1,0,-1,0], bars:2 } ] };
}
function steppersState(){
  const S = defaultState(); S.bpm = 76; S.mode = 'song';
  Object.assign(S.params, { 'k.model':1, 'k.tone':.6, 'g.shuf':.08, 'e.time':3, 'e.fb':.62, 'm2.echo':.15, 'm0.spr':.1, 'd.kdec':.4, 'b.tone':.45 });
  S.dev[0].cur = 2; S.dev[2].cur = 2; S.dev[1].cur = 2;
  S.dev[1].pats[3] = line([33,-1,0,33,36,-1,0,36,40,-1,0,40,38,-1,36,-1]);
  S.chain = [ { p:[2,-1,-1,-1], bars:2 }, { p:[2,3,-1,-1], bars:4 }, { p:[2,3,2,-1], bars:4 }, { p:[2,3,2,0], bars:4 }, { p:[3,-1,2,1], bars:2 }, { p:[2,2,2,0], bars:4 }, { p:[-1,3,-1,1], bars:2 } ];
  return S;
}
//CORE>>
