import { mkdir,writeFile } from 'node:fs/promises';
import { findLatestLocalAssetMcpObservation } from '/workspace/issue168-first-independent/source/src/host/local-asset-mcp-observation.ts';
const root='/workspace/issue168-pm-review/budget';await mkdir(root+'/020_clean',{recursive:true});
const tasks:any[]=[];
for(let i=0;i<21;i++){
 const directory=root+'/native-'+i;await mkdir(directory,{recursive:true});
 const time=new Date(Date.parse('2026-12-01T00:00:00Z')+i*1000).toISOString(),id='session-'+i;
 const entries:any[]=[{type:'session',version:3,id,timestamp:time,cwd:root+'/020_clean'}];
 if(i===0)entries.push({type:'custom',id:'entry0',parentId:null,timestamp:time,customType:'optracall.local-asset-mcp',data:{schemaVersion:1,projectId:'project',taskId:'task-0',sessionId:id,requestId:'request-0',observedAt:time,tools:['semantic_context'],clientCalls:1,serverHandlerCalls:1}});
 const file=directory+'/session.jsonl';await writeFile(file,entries.map(e=>JSON.stringify(e)).join('\n')+'\n');
 tasks.push({id:'task-'+i,sessionFile:file,sessionDirectory:directory,createdAt:time,updatedAt:time});
}
const project:any={id:'project',rootPath:root,tasks};
const twentyOne=await findLatestLocalAssetMcpObservation([project]);
const twenty=await findLatestLocalAssetMcpObservation([{...project,tasks:tasks.slice(0,20)}]);
const result={twentyOneTasks:twentyOne,twentyTasks:twenty,explanation:'21 files: 20 newer empty native histories consume file budget and hide the sole real observation. null carries no incomplete-scan signal.'};
await writeFile('/workspace/issue168-pm-review/budget-probe.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));

if (twentyOne === null && twenty !== null) throw new Error("PM reproduction: a bounded scan hid the existing proven MCP observation without an incomplete-scan result");
