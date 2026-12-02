import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { ProjectAgent } from '/workspace/OptraCall-168-r1-second-review/src/agent/project-runtime.ts';
import { startToolProvider } from '/workspace/OptraCall-168-r1-second-review/tests/fixtures/tool-provider.ts';
import { legacyReadSemanticContextParameters, readSemanticContextParameters, semanticGraphParameters } from '/workspace/OptraCall-168-r1-second-review/src/agent/semantic-context.ts';
import { semanticContextProviderPayload } from '/workspace/OptraCall-168-r1-second-review/src/agent/semantic-context-wire.ts';
import { validateToolArguments } from '/workspace/OptraCall-168-r1-second-review/node_modules/@earendil-works/pi-ai/dist/index.js';
import { Check } from '/workspace/OptraCall-168-r1-second-review/node_modules/typebox/build/value/index.mjs';
import { findLatestLocalAssetMcpObservation } from '/workspace/OptraCall-168-r1-second-review/src/host/local-asset-mcp-observation.ts';
const root='/workspace/issue168-r1-second-independent', source='/workspace/OptraCall-168-r1-second-review';
const result:any={candidate:'ec141eceec0eb4433a479d086fcd3b3e1a8f9297',startedAt:new Date().toISOString(),runs:[]};
const target={kind:'sap',packageId:'independent',version:'1.2',metricName:'amount',publishedHash:'a'.repeat(64)};
const valid=[{action:'find'},{action:'find',query:'synthetic'},{action:'read',target},{action:'trace',target},{action:'graph',operation:'find',query:'x'}];
const invalid=[{},null,[],{action:'read'},{action:'trace'},{action:'graph'},{action:'graph',operation:'bogus'},{action:'find',target},{action:'find',query:'ok',extra:1},{action:'read',target,query:'x'}];
const provider=await startToolProvider();
for(const d of ['010_draw','020_clean','060_reports'])await mkdir(root+'/project/'+d,{recursive:true});
let hostCalls=0;
const agent=new ProjectAgent({projectId:randomUUID(),taskId:randomUUID(),projectDirectory:root+'/project',codeRoot:source,sessionDirectory:root+'/native',resourceRoot:root+'/resources',managementPorts:[],configuration:{id:'independent',name:'synthetic',revision:1,provider:'synthetic',api:'openai-completions',baseUrl:provider.baseUrl,model:'synthetic',apiKey:'synthetic-key'},semanticContext:async(action,input,context)=>{context.assertCurrent();hostCalls++;return {content:[{type:'text',text:'INDEPENDENT_EXACT_BODY_168'}],details:{schemaVersion:1,type:'optracall.semantic-context-result',action,state:'available',items:[{state:'available',target}],coverage:{complete:true,continuation:null,gaps:[]},unknownTime:[],indexRevision:1} as any};}});
try{
 await agent.open();
 // First run has two different official Pi turns, both legitimately reusing a call ID.
 provider.setResponder(({requestNumber})=>requestNumber<=2?{calls:[{id:'reused',name:'read_semantic_context',arguments:requestNumber===1?{}:{action:'read'}}]}:{text:'synthetic done'});
 result.runs.push({runId:'independent-run-1',settled:await agent.start('two invalid turns','independent-run-1').completion,caps:(await agent.snapshot()).capabilities.localAssetMcp});
 const boundary=provider.requests.length;
 provider.setResponder(({requestNumber})=>requestNumber===boundary+1?{calls:[{id:'reused',name:'read_semantic_context',arguments:{action:'trace'}}]}:{text:'synthetic done'});
 result.runs.push({runId:'independent-run-2',settled:await agent.start('another invalid run','independent-run-2').completion,caps:(await agent.snapshot()).capabilities.localAssetMcp});
 const beforeValid=provider.requests.length;
 provider.setResponder(({requestNumber})=>requestNumber===beforeValid+1?{calls:[{id:'direct',name:'read_semantic_context',arguments:{action:'read',target}}]}:requestNumber===beforeValid+2?{calls:[{id:'nested',name:'codemode',arguments:{code:`return await tools.read_semantic_context(${JSON.stringify({action:'read',target})});`}}]}:{text:'synthetic done'});
 result.runs.push({runId:'independent-run-3',settled:await agent.start('direct then nested exact read','independent-run-3').completion,caps:(await agent.snapshot()).capabilities.localAssetMcp});
 result.hostCalls=hostCalls;
 result.finalHttpRequests=provider.requests;
 const wire=(provider.requests[0].body.tools as any[]).find(t=>t.function?.name==='read_semantic_context').function.parameters;
 result.finalWireMatrix=[...invalid,...valid].map(args=>{let sdkError='';try{validateToolArguments({name:'read_semantic_context',description:'',parameters:legacyReadSemanticContextParameters},{type:'toolCall',id:'probe',name:'read_semantic_context',arguments:args as any});}catch(e){sdkError=String(e);}return {args,wire:Check(wire,args),registered:Check(legacyReadSemanticContextParameters,args),sdkError};});
 result.schemaVariants=[];
 for(const [name,parameters]of [['legacy',legacyReadSemanticContextParameters],['both',readSemanticContextParameters],['graph',semanticGraphParameters]] as const)for(const api of ['openai-completions','openai-responses','anthropic-messages']){
  const payload=api==='anthropic-messages'?{tools:[{name:'read_semantic_context',input_schema:parameters}]}:api==='openai-completions'?{tools:[{type:'function',function:{name:'read_semantic_context',strict:false,parameters}}]}:{tools:[{type:'function',name:'read_semantic_context',strict:false,parameters}]};
  const projected:any=semanticContextProviderPayload(api,payload,parameters);
  const p=api==='anthropic-messages'?projected.tools[0].input_schema:api==='openai-completions'?projected.tools[0].function.parameters:projected.tools[0].parameters;
  result.schemaVariants.push({name,api,cases:[...invalid,...valid].map(args=>({args,wire:Check(p,args),registered:Check(parameters,args)}))});
 }
 const snap=await agent.snapshot();result.nativeFile=snap.sessionFile;
 result.nativeEntries=(await readFile(snap.sessionFile!,'utf8')).trim().split('\n').map(s=>JSON.parse(s));
 result.bodyReceived=JSON.stringify(provider.requests.at(-1)?.body.messages).includes('INDEPENDENT_EXACT_BODY_168');
}finally{await agent.close();await provider.close();}

