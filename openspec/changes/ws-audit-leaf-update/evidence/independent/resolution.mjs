import {createRequire} from 'node:module';
import fs from 'node:fs';
const r=createRequire('/workspace/OptraCall-177-ws-audit/package.json');
const lock=JSON.parse(fs.readFileSync('/workspace/OptraCall-177-ws-audit/package-lock.json'));
const parents=['@google/genai','openai'].map(name=>{
 const entry=lock.packages['node_modules/'+name];
 const parentRequire=createRequire(r.resolve(name));
 const resolved=parentRequire.resolve('ws');
 const actual=parentRequire('ws/package.json').version;
 const kind=['dependencies','optionalDependencies','peerDependencies'].find(k=>entry[k]?.ws);
 const range=entry[kind].ws;
 const floor=range.slice(1).split('.').map(Number),v=actual.split('.').map(Number);
 const compatible=v[0]===floor[0]&&(v[1]>floor[1]||v[1]===floor[1]&&v[2]>=floor[2]);
 if(!compatible||actual!=='8.23.0')throw Error(name);
 return {name,parentVersion:entry.version,kind,range,peerOptional:entry.peerDependenciesMeta?.ws?.optional??false,resolved,actual,compatible};
});
console.log(JSON.stringify({parents,wsLock:lock.packages['node_modules/ws'],nodeModulesPhysical:!fs.lstatSync('/workspace/OptraCall-177-ws-audit/node_modules').isSymbolicLink()},null,2));
