import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {writeFile,readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'node:http';
const root=path.resolve('.local/independent-final');await mkdir(path.join(root,'screens'),{recursive:true});
const demoServer=createServer(async(req,res)=>{if(req.url?.split('?')[0]!=='/frozen-demo.html'){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end(await readFile(path.join(root,'frozen-demo.html')))});await new Promise(r=>demoServer.listen(4302,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--no-process-singleton']});
const results={candidate:'715a9c406a38b1b5ceec0b02d8eea3d4076e5469',browser:await browser.version(),views:[],interactions:[],errors:[],requests:[],responses:[]};
const sizes=[{width:1440,height:1000},{width:1024,height:900},{width:390,height:844}];
async function capture(page,name,selector){
 const el=page.locator(selector);await el.evaluate(e=>e.scrollIntoView({block:'start'}));
 await page.screenshot({path:path.join(root,'screens',name+'.png')});
 await el.screenshot({path:path.join(root,'screens',name+'-section.png')});
 const dom=await el.evaluate(e=>({text:e.innerText,outer:e.outerHTML,viewport:{width:innerWidth,scrollWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth},css:{display:getComputedStyle(e).display},cards:[...e.querySelectorAll('.ed-card,.card')].map(c=>({title:c.querySelector('h2')?.innerText,rect:{x:c.getBoundingClientRect().x,y:c.getBoundingClientRect().y,width:c.getBoundingClientRect().width,height:c.getBoundingClientRect().height},css:{background:getComputedStyle(c).backgroundColor,border:getComputedStyle(c).border,borderRadius:getComputedStyle(c).borderRadius}}))}));
 results.views.push({name,...dom});
}
try{
 const demo=await browser.newPage({viewport:sizes[0]});await demo.goto('http://127.0.0.1:4302/frozen-demo.html#setup');
 await demo.getByRole('button',{name:'查看连接检查说明',exact:true}).click();if(!await demo.locator('dialog').isVisible())throw Error('Demo dialog absent');await demo.keyboard.press('Escape');if(await demo.locator('dialog').isVisible())throw Error('Demo Escape failed');results.interactions.push({demoConnectionDialogAndEscape:true});
 for(const size of sizes){await demo.setViewportSize(size);for(const theme of ['light','dark']){if(await demo.locator('html').getAttribute('data-theme')!==theme)await demo.getByRole('button',{name:'切换明暗主题',exact:true}).click();await capture(demo,`demo-${size.width}-${theme}`,'#main');}}
 const scene=demo.locator('#scene');console.log('Demo scene options',await scene.locator('option').allTextContents());
 const option=await scene.locator('option').evaluateAll(es=>es.find(e=>e.textContent.includes('云端接单未启用'))?.value);if(option){await scene.selectOption(option);await capture(demo,'demo-not-enabled-390-dark','#main');results.interactions.push({demoNotEnabled:option});}
 await demo.close();
 for(const state of ['unconfigured','real-connector']){
  const page=await browser.newPage({viewport:sizes[0]});page.on('pageerror',e=>results.errors.push({state,message:e.message}));page.on('console',m=>{if(m.type()==='error')results.errors.push({state,message:m.text()})});
  page.on('request',r=>{if(r.url().includes('/api/'))results.requests.push({state,url:r.url(),method:r.method(),body:r.postData()})});page.on('response',async r=>{if(r.url().includes('/receiver-check'))results.responses.push({state,status:r.status(),body:await r.json()})});
  const evidenceBefore=(await readFile(path.join(root,'platform-evidence.jsonl'),'utf8').catch(()=>''));
  await page.goto(`http://127.0.0.1:${state==='unconfigured'?4294:4300}`);await page.getByRole('button',{name:'设置',exact:true}).click();await page.getByRole('button',{name:'连接配置',exact:true}).click();await page.getByRole('heading',{name:'GitHub 云端接单器',exact:true}).waitFor();
  if(state==='real-connector'){
   const evidenceAfter=await readFile(path.join(root,'platform-evidence.jsonl'),'utf8').catch(()=>'');if(evidenceAfter!==evidenceBefore)throw Error('page load caused upstream evidence read');
   results.interactions.push({noAutomaticPlatformEvidenceRead:true});await capture(page,'product-not-checked-1440-light','.ed-settings');
  }
  const response=page.waitForResponse(r=>r.url().endsWith('/receiver-check'));await page.getByRole('button',{name:'核对云端接单器',exact:true}).click();const actual=await(await response).json();
  if(actual.cloudReceiver.ready!==(state==='real-connector'))throw Error('unexpected ready state '+JSON.stringify(actual));await page.getByRole('button',{name:'核对云端接单器',exact:true}).waitFor();
  results.interactions.push({state,afterExplicitClick:actual,postCount:results.requests.filter(r=>r.state===state&&r.method==='POST').length});
  for(const size of sizes){await page.setViewportSize(size);for(const theme of ['light','dark']){const current=await page.locator('.app').getAttribute('data-theme');if(current!==theme)await page.getByRole('button',{name:theme==='dark'?'切换为深色':'切换为浅色',exact:true}).click();await capture(page,`product-${state==='real-connector'?'ready':state}-${size.width}-${theme}`,'.ed-settings');}}
  if(state==='real-connector'){
   for(const mode of ['canonical401','canonical403','missing-seal','protection403','canonical404']){
    await writeFile(path.join(root,'platform-mode.txt'),mode+'\n');const next=page.waitForResponse(r=>r.url().endsWith('/receiver-check'));await page.getByRole('button',{name:'核对云端接单器',exact:true}).click();const result=await(await next).json();if(result.cloudReceiver.ready!==(mode==='canonical404'))throw Error('failure recovery mismatch '+mode);await page.getByRole('button',{name:'核对云端接单器',exact:true}).waitFor();await capture(page,`product-${mode}-390-dark`,'.ed-settings');results.interactions.push({mode,result});
   }
  }
  await page.close();
 }
}finally{await writeFile(path.join(root,'browser-matrix.json'),JSON.stringify(results,null,2));await browser.close();await new Promise(r=>demoServer.close(r));}
