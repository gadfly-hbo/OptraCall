import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ExternalWorkStore } from '/workspace/OptraCall-review-155/src/host/external-work-store.ts';
import { ExternalDeliveryPreservation } from '/workspace/OptraCall-review-155/src/host/external-delivery.ts';
import { ExternalDispatch } from '/workspace/OptraCall-review-155/src/host/external-dispatch.ts';
import { ExternalPublisher } from '/workspace/OptraCall-review-155/src/host/external-publish.ts';
import { registerWorkTools } from '/workspace/OptraCall-review-155/src/host/external-mcp/work-tools.ts';

const BASE='/workspace/OptraCall/.local/issue155-review/security';
const runRoot=path.join(BASE, `run-${Date.now()}`);
await mkdir(runRoot, {recursive:true});
const hash=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const iso=(ms:number)=>new Date(ms).toISOString();
const START=Date.parse('2026-11-29T12:00:00.000Z');
const results:any[]=[];
async function setup(name:string) {
 const root=path.join(runRoot,name); const clock={now:START};
 const store=new ExternalWorkStore({dataRoot:root, now:()=>clock.now}); await store.init();
 const tools=new Map<string,any>();
 registerWorkTools({registerTool:(n:string,_:unknown,fn:unknown)=>tools.set(n,fn)} as any,{store, now:()=>clock.now});
 const call=(n:string,args:unknown, principal='executor-a')=>tools.get(n)(args,{authInfo:{clientId:principal}});
 return {root,clock,store,call};
}
async function seed(r:any, suffix='1', principals=['executor-a','executor-b'], leaseMs=15*60_000) {
 const grant={grantId:`grant-${suffix}`,grantVersion:1,projectId:`project-${suffix}`,taskId:`task-${suffix}`,goal:'synthetic goal',scope:'synthetic scope',forbidden:'',allowedExecutors:principals,repository:{stableId:'synthetic/repo',visibility:'private'},assetRefs:[],enterprise:'synthetic-enterprise',validFrom:iso(r.clock.now),validUntil:iso(r.clock.now+48*3600_000),resourcePolicy:{maxWorks:1,windowHours:24},autoResumeAllowed:true,createdAt:iso(r.clock.now)};
 const work={workId:`work-${suffix}`,projectId:grant.projectId,taskId:grant.taskId,revision:1,summary:'synthetic work',deliveryCriteria:'synthetic criteria',inputs:[],grantId:grant.grantId,grantVersion:1,status:'authorized',createdAt:iso(r.clock.now),updatedAt:iso(r.clock.now)};
 await r.store.createGrantWithWork(grant,work);
 const p=await r.store.recordPublication({workId:work.workId,revision:1,action:'issue-create',bodyHash:hash('issue')});
 await r.store.transitionPublication(p.operationId,'submitted'); await r.store.transitionPublication(p.operationId,'succeeded',{resultRef:{repositoryId:'synthetic/repo',issueId:'7'}});
 const c=await r.store.recordClaim({workId:work.workId,revision:1,principal:principals[0],leaseDeadline:iso(r.clock.now+leaseMs)});
 return {grant,work,claim:c.claim};
}
const facts=(done='synthetic completion')=>({done:[done],notDone:[],failed:[],unknown:[]});
const plainManifest={files:[{path:'result.txt',bytes:4,sha256:hash('test')}]};
const deliveryArgs=(s:any,key:string)=>({workId:s.work.workId,revision:1,claimId:s.claim.claimId,epoch:s.claim.epoch,idempotencyKey:key,manifest:plainManifest,facts:facts()});

