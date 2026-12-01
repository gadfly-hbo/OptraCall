import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ProjectAgent } from './source/src/agent/project-runtime.ts';
import { startToolProvider } from './source/tests/fixtures/tool-provider.ts';
import { validateToolArguments } from './source/node_modules/@earendil-works/pi-ai/dist/index.js';
import { Value } from './source/node_modules/typebox/build/value/index.mjs';
import { legacyReadSemanticContextParameters } from './source/src/agent/semantic-context.ts';
import { semanticContextProviderPayload } from './source/src/agent/semantic-context-wire.ts';
const root='/workspace/issue168-first-independent';
const provider=await startToolProvider();
const projectDirectory=path.join(root,'zai-probe-project');
for(const d of ['010_draw','020_clean','060_reports']) await mkdir(path.join(projectDirectory,d),{recursive:true});
const evidence:any={};
let handlerCalls=0;
const agent=new ProjectAgent({projectId:randomUUID(),taskId:randomUUID(),projectDirectory,codeRoot:path.join(root,'source'),sessionDirectory:path.join(root,'zai-probe-native'),resourceRoot:path.join(root,'zai-probe-resources'),managementPorts:[],configuration:{id:'review',name:'synthetic only',revision:1,provider:'zai',api:'openai-completions',baseUrl:provider.baseUrl,model:'glm-5.3-flash',apiKey:'synthetic-review-key'},semanticContext:async(_a,_i,c)=>{c.assertCurrent();handlerCalls++;throw new Error('Validation failed for tool "read_semantic_context": SYNTHETIC_MCP_BUSINESS_FAULT');}});
try {
 await agent.open();
 // Same call ID in distinct requests is valid; the fixture IDs derive from its request count.
 for(const [index,args] of [{action:'read'},{}, {action:'find'}].entries()) {
  provider.requests.length=0;
  provider.setResponder(({requestNumber})=>requestNumber===1?{calls:[{name:'read_semantic_context',arguments:args}]}:{text:'synthetic terminal'});
  const outcome=await agent.start('synthetic run '+index,'review-run-'+index).completion;
  const snapshot=await agent.snapshot();
  evidence['run'+index]={args,outcome:outcome.outcome,handlerCalls,stats:snapshot.capabilities.localAssetMcp,request:provider.requests[0]?.body,toolResults:provider.requests[1]?.body.messages?.filter(m=>m.role==='tool')};
 }
 provider.setResponder(({requestNumber})=>requestNumber===3?{calls:[{name:'read_semantic_context',arguments:{action:'find'}}]}:{text:'synthetic terminal'});
 await agent.start('synthetic business fault with fresh call ID','review-run-3').completion;
 evidence.run3={handlerCalls,stats:(await agent.snapshot()).capabilities.localAssetMcp,toolResults:provider.requests[3]?.body.messages?.filter(m=>m.role==='tool')};
 const snapshot=await agent.snapshot();
 const entries=(await readFile(snapshot.sessionFile!,'utf8')).trim().split('\n').map(l=>JSON.parse(l));
 evidence.observationEntries=entries.filter(e=>e.customType==='optracall.local-asset-mcp');
 const advertised=(evidence.run0.request.tools as any[]).find(t=>t.function?.name==='read_semantic_context').function.parameters;
 evidence.branchMismatch={advertised,registered:legacyReadSemanticContextParameters,cases:[]};
 for(const args of [{action:'read'},{action:'trace'},{action:'find',target:{kind:'enterprise',storeId:'s',materialId:'m',revisionId:'r'}}]) {
  let sdkError='';try{validateToolArguments({name:'read_semantic_context',description:'',parameters:legacyReadSemanticContextParameters},{type:'toolCall',id:'probe',name:'read_semantic_context',arguments:args});}catch(e){sdkError=String(e);}
  evidence.branchMismatch.cases.push({args,wireAccepts:Value.Check(advertised,args),registeredAccepts:Value.Check(legacyReadSemanticContextParameters,args),sdkError});
 }
 const strict={tools:[{type:'function',function:{name:'read_semantic_context',strict:true,parameters:advertised}}]};
 evidence.strictUntouched=semanticContextProviderPayload('openai-completions',strict,legacyReadSemanticContextParameters)===undefined;
 await writeFile(path.join(root,'raw/zai-probes.json'),JSON.stringify(evidence,null,2));
 console.log(JSON.stringify({runs:Object.fromEntries([0,1,2].map(i=>[i,evidence['run'+i].stats])),handlerCalls,mismatch:evidence.branchMismatch.cases,strictUntouched:evidence.strictUntouched},null,2));
}finally{await agent.close();await provider.close();}
