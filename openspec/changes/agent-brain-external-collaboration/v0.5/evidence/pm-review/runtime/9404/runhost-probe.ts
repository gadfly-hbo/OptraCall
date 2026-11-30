import assert from 'node:assert/strict';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
import { startTestHost } from '/workspace/OptraCall/.local/issue155-v05-fix/independent-runtime-1098159/source-9404/tests/fixtures/host-process.ts';
import { startToolProvider,providerMessageText } from '/workspace/OptraCall/.local/issue155-v05-fix/independent-runtime-1098159/source-9404/tests/fixtures/tool-provider.ts';
import { ExternalWorkStore } from '/workspace/OptraCall/.local/issue155-v05-fix/independent-runtime-1098159/source-9404/src/host/external-work-store.ts';
import { approvedTaskSkills } from '/workspace/OptraCall/.local/issue155-v05-fix/independent-runtime-1098159/source-9404/src/host/task-assignment.ts';
const root='/workspace/OptraCall/.local/issue155-v05-fix/independent-runtime-1098159/recheck-9404';
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const sleep=(n:number)=>new Promise(r=>setTimeout(r,n));
const facts:any[]=[];
let host:any,provider:any;
async function json(route:string,method='GET',body?:any,status=200){const r=await host.request(route,method,body);const text=await r.text();assert.equal(r.status,status,`${route} ${text}`);return JSON.parse(text);}
async function done(route:string,id:string){for(let i=0;i<1000;i++){const r=await host.request(route);if(r.status===409){await sleep(20);continue;}const s=await r.json();if(s.task.lastRun?.id===id&&s.task.lastRun.status!=='running'&&s.snapshot.status==='idle')return s;await sleep(20);}throw Error('timeout '+id);}
async function turn(route:string,text:string){const id=randomUUID();await json(route+'/messages','POST',{requestId:id,text},202);return done(route,id);}
try {
 await mkdir(root+'/probe-host',{recursive:true});
 provider=await startToolProvider();
 host=await startTestHost({dataRoot:root+'/probe-host/data',projectsRoot:root+'/probe-host/projects',uiPort:4197});
 const {configuration}=await json('/api/configuration','PUT',{name:'Runtime independent synthetic',provider:'openai-compatible',baseUrl:provider.baseUrl,model:'synthetic-independent',apiKey:'synthetic-' + randomUUID()});
 const {project}=await json('/api/projects','POST',{name:'Independent runtime fixture'},201);
 const {task}=await json(`/api/projects/${project.id}/tasks`,'POST',{name:'Original analysis',assignment:{type:'analysis',skill:{...approvedTaskSkills.analysis}}},201);
 const route=`/api/projects/${project.id}/tasks/${task.id}`;
 const distinctive='INDEPENDENT_RUNTIME_ENTERPRISE_5B72';
 const material=await json('/api/enterprise-materials','POST',{title:'Independent fixture body',body:distinctive+' 按准确原修订核对；没有自动外发授权。',scope:''},201);
 const enabled=await json(`/api/enterprise-materials/${material.material.id}/enable`,'POST',{expectedVersion:material.material.version});
 const target={kind:'enterprise',storeId:enabled.storeId,materialId:material.material.id,revisionId:enabled.material.activeRevisionId};
 let n=0;
 const plan=[{name:'read_semantic_context',arguments:{action:'read',target}},{name:'read_task_skill',arguments:{file:'references/method.md'}},{name:'write_report',arguments:{filename:'independent-internal.md',content:'# 合成复核\n'+distinctive+'\n保留UNKNOWN，不自动披露。'}}];
 provider.setResponder(()=>plan[n]?{calls:[plan[n++]]}:{text:'INTERNAL_SAVED'});
 let state=await turn(route,'在原Task按需要读取准确条款和Skill参考，保存合成报告。');
 assert.equal(state.task.lastRun.status,'completed');
 const caps=state.snapshot.capabilities.localAssetMcp;
 assert.equal(caps.clientCalls,2);assert.equal(caps.serverHandlerCalls,2);
 assert.ok(JSON.stringify(provider.requests).includes(distinctive));
 assert.ok((await readFile(path.join(project.rootPath,'060_reports/independent-internal.md'),'utf8')).includes(distinctive));
 const originalNative=state.task.sessionFile;
 facts.push({probe:'normal-runHost-local-MCP-original-Store-Skill-report',status:'PASS',caps,taskId:task.id,originalNative,configuration:configuration.id});
 const ledger=new ExternalWorkStore({dataRoot:root+'/probe-host/data'});await ledger.init();

 const proposal={goal:'PROPOSAL_GOAL_5E31',scope:'只做当前原Task的固定片段',forbidden:'不新增披露、不改业务',summary:'合成提案',deliveryCriteria:'交回准确原文和未知',disclosureRefs:[]};
 n=0;provider.setResponder(()=>n++===0?{calls:[{name:'external_work_propose',arguments:proposal}]}:{text:'PROPOSAL_ONLY_PENDING_USER'});
 state=await turn(route,'自主准备本Task外派建议供人编辑，尚未授权。');
 const nativeProposal=(await readFile(state.task.sessionFile,'utf8')).trim().split('\n').map(x=>JSON.parse(x)).find(x=>x.message?.toolName==='external_work_propose'&&!x.message.isError);
 assert.ok(nativeProposal);assert.equal(JSON.parse(providerMessageText(nativeProposal.message.content)).proposal.goal,proposal.goal);
 assert.equal((await ledger.listWorks()).length,0);assert.equal((await ledger.listGrants({projectId:project.id})).length,0);
 facts.push({probe:'runHost-original-native-local-proposal-no-grant-no-work-no-publish',status:'PASS',nativeProposal,works:await ledger.listWorks(),grants:await ledger.listGrants({projectId:project.id})});
 const skillHttp=[];for(const suffix of ['', '?file=references%2Fmethod.md','?file=..%2FAGENTS.md','?file=%2Fetc%2Fpasswd','?offset=-1','?offset=NaN']) {const r=await host.request(route+'/local-assets/skill'+suffix);skillHttp.push({suffix,status:r.status,body:await r.text()});}
 const {task:other}=await json(`/api/projects/${project.id}/tasks`,'POST',{name:'Other without Skill'},201);
 const noSkill=await host.request(`/api/projects/${project.id}/tasks/${other.id}/local-assets/skill`);skillHttp.push({owner:'other-no-skill',status:noSkill.status,body:await noSkill.text()});
 await writeFile(root+'/skill-http-facts.json',JSON.stringify(skillHttp,null,2));
 const now=Date.now(),stamp=new Date(now).toISOString();
 const grantId=randomUUID(),workId=randomUUID(),deliveryId='independent-delivery-'+randomUUID();
 await ledger.createGrantWithWork({grantId,grantVersion:1,projectId:project.id,taskId:task.id,goal:'OLD_GOAL_ONLY',scope:'合成固定片段',forbidden:'不改生产',allowedExecutors:['1001'],repository:{stableId:'synthetic/repo',visibility:'private'},assetRefs:[],enterprise:'合成企业',validFrom:new Date(now-10000).toISOString(),validUntil:new Date(now+3600000).toISOString(),resourcePolicy:{maxWorks:1,windowHours:24},autoResumeAllowed:false,protocol:'optracall-work/v2',enterpriseId:'synthetic-enterprise',connection:{stableId:'conn',accountId:'1001'},allowedGitHubAccounts:['1001'],disclosures:[],createdAt:stamp},{workId,projectId:project.id,taskId:task.id,revision:1,summary:'OLD_GOAL_ONLY',deliveryCriteria:'真实读正文后自行判断并保存',inputs:[],grantId,grantVersion:1,status:'authorized',createdAt:stamp,updatedAt:stamp});
 const good='ORIGINAL_FIXED_DELIVERY_BYTES_7C93';
 const rel='d/independent/report.md';const file=path.join(root,'probe-host/data/external-delivery',rel);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,good);
 const {delivery}=await ledger.recordDelivery({deliveryId,workId,revision:1,claimId:'cloud-claim-1',idempotencyKey:'independent-delivery-request',manifestHash:sha('independent-manifest'),preservation:'preserved',storage:[{logicalPath:'report.md',relativePath:rel,sha256:sha(good),bytes:Buffer.byteLength(good),mediaType:'text/markdown'}],facts:{done:['合成完成'],notDone:[],failed:[],unknown:[]},assetsUsed:[],late:false,createdAt:stamp,body:{commentId:73,text:'BODY_UNIQUE_'+('ABCD'.repeat(2500)),sha256:sha('BODY_UNIQUE_'+('ABCD'.repeat(2500)))},cloud:{stateCommit:'a'.repeat(40),seq:1,acceptedAt:stamp,commentCreatedAt:stamp,inputCommentId:73}});
 await ledger.recordInboxEvent({eventKey:'independent-event',projectId:project.id,taskId:task.id,workId,deliveryId});
 // Start on the same original native and exercise body continuation, file bytes, review, original report tool.
 n=0;const deliveryPlan=[{name:'external_delivery_read',arguments:{deliveryId}},{name:'external_delivery_read',arguments:{deliveryId,bodyOffset:8000}},{name:'external_delivery_read',arguments:{deliveryId,logicalPath:'report.md'}},{name:'external_delivery_review',arguments:{workId,deliveryId,deliveryHash:delivery.manifestHash,decision:'accepted',reason:'合成Provider真实看过工具结果后按固定标准接受'}},{name:'write_report',arguments:{filename:'independent-external-reviewed.md',content:'# 合成核验成果\n'+good+'\nUNKNOWN仍保留。'}}];
 const start=provider.requests.length;
 provider.setResponder(()=>deliveryPlan[n]?{calls:[deliveryPlan[n++]]}:{text:'EXTERNAL_REVIEWED_SAVED'});
 const manual=await json(route+'/external-dispatch/resume-resume','POST',{});
 assert.equal(manual.resume.dispatched,1);const receipt=(await ledger.listResumeReceipts(project.id,task.id))[0];state=await done(route,receipt.requestId);
 assert.equal(state.task.sessionFile,originalNative);
 assert.equal(state.task.lastRun.status,'completed');
 assert.ok((await readFile(path.join(project.rootPath,'060_reports/independent-external-reviewed.md'),'utf8')).includes(good));
 const entries=(await readFile(originalNative,'utf8')).trim().split('\n').map(x=>JSON.parse(x));
 const marker=entries.find(x=>x.customType==='optracall.run'&&x.data.requestId===receipt.requestId&&x.data.phase==='started');
 assert.equal(marker.data.providedContext.userQuoteEligible,false);
 facts.push({probe:'same-native-body-continuation-file-review-original-report',status:'PASS',manual,native:state.task.sessionFile,providerCalls:provider.requests.length-start,receipt});

 const deliveryHttp=[];for(const targetRoute of [route,`/api/projects/${project.id}/tasks/${other.id}`]){for(const query of ['logicalPath=report.md','logicalPath=..%2Fsecret','logicalPath=report.md&offset=-1','logicalPath=report.md&offset=NaN']){const r=await host.request(targetRoute+'/external-dispatch/deliveries/'+deliveryId+'/file?'+query);deliveryHttp.push({route:targetRoute,query,status:r.status,body:await r.text()});}}
 await writeFile(root+'/delivery-http-facts.json',JSON.stringify(deliveryHttp,null,2));
 // Corrupt an already preserved file in this isolated root, then call the registered read tool.
 const changed='CORRUPTED_BYTES_DIFFERENT_FROM_FIXED_HASH_418D';await writeFile(file,changed);
 n=0;provider.setResponder(()=>n++===0?{calls:[{name:'external_delivery_read',arguments:{deliveryId,logicalPath:'report.md'}}]}:{text:'AFTER_CORRUPTION'});
 const tamperStart=provider.requests.length;state=await turn(route,'只读回此前交付的准确固定文件。');
 const tamperMessages=provider.requests.slice(tamperStart).flatMap((r:any)=>r.body.messages??[]).filter((m:any)=>m.role==='tool');
 const actualText=tamperMessages.map((m:any)=>providerMessageText(m.content)).join('\n');
 const mismatch=actualText.includes(changed)&&actualText.includes(sha(good));
 facts.push({probe:'preserved-file-changed-after-save',status:mismatch?'FAIL':'PASS',typedMismatchRefusal:actualText.includes('external_delivery_preserved_bytes_mismatch'),expectedHash:sha(good),actualHash:sha(changed),returnedCorruptTextWithOldHash:mismatch,toolResults:tamperMessages});
 const badHttp=await host.request(route+'/external-dispatch/deliveries/'+deliveryId+'/file?logicalPath=report.md');await writeFile(root+'/delivery-http-after-tamper.json',JSON.stringify({status:badHttp.status,body:await badHttp.text()},null,2));
 await writeFile(root+'/runhost-provider-requests.json',JSON.stringify(provider.requests,null,2));
 await writeFile(root+'/runhost-facts.json',JSON.stringify(facts,null,2));
 console.log(JSON.stringify(facts,null,2));
} finally {if(host){await writeFile(root+'/runhost-output.json',JSON.stringify(host.output(),null,2));await host.close();}if(provider)await provider.close();}
