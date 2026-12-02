import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { startTestHost } from '/workspace/OptraCall-168-r1-second-review/tests/fixtures/host-process.ts';
import { startToolProvider } from '/workspace/OptraCall-168-r1-second-review/tests/fixtures/tool-provider.ts';
import { sessionEvents } from '/workspace/OptraCall-168-r1-second-review/tests/fixtures/session-events.ts';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const root='/workspace/issue168-r1-second-independent',source='/workspace/OptraCall-168-r1-second-review',port=4471;
await mkdir(root+'/ui/shots',{recursive:true});
const evidence:any={candidate:'ec141eceec0eb4433a479d086fcd3b3e1a8f9297',frozen:'7cc59ea57d16848667d3f743d37c743dfb5650d1',startedAt:new Date().toISOString(),captures:[],api:{},errors:[]};
const provider=await startToolProvider();let host=await startTestHost({dataRoot:root+'/ui/data',projectsRoot:root+'/ui/projects',uiPort:port,cwd:source});let preview:any;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const page=await browser.newPage();
page.on('pageerror',e=>evidence.errors.push(String(e)));
const demo=createServer(async(_q,r)=>{r.writeHead(200,{'content-type':'text/html; charset=utf-8'});r.end(await readFile(root+'/ui/frozen-demo.html'));});await new Promise<void>(r=>demo.listen(4472,'127.0.0.1',r));
async function json(r:any){if(!r.ok)throw Error(r.status+' '+await r.text());return r.json();}
async function startPreview(){preview=spawn(process.execPath,['scripts/frontend.mjs','preview','--port='+port],{cwd:source,env:{...process.env,OPTRACALL_HOST_PORT:String(host.port)},stdio:'pipe'});for(let i=0;i<80;i++){try{if((await fetch('http://127.0.0.1:'+port)).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('preview unavailable');}
async function settings(){await page.setViewportSize({width:1440,height:1000});await page.goto('http://127.0.0.1:'+port);await page.getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'连接配置',exact:true}).click();await page.getByRole('heading',{name:'外派与执行方式',exact:true}).waitFor();}
async function capture(name:string,isDemo=false){for(const[w,h]of[[1440,1000],[1024,900],[390,844]])for(const theme of ['light','dark']){
 await page.setViewportSize({width:w,height:h});
 if(isDemo){if((await page.locator('html').getAttribute('data-theme')??'light')!==theme)await page.locator('[data-act="theme"]').click();}
 else if(await page.locator('.app').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:theme==='dark'?'切换为深色':'切换为浅色',exact:true}).click();
 const area=isDemo?page.locator('main'):page.locator('section.ed-settings');await area.scrollIntoViewIfNeeded();
 const file=name+'-'+w+'-'+theme+'.png';await page.screenshot({path:root+'/ui/shots/'+file,fullPage:true});
 evidence.captures.push({file,width:w,height:h,theme,time:new Date().toISOString(),kind:isDemo?'frozen-demo':'production-real-loopback-host',text:await area.innerText(),geometry:await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth,elements:[...document.querySelectorAll('.ed-settings,.ed-settings-grid,.ed-card,.grid,.card,.sidebar,.settings-layout')].filter(e=>(e as HTMLElement).offsetWidth>0).map(e=>({className:e.className,rect:e.getBoundingClientRect().toJSON(),columns:getComputedStyle(e).gridTemplateColumns,display:getComputedStyle(e).display}))}))});
 }await writeFile(root+'/raw/ui-evidence.json',JSON.stringify(evidence,null,2));}
