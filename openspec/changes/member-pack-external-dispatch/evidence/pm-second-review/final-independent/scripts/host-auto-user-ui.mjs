import fs from 'node:fs/promises';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const root='/workspace/issue176-pm-final-independent/raw/fixed-binding-epoch-sdk';
const fixture=JSON.parse(await fs.readFile('/workspace/issue176-pm-final-independent/raw/fixed-binding-epoch-product/fixture.json','utf8'));
const evidence=JSON.parse(await fs.readFile(root+'/observations.json','utf8'));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.goto(`${fixture.origin}/?view=chat&project=${fixture.consumer.id}&task=${evidence.taskId}`);
  const article=page.locator('article.message.user').filter({hasText:'SYNTHETIC_OLD_BINDING_TOOL_BODY_176'});
  await article.waitFor();
  await article.scrollIntoViewIfNeeded();
  await article.getByRole('button',{name:'展开全文',exact:true}).click();
  await fs.writeFile(root+'/host-auto-user-ui-expanded-dom.txt',await article.innerText());
  await page.screenshot({path:root+'/host-auto-user-old-context-expanded.png'});
  console.log(JSON.stringify({candidate:evidence.candidate,oldHostAutoUserArticleCount:await article.count(),oldGoalInUserArticle:(await article.innerText()).includes('SYNTHETIC_OLD_BINDING_TOOL_BODY_176')}));
} finally { await browser.close(); }
