import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { startTestHost } from '/workspace/OptraCall-review-155/tests/fixtures/host-process.ts';
import { startToolProvider } from '/workspace/OptraCall-review-155/tests/fixtures/tool-provider.ts';
import { ServiceConnectionStore } from '/workspace/OptraCall-review-155/src/host/service-connection-store.ts';
import { ExternalWorkStore } from '/workspace/OptraCall-review-155/src/host/external-work-store.ts';
import { ExternalDeliveryPreservation } from '/workspace/OptraCall-review-155/src/host/external-delivery.ts';
import { resumeRequestId } from '/workspace/OptraCall-review-155/src/host/external-resume.ts';
const out = '/workspace/OptraCall/.local/issue155-review/runtime';
const runRoot = path.join(out, `product-${Date.now()}`), dataRoot = path.join(runRoot, 'host'), projectsRoot = path.join(runRoot, 'projects');
const sha = s => createHash('sha256').update(s).digest('hex');
await mkdir(runRoot, { recursive: true });
const connectionStore = new ServiceConnectionStore({dataRoot});
await connectionStore.init();
const tools = [
  {name:'issue_read',semanticName:'read_issue',scope:'read',action:'read',write:false,requiresConfirmation:false,inputSchema:{type:'object',properties:{owner:{type:'string'},repo:{type:'string'}},required:['owner','repo'],additionalProperties:false}},
  {name:'issue_write',semanticName:'issue_write',scope:'collaborate',action:'collaborate',write:true,requiresConfirmation:false,inputSchema:{type:'object',properties:{owner:{type:'string'},repo:{type:'string'},title:{type:'string'},body:{type:'string'}},required:['owner','repo','title','body'],additionalProperties:false}},
];
const conn = await connectionStore.saveConfiguration('github',{scopes:['read','collaborate'],repositories:['owner/repo'],credentials:{accessToken:'synthetic-review-only-local-not-network'}},0);
await connectionStore.verifyConnection('github',{accountId:'42',accountLabel:'synthetic local review account',scopes:['read','collaborate'],repositories:conn.repositories,tools},conn.revision);
const provider = await startToolProvider();
let host;
const result = {candidate:'be15a589b8e099d3073bca3ae88094b22ceed135',node:process.version,runRoot,evidenceBoundary:'Local real Host and official Pi against synthetic loopback provider. GitHub connection verification fixture only; no outbound GitHub requests, no real account, no deployment. White-box delivery seed isolates missing product notifications.'};
async function request(route, method='GET', body, expected=200) {
 const res=await host.request(route,method,body); const text=await res.text();
 assert.equal(res.status,expected,`${method} ${route}: ${text}`); return JSON.parse(text);
}
async function waitTask(route, expectedId) {
 const deadline=Date.now()+15000;
 while(Date.now()<deadline) { const state=await request(route); if(state.task.lastRun?.id===expectedId && ['completed','cancelled','failed'].includes(state.task.lastRun.status)) return state; await delay(25); }
 throw Error('task completion timeout');
}
try {
 host=await startTestHost({dataRoot,projectsRoot});
 await mkdir(path.join(dataRoot,'pi'),{recursive:true});
 await writeFile(path.join(dataRoot,'pi/settings.json'),JSON.stringify({retry:{enabled:false}}));
 result.settings=await request('/api/external-dispatch/settings');
 result.endpointChecks=[];
 for(const url of ['/mcp','/.well-known/oauth-protected-resource','/.well-known/oauth-authorization-server']) {
  const response=await host.request(url); result.endpointChecks.push({path:url,status:response.status,body:await response.text()});
 }
 await request('/api/configuration','PUT',{name:'Issue155 independent synthetic provider',provider:'openai-compatible',baseUrl:provider.baseUrl,model:'synthetic-runtime-review',apiKey:'synthetic-runtime-review-only'});
 const {project}=await request('/api/projects','POST',{name:'Issue155 independent runtime'},201);
 const {task:a}=await request(`/api/projects/${project.id}/tasks`,'POST',{name:'Original Task A'},201);
 const {task:b}=await request(`/api/projects/${project.id}/tasks`,'POST',{name:'Unrelated Task B'},201);
 const route=`/api/projects/${project.id}/tasks/${a.id}`;
 const otherRoute=`/api/projects/${project.id}/tasks/${b.id}`;
 await request(`${route}/service-connections/github`,'PUT',{enabled:true,scopes:['read','collaborate'],repositories:['owner/repo'],expectedConnectionRevision:1});
 provider.setResponder(()=>({text:'Synthetic local original Task response; external work remains unreviewed.'}));
 const initialId=randomUUID();
 await request(`${route}/messages`,'POST',{requestId:initialId,text:'Synthetic task: prepare to review a delegated report in this original Task.'},202);
 const before=await waitTask(route,initialId);
 result.original={projectId:project.id,taskId:a.id,requestId:initialId,sessionFile:before.task.sessionFile,status:before.task.lastRun.status};
 result.agentTools=provider.requests[0].body.tools.map(x=>x.function?.name).filter(Boolean);
 result.externalAgentTools=result.agentTools.filter(x=>/external|dispatch|delivery.*read|external.*review/.test(x));
 assert(result.agentTools.includes('service_github_issue_write'));
 assert.equal(result.externalAgentTools.length,0);
 const grantInput={goal:'Synthetic report review',scope:'One synthetic text file',forbidden:'No external business action',allowedExecutors:['synthetic-executor'],repository:{stableId:'owner/repo',visibility:'private'},assetRefs:[],enterprise:'synthetic-enterprise',validUntil:new Date(Date.now()+3600000).toISOString(),summary:'Summarize synthetic evidence',deliveryCriteria:'Read report and list limits',autoResumeAllowed:true};
 const granted=await request(`${route}/external-dispatch/authorize`,'POST',grantInput,201);
 result.authorize={status:201,workId:granted.work.workId,coreMcpDespiteUnavailable:true};
 // Authorized product state; seed only remote facts through public ledger APIs, as author Host tests do.
 const store=new ExternalWorkStore({dataRoot}); await store.init();
 const workId=granted.work.workId;
 const pub=await store.recordPublication({workId,revision:1,action:'issue-create',bodyHash:sha('synthetic fixed publication')});
 await store.transitionPublication(pub.operationId,'submitted');
 await store.transitionPublication(pub.operationId,'succeeded',{resultRef:{repositoryId:'owner/repo',issueId:'42'}});
 const {claim}=await store.recordClaim({workId,revision:1,principal:'synthetic-executor',leaseDeadline:new Date(Date.now()+600000).toISOString()});
 const pres=new ExternalDeliveryPreservation({store,dataRoot});
 const content=Buffer.from('Synthetic preserved delivery. No real business data.\n');
 const upload=await pres.beginFile({workId,claimId:claim.claimId,epoch:claim.epoch,principal:'synthetic-executor',logicalPath:'synthetic-report.md',totalBytes:content.length,sha256:sha(content)});
 await pres.writeChunk({workId,claimId:claim.claimId,epoch:claim.epoch,principal:'synthetic-executor',uploadId:upload.uploadId,offset:0,sha256:sha(content),bytesBase64:content.toString('base64')});
 const preserved=await pres.commit({workId,revision:1,claimId:claim.claimId,epoch:claim.epoch,principal:'synthetic-executor',idempotencyKey:'synthetic-product-review-delivery',manifest:{files:[{path:'synthetic-report.md',sha256:sha(content),bytes:content.length,uploadId:upload.uploadId}]},facts:{done:['synthetic report'],notDone:[],failed:[],unknown:['business truth unverified']}});
 await store.recordInboxEvent({eventKey:'independent-review-live-delivery',projectId:project.id,taskId:a.id,workId,deliveryId:preserved.delivery.deliveryId});
 const expectedResumeId=resumeRequestId(workId,1,preserved.delivery.deliveryId);
 const beforeCount=provider.requests.length;
 await delay(750);
 const live=await request(route);
 result.liveDelivery={preservation:preserved.delivery.preservation,expectedResumeId,lastRunId:live.task.lastRun.id,providerCalls:provider.requests.length-beforeCount,resumeReceipts:(await store.listResumeReceipts(project.id,a.id)).length};
 assert.equal(result.liveDelivery.providerCalls,0);
 assert.equal(result.liveDelivery.resumeReceipts,0);
 await request(`${route}/external-dispatch/pause-resume`,'POST',{reason:'independent local review'});
 await request(`${route}/external-dispatch/resume-resume`,'POST',{});
 await delay(500);
 result.afterExplicitResume={providerCalls:provider.requests.length-beforeCount,resumeReceipts:(await store.listResumeReceipts(project.id,a.id)).length,pause:await store.getResumePause(project.id,a.id)};
 assert.equal(result.afterExplicitResume.pause,null);
 assert.equal(result.afterExplicitResume.providerCalls,0);
 // Startup-only scan does dispatch the original native session after a restart.
 await host.close(); host=await startTestHost({dataRoot,projectsRoot});
 const resumed=await waitTask(route,expectedResumeId);
 const ledger=new ExternalWorkStore({dataRoot}); await ledger.init();
 const entries=(await readFile(resumed.task.sessionFile,'utf8')).trim().split('\n').map(x=>JSON.parse(x));
 const started=entries.find(x=>x.customType==='optracall.run' && x.data?.requestId===expectedResumeId && ['started',undefined].includes(x.data.phase));
 result.startupResume={status:resumed.task.lastRun.status,sameSessionFile:before.task.sessionFile===resumed.task.sessionFile,providedContext:started?.data.providedContext.external,userQuoteEligible:started?.data.providedContext.userQuoteEligible,receipt:(await ledger.listResumeReceipts(project.id,a.id))[0],reviews:(await ledger.listReviews(workId)).length};
 assert.equal(result.startupResume.sameSessionFile,true);
 assert.equal(result.startupResume.userQuoteEligible,false);
 assert.equal(result.startupResume.reviews,0);
 const cancel=await request(`${otherRoute}/external-dispatch/works/${workId}/cancel`,'POST',{reason:'cross-owner local reproduction'});
 result.crossOwnerCancel={urlTask:b.id,workOwnerTask:cancel.work.taskId,workId,status:cancel.work.status,stopStatus:cancel.stopRequest.status};
 assert.notEqual(b.id,cancel.work.taskId);
 assert.equal(cancel.work.status,'cancelled');
 result.outcome='Confirmed product assembly gaps and cross-owner cancellation; positive startup resume path works with seeded facts, but no Agent review port is available.';
 console.log(JSON.stringify(result,null,2));
 await writeFile(path.join(out,'product-chain.json'),JSON.stringify(result,null,2)+'\n');
} finally { if(host) await host.close().catch(()=>{}); await provider.close(); }
