import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const root='/workspace/issue169-resume-independent',output=root+'/output';
const html=await fs.readFile(root+'/source/openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html');
const server=createServer((req,res)=>{if(req.url!=='/'){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try {
 browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const page=await browser.newPage();
 await page.goto('http://127.0.0.1:'+server.address().port+'/#task/analysis');const structure=[];
 for(const [width,height] of [[1440,1000],[1024,900],[390,844]]){
  await page.setViewportSize({width,height});await page.screenshot({path:output+'/frozen-demo-task-'+width+'.png',fullPage:false});
  structure.push(await page.evaluate(()=>({viewport:innerWidth,bodyWidth:document.body.scrollWidth,rail:getComputedStyle(document.querySelector('.rail')).width,grid:getComputedStyle(document.querySelector('main .grid')).gridTemplateColumns,tabs:[...document.querySelector('.tabs').children].map(e=>e.textContent)})));
 }
 await fs.writeFile(output+'/demo-structure.json',JSON.stringify({scope:'FROZEN_DEMO_NOT_PRODUCT',source:'v0.5/ui-demo.html',at:new Date().toISOString(),structure},null,2)+'\n');
 console.log(JSON.stringify(structure));
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
