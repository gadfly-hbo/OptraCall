import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const root='/workspace/ui181-independent',browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const results=[];
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
try{for(const phase of ['baseline','candidate'])for(const width of [1440,1024,390])for(const theme of ['light','dark']){
 const f=JSON.parse(await fs.readFile(`${root}/${phase}/identity.json`,'utf8')),p=await browser.newPage({viewport:{width,height:1000}});await p.goto(f.origin);await p.getByRole('region',{name:'工作台首页',exact:true}).waitFor();await p.locator('.case-intake-editor textarea').waitFor();await p.waitForFunction(()=>!document.querySelector('.case-intake-controls .secondary-button')?.disabled);
 if(theme==='dark')await btn(p,'切换为深色').click();
 const draft=`合成草稿复核-${phase}-${width}-${theme}`;await p.locator('.case-intake-editor textarea').fill(draft);await btn(p,'直接准备新 Case').click();const primary=p.locator('.case-preparation-page .home-daily-actions .primary-button');await primary.waitFor();await primary.scrollIntoViewIfNeeded();await p.screenshot({path:`${root}/${phase}/images/prepare-action-${width}-${theme}.png`});
 const colors=await primary.evaluate(e=>({foreground:getComputedStyle(e).color,background:getComputedStyle(e).backgroundColor,text:e.textContent,disabled:e.disabled}));
 await p.locator('.daily-preparation-back').click();await p.waitForFunction(expected=>document.querySelector('.case-intake-editor textarea')?.value===expected,draft,{timeout:15000});
 results.push({phase,width,theme,primary:colors,draftRestored:true,value:await p.locator('.case-intake-editor textarea').inputValue()});
 await p.close();}
}finally{await fs.writeFile(root+'/targeted.json',JSON.stringify({results},null,2));await browser.close();}
console.log(JSON.stringify(results,null,2));
