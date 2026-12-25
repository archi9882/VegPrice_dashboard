// 產生可直接用瀏覽器打開的離線預覽 dist/preview.html。
// 面板平常跑在 Claude 的 Data 頁面，由它提供 window.dash；這裡用一個精簡的替身代替。
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>fs.readFileSync(root+p,'utf8'),safe=o=>JSON.stringify(o).replace(/</g,'\\u003c');
const params=JSON.parse(read('panel/params.json')),look=JSON.parse(read('panel/look.json'));
const [,body,script]=read('panel/index.html').replace('<script src="stats.js"></script>\n','').match(/^([\s\S]*)<script>([\s\S]*)<\/script>/);
const d3s=read('node_modules/d3/dist/d3.min.js');
const mock=`const RAW=${safe({national:JSON.parse(fs.readFileSync(root+'data/national.json')).rows,history:JSON.parse(fs.readFileSync(root+'data/history.json')).rows})};let P=${JSON.stringify(params)},C={},DR={},ON=[],memo={};
window.dash={colors:['var(--c0)'],params:()=>P,setParams(o){P={...P,...o};memo={};all()},setLink(){},calc(i,o){C[i]=o},data(i){if(RAW[i])return{status:'ok',data:RAW[i]};if(!C[i])return{status:'missing'};memo[i]??=C[i].fn(...C[i].inputs.map(k=>dash.data(k).data));return{status:'ok',data:memo[i]}},
draw(n,f){if(f){DR[n]=f;return queueMicrotask(all1(n))}all1(n)()},onData(f){ON.push(f);f()}};
const all1=n=>()=>document.querySelectorAll('[data-draw="'+n+'"]').forEach(e=>{if(!e.closest('[hidden]'))DR[n](e)});
const all=()=>{ON.forEach(f=>f());Object.keys(DR).forEach(n=>all1(n)())};new MutationObserver(m=>all()).observe(document.getElementById('dash-root'),{subtree:true,attributeFilter:['hidden']});onresize=all;`;
const css=(k)=>`:root{--color-bg:${k.ground};--color-panel:${k.card};--color-fg:${k.text};--color-fg-muted:${k.muted};--color-border-line:${k.border};--c0:${k.charts[0]};--cds-radius:16px;--cds-font-size-caption:13px;--cds-font-size-body:15px;--cds-font-size-heading:16px;--cds-font-size-title:28px;--font-anthropic-sans:sans-serif}`;

const theme=css(look.light)+(look.dark?`@media (prefers-color-scheme:dark){${css(look.dark)}}`:'');
fs.mkdirSync(root+'dist',{recursive:true});
fs.writeFileSync(root+'dist/preview.html',`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>全台菜價監控</title><style>${theme}</style><body style="margin:0"><div id="dash-root">${body}</div><script>${d3s}</script><script>${mock}</script><script>${read('panel/stats.js')}</script><script>${script}</script></html>`);
console.log('dist/preview.html');
