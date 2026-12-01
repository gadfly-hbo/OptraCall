import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import { createHost } from './source/src/host/server.ts';
import { startToolProvider, providerMessageText } from './source/tests/fixtures/tool-provider.ts';
import { readTaskAnalysisDelivery } from './source/src/host/task-analysis-delivery.ts';

const root = '/workspace/issue169-resume-independent/combined-166-review';
const output = path.join(root, 'output'), codeRoot = path.join(root, 'source');
const dataRoot = path.join(root, 'ui-data'), projectsRoot = path.join(root, 'ui-projects');
await fs.mkdir(output, {recursive:true});
const reportName = 'linux-synthetic-original-report.md';
const reportBody = '# Linux 合成原任务报告\n\n本材料仅用于 Issue #169 原生历史与真实产品入口验证，不是 Mac 平台验收或专业结论。\n';
const draft = '未发送的合成原任务草稿：重开和读取失败后应完整保留。';
const provider = await startToolProvider();
provider.setResponder(context => {
  const user = providerMessageText(context.messages.filter(m => m.role === 'user').at(-1)?.content);
  if (context.recentToolResults.length) return {text:'合成原 Agent 已保存准确回执；未创建任何外部工单。'};
  if (user.includes('判断哪些片段适合外派')) return {calls:[{name:'external_work_propose',arguments:{goal:'核对合成原任务的历史读取',scope:'仅检查合成文本，不调用外部账号',forbidden:'不得读取真实业务或发布工单',summary:'Linux 合成建议：继续在本地完成',deliveryCriteria:'原任务历史、草稿、报告保持可定位'}}]};
  if (user.includes('明确结束整理')) return {calls:[{name:'declare_analysis_delivery',arguments:{completion:'organize-partial',format:'chat-summary',summary:'Linux合成原任务完成工程整理，专业正确性未验证。',limitations:['非Mac别名验收，全部材料为合成。'],selfCheck:{performed:true,findings:[]},methodChecks:[],reports:[],save:{filename:reportName,content:reportBody}}}]};
  return {text:'Linux 合成原 Task 回复：历史从原 native 文件读取，未调用真实模型。'};
});
let host, base, browser, page;
const checks = [], captures = [], responses = [], external = [], pageErrors = [];
async function start() {
  host = createHost({cwd:codeRoot,staticUiRoot:path.join(codeRoot,'dist'),dataRoot,projectsRoot,uiPorts:[5199],transportVersion:'independent-169-loopback-synthetic'});
  await host.ready; await new Promise(resolve => host.server.listen(0,'127.0.0.1',resolve));
  base = 'http://127.0.0.1:'+host.server.address().port;
}
async function api(route,method='GET',body) {
  const r=await fetch(base+route,{method,headers:{origin:base,'content-type':'application/json','x-optracall-client':'1'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const v=await r.json(); assert.ok(r.ok,JSON.stringify(v));return v;
}
async function capture(name) {
  await page.screenshot({path:path.join(output,name+'.png'),fullPage:false});
  captures.push({name,viewport:page.viewportSize(),at:new Date().toISOString(),url:page.url()});
  await fs.writeFile(path.join(output,name+'.txt'),await page.locator('body').innerText());
}
async function settled(route) {
  for(let i=0;i<200;i++) { const v=await api(route);if(v.snapshot.status==='idle' && v.task.lastRun?.status==='completed')return v; await new Promise(r=>setTimeout(r,100)); }
  throw Error('synthetic original Task did not settle');
}
try {
  await start();
  await api('/api/configuration','PUT',{name:'Linux 合成原任务模型',provider:'openai-compatible',baseUrl:provider.baseUrl,model:'synthetic-history-ui',apiKey:'synthetic-169-ui-only'});
  const {project}=await api('/api/projects','POST',{name:'Issue169 Linux 合成历史'});
  const {task}=await api('/api/projects/'+project.id+'/tasks','POST',{name:'原 Task · 观察与交付回归'});
  const route='/api/projects/'+project.id+'/tasks/'+task.id;
  const settings=await api('/api/automatic-actions/settings');
  await api('/api/automatic-actions/settings','POST',{operationId:randomUUID(),expectedRevision:settings.revision,nodes:Object.fromEntries(Object.keys(settings.nodes).map(k=>[k,k==='save']))});
  browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
  page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(20000);
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('response',r=>{if(r.url().includes('/events')||r.url().includes(route))responses.push({url:r.url(),status:r.status()});});
  await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='127.0.0.1')return r.continue();external.push(u.origin);return r.abort();});
  const visit=async()=>{await page.goto(base+'/?project='+project.id+'&task='+task.id);await page.getByRole('textbox',{name:'消息',exact:true}).waitFor();};
  await visit();
  const input=()=>page.getByRole('textbox',{name:'消息',exact:true});
  await input().fill('请保留这一段 Linux 合成原 Task 历史。');await input().press('Enter');await settled(route);
  await page.getByText('Linux 合成原 Task 回复：历史从原 native 文件读取，未调用真实模型。',{exact:true}).waitFor();
  const savedDraft=page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().endsWith('/draft')&&r.request().postDataJSON()?.text===draft&&r.ok());
  await input().fill(draft);await savedDraft;
  const beforePrepare=provider.requests.length;
  const prepare=page.getByRole('button',{name:'请原 Agent 准备建议',exact:true});await prepare.waitFor();await prepare.click();await settled(route);
  await page.getByRole('button',{name:'请原 Agent 更新建议',exact:true}).waitFor();
  assert.ok(provider.requests.length>beforePrepare);assert.equal((await api(route)).task.draft,draft);
  checks.push('Real preparation button used original send/SDK tool external_work_propose, kept draft and made zero cloud publications.');
  await capture('01-original-connected-suggestion-1440');
  await input().fill('请明确结束整理这份合成原任务，声明交付并保存报告。');await input().press('Enter');
  const delivered=await settled(route);assert.equal(await fs.readFile(path.join(project.rootPath,'060_reports',reportName),'utf8'),reportBody);
  const native=await fs.readFile(delivered.task.sessionFile,'utf8');const entries=native.trim().split('\n').map(JSON.parse);
  const declaration=entries.find(e=>e.customType==='optracall.analysis-delivery');assert.ok(declaration);
  const exact=await readTaskAnalysisDelivery(delivered.project,delivered.task,declaration.data.requestId);assert.ok(exact);assert.equal(exact.taskId,task.id);
  await api(route+'/draft','PATCH',{text:draft});await visit();
  await page.waitForFunction(()=>document.querySelector('#message-input')?.value?.includes('未发送的合成原任务草稿'));
  await capture('02-delivery-and-original-task-1440');
  await host.close();host=undefined;
  const originalBytes=await fs.readFile(delivered.task.sessionFile),originalReport=await fs.readFile(path.join(project.rootPath,'060_reports',reportName));
  const callsBeforeRestart=provider.requests.length;
  await start();await visit();
  await page.getByRole('button',{name:'请原 Agent 更新建议',exact:true}).waitFor();
  assert.equal(await input().inputValue(),draft);assert.deepEqual(await fs.readFile(delivered.task.sessionFile),originalBytes);assert.equal(provider.requests.length,callsBeforeRestart);
  await capture('03-host-reopened-original-task-1440');
  await page.setViewportSize({width:1024,height:1000});await capture('04-host-reopened-original-task-1024');
  await page.setViewportSize({width:390,height:844});await capture('05-host-reopened-original-task-390');
  await page.setViewportSize({width:1440,height:1000});
  checks.push('Real Host restart re-observed same Task/native/report/proposal/draft without provider replay or changing bytes.');
  await host.close();host=undefined;await fs.appendFile(delivered.task.sessionFile,'synthetic malformed JSON\n');
  await start();await page.goto(base+'/?project='+project.id+'&task='+task.id);await page.waitForTimeout(2500);
  await capture('06-invalid-native-fail-closed-1440');
  const rejected=await fetch(base+route,{headers:{origin:base,'x-optracall-client':'1'}});assert.equal(rejected.status,409);const fault=await rejected.json();assert.equal(fault.code,'session_history_unavailable');
  const possible=page.getByRole('button',{name:/请原 Agent .*建议/});if(await possible.count())assert.equal(await possible.first().isEnabled(),false);
  assert.equal(provider.requests.length,callsBeforeRestart);assert.deepEqual(await fs.readFile(path.join(project.rootPath,'060_reports',reportName)),originalReport);
  await host.close();host=undefined;await fs.writeFile(delivered.task.sessionFile,originalBytes);
  await start();await visit();await page.getByRole('button',{name:'请原 Agent 更新建议',exact:true}).waitFor();
  assert.equal(await input().inputValue(),draft);assert.deepEqual(await fs.readFile(delivered.task.sessionFile),originalBytes);assert.equal(provider.requests.length,callsBeforeRestart);
  await capture('07-exact-native-restored-original-task-1440');
  checks.push('Malformed synthetic original refused by real Task HTTP409; no replay or report loss; restoring only exact test-owned bytes recovered same Task.');
  const result={candidate:'2096e38847e120e0c3cf6fc6be2fcdf73bd0f0c7',scope:'REAL_PRODUCT_HOST_UI_OFFICIAL_SDK_SYNTHETIC_LOOPBACK_PROVIDER_LINUX_NOT_MAC',projectId:project.id,taskId:task.id,nativeFile:delivered.task.sessionFile,nativeSha256:createHash('sha256').update(originalBytes).digest('hex'),reportName,reportSha256:createHash('sha256').update(originalReport).digest('hex'),health:await api('/api/health'),checks,captures,pageErrors,external,providerRequests:provider.requests.length,providerErrors:provider.errors,responses};
  assert.deepEqual(external,[]);assert.deepEqual(provider.errors,[]);
  await fs.writeFile(path.join(output,'ui-results.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({checks,captures:captures.length,providerRequests:provider.requests.length,pageErrors,external}));
} finally {
  await fs.writeFile(path.join(output,'ui-observations.json'),JSON.stringify({captures,pageErrors,external,providerRequests:provider.requests.length,providerErrors:provider.errors,responses},null,2)+'\n');
  if(browser)await browser.close();if(host)await host.close();await provider.close();
}
