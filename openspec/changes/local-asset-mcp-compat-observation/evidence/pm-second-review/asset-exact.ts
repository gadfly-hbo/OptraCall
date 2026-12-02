import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { startTestHost } from '/workspace/OptraCall-168-r1-second-review/tests/fixtures/host-process.ts';
import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const root='/workspace/issue168-r1-second-independent',source='/workspace/OptraCall-168-r1-second-review',port=4475;
const host=await startTestHost({dataRoot:root+'/ui/data',projectsRoot:root+'/ui/projects',uiPort:port,cwd:source});const preview=spawn(process.execPath,['scripts/frontend.mjs','preview','--port='+port],{cwd:source,env:{...process.env,OPTRACALL_HOST_PORT:String(host.port)},stdio:'pipe'});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1440,height:1000}});
try{
 for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:'+port)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 await page.goto('http://127.0.0.1:'+port);await page.getByRole('button',{name:'零调用合成任务 0',exact:true}).click();await page.getByRole('button',{name:'查看依据',exact:true}).click();await page.getByRole('button',{name:'读取准确版本',exact:true}).waitFor();await page.getByRole('button',{name:'读取准确版本',exact:true}).click();await page.getByRole('dialog').getByText('R1_INDEPENDENT_EXACT_ENTERPRISE_BODY',{exact:false}).waitFor();
 const e:any={time:new Date().toISOString(),text:await page.getByRole('dialog').innerText()};await page.screenshot({path:root+'/ui/shots/assets-exact-verified-1440-light.png',fullPage:true});await page.keyboard.press('Escape');e.escapeClosed=await page.getByRole('dialog').count()===0;e.focus=await page.evaluate(()=>document.activeElement?.textContent);await writeFile(root+'/raw/assets-exact-verified.json',JSON.stringify(e,null,2));console.log(JSON.stringify(e,null,2));
}finally{await browser.close();preview.kill('SIGTERM');await host.close();}
