import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
const dir='/workspace/issue176-r1-pm/demo-read'; await fs.mkdir(dir,{recursive:true});
const server=createServer(async (_q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');r.end(await fs.readFile('/workspace/issue176-first-independent/raw/frozen-demo.html'));});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const events=[];
for(const [width,height] of [[1440,1000],[1024,900],[390,844]]) for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width,height}}); await page.goto(url);
 if(theme==='dark')await page.locator('#theme').click();
 const prefix=`${width}-${theme}`;
 await page.screenshot({path:`${dir}/${prefix}-task.png`,fullPage:true});
 await page.locator('#open').click();
 events.push({prefix,drawer:await page.locator('#drawer').boundingBox(),body:await page.locator('#preview').textContent(),meta:await page.locator('#preview-meta').textContent(),backgroundInert:await page.locator('.shell').evaluate(e=>e.inert)});
 await page.screenshot({path:`${dir}/${prefix}-drawer.png`,fullPage:true});
 await page.locator('#drawer textarea').nth(1).fill('ROOT_DEMO_GOAL_CANCEL'); await page.keyboard.press('Escape'); events.push({prefix,escapeFocus:await page.evaluate(()=>document.activeElement?.id)});
 await page.locator('#open').click(); events.push({prefix,draftAfterCancel:await page.locator('#drawer textarea').nth(1).inputValue()}); await page.locator('#confirm').click();
 await page.locator('#sim-publish').click();await page.locator('#sim-revoke').click();
 await page.locator('[data-tab="external"]').click(); await page.screenshot({path:`${dir}/${prefix}-frozen.png`,fullPage:true});
 await page.locator('[data-view="policy"]').evaluate(e=>e.click());await page.screenshot({path:`${dir}/${prefix}-policy.png`,fullPage:true});
 await page.locator('[data-view="history"]').evaluate(e=>e.click());await page.locator('#read-legacy').click();await page.screenshot({path:`${dir}/${prefix}-history.png`,fullPage:true});
 await page.close();
}
await fs.writeFile(`${dir}/observations.json`,JSON.stringify(events,null,2)); await browser.close();server.close();
