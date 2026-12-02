import fs from 'node:fs/promises';
const root='/workspace/ui181-independent',results=[];
for(const phase of ['baseline','candidate']){const f=JSON.parse(await fs.readFile(`${root}/${phase}/identity.json`,'utf8'));for(const [i,issue]of f.issues.entries()){
 const r=await fetch(f.origin+`/api/projects/${f.projectId}/tasks`,{method:'POST',headers:{origin:f.origin,'x-optracall-client':'1','content-type':'application/json'},body:JSON.stringify({name:`合成绑定任务${i+1}：事项${i+1}范围`,assignment:{type:'analysis',skill:null,issue:{caseId:f.caseId,issueId:issue.id}}})});const body=await r.json();if(!r.ok)throw Error(JSON.stringify(body));results.push({phase,status:r.status,taskId:body.task.id,issueId:issue.id});}}
await fs.writeFile(root+'/bound-tasks.json',JSON.stringify({normalHttp:true,results},null,2));console.log(JSON.stringify(results));
