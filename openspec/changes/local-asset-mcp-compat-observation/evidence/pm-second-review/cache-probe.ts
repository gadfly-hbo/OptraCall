import { readFile,writeFile,open } from 'node:fs/promises';
import { startTestHost } from '/workspace/OptraCall-168-r1-second-review/tests/fixtures/host-process.ts';
const root='/workspace/issue168-r1-second-independent/cache',source='/workspace/OptraCall-168-r1-second-review';
let host=await startTestHost({dataRoot:root+'/data',projectsRoot:root+'/projects',uiPort:4474,cwd:source});
async function json(r:any){if(!r.ok)throw Error(r.status+' '+await r.text());return r.json();}
const result:any={kind:'real Host API with synthetic native-history fixtures, no model calls',states:{}};
try{
 await json(await host.request('/api/configuration','PUT',{name:'Synthetic no model',provider:'openai-compatible',baseUrl:'http://127.0.0.1:9/v1',model:'synthetic',apiKey:'synthetic-key'}));
 const {project}=await json(await host.request('/api/projects','POST',{name:'Independent cache synthetic'}));const tasks=[];
 for(let i=0;i<2;i++){const {task}=await json(await host.request(`/api/projects/${project.id}/tasks`,'POST',{name:'cache task '+i}));const state=await json(await host.request(`/api/projects/${project.id}/tasks/${task.id}/open`,'POST',{}));tasks.push(state.task);}
 await host.close();
 const fixtures=[];
 for(let i=0;i<2;i++){const file=tasks[i].sessionFile;const h=JSON.parse((await readFile(file,'utf8')).split('\n')[0]);const ts=new Date(Date.parse('2026-12-01T00:00:00.000Z')+i*60000).toISOString();const entry={type:'custom',id:'cache-observation-'+i,parentId:null,timestamp:ts,customType:'optracall.local-asset-mcp',data:{observedAt:ts,projectId:project.id,taskId:tasks[i].id,sessionId:h.id,requestId:'synthetic-native-fixture-'+i,tools:['semantic_context'],clientCalls:i+1,serverHandlerCalls:i+1}};const bytes=JSON.stringify(h)+'\n'+JSON.stringify(entry)+'\n';fixtures.push(bytes);await writeFile(file,bytes);}
 // Oversized second session is safely refused; the first yields a partial historical hit.
 const handle=await open(tasks[1].sessionFile,'r+');await handle.truncate(50*1024*1024+1);await handle.close();
 host=await startTestHost({dataRoot:root+'/data',projectsRoot:root+'/projects',uiPort:4474,cwd:source});result.states.partial=await json(await host.request('/api/external-dispatch/settings'));
 // Repair only our synthetic fixture; explicit settings refresh should reconsider incomplete coverage.
 await writeFile(tasks[1].sessionFile,fixtures[1]);result.states.refreshAfterRecovery=await json(await host.request('/api/external-dispatch/settings'));
 await host.close();host=await startTestHost({dataRoot:root+'/data',projectsRoot:root+'/projects',uiPort:4474,cwd:source});result.states.restartAfterRecovery=await json(await host.request('/api/external-dispatch/settings'));
 result.tasks=tasks;result.nativeFixtures=fixtures;await writeFile('/workspace/issue168-r1-second-independent/raw/cache-probe.json',JSON.stringify(result,null,2));console.log(JSON.stringify(Object.fromEntries(Object.entries(result.states).map(([k,v]:any)=>[k,v.localMcp])),null,2));
}finally{await host.close();}
