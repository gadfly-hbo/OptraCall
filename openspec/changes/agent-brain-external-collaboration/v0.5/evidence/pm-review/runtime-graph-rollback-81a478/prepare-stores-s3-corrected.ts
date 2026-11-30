import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash,randomUUID } from 'node:crypto';
import path from 'node:path';
import { prepareSemanticAdoptionAssets } from './source-81a478/src/host/semantic-adoption-assets.ts';
const source=path.resolve(import.meta.dirname,'./source-81a478');
const fixture=path.resolve(import.meta.dirname,'fixture-s3-corrected');
await mkdir(path.join(fixture,'evidence'),{recursive:true});
for (const directory of ['inputs','snapshots','tmp'])await mkdir(path.join(fixture,directory),{recursive:true});
const definition=JSON.parse(await readFile(path.join(source,'openspec/changes/fourbase-l2-rollout/assets/adoption-sc01s-v0.2/sources.json'),'utf8'));
const sources:any={};
for (const [key,value]of Object.entries(definition.sources) as [string,any][]){
 let original=await readFile(path.join(source,value.path));
 if(createHash('sha256').update(original).digest('hex')!==value.sha256)throw new Error('fixed public input hash mismatch:'+key);
 if(key==='analysisInput') original=await readFile(path.join(source,'openspec/changes/fourbase-l2-rollout/data/sc01-synthetic-v0.1/input.json'));
 if(key==='semantics'){const v=JSON.parse(original.toString());v.fieldRules=[{pointerPattern:'/orders/*/gross_amount_yuan',meaning:'本公开S3合成输入声明的退款前订单金额，仅作字段定位；适用条件按源说明保留。',metricNames:['terminal_sales_amount','net_retail_sales'],unit:'元'},{pointerPattern:'/orders/*/order_id',meaning:'合成订单身份，非金额。',metricNames:['terminal_sales_amount','retail_refund_amount','net_retail_sales'],unit:null},{pointerPattern:'/refunds/*/refund_amount_yuan',meaning:'本公开S3合成输入的退款事件金额，仅作字段定位。',metricNames:['retail_refund_amount','net_retail_sales'],unit:'元'},{pointerPattern:'/refunds/*/order_id',meaning:'退款关联的合成原订单身份，非金额。',metricNames:['terminal_sales_amount','retail_refund_amount','net_retail_sales'],unit:null}];v.statements=[{scope:'field',pointer:'/orders/0/gross_amount_yuan',text:'本fixture仅显式映射原公开S3字段，不重命名节点或伪造业务别名。'},{scope:'row-meaning',text:'合成订单及退款事件；没有真实主体。'},{scope:'business-time',text:'按原合成输入声明保留，未新增业务确认。'},{scope:'source-and-limitations',text:'公开脱敏定义与合成S3工程输入，非真实模型或经营采用。'}];original=Buffer.from(JSON.stringify(v,null,2)+'\n');}
 const target=path.join(fixture,'inputs','approved-public-'+key+path.extname(value.path));await writeFile(target,original,{flag:'wx'});sources[key]={path:target,sha256:createHash('sha256').update(original).digest('hex')};
}
const configuration={id:randomUUID(),revision:1,name:'Synthetic graph fixture; no provider invoked',provider:'openai-compatible',model:'synthetic-graph-only',baseUrl:'http://127.0.0.1:1'} as any;
const assets=await prepareSemanticAdoptionAssets({dataRoot:path.join(fixture,'asset-root'),projectsRoot:path.join(fixture,'projects-root'),projectName:'Independent public synthetic graph engineering fixture',publishedBy:'Independent synthetic engineering fixture',sources,configurationRef:{id:configuration.id,revision:1},configurationSnapshot:()=>configuration});
const result={scope:'Only public deidentified definitions and explicitly synthetic scene, original Stores; no raw corporate/model/account/Provider',sourceCandidate:'81a478d11a95d509e1be205d4d925dcc5a9df209',fixture,source,refs:assets.refs,analysisInput:assets.analysisInput,sourceBytes:assets.sourceBytes,sources,nodeBinary:process.execPath,providerRequests:0};
await writeFile(path.join(fixture,'evidence','independent-store-receipt.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({fixture,projectId:assets.project.id,metricRefs:assets.refs.metrics.length,method:assets.refs.method,sourceCandidate:result.sourceCandidate,providerRequests:0},null,2));
