import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const out='/workspace/issue170-first-independent';
const url='http://127.0.0.1:8874/member-pack-external-dispatch-design/ui-demo.html';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const report={errors:[],network:[],checks:[],screens:[]};
page.on('pageerror',e=>report.errors.push(String(e)));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:8874/'))report.network.push(r.url());});
const go=async view=>{if(page.viewportSize().width<=760){await page.locator('#btn-mobile-menu').click();await page.locator(`[data-mobile-view="${view}"]`).click();}else await page.locator(`.rail .nav a[data-view="${view}"]`).click();};
const shot=async name=>{await page.screenshot({path:`${out}/screenshots/${name}.png`,fullPage:false});report.screens.push(name);};
await page.goto(url);await page.locator('#btn-reset').click();
for(const [w,h] of [[1440,1000],[1024,900],[390,844]])for(const theme of ['light','dark']){
 await page.setViewportSize({width:w,height:h});
 if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#btn-theme').click();
 for(const view of ['task','compare','setup']){
  await go(view);
  report.checks.push({view,w,theme,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)});
  await shot(`${view}-${w}-${theme}`);
 }
 await go('task');
 await page.locator('#btn-open-drawer').click();
 report.checks.push({w,theme,drawerWidth:(await page.locator('#dispatch-drawer').boundingBox()).width,inert:await page.locator('#shell').evaluate(e=>e.inert)});
 await shot(`drawer-${w}-${theme}`);
 await page.keyboard.press('Escape'); await page.waitForTimeout(50);
 report.checks.push({w,theme,focus:await page.evaluate(()=>document.activeElement.id)});
}
await page.setViewportSize({width:1440,height:1000});await page.locator('#btn-reset').click();
await page.locator('#btn-open-drawer').click();
fs.writeFileSync(`${out}/logs/demo-preview-default.txt`,await page.locator('#preview-body').innerText());
await page.locator('#f-disclose-def').check();
fs.writeFileSync(`${out}/logs/demo-preview-definition.txt`,await page.locator('#preview-body').innerText());
await page.locator('#drawer-cancel').click();
report.checks.push({cancelZeroWork:await page.evaluate(()=>JSON.parse(sessionStorage.getItem('optracall.issue170.memberpack.demo.v01')).work===null)});
await page.locator('#btn-open-drawer').click();await page.locator('#drawer-confirm').click();
await page.locator('#btn-sim-cloud').click();report.checks.push({notAutoPulled:(await page.locator('#main').innerText()).includes('已发布，尚未拉取')});
await page.locator('#btn-manual-pull').click();await page.locator('#btn-review-supplement').click();
fs.writeFileSync(`${out}/logs/demo-control-page.txt`,await page.locator('#main').innerText());
await page.locator('#btn-sim-revoke').click();await shot('revoked-1440');
await page.locator('#btn-send-cancel').click();await page.locator('#btn-manual-pull').click();await shot('cancel-confirmed-1440');
await page.locator('#btn-reset').click();await page.locator('#sel-scheme').selectOption('A');await shot('a-blocked-1440');
await page.locator('#btn-go-internal').click();report.checks.push({aInternal:true});
await page.locator('#sel-scheme').selectOption('B1');await page.locator('#sel-scope').selectOption('allowlist');await shot('b1-allowlist-blocked');
await page.locator('#sel-scheme').selectOption('B2');await page.locator('#btn-open-drawer').click();report.checks.push({b2Blank:(await page.locator('#f-goal').inputValue())===''});await page.locator('#btn-fill-leak-test').click();await shot('b2-warning-1440');await page.locator('#drawer-cancel').click();
await page.locator('#sel-scheme').selectOption('C');await page.locator('#btn-rail-ent-switch').click();await shot('c-authority-disabled');
await page.locator('#sel-scheme').selectOption('B2');report.checks.push({b2AllowsWithAuthorityDisabled:await page.locator('#btn-open-drawer').isVisible()});await shot('b2-authority-disabled');
await page.locator('#sel-scope').selectOption('construction-owner');await page.locator('#btn-open-drawer').click();await shot('construction-owner-warning');await page.keyboard.press('Escape');
await page.goto('http://127.0.0.1:8874/agent-brain-external-collaboration/v0.5/ui-demo.html');await shot('frozen-v05-1440');
fs.writeFileSync(`${out}/logs/browser-review.json`,JSON.stringify(report,null,2));await browser.close();
