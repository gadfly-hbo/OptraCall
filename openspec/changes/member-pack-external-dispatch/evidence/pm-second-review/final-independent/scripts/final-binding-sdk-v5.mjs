// Fixed a26e44d actual SDK binding retirement probe.
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {startToolProvider,providerMessageText} from '/workspace/OptraCall-176-pm-final-independent/tests/fixtures/tool-provider.ts';
import {ExternalWorkStore} from '/workspace/OptraCall-176-pm-final-independent/src/host/external-work-store.ts';
import {renderExternalWorkIssue} from '/workspace/OptraCall-176-pm-final-independent/src/host/external-work-issue.ts';
const root='/workspace/issue176-pm-final-independent/raw/final-binding-sdk-v5';await fs.mkdir(root,{recursive:true});
const f=JSON.parse(await fs.readFile('/workspace/issue176-pm-final-independent/raw/final-binding-product-v3/fixture.json','utf8'));const provider=await startToolProvider();let cookie=f.cookie;const http=[];let phase='propose',authorized,delivery;const calls=[];
const sha=x=>createHash('sha256').update(x).digest('hex');
async function api(route,method='GET',body,expected){const res=await fetch(f.origin+route,{method,headers:{'content-type':'application/json','x-optracall-client':'1',origin:f.origin,...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const text=await res.text();let json;try{json=JSON.parse(text);}catch{json=text;}const set=res.headers.get('set-cookie');if(set?.includes('optracall_op_ctx='))cookie=set.split(';')[0];http.push({route,method,body,status:res.status,json});if(expected&&res.status!==expected)throw Error(`${method} ${route} expected ${expected} got ${res.status}: ${text}`);return json;}
const proposal={summary:'五工具真实SDK独立标题',goal:'SYNTHETIC_OLD_BINDING_TOOL_BODY_176',scope:'只编写通用方法模板',forbidden:'不读取真实业务资料',deliveryCriteria:'交回合成模板并说明限制'};
provider.setResponder(({recentToolResults,availableTools})=>{
 const call=(name,args)=>{calls.push({phase,name,args});return {calls:[{name,arguments:args}]};};
 if(phase==='propose')return recentToolResults.length?{text:'已保存外派建议，等待完整确认。'}:call('external_work_propose',proposal);
 if(phase==='publish'){
  if(!recentToolResults.length)return call('external_work_read',{});
  if(recentToolResults.length===1){const payload=JSON.parse(providerMessageText(recentToolResults[0].content));const w=payload.works?.find(x=>!x.contentMasked&&x.publicationTemplate?.body);if(!w)return {text:'无可发布完整模板：'+providerMessageText(recentToolResults[0].content)};return call('external_work_publish',{workId:w.workId,revision:w.revision,action:'issue-create',body:w.publicationTemplate.body});}
  return {text:'原SDK已执行模板发布，请依据真实回执。'};
 }
 if(phase==='preGlobal'){
  return recentToolResults.length?{text:'当前建议已保存。'}:call('external_work_propose',{summary:'SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176',goal:'SYNTHETIC_BEFORE_GLOBAL_GOAL_176',scope:'当前绑定的合成范围',forbidden:'不访问真实资料',deliveryCriteria:'交回合成模板'});
 }
 if(phase==='postGlobal'){
  return recentToolResults.length?{text:'已核对连接失效后的旧work准入。'}:call('external_work_read',{workId:authorized.work.workId,templateOffset:0});
 }
 if(phase==='postBinding'){
  if(!recentToolResults.length)return call('external_work_read',{workId:authorized.work.workId,templateOffset:0});
  if(recentToolResults.length===1)return call('external_delivery_read',{deliveryId:delivery.deliveryId});
  return {text:'已按绑定新纪元核对旧记录。'};
 }
 if(phase==='review'){
  if(!recentToolResults.length)return call('external_delivery_read',{deliveryId:delivery.deliveryId});
  if(recentToolResults.length===1)return call('external_delivery_review',{workId:authorized.work.workId,deliveryId:delivery.deliveryId,deliveryHash:delivery.manifestHash,decision:'accepted',reason:'LOCAL_ONLY_REVIEW_REASON_176'});
  return {text:'原SDK已完成读取与本地核验并发送固定控制。'};
 }
 return {text:'合成独立检查完成。'};
});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
try{
 const cfg=await api('/api/configuration','PUT',{name:'真实SDK五窄工具合成检查',provider:'openai-compatible',baseUrl:provider.baseUrl,model:'independent-synthetic-five',apiKey:'synthetic-five-176'},200);
 const {task}=await api(`/api/projects/${f.consumer.id}/tasks`,'POST',{name:'五工具及绑定产品操作',configurationId:cfg.configuration.id},201);const route=`/api/projects/${f.consumer.id}/tasks/${task.id}`;
 async function idle(id){let state;for(let i=0;i<300;i++){state=await api(route);if(state.task?.lastRun?.id===id&&['completed','failed','cancelled'].includes(state.task.lastRun.status)&&state.snapshot?.status==='idle')return state;await new Promise(r=>setTimeout(r,150));}throw Error('SDK idle timeout');}
 await api(`/api/projects/${f.consumer.id}`);const id=randomUUID();await api(route+'/messages','POST',{requestId:id,text:'REAL_USER_WORDS_MUST_REMAIN_176 请用external_work_propose自主准备零摘录建议，使用明确标题、目标、范围、禁做和验收。'},202);const first=await idle(id);if(first.task.lastRun.status!=='completed')throw Error('propose native failed '+JSON.stringify(first.task.lastRun));
 await page.goto(`${f.origin}/?view=chat&project=${f.consumer.id}&task=${task.id}`);await page.getByRole('button',{name:'查看外派确认',exact:true}).waitFor();await page.screenshot({path:root+'/unbound-task-390.png',fullPage:true});
 await page.getByRole('button',{name:'查看外派确认',exact:true}).click();await page.locator('[data-testid="ed-host-binding-setup"]').waitFor();await page.screenshot({path:root+'/unbound-drawer-390.png'});await page.getByRole('button',{name:'绑定到本任务（仅 Host 外派）',exact:true}).click();await page.locator('[data-testid="ed-host-binding-controls"]').waitFor();
 await fs.writeFile(root+'/binding-dom.txt',await page.locator('body').innerText());
 // Fill current inputs after binding changes the permission epoch. Draft remains fully user-visible.
 await page.locator('#ed-summary').fill(proposal.summary);await page.locator('#ed-goal').fill(proposal.goal);await page.locator('#ed-scope').fill(proposal.scope);await page.locator('#ed-forbidden').fill(proposal.forbidden);await page.locator('#ed-criteria').fill(proposal.deliveryCriteria);
 const confirm=page.getByRole('button',{name:'确认外派，范围内自主推进',exact:true});await confirm.waitFor();await confirm.waitFor({state:'visible'});
 await page.waitForFunction(()=>!document.querySelector('.ed-drawer-foot .primary-button')?.disabled);
 const pre=page.locator('[data-testid="ed-outbound-preview"]');const uiTitle=(await page.locator('[data-testid="ed-outbound-meta"]').innerText()).split('UTF-8')[0].split('Issue 标题：').at(-1).trim();await fs.writeFile(root+'/ready-drawer-dom.txt',await page.getByRole('dialog').innerText());
 const metrics=await page.evaluate(()=>{const d=document.querySelector('.ed-drawer'),b=document.querySelector('.ed-drawer-body');return {drawer:d.getBoundingClientRect().toJSON(),bodyClientWidth:b.clientWidth,bodyScrollWidth:b.scrollWidth,fields:[...d.querySelectorAll('input,textarea,select,pre')].map(x=>({tag:x.tagName,id:x.id,rect:x.getBoundingClientRect().toJSON(),scrollWidth:x.scrollWidth,clientWidth:x.clientWidth}))};});
 await page.screenshot({path:root+'/ready-drawer-390.png'});await page.locator('.ed-drawer-body').evaluate(e=>e.scrollTop=e.scrollHeight);await page.screenshot({path:root+'/preview-bottom-390.png'});
 const before=await api(route+'/external-dispatch');phase='publish';const response=page.waitForResponse(r=>r.url().endsWith('/external-dispatch/authorize')&&r.request().method()==='POST');await confirm.click();const res=await response;authorized=await res.json();if(res.status()!==201)throw Error('UI authorize failed '+JSON.stringify(authorized));
 for(let i=0;i<200;i++){const s=await api(route+'/external-dispatch');if(s.summary?.works?.[0]?.publications?.some(p=>p.status==='succeeded'))break;await new Promise(r=>setTimeout(r,150));}
 const store=new ExternalWorkStore({dataRoot:'/workspace/issue176-pm-final-independent/raw/final-binding-product-v3/data'});await store.init();const pubs=await store.listPublications(authorized.work.workId);
 const publishTurnState=await api(route);if(publishTurnState.task?.lastRun?.id)await idle(publishTurnState.task.lastRun.id);
 const body=renderExternalWorkIssue(authorized.grant,authorized.work,1,'issue-create');await fs.writeFile(root+'/frozen-body.txt',body);
 // Synthetic delivery seed through the original public Store API; this proves actual Host→Pi consumption/control, not cloud preservation.
 const {claim}=await store.recordClaim({workId:authorized.work.workId,revision:1,principal:'90001',leaseDeadline:new Date(Date.now()+3600000).toISOString()});({delivery}=await store.recordDelivery({workId:authorized.work.workId,revision:1,claimId:claim.claimId,idempotencyKey:'synthetic-five-delivery-'+authorized.work.workId,manifestHash:sha('SYNTHETIC_MANIFEST_176'),facts:{done:['合成方法模板'],notDone:[],failed:[],unknown:['真实模型/平台未验']}}));
 phase='review';const rid=randomUUID();await api(route+'/messages','POST',{requestId:rid,text:'请用external_delivery_read读取准确合成交付并自主核验，通过external_delivery_review保存本地理由与固定控制。'},202);const review=await idle(rid);
 const originalState=await api(route); const originalNative=originalState.snapshot?.sessionFile?await fs.readFile(originalState.snapshot.sessionFile):null;
 const optionsBeforeRebind=await api(route+'/external-dispatch/dispatch-options');const connection=optionsBeforeRebind.availableGithubConnections[0];
 const postBindingStart=provider.requests.length;
 const rebound=await api(route+'/external-dispatch/binding','PUT',{enabled:true,expectedConnectionRevision:connection.revision,scopes:connection.scopes,repositories:[f.repo]},200);
 const afterBinding=await api(route);phase='postBinding';const postId=randomUUID();await api(route+'/messages','POST',{requestId:postId,text:'请在绑定变更后用外派窄工具重新读取准确旧workId与deliveryId，核对当前拒绝事实。'},202);const postState=await idle(postId);
 const postRequests=provider.requests.slice(postBindingStart);const postText=JSON.stringify(postRequests);
 const originalNativeAfter=originalState.snapshot?.sessionFile?await fs.readFile(originalState.snapshot.sessionFile):null;
 const bindingEpoch={beforeRevision:optionsBeforeRebind.memberPackPolicy.bindingSelectionDigest,afterRevision:rebound.memberPackPolicy.bindingSelectionDigest,postNativeOutcome:postState.task.lastRun,postRequestCount:postRequests.length,postContainsOldGoal:postText.includes('SYNTHETIC_OLD_BINDING_TOOL_BODY_176'),postContainsOldSummary:postText.includes(proposal.summary),postContainsLocalReviewReason:postText.includes('LOCAL_ONLY_REVIEW_REASON_176'),postHasExactWorkRead:postRequests.some(r=>r.body.tools?.some(t=>t.function?.name==='external_work_read')),postHasExactDeliveryRead:postRequests.some(r=>r.body.tools?.some(t=>t.function?.name==='external_delivery_read')),postContainsPolicyDenial:/external_work_policy_unverified|member_pack_permission_changed|member_pack_binding_changed/.test(postText),afterBindingOriginalQuestionKept:JSON.stringify(afterBinding.snapshot).includes('REAL_USER_WORDS_MUST_REMAIN_176'),afterBindingSnapshotContainsOldGoal:JSON.stringify(afterBinding.snapshot).includes('SYNTHETIC_OLD_BINDING_TOOL_BODY_176'),originalNativePrefixKept:Boolean(originalNative&&originalNativeAfter?.subarray(0,originalNative.length).equals(originalNative)),originalNativeShaBefore:originalNative?sha(originalNative):null};
 await fs.writeFile(root+'/post-binding-snapshot.json',JSON.stringify(postState,null,2));
 phase='preGlobal';const gid=randomUUID();await api(route+'/messages','POST',{requestId:gid,text:'请在当前有效绑定下准备新的合成建议，以核对全局连接失效后的上下文退役。'},202);const beforeGlobal=await idle(gid);
 // The old work correctly has an unresolved execution slot; use a separate bound no-work Task for the open Drawer UI case, while the original Task remains the context case.
 const {task:globalTask}=await api(`/api/projects/${f.consumer.id}/tasks`,'POST',{name:'全局连接失效打开中草稿独立复核',configurationId:cfg.configuration.id},201);const globalRoute=`/api/projects/${f.consumer.id}/tasks/${globalTask.id}`;
 const globalConnection=(await api(globalRoute+'/external-dispatch/dispatch-options')).availableGithubConnections[0];await api(globalRoute+'/external-dispatch/binding','PUT',{enabled:true,expectedConnectionRevision:globalConnection.revision,scopes:globalConnection.scopes,repositories:[f.repo]},200);
 const globalPrepare=randomUUID();await api(globalRoute+'/messages','POST',{requestId:globalPrepare,text:'请为全局连接失效前的无work新任务准备合成建议。'},202);let globalPrepared;for(let i=0;i<300;i++){globalPrepared=await api(globalRoute);if(globalPrepared.task.lastRun?.id===globalPrepare&&globalPrepared.task.lastRun.status==='completed'&&globalPrepared.snapshot.status==='idle')break;await new Promise(r=>setTimeout(r,100));}if(globalPrepared.task.lastRun?.status!=='completed')throw Error('global fresh Task preparation failed');
 const globalReads=[];page.on('request',r=>{if(r.url().includes('dispatch-options'))globalReads.push(r.url());});await page.goto(`${f.origin}/?view=chat&project=${f.consumer.id}&task=${globalTask.id}`);await page.getByRole('button',{name:'查看外派确认',exact:true}).click();await page.locator('#ed-summary').waitFor();
 const globalDraftBefore={summary:await page.locator('#ed-summary').inputValue(),goal:await page.locator('#ed-goal').inputValue(),optionsReads:globalReads.length};
 const serviceState=await api('/api/service-connections/github/status');await api('/api/service-connections/github/disconnect','POST',{expectedRevision:serviceState.connection.revision},200);
 await page.waitForFunction(()=>document.querySelector('#ed-summary')?.value==='');await page.locator('#ed-goal').waitFor();
 const afterGlobal=await api(route);const globalTaskAfter=await api(globalRoute);const globalOptions=await api(globalRoute+'/external-dispatch/dispatch-options');
 const globalDraftAfter={summary:await page.locator('#ed-summary').inputValue(),goal:await page.locator('#ed-goal').inputValue(),optionsReads:globalReads.length,retiredNotice:await page.locator('[data-testid="ed-draft-retired-notice"]').allTextContents()};
 await page.screenshot({path:root+'/global-invalidated-draft-390.png'});await page.getByRole('button',{name:'取消',exact:true}).click();
 const globalStart=provider.requests.length;phase='postGlobal';const pgid=randomUUID();await api(route+'/messages','POST',{requestId:pgid,text:'请在全局GitHub连接失效后核对准确旧workId，不复活旧上下文。'},202);const postGlobal=await idle(pgid);const globalRequests=provider.requests.slice(globalStart);const globalText=JSON.stringify(globalRequests);
 const globalInvalidation={uiTaskId:globalTask.id,uiTaskAfterSnapshotContainsPreGlobalProposal:JSON.stringify(globalTaskAfter).includes('SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176'),originalCallbackRoute:'/api/service-connections/github/disconnect',beforeHadFreshProposal:JSON.stringify(beforeGlobal.snapshot).includes('SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176'),globalDraftBefore,globalDraftAfter,contextStartAt:globalOptions.memberPackPolicy.contextStartAt,afterSnapshotContainsPreGlobalProposal:JSON.stringify(afterGlobal.snapshot).includes('SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176'),afterSnapshotContainsOldHostGoal:JSON.stringify(afterGlobal.snapshot).includes('SYNTHETIC_OLD_BINDING_TOOL_BODY_176'),afterSnapshotOriginalHumanWordsKept:JSON.stringify(afterGlobal.snapshot).includes('REAL_USER_WORDS_MUST_REMAIN_176'),postProviderContainsPreGlobalProposal:globalText.includes('SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176'),postProviderContainsOldGoal:globalText.includes('SYNTHETIC_OLD_BINDING_TOOL_BODY_176'),postHasExactWorkRead:globalRequests.some(r=>r.body.tools?.some(t=>t.function?.name==='external_work_read')),postContainsPolicyDenial:globalText.includes('external_work_policy_unverified'),postNativeOutcome:postGlobal.task.lastRun};
 await page.goto(`${f.origin}/?view=chat&project=${f.consumer.id}&task=${task.id}`);await page.getByRole('button',{name:'外部协作',exact:true}).click();await page.screenshot({path:root+'/published-reviewed-390.png',fullPage:true});
 const tools=[...new Set(provider.requests.flatMap(r=>r.body.tools?.map(t=>t.function?.name)||[]))];const upstream=JSON.parse(await fs.readFile('/workspace/issue176-pm-final-independent/raw/final-binding-product-v3/upstream.json','utf8'));const writes=upstream.filter(x=>x.rpc.method==='tools/call'&&['issue_write','add_issue_comment'].includes(x.rpc.params?.name));
 const result={candidate:'a26e44dd51f96e6dec1552a2e1935250218e1c9a',synthetic:true,bindingEpoch,globalInvalidation,taskId:task.id,workId:authorized.work.workId,calls,tools:tools.filter(x=>x.startsWith('external_')),personalTools:tools.filter(x=>x.startsWith('service_')),publications:await store.listPublications(authorized.work.workId),reviews:await store.listReviews(authorized.work.workId),uiTitle,publishedTitle:writes.find(x=>x.rpc.params.name==='issue_write'&&x.rpc.params.arguments.body===body)?.rpc.params.arguments.title,titleEqualsUi:writes.some(x=>x.rpc.params.name==='issue_write'&&x.rpc.params.arguments.body===body&&x.rpc.params.arguments.title===uiTitle),publishBodyEqualsFrozen:writes.some(x=>x.rpc.params.name==='issue_write'&&x.rpc.params.arguments.body===body),localReasonFoundInAnyOutbound:JSON.stringify(writes).includes('LOCAL_ONLY_REVIEW_REASON_176'),metrics,pageErrors:errors,providerErrors:provider.errors};
 await fs.writeFile(root+'/observations.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}catch(e){console.error(e);process.exitCode=1;}finally{await fs.writeFile(root+'/http.json',JSON.stringify(http,null,2));await fs.writeFile(root+'/provider-requests.json',JSON.stringify(provider.requests.map(({authorization,...r})=>r),null,2));await browser.close();await provider.close();}
