import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import { createHost } from './source/src/host/server.ts';
const root='/workspace/issue169-resume-independent',output=path.join(root,'output'),source=path.join(root,'source');
const previous=JSON.parse(await fs.readFile(path.join(output,'ui-results.json'),'utf8'));
const host=createHost({cwd:source,staticUiRoot:path.join(source,'dist'),dataRoot:path.join(root,'ui-data'),projectsRoot:path.join(root,'ui-projects'),uiPorts:[5199],transportVersion:'independent-169-readonly-details'});
let browser;const captures=[],structure=[];
try {
  await host.ready;await new Promise(r=>host.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+host.server.address().port;
  browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(15000);
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const capture=async(name)=>{await page.screenshot({path:path.join(output,name+'.png'),fullPage:false});await fs.writeFile(path.join(output,name+'.txt'),await page.locator('body').innerText());captures.push({name,at:new Date().toISOString(),viewport:page.viewportSize(),url:page.url()});};
  await page.goto(base+'/?project='+previous.projectId+'&task='+previous.taskId);const input=page.getByRole('textbox',{name:'消息',exact:true});await input.waitFor();
  await page.getByRole('button',{name:'请原 Agent 更新建议',exact:true}).waitFor();assert.match(await input.inputValue(),/未发送的合成原任务草稿/);
  await input.scrollIntoViewIfNeeded();await capture('08-restored-draft-connected-1440');
  structure.push(await page.evaluate(()=>({kind:'actual-product',rail:document.querySelector('.sidebar')?.getBoundingClientRect().width,workRail:document.querySelector('.task-workspace-rail')?.getBoundingClientRect().width,tabs:[...document.querySelectorAll('.task-content-tabs button')].map(e=>e.textContent),bodyWidth:document.body.scrollWidth,viewport:innerWidth})));
  await page.setViewportSize({width:1024,height:900});await input.scrollIntoViewIfNeeded();await capture('09-restored-draft-connected-1024x900');
  await page.setViewportSize({width:390,height:844});await input.scrollIntoViewIfNeeded();await capture('10-restored-draft-connected-390');
  await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'报告与成果',exact:true}).click();await page.waitForTimeout(1200);await capture('11-original-report-workspace-1440');
  console.log('REPORT VIEW:\n'+(await page.locator('body').innerText()).slice(-6500));
  const demo=await browser.newPage({viewport:{width:1440,height:1000}});
  await demo.goto('file://'+source+'/openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html#task/analysis');
  for(const [width,height] of [[1440,1000],[1024,900],[390,844]]) {
    await demo.setViewportSize({width,height});await demo.screenshot({path:path.join(output,'frozen-demo-task-'+width+'.png'),fullPage:false});
    structure.push(await demo.evaluate(()=>({kind:'frozen-demo',viewport:innerWidth,bodyWidth:document.body.scrollWidth,rail:getComputedStyle(document.querySelector('.rail')).width,grid:getComputedStyle(document.querySelector('main .grid')).gridTemplateColumns,tabs:[...document.querySelector('.tabs').children].map(e=>e.textContent)})));
  }
  await fs.writeFile(path.join(output,'ui-detail-results.json'),JSON.stringify({candidate:previous.candidate,captures,structure,scope:'Real product detail captures plus separately labelled frozen Demo; no model or account calls.'},null,2)+'\n');
}finally{if(browser)await browser.close();await host.close();}
