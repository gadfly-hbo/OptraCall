import { writeFile,mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { startTestHost } from '/workspace/OptraCall-168-r1-second-review/tests/fixtures/host-process.ts';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const root='/workspace/issue168-r1-second-independent';
const host=await startTestHost({dataRoot:root+'/ui/data',projectsRoot:root+'/ui/projects',uiPort:4473,cwd:'/workspace/OptraCall-168-r1-second-review'});
const preview=spawn(process.execPath,['scripts/frontend.mjs','preview','--port=4473'],{cwd:'/workspace/OptraCall-168-r1-second-review',env:{...process.env,OPTRACALL_HOST_PORT:String(host.port)},stdio:'pipe'});preview.stdout.on('data',()=>{});preview.stderr.on('data',()=>{});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1000}});
const evidence:any={startedAt:new Date().toISOString(),captures:[]};
try{
 for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:4473')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 await page.goto('http://127.0.0.1:4473');
 await page.getByRole('button',{name:'零调用合成任务 0',exact:true}).click();
 await writeFile(root+'/raw/asset-verified-navigation.txt',await page.locator('body').innerText());
 await page.getByRole('button',{name:'查看依据',exact:true}).click();
 await page.getByRole('heading',{name:'语义与分析依据',exact:true}).waitFor();
 await page.getByRole('button',{name:'读取准确版本',exact:true}).waitFor();
 for(const state of ['normal','failure','recovery']){
  if(state==='failure')await page.route('**/semantic-context',r=>r.fulfill({status:503,json:{error:'synthetic-unavailable'}}));
  if(state==='recovery')await page.unroute('**/semantic-context');
  if(state!=='normal'){await page.getByRole('button',{name:'查找',exact:true}).click();if(state==='failure')await page.getByRole('alert').waitFor();else await page.getByRole('button',{name:'读取准确版本',exact:true}).waitFor();}
  for(const [w,h] of [[1440,1000],[1024,900],[390,844]])for(const theme of ['light','dark']){
   await page.setViewportSize({width:w,height:h});if(await page.locator('.app').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:theme==='dark'?'切换为深色':'切换为浅色'}).click();
   await page.screenshot({path:root+'/ui/shots/assets-verified-'+state+'-'+w+'-'+theme+'.png',fullPage:true});
   evidence.captures.push({state,w,h,theme,time:new Date().toISOString(),text:await page.locator('body').innerText(),geometry:await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,grid:[...document.querySelectorAll('.external-work-grid,.ed-card,.external-work-heading')].map(e=>({class:e.className,rect:e.getBoundingClientRect().toJSON(),display:getComputedStyle(e).display,columns:getComputedStyle(e).gridTemplateColumns}))}))});
  }
 }
 await page.setViewportSize({width:1440,height:1000});
 await page.getByRole('button',{name:'读取准确版本',exact:true}).click();
 await page.getByRole('dialog').waitFor();
 evidence.exactRead={text:await page.getByRole('dialog').innerText(),time:new Date().toISOString(),buttons:await page.getByRole('dialog').getByRole('button').allTextContents()};
 await page.screenshot({path:root+'/ui/shots/assets-verified-exact-read-1440.png',fullPage:true});
 await page.keyboard.press('Escape');evidence.escapeClosed=await page.getByRole('dialog').count()===0;evidence.focusAfterEscape=await page.evaluate(()=>document.activeElement?.textContent);
 await writeFile(root+'/raw/assets-verified-evidence.json',JSON.stringify(evidence,null,2));console.log('Captured '+evidence.captures.length);
}catch(e){await writeFile(root+'/raw/asset-verified-failure-dom.txt',await page.locator('body').innerText());await page.screenshot({path:root+'/ui/shots/asset-verified-navigation-failure.png',fullPage:true});throw e;}
finally{await browser.close();preview.kill('SIGTERM');await host.close();}
