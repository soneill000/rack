//<<CORE
function makeEngine(sr, post){
  const p = {};
  const P = (k,d) => { const v = p[k]; return v === undefined ? d : v; };
  const PI = Math.PI, TAU = 2*PI, LN2 = Math.LN2;
  const tc = t => Math.exp(-1/(t*sr));
  let seed = 22222;
  const rnd = () => { seed = (seed*1664525 + 1013904223) >>> 0; return seed/2147483648 - 1; };
  const blep = (t,dt) => { if (t < dt){ t /= dt; return t+t-t*t-1; } if (t > 1-dt){ t = (t-1)/dt; return t*t+t+t+1; } return 0; };

  function SVF(){
    let a=0,b=0,g=0,k=1,a1=0,a2=0,a3=0;
    const o = { lp:0,bp:0,hp:0,
      set(fc,q){ g = Math.tan(PI*Math.min(fc,sr*0.45)/sr); k = 1/q; a1 = 1/(1+g*(g+k)); a2 = g*a1; a3 = g*a2; },
      run(x){ const v3 = x-b, v1 = a1*a + a2*v3, v2 = b + a2*a + a3*v3; a = 2*v1-a; b = 2*v2-b; o.lp = v2; o.bp = v1; o.hp = x - k*v1 - v2; } };
    return o;
  }
  function Tone(){
    let ph=0,a=0,sw=0,ac=0,sc=0,f0=100,amt=0;
    return { trig(f,lvl,dec,swAmt,swT){ f0=f; a=lvl; ac=tc(dec); amt=swAmt; sw=1; sc=tc(swT); ph=0; },
      tick(){ if (a < 1e-4) return 0; ph += f0*(1+amt*sw)/sr; if (ph >= 1) ph -= 1; sw *= sc; const o = Math.sin(TAU*ph)*a; a *= ac; return o; } };
  }
  function Burst(){
    let a=0,ac=0;
    return { trig(l,d){ a=l; ac=tc(d); }, tick(){ if (a < 1e-4) return 0; const o=a; a*=ac; return o; }, choke(){ ac=tc(0.004); } };
  }
  function Metal(freqs){
    const ph = freqs.map((_,i) => (i*0.137)%1), n = ph.length;
    return () => { let s=0; for (let i=0;i<n;i++){ ph[i] += freqs[i]/sr; if (ph[i] >= 1) ph[i] -= 1; s += ph[i] < .5 ? 1 : -1; } return s/n; };
  }
  function Clap(){
    const gap = Math.floor(0.009*sr), pc = tc(0.0022), tl = tc(0.075);
    let t=-1,a=0,lvl=0,n=3;
    return { trig(l,pulses){ lvl=l; t=0; n=pulses; a=1; },
      tick(){ if (t < 0) return 0; let e;
        if (t < gap*n){ if (t % gap === 0) a = 1; e = a; a *= pc; }
        else { if (t === gap*n) a = 0.9; e = a; a *= tl; if (a < 1e-4) t = -2; }
        t++; return e*lvl; } };
  }

  // ---------- bass line voice ----------
  function Bass(id){
    let ph=0,f=110,ft=110,fenv=0,aenv=0,stage=0,gate=0,accd=false,accEnv=0,s1=0,s2=0,s3=0,s4=0,hx=0,hy=0;
    let wave=0,tune=0,cut=.5,res=.5,envm=.5,dec=.5,acc=.5,fdc=.999,accC=.01;
    const slew = 1-tc(0.02), atk = 1/(0.003*sr), rel = tc(0.006), sus = tc(2.0), hpR = 1 - TAU*25/sr;
    const upd = () => { fdc = tc((accd ? 0.2 : 0.2 + dec*dec*2.3)/2.3); accC = 1 - tc(0.005 + 0.03*res); };
    return {
      sync(){ wave=P(id+'.wave',0); tune=(P(id+'.tune',.5)-.5)*2; cut=P(id+'.cut',.5); res=P(id+'.res',.5); envm=P(id+'.env',.5); dec=P(id+'.dec',.5); acc=P(id+'.acc',.5); upd(); },
      trig(midi,a,glide,hold,len){
        ft = 440*Math.pow(2,(midi-69)/12 + tune);
        if (!(glide && gate > 0)){ f = ft; fenv = 1; stage = 1; }
        accd = !!a; gate = hold ? 1e9 : Math.floor(len*0.5); upd();
      },
      release(){ gate = 0; },
      tick(){
        if (gate <= 0 && aenv < 1e-5){ aenv = 0; return 0; }
        f += (ft-f)*slew;
        const dt = f/sr; ph += dt; if (ph >= 1) ph -= 1;
        let o;
        if (wave < .5) o = 2*ph-1 - blep(ph,dt);
        else { let p2 = ph+.5; if (p2 >= 1) p2 -= 1; o = ((ph < .5 ? 1 : -1) + blep(ph,dt) - blep(p2,dt))*0.7; }
        fenv *= fdc;
        accEnv += ((accd ? fenv : 0) - accEnv)*accC;
        const oct = cut*4.6 + envm*(fenv*4.2 - 0.5) + acc*accEnv*2.4;
        let fc = 130*Math.exp(oct*LN2); if (fc > sr*0.45) fc = sr*0.45; if (fc < 30) fc = 30;
        const g = Math.tan(PI*fc/sr), G = g/(1+g), k = res*3.85, G2 = G*G;
        const S = (1-G)*(G2*G*s1 + G2*s2 + G*s3 + s4);
        const u = Math.tanh((o*0.6 - k*S)/(1 + k*G2*G2));
        let v = (u-s1)*G, y = v+s1; s1 = y+v;
        v = (y-s2)*G; y = v+s2; s2 = y+v;
        v = (y-s3)*G; y = v+s3; s3 = y+v;
        v = (y-s4)*G; y = v+s4; s4 = y+v;
        if (gate > 0){ gate--; if (stage){ aenv += atk; if (aenv >= 1){ aenv = 1; stage = 0; } } else aenv *= sus; }
        else aenv *= rel;
        const out = y*(1 + k*0.7)*aenv*(accd ? 0.8 + acc*0.7 : 0.8);
        hy = out - hx + hpR*hy; hx = out;
        return hy;
      }
    };
  }

  // ---------- rhythm A: all-synthesised analog style ----------
  function DrumA(id){
    const L = k => { const v = P(id+'.'+k+'.lvl',.7); return v*v*1.5; };
    const bd=Tone(), s1=Tone(), s2=Tone(), toms=[Tone(),Tone(),Tone()], r1=Tone(), r2=Tone();
    const sn=Burst(), cbA=Burst(), cbB=Burst(), cy=Burst(), oh=Burst(), ch=Burst(), clap=Clap();
    const metal=Metal([205.3,304.4,369.6,522.7,540,800]), cbSq=Metal([540,800]);
    const snF=SVF(), cpF=SVF(), cbF=SVF(), hatF=SVF(), cyF=SVF();
    snF.set(1800,.7); cpF.set(1100,2.2); cbF.set(1500,2.5); hatF.set(7500,1.5); cyF.set(5000,.9);
    let click=0; const clickC=tc(0.0015);
    return {
      trig(v,vel){
        switch(v){
          case 0: { const g=vel*L('bd'), d=P(id+'.bd.dec',.5); bd.trig(49,g,0.05+d*d*0.9,1.6,0.011); click=g*P(id+'.bd.tone',.5)*0.7; break; }
          case 1: { const g=vel*L('sd'), t=P(id+'.sd.tone',.5), s=P(id+'.sd.snap',.6); s1.trig(176,g*(1-0.4*t),.08,.3,.01); s2.trig(331,g*(.4+.6*t)*.7,.05,.3,.01); sn.trig(g*s*1.1,0.05+s*0.1); break; }
          case 2: case 3: case 4: { const i=v-2, key=['lt','mt','ht'][i]; toms[i].trig([82,122,170][i]*Math.pow(2,(P(id+'.'+key+'.tune',.5)-.5)*.8),vel*L(key),[.24,.18,.14][i],.5,.03); break; }
          case 5: { const g=vel*L('rs'); r1.trig(455,g,.012,0,1); r2.trig(1667,g*.7,.008,0,1); break; }
          case 6: clap.trig(vel*L('cp'),3); break;
          case 7: { const g=vel*L('cb'); cbA.trig(g*.8,.012); cbB.trig(g*.4,.09); break; }
          case 8: cy.trig(vel*L('cy'),0.3+P(id+'.cy.dec',.5)*1.3); cyF.set(3000+P(id+'.cy.tone',.5)*6000,.9); break;
          case 9: oh.trig(vel*L('oh'),0.09+P(id+'.oh.dec',.4)*0.5); break;
          case 10: ch.trig(vel*L('ch'),.03); oh.choke(); break;
        }
      },
      tick(){
        const nz = rnd(), m = metal();
        let o = bd.tick();
        if (click > 1e-4){ o += click; click *= clickC; }
        o += s1.tick() + s2.tick();
        const sne = sn.tick(); if (sne){ snF.run(nz); o += snF.hp*sne*0.7; }
        o += toms[0].tick() + toms[1].tick() + toms[2].tick();
        const r = r1.tick() + r2.tick(); if (r) o += Math.tanh(r*2)*0.6;
        const ce = clap.tick(); if (ce){ cpF.run(nz); o += cpF.bp*ce*2.4; }
        const cbe = cbA.tick() + cbB.tick(); if (cbe){ const q = cbSq(); cbF.run(q); o += (cbF.bp*1.2 + q*0.25)*cbe; }
        const he = oh.tick() + ch.tick(), cye = cy.tick();
        if (he || cye){ hatF.run(m); cyF.run(m); o += hatF.hp*he*1.3 + (cyF.bp*1.4 + hatF.hp*0.5)*cye; }
        return o;
      }
    };
  }

  // ---------- rhythm B: punchier analog voices, gritty sample-style metals ----------
  function DrumB(id){
    const L = k => { const v = P(id+'.'+k+'.lvl',.7); return v*v*1.5; };
    const bd=Tone(), s1=Tone(), s2=Tone(), toms=[Tone(),Tone(),Tone()], r1=Tone(), r2=Tone(), r3=Tone();
    const atk=Burst(), sn=Burst(), ch=Burst(), oh=Burst(), cr=Burst(), rd=Burst(), clap=Clap();
    const metal=Metal([421,640,673,758,939,1352]);
    const snF=SVF(), cpF=SVF(), hatF=SVF(), crF=SVF(), rdF=SVF();
    snF.set(1300,.6); cpF.set(1250,1.4); hatF.set(8500,1); crF.set(6000,.7); rdF.set(7000,2);
    const q6 = x => Math.round(x*24)/24;
    return {
      trig(v,vel){
        switch(v){
          case 0: { const g=vel*L('bd'), d=P(id+'.bd.dec',.45); bd.trig(52,g,0.08+d*d*0.6,4.5,0.008+P(id+'.bd.tune',.4)*0.035); atk.trig(g*P(id+'.bd.atk',.5)*0.8,.004); break; }
          case 1: { const g=vel*L('sd'), ff=Math.pow(2,(P(id+'.sd.tune',.5)-.5)*.7); s1.trig(185*ff,g*.8,.07,.6,.012); s2.trig(330*ff,g*.45,.045,.6,.012); sn.trig(g*(.25+P(id+'.sd.snap',.6)*.9),.07+P(id+'.sd.tone',.4)*.2); break; }
          case 2: case 3: case 4: { const i=v-2, key=['lt','mt','ht'][i]; toms[i].trig([88,128,185][i]*Math.pow(2,(P(id+'.'+key+'.tune',.5)-.5)*.8),vel*L(key),.1+P(id+'.'+key+'.dec',.4)*.45,1.2,.04); break; }
          case 5: { const g=vel*L('rs'); r1.trig(220,g,.01,0,1); r2.trig(500,g,.01,0,1); r3.trig(1000,g,.008,0,1); break; }
          case 6: clap.trig(vel*L('cp'),4); break;
          case 7: ch.trig(vel*L('ch'),.03+P(id+'.ch.dec',.3)*.07); oh.choke(); break;
          case 8: oh.trig(vel*L('oh'),.12+P(id+'.oh.dec',.45)*.6); break;
          case 9: cr.trig(vel*L('cr'),.9); crF.set(4500+P(id+'.cr.tune',.5)*5000,.7); break;
          case 10: rd.trig(vel*L('rd'),.7); rdF.set(5000+P(id+'.rd.tune',.5)*5000,2); break;
        }
      },
      tick(){
        const nz = rnd(), m = metal();
        let o = Math.tanh(bd.tick()*1.6)*0.8 + atk.tick()*nz*0.5;
        o += s1.tick() + s2.tick();
        const sne = sn.tick(); if (sne){ snF.run(nz); o += snF.hp*sne*0.6; }
        const t = toms[0].tick() + toms[1].tick() + toms[2].tick(); if (t) o += Math.tanh(t*1.4)*0.8;
        const r = r1.tick() + r2.tick() + r3.tick(); if (r) o += Math.tanh(r*2.5)*0.45;
        const ce = clap.tick(); if (ce){ cpF.run(nz); o += (cpF.bp*2 + nz*0.15)*ce; }
        const he = oh.tick() + ch.tick(), cre = cr.tick(), rde = rd.tick();
        if (he){ hatF.run(m*0.6 + nz*0.5); o += q6(hatF.hp*he*1.1); }
        if (cre){ crF.run(nz*0.7 + m*0.5); o += q6(crF.hp*cre*0.9); }
        if (rde){ rdF.run(m); o += q6(rdF.bp*rde*1.6); }
        return o;
      }
    };
  }

  // ---------- sequencer + mixer ----------
  const bass = [Bass('b0'), Bass('b1')], dA = DrumA('d0'), dB = DrumB('d1');
  const VA = ['bd','sd','lt','mt','ht','rs','cp','cb','cy','oh','ch'], VB = ['bd','sd','lt','mt','ht','rs','cp','ch','oh','cr','rd'];
  const OFF = {}, pat = [null,null,null,null], pend = [null,null,null,null];
  let playing = false, step = 0, count = 0, bpm = 128, duck = 0, dkS = 1;
  const gain = [0,0,0,0], rf = [SVF(),SVF(),SVF(),SVF()], dtone = [0,0,0,0];

  // ---------- effects rack (fed by each row's FX mix) ----------
  const DB = Math.ceil(sr*2.5), dbL = new Float32Array(DB), dbR = new Float32Array(DB); let dw = 0, dlpL = 0, dlpR = 0;
  const FB = 2048, fbL = new Float32Array(FB), fbR = new Float32Array(FB); let fw = 0, fph = 0;
  const axL = [0,0,0,0], ayL = [0,0,0,0], axR = [0,0,0,0], ayR = [0,0,0,0]; let pph = 0, pa = 0, pfL = 0, pfR = 0;
  let ci = 0, chL = 0, chR = 0, wph = 0;
  const xfL = SVF(), xfR = SVF();
  const rsc = sr/44100, combs = [1557,1617,1491,1422,1277,1356].map(n => ({ b:new Float32Array(Math.round(n*rsc)), i:0, lp:0 }));
  const aps = [225,556,341].map(n => ({ b:new Float32Array(Math.round(n*rsc)), i:0 }));
  function ap(a,x){ const y = a.b[a.i]; a.b[a.i] = x + y*0.5; if (++a.i >= a.b.length) a.i = 0; return y - x*0.5; }
  function ftap(buf,d){ let rp = fw - d; if (rp < 0) rp += FB; const k = rp | 0, k2 = k + 1 >= FB ? 0 : k + 1; return buf[k] + (buf[k2]-buf[k])*(rp-k); }

  function tick(){
    const len = sr*15/bpm, sh = P('g.shuf',0)*0.34, st = step;
    for (let d=0; d<4; d++) if (st === 0 && pend[d]){ pat[d] = pend[d] === OFF ? null : pend[d]; pend[d] = null; if (!pat[d] && d < 2) bass[d].release(); }
    for (let d=0; d<2; d++){
      const q = pat[d]; if (!q) continue;
      if (q.on[st]){ const pv = (st+15)%16; bass[d].trig(36 + q.n[st] + 12*q.o[st], q.ac[st], q.on[pv] && q.sl[pv], q.sl[st], len); }
      else bass[d].release();
    }
    if (pat[2]){ const l = pat[2].l, vel = l[11][st] ? 1 : 1 - 0.55*P('d0.ac.amt',.6);
      for (let v=0; v<11; v++) if (l[v][st] && !P('d0.'+VA[v]+'.mute',0)){ dA.trig(v,vel); if (v === 0) duck = 1; } }
    if (pat[3]){ const l = pat[3].l;
      for (let v=0; v<11; v++){ const x = l[v][st]; if (x && !P('d1.'+VB[v]+'.mute',0)){ dB.trig(v, x === 2 ? 1 : 0.5); if (v === 0) duck = 1; } } }
    post({t:'s', s:st});
    count += (st & 1) ? len*(1-sh) : len*(1+sh);
    step = (st+1) & 15;
  }

  return {
    handle(m){
      switch(m.t){
        case 'p': p[m.k] = m.v; break;
        case 'bpm': bpm = m.v; break;
        case 'pat': if (m.now || !playing){ pat[m.d] = m.data; pend[m.d] = null; if (!m.data && m.d < 2) bass[m.d].release(); } else pend[m.d] = m.data === null ? OFF : m.data; break;
        case 'play': step = 0; count = 0; wph = 0; playing = true; break;
        case 'stop': playing = false; bass[0].release(); bass[1].release(); post({t:'s', s:-1}); break;
        case 'note': bass[m.d].sync(); bass[m.d].trig(m.midi,false,false,false,sr*0.4); break;
        case 'aud': (m.d === 2 ? dA : dB).trig(m.v,1); break;
      }
    },
    render(Lo,Ro,n){
      bass[0].sync(); bass[1].sync();
      const tg=[0,0,0,0], pl=[0,0,0,0], pr=[0,0,0,0], snd=[0,0,0,0], ds=[0,0,0,0], fm=[0,0,0,0];
      let anySolo = false; for (let d=0; d<4; d++) if (P('m'+d+'.solo',0)) anySolo = true;
      for (let d=0; d<4; d++){
        const lv = P('m'+d+'.lvl',.75), pan = P('m'+d+'.pan',.5);
        tg[d] = (P('m'+d+'.mute',0) || (anySolo && !P('m'+d+'.solo',0))) ? 0 : lv*lv*1.3;
        pl[d] = Math.cos(pan*PI/2)*1.414; pr[d] = Math.sin(pan*PI/2)*1.414;
        snd[d] = P('m'+d+'.snd',0); ds[d] = P('m'+d+'.dist',0) ? 1 : 0;
        const f = P('m'+d+'.flt',.5);
        if (f < 0.47){ fm[d] = 1; rf[d].set(20000*Math.pow(2, -(0.47-f)/0.47*8), 1.1); }
        else if (f > 0.53){ fm[d] = 2; rf[d].set(25*Math.pow(2, (f-0.53)/0.47*8.3), 1.1); }
      }
      const vol = P('g.vol',.75), master = vol*vol*1.2;
      const da = P('g.dist',.5), drive = 1 + da*da*40, dmake = 0.65/(1+da*0.5);
      const tcf = 1 - Math.exp(-TAU*(700 + P('g.dtone',.7)*P('g.dtone',.7)*11000)/sr);
      const stepLen = sr*15/bpm;
      const on = P('fx.on',1) > 0.5, rr = P('fx.ret',.75), retG = rr*rr/0.5625;
      const drv = P('fx.drive',0), dg = 1 + drv*drv*30, dm = 1/(1 + drv*0.8);
      const crush = P('fx.crush',0), chold = 1 + Math.floor(crush*crush*36), cq = Math.pow(2, 15 - crush*12);
      const ph = P('fx.ph',0), pinc = TAU*(0.05*Math.pow(120, P('fx.phr',.3)))*16/sr, pnorm = 1/(1 + ph*0.4);
      const fl = P('fx.fl',0), finc = TAU*0.22/sr, ms = sr*0.001;
      const cut = P('fx.cut',1), wob = P('fx.wob',0), hp = P('fx.hp',0) > 0.5, fq = 0.6 + Math.pow(P('fx.res',.3),2)*14;
      const fOn = cut < 0.995 || wob > 0.005, winc = TAU/(P('fx.wrate',16)*stepLen);
      const dlv = P('fx.dlv',.5)*1.2, fb = P('g.dfb',.45)*0.85;
      let dlen = Math.round(P('g.dtime',3)*stepLen); if (dlen > DB-2) dlen = DB-2; if (dlen < 1) dlen = 1;
      const rvb = P('fx.rvb',0), rfb = 0.72 + P('fx.rsz',.5)*0.2;
      const pump = P('fx.pump',0), duckC = tc(0.16);
      const sig = [0,0,0,0];
      for (let i=0; i<n; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        duck *= duckC; dkS += ((1 - pump*duck) - dkS)*0.02;
        sig[0] = bass[0].tick(); sig[1] = bass[1].tick(); sig[2] = dA.tick()*0.8; sig[3] = dB.tick()*0.8;
        let cl=0, cr=0, bl=0, br=0;
        for (let d=0; d<4; d++){
          gain[d] += (tg[d]-gain[d])*0.003;
          let s = sig[d];
          if (fm[d]){ rf[d].run(s); s = fm[d] === 1 ? rf[d].lp : rf[d].hp; }
          s *= gain[d]; if (d < 2) s *= dkS;
          if (ds[d]){ dtone[d] += (Math.tanh(s*drive)*dmake - dtone[d])*tcf; s = dtone[d]; }
          const x = snd[d], L = s*pl[d], R = s*pr[d];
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
          let rp = dw - dlen; if (rp < 0) rp += DB;
          const oL = dbL[rp], oR = dbR[rp]; dlpL += (oL - dlpL)*0.4; dlpR += (oR - dlpR)*0.4;
          dbL[dw] = bl + dlpR*fb; dbR[dw] = br + dlpL*fb; if (++dw >= DB) dw = 0;
          let yl = 0, yr = 0;
          if (rvb > 0.005){ const x = (bl + br)*0.3; let y = 0;
            for (let c=0; c<6; c++){ const cb = combs[c], o = cb.b[cb.i]; cb.lp += (o - cb.lp)*0.6; cb.b[cb.i] = x + cb.lp*rfb; if (++cb.i >= cb.b.length) cb.i = 0; y += o; }
            y = ap(aps[0], y*0.25); yl = ap(aps[1], y)*rvb*0.9; yr = ap(aps[2], y)*rvb*0.9; }
          bl += oL*dlv + yl; br += oR*dlv + yr;
        }
        const rg = retG*dkS;
        Lo[i] = Math.tanh((cl + bl*rg)*master*0.7);
        if (Ro) Ro[i] = Math.tanh((cr + br*rg)*master*0.7);
      }
    }
  };
}

