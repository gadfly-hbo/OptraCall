import {ProjectStore} from './source/src/host/project-store.ts';
import {CaseStore} from './source/src/host/case-store.ts';
import fs from 'node:fs/promises';import {randomUUID} from 'node:crypto';
const root='/workspace/ui181-independent',results=[];
for(const phase of ['baseline','candidate']){
 const r=root+'/'+phase,f=JSON.parse(await fs.readFile(r+'/identity.json','utf8'));
 const projects=new ProjectStore({dataRoot:r+'/private-data',projectsRoot:r+'/private-projects'});await projects.init();
 const before=await projects.get(f.projectId);await projects.markRun(f.projectId,f.taskId,{id:randomUUID(),startedAt:'2026-12-01T01:00:00.000Z',settledAt:'2026-12-01T01:01:00.000Z',status:'completed'});
 const pending=await projects.createTask(f.projectId,{name:'合成任务A2：尚无运行记录',configuration:before.configuration});await projects.close();
 const cases=new CaseStore({dataRoot:r+'/private-data'});await cases.init();const caseStoreId=cases.getStatus().storeId;
 const strategy=cases.saveDecisionDraft({operationId:randomUUID(),caseStoreId,caseId:f.caseId,expectedRevision:0,kind:'strategy',payload:{title:'合成已保存方案：保留语义',proposal:'仅用于UI状态核对，无真实执行'}},{actorKind:'agent',projectId:f.projectId,taskId:f.taskId,requestId:randomUUID(),sessionId:'synthetic-ui-no-runtime',toolCallId:'synthetic-ui-fixture'});
 const strategyRef={type:'case-decision',caseStoreId,caseId:f.caseId,recordId:strategy.recordId,revision:strategy.revision};
 const first=cases.chooseStrategy({operationId:randomUUID(),caseStoreId,caseId:f.caseId,strategyRef,issueId:f.issues[0].id,choice:'gather_evidence',reason:'合成历史轮：先核公开证据',expectedPreviousChoiceId:null});
 const second=cases.chooseStrategy({operationId:randomUUID(),caseStoreId,caseId:f.caseId,strategyRef,issueId:f.issues[0].id,choice:'continue',reason:'合成当前轮：继续核对，不授权执行',expectedPreviousChoiceId:first.choiceId});cases.close();
 results.push({phase,syntheticStoreFixture:true,noModel:true,completedTaskId:f.taskId,pendingTaskId:pending.id,caseId:f.caseId,firstChoiceId:first.choiceId,secondChoiceId:second.choiceId});
}
await fs.writeFile(root+'/seed-states.json',JSON.stringify({description:'Additional synthetic saved states through existing Store public methods after stopping isolated Host. Initial project, Case, goals, issues, links created through normal Host HTTP. No actual model/runtime result is claimed.',results},null,2));console.log(JSON.stringify(results));
