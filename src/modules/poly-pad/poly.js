// Six-voice synth with ten models: supersaw, choir, glass bell, organ, strings, PWM pad, hoover, saw lead, whistle, music box.
export const QI = [[0,4,7],[0,3,7],[0,4,7,10],[0,3,7,10],[0,2,7],[0,5,7],[0,7],[0,4,7,11],[0,3,6],[0,3,7,14],[0,1,7]];
export function makePoly(D, P, outG){
  const { sr, PI, TAU, tc, mtof, blep, rnd, SVF } = D;
  const urnd = () => rnd()*0.5 + 0.5;
  const VOW = [[730,1090,2440],[530,1840,2480],[270,2290,3010],[570,840,2410],[300,870,2240]];
  function Poly(outG){
    const Q = P;
    const V = [0,1,2,3,4,5].map(() => ({ f:0, ft:0, on:false, amp:0, t:0, ph:new Float64Array(8), fl:SVF(), fm:[SVF(),SVF(),SVF()],
      mc:new Float64Array(3), mr:new Float64Array(3), y1:new Float64Array(3), y2:new Float64Array(3), mlive:0 }));
    let model = 0, atk = .01, rel = .999, tone = .5, vib = .3, det = .4, glc = 1, bits = 0, cnt = 0, vph = 0, tph = 0, hv = 0, hcnt = 0;
    const SS = [-1,-.66,-.33,0,.33,.66,1], GN = [2,0.7,1.1,1.5,2,1.2,1.1,1.3,1.1,1.8];
    function strike(v){ if (model !== 9) return; const R = [1,3.92,9.5], A = [1,.3,.12], D = [1.6,.5,.2];
      for (let k=0; k<3; k++){ const fk = Math.min(v.f*R[k], sr*.42), w = TAU*fk/sr, rr = Math.exp(-6.9078/(D[k]*(0.5 + tone)*sr)), a = A[k]*0.7; v.mc[k] = 2*rr*Math.cos(w); v.mr[k] = rr*rr; v.y1[k] = 0; v.y2[k] = -a*Math.sin(w)/rr; } v.mlive = 3*sr; }
    return {
      sync(){ model = Q('inst',0); atk = 1/((0.003 + Math.pow(Q('att',.3),2)*2.5)*sr); rel = tc(0.02 + Math.pow(Q('rel',.4),2)*3);
        tone = Q('tone',.5); vib = Q('vib',.3); det = Q('det',.4); bits = Q('bits',0); const gl = Q('glide',0); glc = gl < .02 ? 1 : 1 - tc(0.003 + gl*gl*0.3); },
      play(notes, leg){ notes = notes.slice(0, 6);
        V.forEach((v,i) => { if (i < notes.length){ const f = mtof(notes[i]); v.ft = f; if (glc === 1 || !leg || v.amp < .05){ v.f = f; v.t = 0; } v.on = true; if (!leg || glc === 1) strike(v); } else v.on = false; }); },
      off(){ for (const v of V) v.on = false; },
      tick(){
        vph += 5.3/sr; if (vph >= 1) vph -= 1; tph += 0.31/sr; if (tph >= 1) tph -= 1;
        const upd = (cnt++ & 15) === 0, vs = Math.sin(TAU*vph); let o = 0;
        for (const v of V){
          if (model === 9){ if (v.mlive > 0){ v.mlive--; for (let k=0; k<3; k++){ const y = v.mc[k]*v.y1[k] - v.mr[k]*v.y2[k]; v.y2[k] = v.y1[k]; v.y1[k] = y; o += y; } } continue; }
          v.amp = v.on ? Math.min(1, v.amp + atk) : v.amp*rel; if (v.amp < 1e-5){ v.amp = 0; continue; }
          v.f += (v.ft - v.f)*glc; v.t += 1/sr;
          const f = v.f*(1 + vib*0.006*vs*Math.min(1, Math.max(0, (v.t - 0.15)/0.4)));
          let x = 0;
          if (model === 0){ for (let k=0; k<7; k++){ const d = f*(1 + SS[k]*det*0.012)/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; x += (2*v.ph[k] - 1 - blep(v.ph[k], d))*(k === 3 ? 1 : 0.75); }
            x /= 5; if (upd) v.fl.set(400 + tone*9000, 0.7); v.fl.run(x); x = v.fl.lp; }
          else if (model === 1 || model === 4){ const D = [-det*0.007, 0, det*0.007];
            for (let k=0; k<3; k++){ const d = f*(1 + D[k])/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; x += 2*v.ph[k] - 1 - blep(v.ph[k], d); } x /= 3;
            if (model === 1){ if (upd){ const vw = VOW[0].map((a,j) => a + (VOW[3][j] - a)*tone); for (let j=0; j<3; j++) v.fm[j].set(vw[j], [8,10,12][j]); }
              x += rnd()*0.08; let y = 0; for (let j=0; j<3; j++){ v.fm[j].run(x); y += v.fm[j].bp*[1,.6,.3][j]; } x = y*1.3; }
            else { if (upd) v.fl.set(500 + tone*5000, 0.7); v.fl.run(x); x = v.fl.lp; } }
          else if (model === 2){ const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; v.ph[1] += d*3; if (v.ph[1] >= 1) v.ph[1] -= 1;
            x = Math.sin(TAU*v.ph[0] + Math.sin(TAU*v.ph[1])*(0.3 + tone*2.5)*Math.exp(-v.t/0.5))*0.8; }
          else if (model === 3){ const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; const a = TAU*v.ph[0];
            x = (Math.sin(a)*0.8 + Math.sin(2*a)*0.55 + Math.sin(3*a)*0.25*tone*2 + Math.sin(4*a)*0.3*tone + Math.sin(0.5*a)*0.4*(1 - tone))*0.45; }
          else if (model === 5){ const pw = 0.5 + 0.3*Math.sin(TAU*tph + v.f*0.01), d1 = f/sr, d2 = f*(1 + det*0.006)/sr; v.ph[0] += d1; v.ph[1] += d2; for (let k=0; k<2; k++) if (v.ph[k] >= 1) v.ph[k] -= 1;
            x = (v.ph[0] < pw ? 1 : -1) + (v.ph[1] < 1 - pw ? 1 : -1); if (upd) v.fl.set(300 + tone*3500, 0.8); v.fl.run(x*0.35); x = v.fl.lp*1.2; }
          else if (model === 6){ const dip = Math.pow(2, -5*Math.exp(-v.t/0.09)/12), D = [-det*0.01, 0, det*0.01, -1];
            for (let k=0; k<4; k++){ const fr = k === 3 ? f*0.5*dip : f*(1 + D[k])*dip, d = fr/sr; v.ph[k] += d; if (v.ph[k] >= 1) v.ph[k] -= 1; let q = v.ph[k] + 0.5 + 0.2*Math.sin(TAU*tph*3 + k); q -= Math.floor(q);
              x += (2*v.ph[k] - 1) - (2*q - 1); }
            if (upd) v.fl.set(500 + tone*6000, 0.9); v.fl.run(x*0.25); x = v.fl.lp; }
          else if (model === 7){ const d1 = f*(1 - det*0.005)/sr, d2 = f*(1 + det*0.005)/sr; v.ph[0] += d1; v.ph[1] += d2; for (let k=0; k<2; k++) if (v.ph[k] >= 1) v.ph[k] -= 1;
            x = (2*v.ph[0] - 1 - blep(v.ph[0], d1)) + (2*v.ph[1] - 1 - blep(v.ph[1], d2)); if (upd) v.fl.set(Math.min(sr*.4, 400 + tone*6000 + Math.exp(-v.t/0.25)*2500*tone), 1.4); v.fl.run(x*0.45); x = v.fl.lp*1.1; }
          else { const d = f/sr; v.ph[0] += d; if (v.ph[0] >= 1) v.ph[0] -= 1; if (upd) v.fl.set(f*2, 4); const nz = rnd(); v.fl.run(nz); x = Math.sin(TAU*v.ph[0])*0.8 + v.fl.bp*0.1*(0.3 + det); }
          o += x*v.amp*GN[model];
        }
        o *= 0.4*outG;
        if (bits > 0.01){ const hr = 1 + Math.floor(bits*bits*7); if (++hcnt >= hr){ hcnt = 0; const q = Math.pow(2, 14 - bits*8); hv = Math.round(o*q)/q; } o = hv; }
        return o;
      }
    };
  }

  return Poly(outG);
}
