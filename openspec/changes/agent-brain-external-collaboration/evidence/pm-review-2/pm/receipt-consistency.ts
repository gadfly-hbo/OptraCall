import { ExternalWorkStore } from '/workspace/OptraCall-review-155-r2/src/host/external-work-store.ts';
import { createAssetIntersection } from '/workspace/OptraCall-review-155-r2/src/host/external-mcp/intersection.ts';
import { mkdtemp,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const at=Date.parse('2026-11-29T12:00:00Z'),stamp=(n:number)=>new Date(n).toISOString();
const asset={authority:'sap-metric',id:'synthetic-metric',version:'v1',hash:sha('synthetic-reference')};
const root=await mkdtemp('/workspace/OptraCall/.local/issue155-review-2/pm/consistency-data-');
const store=new ExternalWorkStore({dataRoot:root,now:()=>at});await store.init();
await store.createGrantWithWork({grantId:'g',grantVersion:1,projectId:'p',taskId:'t',goal:'synthetic result',scope:'synthetic only',forbidden:'',allowedExecutors:['registered-client'],repository:{stableId:'synthetic/private',visibility:'private'},assetRefs:[asset],enterprise:'synthetic',validFrom:stamp(at),validUntil:stamp(at+3600000),resourcePolicy:{maxWorks:1,windowHours:24},autoResumeAllowed:true,createdAt:stamp(at)},{workId:'w',projectId:'p',taskId:'t',revision:1,summary:'synthetic',deliveryCriteria:'synthetic',inputs:[],grantId:'g',grantVersion:1,status:'authorized',createdAt:stamp(at),updatedAt:stamp(at)});
async function claim(revision:number){const a=await store.recordPublication({workId:'w',revision,action:revision===1?'issue-create':'issue-comment',bodyHash:sha('publication'+revision)});await store.transitionPublication(a.operationId,'submitted',{expectedStatus:'prepared'});await store.transitionPublication(a.operationId,'succeeded',{expectedStatus:'submitted',resultRef:{repositoryId:'synthetic/private',issueId:'1'}});return (await store.recordClaim({workId:'w',revision,principal:'registered-client',leaseDeadline:stamp(at+900000)})).claim;}
const c1=await claim(1),facts=(s:string)=>({done:[s],notDone:[],failed:[],unknown:[]});
const first=await store.recordDelivery({workId:'w',revision:1,claimId:c1.claimId,idempotencyKey:'stable-request',manifestHash:sha('same-manifest'),facts:facts('revision-one-result')});
let changedFacts:any;try{changedFacts=await store.recordDelivery({workId:'w',revision:1,claimId:c1.claimId,idempotencyKey:'stable-request',manifestHash:sha('same-manifest'),facts:facts('changed-result')});}catch(e){changedFacts={code:(e as any).code};}
await store.recordReview({workId:'w',deliveryId:first.delivery.deliveryId,decision:'accepted',reason:'synthetic accepted state',deliveryHash:first.delivery.manifestHash});
const intersection=createAssetIntersection({store,now:()=>at,qualify:async()=>({ok:true})});
const afterAccepted=await intersection.authorize({principal:'registered-client',workId:'w',claimId:c1.claimId,epoch:c1.epoch,ref:asset});
await afterAccepted.recheck();
const acceptedReadAuthorization={acceptedReview:true,newReadAuthorized:true,claimStatus:afterAccepted.claim.status,ref:afterAccepted.ref};
await store.releaseClaim({workId:'w',revision:1,claimId:c1.claimId,epoch:c1.epoch,reason:'synthetic-supplement'});
await store.mutate(state=>{state.works[0]!.revision=2;});
const c2=await claim(2);let newRevision:any;try{newRevision=await store.recordDelivery({workId:'w',revision:2,claimId:c2.claimId,idempotencyKey:'stable-request',manifestHash:sha('same-manifest'),facts:facts('revision-two-result')});}catch(e){newRevision={code:(e as any).code};}
const result={candidate:'2f6907bd0becb7d72ad52187259f051c2e1875a3',scope:'actual store API, synthetic valid same-owner context, no HTTP/network',first,changedFacts,newRevision,acceptedReadAuthorization};
await writeFile('/workspace/OptraCall/.local/issue155-review-2/pm/receipt-consistency.json',JSON.stringify(result,null,2)+'\n');
assert.equal(changedFacts.idempotent,true);assert.equal(changedFacts.delivery.facts.done[0],'revision-one-result');assert.equal(newRevision.idempotent,true);assert.equal(newRevision.delivery.revision,1);
console.log('Confirmed: changed facts/revision-2 return revision-1 receipt; original active claim still authorizes a new asset read after accepted review. Defect observation, not product PASS.');
