const fs=require('fs');
const core=fs.readFileSync('/home/claude/folk/core.js','utf8');
const X=new Function(core+';return {makeEngine,baseState,starter,STARTERS};')();
const sr=48000;
function run(over={},secs=6,pi=[0,0,0,0,0,0],st,ev){
  const e=X.makeEngine(sr,()=>{}); const S=st?X.starter(st):X.baseState(); Object.assign(S.params,over);
  for(const k in S.params) e.handle({t:'p',k,v:S.params[k]}); e.handle({t:'bpm',v:S.bpm});
  if(st) pi=S.chain[Math.min(2,S.chain.length-1)].p;
  for(let d=0;d<6;d++) e.handle({t:'pat',d,data:pi[d]<0?null:S.dev[d].pats[pi[d]],now:true});
  e.handle({t:'play'});
  const n=Math.floor(sr*secs),L=new Float32Array(n),R=new Float32Array(n); const t0=Date.now();
  for(let i=0;i<n;i+=128){ if(ev) ev(e,i); e.render(L.subarray(i,i+128),R.subarray(i,i+128),Math.min(128,n-i)); }
  let pk=0,ss=0,bad=0; for(let i=0;i<n;i++){const x=L[i]; if(!isFinite(x)||!isFinite(R[i]))bad++; pk=Math.max(pk,Math.abs(x)); ss+=x*x;}
  return {s:`pk ${pk.toFixed(3)} rms ${Math.sqrt(ss/n).toFixed(3)} bad ${bad} ms ${Date.now()-t0}`, L};
}
const solo=d=>({['m'+d+'.solo']:1, 'fx.hall':0,'fx.dlv':0});
console.log('all       ',run().s);
for(let d=0;d<6;d++) console.log('solo',d,'   ',run({...solo(d),'et.tex':d===5?1:0},5,[0,0,0,0,1,1]).s);
for(let i=0;i<5;i++) console.log('mel',i,'    ',run({...solo(1),'ml.inst':i},4,[0,i<2?0:5,0,0,0,0]).s);
for(let i=0;i<7;i++) console.log('bell',i,'   ',run({...solo(2),'bl.inst':i,'bl.wind':.5},4).s);
for(let i=0;i<6;i++) console.log('reed',i,'   ',run({...solo(3),'rb.inst':i,'rb.drone':.5},4,[0,0,0,1,0,0]).s);
for(let k=0;k<3;k++) console.log('kit',k,'    ',run({...solo(4),'dr.kit':k},4,[0,0,0,0,2,0]).s);
for(let t=1;t<8;t++) console.log('tex',t,'    ',run({...solo(5),'et.tex':t},4,[0,0,0,0,0,1]).s);
for(const [k] of X.STARTERS) console.log(('st '+k).padEnd(14),run({},8,null,k).s);
console.log('fx max    ',run({'m0.snd':1,'m1.snd':1,'m2.snd':1,'m3.snd':1,'m4.snd':1,'m5.snd':1,'fx.cut':.4,'fx.res':1,'g.dfb':1,'fx.dlv':1,'fx.hall':1,'fx.size':1,'fx.damp':1,'fx.ret':1,'g.vol':1,'fx.wow':1,'fx.hiss':1,'fx.sat':1,'fx.age':1,'et.tex':7,'et.lvl':1}).s);
// pitch check: melody harp A4 and guitar open A
function pitch(L){ let zc=0,last=0,first=-1,lastz=0; const st=Math.floor(sr*0.3), en=Math.floor(sr*1.0); for(let i=st;i<en;i++){ if(L[i-1]<0&&L[i]>=0){ zc++; if(first<0) first=i; lastz=i; } } return ((zc-1)*sr/(lastz-first)).toFixed(1); }
for(const inst of [0,2,3,4]){ const e=X.makeEngine(sr,()=>{}); const S=X.baseState(); Object.assign(S.params,{'ml.inst':inst,'ml.vib':0,'fx.hall':0,'fx.dlv':0,'fx.wow':0,'fx.age':0,'fx.sat':0,'fx.hiss':0,'ml.body':0,'ml.oct':0}); for(const k in S.params) e.handle({t:'p',k,v:S.params[k]});
  e.handle({t:'note',midi:57}); const n=sr*1.2,L=new Float32Array(n); for(let i=0;i<n;i+=128) e.render(L.subarray(i,i+128),null,128); console.log('pitch A3 inst',inst, pitch(L),'(expect 220)'); }
