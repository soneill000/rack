const fs=require('fs');
const core=fs.readFileSync('/home/claude/witch/core.js','utf8');
const X=new Function(core+';return {makeEngine,baseState,starter,STARTERS,instSet,genSource};')();
const sr=48000;
function run(over={},secs=5,pi=[0,0,0,0,0,0],st,ev){
  const e=X.makeEngine(sr,()=>{}); const S=st?X.starter(st):X.baseState(); Object.assign(S.params,over);
  for(const k in S.params) e.handle({t:'p',k,v:S.params[k]}); e.handle({t:'bpm',v:S.bpm});
  e.handle({t:'buf',data:X.genSource(S.params['dg.src']>3?0:S.params['dg.src'],S.params['dg.key'],S.bpm,sr)});
  if(st) pi=S.chain[Math.min(2,S.chain.length-1)].p;
  for(let d=0;d<6;d++) e.handle({t:'pat',d,data:pi[d]<0?null:S.dev[d].pats[pi[d]],now:true});
  e.handle({t:'play'});
  const n=Math.floor(sr*secs),L=new Float32Array(n),R=new Float32Array(n); const t0=Date.now();
  for(let i=0;i<n;i+=128){ if(ev) ev(e,i); e.render(L.subarray(i,i+128),R.subarray(i,i+128),Math.min(128,n-i)); }
  let pk=0,ss=0,bad=0; for(let i=0;i<n;i++){const x=L[i]; if(!isFinite(x)||!isFinite(R[i]))bad++; pk=Math.max(pk,Math.abs(x)); ss+=x*x;}
  return `pk ${pk.toFixed(3)} rms ${Math.sqrt(ss/n).toFixed(3)} bad ${bad} ms ${Date.now()-t0}`;
}
const solo=d=>({['m'+d+'.solo']:1,'fx.verb':0,'fx.dlv':0});
let t0=Date.now(); for(let k=0;k<4;k++) X.genSource(k,2,140,sr); console.log('genSource x4 ms',Date.now()-t0);
console.log('all       ',run());
for(let d=0;d<6;d++) console.log('solo',d,'    ',run(solo(d)));
for(let s=0;s<4;s++) console.log('src',s,'     ',run({...solo(0),'dg.src':s},4,[1,0,0,0,0,0]));
for(let m=0;m<6;m++) console.log('voice',m,'   ',run({...solo(1),'vo.mode':m},4));
for(let i=0;i<10;i++) console.log('pad',i,'     ',run({...solo(2),...X.instSet('p',i)},3));
for(let i=0;i<10;i++) console.log('lead',i,'    ',run({...solo(3),...X.instSet('l',i)},3));
for(let k=0;k<4;k++) console.log('kit',k,'     ',run({...solo(5),'dk.kit':k},4,[0,0,0,0,0,0]));
console.log('rolls     ',run(solo(5),4,[0,0,0,0,0,4]));
for(const [k] of X.STARTERS) console.log(('st '+k).padEnd(14),run({},6,null,k));
console.log('fx max    ',run({'m0.snd':1,'m1.snd':1,'m2.snd':1,'m3.snd':1,'m4.snd':1,'m5.snd':1,'fx.blow':1,'fx.shift':1,'fx.cut':.4,'fx.res':1,'g.dfb':1,'fx.dlv':1,'fx.verb':1,'fx.size':1,'fx.damp':1,'fx.ret':1,'g.vol':1,'fx.wow':1,'fx.hiss':1,'fx.sat':1,'fx.age':1,'fx.pump':1,'b8.drive':1,'vo.drive':1,'dk.grit':1}));
console.log('tapestop  ',run({},4,[0,0,0,0,0,0],null,(e,i)=>{ if(i===sr*1) e.handle({t:'tstop',on:true}); if(i===sr*2.5) e.handle({t:'tstop',on:false}); }));
function ac(L,a,b,f){ let best=-1e9,bl=0; for(let lag=Math.floor(sr/(f*1.25));lag<sr/(f*0.8);lag++){ let s=0; for(let i=a;i<b;i++) s+=L[i]*L[i+lag]; if(s>best){best=s;bl=lag;} } return (sr/bl).toFixed(1); }
function tone(over,msg){ const e=X.makeEngine(sr,()=>{}); const S=X.baseState(); Object.assign(S.params,{'fx.verb':0,'fx.dlv':0,'fx.wow':0,'fx.age':0,'fx.sat':0,'fx.hiss':0,'l.vib':0,'p.vib':0,'vo.vib':0,'b8.drive':0},over); for(const k in S.params) e.handle({t:'p',k,v:S.params[k]}); e.handle(msg); const n=sr*1.2,L=new Float32Array(n); for(let i=0;i<n;i+=128) e.render(L.subarray(i,i+128),null,128); return L; }
for(let i=0;i<10;i++) console.log('pitch lead',i, ac(tone(X.instSet('l',i),{t:'lead',midi:57}),20000,24000,220));
console.log('pitch 808', ac(tone({},{t:'b8',midi:45}),20000,26000,110),'(110)', 'voice chant', ac(tone({'vo.mode':2,'vo.layer':0},{t:'voice',midi:57}),30000,34000,220));
