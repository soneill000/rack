const fs=require('fs');
const core=fs.readFileSync('/home/claude/dungeon/core.js','utf8');
const X=new Function(core+';return {makeEngine,baseState,starter,STARTERS,instSet};')();
const sr=48000;
function run(over={},secs=5,pi=[0,0,0,0,0,0],st){
  const e=X.makeEngine(sr,()=>{}); const S=st?X.starter(st):X.baseState(); Object.assign(S.params,over);
  for(const k in S.params) e.handle({t:'p',k,v:S.params[k]}); e.handle({t:'bpm',v:S.bpm});
  if(st) pi=S.chain[Math.min(2,S.chain.length-1)].p;
  for(let d=0;d<6;d++) e.handle({t:'pat',d,data:pi[d]<0?null:S.dev[d].pats[pi[d]],now:true});
  e.handle({t:'play'});
  const n=Math.floor(sr*secs),L=new Float32Array(n),R=new Float32Array(n); const t0=Date.now();
  for(let i=0;i<n;i+=128) e.render(L.subarray(i,i+128),R.subarray(i,i+128),Math.min(128,n-i));
  let pk=0,ss=0,bad=0; for(let i=0;i<n;i++){const x=L[i]; if(!isFinite(x)||!isFinite(R[i]))bad++; pk=Math.max(pk,Math.abs(x)); ss+=x*x;}
  return `pk ${pk.toFixed(3)} rms ${Math.sqrt(ss/n).toFixed(3)} bad ${bad} ms ${Date.now()-t0}`;
}
const solo=d=>({['m'+d+'.solo']:1,'fx.hall':0,'fx.dlv':0});
console.log('all       ',run());
for(let d=0;d<6;d++) console.log('solo',d,'    ',run(solo(d)));
for(let i=0;i<10;i++) console.log('keys',i,'   ',run({...solo(0),...X.instSet('k',i)},3));
for(let i=0;i<10;i++) console.log('pad',i,'    ',run({...solo(1),...X.instSet('p',i)},3));
for(let w=0;w<4;w++) console.log('chip w',w,'  ',run({...solo(2),'ch.wave':w,'ch.arp':w},3));
for(let i=0;i<5;i++) console.log('bass',i,'   ',run({...solo(3),'bs.inst':i},3,[0,0,0,3,0,0]));
for(let k=0;k<4;k++) console.log('kit',k,'    ',run({...solo(4),'dr.kit':k},3,[0,0,0,0,3,0]));
for(let t=1;t<8;t++) console.log('tex',t,'    ',run({...solo(5),'at.tex':t},6,[0,0,0,0,0,0]));
for(const [k] of X.STARTERS) console.log(('st '+k).padEnd(14),run({},6,null,k));
console.log('fx max    ',run({'m0.snd':1,'m1.snd':1,'m2.snd':1,'m3.snd':1,'m4.snd':1,'m5.snd':1,'fx.crush':1,'fx.chorus':1,'fx.cut':.4,'fx.res':1,'g.dfb':1,'fx.dlv':1,'fx.hall':1,'fx.size':1,'fx.damp':1,'fx.ret':1,'g.vol':1,'fx.wow':1,'fx.hiss':1,'fx.sat':1,'fx.age':1,'at.tex':6,'at.lvl':1}));
function ac(L,a,b,f){ let best=-1e9,bl=0; for(let lag=Math.floor(sr/(f*1.25));lag<sr/(f*0.8);lag++){ let s=0; for(let i=a;i<b;i++) s+=L[i]*L[i+lag]; if(s>best){best=s;bl=lag;} } return (sr/bl).toFixed(1); }
function tone(over,msg){ const e=X.makeEngine(sr,()=>{}); const S=X.baseState(); Object.assign(S.params,{'fx.hall':0,'fx.dlv':0,'fx.wow':0,'fx.age':0,'fx.sat':0,'fx.hiss':0,'fx.chorus':0,'k.vib':0,'p.vib':0,'ch.vib':0,'k.bits':0},over); for(const k in S.params) e.handle({t:'p',k,v:S.params[k]}); e.handle(msg); const n=sr*1.2,L=new Float32Array(n); for(let i=0;i<n;i+=128) e.render(L.subarray(i,i+128),null,128); return L; }
for(let i=0;i<10;i++) console.log('pitch keys',i, ac(tone(X.instSet('k',i),{t:'key',midi:57}),12000,16000,220));
console.log('pitch chip', ac(tone({'ch.wave':2},{t:'chip',midi:57}),12000,16000,220), 'triangle', ac(tone({'ch.wave':3},{t:'chip',midi:57}),12000,16000,220));
for(let i=0;i<5;i++) console.log('pitch bass',i, ac(tone({'bs.inst':i},{t:'bass',midi:45}),12000,16000,110),'(110)');
