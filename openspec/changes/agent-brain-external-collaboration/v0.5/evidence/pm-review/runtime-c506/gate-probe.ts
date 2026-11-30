import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ExternalDispatch } from './source/src/host/external-dispatch.ts';
import { ExternalWorkStore } from './source/src/host/external-work-store.ts';
const base=Date.parse('2026-12-01T00:00:00Z'), H=3600000;
let clock=base;
const stamp=()=>new Date(clock).toISOString();
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const facts:any[]=[];
async function setup(label:string) {
 clock=base;
 const root=await mkdtemp(path.join(process.env.TMPDIR!,label+'-'));
 const store=new ExternalWorkStore({dataRoot:root,now:()=>clock});await store.init();
 const dispatch=new ExternalDispatch({store,now:()=>clock,profiles:()=>({externalDispatchAllowed:true}),qualifyAssets:()=>new Set(),enterpriseDirectory:{get:(id:string)=>({id,name:'synthetic enterprise'}),enterpriseIdForProject:()=> 'synthetic-enterprise',associateProject:()=>({})},trustedGithubBinding:async()=>({connectionId:'synthetic-conn',accountId:'101',repositories:['example/synthetic']}),cloudReceiverReady:async()=>({ready:true})});
 const input=()=>({protocol:'optracall-work/v2',goal:'synthetic objective',scope:'synthetic fragment',forbidden:'no real material',allowedExecutors:['101'],allowedGitHubAccounts:['101'],repository:{stableId:'example/synthetic',visibility:'private'},connection:{stableId:'synthetic-conn',accountId:'101'},enterpriseId:'synthetic-enterprise',assetRefs:[],inputs:[],disclosures:[],validUntil:new Date(clock+24*H).toISOString(),summary:'synthetic summary',deliveryCriteria:'synthetic criteria'} as any);
 const {work,grant}=await dispatch.authorize('synthetic-project','synthetic-task',input());
 const pull=async(phase:string,proofStatus='verified',revision=work.revision)=>{await store.recordCloudPull({workId:work.workId,attempt:{roundId:'synthetic-round',status:'succeeded',startedAt:stamp(),finishedAt:stamp(),requests:1},snapshot:{workId:work.workId,roundId:'synthetic-round',startedAt:stamp(),finishedAt:stamp(),pulledAt:stamp(),cloudStateCommit:'a'.repeat(40),cloudSeq:1,cloudAcceptedAt:stamp(),phase,revision,claim:null,proofStatus,deliveries:[],counts:{requests:1,comments:0,events:0,saved:0,duplicates:0}} as any});};
 const pub=async(status:'succeeded'|'unknown')=>{const p=await store.recordPublication({workId:work.workId,revision:work.revision,action:'issue-create',bodyHash:sha('synthetic approved')});await store.transitionPublication(p.operationId,'submitted');await store.transitionPublication(p.operationId,status,status==='succeeded'?{resultRef:{repositoryId:'example/synthetic',issueId:'501'}}:{});return p;};
 return {store,dispatch,work,grant,input,pull,pub};
}
async function code(fn:()=>Promise<any>){try{await fn();return 'ok';}catch(e:any){return e.code??String(e);}}
for(const phase of ['accepted','rejected','expired','cancelled']){
 const f=await setup('verified-'+phase);const p=await f.pub('succeeded');await f.pull(phase);
 const internal=await code(()=>f.dispatch.chooseInternal('synthetic-project','synthetic-task'));assert.equal(internal,'ok');
 const sameWindow=await code(()=>f.dispatch.authorize('synthetic-project','synthetic-task',f.input()));assert.equal(sameWindow,'external_policy_rate_limited');
 clock+=25*H;const next=await f.dispatch.authorize('synthetic-project','synthetic-task',f.input());assert.notEqual(next.grant.grantId,f.grant.grantId);assert.equal((await f.store.listPublications(f.work.workId))[0].operationId,p.operationId);
 facts.push({phase,internal,sameWindow,afterWindow:'new distinct grant',historyRetained:true});
}
for(const [phase,proof,revision]of [['rejected','unproven',1],['rejected','verified',2],['delivered','verified',1]] as const){
 const f=await setup('not-current-terminal');await f.pub('succeeded');await f.pull(phase,proof,revision);clock+=25*H;
 const internal=await code(()=>f.dispatch.chooseInternal('synthetic-project','synthetic-task'));const next=await code(()=>f.dispatch.authorize('synthetic-project','synthetic-task',f.input()));assert.equal(internal,'external_work_active');assert.equal(next,'external_work_active');facts.push({phase,proof,revision,internal,next});
}
{
 const f=await setup('unknown-terminal');await f.pub('unknown');await f.pull('rejected');clock+=25*H;const next=await code(()=>f.dispatch.authorize('synthetic-project','synthetic-task',f.input()));assert.equal(next,'external_work_pending_verification');assert.equal((await f.store.listPublications(f.work.workId))[0].status,'unknown');facts.push({probe:'verified terminal retains UNKNOWN after window',next,historyRetained:true});
}
{
 const f=await setup('local-accept');await f.pub('succeeded');const {claim}=await f.store.recordClaim({workId:f.work.workId,revision:1,principal:'101',leaseDeadline:new Date(clock+H).toISOString()});const {delivery}=await f.store.recordPreservedDelivery({workId:f.work.workId,revision:1,claimId:claim.claimId,epoch:claim.epoch,idempotencyKey:'synthetic',manifestHash:sha('manifest'),preservation:'preserved',storage:[{logicalPath:'r.md',relativePath:'synthetic/r.md',sha256:sha('x'),bytes:1}]});await f.store.recordReview({workId:f.work.workId,deliveryId:delivery.deliveryId,decision:'accepted',reason:'synthetic business judgment',deliveryHash:delivery.manifestHash});clock+=25*H;const internal=await code(()=>f.dispatch.chooseInternal('synthetic-project','synthetic-task'));const next=await code(()=>f.dispatch.authorize('synthetic-project','synthetic-task',f.input()));assert.equal(internal,'external_work_active');assert.equal(next,'external_work_active');facts.push({probe:'local business acceptance has no cloud settlement authority',internal,next});
}
console.log(JSON.stringify({candidate:'c506f9fe1dab3b521c86e78ebd2e5fb181dc8d0c',providerNetworkCalls:0,realMaterials:false,allAssertionsPassed:true,facts},null,2));
