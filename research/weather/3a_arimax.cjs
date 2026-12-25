globalThis.window={};require('./stats.cjs');const T=window.TS,fs=require('fs');
const [,,PER,mod,of]=process.argv;const x=JSON.parse(fs.readFileSync('x.json')),J=JSON.parse(fs.readFileSync('../../data/history.json')).rows;
const off=Math.round((Date.parse('2021-09-06')-Date.parse(x.start))/6048e5),N=276,H=8,LG=7;
// 特徵：天氣落後 0..6 週，節慶。future=true 時起點之後的新天氣一律設 0
const HK=Object.keys(x.hol),WN=['gust','heavy','rain'];
const row=(t,o,wx,ho)=>{const r=[];if(wx)for(const k of WN)for(let l=0;l<LG;l++){const s=t-l;r.push(s<o?x[k][s+off]:0)}if(ho)for(const k of HK)r.push(x.hol[k][t+off]);return r};
const chol=(A,B)=>{const n=A.length,L=A.map(r=>[...r]);for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=L[i][j];for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];L[i][j]=i===j?Math.sqrt(s):s/L[j][j]}return B.map(b=>{const y=[...b];for(let i=0;i<n;i++){for(let k=0;k<i;k++)y[i]-=L[i][k]*y[k];y[i]/=L[i][i]}for(let i=n-1;i>=0;i--){for(let k=i+1;k<n;k++)y[i]-=L[k][i]*y[k];y[i]/=L[i][i]}return y})};
let C=J.map(r=>{const p=r['每週均價'].split(',').map(v=>v?Math.log(+v):null),f=T.fill(p),t=r['每週公噸'].split(',').slice(-52).reduce((a,v)=>a+(+v||0),0);return{name:r['作物名稱'],p,f,t}}).filter(c=>c.f.start===0&&c.f.y.length===N&&c.f.filled<=27).sort((a,b)=>b.t-a.t).slice(0,+(process.env.TOP||999));
const [A,B,step]=PER==='val'?[+(process.env.A0||148),224-H,3]:[224,N-H,1]; // 起點範圍
const cfg=[];for(const [w,h] of [[1,0],[0,1],[1,1]])for(const lam of (process.env.LAM||'10,100,1e9').split(',').map(Number))cfg.push({w,h,lam});
const out=[],ord={};let oi=0;
for(let o=A;o<=B;o+=step,oi++){
  if(oi%+of!==+mod)continue;
  const S=C.map(c=>{const y=c.f.y.slice(0,o);return{y,seas:T.stl(y,52).seasonal}});
  for(const base of ['arima','stl']){
    const Z=S.map(s=>base==='stl'?s.y.map((v,i)=>v-s.seas[i]):s.y),adj=S.map(s=>s.y.map((v,i)=>v-s.seas[i])),dA=adj.map(T.diff);
    const wt=dA.map(d=>1/(T.variance(d)||1)),wm=T.mean(wt);
    const P={};for(const g of cfg){const k=g.w+''+g.h;if(!P[k]){const X=[];for(let t=0;t<o;t++)X.push(row(t,o,g.w,g.h));const D=X.slice(1).map((r,i)=>r.map((v,j)=>v-X[i][j])),K=D[0].length,XX=Array.from({length:K},(_,i)=>Array.from({length:K},(_,j)=>D.reduce((a,r)=>a+r[i]*r[j],0)));
      const XY=dA.map(d=>Array.from({length:K},(_,j)=>D.reduce((a,r,t)=>a+r[j]*Math.max(-1,Math.min(1,d[t])),0)));
      const add=(l)=>XX.map((r,i)=>r.map((v,j)=>v+(i===j?l:0)));const sw=wt.reduce((a,b)=>a+b,0),pool=chol(add(3),[Array.from({length:K},(_,j)=>XY.reduce((a,v,i)=>a+v[j]*wt[i],0)/sw)])[0];
      P[k]={X,XY,add,pool,fut:Array.from({length:H},(_,h)=>row(o+h,o,g.w,g.h))};}
      const q=P[k];g.beta=g.lam>1e8?C.map(()=>q.pool):chol(q.add(g.lam),q.XY.map(v=>v.map((u,j)=>u+g.lam*q.pool[j])));}
    C.forEach((c,ci)=>{
      const act=c.p.slice(o,o+H),sc=T.mean(T.diff(S[ci].y.map(Math.exp)).map(Math.abs)),sf=Array.from({length:H},(_,h)=>base==='stl'?S[ci].seas[o-52+h]:0);
      const go=(key,z,add)=>{const k=ci+base+key;const f=ord[k]?T.arimaFit(z,ord[k].p,ord[k].q,ord[k].d,ord[k].u):T.arimaSelect(z);if(!ord[k])ord[k]=f;const r=T.arimaForecast(f,H);let e=0,n=0,hit=0;r.mean.forEach((m,h)=>{if(act[h]==null)return;const v=m+sf[h]+add[h];e+=Math.abs(Math.exp(v)-Math.exp(act[h]))/sc;n++;if(Math.abs(v-act[h])<1.2816*Math.sqrt(r.var[h]))hit++});return [e/n,hit/n]};
      const res={o,c:ci,base,none:go('none',Z[ci],new Array(H).fill(0))};
      for(const g of cfg){const q=P[g.w+''+g.h],b=g.beta[ci],dot=r=>r.reduce((a,v,j)=>a+v*b[j],0),fx=q.X.map(dot);res[`${g.w?'天氣':''}${g.h?'節慶':''}|${g.lam}`]=go(`${g.w}${g.h}${g.lam}`,Z[ci].map((v,i)=>v-fx[i]),q.fut.map(dot));}
      out.push(res);});}
}
fs.writeFileSync(`r-${PER}-${process.env.A0||""}${mod}.json`,JSON.stringify({names:C.map(c=>c.name),out}));
