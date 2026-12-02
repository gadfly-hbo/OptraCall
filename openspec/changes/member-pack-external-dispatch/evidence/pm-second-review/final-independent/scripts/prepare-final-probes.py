from pathlib import Path

scripts=Path('/workspace/issue176-pm-final-independent/scripts')
old='ba540551117f76d28e5e98e05738494cdf22a24e'
new='a26e44dd51f96e6dec1552a2e1935250218e1c9a'
for source,target in [('fixed-binding-epoch-product-host.mjs','final-binding-product-host.mjs'),('fixed-binding-epoch-first-open.mjs','final-binding-first-open.mjs'),('fixed-binding-epoch-sdk.mjs','final-binding-sdk.mjs')]:
    value=(scripts/source).read_text().replace(old,new).replace('ba54055','a26e44d')
    value=value.replace('raw/fixed-binding-epoch-product','raw/final-binding-product').replace('raw/fixed-binding-epoch-first-open','raw/final-binding-first-open').replace('raw/fixed-binding-epoch-sdk','raw/final-binding-sdk')
    if target=='final-binding-sdk.mjs':
        value=value.replace('请用external_work_propose自主准备零摘录建议，使用明确标题、目标、范围、禁做和验收。','REAL_USER_WORDS_MUST_REMAIN_176 请用external_work_propose自主准备零摘录建议，使用明确标题、目标、范围、禁做和验收。')
        value=value.replace("if(phase==='postBinding'){", "if(phase==='preGlobal'){\n  return recentToolResults.length?{text:'当前建议已保存。'}:call('external_work_propose',{summary:'SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176',goal:'SYNTHETIC_BEFORE_GLOBAL_GOAL_176',scope:'当前绑定的合成范围',forbidden:'不访问真实资料',deliveryCriteria:'交回合成模板'});\n }\n if(phase==='postGlobal'){\n  return recentToolResults.length?{text:'已核对连接失效后的旧work准入。'}:call('external_work_read',{workId:authorized.work.workId,templateOffset:0});\n }\n if(phase==='postBinding'){")
        value=value.replace('afterBindingSnapshotContainsOldGoal:JSON.stringify(afterBinding.snapshot)', "afterBindingOriginalQuestionKept:JSON.stringify(afterBinding.snapshot).includes('REAL_USER_WORDS_MUST_REMAIN_176'),afterBindingSnapshotContainsOldGoal:JSON.stringify(afterBinding.snapshot)")
        needle=" await page.reload();await page.getByRole('button',{name:'外部协作',exact:true}).click();"
        addition=""" phase='preGlobal';const gid=randomUUID();await api(route+'/messages','POST',{requestId:gid,text:'请在当前有效绑定下准备新的合成建议，以核对全局连接失效后的上下文退役。'},202);const beforeGlobal=await idle(gid);
 const globalReads=[];page.on('request',r=>{if(r.url().includes('dispatch-options'))globalReads.push(r.url());});await page.reload();await page.getByRole('button',{name:'查看外派确认',exact:true}).click();await page.locator('#ed-summary').waitFor();
 const globalDraftBefore={summary:await page.locator('#ed-summary').inputValue(),goal:await page.locator('#ed-goal').inputValue(),optionsReads:globalReads.length};
 const serviceState=await api('/api/service-connections/github/status');await api('/api/service-connections/github/disconnect','POST',{expectedRevision:serviceState.connection.revision},200);
 await page.waitForFunction(()=>document.querySelector('#ed-summary')?.value==='');await page.locator('#ed-goal').waitFor();
 const afterGlobal=await api(route);const globalOptions=await api(route+'/external-dispatch/dispatch-options');
 const globalDraftAfter={summary:await page.locator('#ed-summary').inputValue(),goal:await page.locator('#ed-goal').inputValue(),optionsReads:globalReads.length,retiredNotice:await page.locator('[data-testid="ed-draft-retired-notice"]').allTextContents()};
 await page.screenshot({path:root+'/global-invalidated-draft-390.png'});await page.getByRole('button',{name:'取消',exact:true}).click();
 const globalStart=provider.requests.length;phase='postGlobal';const pgid=randomUUID();await api(route+'/messages','POST',{requestId:pgid,text:'请在全局GitHub连接失效后核对准确旧workId，不复活旧上下文。'},202);const postGlobal=await idle(pgid);const globalRequests=provider.requests.slice(globalStart);const globalText=JSON.stringify(globalRequests);
 const globalInvalidation={originalCallbackRoute:'/api/service-connections/github/disconnect',beforeHadFreshProposal:JSON.stringify(beforeGlobal.snapshot).includes('SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176'),globalDraftBefore,globalDraftAfter,contextStartAt:globalOptions.memberPackPolicy.contextStartAt,afterSnapshotContainsPreGlobalProposal:JSON.stringify(afterGlobal.snapshot).includes('SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176'),afterSnapshotContainsOldHostGoal:JSON.stringify(afterGlobal.snapshot).includes('SYNTHETIC_OLD_BINDING_TOOL_BODY_176'),afterSnapshotOriginalHumanWordsKept:JSON.stringify(afterGlobal.snapshot).includes('REAL_USER_WORDS_MUST_REMAIN_176'),postProviderContainsPreGlobalProposal:globalText.includes('SYNTHETIC_BEFORE_GLOBAL_PROPOSAL_176'),postProviderContainsOldGoal:globalText.includes('SYNTHETIC_OLD_BINDING_TOOL_BODY_176'),postHasExactWorkRead:globalRequests.some(r=>r.body.tools?.some(t=>t.function?.name==='external_work_read')),postContainsPolicyDenial:globalText.includes('external_work_policy_unverified'),postNativeOutcome:postGlobal.task.lastRun};
 await page.reload();await page.getByRole('button',{name:'外部协作',exact:true}).click();"""
        assert needle in value
        value=value.replace(needle,addition).replace('synthetic:true,bindingEpoch,taskId:', 'synthetic:true,bindingEpoch,globalInvalidation,taskId:')
    (scripts/target).write_text(value)

value=(scripts/'representative-capture.mjs').read_text().replace('raw/representatives','raw/final-representatives').replace('raw/final-candidate-product','raw/final-binding-product').replace('d424e0cd8461f3ac0ac5068d66cd63dea0d3c970',new)
(scripts/'final-representative-capture.mjs').write_text(value)
for source,target in [('final-masked-ui.mjs','final-binding-masked-ui.mjs'),('masked-detail-shots.mjs','final-binding-masked-detail-shots.mjs')]:
    value=(scripts/source).read_text().replace('raw/representatives','raw/final-representatives').replace('raw/final-candidate-product','raw/final-binding-product').replace('raw/final-candidate-sdk-ui','raw/final-binding-sdk')
    (scripts/target).write_text(value)
value=(scripts/'revoke-capture.mjs').read_text().replace('raw/revoke','raw/final-binding-revoke').replace('raw/product','raw/final-binding-product').replace('raw/sdk-ui-r4','raw/final-binding-sdk').replace('a6c77e459273c8559c97e83140876e47955139f4',new)
(scripts/'final-binding-revoke.mjs').write_text(value)
print('Prepared exact a26e44d probes; no source edits or execution claims.')
