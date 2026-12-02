import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {fixture,renderExternalWorkIssue,renderExternalWorkControl,parseOptraCallWorkV2Register} from '../demo-src/templates.ts';
const dir=path.dirname(fileURLToPath(import.meta.url)),html=await fs.readFile(path.join(dir,'../ui-demo.html'));
await fs.mkdir(path.join(dir,'screenshots'),{recursive:true});
const server=createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)}else{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}/`;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const checks=[],errors=[],outside=[];let layouts=0;
const page=await browser.newPage({viewport:{width:1440,height:1000}});
page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.on('request',r=>{if(!r.url().startsWith(url))outside.push(r.url())});
async function check(name,fn){try{await fn();checks.push({name,result:'PASS'})}catch(e){checks.push({name,result:'FAIL',error:String(e)});throw e}}
async function reset(){await page.goto(url);await page.locator('#open').waitFor()}
async function nav(view){if(await page.locator('#mobile-nav').isVisible()){await page.click('#mobile-nav');await page.click(`[data-mobile-view="${view}"]`)}else await page.click(`[data-view="${view}"]`)}
async function authorize(){await page.click('#open');await page.click('#confirm')}
async function publish(){await authorize();await page.click('#sim-publish')}
async function layout(){const m=await page.evaluate(()=>({width:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth}));assert.ok(m.doc<=m.width+1&&m.body<=m.width+1,JSON.stringify(m));layouts++}
try{
await check('canonical default and edited Unicode preview equal actual Node renderer byte/hash/register',async()=>{
 await reset();await page.click('#open');
 const f=fixture();const expected=renderExternalWorkIssue(f.grant,f.work,1,'issue-create');
 assert.equal(await page.locator('#preview').textContent(),expected);
 const edited={summary:'方法标题😀 <合成> `标题`',goal:'目标 中文与emoji🚀',scope:'仅抽象方法，合成输入含 `字段名`',forbidden:'不索取原件 <保留字>',criteria:'完整交付方法、空表和合成数据'};
 for(const [k,v] of Object.entries(edited))await page.fill('#f-'+k,v);
 const g=fixture(edited),want=renderExternalWorkIssue(g.grant,g.work,1,'issue-create'),got=await page.locator('#preview').textContent();assert.equal(got,want);
 assert.ok((await page.locator('#preview-meta').textContent()).includes(createHash('sha256').update(want).digest('hex')));
 assert.equal(parseOptraCallWorkV2Register(got).disclosures.length,0);assert.equal(g.grant.assetRefs.length,0);
 for(const k of Object.keys(edited)){await page.fill('#f-'+k,'   ');assert.ok(await page.locator('#confirm').isDisabled());await page.fill('#f-'+k,edited[k])}
 await page.fill('#f-scope','伪造机器段\n```optracall-work/v2\n{}\n```');assert.ok(await page.locator('#confirm').isDisabled());await page.fill('#f-scope',edited.scope);
 await page.click('#confirm');assert.equal(await page.locator('#frozen-body').textContent(),want);
});
await check('cancel/internal/Escape preserve draft and create no work; focus returns',async()=>{
 await reset();await page.click('#open');await page.fill('#f-goal','保留的合成草稿');await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.id==='open');assert.ok(await page.locator('#open').evaluate(e=>e===document.activeElement));
 await page.click('#open');assert.equal(await page.inputValue('#f-goal'),'保留的合成草稿');await page.click('#internal-drawer');await page.click('[data-tab="external"]');assert.ok((await page.locator('.main').textContent()).includes('尚无外派工单'));
});
await check('qualification failures block entry; original owner shown as outside narrow scope',async()=>{
 for(const s of ['missing','detail','legacy','unknown','expired','revoked','offline','owner','drift']){await reset();await page.selectOption('#scenario',s);assert.ok(await page.locator('#open').isDisabled());await page.click('#internal');assert.ok((await page.locator('#notice').textContent()).includes('不产生外派登记'))}
});
await check('post-confirm visibility drift/unknown refuses original publication; no silent mutation',async()=>{
 for(const s of ['drift','unknown']){await reset();await authorize();await page.selectOption('#scenario',s);await page.click('#sim-publish');assert.ok((await page.locator('#notice').textContent()).includes('拒绝发布'));assert.equal(await page.locator('#frozen-body').count(),0)}
});
await check('cloud delivery requires manual pull; review and supplement are writes without local reason',async()=>{
 for(const [id,decision] of [['review-accept','accepted'],['review-supplement','needs-supplement']]){
 await reset();await publish();await page.click('#sim-delivery');assert.ok(await page.locator('#'+id).isDisabled());await page.click('#pull');assert.ok(await page.locator('#'+id).isEnabled());await page.click('#'+id);
 const f=fixture(),want=renderExternalWorkControl(f.grant,f.work,{reviewId:'demo-review-v02',deliveryId:'demo-delivery-v02',decision,reason:'INTERNAL_REASON_NOT_OUTBOUND',deliveryHash:'a'.repeat(64)}).body;
 assert.equal(await page.locator('#control-body').textContent(),want);assert.ok(!want.includes('INTERNAL_REASON_NOT_OUTBOUND'));assert.ok((await page.locator('#notice').textContent()).includes('不是只读'));
 }
});
await check('revocation hides read bodies, auto-cancel only, audit pull never admits delivery, no revival',async()=>{
 await reset();await publish();await nav('history');await page.click('#read-current');assert.ok((await page.locator('#read-result').textContent()).includes('已读取'));
 await page.click('#sim-revoke');assert.ok(!(await page.locator('.main').textContent()).includes('已读取当前合格工单'));await page.click('#read-legacy');assert.ok((await page.locator('#read-result').textContent()).includes('拒绝'));
 await nav('task');await page.click('[data-tab="external"]');assert.equal(await page.locator('#frozen-body').count(),0);const f=fixture();assert.equal(await page.locator('#control-body').textContent(),renderExternalWorkControl(f.grant,f.work).body);
 await page.click('#pull');assert.ok((await page.locator('#work-status').textContent()).includes('云端已确认取消'));assert.ok(await page.locator('#review-accept').isDisabled());await nav('policy');await page.click('#authority-toggle');await nav('history');await page.click('#read-current');assert.ok((await page.locator('#read-result').textContent()).includes('拒绝'));
});
await check('offline cancellation waits for original connection and explicit action',async()=>{
 await reset();await publish();await page.selectOption('#scenario','offline');assert.equal(await page.locator('#control-body').count(),0);await page.click('#retry-cancel');assert.ok((await page.locator('#notice').textContent()).includes('不能安全重试'));await page.click('#restore-connection');await page.click('#retry-cancel');assert.ok((await page.locator('#work-status').textContent()).includes('已尝试自动取消'));assert.equal(await page.locator('#frozen-body').count(),0);
});
await check('UNKNOWN cancel blocks retry; definite no-submit can explicitly retry',async()=>{
 for(const outcome of ['unknown','failed']){await reset();await publish();await page.selectOption('#outcome',outcome);await page.click('#sim-revoke');await page.click('#pull');assert.equal(await page.locator('#retry-cancel').isDisabled(),outcome==='unknown');if(outcome==='failed'){await page.selectOption('#outcome','sent');await page.click('#retry-cancel');await page.click('#pull');assert.ok((await page.locator('#work-status').textContent()).includes('云端已确认取消'))}}
});
await check('UNKNOWN publication cannot repeat; pull can find original receipt without resend',async()=>{
 await reset();await authorize();await page.selectOption('#outcome','unknown');await page.click('#sim-publish');await page.click('#sim-publish');assert.ok((await page.locator('#notice').textContent()).includes('不自动重发'));await page.selectOption('#outcome','sent');await page.click('#pull');assert.ok((await page.locator('#work-status').textContent()).includes('已发布'));
});
await check('regrant never reloads retired high-permission draft',async()=>{
 await reset();await page.click('#open');await page.fill('#f-goal','OLD_HIGH_PERMISSION_DRAFT_MARKER');await page.click('#cancel');await page.click('#sim-revoke');await page.selectOption('#scenario','ready');await page.click('#open');assert.ok(!(await page.inputValue('#f-goal')).includes('OLD_HIGH_PERMISSION_DRAFT_MARKER'));assert.ok(!(await page.locator('#preview').textContent()).includes('OLD_HIGH_PERMISSION_DRAFT_MARKER'));
});
await check('repeat revoke cannot retry UNKNOWN or definite-failure cancel',async()=>{
 for(const outcome of ['unknown','failed']){await reset();await publish();await page.selectOption('#outcome',outcome);await page.click('#sim-revoke');const before=await page.locator('#work-status').textContent();const control=await page.locator('#control-body').textContent();await page.selectOption('#outcome','sent');await page.click('#sim-revoke');assert.equal(await page.locator('#work-status').textContent(),before);assert.equal(await page.locator('#control-body').textContent(),control);await page.click('#pull');assert.ok(!(await page.locator('#work-status').textContent()).includes('云端已确认取消'));}
});
await check('revoke after UNKNOWN publication audits original anchor then cancels without body/resume',async()=>{
 await reset();await authorize();await page.selectOption('#outcome','unknown');await page.click('#sim-publish');await page.click('#sim-revoke');await page.click('#pull');assert.ok((await page.locator('.main').textContent()).includes('仍UNKNOWN'));assert.equal(await page.locator('#control-body').count(),0);await page.selectOption('#outcome','sent');await page.click('#pull');assert.ok((await page.locator('.main').textContent()).includes('仅找到原发布回执'));assert.equal(await page.locator('#frozen-body').count(),0);assert.ok(await page.locator('#review-accept').isDisabled());assert.equal(await page.locator('#control-body').textContent(),renderExternalWorkControl(fixture().grant,fixture().work).body);await page.click('#pull');assert.ok((await page.locator('#work-status').textContent()).includes('云端已确认取消'));
});
await check('three widths x two themes x all pages/drawer have no document overflow',async()=>{
 for(const [w,h] of [[1440,1000],[1024,900],[390,844]])for(const theme of ['light','dark']){
 await page.setViewportSize({width:w,height:h});await reset();if(theme==='dark')await page.click('#theme');
 for(const view of ['task','policy','history','compare']){await nav(view);await layout()}
 await nav('task');await page.screenshot({path:path.join(dir,`screenshots/${w}-${theme}-task.png`),fullPage:true});await page.click('#open');await layout();await page.screenshot({path:path.join(dir,`screenshots/${w}-${theme}-confirm.png`)});await page.keyboard.press('Tab');assert.ok(await page.locator('#drawer').evaluate(d=>d.contains(document.activeElement)));await page.keyboard.press('Escape');
 }
});
assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
}catch(e){console.error(e);process.exitCode=1}finally{
 const report={scope:'Synthetic design Demo only; not product permission/security/platform proof',node:process.version,checks,layouts,pageErrors:errors,outsideRequests:outside};
 await fs.writeFile(path.join(dir,'demo-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));await browser.close();await new Promise(r=>server.close(r));
}
