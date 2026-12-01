import { writeFile } from 'node:fs/promises';
import { startTestHost } from './source/tests/fixtures/host-process.ts';
const root='/workspace/issue168-first-independent';
let host=await startTestHost({dataRoot:root+'/ui-data',projectsRoot:root+'/ui-projects',uiPort:4394,cwd:root+'/source'});
const json=async(r:any)=>{if(!r.ok)throw Error(r.status+' '+await r.text());return r.json()};
const result:any={startedAt:new Date().toISOString(),entries:[]};
try{
 result.before=await json(await host.request('/api/external-dispatch/settings'));
 const list=await json(await host.request('/api/projects'));const project=list.projects[0];
 for(let i=0;i<20;i++){
  const {task}=await json(await host.request(`/api/projects/${project.id}/tasks`,'POST',{name:'预算复核空会话 '+i}));
  const opened=await json(await host.request(`/api/projects/${project.id}/tasks/${task.id}/open`,'POST',{}));
  result.entries.push({taskId:task.id,sessionFile:opened.task.sessionFile,sessionId:opened.snapshot.sessionId,caps:opened.snapshot.capabilities.localAssetMcp});
 }
 result.beforeRestart=await json(await host.request('/api/external-dispatch/settings'));
 await host.close();host=await startTestHost({dataRoot:root+'/ui-data',projectsRoot:root+'/ui-projects',uiPort:4394,cwd:root+'/source'});
 result.afterRestart=await json(await host.request('/api/external-dispatch/settings'));result.endedAt=new Date().toISOString();await writeFile(root+'/raw/host-budget.json',JSON.stringify(result,null,2));console.log(JSON.stringify({before:result.before.localMcp,afterRestart:result.afterRestart.localMcp,newOpenCount:result.entries.length},null,2));
}finally{await host.close();}
