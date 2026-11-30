import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash,randomUUID } from 'node:crypto';
import path from 'node:path';
import { prepareSemanticAdoptionAssets } from '../followup-c506/source/src/host/semantic-adoption-assets.ts';
const source=path.resolve(import.meta.dirname,'../followup-c506/source');
const fixture=path.resolve(import.meta.dirname,'fixture');
await mkdir(path.join(fixture,'evidence'),{recursive:true});
for (const directory of ['inputs','snapshots','tmp'])await mkdir(path.join(fixture,directory),{recursive:true});
const definition=JSON.parse(await readFile(path.join(source,'openspec/changes/fourbase-l2-rollout/assets/adoption-sc01s-v0.2/sources.json'),'utf8'));
const sources:any={};
for (const [key,value]of Object.entries(definition.sources) as [string,any][]){
 const original=await readFile(path.join(source,value.path));
 if(createHash('sha256').update(original).digest('hex')!==value.sha256)throw new Error('fixed public input hash mismatch:'+key);
 const target=path.join(fixture,'inputs','approved-public-'+key+path.extname(value.path));await writeFile(target,original,{flag:'wx'});sources[key]={path:target,sha256:value.sha256};
}
const configuration={id:randomUUID(),revision:1,name:'Synthetic graph fixture; no provider invoked',provider:'openai-compatible',model:'synthetic-graph-only',baseUrl:'http://127.0.0.1:1'} as any;
const assets=await prepareSemanticAdoptionAssets({dataRoot:path.join(fixture,'asset-root'),projectsRoot:path.join(fixture,'projects-root'),projectName:'Independent public synthetic graph engineering fixture',publishedBy:'Independent synthetic engineering fixture',sources,configurationRef:{id:configuration.id,revision:1},configurationSnapshot:()=>configuration});
const result={scope:'Only public deidentified definitions and explicitly synthetic scene, original Stores; no raw corporate/model/account/Provider',sourceCandidate:'c506f9fe1dab3b521c86e78ebd2e5fb181dc8d0c',fixture,source,refs:assets.refs,analysisInput:assets.analysisInput,sourceBytes:assets.sourceBytes,sources,nodeBinary:process.execPath,providerRequests:0};
await writeFile(path.join(fixture,'evidence','independent-store-receipt.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({fixture,projectId:assets.project.id,metricRefs:assets.refs.metrics.length,method:assets.refs.method,sourceCandidate:result.sourceCandidate,providerRequests:0},null,2));
