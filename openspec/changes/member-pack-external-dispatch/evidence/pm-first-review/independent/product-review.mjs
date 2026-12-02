import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const root='/workspace/issue176-first-independent/raw/product';const f=JSON.parse(await fs.readFile(root+'/fixture.json','utf8'));await fs.mkdir(root+'/screenshots',{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const observations=[];
for(const [width,height] of [[1440,1000],[1024,900],[390,844]])for(const theme of ['light','dark']){
const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>console.log('PAGEERROR '+e));const prefix=`${width}-${theme}${process.argv[2]?'-'+process.argv[2]:''}`;
await page.goto(`${f.origin}/?view=chat&project=${f.consumer.id}&task=${f.task.id}`);await page.getByRole('button',{name:'查看外派确认',exact:true}).waitFor();
if(theme==='dark')await page.getByRole('button',{name:'切换为深色',exact:true}).click();
await fs.writeFile(`${root}/${prefix}-task-dom.txt`,await page.locator('body').innerText());await page.screenshot({path:`${root}/screenshots/${prefix}-task.png`,fullPage:true});
const trigger=page.getByRole('button',{name:'查看外派确认',exact:true});await trigger.click();await page.locator('[data-testid="ed-zero-excerpt-locked"]').waitFor();
await page.locator('#ed-goal').fill('SYNTHETIC_DRAFT_CANCEL');await page.locator('#ed-scope').fill('  合成独立范围  ');await page.locator('#ed-forbidden').fill('不访问真实资料');await page.locator('#ed-criteria').fill('交回合成模板');
await page.screenshot({path:`${root}/screenshots/${prefix}-drawer-top.png`,fullPage:true});
await page.locator('.ed-drawer-body').evaluate(e=>{e.scrollTop=e.scrollHeight;});await page.screenshot({path:`${root}/screenshots/${prefix}-drawer-bottom.png`,fullPage:true});
const dialog=page.getByRole('dialog',{name:'确认外派范围'});const text=await dialog.innerText();await fs.writeFile(`${root}/${prefix}-drawer-dom.txt`,text);
observations.push({prefix,drawer:await dialog.boundingBox(),fields:await dialog.locator('textarea').count(),summaryField:await dialog.locator('#ed-summary').count(),rendererPre:await dialog.locator('pre').count(),hashDisplayed:/sha256|SHA256|UTF-8|字节数/.test(text),text,focusBeforeEscape:await page.evaluate(()=>document.activeElement?.id)});
await page.keyboard.press('Escape');await trigger.click();await page.locator('#ed-goal').waitFor();observations.push({prefix,goalAfterCancelReopen:await page.locator('#ed-goal').inputValue(),scopeAfterCancelReopen:await page.locator('#ed-scope').inputValue()});await page.keyboard.press('Escape');
await page.getByRole('button',{name:'外部协作',exact:true}).click();await page.screenshot({path:`${root}/screenshots/${prefix}-external-empty.png`,fullPage:true});await page.close();
}
await fs.writeFile(root+`/ui-observations${process.argv[2]?'-'+process.argv[2]:''}.json`,JSON.stringify(observations,null,2));await browser.close();
