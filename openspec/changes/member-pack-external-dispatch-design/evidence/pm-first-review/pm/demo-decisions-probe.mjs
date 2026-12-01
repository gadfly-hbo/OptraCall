import fs from 'node:fs/promises';
import http from 'node:http';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const out='/workspace/issue170-pm-review',html=await fs.readFile('/workspace/OptraCall-170-review/openspec/changes/member-pack-external-dispatch-design/ui-demo.html');
const server=http.createServer((q,r)=>{r.setHeader('Content-Type','text/html; charset=utf-8');r.end(html)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const result={candidate:'fd3ea1d017c2beaa8685345586838ebce1062460',role:'design Demo only; expected behavior counterexamples, not production exploits',cases:[],pageErrors:[]};
async function fresh(){const ctx=await browser.newContext({viewport:{width:1440,height:1000}}),p=await ctx.newPage();p.on('pageerror',e=>result.pageErrors.push(String(e)));await p.goto(url);return{p,ctx};}
const state=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('optracall.issue170.memberpack.demo.v01')));
try{
 {
 const {p,ctx}=await fresh();
 await p.locator('[data-view="compare"]').first().click();
 await p.locator('[data-dec-id="D06"][data-dec-val="D06-B"]').click();
 await p.locator('[data-view="task"]').first().click();await p.locator('#btn-open-drawer').click();await p.locator('#drawer-confirm').click();
 await p.locator('#btn-sim-revoke').click();
 const s=await state(p);result.cases.push({name:'D06-B-auto-cancel-selected',state:s,manualCancelButtonVisible:await p.locator('#btn-send-cancel').isVisible(),counterexample:s.decisions.D06==='D06-B'&&s.work.localStatus!=='cancel_pending'&&s.work.revokedFrozen});
 await p.screenshot({path:out+'/D06-auto-cancel-selected-but-not-sent-1440.png'});await ctx.close();
 }
 {
 const {p,ctx}=await fresh();
 await p.locator('#sel-scheme').selectOption('C');await p.locator('#btn-rail-ent-switch').click();
 await p.locator('#sel-scheme').selectOption('B1');
 const s=await state(p),enabled=await p.locator('#btn-open-drawer').isEnabled();result.cases.push({name:'D04-B-switch-off-then-B1',state:s,drawerButtonEnabled:enabled,counterexample:s.decisions.D04==='D04-B'&&!s.enterpriseSwitchEnabled&&enabled});
 await p.locator('#btn-open-drawer').click();await p.screenshot({path:out+'/D04-project-switch-off-but-B1-drawer-opens-1440.png'});await ctx.close();
 }
 {
 const {p,ctx}=await fresh();await p.locator('[data-view="compare"]').first().click();await p.locator('[data-dec-id="D07"][data-dec-val="D07-B"]').click();await p.locator('[data-view="task"]').first().click();await p.locator('#sel-scope').selectOption('construction-owner');
 const s=await state(p),title=await p.locator('#top-readiness-text').innerText();result.cases.push({name:'D07-B-owner-restriction-selected',state:s,readiness:title,counterexample:s.decisions.D07==='D07-B'&&title.includes('现行豁免')});
 await p.screenshot({path:out+'/D07-owner-restriction-selected-but-owner-exempt-1440.png'});await ctx.close();
 }
 if(result.cases.some(c=>c.counterexample))process.exitCode=1;
}catch(e){result.harnessError={message:String(e),stack:e.stack};process.exitCode=2;}
finally{await fs.writeFile(out+'/demo-decisions-probe.json',JSON.stringify(result,null,2)+'\n');await browser.close();await new Promise(r=>server.close(r));}
