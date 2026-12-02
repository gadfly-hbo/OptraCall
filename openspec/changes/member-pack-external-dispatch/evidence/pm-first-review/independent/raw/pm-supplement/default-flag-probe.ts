import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHost} from '/workspace/OptraCall-176-first-review/src/host/server.ts';
const root='/workspace/issue176-first-pm/host-fixture-KYs6cC';
const response=JSON.parse(await fs.readFile(root+'/response.json','utf8'));
const {projectId,taskId}=response.summary;
const outputs=[];
for(const value of [undefined,false,true]){
 const host=createHost({cwd:process.cwd(),uiPorts:[41076],transportVersion:'synthetic-default-flag-review',dataRoot:root+'/data',projectsRoot:root+'/projects',...(value===undefined?{}:{memberPackExternalDispatchEnabled:value})});
 await host.ready;await new Promise<void>(r=>host.server.listen(0,'127.0.0.1',r));
 try{const addr=host.server.address();if(!addr||typeof addr==='string')throw Error('No address');const r=await fetch(`http://127.0.0.1:${addr.port}/api/projects/${projectId}/tasks/${taskId}/external-dispatch`,{headers:{'x-optracall-client':'1',origin:'http://127.0.0.1:41076'}});const body=await r.json();outputs.push({option:value??'omitted',status:r.status,restricted:body.memberPackPolicy?.restricted,allowed:body.memberPackPolicy?.allowed,reason:body.memberPackPolicy?.reason});}finally{await host.close();}
}
console.log(JSON.stringify({candidate:'5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6',outputs,models:0,githubCalls:0}));
assert.equal(outputs[1]?.allowed,false);assert.equal(outputs[2]?.allowed,true);
assert.equal(outputs[0]?.allowed,false,'Frozen spec8 requires feature off by default, not opt-out');
