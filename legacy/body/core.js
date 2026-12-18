//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI;
  const tc = t => Math.exp(-1/(t*sr));
  const mtof = m => 440*Math.pow(2,(m-69)/12);
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };
  let seed = 242; const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(Math.max(fc,10),sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  let bpm = 124;
  const stepLen = () => sr*15/bpm;

  // ---------- Mono: a patchable MS-style synth voice (used twice: Sequence and Lead) ----------
  // sources: 0 LFO, 1 EG1, 2 EG2, 3 Noise, 4 Random (per note), 5 Accent, 6 Key, 7 VCO2 (audio)
  // destinations: 0 Pitch, 1 VCO2 pitch, 2 PW, 3 LP cutoff, 4 HP cutoff, 5 Peak, 6 Amp, 7 Drive
  function Mono(pre){
    const Q = (k,d) => P(pre+'.'+k, d);
    let f = 110, ft = 110, note = 60, p1 = 0, p2 = 0, ps = 0, gate = false, acc = 0, randV = 0, o2last = 0, cnt = 0;
    const e1 = { v:0, st:0 }, e2 = { v:0, st:0 };
    let lph = 0, lv = 0, shv = 0;
    const hp = SVF(), lp = SVF(), lp2 = SVF();
    let route = [], audio = false;
    const m = new Float64Array(8), src = new Float64Array(8);
    let w1=0,w2=0,pwB=.5,o2s=0,det=0,l1=1,l2=.4,sub=.3,nz=0,sync=0,hpB=.1,hpq=.1,ftp=0,cutB=.35,peak=.55,envA=.55,
        e1i=1,e1dc=.99,e1s=0,e2i=1,e2dc=.99,e2s=.8,e2rc=.99,lrate=1,lw=0,glc=1,accA=.6,drv=.35;
    const egTick = (e, inc, dc, s, rc) => {
      if (e.st === 1){ e.v += inc; if (e.v >= 1){ e.v = 1; e.st = 2; } }
      else if (e.st === 2) e.v = s + (e.v - s)*dc;
      else if (e.st === 3){ e.v *= rc; if (e.v < 1e-5){ e.v = 0; e.st = 0; } }
    };
    return {
      patch(list){ route = (list || []).map(c => [c[0]|0, c[1]|0, +c[2] || 0]); audio = route.some(r => r[0] === 7 || r[0] === 3); },
      sync(){ w1 = Q('w1',0); w2 = Q('w2',0); pwB = 0.05 + Q('pw',.5)*0.9; o2s = Q('o2p',0); det = Q('det',.3)*30; l1 = Q('l1',1); l2 = Q('l2',.4); sub = Q('sub',.3); nz = Q('nz',0); sync = Q('sync',0) > .5;
        hpB = Q('hp',.1); hpq = 0.6 + Math.pow(Q('hpq',.1),2)*10; ftp = Q('ft',0); cutB = Q('cut',.35); peak = Q('peak',.55); envA = Q('env',.55);
        e1i = 1/((0.001 + Math.pow(Q('e1a',0),2)*2)*sr); e1dc = tc(0.01 + Math.pow(Q('e1d',.3),2)*3); e1s = Q('e1s',0);
        e2i = 1/((0.001 + Math.pow(Q('e2a',0),2)*2)*sr); e2dc = tc(0.01 + Math.pow(Q('e2d',.5),2)*3); e2s = Q('e2s',.8); e2rc = tc(0.005 + Math.pow(Q('e2r',.1),2)*3);
        lrate = 0.05*Math.pow(2, Q('lr',.5)*8); lw = Q('lw',0);
        const gl = Q('glide',0); glc = gl < 0.02 ? 1 : 1 - tc(0.002 + gl*gl*0.25); accA = Q('acc',.6); drv = Q('drive',.35); },
      on(mi, a){ note = mi; ft = mtof(mi); if (glc === 1 || e2.v < 0.01) f = ft; gate = true; acc = a ? 1 : 0; randV = rnd(); e1.st = 1; e2.st = 1; },
      off(){ if (!gate) return; gate = false; e1.st = 3; e2.st = 3; },
      kill(){ gate = false; e1.st = 3; e2.st = 3; },
      tick(){
        // LFO runs always so it stays in time
        lph += lrate/sr; if (lph >= 1){ lph -= 1; shv = rnd(); }
        if (e2.st === 0 && !gate) return 0;
        egTick(e1, e1i, e1dc, e1s, e1dc); egTick(e2, e2i, e2dc, e2s, e2rc);
        f += (ft - f)*glc;
        const ctl = audio || (cnt++ & 7) === 0;
        if (ctl){
          lv = lw === 0 ? 1 - 4*Math.abs(lph - 0.5) : lw === 1 ? (lph < .5 ? 1 : -1) : lw === 2 ? 1 - 2*lph : shv;
          src[0] = lv; src[1] = e1.v; src[2] = e2.v; src[3] = rnd(); src[4] = randV; src[5] = acc; src[6] = (note - 60)/24; src[7] = o2last;
          m.fill(0); for (const r of route) m[r[1]] += src[r[0]]*r[2];
          const cut = 30*Math.pow(2, cutB*9 + e1.v*envA*5 + acc*e1.v*accA*2 + m[3]*5);
          const pk = Math.min(1, Math.max(0, peak + m[5]));
          const q = 0.6 + Math.pow(pk, 2.2)*24;
          if (ftp === 2){ lp.set(cut, 0.54); lp2.set(cut, 0.5 + pk*pk*6); } else lp.set(cut, q);
          hp.set(20*Math.pow(2, hpB*8 + m[4]*5), hpq);
        }
        const f1 = f*Math.pow(2, m[0]), d1 = Math.min(0.45, f1/sr);
        p1 += d1; let wrap = false; if (p1 >= 1){ p1 -= 1; wrap = true; }
        const pw = Math.min(0.97, Math.max(0.03, pwB + m[2]*0.45));
        let o1;
        if (w1 === 0) o1 = 2*p1 - 1 - blep(p1,d1);
        else if (w1 === 1){ let q2 = p1 - pw; if (q2 < 0) q2 += 1; o1 = (p1 < pw ? 1 : -1) + blep(p1,d1) - blep(q2,d1); }
        else if (w1 === 2) o1 = 1 - 4*Math.abs(p1 - 0.5);
        else o1 = rnd();
        const f2 = f1*Math.pow(2, (o2s + det*0.01 + m[1]*24)/12), d2 = Math.min(0.45, f2/sr);
        p2 += d2; if (p2 >= 1) p2 -= 1; if (sync && wrap) p2 = p1*d2/d1;
        let o2;
        if (w2 === 0) o2 = 2*p2 - 1 - (sync ? 0 : blep(p2,d2));
        else if (w2 === 1){ let q2 = p2 + 0.5; if (q2 >= 1) q2 -= 1; o2 = (p2 < .5 ? 1 : -1) + (sync ? 0 : blep(p2,d2) - blep(q2,d2)); }
        else if (w2 === 2) o2 = 1 - 4*Math.abs(p2 - 0.5);
        else o2 = (w1 === 3 ? (p1 < .5 ? 1 : -1) : o1)*(p2 < .5 ? 1 : -1);
        o2last = o2;
        ps += d1*0.5; if (ps >= 1) ps -= 1;
        const x = o1*l1 + o2*l2 + (ps < .5 ? 1 : -1)*sub*0.9 + (nz > 0 ? rnd()*nz : 0);
        hp.run(x); let y = hp.hp;
        if (ftp === 0){ lp.run(Math.tanh(y*1.3)); y = Math.tanh(lp.lp*(1 + peak*1.6))*0.95; }
        else if (ftp === 1){ lp.run(y*0.8); y = lp.lp; y = y/(1 + Math.abs(y)*0.35); }
        else { lp.run(y*0.8); lp2.run(lp.lp); y = Math.tanh(lp2.lp*1.25); }
        const dv = Math.min(1, Math.max(0, drv + m[7]));
        y = Math.tanh(y*(1 + dv*7))/(1 + dv*1.5);
        const amp = e2.v*Math.min(2, Math.max(0, 1 + m[6]));
        return y*amp*(0.75 + acc*accA*0.45)*1.35;
      }
    };
  }

  // ---------- Body: drum machine with five kit models ----------
  // per model: kick sweep, click, decay; snare tone/noise; hat noise mix; clap or clave; metal clang/cowbell/ride/anvil; bit grit
  const KM = [
    { kp:1, kc:1, kd:1, st:.55, sn:1, sd:1, hn:.15, hd:1, cm:0, tm:1, mm:0, bits:0, ind:0 },     // Body: analog 808-ish
    { kp:.45, kc:1.6, kd:.8, st:.35, sn:1.25, sd:.75, hn:.85, hd:.7, cm:0, tm:1, mm:1, bits:1, ind:0 }, // Digital: early sampled machines
    { kp:.25, kc:0, kd:.55, st:1, sn:.45, sd:.5, hn:1, hd:.45, cm:1, tm:2.1, mm:1, bits:0, ind:0 },     // Rhythm box: preset organ-top box
    { kp:1.3, kc:2, kd:1.5, st:.5, sn:1.4, sd:1.2, hn:.7, hd:1, cm:0, tm:.8, mm:3, bits:0, ind:1 },    // Industrial
    { kp:1, kc:.8, kd:1.35, st:.45, sn:1.3, sd:1.2, hn:.5, hd:1.3, cm:0, tm:1, mm:2, bits:0, ind:0 }    // Darkwave: 909-ish
  ];
  function Kit(){
    const k = { ph:0, a:0, pe:0, ck:0 }, s = { p1:0, p2:0, ta:0, na:0 }, c = { t:9, a:0, ph:0 }, t = { ph:0, a:0, pe:0 };
    const hat = { a:0, o:0, ph:new Float64Array(6) }, m = { a:0, p1:0, p2:0 };
    const sHP = SVF(), cBP = SVF(), hBP = SVF(), hHP = SVF(), mR = [SVF(),SVF(),SVF()], cbBP = SVF();
    const HF = [205.3,304.4,369.6,522.7,540,800];
    let km = KM[0], kf = 50, kdec = .99, pdep = 4, sdec = .99, tdec = .99, sf = 185, snap = .6, tf = 110, hf = 1, hcl = .99, odec = .999, mf = 400, mdec = .999, grit = 0, bh = 0, bv = 0;
    const kpe = tc(0.035), ckd = tc(0.0015), sTd = tc(0.07), cTail = tc(0.14), tpe = tc(0.05), clv = tc(0.025);
    cBP.set(1150, 2.2);
    return {
      sync(){ km = KM[P('bd.kit',0)] || KM[0];
        kf = 38 + P('bd.kick',.4)*40; pdep = (2 + P('bd.punch',.6)*6)*km.kp; const dk = P('bd.decay',.45);
        kdec = tc((0.12 + dk*0.45)*km.kd); sdec = tc((0.08 + dk*0.3)*km.sd); tdec = tc((0.12 + dk*0.4)*(km.tm > 2 ? .4 : 1)); odec = tc((0.18 + dk*0.5)*km.hd); hcl = tc(0.035*km.hd);
        mdec = tc((0.12 + dk*0.7)*(km.mm === 1 ? .35 : km.mm === 2 ? 2.2 : km.mm === 3 ? 1.4 : 1));
        sf = 140 + P('bd.snare',.45)*120; snap = P('bd.snap',.6); sHP.set((900 + snap*1600)*(km.bits ? 1.5 : 1), 0.8);
        tf = (70 + P('bd.tom',.45)*170)*km.tm; hf = 0.8 + P('bd.hat',.5)*0.5; hBP.set(9500*hf, 1.2); hHP.set(6500*hf, 0.8);
        mf = 220 + P('bd.metal',.45)*900; const rq = km.mm === 3 ? 2 : 1; mR[0].set(mf*2.3, 14*rq); mR[1].set(mf*3.71, 18*rq); mR[2].set(mf*5.43, 22*rq);
        cbBP.set(mf*1.9, 3);
        grit = P('bd.grit',.3) + km.ind*0.25; },
      trig(v, vel){
        switch(v){
          case 0: k.a = vel; k.pe = 1; k.ck = vel*km.kc; k.ph = 0; break;
          case 1: s.ta = vel; s.na = vel; break;
          case 2: c.t = 0; c.a = vel; c.ph = 0; break;
          case 3: t.a = vel; t.pe = 1; t.ph = 0; break;
          case 4: hat.a = vel*0.8; hat.o = 0; break;
          case 5: hat.o = vel*0.8; hat.a = 0; break;
          case 6: m.a = vel; break;
        }
      },
      tick(){
        let o = 0; const nz = rnd();
        if (k.a > 1e-4){ k.pe *= kpe; k.ph += kf*(1 + k.pe*pdep)/sr; if (k.ph >= 1) k.ph -= 1; o += Math.sin(TAU*k.ph)*k.a*1.25 + nz*k.ck*0.3; k.a *= kdec; k.ck *= ckd; }
        if (s.ta > 1e-4 || s.na > 1e-4){ s.p1 += sf/sr; s.p2 += sf*1.78/sr; if (s.p1 >= 1) s.p1 -= 1; if (s.p2 >= 1) s.p2 -= 1;
          sHP.run(nz); o += (Math.sin(TAU*s.p1) + Math.sin(TAU*s.p2)*0.5)*s.ta*km.st + sHP.hp*s.na*(0.5 + snap*0.6)*km.sn; s.ta *= sTd; s.na *= sdec;
          if (km.ind) o += Math.sin(TAU*s.p2*3.3)*s.na*0.25; }
        if (c.a > 1e-4){
          if (km.cm === 1){ c.ph += 2500/sr; if (c.ph >= 1) c.ph -= 1; o += Math.sin(TAU*c.ph)*c.a*0.8; c.a *= clv; }
          else { c.t += 1/sr; const ph = c.t < 0.032 ? (c.t % 0.0105)/0.0105 : 1; const e = c.t < 0.032 ? Math.exp(-ph*5) : 1; if (c.t >= 0.032) c.a *= cTail;
            cBP.run(nz); o += cBP.bp*c.a*e*1.6; } }
        if (t.a > 1e-4){ t.pe *= tpe; t.ph += tf*(1 + t.pe*0.8)/sr; if (t.ph >= 1) t.ph -= 1; o += Math.sin(TAU*t.ph)*t.a*0.8; t.a *= tdec; }
        if (hat.a > 1e-4 || hat.o > 1e-4){ let sq = 0; for (let i=0; i<6; i++){ hat.ph[i] += HF[i]*hf/sr; if (hat.ph[i] >= 1) hat.ph[i] -= 1; sq += hat.ph[i] < 0.5 ? 1 : -1; }
          hBP.run(sq*0.17*(1 - km.hn) + nz*(0.15 + km.hn*0.5)); hHP.run(hBP.bp); o += hHP.hp*(hat.a*2.6 + hat.o*1.6); hat.a *= hcl; hat.o *= odec; }
        if (m.a > 1e-4){
          m.p1 += mf/sr; m.p2 += mf*1.47/sr; if (m.p1 >= 1) m.p1 -= 1; if (m.p2 >= 1) m.p2 -= 1;
          const q1 = m.p1 < .5 ? 1 : -1, q2 = m.p2 < .5 ? 1 : -1;
          if (km.mm === 1){ cbBP.run((q1 + q2)*0.5); o += cbBP.bp*m.a*0.9; }
          else if (km.mm === 2){ let sq = 0; for (let i=0; i<6; i++) sq += hat.ph[i] < 0.5 ? 1 : -1; hBP.run(sq*0.1 + nz*0.05); o += (hBP.bp*0.8 + q1*q2*0.05)*m.a; }
          else { const r = q1*q2, ex = r*m.a; let mm = 0; for (const f of mR){ f.run(ex); mm += f.bp; } o += (r*0.2 + mm*0.1)*m.a; }
          m.a *= mdec; }
        let y = Math.tanh(o*(1 + grit*5))/(1 + grit*1.4);
        if (km.bits){ if (++bh >= 2){ bh = 0; bv = Math.round(y*96)/96; } y = bv; }
        return y;
      }
    };
  }

  // ---------- Stab: four-voice chord synth with arpeggiator and chorus ----------
  const CHORDS = [[0],[0,12],[0,7],[0,7,12],[0,3,7],[0,4,7],[0,5,7],[0,3,7,10],[0,3,10,14]];
  function Stab(){
    const V = [0,1,2,3].map(() => ({ f:0, pa:0, pb:0, pm:0, on:false, amp:0, fl:SVF() }));
    let fenv = 0, cnt = 0, eng = 0, det = .4, cut = .45, envA = .5, fdec = .99, atk = .01, rel = .999, fm = .4, ratio = 2;
    let arp = 0, arpr = 1, arpOn = false, notes = [], ai = -1, adir = 1, at = 0, cho = 0, cph = 0;
    const CB = 2048, cb = new Float32Array(CB); let cw = 0;
    const tap = d => { let r = cw - d; if (r < 0) r += CB; const i = r | 0, i2 = (i+1) & (CB-1); return cb[i] + (cb[i2]-cb[i])*(r-i); };
    return {
      sync(){ eng = P('st.eng',0); det = P('st.det',.4); cut = P('st.cut',.45); envA = P('st.env',.5); fdec = tc(0.03 + Math.pow(P('st.fdec',.35),2)*1.2);
        atk = 1/((0.001 + Math.pow(P('st.att',0),2)*0.6)*sr); rel = tc(0.02 + Math.pow(P('st.rel',.3),2)*1.8); fm = P('st.fm',.4); ratio = P('st.ratio',2);
        arp = P('st.arp',0); arpr = P('st.arpr',1); cho = P('st.chorus',0); },
      on(root, shape){ const iv = CHORDS[shape] || CHORDS[0]; fenv = 1;
        if (arp){ notes = iv.map(i => root + i).concat(iv.map(i => root + i + 12)); arpOn = true; ai = arp === 2 ? notes.length : -1; adir = 1; at = 0; for (let i=1; i<4; i++) V[i].on = false; return; }
        arpOn = false; V.forEach((v,i) => { if (i < iv.length){ v.f = mtof(root + iv[i]); v.on = true; } else v.on = false; }); },
      off(){ arpOn = false; for (const v of V) v.on = false; },
      tick(){
        if (arpOn && --at <= 0){ at = stepLen()/arpr; const n = notes.length;
          if (arp === 1) ai = (ai + 1) % n; else if (arp === 2) ai = (ai - 1 + n) % n;
          else if (arp === 3){ ai += adir; if (ai >= n){ ai = n - 2; adir = -1; } if (ai < 0){ ai = 1; adir = 1; } ai = Math.max(0, Math.min(n-1, ai)); }
          else ai = Math.floor((rnd()*0.5 + 0.5)*n) % n;
          V[0].f = mtof(notes[ai]); V[0].on = true; V[0].amp *= 0.4; fenv = 1; }
        fenv *= fdec; const upd = (cnt++ & 31) === 0; let o = 0;
        for (const v of V){
          v.amp = v.on ? Math.min(1, v.amp + atk) : v.amp*rel; if (v.amp < 1e-5) continue;
          if (upd) v.fl.set(Math.min(sr*0.42, 60*Math.pow(2, cut*8 + fenv*envA*4.5)), 1.1);
          let x;
          if (eng === 1){ v.pm += v.f*ratio/sr; if (v.pm >= 1) v.pm -= 1; v.pa += v.f/sr; if (v.pa >= 1) v.pa -= 1;
            x = Math.sin(TAU*v.pa + Math.sin(TAU*v.pm)*fm*6*(0.25 + 0.75*fenv)); }
          else { const da = v.f*(1 - det*0.007)/sr, db = v.f*(1 + det*0.007)/sr; v.pa += da; v.pb += db; if (v.pa >= 1) v.pa -= 1; if (v.pb >= 1) v.pb -= 1;
            if (eng === 2) x = ((v.pa < 0.35 + 0.15*fenv ? 1 : -1) + (v.pb < .5 ? 1 : -1))*0.5;
            else x = (2*v.pa - 1 - blep(v.pa,da) + 2*v.pb - 1 - blep(v.pb,db))*0.5; }
          v.fl.run(x); o += (eng === 1 ? x : v.fl.lp)*v.amp;
        }
        o *= arpOn ? 1.6 : 0.5;
        cb[cw] = o; cw = (cw + 1) & (CB-1);
        if (cho > 0.01){ cph += TAU*0.5/sr; if (cph > TAU) cph -= TAU; const b = 0.006*sr, dd = 0.0025*sr;
          o = o*(1 - cho*0.35) + (tap(b + dd*Math.sin(cph)) + tap(b + dd*Math.sin(cph + 2.1)))*0.5*cho; }
        return o;
      }
    };
  }

  // ---------- Voice: barked syllables through formants, or slices of a loaded tape ----------
  const VOW = { a:[730,1090,2440], e:[530,1840,2480], i:[270,2290,3010], o:[570,840,2410], u:[300,870,2240] };
  const SYL = [ [1,'a','a'], [1,'e','i'], [1,'o','o'], [3,'o','u'], [2,'a','a'], [5,'i','a'], [0,'o','i'], [4,'a','a'] ];
  function Voice(){
    let act = false, t = 0, dur = .3, syl = SYL[0], f0 = 120, ph = 0, jit = 0, cnt = 0, vStart = 0, cDur = 0, cAmp = 0, cMode = 0;
    const fl = [SVF(),SVF(),SVF()], cf = SVF(), mh = SVF(), ml = SVF(), F = [700,1100,2400];
    let buf = null, tpos = 0, tend = 0, tact = false, tfade = 0, rate = 1, src = 0, mega = .5, drv = .4, crush = 0, shift = 1, rasp = .3, ci = 0, ch = 0;
    return {
      load(d){ buf = d; },
      sync(){ src = P('vo.src',0); mega = P('vo.mega',.55); drv = P('vo.drive',.45); crush = P('vo.crush',0); shift = Math.pow(2,(P('vo.form',.5)-.5)*0.9); rasp = P('vo.rasp',.35);
        const pt = P('vo.pitch',.45); f0 = 80*Math.pow(2, pt*1.6); rate = Math.pow(2,(pt-.45)*2); dur = 0.12 + P('vo.len',.35)*0.9;
        mh.set(250 + mega*450, 0.7); ml.set(9000 - mega*6200, 0.9); },
      say(i){
        if (src === 1 && buf){ const sl = buf.length/8; tpos = i*sl; tend = tpos + sl; tact = true; tfade = 0; return; }
        syl = SYL[i] || SYL[0]; t = 0; act = true; cMode = syl[0];
        vStart = [0, .03, 0, .012, .045, 0][cMode]; cDur = [0, .05, .007, .016, .045, 0][cMode];
        if (cMode === 1) cf.set(1300, 0.8); else if (cMode === 2) cf.set(700, 0.9); else if (cMode === 3) cf.set(1700, 2); else if (cMode === 4) cf.set(2600, 1.2);
        cAmp = [0, .55, 1.3, .9, .75, 0][cMode];
      },
      tick(){
        let y = 0; const nz = rnd();
        if (act){
          t += 1/sr;
          if (cMode && t < cDur){ cf.run(nz); const e = 1 - t/cDur; y += (cMode === 2 ? cf.lp : cMode === 1 || cMode === 4 ? cf.hp : cf.bp)*cAmp*e; }
          if (t >= vStart){
            const tv = t - vStart, ve = Math.min(1, tv/0.006)*Math.min(1, Math.max(0, (dur - tv)/0.045));
            if (tv > dur){ act = false; }
            if ((cnt & 63) === 0) jit += (rnd()*0.5 - jit)*0.3;
            const fall = 1.22 - 0.32*Math.min(1, tv/dur), f = f0*fall*(1 + jit*rasp*0.05), d = f/sr;
            ph += d; if (ph >= 1) ph -= 1;
            const x = (2*ph - 1 - blep(ph,d))*(1 - rasp*0.6) + nz*rasp*0.9;
            if ((cnt++ & 31) === 0){ let k = Math.min(1, tv/dur); k = k*k*(3 - 2*k); const A = VOW[syl[1]], B = VOW[syl[2]];
              for (let j=0; j<3; j++){ F[j] = (A[j] + (B[j]-A[j])*k)*shift; fl[j].set(F[j], [7,9,11][j]); } }
            let v = 0; for (let j=0; j<3; j++){ fl[j].run(x); v += fl[j].bp*[1,.7,.4][j]; }
            y += v*ve*1.4;
          }
        }
        if (tact && buf){
          const i = tpos | 0, i2 = Math.min(buf.length-1, i+1), s = buf[i] + (buf[i2]-buf[i])*(tpos - i);
          tfade = Math.min(1, tfade + 1/(0.003*sr)); const tail = Math.min(1, (tend - tpos)/(0.006*sr*rate));
          y += s*tfade*Math.max(0, tail)*1.4; tpos += rate; if (tpos >= tend || tpos >= buf.length - 1) tact = false;
        }
        if (y === 0 && !act && !tact) return 0;
        mh.run(y); ml.run(mh.hp); y = y*(1 - mega) + ml.lp*mega*1.6;
        y = Math.tanh(y*(1 + drv*9))/(1 + drv*1.8);
        if (crush > 0.01){ const hold = 1 + Math.floor(crush*crush*24), q = Math.pow(2, 12 - crush*8); if (++ci >= hold){ ci = 0; ch = Math.round(y*q)/q; } y = ch; }
        return y*0.9;
      }
    };
  }

  // ---------- sequencer, mixer, effects bus ----------
  const NR = 5;
  const seqS = Mono('sq'), lead = Mono('ld'), kit = Kit(), stab = Stab(), voice = Voice();
  const monos = [seqS, lead];
  const OFF = {}, pat = new Array(NR).fill(null), pend = new Array(NR).fill(null);
  let playing = false, step = 0, count = 0, swing = 0, sGate = 0, saud = 0;
  const mGate = [0,0], aud = [0,0];
  const gain = new Float64Array(NR), rf = [0,1,2,3,4].map(() => SVF());
  let rph = 0, ci = 0, chL = 0, chR = 0; const xfL = SVF(), xfR = SVF(), dtL = SVF(), dtR = SVF();
  const DB = Math.ceil(sr*2.5), dbL = new Float32Array(DB), dbR = new Float32Array(DB); let dw = 0;
  const CHB = 4096, chbL = new Float32Array(CHB), chbR = new Float32Array(CHB); let chw = 0, chph = 0;
  const ctap = (b, d) => { let r = chw - d; if (r < 0) r += CHB; const i = r | 0, i2 = (i+1) & (CHB-1); return b[i] + (b[i2]-b[i])*(r-i); };
  const rsc = sr/44100, FD = [887,1063,1223,1381,1559,1733,1901,2053].map(n => ({ b:new Float32Array(Math.round(n*rsc*1.2)), i:0, lp:0 }));
  const yv = new Float64Array(8); let ghold = 0, gg = 0;

  function applyRow(d){ if (d < 2 && !pat[d]) monos[d].off(); if (d === 3 && !pat[3]) stab.off(); }
  const gateFor = (arr, st, len, frac) => arr[(st+1) & 15] === -1 ? 1e12 : len*frac;
  function tick(){
    const len = stepLen(), sh = swing*0.34, st = step, sd = len*((st & 1) ? 1-sh : 1+sh);
    if (st === 0) for (let d=0; d<NR; d++) if (pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; applyRow(d); }
    for (let d=0; d<2; d++){ const q = pat[d]; if (!q) continue; const v = q.n[st], pre = d ? 'ld' : 'sq', frac = 0.12 + P(pre+'.gate',.55)*0.86;
      if (v > 0){ monos[d].on(v, q.a[st]); mGate[d] = frac >= 0.97 && q.n[(st+1)&15] !== 0 ? 1e12 : gateFor(q.n, st, sd, frac); }
      else if (v === -1) mGate[d] = gateFor(q.n, st, sd, frac); else monos[d].off(); }
    const kq = pat[2]; if (kq) for (let L=0; L<7; L++){ const x = kq.l[L][st]; if (x && !P('bm.'+L,0)) kit.trig(L, x === 2 ? 1 : 0.55); }
    const sq = pat[3]; if (sq){ const v = sq.n[st]; if (v > 0){ stab.on(v, P('st.chord',3)); sGate = gateFor(sq.n, st, sd, 0.1 + P('st.gate',.35)*0.88); } else if (v === -1) sGate = gateFor(sq.n, st, sd, 0.1 + P('st.gate',.35)*0.88); else stab.off(); }
    const vq = pat[4]; if (vq){ const v = vq.v[st]; if (v > 0) voice.say(v-1); }
    post({t:'s', s:st});
    count += sd; step = (st+1) & 15;
  }
  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; if (m.k === 'g.swing') swing = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'patch': (m.k === 'ld' ? lead : seqS).patch(m.v); break;
        case 'buf': voice.load(m.data); break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; applyRow(m.d); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; count = 0; playing = true; break;
        case 'stop': playing = false; monos.forEach(x => x.kill()); stab.off(); post({t:'s', s:-1}); break;
        case 'hit': kit.sync(); kit.trig(m.v, 1); break;
        case 'note': { const d = m.d ? 1 : 0; monos[d].sync(); monos[d].on(m.midi, 1); aud[d] = sr*0.3; break; }
        case 'chord': stab.sync(); stab.on(m.midi, P('st.chord',3)); saud = sr*0.4; break;
        case 'say': voice.sync(); voice.say(m.v); break;
      }
    },
    render(Lo,Ro,n){
      seqS.sync(); lead.sync(); kit.sync(); stab.sync(); voice.sync();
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
      const drv = P('fx.drive',0), dg = 1 + drv*drv*14;
      const ringM = P('fx.ring',0), rinc = TAU*30*Math.pow(60, P('fx.rfreq',.4))/sr;
      const crush = P('fx.crush',0), chold = 1 + Math.floor(crush*crush*30), cq = Math.pow(2, 15 - crush*11);
      const cut = P('fx.cut',1), hp = P('fx.hp',0) > 0.5, fOn = cut < 0.995; if (fOn){ const fc = 60*Math.pow(2, (hp ? 1-cut : cut)*8.2), q = 0.6 + Math.pow(P('fx.res',.3),2)*12; xfL.set(fc,q); xfR.set(fc,q); }
      const cho = P('fx.chorus',0), cinc = TAU*(0.15 + P('fx.crate',.35)*1.6)/sr, cbase = 0.012*sr, cdep = 0.0035*sr;
      const dlv = P('fx.dlv',.35), dfb = P('g.dfb',.4)*0.88; let dlen = Math.round(P('g.dtime',3)*sl); if (dlen > DB-2) dlen = DB-2;
      const dtone = 600*Math.pow(2, P('fx.dtone',.5)*5); dtL.set(dtone, 0.7); dtR.set(dtone, 0.7);
      const rv = P('fx.verb',.35), t60 = 0.3 + Math.pow(P('fx.size',.5),2)*4, damp = 0.25 + (1 - P('fx.damp',.5))*0.6;
      const gt = P('fx.gate',.4), gOpen = gt > 0.95, gLen = (0.06 + gt*0.6)*sr;
      const fdg = FD.map(L => Math.pow(10, -3*L.b.length/(t60*sr)));
      const rr = P('fx.ret',.75), retG = rr*rr/0.5625;
      const sig = new Float64Array(NR);
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        for (let d=0; d<2; d++){ if (mGate[d] > 0 && --mGate[d] <= 0) monos[d].off(); if (aud[d] > 0 && --aud[d] <= 0 && !playing) monos[d].off(); }
        if (sGate > 0 && --sGate <= 0) stab.off();
        if (saud > 0 && --saud <= 0 && !playing) stab.off();
        sig[0] = seqS.tick(); sig[1] = lead.tick(); sig[2] = kit.tick(); sig[3] = stab.tick(); sig[4] = voice.tick();
        let cl=0, cr=0, bl=0, br=0;
        for (let d=0; d<NR; d++){
          gain[d] += (tg[d]-gain[d])*0.003;
          let s = sig[d];
          if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; const x = snd[d], L = s*pl[d], R = s*pr[d];
          cl += L*(1-x); cr += R*(1-x); bl += L*x; br += R*x;
        }
        if (drv > 0.005){ bl = Math.tanh(bl*dg)/Math.sqrt(dg)*1.4; br = Math.tanh(br*dg)/Math.sqrt(dg)*1.4; }
        if (ringM > 0.005){ rph += rinc; if (rph > TAU) rph -= TAU; const c = Math.sin(rph); bl = bl*(1 - ringM) + bl*c*ringM*1.4; br = br*(1 - ringM) + br*c*ringM*1.4; }
        if (crush > 0.005){ if (++ci >= chold){ ci = 0; chL = Math.round(bl*cq)/cq; chR = Math.round(br*cq)/cq; } bl = chL; br = chR; }
        if (fOn){ xfL.run(bl); xfR.run(br); bl = hp ? xfL.hp : xfL.lp; br = hp ? xfR.hp : xfR.lp; }
        // stereo chorus
        chbL[chw] = bl; chbR[chw] = br;
        if (cho > 0.005){ chph += cinc; if (chph > TAU) chph -= TAU;
          const wl = ctap(chbL, cbase + cdep*Math.sin(chph)), wr = ctap(chbR, cbase + cdep*Math.sin(chph + PI/2));
          bl = bl*(1 - cho*0.4) + wl*cho*0.8; br = br*(1 - cho*0.4) + wr*cho*0.8; }
        chw = (chw + 1) & (CHB-1);
        // echo with darkening repeats
        let rp = dw - dlen; if (rp < 0) rp += DB;
        const eL = dbL[rp], eR = dbR[rp]; dtL.run(eL); dtR.run(eR);
        dbL[dw] = bl + dtR.lp*dfb; dbR[dw] = br + dtL.lp*dfb; if (++dw >= DB) dw = 0;
        // gated reverb: 8-line FDN, output gated by the dry bus (open the gate fully for a plain plate)
        let vL = 0, vR = 0;
        if (rv > 0.005){
          for (let k=0; k<8; k++){ const L = FD[k]; yv[k] = L.b[L.i]; }
          const a0=yv[0]+yv[1], a1=yv[0]-yv[1], a2=yv[2]+yv[3], a3=yv[2]-yv[3], a4=yv[4]+yv[5], a5=yv[4]-yv[5], a6=yv[6]+yv[7], a7=yv[6]-yv[7];
          const b0=a0+a2, b1=a1+a3, b2=a0-a2, b3=a1-a3, b4=a4+a6, b5=a5+a7, b6=a4-a6, b7=a5-a7;
          const h = [b0+b4, b1+b5, b2+b6, b3+b7, b0-b4, b1-b5, b2-b6, b3-b7], inL = bl*0.5 + eL*dlv*0.3, inR = br*0.5 + eR*dlv*0.3;
          for (let k=0; k<8; k++){ const L = FD[k]; L.lp += (h[k]*0.3535534 - L.lp)*damp; L.b[L.i] = L.lp*fdg[k] + (k & 1 ? inR : inL); if (++L.i >= L.b.length) L.i = 0; }
          if (gOpen) gg = 1; else { if (Math.abs(bl) + Math.abs(br) > 0.04) ghold = gLen; const tgt = ghold > 0 ? 1 : 0; if (ghold > 0) ghold--; gg += (tgt - gg)*(tgt ? 0.02 : 0.0025); }
          vL = (yv[0] + yv[2] + yv[4] + yv[6])*0.4*gg; vR = (yv[1] + yv[3] + yv[5] + yv[7])*0.4*gg;
        }
        const L = cl + (bl + eL*dlv + vL*rv)*retG, R = cr + (br + eR*dlv + vR*rv)*retG;
        Lo[i] = Math.tanh(L*master*0.75);
        if (Ro) Ro[i] = Math.tanh(R*master*0.75);
      }
    }
  };
}

