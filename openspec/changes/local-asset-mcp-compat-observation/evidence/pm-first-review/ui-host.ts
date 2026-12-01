import { writeFile,mkdir,readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { startTestHost } from './source/tests/fixtures/host-process.ts';
import { startToolProvider } from './source/tests/fixtures/tool-provider.ts';
import { sessionEvents } from './source/tests/fixtures/session-events.ts';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const root='/workspace/issue168-first-independent',uiPort=4391;
await mkdir(root+'/screenshots',{recursive:true});
const provider=await startToolProvider();
const dataRoot=root+'/ui-data',projectsRoot=root+'/ui-projects';
let host=await startTestHost({dataRoot,projectsRoot,uiPort,cwd:root+'/source'});
let preview:any;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const page=await browser.newPage();
const demoServer=createServer(async(_q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});r.end(await readFile(root+'/demo/openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html'));});
await new Promise<void>(r=>demoServer.listen(4392,'127.0.0.1',r));
const json=async(r:any)=>{if(!r.ok)throw new Error(r.status+' '+await r.text());return r.json()};
const evidence:any={candidate:'618786714696a65cdb1b834339efc4d9e4e50766',frozen:'7cc59ea57d16848667d3f743d37c743dfb5650d1',startedAt:new Date().toISOString(),captures:[],api:{},console:[]};
page.on('pageerror',e=>evidence.console.push(String(e)));
async function startPreview(){preview=spawn(process.execPath,['scripts/frontend.mjs','preview','--port='+uiPort],{cwd:root+'/source',env:{...process.env,OPTRACALL_HOST_PORT:String(host.port)},stdio:'pipe'});preview.stdout.on('data',()=>{});preview.stderr.on('data',d=>console.log('preview',String(d)));for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:'+uiPort)).ok)return;}catch{} await new Promise(r=>setTimeout(r,100));}throw Error('preview unavailable');}
async function settings(){await page.setViewportSize({width:1440,height:1000});await page.goto('http://127.0.0.1:'+uiPort);await page.getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'连接配置',exact:true}).click();await page.getByRole('heading',{name:'外派与执行方式',exact:true}).waitFor();}
async function capture(name:string,kind='production-real-host'){
 for(const [w,h] of [[1440,1000],[1024,900],[390,844]])for(const theme of ['light','dark']){
  await page.setViewportSize({width:w,height:h});
  if(kind==='demo') {const current=await page.locator('html').getAttribute('data-theme');if((current??'light')!==theme)await page.locator('[data-act="theme"]').click();}
  else {const current=await page.locator('.app').getAttribute('data-theme');if(current!==theme)await page.getByRole('button',{name:theme==='dark'?'切换为深色':'切换为浅色',exact:true}).click();}
  const area=kind==='demo'?page.locator('main'):page.locator('section.ed-settings');
  if(await area.count())await area.scrollIntoViewIfNeeded();
  await page.screenshot({path:root+'/screenshots/'+name+'-'+w+'-'+theme+'.png',fullPage:true});
  evidence.captures.push({name,kind,width:w,height:h,theme,time:new Date().toISOString(),overflow:await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth})),geometry:await page.evaluate(()=>[...document.querySelectorAll('.ed-settings,.ed-settings-grid,.ed-card,.grid,.card,.sidebar,.settings-layout')].filter(e=>(e as HTMLElement).offsetWidth>0).map(e=>({tag:e.className,rect:e.getBoundingClientRect().toJSON(),display:getComputedStyle(e).display,columns:getComputedStyle(e).gridTemplateColumns,padding:getComputedStyle(e).padding}))),text:await area.innerText()});
 }
 await writeFile(root+'/raw/ui-evidence.json',JSON.stringify(evidence,null,2));
}
try{
 await page.goto('http://127.0.0.1:4392/#setup');
 await page.waitForTimeout(100);await capture('demo-settings','demo');
 await page.goto('http://127.0.0.1:4392/#assets');await capture('demo-assets','demo');
 await startPreview();await settings();evidence.api.unknown=await json(await host.request('/api/external-dispatch/settings'));await capture('settings-unknown');
 await json(await host.request('/api/configuration','PUT',{name:'Independent synthetic',provider:'openai-compatible',baseUrl:provider.baseUrl,model:'synthetic-review',apiKey:'synthetic-review-key'}));
 const {project}=await json(await host.request('/api/projects','POST',{name:'独立复核合成项目'}));
 const {task}=await json(await host.request(`/api/projects/${project.id}/tasks`,'POST',{name:'合成资产观测任务'}));
 const route=`/api/projects/${project.id}/tasks/${task.id}`;
 const mat=await json(await host.request('/api/enterprise-materials','POST',{title:'独立合成依据',body:'SYNTHETIC_EXACT_ENTERPRISE_BODY_168',scope:''}));
 const enabled=await json(await host.request(`/api/enterprise-materials/${mat.material.id}/enable`,'POST',{expectedVersion:mat.material.version}));
 provider.setResponder(({requestNumber})=>requestNumber===1?{calls:[{name:'read_semantic_context',arguments:{action:'read',target:{kind:'enterprise',storeId:enabled.storeId,materialId:mat.material.id,revisionId:enabled.material.activeRevisionId}}}]}:{text:'Synthetic done'});
 const stream=await sessionEvents(host,project.id,task.id);await json(await host.request(route+'/messages','POST',{requestId:randomUUID(),text:'请读取合成依据。'}));await stream.terminal;await stream.close();
 evidence.api.live=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-live-idle');
 await json(await host.request(route+'/simulation-tools','PUT',{enabled:true}));evidence.api.closed=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-closed');
 preview.kill('SIGTERM');await host.close();host=await startTestHost({dataRoot,projectsRoot,uiPort,cwd:root+'/source'});await startPreview();
 evidence.api.historical=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-historical');
 // Reopen same owner without any new model work. Validate historical success is not copied as current usage.
 const reopened=await json(await host.request(route+'/open','POST',{}));evidence.api.reopenedSnapshot=reopened.snapshot;evidence.api.reopenedSettings=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-reopened-zero');
 // Controlled HTTP DTO scenes: production entry/components/styles, deliberately synthetic response only.
 const real=await json(await host.request('/api/external-dispatch/settings'));
 await page.route('**/api/external-dispatch/settings',async r=>r.fulfill({json:{...real,localMcp:{...real.localMcp,lifecycle:'historical',source:'native-history',failure:'local_asset_mcp_unavailable'}}}));await settings();await capture('settings-failure','production-synthetic-dto');
 await page.unroute('**/api/external-dispatch/settings');
 await page.route('**/api/external-dispatch/settings',async r=>r.fulfill({json:{...real,localMcp:{observedAt:real.localMcp.observedAt,projectId:project.id,taskId:task.id,tools:['semantic_context'],lifecycle:'historical',source:'native-history'}}}));await settings();await capture('settings-old-missing-counts','production-synthetic-dto');
 await page.unroute('**/api/external-dispatch/settings');
 evidence.build=JSON.parse(await readFile(root+'/source/dist/optracall-build.json','utf8'));
 evidence.host=host.output();evidence.endedAt=new Date().toISOString();await writeFile(root+'/raw/ui-evidence.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify({api:evidence.api,captures:evidence.captures.length,console:evidence.console},null,2));
}finally{await browser.close();demoServer.close();preview?.kill('SIGTERM');await host.close();await provider.close();}
