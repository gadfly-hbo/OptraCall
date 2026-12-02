import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root='/workspace/ui181-independent', phase=process.argv[2]||'baseline', f=JSON.parse(await fs.readFile(`${root}/${phase}/identity.json`,'utf8'));
const out=`${root}/${phase}/images`;await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const results=[],errors=[],interactions=[];
const btn=(page,name)=>page.getByRole('button',{name,exact:true});
async function nav(page,name){if(name==='全部项目'){await page.locator('.decision-case-tabs').getByRole('button',{name,exact:true}).click();return;}if(!(await page.locator('.sidebar').isVisible()))await btn(page,'展开侧栏').click();await page.locator('.sidebar').getByRole('button',{name,exact:true}).click();}
async function capture(page,view,width,theme){await page.waitForTimeout(180);const facts=await page.evaluate(()=>{const visible=s=>[...document.querySelectorAll(s)].find(n=>n.getBoundingClientRect().width&&n.getBoundingClientRect().height);const node=s=>{const n=visible(s);if(!n)return null;const c=getComputedStyle(n),r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,background:c.backgroundColor,color:c.color,fontSize:c.fontSize,padding:c.padding,border:c.borderColor,text:n.textContent.trim().slice(0,120)};};const a=document.querySelector('.app'),c=getComputedStyle(a);return {title:document.querySelector('.topbar-title')?.textContent,theme:a.dataset.theme,tokens:Object.fromEntries(['--canvas','--surface','--ink','--muted','--faint','--line','--accent','--focus','--success','--warning'].map(k=>[k,c.getPropertyValue(k).trim()])),nav:node('.workspace-panel-navigation:not([hidden])'),sidebar:node('.sidebar'),brand:node('.brand strong'),topbar:node('.topbar'),main:node('.main'),h1:node('h1'),primary:node('.home-daily-quick-input .primary-button'),taskStatus:node('.daily-project-task-status'),rail:node('.task-workspace-rail'),drawer:node('.ed-drawer'),currentMark:(()=>{const e=visible('.daily-history-row.current');return e?getComputedStyle(e,'::before').backgroundColor:null;})(),documentWidth:document.documentElement.scrollWidth,innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,active:document.activeElement?.getAttribute('aria-label'),bodyText:document.body.innerText.slice(-350)};});const screenshot=`${view}-${width}-${theme}.png`;await page.screenshot({path:`${out}/${screenshot}`});results.push({view,width,theme,time:new Date().toISOString(),screenshot,...facts});}
try{
 for(const width of [1440,1024,390])for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width,height:1000},colorScheme:'dark'});page.on('pageerror',e=>errors.push({width,theme,message:e.message}));
 await page.goto(f.origin);await page.getByRole('region',{name:'工作台首页',exact:true}).waitFor();
 interactions.push({check:'fresh-default',width,requestedTheme:theme,actual:await page.locator('.app').getAttribute('data-theme')});
 if(theme==='dark')await btn(page,'切换为深色').click();
 await nav(page,'战略选择');await page.getByRole('heading',{name:'战略选择',exact:true}).waitFor();await capture(page,'strategy',width,theme);
 if(phase==='baseline'){
 if(width===1440&&theme==='light'){await nav(page,'Decision Case');await page.locator('.daily-case-card').first().waitFor();await capture(page,'cases',width,theme);}
 }else{
 await nav(page,'Decision Case');await page.locator('.daily-case-card').first().waitFor();await capture(page,'cases',width,theme);
 await page.locator('.daily-case-card h2 button').first().click();await page.locator('.case-current-layout').waitFor();await capture(page,'case-current',width,theme);
 await page.locator('.case-detail-tabs').getByRole('button',{name:'历史',exact:true}).click();await page.locator('.daily-history-row.current').waitFor();await capture(page,'case-history',width,theme);
 await page.locator('.case-detail-tabs').getByRole('button',{name:'项目与任务',exact:false}).click();await page.locator('.daily-case-projects').waitFor();await capture(page,'case-projects',width,theme);
 interactions.push({check:'case-project-scope',width,theme,containsA:await page.locator('.daily-case-projects').innerText().then(t=>t.includes('合成项目A')),containsB:await page.locator('.daily-case-projects').innerText().then(t=>t.includes('合成项目B'))});
 await nav(page,'全部项目');await page.locator('.daily-project-name').first().waitFor();await capture(page,'projects',width,theme);
 await page.locator('.daily-project-name button').filter({hasText:'合成项目A'}).click();await page.locator('.daily-project-task-table').waitFor();await capture(page,'project-detail',width,theme);
 if(width===1440&&theme==='light'){
 await page.locator('.daily-project-back').click();const search=page.locator('.daily-project-search input');await search.fill('独立数据范围');interactions.push({check:'project-search',visibleA:await page.locator('.daily-project-name').innerText().catch(()=>''),rows:await page.locator('.daily-project-name').count()});await search.fill('');await page.locator('.daily-project-filters button').filter({hasText:'独立'}).click();interactions.push({check:'project-independent-filter',rows:await page.locator('.daily-project-name').count(),text:await page.locator('.daily-project-name').allTextContents()});}
 await nav(page,'工作台首页');await page.locator('.case-intake-editor textarea').waitFor();await capture(page,'home',width,theme);
 await page.locator('.case-intake-editor textarea').fill('合成独立复核草稿：保留原输入与目标范围');
 await btn(page,'直接准备新 Case').click();await page.locator('.case-preparation-page').waitFor();await capture(page,'case-prepare',width,theme);
 await page.locator('.daily-preparation-back').click();await page.locator('.case-intake-editor textarea').waitFor();interactions.push({check:'prepare-return-draft',width,theme,value:await page.locator('.case-intake-editor textarea').inputValue()});
 if(!(await page.locator('.sidebar').isVisible()))await btn(page,'展开侧栏').click();await page.locator('.nav-foundation-index').click();await page.getByRole('region',{name:'基础建设总览',exact:true}).waitFor();await capture(page,'foundation',width,theme);
 for(const [view,label] of [['goals','目标管理'],['semantic','语义资产'],['analysis','分析资产']]){await nav(page,label);await capture(page,view,width,theme);}
 await page.goto(`${f.origin}/?view=chat&project=${f.projectId}&task=${f.taskId}`);await page.locator('#message-input').waitFor();if(theme==='dark')await btn(page,'切换为深色').click();await capture(page,'task',width,theme);
 if(width===1440&&theme==='light'){interactions.push({check:'task-actions',labels:await page.locator('button').allTextContents()});}
 await nav(page,'设置');await capture(page,'settings',width,theme);await btn(page,'帮助').click();await capture(page,'help',width,theme);
 if(width===390){await btn(page,'展开侧栏').click();await page.locator('dialog.workspace-panel-navigation[open]').waitFor();await capture(page,'mobile-navigation',width,theme);const focusInside=await page.evaluate(()=>!!document.activeElement?.closest('dialog.workspace-panel-navigation'));await page.keyboard.press('Shift+Tab');const tabInside=await page.evaluate(()=>!!document.activeElement?.closest('dialog.workspace-panel-navigation'));await page.keyboard.press('Escape');interactions.push({check:'mobile-focus-escape',width,theme,focusInside,tabInside,dialogOpen:await page.locator('dialog.workspace-panel-navigation[open]').count(),focusReturn:await btn(page,'展开侧栏').evaluate(e=>document.activeElement===e)});}
 if(width===1440){await btn(page,'收起侧栏').click();await capture(page,'collapsed',width,theme);await btn(page,'展开侧栏').click();}
 await page.reload();await page.locator('.app').waitFor();interactions.push({check:'reload-default',width,previousTheme:theme,actual:await page.locator('.app').getAttribute('data-theme')});
 }
 await page.close();
 }
 const health=await (await fetch(f.origin+'/api/health')).json();const dist=phase==='baseline'?'/workspace/ui-consistency-evidence/baseline-r2/dist':root+'/checkout-c3/dist';const build=JSON.parse(await fs.readFile(dist+'/optracall-build.json','utf8'));const httpAssets=[];for(const file of build.files){const r=await fetch(f.origin+'/'+file.path);const body=Buffer.from(await r.arrayBuffer());httpAssets.push({path:file.path,status:r.status,match:createHash('sha256').update(body).digest('hex')===file.sha256});}
 await fs.writeFile(`${root}/${phase}/audit.json`,JSON.stringify({reviewer:'/root/ui181_independent',phase,build,health,httpAssets,results,errors,interactions},null,2));
 console.log(JSON.stringify({phase,pages:results.length,errors,overflows:results.filter(x=>x.overflow).map(x=>[x.view,x.width,x.theme]),httpAssets,interactions},null,2));
}finally{await browser.close();}
