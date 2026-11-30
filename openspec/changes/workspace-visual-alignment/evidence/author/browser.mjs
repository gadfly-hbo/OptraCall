import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const phase=process.argv[2]||'before';
const out=new URL('./',import.meta.url).pathname;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const facts=[];
await page.goto(process.env.VISUAL_BASE || 'http://127.0.0.1:52602');
await page.getByRole('button',{name:'工作台首页',exact:true}).click();
await page.getByRole('region',{name:'工作台首页',exact:true}).waitFor();
const draft=page.locator('.case-intake-editor textarea');
await page.waitForTimeout(800);
await draft.fill('合成视觉核对：保留用户草稿');
await page.waitForTimeout(600);
for(const width of [1440,1024,390]) {
 await page.setViewportSize({width,height:width===390?844:1000});
 for(const theme of ['light','dark']) {
  const current=await page.locator('.app').getAttribute('data-theme');
  if(current!==theme)await page.getByRole('button',{name:theme==='dark'?'切换为深色':'切换为浅色',exact:true}).click();
  for(const view of ['strategy','home']) {
   if(!await page.getByRole('button',{name:view==='home'?'工作台首页':'战略选择',exact:true}).isVisible()) await page.getByRole('button',{name:'展开侧栏',exact:true}).click();
   await page.getByRole('button',{name:view==='home'?'工作台首页':'战略选择',exact:true}).click();
   if(view==='home') {await page.getByRole('region',{name:'工作台首页',exact:true}).waitFor();await page.waitForFunction(()=>document.querySelector('.case-intake-editor textarea')?.value==='合成视觉核对：保留用户草稿'); facts.push({kind:'draft-observation',view,width,theme,value:await draft.inputValue()});}
   await page.screenshot({path:out+`${phase}-${view}-${width}-${theme}.png`});
   const value=await page.evaluate(()=>{
    const style=s=>{const n=[...document.querySelectorAll(s)].find(n=>n.getBoundingClientRect().width>5 && n.getBoundingClientRect().height>5);if(!n)return null;const c=getComputedStyle(n),r=n.getBoundingClientRect();return {x:r.x,width:r.width,height:r.height,background:c.backgroundColor,color:c.color,fontSize:c.fontSize,padding:c.padding};};
    const app=getComputedStyle(document.querySelector('.app'));
    return {theme:document.querySelector('.app').dataset.theme,tokens:Object.fromEntries(['--canvas','--ink','--muted','--line','--accent'].map(k=>[k,app.getPropertyValue(k).trim()])),sidebar:style('.sidebar'),topbar:style('.topbar'),brand:style('.brand strong'),heading:style('h1'),home:style('.workspace-home-scroll'),empty:style('.home-daily-empty'),overflow:document.documentElement.scrollWidth>innerWidth};
   });facts.push({view,width,theme,...value});
  }
 }
}
assert.deepEqual(errors,[]);await fs.writeFile(out+phase+'-facts.json',JSON.stringify({phase,errors,facts},null,2));await browser.close();
