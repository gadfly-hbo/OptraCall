import fs from 'node:fs/promises';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const root='/workspace/issue176-pm-final-independent/raw/final-api-dom-readback';await fs.mkdir(root,{recursive:true});
const fixture=JSON.parse(await fs.readFile('/workspace/issue176-pm-final-independent/raw/final-binding-product-v3/fixture.json','utf8'));
const evidence=JSON.parse(await fs.readFile('/workspace/issue176-pm-final-independent/raw/final-binding-sdk-v5/observations.json','utf8'));
const originalHttp=JSON.parse(await fs.readFile('/workspace/issue176-pm-final-independent/raw/final-binding-sdk-v5/http.json','utf8'));
const tokens=['SYNTHETIC_OLD_BINDING_TOOL_BODY_176','五工具真实SDK独立标题','LOCAL_ONLY_REVIEW_REASON_176'];
const bindingIndex=originalHttp.findLastIndex(r=>r.route.endsWith('/external-dispatch/binding')&&r.method==='PUT'&&!r.route.includes(evidence.globalInvalidation.uiTaskId));
const afterBindingResponses=originalHttp.slice(bindingIndex+1).filter(r=>r.method==='GET'&&r.route.includes('/tasks/'+evidence.taskId));
const scan=text=>Object.fromEntries(tokens.map(token=>[token,text.includes(token)]));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const http=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.goto(`${fixture.origin}/?view=chat&project=${fixture.consumer.id}&task=${evidence.taskId}`);
 await page.getByRole('button',{name:'外部协作',exact:true}).waitFor();
 const route=`/api/projects/${fixture.consumer.id}/tasks/${evidence.taskId}`;
 for(const suffix of['','/external-dispatch','/external-dispatch/dispatch-options']){
  const response=await page.request.get(fixture.origin+route+suffix,{headers:{'x-optracall-client':'1',origin:fixture.origin}});const json=await response.json();http.push({route:route+suffix,status:response.status(),json});
 }
 const chatDom=await page.locator('body').innerText();await fs.writeFile(root+'/chat-dom.txt',chatDom);
 const originalHuman=page.locator('article.message.user').filter({hasText:'REAL_USER_WORDS_MUST_REMAIN_176'});await originalHuman.scrollIntoViewIfNeeded();await page.screenshot({path:root+'/real-human-kept-host-auto-masked.png'});
 await page.getByRole('button',{name:'外部协作',exact:true}).click();await page.getByText('历史工单，当前权限未核定',{exact:true}).first().waitFor();const historyDom=await page.locator('body').innerText();await fs.writeFile(root+'/history-dom.txt',historyDom);await page.screenshot({path:root+'/history-masked.png'});
 const result={candidate:evidence.candidate,scope:'entire returned GET response JSON and rendered body DOM, not only snapshot.messages',afterBindingGetCount:afterBindingResponses.length,afterBindingEntireReturnedGetPayloadContains:scan(JSON.stringify(afterBindingResponses.map(r=>r.json))),readbackEndpoints:http.map(r=>({route:r.route,status:r.status,contains:scan(JSON.stringify(r.json))})),chatDomContains:scan(chatDom),historyDomContains:scan(historyDom),originalHumanWordsInWholeTaskPayload:JSON.stringify(http[0].json).includes('REAL_USER_WORDS_MUST_REMAIN_176'),originalHumanWordsInChatDom:chatDom.includes('REAL_USER_WORDS_MUST_REMAIN_176')};
 await fs.writeFile(root+'/observations.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{await fs.writeFile(root+'/http.json',JSON.stringify(http,null,2));await browser.close();}
