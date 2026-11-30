import { spawn } from 'node:child_process';
import { mkdirSync,writeFileSync } from 'node:fs';
import path from 'node:path';
import { fixture, ROOT, REPO } from './receiver-probe.ts';
const f=await fixture('normal-runhost');f.addIssue(7);f.add(7,'claim');await f.run(7);
const local=path.join(f.dir,'host');mkdirSync(local,{recursive:true});const file=path.join(local,'receivers.json');writeFileSync(file,JSON.stringify(f.config),{mode:0o600});
const p=spawn('/home/agent/.npm/_npx/8f41b8c1dcbbced9/node_modules/node/bin/node',[path.join(ROOT,'runhost-entry.ts'),'--port=0','--ui-port=51888',`--data-root=${local}/data`,`--projects-root=${local}/projects`,`--cloud-receiver-config=${file}`],{cwd:path.join(ROOT,'worktree'),env:{...process.env,REVIEW_UPSTREAM_URL:f.baseUrl,TMPDIR:path.join(ROOT,'tmp')}});
let stdout='',stderr='',finished=false; p.stderr.on('data',b=>stderr+=b);
const observations:any[]=[];
try{const ready:any=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Host startup timeout')),45000);p.stdout.on('data',b=>{stdout+=b;const line=stdout.split('\n').find(s=>s.includes('host-ready'));if(line&&!finished){finished=true;clearTimeout(timer);resolve(JSON.parse(line));}});p.on('exit',c=>{if(!finished){clearTimeout(timer);reject(Error(`Early host exit ${c}`));}});});
const request=async(route:string,method='GET',body?:unknown)=>{const r=await fetch(`http://127.0.0.1:${ready.port}${route}`,{method,headers:{'x-optracall-client':'1',origin:'http://localhost:51888','content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};};
const count=()=>stderr.split('\n').filter(s=>s.includes('synthetic-github-read')).length;
const startupReads=count(),settings=await request('/api/external-dispatch/settings');const pageReads=count();
const saved:any=await request('/api/service-connections/github','PUT',{expectedRevision:0,config:{scopes:['read'],repositories:[REPO]},credentials:{accessToken:'SYNTHETIC_MAIN_CONFIG_TOKEN'}});
const verified=await request('/api/service-connections/github/verify','POST',{expectedRevision:saved.body.connection.revision});const beforeCheck=count();
const checked=await request('/api/external-dispatch/receiver-check','POST',{repositoryId:REPO});const afterCheck=count();const settingsAfter=await request('/api/external-dispatch/settings');const afterView=count();
observations.push({name:'normal-runHost-config-and-explicit-check',ready,startupReads,settings,pageReads,savedStatus:saved.status,verifiedStatus:verified.status,check:checked,requestsDuringCheck:afterCheck-beforeCheck,settingsAfter,requestsDuringSettingsAfter:afterView-afterCheck,fixture:f.dir,note:'Normal runHost CLI/local 0600 registry; no createHost ready/config injection. Only public-network boundary mapped to local synthetic platform/MCP. Signature/protection/run facts remain synthetic.'});
}catch(e){observations.push({name:'normal-runHost-config-and-explicit-check',probeError:(e as any).message,stack:(e as any).stack});}finally{p.kill('SIGTERM');await new Promise<void>(r=>{p.once('exit',()=>r());setTimeout(()=>{p.kill('SIGKILL');r();},10000).unref();});writeFileSync(path.join(ROOT,'raw/runhost.stdout'),stdout);writeFileSync(path.join(ROOT,'raw/runhost.stderr'),stderr);writeFileSync(path.join(ROOT,'runhost-observations.json'),JSON.stringify(observations,null,2)+'\n');await f.close();}
console.log(JSON.stringify(observations,null,2));
