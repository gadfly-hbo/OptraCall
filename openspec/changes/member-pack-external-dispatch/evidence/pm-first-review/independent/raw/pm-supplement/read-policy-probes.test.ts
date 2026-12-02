import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import {ExternalWorkStore} from '/workspace/OptraCall-176-first-review/src/host/external-work-store.ts';
import {ExternalDispatch,evaluateWorkMemberPackReadability,type MemberPackDispatchPolicyContext} from '/workspace/OptraCall-176-first-review/src/host/external-dispatch.ts';
const hash=(x:string)=>createHash('sha256').update(x).digest('hex');
async function fixture(){
 const root=await fs.mkdtemp('/workspace/issue176-first-pm/read-fixture-');
 let allowed=true;
 class ControlledStore extends ExternalWorkStore { revokeDuringRead=false; override async getGrant(id:string){const g=await super.getGrant(id);if(this.revokeDuringRead){allowed=false;this.revokeDuringRead=false;}return g;} }
 const store=new ControlledStore({dataRoot:root});await store.init();
 const projectId=randomUUID(),taskId=randomUUID(),enterpriseId=randomUUID(),grantId=randomUUID(),workId=randomUUID();
 const policy:MemberPackDispatchPolicyContext={restricted:true,allowed:true,reason:'eligible',enterpriseId,scopeMode:'deny-detail',permissionDigest:hash('current-project-permission'),grantIds:['project-grant-1'],effectiveValidUntil:null,binding:{connectionId:'synthetic-connection',accountId:'401',revision:1,repositories:['synthetic/work']}};
 const stamp=new Date().toISOString(),until=new Date(Date.now()+3600000).toISOString();
 const grant={grantId,grantVersion:1,projectId,taskId,goal:'SYNTHETIC_OLD_CONFIRMED_GOAL',scope:'Synthetic scope',forbidden:'No real operations',allowedExecutors:['401'],allowedGitHubAccounts:['401'],repository:{stableId:'synthetic/work',visibility:'private' as const},connection:{stableId:'synthetic-connection',accountId:'401'},enterpriseId,enterprise:'Synthetic',protocol:'optracall-work/v2' as const,assetRefs:[],disclosures:[],validFrom:stamp,validUntil:until,resourcePolicy:{maxWorks:5,windowHours:24},createdAt:stamp,memberPackPolicy:{contractVersion:1 as const,enterpriseId,projectId,taskId,scopeMode:'deny-detail' as const,permissionDigest:policy.permissionDigest,grantIds:['project-grant-1'],bindingConnectionId:'synthetic-connection',bindingAccountId:'401',bindingRevision:1}};
 const work={workId,projectId,taskId,revision:1,summary:'SYNTHETIC_CONFIRMED_SUMMARY',deliveryCriteria:'Synthetic criteria',inputs:[],grantId,grantVersion:1,status:'authorized' as const,createdAt:stamp,updatedAt:stamp};
 await store.createGrantWithWork(grant,work);
 const dispatch=new ExternalDispatch({store,profiles:()=>({externalDispatchAllowed:true}),memberPackPolicy:async()=>({...structuredClone(policy),allowed,reason:allowed?'eligible':'external_work_grant_revoked'})});
 return {root,store,dispatch,policy,grant,work,projectId,taskId,isAllowed:()=>allowed};
}
test('positive control: current same-policy work remains readable',async()=>{const f=await fixture();const r=await f.dispatch.summarize(f.projectId,f.taskId);assert.equal(r.works[0]?.summary,'SYNTHETIC_CONFIRMED_SUMMARY');assert.equal(r.works[0]?.contentMasked,false);console.log(JSON.stringify({test:'positive',currentPolicyAllowed:f.isAllowed(),source:'5c0c8d2'}));});
test('AC08: revoke during store I/O must not return content from the captured old policy',async()=>{const f=await fixture();f.store.revokeDuringRead=true;const r=await f.dispatch.summarize(f.projectId,f.taskId);console.log(JSON.stringify({test:'revoke-during-io',currentPolicyAllowed:f.isAllowed(),returned:r.works[0],source:'5c0c8d2'}));assert.equal(f.isAllowed(),false);assert.notEqual(r.works[0]?.summary,'SYNTHETIC_CONFIRMED_SUMMARY','response must re-admit after I/O rather than use stale true');});
test('AC07/AC09: changed task binding must retire previously frozen policy even when the connection revision is unchanged',async()=>{const f=await fixture();const changed={...structuredClone(f.policy),binding:{...f.policy.binding!,repositories:['synthetic/work','synthetic/new-target']}};const r=evaluateWorkMemberPackReadability(f.work,f.grant,changed);console.log(JSON.stringify({test:'binding-selection-changed',before:f.policy.binding,after:changed.binding,result:r,source:'5c0c8d2'}));assert.equal(r.readable,false,'task binding changed but frozen policy has no task-binding identity/revision');});
