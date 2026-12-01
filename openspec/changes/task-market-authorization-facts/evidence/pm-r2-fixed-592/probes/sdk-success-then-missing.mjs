import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';
import {ProjectAgent} from '../src/agent/project-runtime.ts';
import {startToolProvider} from '../tests/fixtures/tool-provider.ts';
import {ExternalWorkStore} from '../src/host/external-work-store.ts';
import {ExternalDispatch} from '../src/host/external-dispatch.ts';
import {createExternalAgentPort} from '../src/host/external-agent-port.ts';
import {readExternalProposalState} from '../src/host/ui/external-proposal-state.ts';
const root='/workspace/issue167-r2-independent/pm-fix-review/sdk-success-then-missing';await fs.mkdir(root,{recursive:true});
for(const d of ['010_draw','020_clean','060_reports','resources'])await fs.mkdir(path.join(root,d),{recursive:true});
await fs.writeFile(path.join(root,'resources/settings.json'),JSON.stringify({retry:{enabled:false}}));
const provider=await startToolProvider();const store=new ExternalWorkStore({dataRoot:path.join(root,'data')});await store.init();
const dispatch=new ExternalDispatch({store,profiles:()=>({externalDispatchAllowed:true}),qualifyAssets:()=>new Set()});
const port=createExternalAgentPort({projectId:'p',taskId:'t',store,dispatch,publicationBindingAvailable:async()=>true,assertOwner:async()=>{}});
let portCalls=0;const agent=new ProjectAgent({projectId:'p',taskId:'t',projectDirectory:root,resourceRoot:path.join(root,'resources'),sessionDirectory:path.join(root,'sessions'),codeRoot:process.cwd(),managementPorts:[],configuration:{id:'synthetic',revision:1,name:'synthetic',provider:'openai-compatible',api:'openai-completions',baseUrl:provider.baseUrl,model:'synthetic',apiKey:'synthetic-only'},externalWork:async(...args)=>{portCalls++;return port(...args)}});
provider.setResponder(c=>{const args={goal:'合成目标',scope:'合成范围',forbidden:'不外发',deliveryCriteria:'合成核验'};if(!c.recentToolResults.length)return{calls:[{name:'external_work_propose',arguments:{...args,summary:'先前成功建议'}}]};if(c.recentToolResults.length===1)return{calls:[{name:'external_work_propose',arguments:args}]};return{text:'合成：最后一次建议准备失败；不发布。'};});
try {await agent.open();const result=await agent.start('请准备合成建议','actual-sdk-success-then-missing').completion;const snapshot=await agent.snapshot();const view=readExternalProposalState({projectId:'p',taskId:'t',lastRunRequestId:'actual-sdk-success-then-missing',messages:snapshot.messages});const output={portCalls,outcome:result.outcome,lastRun:snapshot.lastRun,view,messages:snapshot.messages,native:snapshot.sessionFile};await fs.writeFile('/workspace/issue167-r2-independent/pm-fix-review/logs/sdk-success-then-missing.json',JSON.stringify(output,null,2));console.log(JSON.stringify({portCalls,outcome:result.outcome,lastRun:snapshot.lastRun,view,toolResults:snapshot.messages.filter(m=>m.role==='toolResult')}));assert.equal(view.state,'failed','current SDK parameter error must show current failure');}finally{await agent.close();await provider.close();}
