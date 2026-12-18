// Patchable MS-style monosynth: two VCOs (sync, ring), HP into LP (three models), two EGs, LFO, patch cables.
// Pattern: { n:[16] midi | 0 rest | -1 tie, a:[16] accent }.
export default { type:'ms-mono', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  function Mono(){
    const Q = P;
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

  const v = Mono();
  let gate = 0, aud = 0;
  const gateFor = (arr, st, len, frac) => arr[(st + 1) & 15] === -1 ? 1e12 : len*frac;
  return {
    sync: v.sync,
    step(q, st, sd){ const n = q.n[st], frac = 0.12 + P('gate', .55)*0.86;
      if (n > 0){ v.on(n, q.a[st]); gate = frac >= 0.97 && q.n[(st + 1) & 15] !== 0 ? 1e12 : gateFor(q.n, st, sd, frac); }
      else if (n === -1) gate = gateFor(q.n, st, sd, frac); else v.off(); },
    tick(){ if (gate > 0 && --gate <= 0) v.off(); if (aud > 0 && --aud <= 0 && !io.playing()) v.off(); return v.tick(); },
    msg(m){ if (m.t === 'note'){ v.on(m.midi, 1); aud = sr*0.3; } else if (m.t === 'patch') v.patch(m.v); },
    stop(){ gate = 0; v.kill(); }, clear(){ v.off(); }
  };
}};