{
 const r=await setup('expired-manifest-delivery');const s=await seed(r);
 r.clock.now+=16*60_000;
 const result=await r.call('work.deliver',deliveryArgs(s,'expired-key'));
 assert.equal(result.isError,undefined); assert.equal(result.structuredContent.late,false);
 const persisted=await r.store.getDelivery(result.structuredContent.deliveryId);
 results.push({case:'expired-manifest-delivery', expected:'deny or isolated late evidence',actual:result.structuredContent,deadline:s.claim.leaseDeadline,now:iso(r.clock.now),persisted});
}
{
 const r=await setup('expired-during-preservation');const s=await seed(r);
 const content=Buffer.from('preserved bytes');
 const preservation=new ExternalDeliveryPreservation({dataRoot:r.root,store:r.store,now:()=>r.clock.now,readGithubBlob:async()=>{r.clock.now+=16*60_000;return {bytes:content,sha256:hash(content)}}});
 const result=await preservation.commit({workId:s.work.workId,revision:1,claimId:s.claim.claimId,epoch:s.claim.epoch,principal:'executor-a',idempotencyKey:'crossed-lease',manifest:{files:[{path:'result.txt',bytes:content.length,sha256:hash(content),blob:{repo:'synthetic/repo',commit:'a'.repeat(40),blobPath:'result.txt'}}]},facts:facts()});
 assert.equal(result.delivery.preservation,'preserved'); assert.equal(result.delivery.late,false);
 assert.equal(await readFile(path.join(r.root,'external-delivery',result.delivery.storage![0].relativePath),'utf8'),content.toString());
 results.push({case:'expired-during-preservation',expected:'no preserved completion after lease expires',actual:result,deadline:s.claim.leaseDeadline,now:iso(r.clock.now)});
}
{
 const r=await setup('cross-owner-idempotency');const a=await seed(r,'a',['executor-a']); const b=await seed(r,'b',['executor-b']);
 const aArgs={...deliveryArgs(a,'shared-client-key'),facts:facts('SYNTHETIC-PRIVATE-A-RESULT')};
 const first=await r.call('work.deliver',aArgs,'executor-a');
 const second=await r.call('work.deliver',deliveryArgs(b,'shared-client-key'),'executor-b');
 assert.equal(second.structuredContent.deliveryId,first.structuredContent.deliveryId);
 assert.equal(second.structuredContent.workId,'work-a');
 assert.deepEqual(second.structuredContent.facts.done,['SYNTHETIC-PRIVATE-A-RESULT']);
 results.push({case:'cross-owner-idempotency',expected:'own scoped receipt or conflict; never another task facts',requestWork:b.work.workId,principal:'executor-b',actual:second.structuredContent});
}
{
 const r=await setup('accepted-work-reclaimed');const s=await seed(r);
 const result=await r.call('work.deliver',deliveryArgs(s,'accepted-key'));
 await r.store.recordReview({workId:s.work.workId,deliveryId:result.structuredContent.deliveryId,decision:'accepted',reason:'synthetic accepted',deliveryHash:result.structuredContent.manifestHash});
 await r.call('work.release',{workId:s.work.workId,claimId:s.claim.claimId,epoch:s.claim.epoch,reason:'finished'});
 const reclaimed=await r.call('work.claim',{workId:s.work.workId,revision:1},'executor-b');
 assert.equal(reclaimed.isError,undefined); assert.equal(reclaimed.structuredContent.principal,'executor-b');
 results.push({case:'accepted-work-reclaimed',expected:'accepted work is not directly claimable',actual:reclaimed.structuredContent});
}
{
 const r=await setup('cancelled-unknown-rate-bypass');
 const dispatch=new ExternalDispatch({store:r.store,profiles:()=>({externalDispatchAllowed:true}),qualifyAssets:()=>new Set(),now:()=>r.clock.now});
 const input={goal:'synthetic goal',scope:'synthetic scope',forbidden:'',allowedExecutors:['executor-a'],repository:{stableId:'synthetic/repo',visibility:'private'},assetRefs:[],enterprise:'synthetic-enterprise',validUntil:iso(START+48*3600_000),summary:'synthetic work',deliveryCriteria:'synthetic criteria'};
 const first=await dispatch.authorize('project-rate','task-rate',input as any);
 const unknown=await r.store.recordPublication({workId:first.work.workId,revision:1,action:'issue-create',bodyHash:hash('lost-response')});
 await r.store.transitionPublication(unknown.operationId,'submitted'); await r.store.transitionPublication(unknown.operationId,'unknown');
 await dispatch.cancelWork(first.work.workId,'synthetic cancel without remote confirmation');
 const second=await dispatch.authorize('project-rate','task-rate',input as any);
 assert.notEqual(second.work.workId,first.work.workId);
 results.push({case:'cancelled-unknown-rate-bypass',expected:'default 1 work/24h and unresolved prior effects prevent new assignment',actual:{firstWork:first.work.workId,secondWork:second.work.workId,policy:second.grant.resourcePolicy,priorAttempt:await r.store.getPublication(unknown.operationId),stopRequests:await r.store.listStopRequests(first.work.workId)}});
}
{
 const r=await setup('publish-expired-grant'); const s=await seed(r);
 // Existing issue anchor allows a new comment operation without needing a second Issue.
 r.clock.now+=49*3600_000; let writes=0;
 const publisher=new ExternalPublisher({store:r.store,now:()=>r.clock.now,transport:{dispatch:async request=>{writes++;return {outcome:'succeeded',repositoryId:request.repositoryId,issueNumber:7}}}});
 const result=await publisher.publish({workId:s.work.workId,revision:1,action:'issue-comment',body:'synthetic after grant expires'});
 assert.equal(writes,1);assert.equal(result.attempt.status,'succeeded');
 results.push({case:'publish-expired-grant',expected:'no new external write after grant expiration',deadline:s.grant.validUntil,now:iso(r.clock.now),actual:result,writes});
}
await writeFile(path.join(BASE,'repro-results.json'),JSON.stringify({candidate:'be15a589b8e099d3073bca3ae88094b22ceed135',runRoot,results},null,2));
for(const r of results)console.log(`${r.case}: REPRODUCED`);
console.log(`evidence=${path.join(BASE,'repro-results.json')}`);
