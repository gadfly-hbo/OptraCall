import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const phase=process.argv[2]||'candidate-fixed',root='/workspace/ui-consistency-evidence/'+phase;
const fixture=JSON.parse(await fs.readFile(root+'/identity.json','utf8'));
const out=root+'/sweep';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const facts=[],errors=[],interactions=[];
const tokenNames=['--canvas','--surface','--ink','--muted','--faint','--line','--accent'];
try{for(const [width,height] of [[1440,1000],[1024,900],[390,844]])for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width,height},colorScheme:'dark'});
 page.on('pageerror',e=>errors.push({width,theme,message:e.message}));
 const button=name=>page.getByRole('button',{name,exact:true});
 const setTheme=async()=>{if(await page.locator('.app').getAttribute('data-theme')!==theme)await button(theme==='dark'?'切换为深色':'切换为浅色').click();};
 const openNav=async()=>{if(!await page.locator('.sidebar').isVisible())await button('展开侧栏').click();};
 const nav=async name=>{await openNav();await button(name).click();};
 async function capture(view){
  await page.waitForTimeout(180);
  const actual=await page.evaluate(names=>{
   const shape=selector=>{const e=[...document.querySelectorAll(selector)].find(n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0);if(!e)return null;const s=getComputedStyle(e),r=e.getBoundingClientRect();return {width:r.width,x:r.x,height:r.height,color:s.color,background:s.backgroundColor,padding:s.padding,fontSize:s.fontSize};};
   const root=document.querySelector('.app'),s=getComputedStyle(root);
   return {tokens:Object.fromEntries(names.map(k=>[k,s.getPropertyValue(k).trim()])),theme:root.dataset.theme,nav:shape('.workspace-panel-navigation'),main:shape('.main'),topbar:shape('.topbar'),brand:shape('.brand strong'),heading:shape('h1'),primary:shape('.primary-button'),overflow:document.documentElement.scrollWidth>innerWidth};
  },tokenNames);
  assert.equal(actual.theme,theme);
  assert.equal(actual.main.x,width>760?252:0,view+' main origin');
  assert.equal(actual.main.width,width-(width>760?252:0),view+' main width');
  assert.equal(actual.overflow,false,view+' page overflow');
  if(view!=='strategy')assert.deepEqual(actual.tokens,ref.tokens,view+' root palette');
  await page.screenshot({path:out+`/${width}-${theme}-${view}.png`});
  facts.push({width,height,theme,view,...actual});
  if(width===390){
   await openNav();const drawer=page.getByRole('dialog',{name:'工作台导航',exact:true});await drawer.waitFor();
   const dimensions=await drawer.boundingBox();assert.equal(dimensions.width,286);
   await page.screenshot({path:out+`/${width}-${theme}-${view}-nav.png`});
   await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.activeElement===document.querySelector('.topbar-context button[aria-label="展开侧栏"]'));
   assert.equal(await button('展开侧栏').evaluate(n=>n===document.activeElement),true);
  }
  return actual;
 }
 await page.goto(fixture.origin);await page.getByRole('region',{name:'工作台首页',exact:true}).waitFor();
 assert.equal(await page.locator('.app').getAttribute('data-theme'),'light','dark system still defaults light');
 await setTheme();await nav('战略选择');await page.getByRole('heading',{name:'战略选择',exact:true}).waitFor();
 let ref=await capture('strategy');
 await nav('工作台首页');await capture('home');
 const original=`合成准备草稿-${width}-${theme}：保留原输入`;
 await page.locator('.case-intake-editor textarea').fill(original);
 await button('直接准备新 Case').click();await page.locator('.case-preparation-page').waitFor();await capture('case-prepare');
 const create=page.locator('.case-preparation-page .home-daily-actions .primary-button');
 const colors=await create.evaluate(n=>({color:getComputedStyle(n).color,background:getComputedStyle(n).backgroundColor}));
 assert.equal(colors.color,ref.primary.color);assert.equal(colors.background,ref.primary.background);
 await create.scrollIntoViewIfNeeded();await page.screenshot({path:out+`/${width}-${theme}-prepare-action.png`});
 await page.locator('.daily-preparation-back').click();await page.getByRole('region',{name:'工作台首页',exact:true}).waitFor();
 await page.waitForFunction(text=>document.querySelector('.case-intake-editor textarea')?.value===text,original);
 interactions.push({width,theme,preparationDraftPreserved:true,primaryMatchesStrategy:true});
 await nav('Decision Case');await page.locator('.daily-case-card').first().waitFor();await capture('cases');
 await button('星图').click();await page.locator('.csm-frame').waitFor();await capture('case-map');
 await button('Case 卡片').click();await page.locator('.daily-case-card h2 button').click();await page.locator('.case-current-layout').waitFor();
 await capture('case-current');
 const draftText=`合成Case草稿-${width}-${theme}：不发送，只检查切页保留`;
 await page.locator('.case-current-layout textarea').fill(draftText);await page.waitForTimeout(600);
 await page.locator('.case-detail-tabs button').filter({hasText:'历史'}).click();await page.locator('.daily-case-history').waitFor();await capture('case-history');
 await page.locator('.case-detail-tabs button').filter({hasText:'项目与任务'}).click();await page.locator('.daily-case-projects').waitFor();await capture('case-projects');
 await page.locator('.case-detail-tabs button').filter({hasText:'成果与依据'}).click();await capture('case-artifacts');
 await page.locator('.case-detail-tabs button').filter({hasText:'当前工作'}).click();await page.locator('.case-current-layout textarea').waitFor();
 await page.waitForFunction(text=>document.querySelector('.case-current-layout textarea')?.value===text,draftText);
 interactions.push({width,theme,caseDraftPreserved:true});
 await nav('Decision Case');await button('全部项目').click();await page.locator('.daily-projects').waitFor();await capture('projects');
 await button('合成视觉核对项目').last().click();await page.locator('.daily-project-detail-header').waitFor();await capture('project-detail');
 await openNav();await page.locator('.nav-foundation-index').click();await capture('foundation');
 for(const [view,label] of [['goals','目标管理'],['semantic','语义资产'],['analysis','分析资产']]){await nav(label);await capture(view);}
 await page.goto(`${fixture.origin}/?view=chat&project=${fixture.projectId}&task=${fixture.taskId}`);await page.locator('#message-input').waitFor();await setTheme();await capture('task');
 const taskText=`合成Task草稿-${width}-${theme}：不发送，只检查导航保留`;
 await page.locator('#message-input').fill(taskText);await page.waitForTimeout(650);
 await nav('工作台首页');await page.goto(`${fixture.origin}/?view=chat&project=${fixture.projectId}&task=${fixture.taskId}`);await page.locator('#message-input').waitFor();
 await page.waitForFunction(text=>document.querySelector('#message-input')?.value===text,taskText);await setTheme();
 interactions.push({width,theme,taskDraftPreserved:true});
 await nav('设置');await capture('settings');await button('帮助').click();await capture('help');
 await page.close();
}}finally{await fs.writeFile(out+'/facts.json',JSON.stringify({phase,facts,errors,interactions},null,2));await browser.close();}
assert.deepEqual(errors,[]);console.log(JSON.stringify({scenes:facts.length,interactions:interactions.length,errors}));