const NOTE = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const BASS_KNOBS = [['tune','Tune',.5],['cut','Cutoff',.35],['res','Reso',.7],['env','Env Mod',.6],['dec','Decay',.35],['acc','Accent',.7]];
const DRUMS = [
  { id:'d0', name:'Rhythm A', sub:'analog voices', voices:[
    {id:'bd',name:'Bass',k:[['lvl','Level',.85],['tone','Tone',.5],['dec','Decay',.5]]},
    {id:'sd',name:'Snare',k:[['lvl','Level',.7],['tone','Tone',.5],['snap','Snap',.6]]},
    {id:'lt',name:'Lo Tom',k:[['lvl','Level',.7],['tune','Tune',.5]]},
    {id:'mt',name:'Mid Tom',k:[['lvl','Level',.7],['tune','Tune',.5]]},
    {id:'ht',name:'Hi Tom',k:[['lvl','Level',.7],['tune','Tune',.5]]},
    {id:'rs',name:'Rim',k:[['lvl','Level',.6]]},
    {id:'cp',name:'Clap',k:[['lvl','Level',.7]]},
    {id:'cb',name:'Cowbell',k:[['lvl','Level',.45]]},
    {id:'cy',name:'Cymbal',k:[['lvl','Level',.5],['tone','Tone',.5],['dec','Decay',.5]]},
    {id:'oh',name:'Open Hat',k:[['lvl','Level',.55],['dec','Decay',.4]]},
    {id:'ch',name:'Closed Hat',k:[['lvl','Level',.55]]},
    {id:'ac',name:'Accent',k:[['amt','Amount',.6]]} ] },
  { id:'d1', name:'Rhythm B', sub:'hybrid voices', voices:[
    {id:'bd',name:'Bass',k:[['lvl','Level',.9],['tune','Tune',.4],['atk','Atk',.5],['dec','Decay',.45]]},
    {id:'sd',name:'Snare',k:[['lvl','Level',.7],['tune','Tune',.5],['tone','Tone',.4],['snap','Snap',.6]]},
    {id:'lt',name:'Lo Tom',k:[['lvl','Level',.7],['tune','Tune',.5],['dec','Decay',.4]]},
    {id:'mt',name:'Mid Tom',k:[['lvl','Level',.7],['tune','Tune',.5],['dec','Decay',.4]]},
    {id:'ht',name:'Hi Tom',k:[['lvl','Level',.7],['tune','Tune',.5],['dec','Decay',.4]]},
    {id:'rs',name:'Rim',k:[['lvl','Level',.6]]},
    {id:'cp',name:'Clap',k:[['lvl','Level',.7]]},
    {id:'ch',name:'Closed Hat',k:[['lvl','Level',.55],['dec','Decay',.3]]},
    {id:'oh',name:'Open Hat',k:[['lvl','Level',.55],['dec','Decay',.45]]},
    {id:'cr',name:'Crash',k:[['lvl','Level',.5],['tune','Tune',.5]]},
    {id:'rd',name:'Ride',k:[['lvl','Level',.45],['tune','Tune',.5]]} ] }
];
const emptyBass = () => ({ n:new Array(16).fill(0), o:new Array(16).fill(0), on:new Array(16).fill(0), ac:new Array(16).fill(0), sl:new Array(16).fill(0) });
function bassPat(str){
  const q = emptyBass();
  if (str) str.trim().split(/\s+/).forEach((tk,i) => {
    if (tk === '.') return;
    const m = /^([A-G]#?)([+-]?)(\^?)(~?)$/.exec(tk);
    q.on[i] = 1; q.n[i] = NOTE.indexOf(m[1]); q.o[i] = m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0; q.ac[i] = m[3] ? 1 : 0; q.sl[i] = m[4] ? 1 : 0;
  });
  return q;
}
function drumPat(def, lanes){
  const q = { l: def.voices.map(() => new Array(16).fill(0)) };
  if (def.voices.length < 12) q.l.push(new Array(16).fill(0));
  for (const id in (lanes||{})){ const ix = def.voices.findIndex(v => v.id === id); [...lanes[id]].forEach((c,i) => q.l[ix][i] = c === '.' ? 0 : c === '2' ? 2 : 1); }
  return q;
}
function defaultParams(){
  const q = { 'g.vol':.75, 'g.shuf':0, 'g.dtime':3, 'g.dfb':.45, 'g.dist':.45, 'g.dtone':.6,
    'fx.on':1, 'fx.ret':.75, 'fx.drive':0, 'fx.crush':0, 'fx.ph':0, 'fx.phr':.3, 'fx.fl':0, 'fx.cut':1, 'fx.res':.3, 'fx.wob':0, 'fx.wrate':16, 'fx.hp':0, 'fx.dlv':.5, 'fx.rvb':0, 'fx.rsz':.5, 'fx.pump':0 };
  for (let d=0; d<4; d++){ q['m'+d+'.lvl'] = [.72,.6,.7,.78][d]; q['m'+d+'.pan'] = [.4,.62,.5,.5][d]; q['m'+d+'.snd'] = [.25,.4,0,0][d]; q['m'+d+'.dist'] = 0; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; q['m'+d+'.flt'] = .5; }
  for (const b of ['b0','b1']){ for (const k of BASS_KNOBS) q[b+'.'+k[0]] = k[2]; q[b+'.wave'] = 0; }
  q['b1.wave'] = 1; q['b1.cut'] = .5; q['b1.res'] = .55; q['b1.dec'] = .25;
  for (const m of DRUMS) for (const v of m.voices){ for (const k of v.k) q[m.id+'.'+v.id+'.'+k[0]] = k[2]; q[m.id+'.'+v.id+'.mute'] = 0; }
  return q;
}
function defaultChain(){ return [ { p:[-1,-1,-1,0], bars:2 }, { p:[0,-1,-1,0], bars:4 }, { p:[0,0,0,0], bars:4 }, { p:[1,1,1,1], bars:4 }, { p:[1,0,-1,1], bars:2 }, { p:[0,0,0,0], bars:4 } ]; }
function defaultState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  return { v:1, bpm:128, params:defaultParams(), dev:[
    { cur:0, pats: fill([bassPat('A- A- A^ . A- C~ A . G-^ A- . A~ E^ . D C~'), bassPat('A- . A- A+^ . A- G~ A . A-^ C . A- E~ D^ .')], emptyBass) },
    { cur:0, pats: fill([bassPat('E+ . . E+^ . . D+~ E+ . . G+^ . . E+ . D+'), bassPat('A . C+~ A . . E+^ . A . C+ . D+~ C+ . .')], emptyBass) },
    { cur:0, pats: fill([drumPat(DRUMS[0],{bd:'x.........x..x..',cp:'....x.......x...',ch:'.x.x.x.x.x.x.x.x',ht:'...........x....',mt:'..............x.',ac:'x...x...x...x...'}),
                         drumPat(DRUMS[0],{bd:'x..x..x...x.x...',sd:'....x.......x...',ch:'x.xxx.xxx.xxx..x',oh:'..............x.',cb:'..x..x....x.....',ac:'x...x...x...x...'})], () => drumPat(DRUMS[0])) },
    { cur:0, pats: fill([drumPat(DRUMS[1],{bd:'2...2...2...2...',oh:'..2...2...2...2.',ch:'1...1...1...1...',sd:'...............1'}),
                         drumPat(DRUMS[1],{bd:'2...2...2...2...',sd:'....2.......2...',ch:'1.1.1.1.1.1.1.11',rd:'..1...1...1...1.',cr:'2...............'})], () => drumPat(DRUMS[1])) }
  ] };
}
//CORE>>