try{
 await page.goto('http://127.0.0.1:4472/#setup');await capture('demo-setup',true);await page.goto('http://127.0.0.1:4472/#assets');await capture('demo-assets',true);
 await json(await host.request('/api/configuration','PUT',{name:'Independent synthetic only',provider:'openai-compatible',baseUrl:provider.baseUrl,model:'synthetic-168',apiKey:'synthetic-key'}));
 const{project}=await json(await host.request('/api/projects','POST',{name:'R1独立复核合成项目'}));const tasks=[];
 for(let i=0;i<22;i++){const{task}=await json(await host.request(`/api/projects/${project.id}/tasks`,'POST',{name:'零调用合成任务 '+i}));const opened=await json(await host.request(`/api/projects/${project.id}/tasks/${task.id}/open`,'POST',{}));tasks.push({task,opened});}
 evidence.projectId=project.id;evidence.tasks=tasks.map(t=>({id:t.task.id,sessionFile:t.opened.task.sessionFile}));
 await host.close();host=await startTestHost({dataRoot:root+'/ui/data',projectsRoot:root+'/ui/projects',uiPort:port,cwd:source});await startPreview();
 evidence.api.unknown=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-unknown');
 const task=tasks[0].task,route=`/api/projects/${project.id}/tasks/${task.id}`;
 const{material}=await json(await host.request('/api/enterprise-materials','POST',{title:'R1独立精确合成依据',body:'R1_INDEPENDENT_EXACT_ENTERPRISE_BODY',scope:''}));const enabled=await json(await host.request(`/api/enterprise-materials/${material.id}/enable`,'POST',{expectedVersion:material.version}));
 const target={kind:'enterprise',storeId:enabled.storeId,materialId:material.id,revisionId:enabled.material.activeRevisionId};
 provider.setResponder(({requestNumber})=>requestNumber===1?{calls:[{id:'independent-host-read',name:'read_semantic_context',arguments:{action:'read',target}}]}:{text:'Synthetic done'});
 const stream=await sessionEvents(host,project.id,task.id);await json(await host.request(route+'/messages','POST',{requestId:randomUUID(),text:'读取准确合成依据'}));await stream.terminal;await stream.close();
 evidence.api.live=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-live');
 await json(await host.request(route+'/simulation-tools','PUT',{enabled:true}));evidence.api.closed=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-closed');
 preview.kill('SIGTERM');await host.close();host=await startTestHost({dataRoot:root+'/ui/data',projectsRoot:root+'/ui/projects',uiPort:port,cwd:source});await startPreview();
 evidence.api.partial=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-partial');
 const requestsBefore=provider.requests.length;await page.getByRole('button',{name:'刷新状态',exact:true}).click();evidence.refresh={requestsBefore,requestsAfter:provider.requests.length};
 // Preserve malformed-tail Host regression separately after authentic partial state.
 const historyFile=tasks[0].opened.task.sessionFile;const original=await readFile(historyFile);await writeFile(root+'/raw/native-before-corruption.jsonl',original);
 preview.kill('SIGTERM');await host.close();await writeFile(historyFile,Buffer.concat([original,Buffer.from('{"incomplete":')]));
 host=await startTestHost({dataRoot:root+'/ui/data',projectsRoot:root+'/ui/projects',uiPort:port,cwd:source});await startPreview();evidence.api.incomplete=await json(await host.request('/api/external-dispatch/settings'));await settings();await capture('settings-incomplete');
 // This fixture has 22 tasks so incomplete still yields unknown via budget. Isolate the reader probe for the exact one-task null failure.
 await writeFile(historyFile,original);
 evidence.providerRequests=provider.requests;evidence.build=JSON.parse(await readFile(source+'/dist/optracall-build.json','utf8'));evidence.endedAt=new Date().toISOString();await writeFile(root+'/raw/ui-evidence.json',JSON.stringify(evidence,null,2));
 console.log(JSON.stringify({captures:evidence.captures.length,api:Object.fromEntries(Object.entries(evidence.api).map(([k,v]:any)=>[k,v.localMcp])),refresh:evidence.refresh,errors:evidence.errors},null,2));
}finally{await browser.close();demo.close();preview?.kill('SIGTERM');await host.close();await provider.close();}