// ---------- data ----------
const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const ROWS = ['Sequence','Lead','Body','Stab','Voice'];
const NR = 5;
const KITS = ['Body · analog','Digital · early sampled','Rhythm box · preset','Industrial','Darkwave · club'];
const LANESK = [
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Metal'],
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Cowbell'],
  ['Kick','Snare','Clave','Bongo','Hat','Cymbal','Cowbell'],
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Anvil'],
  ['Kick','Snare','Clap','Tom','Hat','Open hat','Ride'] ];
const KITP = [
  { 'bd.kick':.4, 'bd.punch':.6, 'bd.snare':.45, 'bd.snap':.6, 'bd.tom':.45, 'bd.hat':.5, 'bd.metal':.45, 'bd.decay':.45, 'bd.grit':.3 },
  { 'bd.kick':.45, 'bd.punch':.5, 'bd.snare':.55, 'bd.snap':.75, 'bd.tom':.5, 'bd.hat':.6, 'bd.metal':.5, 'bd.decay':.35, 'bd.grit':.15 },
  { 'bd.kick':.35, 'bd.punch':.4, 'bd.snare':.6, 'bd.snap':.35, 'bd.tom':.5, 'bd.hat':.7, 'bd.metal':.55, 'bd.decay':.4, 'bd.grit':0 },
  { 'bd.kick':.3, 'bd.punch':.75, 'bd.snare':.35, 'bd.snap':.8, 'bd.tom':.3, 'bd.hat':.4, 'bd.metal':.35, 'bd.decay':.55, 'bd.grit':.45 },
  { 'bd.kick':.4, 'bd.punch':.55, 'bd.snare':.5, 'bd.snap':.7, 'bd.tom':.45, 'bd.hat':.55, 'bd.metal':.6, 'bd.decay':.55, 'bd.grit':.1 } ];