// Read failures must not be promoted into proof that a complete scan found nothing.
const dir=root+'/scan',cwd=root+'/scan/project/020_clean';await mkdir(cwd,{recursive:true});await mkdir(dir+'/native',{recursive:true});
const ts='2026-12-01T00:00:00.000Z',header={type:'session',version:3,id:'scan-session',timestamp:ts,cwd};
const entry={type:'custom',id:'observation',parentId:null,timestamp:ts,customType:'optracall.local-asset-mcp',data:{observedAt:ts,projectId:'scan-project',taskId:'scan-task',clientCalls:1,serverHandlerCalls:1,tools:['semantic_context']}};
const file=dir+'/native/session.jsonl',original=JSON.stringify(header)+'\n'+JSON.stringify(entry)+'\n';await writeFile(file,original);
const projects:any=[{id:'scan-project',rootPath:dir+'/project',tasks:[{id:'scan-task',sessionDirectory:dir+'/native',sessionFile:file,createdAt:ts,updatedAt:ts,lastRun:{startedAt:ts,settledAt:ts}}]}];
result.scan={valid:await findLatestLocalAssetMcpObservation(projects)};
await writeFile(file,original+JSON.stringify({type:'custom'}));
result.scan.incomplete=await findLatestLocalAssetMcpObservation(projects);
await writeFile(file,original);result.scan.restored=await findLatestLocalAssetMcpObservation(projects);
result.finishedAt=new Date().toISOString();await writeFile(root+'/raw/independent-probes.json',JSON.stringify(result,null,2));
console.log(JSON.stringify({runs:result.runs.map((r:any)=>({runId:r.runId,caps:r.caps})),hostCalls:result.hostCalls,bodyReceived:result.bodyReceived,wireMismatches:result.finalWireMatrix.filter((r:any)=>r.wire!==r.registered),variantMismatches:result.schemaVariants.filter((r:any)=>r.cases.some((c:any)=>c.wire!==c.registered)),scan:result.scan},null,2));
