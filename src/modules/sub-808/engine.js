// Long sliding 808 sub. A hold (-1) before a note slides into it. Every hit pumps the sidechain.
// Pattern { n:[16] midi | 0 choke | -1 hold }.
export default { type:'sub-808', create(D, P, io){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const urnd = () => rnd()*0.5 + 0.5;
  const stepLen = io.stepLen;
  function B808(){
    let f = 55, ft = 55, a = 0, pe = 0, ph = 0, ck = 0, dec = .999, glc = .01, sliding = false, choke = false;
    let punch = .5, drv = .3; const lp = SVF();
    return {
      sync(){ dec = tc(0.15 + Math.pow(P('dec',.55),2)*3.5); punch = P('punch',.5); drv = P('drive',.3); glc = 1 - tc(0.01 + Math.pow(P('glide',.4),2)*0.25); lp.set(80*Math.pow(2, P('tone',.6)*7), .7); },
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

  const b = B808();
  return {
    sync: b.sync,
    step(q, st){ const n = q.n[st], pv = q.n[(st + 15) & 15]; if (n > 0){ b.on(n, pv === -1 || (pv > 0 && P('glide', .4) > 0.8)); io.kick(); } else if (n === 0) b.choke(); },
    tick: b.tick,
    msg(m){ if (m.t === 'note') b.on(m.midi, false); },
    stop(){ b.choke(); }
  };
}};
