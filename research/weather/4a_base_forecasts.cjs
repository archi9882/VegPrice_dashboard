globalThis.window={};require('./stats.cjs');const T=window.TS,fs=require('fs');const [,,mod,of]=process.argv;
const J=JSON.parse(fs.readFileSync('../../data/history.json')).rows,N=276,H=8,out=[];
const C=J.map(r=>{const p=r['每週均價'].split(',').map(v=>v?Math.log(+v):null);return{name:r['作物名稱'],p,f:T.fill(p)}}).filter(c=>c.f.start===0&&c.f.y.length===N&&c.f.filled<=27);
C.forEach((c,ci)=>{if(ci%of!==+mod)return;const ord={};for(let o=120;o<=N;o++){const y=c.f.y.slice(0,o),r={c:c.name,o};for(const m of ['arima','stl']){const f=T.forecast(y,H,m,52,ord[m]&&o%26?ord[m]:null);ord[m]=f.order;r[m]=f.mean;r[m+'v']=f.var}out.push(r)}});
fs.writeFileSync(`d-${mod}.json`,JSON.stringify(out));
