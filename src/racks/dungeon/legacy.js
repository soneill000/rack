// The Dungeon Rack's original data: flat parameter keys, patterns by row index.
// Kept verbatim so the starters and old saves convert exactly; see convert.js.
// (Voice, bass and kit presets now live with their modules; the prefixed tables below are rebuilt from them.)
import { IPRE } from '../../modules/home-keys/data.js';
import { BSP as BSP0 } from '../../modules/drone-bass/meta.js';
import { KITP as KITP0 } from '../../modules/dungeon-kit/meta.js';
const pre = (p, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + '.' + k, v]));
const BSP = BSP0.map(o => pre('bs', o));
const KITP = KITP0.map(o => pre('dr', o));
const NR = 6;
const emptyN = () => ({ n:new Array(16).fill(0) });
const nP = n => ({ n:n.slice() });
const emptyPad = () => ({ r:new Array(16).fill(0), q:new Array(16).fill(0) });
const padP = chords => { const g = emptyPad(); chords.forEach(([i, pc, q]) => { g.r[i] = pc < 0 ? -1 : pc + 1; g.q[i] = q || 0; }); return g; };
const emptyKit = () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) });
const kitP = lanes => { const q = emptyKit(); lanes.forEach((s,L) => { if (s) [...s].forEach((c,i) => { if (i < 16) q.l[L][i] = c === '.' ? 0 : +c; }); }); return q; };
const emptyA = () => ({ v:new Array(16).fill(0) });
const aP = v => ({ v:v.slice() });
const T = -1, H = h => new Array(h).fill(-1);
const instSet = (pre, i) => { const o = { [pre+'.inst']:i }; for (const [k,v] of Object.entries(IPRE[i])) o[pre+'.'+k] = v; return o; };
export function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    ...instSet('k', 3), 'k.chord':0, 'k.bits':.15,
    ...instSet('p', 0), 'p.reg':0, 'p.bits':.15,
    'ch.wave':1, 'ch.arp':0, 'ch.aspd':1, 'ch.dec':.3, 'ch.sus':.5, 'ch.vib':.25, 'ch.glide':0, 'ch.pwm':0,
    'bs.inst':0, ...BSP[0],
    'dr.kit':0, ...KITP[0], 'dr.timp':38,
    'at.tex':1, 'at.lvl':.45, 'at.tone':.6, 'at.motion':.4, 'at.pitch':.5, 'at.rev':0, 'at.len':1,
    'fx.hall':.55, 'fx.size':.65, 'fx.damp':.4, 'g.dtime':6, 'g.dfb':.4, 'fx.dtone':.45, 'fx.dlv':.3, 'fx.chorus':.2, 'fx.crush':0, 'fx.cut':1, 'fx.res':.2, 'fx.hp':0, 'fx.ret':.75,
    'fx.wow':.3, 'fx.hiss':.25, 'fx.sat':.3, 'fx.age':.35 };
  for (let L=0; L<7; L++) q['dm.'+L] = 0;
  for (let d=0; d<NR; d++){ q['m'+d+'.lvl'] = [.65,.6,.6,.7,.7,.6][d]; q['m'+d+'.pan'] = [.56,.46,.6,.5,.5,.5][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.45,.5,.3,.25,.35,.45][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
export function baseState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const K = [
    nP([62,T,T,65, 64,T,62,T, 60,T,T,T, 62,T,T,0]),
    nP([74,0,0,72, 0,0,69,0, 70,0,0,69, 0,0,65,0]),
    nP([72,T,74,76, 77,T,76,74, 72,T,T,67, 69,T,T,0]),
    nP([62,0,65,0, 69,0,67,65, 62,0,65,0, 70,T,69,0]),
    nP([62,...H(7), 61,...H(7)]) ];
  const PD = [
    padP([[0,2,1],[8,10,0]]),
    padP([[0,2,1],[4,0,0],[8,10,0],[12,9,0]]),
    padP([[0,5,0],[4,9,1],[8,10,0],[12,0,0]]),
    padP([[0,2,1],[8,10,0]]),
    padP([[0,2,1],[8,10,0],[12,9,0]]),
    padP([[0,2,1],[4,10,0],[8,0,0],[12,2,1]]) ];
  const C = [
    nP([74,0,77,0, 81,T,79,77, 76,T,74,0, 72,T,T,0]),
    nP([62,62,0,62, 58,58,0,58, 60,60,0,60, 62,T,T,0]),
    nP([74,0,74,77, 0,74,72,0, 70,0,70,72, 0,74,T,0]) ];
  const B = [
    nP([38,...H(15)]),
    nP([38,T,T,T, 36,T,T,T, 34,T,T,T, 33,T,T,T]),
    nP([41,T,T,T, 45,T,T,T, 46,T,T,T, 48,T,T,T]),
    nP([38,0,50,0, 38,0,50,0, 34,0,46,0, 34,0,46,0]),
    nP([38,0,50,0, 34,0,46,0, 36,0,48,0, 38,0,50,0]) ];
  const D = [
    kitP(['2.......2.......','','','','..........1.2...','','2...............']),
    kitP(['','','','','','1.......1.......','2...............']),
    kitP(['2.......2.......','','..1...1...1...1.','','','1...1...1...1...','']),
    kitP(['2...2...2...2...','....2.......2...','1.1.1.1.1.1.1.1.','..2...2...2...2.','','....1.......1.1.','']),
    kitP(['2.....2.2.......','....2.......2...','1.1.1.1.1.1.1.1.','','','','']),
    kitP(['2...............','','','','........1.1.2.2.','','2...............']),
    kitP(['','....1.1.2.2.2222','','','2.2.2.2.........','','']) ];
  const A = [ aP(new Array(16).fill(0)), aP([1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0]), aP([0,0,0,0, 0,0,0,0, 4,0,0,0, 0,0,0,0]) ];
  return { v:1, bpm:72, params:defaultParams(), skin:'dungeon', mode:'pattern',
    dev:[ { cur:0, pats:fill(K, emptyN) }, { cur:0, pats:fill(PD, emptyPad) }, { cur:0, pats:fill(C, emptyN) }, { cur:0, pats:fill(B, emptyN) }, { cur:0, pats:fill(D, emptyKit) }, { cur:0, pats:fill(A, emptyA) } ],
    chain:[ { p:[-1,0,-1,0,-1,0], bars:2 }, { p:[-1,0,-1,0,0,0], bars:4 }, { p:[0,0,-1,0,0,0], bars:4 }, { p:[0,0,-1,0,6,0], bars:1 }, { p:[0,0,-1,0,0,1], bars:4 }, { p:[-1,0,-1,0,-1,0], bars:2 } ] };
}
export const STARTERS = [
  ['crypt','Dungeon · crypt procession (flute, choir, war drums)'], ['winter','Dungeon · winter keep (strings, celesta, wind)'],
  ['comfy','Comfy synth · lantern-lit (flute, pad, crickets)'], ['keller','Keller · cellar dance (lead, organ, four-on-floor)'],
  ['quest','8-bit · quest (pulse arps, triangle bass)'], ['blackmetal','Black metal intro (drone, choir, gong, storm)'] ];
export function starter(name){
  const S = baseState(), P = S.params; S.mode = 'song';
  const Cn = rows => rows.map(([p, bars]) => ({ p, bars }));
  const ki = k => Object.assign(P, { 'dr.kit':k }, KITP[k]), bi = i => Object.assign(P, { 'bs.inst':i }, BSP[i]);
  if (name === 'crypt'){ S.bpm = 72; }
  if (name === 'winter'){ S.bpm = 60; Object.assign(P, instSet('k', 7), instSet('p', 1), { 'at.tex':2, 'at.lvl':.4, 'fx.size':.8, 'fx.hall':.65 }); bi(2);
    S.chain = Cn([[[-1,1,-1,1,-1,0],2],[[1,1,-1,1,-1,0],4],[[1,1,-1,1,1,0],4],[[-1,1,-1,1,-1,0],2]]); }
  if (name === 'comfy'){ S.bpm = 84; Object.assign(P, instSet('k', 3), instSet('p', 8), { 'at.tex':3, 'at.lvl':.45, 'k.bits':.05, 'p.bits':.05, 'fx.hall':.45, 'fx.size':.45, 'g.swing':.1 }); bi(4); ki(3);
    S.chain = Cn([[[-1,2,-1,2,-1,0],2],[[2,2,-1,2,-1,0],4],[[2,2,-1,2,2,0],4],[[2,2,-1,2,2,0],4],[[-1,2,-1,2,-1,0],2]]); }
  if (name === 'keller'){ S.bpm = 126; Object.assign(P, instSet('k', 5), instSet('p', 2), { 'at.tex':7, 'at.lvl':.35, 'fx.crush':.25, 'k.bits':.3, 'p.bits':.25, 'fx.hall':.4, 'fx.size':.4, 'g.dtime':3, 'fx.dlv':.35, 'm1.lvl':.45 }); bi(1); ki(1);
    S.chain = Cn([[[-1,3,-1,3,3,0],2],[[3,3,-1,3,3,0],4],[[3,3,2,3,3,0],4],[[-1,3,-1,3,6,0],1],[[3,3,2,3,3,0],4]]); }
  if (name === 'quest'){ S.bpm = 140; Object.assign(P, { 'ch.wave':1, 'ch.arp':0, 'ch.vib':.3, 'at.tex':0, 'fx.hall':.2, 'fx.size':.3, 'fx.wow':0, 'fx.hiss':0, 'fx.sat':0, 'fx.age':0, 'fx.chorus':0, 'm1.lvl':.35, 'm2.lvl':.75 },
      instSet('p', 9)); bi(3); ki(2);
    S.chain = Cn([[[-1,-1,1,4,-1,-1],2],[[-1,-1,0,4,4,-1],4],[[-1,5,0,4,4,-1],4],[[-1,-1,1,4,4,-1],2],[[-1,5,0,4,4,-1],4]]); }
  if (name === 'blackmetal'){ S.bpm = 66; Object.assign(P, instSet('k', 2), instSet('p', 0), { 'at.tex':6, 'at.lvl':.55, 'fx.hall':.7, 'fx.size':.85, 'fx.age':.5, 'fx.sat':.55, 'fx.hiss':.4, 'p.reg':-1, 'k.bits':.25 }); bi(0); ki(0);
    S.chain = Cn([[[-1,-1,-1,0,-1,0],2],[[-1,4,-1,0,5,0],4],[[4,4,-1,0,5,2],4],[[4,4,-1,0,0,0],4],[[-1,4,-1,0,5,0],2]]); }
  return S;
}
