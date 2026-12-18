// The Witch Rack's original data: flat parameter keys, patterns by row index.
// Kept verbatim so the starters and old saves convert exactly; see convert.js.
import { IPRE } from '../../modules/poly-pad/data.js';
const NR = 6;
const instSet = (pre, i) => { const o = { [pre+'.inst']:i }; for (const [k,v] of Object.entries(IPRE[i])) o[pre+'.'+k] = v; return o; };
const emptyDrag = () => ({ s:new Array(16).fill(-1), f:new Array(16).fill(0) });
const dragP = (s, f) => ({ s:s.slice(), f:(f || new Array(16).fill(0)).slice() });
const emptyN = () => ({ n:new Array(16).fill(0) });
const nP = n => ({ n:n.slice() });
const emptyPad = () => ({ r:new Array(16).fill(0), q:new Array(16).fill(0) });
const padP = chords => { const g = emptyPad(); chords.forEach(([i, pc, q]) => { g.r[i] = pc < 0 ? -1 : pc + 1; g.q[i] = q || 0; }); return g; };
const emptyKit = () => ({ l:[0,1,2,3,4,5,6].map(() => new Array(16).fill(0)) });
const kitP = lanes => { const q = emptyKit(); lanes.forEach((s,L) => { if (s) [...s].forEach((c,i) => { if (i < 16) q.l[L][i] = c === '.' ? 0 : +c; }); }); return q; };
const T = -1, H = h => new Array(h).fill(-1);
export function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    'dg.src':0, 'dg.key':2, 'dg.screw':.5, 'dg.wob':.25, 'dg.grit':.15, 'dg.tone':.7, 'dg.stut':0,
    'vo.mode':0, 'vo.oct':0, 'vo.vowel':0, 'vo.form':.45, 'vo.breath':.25, 'vo.drive':.2, 'vo.layer':.35, 'vo.vib':.5, 'vo.glide':.3,
    ...instSet('p', 0), 'p.reg':0, 'p.bits':.1,
    ...instSet('l', 2), 'l.bits':0,
    'b8.dec':.55, 'b8.punch':.5, 'b8.drive':.35, 'b8.tone':.6, 'b8.glide':.4,
    'dk.kit':0, 'dk.kick':.45, 'dk.snare':.5, 'dk.hat':.5, 'dk.dec':.5, 'dk.grit':.2, 'dk.dust':0,
    'fx.pump':.35, 'fx.prel':.4, 'fx.blow':0, 'fx.shift':0, 'fx.semi':-12, 'fx.cut':1, 'fx.res':.2, 'fx.hp':0,
    'g.dtime':6, 'g.dfb':.45, 'fx.dtone':.45, 'fx.dlv':.3, 'fx.verb':.6, 'fx.size':.75, 'fx.damp':.4, 'fx.ret':.75, 'fx.stop':.4,
    'fx.wow':.25, 'fx.hiss':.2, 'fx.sat':.3, 'fx.age':.25 };
  for (let L=0; L<7; L++) q['dm.'+L] = 0;
  for (let d=0; d<NR; d++){ q['m'+d+'.lvl'] = [.65,.6,.55,.5,.75,.7][d]; q['m'+d+'.pan'] = [.45,.52,.5,.58,.5,.5][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.55,.6,.5,.45,.05,.25][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
// key of D minor throughout: D=2
export function baseState(){
  const fill = (first, mk) => { const a = first.slice(); while (a.length < 8) a.push(mk()); return a; };
  const DG = [
    dragP([0,-1,-1,-1, 4,-1,-1,-1, 8,-1,-1,-1, 12,-1,-1,-1]),
    dragP([0,-1,0,-1, 4,-1,4,4, 8,-1,8,-1, 12,13,14,15], [0,0,0,0, 0,0,1,0, 0,0,2,0, 0,0,0,3]),
    dragP([0,-1,2,-1, 0,-1,6,-1, 8,-1,10,8, 12,-1,12,12], [0,0,0,0, 0,0,0,0, 0,0,1,0, 2,0,1,1]),
    dragP([0,-1,-1,-1, -1,-1,-1,-1, 8,-1,-1,-1, -1,-1,-1,-1], [0,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,3]) ];
  const VO = [
    nP([62,...H(7), 65,T,T,T, 64,T,T,0]),
    nP([0,0,0,0, 69,...H(7), 67,T,T,0]),
    nP([57,T,T,T, T,T,T,T, 53,T,T,T, 55,T,T,0]),
    nP([74,T,0,74, T,0,77,T, 76,T,T,74, T,T,0,0]) ];
  const PD = [
    padP([[0,2,1],[8,10,0]]),
    padP([[0,2,1],[4,10,0],[8,7,1],[12,9,0]]),
    padP([[0,2,10],[8,2,1]]),
    padP([[0,2,9],[8,10,7]]) ];
  const LD = [
    nP([74,0,0,77, 0,0,76,0, 74,0,0,72, 0,0,69,0]),
    nP([86,T,84,T, 81,T,T,T, 82,T,81,T, 77,T,T,0]),
    nP([74,0,77,0, 81,0,77,0, 74,0,77,0, 82,0,81,0]),
    nP([62,T,T,T, 63,T,T,T, 62,T,T,T, 60,T,T,0]) ];
  const B = [
    nP([38,T,T,T, T,T,0,0, 38,T,T,46, T,T,45,T]),
    nP([38,T,T,0, 0,0,38,T, 34,T,T,T, 36,T,33,T]),
    nP([38,0,38,0, 38,0,38,0, 34,0,34,0, 36,0,36,0]),
    nP([26,...H(15)]) ];
  const K = [
    kitP(['2.....2...2.....','........2.......','........2.......','2222322242223222','..............2.','.....1.......1..','']),
    kitP(['2..2......2.....','........2.......','','2.2.2.2.2.2.2.2.','','','2...............']),
    kitP(['2...2...2...2...','....2.......2...','....2.......2...','2.2.2.2.2.2.2.2.','..2...2...2...2.','...1...1...1..2.','']),
    kitP(['2..............2','........2.......','........1.......','1.1.1.1.4.1.1.51','','','............2...']),
    kitP(['2.....2.2.....22','....2.......2.2.','........2.......','2222222222224444','','..1...1...1...1.','2...............']) ];
  return { v:1, bpm:140, params:defaultParams(), skin:'coven', mode:'pattern',
    dev:[ { cur:0, pats:fill(DG, emptyDrag) }, { cur:0, pats:fill(VO, emptyN) }, { cur:0, pats:fill(PD, emptyPad) }, { cur:0, pats:fill(LD, emptyN) }, { cur:0, pats:fill(B, emptyN) }, { cur:0, pats:fill(K, emptyKit) } ],
    chain:[ { p:[0,-1,0,-1,-1,-1], bars:2 }, { p:[1,-1,0,-1,0,0], bars:4 }, { p:[1,0,0,0,0,0], bars:4 }, { p:[2,0,1,1,1,0], bars:4 }, { p:[3,-1,0,-1,-1,1], bars:2 }, { p:[1,0,1,1,0,4], bars:4 } ] };
}
export const STARTERS = [
  ['drag','Drag · slow and cavernous (screwed choir, 808, rolls)'], ['harsh','Harsh · blown out (distorted kit, screams)'],
  ['howls','Howls · occult (moans and wails over drones)'], ['screwgaze','Screwgaze · dreamy (music box, glass, whispers)'], ['club','Club · witch house you can dance to'] ];
export function starter(name){
  const S = baseState(), P = S.params; S.mode = 'song';
  const C = rows => rows.map(([p, bars]) => ({ p, bars }));
  if (name === 'drag'){ S.bpm = 136; }
  if (name === 'harsh'){ S.bpm = 150; Object.assign(P, { 'dk.kit':2, 'dk.grit':.45, 'b8.drive':.8, 'fx.blow':.55, 'vo.mode':4, 'vo.drive':.7, 'dg.src':3, 'dg.grit':.45, 'fx.sat':.55, ...instSet('p', 6), ...instSet('l', 7), 'fx.verb':.45, 'fx.size':.5 });
    S.chain = C([[[2,-1,-1,-1,2,2],2],[[2,1,0,-1,2,2],4],[[2,1,0,0,2,2],4],[[-1,-1,0,-1,-1,3],1],[[1,3,3,2,2,4],4]]); }
  if (name === 'howls'){ S.bpm = 120; Object.assign(P, { 'vo.mode':1, 'vo.layer':.55, 'vo.oct':-1, 'dg.src':2, 'dg.screw':.35, ...instSet('p', 1), ...instSet('l', 8), 'p.reg':-1, 'fx.verb':.75, 'fx.size':.9, 'fx.shift':.35, 'm1.snd':.7, 'dk.kit':1, 'fx.age':.4 });
    S.chain = C([[[3,-1,2,-1,3,-1],4],[[3,2,2,-1,3,1],4],[[3,2,2,3,3,1],4],[[-1,0,2,-1,3,-1],2],[[3,2,3,3,3,1],4]]); }
  if (name === 'screwgaze'){ S.bpm = 128; Object.assign(P, { 'dg.src':1, 'dg.screw':.45, 'vo.mode':3, 'vo.oct':1, ...instSet('p', 5), ...instSet('l', 9), 'fx.verb':.7, 'fx.size':.8, 'dk.kit':1, 'b8.drive':.15, 'fx.pump':.45, 'g.swing':.1 });
    S.chain = C([[[0,-1,1,-1,-1,-1],2],[[0,-1,1,0,0,0],4],[[1,3,1,0,1,0],4],[[2,3,1,0,1,3],4],[[0,-1,1,0,-1,-1],2]]); }
  if (name === 'club'){ S.bpm = 124; Object.assign(P, { 'dk.kit':3, 'dg.src':3, 'dg.screw':.75, ...instSet('p', 0), ...instSet('l', 6), 'fx.pump':.55, 'fx.verb':.45, 'fx.size':.55, 'g.dtime':3 });
    S.chain = C([[[2,-1,-1,-1,-1,2],2],[[2,-1,0,-1,2,2],4],[[2,0,1,2,2,2],4],[[-1,0,1,-1,-1,4],1],[[2,0,1,2,2,2],4]]); }
  return S;
}
