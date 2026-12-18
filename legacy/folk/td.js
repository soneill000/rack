const fs=require('fs');
const core=fs.readFileSync('/home/claude/folk/core.js','utf8');
const X=new Function(core+';return {makeEngine,baseState,starter,STARTERS,KITS,DVN,kitParams};')();
const sr=48000;
function one(v,over={}){ const e=X.makeEngine(sr,()=>{}); const S=X.baseState(); Object.assign(S.params,{'m4.solo':1,'fx.hall':0,'fx.dlv':0,'dr.human':0,'dv.0':v},over); for(const k in S.params) e.handle({t:'p',k,v:S.params[k]});
  e.handle({t:'hit',v:0}); const n=sr*2,L=new Float32Array(n),R=new Float32Array(n); for(let i=0;i<n;i+=128) e.render(L.subarray(i,i+128),R.subarray(i,i+128),128);
  let pk=0,ss=0,bad=0,last=0; for(let i=0;i<n;i++){ if(!isFinite(L[i]))bad++; pk=Math.max(pk,Math.abs(L[i])); ss+=L[i]*L[i]; if(Math.abs(L[i])>0.005) last=i; } return `pk ${pk.toFixed(3)} rms ${Math.sqrt(ss/n).toFixed(4)} len ${(last/sr).toFixed(2)}s bad ${bad}`; }
X.DVN.forEach((n,i)=>console.log(String(i).padStart(2),n.padEnd(18),one(i)));
console.log('extreme tune/decay', [0,6,11,18,30,33].map(v=>one(v,{'dt.0':1,'dd.0':1,'dx.0':1})).join(' | '));
console.log('extreme low', [0,6,11,18,30,33].map(v=>one(v,{'dt.0':0,'dd.0':0,'dx.0':0})).join(' | '));
function run(st,kit){ const e=X.makeEngine(sr,()=>{}); const S=st?X.starter(st):X.baseState(); if(kit!=null) Object.assign(S.params,X.kitParams(kit),{'m4.solo':1}); for(const k in S.params) e.handle({t:'p',k,v:S.params[k]}); e.handle({t:'bpm',v:S.bpm});
  const pi = st? S.chain[2].p : [0,0,0,0,2,0]; for(let d=0;d<6;d++) e.handle({t:'pat',d,data:pi[d]<0?null:S.dev[d].pats[pi[d]],now:true}); e.handle({t:'play'});
  const n=sr*6,L=new Float32Array(n),R=new Float32Array(n); const t0=Date.now(); for(let i=0;i<n;i+=128) e.render(L.subarray(i,i+128),R.subarray(i,i+128),128);
  let pk=0,ss=0,bad=0; for(let i=0;i<n;i++){ if(!isFinite(L[i]))bad++; pk=Math.max(pk,Math.abs(L[i])); ss+=L[i]*L[i]; } return `pk ${pk.toFixed(3)} rms ${Math.sqrt(ss/n).toFixed(3)} bad ${bad} ms ${Date.now()-t0}`; }
X.KITS.forEach((k,i)=>console.log('kit',i,k[0].padEnd(26),run(null,i)));
for(const [k] of X.STARTERS) console.log(('starter '+k).padEnd(22),run(k));
