// Bass with five voices: drone (slow filter sweep), synth bass, organ pedal, chip triangle, sub.
// Pattern { n:[16] midi | 0 release | -1 hold }. A held note glides (with Glide up) into the next one.
export default { type:'drone-bass', create(D, P, io){
  const { sr, TAU, tc, mtof, blep, SVF } = D;
  let f = 55, ft = 55, gate = false, env = 0, fe = 0, t = 0, lph = 0, aud = 0;
  const ph = new Float64Array(3), fl = SVF();
  let model = 0, atk = .01, rel = .999, cut = .3, envA = .4, fdec = .999, glc = 1, drv = .2, cnt = 0;
  const b = {
    on(m, leg){ ft = mtof(m); if (glc === 1 || !leg || env < .02) f = ft; gate = true; if (!leg){ fe = 1; t = 0; } },
    off(){ gate = false; },
    tick(){
      env = gate ? Math.min(1, env + atk) : env*rel; if (env < 1e-5 && !gate){ env = 0; return 0; }
      f += (ft - f)*glc; fe *= fdec; t += 1/sr; lph += 0.07/sr; if (lph >= 1) lph -= 1;
      let x = 0;
      if (model === 0 || model === 1){
        const d1 = f/sr, d2 = f*1.006/sr, d3 = f*0.5/sr; ph[0] += d1; ph[1] += d2; ph[2] += d3; for (let k=0; k<3; k++) if (ph[k] >= 1) ph[k] -= 1;
        x = (2*ph[0] - 1 - blep(ph[0], d1)) + (model === 0 ? (2*ph[1] - 1 - blep(ph[1], d2)) : (ph[1] < .5 ? 1 : -1)*0.7) + (ph[2] < .5 ? .6 : -.6);
        if ((cnt++ & 15) === 0){ const sw = model === 0 ? 0.6*Math.sin(TAU*lph) : 0; fl.set(Math.min(sr*.4, 40*Math.pow(2, cut*7.5 + fe*envA*4.5 + sw)), model === 0 ? 0.9 : 1.3); }
        fl.run(x*0.4); x = Math.tanh(fl.lp*(1 + drv*5))/(1 + drv*1.2)*1.3;
      } else if (model === 2){ const d = f/sr; ph[0] += d; if (ph[0] >= 1) ph[0] -= 1; const a = TAU*ph[0]; x = (Math.sin(a) + Math.sin(2*a)*0.5*(0.4 + cut) + Math.sin(3*a)*0.15*cut)*0.55; }
      else if (model === 3){ const d = f/sr; ph[0] += d; if (ph[0] >= 1) ph[0] -= 1; const i = Math.floor(ph[0]*32); x = ((i < 16 ? i : 31 - i)/7.5 - 1)*0.6; }
      else { const d = f/sr; ph[0] += d; if (ph[0] >= 1) ph[0] -= 1; x = Math.tanh(Math.sin(TAU*ph[0])*(1 + drv*3))*0.75; }
      return x*env*0.7;
    }
  };
  return {
    sync(){ model = P('inst',0); atk = 1/((0.003 + Math.pow(P('att',.2),2)*2.5)*sr); rel = tc(0.02 + Math.pow(P('rel',.3),2)*3);
      cut = P('cut',.3); envA = P('env',.4); fdec = tc(0.04 + Math.pow(P('dec',.3),2)*1.2); drv = P('drive',.2);
      const gl = P('glide',0); glc = gl < .02 ? 1 : 1 - tc(0.003 + gl*gl*0.3); },
    step(q, st){ const v = q.n[st]; if (v > 0) b.on(v, q.n[(st + 15) & 15] !== 0); else if (v === 0) b.off(); },
    tick(){ if (aud > 0 && !io.playing() && --aud <= 0) b.off(); return b.tick(); },
    msg(m){ if (m.t === 'note'){ b.on(m.midi, false); aud = sr*0.6; } },
    stop(){ b.off(); }, clear(){ b.off(); }
  };
}};
