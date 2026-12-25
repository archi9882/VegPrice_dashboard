// 用瀏覽器走一遍主要操作，有錯誤或水平溢出就以失敗結束。截圖存到 dist/。
// 先執行 npm run preview。瀏覽器路徑可用 CHROME 環境變數指定，否則使用已安裝的 Chrome。
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const dist=new URL('../dist/',import.meta.url),out=fileURLToPath(dist),bad=[];
const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'});
for(const [w,scheme] of [[1280,'light'],[700,'dark'],[390,'light']]){
  const p=await b.newPage({viewport:{width:w,height:850},colorScheme:scheme});p.on('pageerror',e=>bad.push(`${w}: ${e.stack}`));await p.goto(new URL('preview.html',dist).href);
  const see=async n=>{await p.waitForTimeout(250);if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))bad.push(`${w} ${n}: 水平溢出`);await p.screenshot({path:`${out}${n}-${w}.png`,fullPage:true})};
  await see('price');
  for(const [q,name] of [['高麗菜','甘藍'],['空心菜','蕹菜'],['地瓜','甘薯'],['小黃瓜','花胡瓜']]){await p.fill('#q',q);const t=await p.locator('.vg-hit').first().textContent();if(!t.startsWith(name))bad.push(`搜尋 ${q} 得到 ${t}`)}
  await p.fill('#q','高麗菜');await p.press('#q','Enter');await see('detail');
  await p.click('.vg-toexpert');await p.click('#run-bt');await p.waitForSelector('#forecast tbody .best');await see('expert');
  if(/NaN|undefined/.test(await p.locator('.vg').innerHTML()))bad.push(`${w}: 畫面出現 NaN 或 undefined`);
  await p.close();
}
await b.close();
if(bad.length){console.error(bad.join('\n'));process.exit(1)}
console.log('通過');
