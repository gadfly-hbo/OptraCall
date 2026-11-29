import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createHost } from '/workspace/OptraCall-review-155-r2/src/host/server.ts';
import { startTestHost } from '/workspace/OptraCall-review-155-r2/tests/fixtures/host-process.ts';
import { startToolProvider, providerMessageText } from '/workspace/OptraCall-review-155-r2/tests/fixtures/tool-provider.ts';
import { ExternalWorkStore } from '/workspace/OptraCall-review-155-r2/src/host/external-work-store.ts';
import { EnterpriseScopeStore } from '/workspace/OptraCall-review-155-r2/src/host/enterprise-scope-store.ts';
import { EnterpriseMaterialsStore } from '/workspace/OptraCall-review-155-r2/src/host/enterprise-materials-store.ts';
import { Agent, fetch as undiciFetch } from '/workspace/OptraCall-review-155-r2/node_modules/undici/index.js';
import { Client } from '/workspace/OptraCall-review-155-r2/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StreamableHTTPClientTransport } from '/workspace/OptraCall-review-155-r2/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
const root='/workspace/OptraCall/.local/issue155-review-2/runtime';
const runRoot=path.join(root,`chain-${Date.now()}`),dataRoot=path.join(runRoot,'host'),projectsRoot=path.join(runRoot,'projects');
await mkdir(path.join(dataRoot,'pi'),{recursive:true});
await writeFile(path.join(dataRoot,'pi/settings.json'),JSON.stringify({retry:{enabled:false}}));
const sha=s=>createHash('sha256').update(s).digest('hex');
const result={candidate:'2f6907bd0becb7d72ad52187259f051c2e1875a3',node:process.version,runRoot,boundary:'Real createHost + official Pi + local synthetic provider. GitHub HTTP/MCP connector mapped to loopback synthetic vendor. Standard MCP client uses actual TLS/OAuth and original EnterpriseMaterialsStore. No real account/external network. Constructor configuration is deliberately injected here; separate CLI check records missing product setup.'};
const originalFetch=globalThis.fetch;
const PAT='synthetic-independent-r2-pat',MGMT='synthetic-independent-r2-management',EXEC='independent-r2-executor';
const repository='synthetic-owner/independent-r2';
const outbound=[];
const schema={type:'object',additionalProperties:false,properties:{owner:{type:'string'},repo:{type:'string'},title:{type:'string'},body:{type:'string'}},required:['owner','repo','title','body']};
const vendor=createServer(async(req,res)=>{
 try{
  const parts=[];for await(const p of req)parts.push(Buffer.from(p));
  const rpc=parts.length?JSON.parse(Buffer.concat(parts).toString()):{};
  const target=req.headers['x-original-url'];
  const json=v=>res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(v));
  const rpcResult=v=>res.writeHead(200,{'content-type':'application/json','mcp-session-id':'independent-r2-github'}).end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result:v}));
  assert.equal(req.headers.authorization,`Bearer ${PAT}`);
  if(target==='https://api.github.com/user')return json({id:9876,login:'synthetic-r2-account'});
  if(target===`https://api.github.com/repos/${repository}`)return json({id:4567,full_name:repository,private:true,visibility:'private'});
  if(req.method==='DELETE')return res.writeHead(204).end();
  if(rpc.method==='initialize')return rpcResult({protocolVersion:'2025-11-25',serverInfo:{name:'independent-synthetic-github',version:'1'},capabilities:{tools:{}}});
  if(rpc.method?.startsWith('notifications/'))return res.writeHead(202).end();
  if(rpc.method==='tools/list')return rpcResult({tools:[{name:'get_file_contents',description:'synthetic read',inputSchema:{type:'object',properties:{owner:{type:'string'},repo:{type:'string'},path:{type:'string'}},required:['owner','repo','path'],additionalProperties:false}},{name:'issue_write',description:'synthetic issue create',inputSchema:schema},{name:'add_issue_comment',description:'synthetic comment',inputSchema:{...schema,properties:{owner:{type:'string'},repo:{type:'string'},issueNumber:{type:'number'},body:{type:'string'}},required:['owner','repo','issueNumber','body']}}]});
  if(rpc.method==='tools/call'){
   outbound.push({tool:rpc.params.name,args:rpc.params.arguments});
   return rpcResult({content:[{type:'text',text:'Synthetic remote receipt'}],structuredContent:{number:911,html_url:`https://github.invalid/${repository}/issues/911`}});
  }
  res.writeHead(400).end('unexpected loopback RPC');
 }catch(e){res.writeHead(500).end(String(e));}
});
await new Promise(r=>vendor.listen(0,'127.0.0.1',r));
const vendorPort=vendor.address().port;
globalThis.fetch=async(input,init)=>{
 const url=new URL(input instanceof Request?input.url:String(input));
 if(['127.0.0.1','localhost','[::1]'].includes(url.hostname))return originalFetch(input,init);
 if(['https://api.githubcopilot.com/mcp/','https://api.github.com/user',`https://api.github.com/repos/${repository}`].includes(url.href)){
  const headers=new Headers(init?.headers);headers.set('x-original-url',url.href);
  return originalFetch(`http://127.0.0.1:${vendorPort}/vendor`,{...init,headers});
 }
 throw Error(`External network prohibited in independent fixture: ${url.origin}`);
};
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-keyout',path.join(runRoot,'key.pem'),'-out',path.join(runRoot,'cert.pem'),'-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1,DNS:localhost'],{stdio:'ignore'});
const tls={key:await readFile(path.join(runRoot,'key.pem'),'utf8'),cert:await readFile(path.join(runRoot,'cert.pem'),'utf8')};
const provider=await startToolProvider();
const dispatcher=new Agent({connect:{rejectUnauthorized:false}});
const tlsFetch=(url,init)=>undiciFetch(url,{...init,dispatcher});
let host,client,cli;
const toolTrace=[]; let expectedWork,expectedDelivery,deliveryHash,relativeStorage;
let kickoffStep=0,deliveryStep=0,mcpOrigin;
provider.setResponder(context=>{
 const users=context.messages.filter(m=>m.role==='user');const text=providerMessageText(users.at(-1)?.content);
 toolTrace.push({userKind:text.includes('【Host 外派授权确认】')?'kickoff':text.includes('【Host 交付续接记录')?'delivery':'ordinary',recent:context.recentToolResults.map(m=>({toolCallId:m.tool_call_id,text:providerMessageText(m.content).slice(0,3000)})),availableTools:context.availableTools});
 if(text.includes('【Host 外派授权确认】')){
  if(kickoffStep++===0)return {calls:[{name:'external_work_read',arguments:{}}]};
  if(kickoffStep===2){const workId=/workId ([a-f0-9-]{36})/.exec(text)?.[1];assert.equal(workId,expectedWork);return {calls:[{name:'external_work_publish',arguments:{workId,revision:1,action:'issue-create',body:`work ${workId}; original goal synthetic; scope read allowed definition; forbidden no business action; accept exact text and limits; MCP ${mcpOrigin}/mcp; grant reference in original ledger.`}}]};}
  return {text:'Synthetic original Agent published within grant; awaiting generic executor.'};
 }
 if(text.includes('【Host 交付续接记录')){
  const referenceLine=text.split('\n').find(line=>line.startsWith('{"kind":"external-delivery-ref"'));assert.ok(referenceLine);const savedReference=JSON.parse(referenceLine);expectedDelivery=savedReference.deliveryId;deliveryHash=savedReference.deliveryHash;relativeStorage=savedReference.storage[0];
  if(deliveryStep++===0)return {calls:[{name:'external_delivery_read',arguments:{deliveryId:expectedDelivery}}]};
  if(deliveryStep===2)return {calls:[{name:'read',arguments:{path:relativeStorage}}]};
  if(deliveryStep===3)return {calls:[{name:'external_delivery_review',arguments:{workId:expectedWork,deliveryId:expectedDelivery,deliveryHash,decision:'needs-supplement',reason:'Independent synthetic reviewer: provided delivery tool returned metadata only and the supplied preserved-file reference is not readable by the original Task file tool; cannot verify report content.'}}]};
  if(deliveryStep===4)return {calls:[{name:'write_report',arguments:{filename:'independent-r2-review.md',content:`# Synthetic original Agent review\nExternal delivery ${expectedDelivery} (${deliveryHash}) needs supplement. Original file body was unavailable through supplied tools. No business conclusion accepted.\n`}}]};
  return {text:'Synthetic review/save plumbing exercised; body verification remains unproved.'};
 }
 return {text:'Independent ordinary Task synthetic response.'};
});
const until=async(fn,label,ms=25000)=>{const end=Date.now()+ms;while(Date.now()<end){const v=await fn();if(v)return v;await delay(30);}throw Error(`timeout ${label}`);};
try{
 host=createHost({cwd:'/workspace/OptraCall-review-155-r2',uiPorts:[4183],transportVersion:'independent-r2-constructor',dataRoot,projectsRoot,externalMcp:{tls,signingKey:'synthetic-independent-signing-key',managementApprovalToken:MGMT,clients:[{clientId:EXEC,redirectUris:['https://executor.invalid/cb'],scopes:['mcp']}],port:0},externalInbox:{transport:{read:async r=>({events:[],nextAfterEventKey:r.afterEventKey})},pollIntervalMs:1000},externalMaintenance:{stagingCleanupIntervalMs:1000}});
 await host.ready;await new Promise(r=>host.server.listen(0,'127.0.0.1',r));mcpOrigin=(await host.externalMcp.ready).origin;
 const base=`http://127.0.0.1:${host.server.address().port}`;
 const request=async(route,method='GET',body,status=200)=>{const r=await originalFetch(base+route,{method,headers:{'content-type':'application/json','x-optracall-client':'1',origin:'http://127.0.0.1:4183'},...(body===undefined?{}:{body:JSON.stringify(body)})});const t=await r.text();assert.equal(r.status,status,`${route}: ${t}`);return JSON.parse(t);};
 await request('/api/configuration','PUT',{name:'Independent synthetic provider',provider:'openai-compatible',baseUrl:provider.baseUrl,model:'synthetic-independent-r2',apiKey:'synthetic-independent-provider-only'});
 const saved=await request('/api/service-connections/github','PUT',{expectedRevision:0,config:{scopes:['read','collaborate'],repositories:[repository]},credentials:{accessToken:PAT}});
 const verified=await request('/api/service-connections/github/verify','POST',{expectedRevision:saved.connection.revision});
 const {project}=await request('/api/projects','POST',{name:'Independent original project'},201);
 const {task}=await request(`/api/projects/${project.id}/tasks`,'POST',{name:'Original task'},201);
 const {task:other}=await request(`/api/projects/${project.id}/tasks`,'POST',{name:'Unrelated task'},201);
 const route=`/api/projects/${project.id}/tasks/${task.id}`,dispatch=`${route}/external-dispatch`;
 await request(`${route}/service-connections/github`,'PUT',{enabled:true,scopes:['read','collaborate'],expectedConnectionRevision:verified.connection.revision});
 const initialId=randomUUID();await request(`${route}/messages`,'POST',{requestId:initialId,text:'Synthetic original Task before external delegation.'},202);
 const initial=await until(async()=>{const s=await request(route);return s.task.lastRun?.id===initialId&&s.task.lastRun.status==='completed'?s:undefined;},'initial native');
 const scopes=new EnterpriseScopeStore(dataRoot);const ent=scopes.create({name:'Independent synthetic enterprise'});scopes.associateProject(project.id,ent.id);
 const materials=new EnterpriseMaterialsStore(dataRoot);const originalBody='ORIGINAL_ASSET_R2_SENTINEL: synthetic valid customer means registered account with store relationship.';
 const material=await materials.create({title:'Synthetic exact definition',body:originalBody});await materials.enable(material.material.id,material.material.version);scopes.associateAsset('enterprise',material.material.id,ent.id);
 const index=await materials.referenceIndex({readOnly:true});const row=index.materials.find(x=>x.materialId===material.material.id),revision=row.revisions.find(x=>x.revisionId===row.activeRevisionId);
 const ref={authority:'enterprise',id:row.materialId,version:revision.revisionId,hash:revision.bodySha256};
 const authorized=await request(`${dispatch}/authorize`,'POST',{goal:'Check synthetic definition',scope:'One exact enterprise definition and synthetic report',forbidden:'No business action',allowedExecutors:[EXEC],repository:{stableId:repository,visibility:'private'},assetRefs:[ref],enterprise:ent.id,validUntil:new Date(Date.now()+3600000).toISOString(),summary:'Synthetic external fragment',deliveryCriteria:'Return exact report body and explicit limits',autoResumeAllowed:true},201);expectedWork=authorized.work.workId;
 const ledger=new ExternalWorkStore({dataRoot});await ledger.init();
 const publication=await until(async()=>{const p=await ledger.listPublications(expectedWork);return p.find(x=>x.status==='succeeded');},'original Pi actual publication');
 await until(async()=>{const s=await request(route);return s.task.lastRun?.status==='completed'?s:undefined;},'kickoff complete');
 result.kickoff={publication,outbound:outbound.map(x=>({tool:x.tool,bodyContainsWorkId:x.args.body?.includes(expectedWork)})),exactlyOneIssueCreate:outbound.filter(x=>x.tool==='issue_write').length===1,originalSessionFile:initial.task.sessionFile};
 const verifier='iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii2';const challenge=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))).toString('base64url');
 const auth=new URL(`${mcpOrigin}/authorize`);for(const[k,v]of Object.entries({client_id:EXEC,redirect_uri:'https://executor.invalid/cb',response_type:'code',code_challenge:challenge,code_challenge_method:'S256'}))auth.searchParams.set(k,v);
 const pending=await(await tlsFetch(auth)).json();const approval=await(await tlsFetch(`${mcpOrigin}/approve`,{method:'POST',headers:{'content-type':'application/json','x-optracall-management-token':MGMT},body:JSON.stringify({pendingId:pending.pending_id,operatorId:'synthetic-operator'})})).json();
 const token=await(await tlsFetch(`${mcpOrigin}/token`,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:EXEC,code:approval.code,code_verifier:verifier,redirect_uri:'https://executor.invalid/cb',resource:`${mcpOrigin}/mcp`}).toString()})).json();assert.ok(token.access_token);
 client=new Client({name:'independent-r2-standard-client',version:'1'});await client.connect(new StreamableHTTPClientTransport(new URL(`${mcpOrigin}/mcp`),{requestInit:{headers:{authorization:`Bearer ${token.access_token}`}},fetch:tlsFetch}));
 const tool=async(name,args)=>{const r=await client.callTool({name,arguments:args});assert.equal(r.isError,undefined,`${name}: ${JSON.stringify(r.content)}`);return r.structuredContent;};
 const claim=await tool('work.claim',{workId:expectedWork});const identity={workId:expectedWork,claimId:claim.claimId,epoch:claim.epoch};
 const read=await tool('asset.read',{...identity,ref});assert.equal(read.text,originalBody);assert.equal(read.sha256,ref.hash);result.originalAsset={exactBodyMatched:true,sha256:read.sha256,source:read.source};
 const content=Buffer.from('REPORT_BYTES_ONLY_R2_SENTINEL\n'+'synthetic report line; no business data\n'.repeat(17000));
 const opened=await tool('delivery.begin',{...identity,fileName:'synthetic-large-report.md',totalBytes:content.length,sha256:sha(content)});
 let chunkCount=0;for(let offset=0;offset<content.length;offset+=opened.chunkBytes){const bytes=content.subarray(offset,offset+opened.chunkBytes);await tool('delivery.upload-chunk',{...identity,uploadId:opened.uploadId,offset,sha256:sha(bytes),bytesBase64:bytes.toString('base64')});chunkCount++;}
 const committed=await tool('delivery.commit',{...identity,revision:1,idempotencyKey:'independent-delivery-r2',manifest:{files:[{path:'synthetic-large-report.md',sha256:sha(content),bytes:content.length,uploadId:opened.uploadId}]},facts:{done:['synthetic external file generated'],notDone:[],failed:[],unknown:['business truth unverified']},assetsUsed:[ref]});
 expectedDelivery=committed.deliveryId;deliveryHash=committed.manifestHash;relativeStorage=committed.storage[0].relativePath;
 assert.equal(committed.preservation,'preserved');assert.equal(committed.inboxRecorded,true);
 result.delivery={bytes:content.length,chunkCount,preservation:committed.preservation,inboxRecorded:committed.inboxRecorded,storageReference:relativeStorage,physicalBytesMatch:sha(await readFile(path.join(dataRoot,'external-delivery',relativeStorage)))===sha(content)};
 const completed=await until(async()=>{const s=await request(route);const receipts=await ledger.listResumeReceipts(project.id,task.id);return receipts.some(x=>x.status==='settled')&&s.task.lastRun?.status==='completed'?s:undefined;},'live same native review and settled',35000);
 await request(`${dispatch}/pause-resume`,'POST',{reason:'independent pause after observed live settlement'});
 const resumed=await request(`${dispatch}/resume-resume`,'POST',{});result.explicitResumeAfterSettlement=resumed.resume;
 const allNative=await readFile(completed.task.sessionFile,'utf8');
 const lines=allNative.trim().split('\n').map(x=>JSON.parse(x));
 const started=lines.find(x=>x.customType==='optracall.run'&&x.data?.providedContext?.external?.deliveryId===expectedDelivery&&(x.data.phase==='started'||x.data.phase===undefined));
 const reviews=await ledger.listReviews(expectedWork);
 result.liveResume={sameNativeFile:completed.task.sessionFile===initial.task.sessionFile,context:started?.data.providedContext.external,userQuoteEligible:started?.data.providedContext.userQuoteEligible,receipts:await ledger.listResumeReceipts(project.id,task.id),reviews,workRevision:(await ledger.getWork(expectedWork)).revision};
 const deliveryRequests=toolTrace.filter(x=>x.userKind==='delivery');
 result.deliveryToolEvidence={allFourToolsAvailable:['external_work_read','external_work_publish','external_delivery_read','external_delivery_review'].every(x=>toolTrace.some(e=>e.availableTools.includes(x))),actualFileBodyInProviderMessages:JSON.stringify(provider.requests.map(x=>x.body.messages)).includes('REPORT_BYTES_ONLY_R2_SENTINEL'),readResult:deliveryRequests.flatMap(x=>x.recent).find(x=>/ENOENT|no such file/i.test(x.text)),reviewSource:'actual Pi external_delivery_review needs-supplement, not store.recordReview',savedReportNative:allNative.includes('independent-r2-review.md')};
 assert.equal(result.deliveryToolEvidence.actualFileBodyInProviderMessages,false);
 assert.ok(result.deliveryToolEvidence.readResult,'normal native read of the provided storage reference must show the missing path');
 assert.equal(reviews[0]?.decision,'needs-supplement');assert.equal(result.liveResume.workRevision,2);assert.equal(result.liveResume.userQuoteEligible,false);
 const foreignResp=await originalFetch(`${base}/api/projects/${project.id}/tasks/${other.id}/external-dispatch/works/${expectedWork}/cancel`,{method:'POST',headers:{'content-type':'application/json','x-optracall-client':'1',origin:'http://127.0.0.1:4183'},body:JSON.stringify({reason:'independent foreign cancel'})});
 result.crossOwnerCancel={status:foreignResp.status,body:await foreignResp.json(),workStatus:(await ledger.getWork(expectedWork)).status};assert.equal(foreignResp.status,404);assert.equal(result.crossOwnerCancel.workStatus,'authorized');
 result.outbound=outbound.map(x=>({tool:x.tool,owner:x.args.owner,repo:x.args.repo,issueNumber:x.args.issueNumber,body:x.args.body}));
 await client.close();client=undefined;await host.close();host=undefined;
 let mcpClosed=false;try{await tlsFetch(`${mcpOrigin}/.well-known/oauth-protected-resource`,{signal:AbortSignal.timeout(1500)});}catch{mcpClosed=true;}result.close={mcpNoLongerAcceptsConnections:mcpClosed};
 // Separately use the actual supported process entry: no constructor options are injected.
 cli=await startTestHost({dataRoot:path.join(runRoot,'cli-host'),projectsRoot:path.join(runRoot,'cli-projects'),cwd:'/workspace/OptraCall-review-155-r2'});
 result.actualCliSettings=await(await cli.request('/api/external-dispatch/settings')).json();
 result.actualCliMcpStatus=(await cli.request('/mcp')).status;
 await cli.close();cli=undefined;
 result.outcome='Partial constructor-injected chain works: authorization -> Pi publication -> standard OAuth/TLS MCP original asset read -> chunked actual bytes -> live automatic-resume -> Pi needs-supplement/revision/comment/report + settled. Report bytes are inaccessible through the provided Task delivery-read/reference, CLI setup remains absent, and official MCP instance method is overwritten.';
 await writeFile(path.join(root,'independent-chain.json'),JSON.stringify(result,null,2)+'\n');await writeFile(path.join(root,'tool-trace.json'),JSON.stringify(toolTrace,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}catch(error){result.fixtureFailure=String(error);result.providerErrors=provider.errors;await writeFile(path.join(root,'independent-chain-partial.json'),JSON.stringify(result,null,2)+'\n');throw error;}finally{if(client)await client.close().catch(()=>{});if(cli)await cli.close().catch(()=>{});if(host)await host.close().catch(()=>{});await provider.close();globalThis.fetch=originalFetch;vendor.closeAllConnections();await new Promise(r=>vendor.close(r));await dispatcher.close();}
