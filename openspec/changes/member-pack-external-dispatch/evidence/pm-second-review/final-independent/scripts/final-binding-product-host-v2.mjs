// Independent synthetic fixture. Real Host + product build + original SDK transports.
// No external network: only GitHub MCP/REST is mapped to this loopback fixture.
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createHost} from '/workspace/OptraCall-176-pm-final-independent/src/host/server.ts';
import {ServiceConnectionStore} from '/workspace/OptraCall-176-pm-final-independent/src/host/service-connection-store.ts';
import {catalogServiceTools} from '/workspace/OptraCall-176-pm-final-independent/src/host/service-connection-mcp.ts';
const root='/workspace/issue176-pm-final-independent/raw/final-binding-product-v2';await fs.mkdir(root,{recursive:true});
const dataRoot=path.join(root,'data'),projectsRoot=path.join(root,'projects');
const repo='synthetic-org/independent-review';const nativeFetch=globalThis.fetch;const rpcLog=[];const httpLog=[];
const tools=[{name:'search_repositories',inputSchema:{type:'object',properties:{query:{type:'string'}},required:['query'],additionalProperties:false}},{name:'issue_write',inputSchema:{type:'object',properties:{method:{type:'string'},owner:{type:'string'},repo:{type:'string'},title:{type:'string'},body:{type:'string'}},required:['owner','repo','method'],additionalProperties:true}},{name:'add_issue_comment',inputSchema:{type:'object',properties:{owner:{type:'string'},repo:{type:'string'},issue_number:{type:'integer'},body:{type:'string'}},required:['owner','repo','issue_number','body'],additionalProperties:false}}];
let nextIssue=801;let nextComment=2001;
const upstream=createServer(async(req,res)=>{try{let s='';for await(const c of req)s+=c;const rpc=s?JSON.parse(s):{};rpcLog.push({at:new Date().toISOString(),method:req.method,endpoint:req.headers['x-original-url'],rpc});await fs.writeFile(path.join(root,'upstream.json'),JSON.stringify(rpcLog,null,2));const result=v=>res.writeHead(200,{'content-type':'application/json','mcp-session-id':'independent-synthetic'}).end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result:v}));
if(req.method==='DELETE')return res.writeHead(204).end();
if(rpc.method==='initialize')return result({protocolVersion:'2025-11-25',serverInfo:{name:'independent-synthetic',version:'1'},capabilities:{tools:{}}});
if(rpc.method==='server/discover')return result({resultType:'complete',supportedVersions:['2026-07-28'],capabilities:{tools:{}},_meta:{'io.modelcontextprotocol/serverInfo':{name:'independent-synthetic',version:'1'}}});
if(rpc.method?.startsWith('notifications/'))return res.writeHead(202).end();
if(rpc.method==='tools/list')return result({tools});
if(rpc.method==='tools/call'){const {name,arguments:args}=rpc.params;
if(name==='search_repositories')return result({content:[{type:'text',text:JSON.stringify({items:[{full_name:repo,private:true}]})}],structuredContent:{items:[{full_name:repo,private:true}]}});
if(name==='issue_write'){const number=nextIssue++;return result({content:[{type:'text',text:'synthetic issue'}],structuredContent:{number,url:`https://github.com/${repo}/issues/${number}`}});}
if(name==='add_issue_comment'){const id=nextComment++;return result({content:[{type:'text',text:'synthetic comment'}],structuredContent:{id,url:`https://github.com/${repo}/issues/${args.issue_number}#issuecomment-${id}`}});}
}res.writeHead(404).end('Synthetic fixture: route not implemented');}catch(e){res.writeHead(500).end(String(e));}});await new Promise(r=>upstream.listen(0,'127.0.0.1',r));
globalThis.fetch=async(input,init)=>{const url=new URL(input instanceof Request?input.url:String(input));if(['127.0.0.1','localhost','[::1]'].includes(url.hostname))return nativeFetch(input,init);if(url.href==='https://api.githubcopilot.com/mcp/'){const headers=new Headers(init?.headers);headers.set('x-original-url',url.href);return nativeFetch(`http://127.0.0.1:${upstream.address().port}/fixture`,{...init,headers});}throw new Error('Independent fixture blocks outbound '+url.origin);};
const serviceStore=new ServiceConnectionStore({dataRoot});await serviceStore.init();const configured=await serviceStore.saveConfiguration('github',{scopes:['read','collaborate'],repositories:[repo],credentials:{accessToken:'SYNTHETIC-NOT-A-REAL-TOKEN'}});
const verified=await serviceStore.verifyConnection('github',{accountId:'90001',accountLabel:'independent synthetic bot',scopes:['read','collaborate'],repositories:[repo],tools:catalogServiceTools({service:'github',scopes:['read','collaborate']},tools)},configured.revision);
const host=createHost({cwd:'/workspace/OptraCall-176-pm-final-independent',uiPorts:[41079],transportVersion:'independent-synthetic-review',dataRoot,projectsRoot,staticUiRoot:'/workspace/OptraCall-176-pm-final-independent/dist',memberPackExternalDispatchEnabled:true,externalCloudReceiverConfigured:true,externalCloudReceiverReady:async()=>({ready:true,configured:true}),resolveOperator:()=>({operatorId:'independent-review-operator',displayName:'合成审核权责人',verified:true})});
await host.ready;await new Promise(r=>host.server.listen(41079,'127.0.0.1',r));const origin='http://127.0.0.1:41079';let cookie='';
async function api(route,method='GET',body,expected){const res=await nativeFetch(origin+route,{method,headers:{'content-type':'application/json','x-optracall-client':'1',origin,...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const text=await res.text();let json;try{json=JSON.parse(text);}catch{json=text;}const set=res.headers.get('set-cookie');if(set?.includes('optracall_op_ctx='))cookie=set.split(';')[0];httpLog.push({route,method,body,status:res.status,json});await fs.writeFile(path.join(root,'bootstrap-http.json'),JSON.stringify(httpLog,null,2));if(expected&&res.status!==expected)throw Error(`${method} ${route} ${res.status}: ${text}`);return json;}
await api('/api/configuration','PUT',{name:'合成无模型审核',provider:'openai-compatible',baseUrl:'http://127.0.0.1:1/v1',model:'independent-synthetic',apiKey:'SYNTHETIC-UNUSED-MODEL-KEY'},200);
const enterprise=await api('/api/studio/enterprises','POST',{requestId:randomUUID(),name:'独立审核合成企业'},201);
async function project(name){const {project}=await api('/api/projects','POST',{name},201);await api('/api/studio/enterprise-associations','POST',{requestId:randomUUID(),kind:'project',entityId:project.id,enterpriseId:enterprise.id},200);return project;}
const owner=await project('合成原权责建设项目');const consumer=await project('合成会员包消费项目');const {task}=await api(`/api/projects/${consumer.id}/tasks`,'POST',{name:'零摘录外派独立审核'},201);
await api(`/api/projects/${owner.id}`);
const {system}=await api('/api/studio/systems','POST',{requestId:randomUUID(),enterpriseId:enterprise.id,name:'合成会员运营体系',projectId:owner.id,goal:'独立验收合成会员运营体系',topicTitle:'会员运营'},201);
const {pack}=await api('/api/studio/enterprise-packs','POST',{requestId:randomUUID(),enterpriseId:enterprise.id,systemId:system.id,projectId:owner.id,name:'合成会员运营包'},200);
const auth=await api(`/api/studio/resource-grants/authority?enterpriseId=${enterprise.id}&projectId=${owner.id}`,'GET',undefined,200);
const {grant}=await api('/api/studio/resource-grants','POST',{requestId:randomUUID(),enterpriseId:enterprise.id,grantorProjectId:owner.id,grantorSystemId:system.id,authorityToken:auth.grantAuthority.authorityToken,grantBasis:'独立审核合成零摘录资格',subjectType:'project',subjectId:consumer.id,resourceKind:'external-work',operations:['external-work-zero-excerpt'],scope:{},validTo:new Date(Date.now()+48*3600000).toISOString()},200);
const before=await api(`/api/projects/${consumer.id}/tasks/${task.id}/external-dispatch/dispatch-options`);
// This task user has no authority token; exercise the actual binding route without one.
const binding=await api(`/api/projects/${consumer.id}/tasks/${task.id}/external-dispatch/binding`,'PUT',{enabled:true,scopes:['read','collaborate'],repositories:[repo],expectedConnectionRevision:verified.revision});
const after=await api(`/api/projects/${consumer.id}/tasks/${task.id}/external-dispatch/dispatch-options`);
await fs.writeFile(path.join(root,'fixture.json'),JSON.stringify({candidate:'a26e44dd51f96e6dec1552a2e1935250218e1c9a',synthetic:true,origin,enterprise,owner,consumer,task,systemId:system.id,packId:pack.id,grantId:grant.id,repo,bindingRouteStatus:httpLog.at(-2)?.status,before,after,cookie},null,2));
console.log('READY '+origin+'/?view=chat&project='+consumer.id+'&task='+task.id);
process.on('SIGTERM',()=>void host.close().then(()=>upstream.close()).then(()=>process.exit()));
