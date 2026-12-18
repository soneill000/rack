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
          const t = P('dx.'+i,.5); if (t < .47){ s.tm = 1; s.tf.set(20000*Math.pow(2, -(.47 - t)/.47*6), .7); } else if (t > .53){ s.tm = 2; s.tf.set(20*Math.pow(2, (t - .53)/.47*9), .7); } else s.tm = 0; }); },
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
          o += y*s.g;
        }
        out.run(o); return out.lp;
      }
    };
  }

