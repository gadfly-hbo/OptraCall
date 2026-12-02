import {createHost} from '/workspace/OptraCall-ui-consistency/src/host/server.ts';
import {withCaseGoal} from '/workspace/OptraCall-ui-consistency/tests/fixtures/case-goal.ts';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const phase=process.argv[2]||'baseline';
const port=Number(process.env.UI_PORT||(phase.startsWith('baseline')?52610:52611));
const root='/workspace/ui-consistency-evidence/'+phase;
await fs.mkdir(root,{recursive:true});
const host=createHost({cwd:'/workspace/OptraCall-ui-consistency',uiPorts:[port],transportVersion:'ui-consistency-synthetic',dataRoot:root+'/data',projectsRoot:root+'/projects',staticUiRoot:root+'/dist'});
await host.ready;await new Promise(r=>host.server.listen(port,'127.0.0.1',r));
const origin='http://127.0.0.1:'+port;
let cookie='';
const calls=[];
async function request(route,method='GET',body){
 const response=await fetch(origin+route,{method,headers:{'content-type':'application/json','x-optracall-client':'1',origin,...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const set=response.headers.get('set-cookie');if(set?.includes('optracall_op_ctx='))cookie=set.split(';')[0];
 const copied=await response.clone().text();calls.push({route,method,status:response.status});
 if(!response.ok)throw Error(`${method} ${route}: ${response.status} ${copied}`);
 return response;
}
const api=async(...args)=>(await request(...args)).json();
if(process.env.UI_REUSE==='1'){
 const saved=JSON.parse(await fs.readFile(root+'/identity.json','utf8'));
 saved.origin=origin;saved.resumedHealth=await api('/api/health');
 await fs.writeFile(root+'/identity.json',JSON.stringify(saved,null,2));
}else{
await api('/api/configuration','PUT',{name:'合成视觉核对',provider:'openai-compatible',baseUrl:'http://127.0.0.1:1/v1',model:'synthetic-no-model',apiKey:'SYNTHETIC-UNUSED'});
const {project}=await api('/api/projects','POST',{name:'合成视觉核对项目'});
const {task}=await api(`/api/projects/${project.id}/tasks`,'POST',{name:'合成任务：核对UI一致性'});
await api('/api/cases/storage/initialize','POST',{});
const input=await withCaseGoal({request},{operationId:randomUUID(),title:'合成Case：核对统一工作区',creationSource:{kind:'task',projectId:project.id,taskId:task.id}});
let {case:record}=await api('/api/cases','POST',input);
({case:record}=await api(`/api/cases/${record.id}/projects`,'POST',{operationId:randomUUID(),expectedRevision:record.revision,projectId:project.id}));
const health=await api('/api/health');
await fs.writeFile(root+'/identity.json',JSON.stringify({phase,origin,synthetic:true,projectId:project.id,taskId:task.id,caseId:record.id,health,calls},null,2));
}
console.log('READY '+origin);
process.on('SIGTERM',()=>void host.close().then(()=>process.exit(0)));
