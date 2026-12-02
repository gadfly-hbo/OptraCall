import {createHost} from './source/src/host/server.ts';
import {withCaseGoal} from './source/tests/fixtures/case-goal.ts';
import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const roots='/workspace/ui181-independent';
const hosts=[];
for(const [phase,port,staticUiRoot] of [['baseline',52612,'/workspace/ui-consistency-evidence/baseline-r2/dist'],['candidate',52613,roots+'/source/dist']]){
 const root=roots+'/'+phase;await fs.mkdir(root,{recursive:true});
 const host=createHost({cwd:roots+'/source',uiPorts:[port],transportVersion:'ui181-independent-synthetic',dataRoot:root+'/private-data',projectsRoot:root+'/private-projects',staticUiRoot});
 await host.ready;await new Promise(r=>host.server.listen(port,'127.0.0.1',r));hosts.push(host);
 const origin='http://127.0.0.1:'+port,calls=[];let cookie='';
 async function request(route,method='GET',body){const r=await fetch(origin+route,{method,headers:{origin,'x-optracall-client':'1','content-type':'application/json',...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const set=r.headers.get('set-cookie');if(set?.includes('optracall_op_ctx='))cookie=set.split(';')[0];calls.push({route,method,status:r.status});if(!r.ok)throw Error(`${method} ${route}: ${r.status} ${await r.clone().text()}`);return r;}
 const api=async(...args)=>(await request(...args)).json();
 if(await fs.access(root+'/identity.json').then(()=>true,()=>false)){console.log('REUSED '+phase+' '+origin);continue;}
 await api('/api/configuration','PUT',{name:'独立合成UI复核',provider:'openai-compatible',baseUrl:'http://127.0.0.1:1/v1',model:'synthetic-no-model',apiKey:'SYNTHETIC-UNUSED'});
 const {project}=await api('/api/projects','POST',{name:'合成项目A：工作区统一'});
 const {project:otherProject}=await api('/api/projects','POST',{name:'合成项目B：独立数据范围'});
 const {task}=await api(`/api/projects/${project.id}/tasks`,'POST',{name:'合成任务A：保留工作区操作'});
 const {task:otherTask}=await api(`/api/projects/${otherProject.id}/tasks`,'POST',{name:'合成任务B：独立项目归属'});
 await api('/api/cases/storage/initialize','POST',{});
 const input=await withCaseGoal({request},{operationId:randomUUID(),title:'合成Case：统一公共UI',creationSource:{kind:'task',projectId:project.id,taskId:task.id}});
 let {case:record}=await api('/api/cases','POST',input);
 ({case:record}=await api(`/api/cases/${record.id}/projects`,'POST',{operationId:randomUUID(),expectedRevision:record.revision,projectId:project.id}));
 const issues=[];
 for(const title of ['合成事项A：公共框架与主题','合成事项B：原数据范围']){({case:record}=await api(`/api/cases/${record.id}`));const {issue}=await api(`/api/cases/${record.id}/decisions/issues`,'POST',{operationId:randomUUID(),expectedRevision:record.revision,title});issues.push(issue);}
 const build=await (await fetch(origin+'/optracall-build.json')).json();
 await fs.writeFile(root+'/identity.json',JSON.stringify({phase,origin,synthetic:true,projectId:project.id,otherProjectId:otherProject.id,taskId:task.id,otherTaskId:otherTask.id,caseId:record.id,issues:issues.map(i=>({id:i.id,title:i.title})),build,calls},null,2));
 console.log('READY '+phase+' '+origin+' '+build.commit);
}
process.on('SIGTERM',()=>void Promise.all(hosts.map(h=>h.close())).then(()=>process.exit(0)));
