import { mkdir,writeFile,symlink } from 'node:fs/promises';
import { findLatestLocalAssetMcpObservation } from '/workspace/OptraCall-168-r1-second-review/src/host/local-asset-mcp-observation.ts';
const root='/workspace/issue168-r1-second-independent/scan-errors';await mkdir(root+'/native',{recursive:true});await mkdir(root+'/project/020_clean',{recursive:true});
const ts='2026-12-01T00:00:00.000Z',file=root+'/native/session.jsonl';
const header=JSON.stringify({type:'session',version:3,id:'safe',timestamp:ts,cwd:root+'/project/020_clean'})+'\n';await writeFile(file,header);
const project=(f:string):any=>[{id:'p',rootPath:root+'/project',tasks:[{id:'t',createdAt:ts,updatedAt:ts,sessionDirectory:root+'/native',sessionFile:f}]}];
await symlink(file,root+'/native/link.jsonl');await writeFile(root+'/native/unsupported.jsonl',header.replace('"version":3','"version":999'));await writeFile(root+'/native/invalid.jsonl','broken\n');
const result:any={};
for(const[name,f]of[['valid',file],['missing',root+'/native/missing.jsonl'],['symlink',root+'/native/link.jsonl'],['unsupported',root+'/native/unsupported.jsonl'],['malformed',root+'/native/invalid.jsonl']])result[name]=await findLatestLocalAssetMcpObservation(project(f));
const c=new AbortController();const pending=findLatestLocalAssetMcpObservation(project(file),{signal:c.signal});setTimeout(()=>c.abort(),0);
try{result.midReadAbort={resolved:await pending,signalAborted:c.signal.aborted};}catch(e){result.midReadAbort={rejected:String(e),signalAborted:c.signal.aborted};}
await writeFile('/workspace/issue168-r1-second-independent/raw/scan-errors.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
