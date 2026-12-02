import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import esbuild from '/workspace/OptraCall-167-pm-sdk/node_modules/esbuild/lib/main.js';
const dir=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(dir,'../../../../..');
const built=await esbuild.build({entryPoints:[path.join(dir,'templates.ts')],bundle:true,write:false,format:'iife',globalName:'DemoTemplates',platform:'browser',
  banner:{js:'/* Design-only browser adapters: UTF-8 byte length and SHA-256; production source/SDK unchanged. */\nvar Buffer={byteLength:s=>new TextEncoder().encode(s).length};'},
  plugins:[{name:'design-only-node-crypto',setup(build){build.onResolve({filter:/^node:crypto$/},()=>({path:path.join(dir,'crypto.js')}));}}]});
const css=await fs.readFile(path.join(dir,'base.css'),'utf8'),app=await fs.readFile(path.join(dir,'app.js'),'utf8');
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>受控外派 · v0.2 设计确认 Demo</title><style>${css}</style></head><body><div id="app"></div><script>${built.outputFiles[0].text.replaceAll('</script','<\\/script')}</script><script>${app.replaceAll('</script','<\\/script')}</script></body></html>`;
await fs.writeFile(path.join(dir,'../ui-demo.html'),html);
const sources=['src/host/external-work-issue.ts','src/host/external-work-control.ts','src/host/external-work-v2.ts','src/host/external-work-types.ts'];
const map={role:'synthetic design only; no runtime changes',base:'c6372fcf1ea80d151ec98c5cd17cb216de7d3f92',sources:[],htmlSha256:createHash('sha256').update(html).digest('hex')};
for(const p of sources){const b=await fs.readFile(path.join(root,p));map.sources.push({path:p,sha256:createHash('sha256').update(b).digest('hex')});}
await fs.writeFile(path.join(dir,'../evidence/renderer-source-map.json'),JSON.stringify(map,null,2)+'\n');
