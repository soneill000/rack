// Barked syllables through formant filters and a megaphone, or eight slices of a loaded tape.
// Pattern: { v:[16] 0 silent | 1..8 syllable or slice }.
export default { type:'bark-voice', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const VOW = { a:[730,1090,2440], e:[530,1840,2480], i:[270,2290,3010], o:[570,840,2410], u:[300,870,2240] };
  const SYL = [ [1,'a','a'], [1,'e','i'], [1,'o','o'], [3,'o','u'], [2,'a','a'], [5,'i','a'], [0,'o','i'], [4,'a','a'] ];
  function Voice(){
    let act = false, t = 0, dur = .3, syl = SYL[0], f0 = 120, ph = 0, jit = 0, cnt = 0, vStart = 0, cDur = 0, cAmp = 0, cMode = 0;
    const fl = [SVF(),SVF(),SVF()], cf = SVF(), mh = SVF(), ml = SVF(), F = [700,1100,2400];
    let buf = null, tpos = 0, tend = 0, tact = false, tfade = 0, rate = 1, src = 0, mega = .5, drv = .4, crush = 0, shift = 1, rasp = .3, ci = 0, ch = 0;
    return {
      load(d){ buf = d; },
      sync(){ src = P('src',0); mega = P('mega',.55); drv = P('drive',.45); crush = P('crush',0); shift = Math.pow(2,(P('form',.5)-.5)*0.9); rasp = P('rasp',.35);
        const pt = P('pitch',.45); f0 = 80*Math.pow(2, pt*1.6); rate = Math.pow(2,(pt-.45)*2); dur = 0.12 + P('len',.35)*0.9;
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

  const v = Voice();
  return {
    sync: v.sync,
    step(q, st){ const x = q.v[st]; if (x > 0) v.say(x - 1); },
    tick: v.tick,
    msg(m){ if (m.t === 'say') v.say(m.v); else if (m.t === 'buf') v.load(m.data); }
  };
}};
