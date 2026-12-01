import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import { createHost } from './source/src/host/server.ts';
const root='/workspace/issue169-resume-independent',output=root+'/output',source=root+'/source';
const original=JSON.parse(await fs.readFile(output+'/ui-results.json','utf8'));
const host=createHost({cwd:source,staticUiRoot:source+'/dist',dataRoot:root+'/ui-data',projectsRoot:root+'/ui-projects',uiPorts:[5199],transportVersion:'independent-169-theme-readonly'});
const html=await fs.readFile(source+'/openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html');
const demoServer=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);});
let browser;const captures=[];
try {
 await host.ready;await new Promise(r=>host.server.listen(0,'127.0.0.1',r));await new Promise(r=>demoServer.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+host.server.address().port;
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto(base+'/?project='+original.projectId+'&task='+original.taskId);
 await page.getByRole('button',{name:'请原 Agent 更新建议',exact:true}).waitFor();await page.getByRole('button',{name:'切换为深色',exact:true}).click();
 for(const [width,height]of[[1440,1000],[1024,900],[390,844]]){
  await page.setViewportSize({width,height});const name='12-restored-task-dark-'+width;
  await page.getByRole('textbox',{name:'消息',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:output+'/'+name+'.png',fullPage:false});
  captures.push({name,at:new Date().toISOString(),url:page.url(),viewport:{width,height},bodyWidth:await page.evaluate(()=>document.body.scrollWidth)});
 }
 const demo=await browser.newPage();await demo.goto('http://127.0.0.1:'+demoServer.address().port+'/#task/analysis');await demo.getByRole('button',{name:'切换明暗主题'}).click();
 for(const [width,height]of[[1440,1000],[1024,900],[390,844]]){await demo.setViewportSize({width,height});await demo.screenshot({path:output+'/frozen-demo-task-dark-'+width+'.png',fullPage:false});}
 await fs.writeFile(output+'/ui-theme-results.json',JSON.stringify({candidate:original.candidate,scope:'REAL_PRODUCT_DARK_THEME_PLUS_SEPARATE_FROZEN_DEMO',captures},null,2)+'\n');
 console.log(JSON.stringify(captures));
}finally{if(browser)await browser.close();await host.close();await new Promise(r=>demoServer.close(r));}
