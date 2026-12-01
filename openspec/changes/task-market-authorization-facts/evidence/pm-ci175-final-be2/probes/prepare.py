from pathlib import Path
import hashlib,json,subprocess
r=Path('/workspace/issue167-ci-final-independent');repo='/workspace/OptraCall-167-pm-sdk'
for name in ['replay','control']:
 root=r/name/'source'; (root/'node_modules').symlink_to(Path(repo)/'node_modules',target_is_directory=True)
 gate=r/name/'gate'; gate.mkdir()
 for rel in ['src/agent/project-session.ts','src/host/native-session-snapshot.ts']:
  p=root/rel;s=p.read_text()
  if rel.endswith('project-session.ts'):
   s="import * as reviewfs from 'node:fs/promises';\n"+s
   needle="      for (const target of current.managers) target.appendCustomEntry(RUN_ENTRY, { phase: 'settled'"
   assert s.count(needle)==1
   pos=s.index(needle)
   s=s[:pos]+f'''      const reviewGate = {str(gate)!r};
      const reviewArmed = await reviewfs.readFile(reviewGate + '/armed','utf8').then(v=>v===id,()=>false);
      if (reviewArmed) {{
        await reviewfs.writeFile(reviewGate+'/writer-ready', id);
        const end=Date.now()+10000;
        while (!await reviewfs.access(reviewGate+'/reader-ready').then(()=>true,()=>false)) {{
          if(Date.now()>end) throw Error('review_reader_not_ready');
          await new Promise(resolve=>setTimeout(resolve,2));
        }}
      }}
'''+s[pos:]
   needle='      run = undefined;\n      const state = snapshot();'
   assert s.count(needle)==1
   s=s.replace(needle,"      if (reviewArmed) await reviewfs.writeFile(reviewGate+'/writer-done',id);\n"+needle)
  else:
   needle='  const before = await fs.lstat(file);';assert s.count(needle)==1
   s=s.replace(needle,needle+f'''
  const reviewGate = {str(gate)!r};
  if (new Error().stack?.includes('savedTaskHistory') && await fs.access(reviewGate+'/writer-ready').then(()=>true,()=>false) && !await fs.access(reviewGate+'/reader-ready').then(()=>true,()=>false)) {{
    await fs.writeFile(reviewGate+'/reader-ready',JSON.stringify({{file,size:before.size,mtimeMs:before.mtimeMs,ctimeMs:before.ctimeMs}}));
    const end=Date.now()+10000;
    while (!await fs.access(reviewGate+'/writer-done').then(()=>true,()=>false)) {{
      if(Date.now()>end) throw Error('review_writer_not_done');
      await new Promise(resolve=>setTimeout(resolve,2));
    }}
    const after=await fs.lstat(file);
    await fs.writeFile(reviewGate+'/append.json',JSON.stringify({{file,before:{{size:before.size,mtimeMs:before.mtimeMs,ctimeMs:before.ctimeMs}},after:{{size:after.size,mtimeMs:after.mtimeMs,ctimeMs:after.ctimeMs}}}}));
  }}''')
  p.write_text(s)
 p=root/'tests/case-project-declarations-runtime.test.ts';s=p.read_text().replace("import { readFile } from 'node:fs/promises';","import { readFile, writeFile } from 'node:fs/promises';")
 needle='  releaseConfig();\n  const afterConfig';assert s.count(needle)==1
 s=s.replace(needle,f"  await writeFile({str(gate)!r}+'/armed', changed);\n  releaseConfig();\n  const afterConfig")
 # Log real HTTP responses, without substituting response/body or modifying helper.
 needle='  releaseConfig();\n  const afterConfig'
 s=s.replace(needle,"  releaseConfig();\n  const originalRequest = host.request;\n  host.request = async (...args: Parameters<typeof originalRequest>) => { const res = await originalRequest(...args); if(args[0]===route) console.log('REVIEW_REAL_GET',res.status,await res.clone().text()); return res; };\n  const afterConfig")
 p.write_text(s)
 # Record every scheduling change against exact source objects, no SDK changes.
 sha='be2406a8a6a1806428176e8533073d43f402944d' if name=='replay' else '74d824716cbca5f3066a55773d825473469578ab'
 diffs=[]
 for rel in ['src/agent/project-session.ts','src/host/native-session-snapshot.ts','tests/case-project-declarations-runtime.test.ts']:
  original=subprocess.check_output(['git','-C',repo,'show',sha+':'+rel]).decode();import difflib
  diffs.extend(difflib.unified_diff(original.splitlines(True),(root/rel).read_text().splitlines(True),fromfile=sha+'/'+rel,tofile=name+'/'+rel))
 (r/'logs'/f'{name}-scheduling.diff').write_text(''.join(diffs))
