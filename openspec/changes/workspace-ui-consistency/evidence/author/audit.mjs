import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const phase=process.argv[2]||'baseline-r2';
const root='/workspace/ui-consistency-evidence/'+phase;
const f=JSON.parse(await fs.readFile(root+'/identity.json','utf8'));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const results=[];
const button=name=>page.getByRole('button',{name,exact:true});
async function capture(view){
 await page.waitForTimeout(300);
 const facts=await page.evaluate(()=>{
  const node=s=>{const n=[...document.querySelectorAll(s)].find(n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0);if(!n)return null;const c=getComputedStyle(n),r=n.getBoundingClientRect();return {width:r.width,x:r.x,background:c.backgroundColor,color:c.color,fontSize:c.fontSize,padding:c.padding};};
  const a=document.querySelector('.app'),c=getComputedStyle(a);
  return {title:document.querySelector('.topbar-title')?.textContent,daily:a.dataset.dailyWorkspace,task:a.dataset.taskWorkspace,theme:a.dataset.theme,tokens:Object.fromEntries(['--canvas','--surface','--ink','--muted','--faint','--line','--accent'].map(x=>[x,c.getPropertyValue(x).trim()])),nav:node('.workspace-panel-navigation'),sidebar:node('.sidebar'),brand:node('.brand strong'),topbar:node('.topbar'),main:node('.main'),h1:node('h1'),overflow:document.documentElement.scrollWidth>innerWidth};
 });
 results.push({view,...facts});await page.screenshot({path:root+'/'+view+'-1440-light.png'});
}
try{
 await page.goto(f.origin);await page.getByRole('region',{name:'工作台首页',exact:true}).waitFor();
 await capture('home');
 await button('战略选择').click();await page.getByRole('heading',{name:'战略选择',exact:true}).waitFor();await capture('strategy');
 await button('Decision Case').click();await page.locator('.daily-case-card').first().waitFor();await capture('cases');
 await button('全部项目').click();await capture('projects');
 await page.locator('.nav-foundation-index').click();await capture('foundation');
 for(const [view,label] of [['goals','目标管理'],['semantic','语义资产'],['analysis','分析资产']]){await button(label).click();await capture(view);}
 await page.goto(`${f.origin}/?view=chat&project=${f.projectId}&task=${f.taskId}`);await page.locator('#message-input').waitFor();await capture('task');
 await button('设置').click();await capture('settings');
 await button('帮助').click();await capture('help');
}finally{await fs.writeFile(root+'/audit.json',JSON.stringify({phase,results,errors},null,2));await browser.close();}
console.log(JSON.stringify({phase,results:results.map(x=>({view:x.view,width:x.nav?.width,mainX:x.main?.x,canvas:x.tokens['--canvas'],ink:x.tokens['--ink'],sidebar:x.sidebar?.background,topbarHeight:x.topbar?.height,fontSize:x.sidebar?.fontSize})),errors},null,2));
