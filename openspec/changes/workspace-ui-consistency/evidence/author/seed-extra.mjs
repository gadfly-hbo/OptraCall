import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
for(const phase of (process.argv.length>2?process.argv.slice(2):['baseline-r2','candidate-r1'])){
 const file=`/workspace/ui-consistency-evidence/${phase}/identity.json`;
 const f=JSON.parse(await fs.readFile(file,'utf8'));
 const api=async(route,method='GET',data)=>{
  const r=await fetch(f.origin+route,{method,headers:{origin:f.origin,'x-optracall-client':'1','content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
  const body=await r.json();if(!r.ok)throw Error(`${route}: ${r.status} ${JSON.stringify(body)}`);return body;
 };
 const existing=await api(`/api/cases/${f.caseId}/decisions/issues`);
 if(existing.issues.length===0){
  for(const title of ['合成事项：统一UI并保留原操作','合成事项：核对历史与项目关联']){
   const {case:record}=await api(`/api/cases/${f.caseId}`);
   await api(`/api/cases/${f.caseId}/decisions/issues`,'POST',{operationId:randomUUID(),expectedRevision:record.revision,title});
  }
 }
 f.issueIds=(await api(`/api/cases/${f.caseId}/decisions/issues`)).issues.map(x=>x.id);
 await fs.writeFile(file,JSON.stringify(f,null,2));
 console.log(JSON.stringify({phase,issues:f.issueIds.length}));
}
