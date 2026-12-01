import test from 'node:test';
import assert from 'node:assert/strict';
import {readGithubHostEvidence} from '../../src/host/github-host-read.ts';
import {ServiceConnectionError} from '../../src/host/service-connection-types.ts';
import {createGithubCloudReadAdapter} from '../../src/host/cloud-work-receiver/connector-read.ts';
import {mapRejection} from '../../src/host/external-cloud-pull.ts';
const canonical='4b825dc642cb6eb9a060e54bf8d69288fbee4904';
for(const [status,code] of [[404,'service_evidence_missing'],[401,'service_oauth_expired'],[403,'service_scope_missing'],[429,'service_request_failed'],[500,'service_request_failed']] as const)test(`independent actual evidence producer HTTP${status} → ${code}`,async()=>{
 const transport=async(request:any)=>await readGithubHostEvidence({request,token:'synthetic-independent',fetchImpl:async()=>new Response('sensitive_upstream_text_not_public',{status})});
 await assert.rejects(transport({repositoryId:'synthetic-team/cloud-fixture',method:'tree',sha:canonical}),(e:unknown)=>e instanceof ServiceConnectionError&&e.code===code);
 const adapter=createGithubCloudReadAdapter('synthetic-team/cloud-fixture',async request=>{try{return await transport(request)}catch(e){if(e instanceof ServiceConnectionError)throw mapRejection(e.code);throw e}});
 if(status===404)assert.deepEqual(await adapter.readTree(canonical),[]);else await assert.rejects(adapter.readTree(canonical));
 await assert.rejects(adapter.readTree('f'.repeat(40)));
});
for(const [name,response] of [['malformed',()=>new Response('{bad')],['truncated',()=>Response.json({tree:[],truncated:true})],['unknown-shape',()=>Response.json({value:[]})]] as const)test(`independent canonical tree ${name} never becomes empty authority`,async()=>{
 const adapter=createGithubCloudReadAdapter('synthetic-team/cloud-fixture',async request=>{try{return await readGithubHostEvidence({request,token:'synthetic-independent',fetchImpl:async()=>response()})}catch(e){if(e instanceof ServiceConnectionError)throw mapRejection(e.code);throw e}});await assert.rejects(adapter.readTree(canonical));
});
test('independent unknown plain Error bearing a missing code is not typed absence',async()=>{const adapter=createGithubCloudReadAdapter('synthetic-team/cloud-fixture',async()=>{throw Object.assign(new Error('untrusted message'),{code:'cloud_evidence_missing',status:404})});await assert.rejects(adapter.readTree(canonical));});
