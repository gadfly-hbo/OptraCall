from pathlib import Path
import subprocess
r=Path('/workspace/issue167-r2-independent/ci175-diagnosis')
for n in ['candidate','baseline']:
 gate=str(r/'runs'/(n+'-deterministic')/'gate');Path(gate).mkdir(parents=True,exist_ok=True)
 sha='74d824716cbca5f3066a55773d825473469578ab' if n=='candidate' else '52024598549d400f12a2d693ab17897dd76f7edb'
 for rel in ['src/agent/project-session.ts','src/host/native-session-snapshot.ts']:
  s=subprocess.check_output(['git','-C','/workspace/OptraCall-167-pm-sdk','show',sha+':'+rel]).decode()
  if rel.endswith('project-session.ts'):
   s="import * as ci175fs from 'node:fs/promises';\n"+s
   needle="      for (const target of current.managers) target.appendCustomEntry(RUN_ENTRY, { phase: 'settled'"
   start=s.index(needle)
   s=s[:start]+f'''      // Independent diagnostic: schedule the real existing settled append.
      const ci175Gate = {gate!r};
      if (await ci175fs.readFile(ci175Gate + '/armed','utf8').then(v=>v===id,()=>false)) {{
        await ci175fs.writeFile(ci175Gate + '/writer-ready', id);
        const ci175Deadline=Date.now()+10000;
        while (!await ci175fs.access(ci175Gate+'/reader-ready').then(()=>true,()=>false)) {{
          if(Date.now()>ci175Deadline) throw Error('ci175_reader_not_ready');
          await new Promise(resolve=>setTimeout(resolve,2));
        }}
      }}
'''+s[start:]
   needle='      run = undefined;\n      const state = snapshot();'
   s=s.replace(needle,"      if (await ci175fs.readFile(ci175Gate+'/armed','utf8').then(v=>v===id,()=>false)) await ci175fs.writeFile(ci175Gate+'/writer-done',id);\n"+needle)
  else:
   needle='  const before = await fs.lstat(file);'
   s=s.replace(needle,needle+f'''
  // Independent diagnostic: let the real settled append occur inside this read.
  const ci175Gate = {gate!r};
  if (new Error().stack?.includes('savedTaskHistory') && await fs.access(ci175Gate+'/writer-ready').then(()=>true,()=>false) && !await fs.access(ci175Gate+'/reader-ready').then(()=>true,()=>false)) {{
    await fs.writeFile(ci175Gate+'/reader-ready',JSON.stringify({{file,before:{{size:before.size,mtimeMs:before.mtimeMs,ctimeMs:before.ctimeMs,ino:before.ino,dev:before.dev}}}}));
    const ci175Deadline=Date.now()+10000;
    while (!await fs.access(ci175Gate+'/writer-done').then(()=>true,()=>false)) {{
      if(Date.now()>ci175Deadline) throw Error('ci175_writer_not_done');
      await new Promise(resolve=>setTimeout(resolve,2));
    }}
    const after=await fs.lstat(file);
    await fs.writeFile(ci175Gate+'/actual-append.json',JSON.stringify({{file,before:{{size:before.size,mtimeMs:before.mtimeMs,ctimeMs:before.ctimeMs}},after:{{size:after.size,mtimeMs:after.mtimeMs,ctimeMs:after.ctimeMs,ino:after.ino,dev:after.dev}}}}));
  }}''')
  (r/n/rel).write_text(s)
 s=(r/n/'.local/ci175-runtime.test.ts').read_text().replace("import { readFile } from 'node:fs/promises';","import { readFile, writeFile } from 'node:fs/promises';")
 s=s.replace('  releaseConfig();\n  const afterConfig',f"  await writeFile({gate!r}+'/armed', changed);\n  releaseConfig();\n  const afterConfig")
 (r/n/'.local/ci175-deterministic.test.ts').write_text(s)
