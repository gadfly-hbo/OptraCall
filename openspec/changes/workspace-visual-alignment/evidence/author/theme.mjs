import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox'],headless:true});
const results=[];
for(const [phase,port] of [['before',52602],['after',52605]]) {
 const context=await browser.newContext({colorScheme:'dark'}),page=await context.newPage();
 await page.goto(`http://127.0.0.1:${port}`);
 await page.getByRole('region',{name:'工作台首页',exact:true}).waitFor();
 const initial=await page.locator('.app').getAttribute('data-theme');
 if(phase==='after') {
  assert.equal(initial,'light');
  await page.getByRole('button',{name:'切换为深色',exact:true}).click();
  await page.getByRole('button',{name:'战略选择',exact:true}).click();
  assert.equal(await page.locator('.app').getAttribute('data-theme'),'dark');
  await page.reload();await page.locator('.app').waitFor();
  assert.equal(await page.locator('.app').getAttribute('data-theme'),'light');
 }
 results.push({phase,system:'dark',initial,expected:'light',matchesRequestedDefault:initial==='light'});await context.close();
}
await fs.writeFile(new URL('theme-facts.json',import.meta.url),JSON.stringify(results,null,2));
await browser.close();