const SYLN = ['HA','HEY','HO','GO','DA','JA','OI','KA'];
const CHORDN = ['Single','Octave','Fifth','Power','Minor','Major','Sus4','Minor 7','Minor 9'];
const SRCN = ['LFO','EG 1','EG 2','Noise','Random','Accent','Key','VCO 2'];
const DSTN = ['Pitch','VCO 2 pitch','Pulse width','LP cutoff','HP cutoff','Peak','Amp','Drive'];
const SYN_DEF = { w1:0, pw:.5, w2:0, o2p:0, det:.3, l1:1, l2:.4, sub:.3, nz:0, sync:0, hp:.1, hpq:.1, ft:0, cut:.35, peak:.55, env:.55,
  e1a:0, e1d:.3, e1s:0, e2a:0, e2d:.5, e2s:.8, e2r:.08, lw:0, lr:.5, acc:.6, gate:.55, glide:0, drive:.35 };
// [name, settings, cables [source, destination, amount]]
const PRESETS = [
  ['DAF run', { w1:0, l2:.35, det:.35, sub:.3, ft:0, cut:.35, peak:.55, env:.55, e1d:.3 }, []],
  ['Body pulse', { w1:1, pw:.35, o2p:-12, l2:.5, det:.2, sub:0, ft:1, cut:.3, peak:.35, env:.6, e1d:.22, e2d:.35, e2s:.6, gate:.5, drive:.25, acc:.5 }, []],
  ['Gallop growl', { w2:1, l2:.6, det:.5, sub:.4, ft:2, cut:.32, peak:.45, env:.55, e1d:.28, drive:.6 }, []],
  ['Screamer', { o2p:12, l2:.25, sub:.2, ft:0, cut:.28, peak:.9, env:.8, e1d:.25, drive:.7, acc:1, gate:.5 }, [[5,5,.25]]],
  ['Ring clang', { w1:1, w2:3, o2p:7, l1:.5, l2:.9, det:.1, ft:0, cut:.45, peak:.5, env:.5, e1d:.25, drive:.5 }, [[0,1,.06]]],
  ['Hollow square', { w1:1, pw:.5, w2:2, o2p:-12, l2:.5, sub:0, ft:1, cut:.42, peak:.2, env:.3, e1d:.4, e1s:.3, e2d:.6, e2s:.75, e2r:.25, gate:.85, drive:.1, acc:.3 }, []],
  ['Darkwave saw', { l2:.8, det:.55, sub:.35, ft:2, cut:.3, peak:.3, env:.35, e1d:.5, e1s:.2, e2d:.7, e2s:.85, e2r:.2, glide:.1, gate:.9, drive:.3, lr:.3 }, [[0,3,.05]]],
  ['Sync sweep', { o2p:12, l1:.3, l2:1, sync:1, ft:0, cut:.55, peak:.4, env:.4, e1d:.45, drive:.4 }, [[1,1,.4]]],
  ['Wobble', { w2:1, o2p:-12, l2:.5, ft:2, cut:.3, peak:.6, env:.2, e2s:1, gate:.95, lw:0, lr:.55 }, [[0,3,.3]]],
  ['S&H bleeps', { w1:1, pw:.3, l2:0, sub:0, ft:0, cut:.45, peak:.7, env:.3, e1d:.15, lw:3, lr:.62, gate:.5 }, [[0,3,.45]]],
  ['Cold lead', { w1:1, pw:.3, o2p:12, l2:.35, det:.2, sub:0, ft:1, cut:.55, peak:.25, env:.35, e1a:.15, e1d:.5, e1s:.4, e2a:.12, e2d:.6, e2s:.85, e2r:.4, glide:.18, gate:.9, lr:.45, drive:.15, acc:.3 }, [[0,0,.012]]],
  ['Minimal synth lead', { w1:1, pw:.5, w2:2, o2p:12, l2:.4, sub:0, ft:1, cut:.7, peak:.15, env:.2, e1d:.3, e2d:.4, e2s:.7, e2r:.2, gate:.6, drive:.1 }, []],
  ['Brass lead', { l2:.9, det:.55, sub:0, ft:2, cut:.4, peak:.25, env:.5, e1a:.25, e1d:.5, e1s:.5, e2a:.1, e2s:.9, e2r:.3, gate:.9, glide:.05 }, [[0,0,.008]]],
  ['Wind & static', { w1:3, l2:0, sub:0, nz:.6, hp:.45, hpq:.6, ft:0, cut:.6, peak:.85, env:.3, e2a:.3, e2s:.8, e2r:.5, gate:.95, lr:.25 }, [[0,3,.3],[4,3,.25]]],
  ['Sub drone', { w1:2, w2:2, o2p:-12, l2:.6, sub:.6, ft:2, cut:.25, peak:.2, env:.1, e2a:.2, e2s:1, e2r:.6, gate:1 }, []],
  ['Cross-mod snarl', { w2:1, o2p:7, l2:.3, ft:0, cut:.4, peak:.6, env:.4, e1d:.3, drive:.5 }, [[7,3,.25],[7,0,.03]]] ];
