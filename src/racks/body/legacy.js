// The Body Rack's original (v2) data: flat parameter keys, patterns by row index.
// Kept verbatim so the starters and old saves convert exactly; see convert.js.
import { PRESETS } from '../../modules/ms-mono/data.js';
import { presetVals } from '../../modules/ms-mono/meta.js';
import { KITP } from '../../modules/body-kit/data.js';
const NR = 5;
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
export function defaultParams(){
  const q = { 'g.vol':.75, 'g.swing':0,
    'bd.kit':0, ...Object.fromEntries(Object.entries(KITP[0]).map(([k, v]) => ['bd.'+k, v])),
    'st.eng':0, 'st.chord':3, 'st.det':.4, 'st.cut':.45, 'st.env':.5, 'st.fdec':.35, 'st.att':0, 'st.rel':.3, 'st.gate':.35, 'st.fm':.4, 'st.ratio':2, 'st.arp':0, 'st.arpr':1, 'st.chorus':.2,
    'vo.src':0, 'vo.pitch':.45, 'vo.len':.22, 'vo.form':.5, 'vo.rasp':.35, 'vo.mega':.55, 'vo.drive':.45, 'vo.crush':0,
    'fx.drive':0, 'fx.ring':0, 'fx.rfreq':.4, 'fx.crush':0, 'fx.cut':1, 'fx.res':.3, 'fx.hp':0, 'fx.chorus':0, 'fx.crate':.35,
    'g.dtime':3, 'g.dfb':.4, 'fx.dlv':.35, 'fx.dtone':.5, 'fx.verb':.35, 'fx.size':.5, 'fx.damp':.5, 'fx.gate':.4, 'fx.ret':.75 };
  setSynth(q, 'sq', 0); setSynth(q, 'ld', 10);
  for (let L=0; L<7; L++) q['bm.'+L] = 0;
  for (let d=0; d<NR; d++){ q['m'+d+'.lvl'] = [.75,.6,.75,.6,.65][d]; q['m'+d+'.pan'] = [.5,.56,.5,.62,.44][d]; q['m'+d+'.flt'] = .5; q['m'+d+'.snd'] = [.12,.35,.25,.35,.45][d]; q['m'+d+'.mute'] = 0; q['m'+d+'.solo'] = 0; }
  return q;
}
export function baseState(){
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
export const STARTERS = [
  ['minimal','EBM · minimal body (bass + drums)'], ['belgian','EBM · Belgian body (stabs, gated snare)'], ['machine','EBM · machine shop (distorted, metal)'],
  ['coldwave','Coldwave (chorused pads, cold lead)'], ['minsynth','Minimal synth (cheap box, bleeping lead)'], ['darkclub','Darkwave club (detuned bass, arp, whispers)'] ];
export function starter(name){
  const S = baseState(), P = S.params;
  const syn = (pre, i) => { setSynth(P, pre, i); S.patch[pre] = PRESETS[i][2].map(c => c.slice()); S.pname[pre] = i; };
  const kitSet = k => { P['bd.kit'] = k; for (const [kk, vv] of Object.entries(KITP[k])) P['bd.'+kk] = vv; };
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