const presetVals = i => Object.assign({}, SYN_DEF, PRESETS[i][1]);
const emptyNotes = () => ({ n:new Array(16).fill(0), a:new Array(16).fill(0) });
const notesP = (n, a) => ({ n:n.slice(), a:(a || new Array(16).fill(0)).slice() });
const emptyKit = () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) });
const kitP = lanes => { const q = emptyKit(); lanes.forEach((s,L) => { if (s) [...s].forEach((c,i) => { if (i < 16) q.l[L][i] = c === '.' ? 0 : +c; }); }); return q; };
const emptyStab = () => ({ n:new Array(16).fill(0) });
const stabP = n => ({ n:n.slice() });
const emptyVoice = () => ({ v:new Array(16).fill(0) });
const voiceP = v => ({ v:v.slice() });
const A4 = [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0];
function setSynth(q, pre, i){ const v = presetVals(i); for (const k in v) q[pre+'.'+k] = v[k]; }
function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    'bd.kit':0, ...KITP[0],
    'st.eng':0, 'st.chord':3, 'st.det':.4, 'st.cut':.45, 'st.env':.5, 'st.fdec':.35, 'st.att':0, 'st.rel':.3, 'st.gate':.35, 'st.fm':.4, 'st.ratio':2, 'st.arp':0, 'st.arpr':1, 'st.chorus':.2,
    'vo.src':0, 'vo.pitch':.45, 'vo.len':.22, 'vo.form':.5, 'vo.rasp':.35, 'vo.mega':.55, 'vo.drive':.45, 'vo.crush':0,
    'fx.drive':0, 'fx.ring':0, 'fx.rfreq':.4, 'fx.crush':0, 'fx.cut':1, 'fx.res':.3, 'fx.hp':0, 'fx.chorus':0, 'fx.crate':.35,
    'g.dtime':3, 'g.dfb':.4, 'fx.dlv':.35, 'fx.dtone':.5, 'fx.verb':.35, 'fx.size':.5, 'fx.damp':.5, 'fx.gate':.4, 'fx.ret':.75 };
  setSynth(q, 'sq', 0); setSynth(q, 'ld', 10);
  for (let L=0; L<7; L++) q['bm.'+L] = 0;
  for (let d=0; d<NR; d++){ q['m'+d+'.lvl'] = [.75,.6,.75,.6,.65][d]; q['m'+d+'.pan'] = [.5,.56,.5,.62,.44][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.12,.35,.25,.35,.45][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
function baseState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const B = [
    notesP([33,33,45,33, 33,45,33,33, 33,33,45,33, 36,36,48,36], A4),
    notesP([0,33,33,33, 0,33,33,45, 0,33,33,33, 0,31,31,43], [0,1,0,0,0,1,0,1,0,1,0,0,0,1,0,1]),
    notesP([29,29,41,29, 29,41,29,29, 31,31,43,31, 31,43,31,31], A4),
    notesP([33,0,45,33, 0,45,33,0, 33,0,45,33, 40,0,43,45], [1,0,0,0,0,1,0,0,1,0,0,0,1,0,0,1]),
    notesP([33,-1,0,33, 0,33,-1,0, 38,-1,0,38, 36,0,31,0], [1,0,0,0,0,1,0,0,1,0,0,0,1,0,0,0]),
    notesP([28,0,28,40, 28,0,28,40, 24,0,24,36, 26,0,26,38], [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0]),
    notesP([26,26,26,26, 26,26,26,26, 22,22,22,22, 24,24,24,29], [1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0]),
    notesP([33,45,40,45, 33,45,40,45, 31,43,38,43, 29,41,36,41], A4) ];
  const L = [
    notesP([64,-1,-1,67, -1,-1,71,-1, 69,-1,67,-1, 66,-1,-1,0]),
    notesP([62,-1,-1,-1, -1,-1,0,0, 65,-1,64,-1, 62,-1,-1,0]),
    notesP([69,0,72,0, 76,0,74,72, 69,0,67,0, 64,-1,-1,0]),
    notesP([81,-1,0,0, 0,0,0,0, 79,-1,0,0, 0,0,0,0]) ];
  const K = [
    kitP(['2...2...2...2...','....2.......2...','','','1.2.1.2.1.2.1.2.','','']),
    kitP(['2...2...2...2.1.','....2.......2...','....2.......2...','','1111111111111111','..2...2...2...2.','1..1..1..1..1.1.']),
    kitP(['2..1..2...2.1...','....2..1....2...','............2...','','2.1.2.1.2.1.2.11','','.......1.......1']),
    kitP(['2...2...2...2...','....2...2.2.2222','','........1.1.2.2.','1.1.1.1.','','']),
    kitP(['','','','','1.1.1.1.1.1.1.1.','','2.......2.......']),
    kitP(['2.....2.2.......','....2.......2...','','','1111111111111111','','']),
    kitP(['2...2...2...2...','','....2.......2...','','..2...2...2...2.','','1.......1.......']),
    kitP(['2...2...2...2...','....2.......2..1','','','1.1.1.1.1.1.1.1.','','']) ];
  const T = [
    stabP([0,0,57,0, 0,0,57,0, 0,0,57,0, 0,0,55,0]),
    stabP([57,-1,0,0, 0,0,57,0, 0,57,-1,0, 60,-1,55,-1]),
    stabP([57,-1,-1,-1, -1,-1,-1,-1, 53,-1,-1,-1, 55,-1,-1,0]),
    stabP([52,-1,-1,-1, -1,-1,-1,-1, 57,-1,-1,-1, 59,-1,-1,-1]),
    stabP([50,-1,-1,-1, -1,-1,-1,-1, 55,-1,-1,-1, 57,-1,-1,-1]) ];
  const V = [
    voiceP([0,0,0,0, 1,0,0,0, 0,0,0,0, 2,0,0,0]),
    voiceP([6,0,0,0, 0,0,1,0, 0,0,0,0, 2,0,5,0]),
    voiceP([3,0,0,0, 0,0,0,0, 4,0,0,0, 0,0,0,0]),
    voiceP([3,0,0,0, 0,0,0,0, 7,0,0,0, 0,0,0,0]) ];
  return { v:2, bpm:124, params:defaultParams(), skin:'konstrukt', mode:'pattern',
    patch:{ sq:[], ld:PRESETS[10][2].map(c => c.slice()) }, pname:{ sq:0, ld:10 }, bay:{ sq:false, ld:false },
    dev:[ { cur:0, pats:fill(B, emptyNotes) }, { cur:0, pats:fill(L, emptyNotes) }, { cur:0, pats:fill(K, emptyKit) }, { cur:0, pats:fill(T, emptyStab) }, { cur:0, pats:fill(V, emptyVoice) } ],
    chain:[ { p:[0,-1,-1,-1,-1], bars:2 }, { p:[0,-1,0,-1,-1], bars:4 }, { p:[2,-1,0,-1,0], bars:4 }, { p:[0,-1,1,-1,0], bars:4 }, { p:[1,-1,1,0,1], bars:4 }, { p:[0,-1,3,-1,-1], bars:1 }, { p:[0,-1,1,0,0], bars:4 }, { p:[2,-1,4,-1,-1], bars:2 } ] };
}
const STARTERS = [
  ['minimal','EBM · minimal body (bass + drums)'], ['belgian','EBM · Belgian body (stabs, gated snare)'], ['machine','EBM · machine shop (distorted, metal)'],
  ['coldwave','Coldwave (chorused pads, cold lead)'], ['minsynth','Minimal synth (cheap box, bleeping lead)'], ['darkclub','Darkwave club (detuned bass, arp, whispers)'] ];
function starter(name){
  const S = baseState(), P = S.params;
  const syn = (pre, i) => { setSynth(P, pre, i); S.patch[pre] = PRESETS[i][2].map(c => c.slice()); S.pname[pre] = i; };
  const kitSet = k => { P['bd.kit'] = k; Object.assign(P, KITP[k]); };
  const C = rows => rows.map(([p, bars]) => ({ p, bars }));
  S.mode = 'song';
  if (name === 'minimal'){ S.bpm = 126; Object.assign(P, { 'fx.verb':.2, 'sq.drive':.45, 'sq.peak':.62 }); }
  if (name === 'belgian'){ S.bpm = 116; kitSet(1); syn('sq', 1); syn('ld', 12);
    Object.assign(P, { 'st.chord':4, 'fx.verb':.55, 'fx.size':.6, 'fx.gate':.35, 'm2.snd':.4, 'm3.snd':.45, 'm4.snd':.55, 'fx.dlv':.45, 'g.swing':.08 });
    S.chain = C([[[3,-1,-1,-1,-1],2],[[3,-1,2,-1,-1],4],[[3,-1,2,0,1],4],[[1,3,2,0,1],4],[[3,-1,3,1,-1],2],[[3,3,2,2,0],4],[[1,-1,4,2,-1],4]]); }
  if (name === 'machine'){ S.bpm = 132; kitSet(3); syn('sq', 3);
    Object.assign(P, { 'fx.drive':.45, 'fx.ring':.25, 'fx.rfreq':.65, 'fx.crush':.2, 'vo.crush':.35, 'vo.drive':.7, 'm2.snd':.45, 'm0.snd':.3, 'st.eng':1, 'st.chord':1, 'fx.gate':.25 });
    S.chain = C([[[-1,-1,4,-1,-1],2],[[0,-1,1,-1,-1],4],[[0,-1,1,-1,2],4],[[2,-1,1,0,2],4],[[4,-1,3,-1,-1],1],[[0,-1,1,1,0],4],[[2,-1,4,-1,-1],2]]); }
  if (name === 'coldwave'){ S.bpm = 120; kitSet(2); syn('sq', 5); syn('ld', 10);
    Object.assign(P, { 'st.chord':4, 'st.att':.45, 'st.rel':.55, 'st.gate':1, 'st.cut':.5, 'st.env':.2, 'st.chorus':.7, 'st.det':.55, 'fx.chorus':.45, 'fx.verb':.5, 'fx.size':.65, 'fx.gate':1, 'g.dtime':6, 'fx.dlv':.3,
      'm1.snd':.5, 'm3.snd':.45, 'm2.snd':.3, 'm0.snd':.2, 'm1.lvl':.62, 'm3.lvl':.5 });
    S.chain = C([[[5,-1,5,-1,-1],4],[[5,-1,5,3,-1],4],[[5,0,5,3,-1],8],[[-1,-1,4,3,-1],2],[[5,0,5,3,-1],8]]); }
  if (name === 'minsynth'){ S.bpm = 128; kitSet(1); syn('sq', 5); syn('ld', 11);
    Object.assign(P, { 'st.chord':3, 'st.arp':3, 'st.arpr':2, 'st.eng':2, 'st.gate':1, 'st.cut':.55, 'st.chorus':.3, 'g.dtime':3, 'fx.dlv':.45, 'g.dfb':.45, 'fx.verb':.3, 'fx.gate':1, 'fx.size':.35,
      'm1.snd':.45, 'm3.snd':.4, 'm3.lvl':.45, 'sq.cut':.35 });
    S.chain = C([[[7,-1,-1,-1,-1],2],[[7,-1,7,-1,-1],4],[[7,2,7,-1,-1],8],[[7,-1,7,4,-1],4],[[7,2,7,4,-1],8]]); }
  if (name === 'darkclub'){ S.bpm = 116; kitSet(4); syn('sq', 6); syn('ld', 10);
    Object.assign(P, { 'st.chord':4, 'st.arp':1, 'st.arpr':2, 'st.eng':0, 'st.gate':1, 'st.cut':.4, 'st.env':.6, 'st.fdec':.25, 'st.chorus':.6, 'st.det':.5,
      'vo.rasp':.92, 'vo.len':.75, 'vo.mega':.1, 'vo.drive':.15, 'vo.pitch':.35, 'm4.snd':.75, 'm4.lvl':.55,
      'fx.verb':.6, 'fx.size':.8, 'fx.gate':1, 'fx.chorus':.25, 'g.dtime':6, 'fx.dlv':.4, 'g.dfb':.5, 'm2.snd':.3, 'm3.snd':.45, 'm1.snd':.55, 'm3.lvl':.48 });
    S.chain = C([[[-1,-1,6,-1,-1],2],[[6,-1,6,-1,-1],4],[[6,-1,6,4,3],8],[[6,1,6,4,-1],8],[[-1,-1,-1,4,3],2],[[6,1,6,4,3],8]]); }
  return S;
}
//CORE>>
