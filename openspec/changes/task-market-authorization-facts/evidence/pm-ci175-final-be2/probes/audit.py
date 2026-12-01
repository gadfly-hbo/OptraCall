from pathlib import Path
import subprocess,json,hashlib,re,shutil
r=Path('/workspace/issue167-ci-final-independent');repo=Path('/workspace/OptraCall-167-pm-sdk')
def git(*a):return subprocess.check_output(['git','-C',str(repo),*a])
def tree(sha):
 rows=git('ls-tree','-r',sha).decode().splitlines();return {line.split('\t')[1]:line.split()[2] for line in rows}
shas={'candidate':'be2406a8a6a1806428176e8533073d43f402944d','approved':'74d824716cbca5f3066a55773d825473469578ab','product':'59236f6e13d89fd56ed346326fd68ab1e6e7bf32','main':'52024598549d400f12a2d693ab17897dd76f7edb'}
trees={k:tree(v) for k,v in shas.items()};out={'shas':shas,'sourceStatus':git('status','--porcelain=v1','--untracked-files=all').decode(),'trackedCounts':{k:len(v) for k,v in trees.items()},'deltas':{},'frozen':{}}
for name in ['approved','product','main']:
 a=trees[name];b=trees['candidate'];delta=[{'path':p,'before':a.get(p),'after':b.get(p)} for p in sorted(a.keys()|b.keys()) if a.get(p)!=b.get(p)];out['deltas'][name]=delta
assert not [x for x in out['deltas']['approved'] if x['path'] not in ['tests/case-project-declarations-runtime.test.ts','openspec/changes/task-market-authorization-facts/result.md']]
assert not [x for x in out['deltas']['product'] if x['path'].startswith(('src/','scripts/','.github/')) or x['path'] in ['package.json','package-lock.json']]
for p in (r/'frozen').iterdir():
 original=git('show','7cc59ea57d16848667d3f743d37c743dfb5650d1:openspec/changes/agent-brain-external-collaboration/v0.5/'+p.name)
 assert p.read_bytes()==original
 out['frozen'][p.name]={'bytes':len(original),'sha256':hashlib.sha256(original).hexdigest(),'candidateBlob':trees['candidate']['openspec/changes/agent-brain-external-collaboration/v0.5/'+p.name]}
# Native roots preserved after actual tests; do not write the originals.
for name in ['targeted','replay','control']:
 log=(r/'logs'/f'{name}.log').read_text();matches=re.findall(r'"dataRoot":"([^"]+)"',log)
 if not matches and name=='control':
  matches=[str(Path(json.loads((r/'control/gate/append.json').read_text())['file']).parents[6])]
 if matches:
  root=Path(matches[-1]); dest=r/'runs'/name
  # control derives exact host root from native path
  if name=='control': root=Path(json.loads((r/'control/gate/append.json').read_text())['file']).parents[5]
  if root.exists():shutil.copytree(root,dest,dirs_exist_ok=True)
(r/'source-map.json').write_text(json.dumps(out,indent=2))
# Summarize full real HTTP without huge system/context messages.
summary=[]
for line in (r/'logs/replay.log').read_text().splitlines():
 if line.startswith('REVIEW_REAL_GET '):
  _,status,body=line.split(' ',2);v=json.loads(body);summary.append({'status':int(status),'code':v.get('code'),'requestId':v.get('task',{}).get('lastRun',{}).get('id'),'taskStatus':v.get('task',{}).get('lastRun',{}).get('status'),'snapshotStatus':v.get('snapshot',{}).get('status')})
(r/'logs/replay-http-summary.json').write_text(json.dumps(summary,indent=2))
# Preserve actual native terminal data and hash.
for name in ['replay','control']:
 gate=json.loads((r/name/'gate/append.json').read_text());p=Path(gate['file']);b=p.read_bytes();entries=[json.loads(x) for x in b.decode().splitlines()];armed=(r/name/'gate/armed').read_text();terminal=[e for e in entries if e.get('customType')=='optracall.run' and e.get('data',{}).get('requestId')==armed]
 (r/'logs'/f'{name}-native-summary.json').write_text(json.dumps({'source':str(p),'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b),'gate':gate,'request':armed,'boundaries':terminal},indent=2));(r/'runs'/name).mkdir(parents=True,exist_ok=True);(r/'runs'/name/'original-native.jsonl').write_bytes(b)
print(json.dumps({'counts':out['trackedCounts'],'approved_delta':out['deltas']['approved'],'product_delta':out['deltas']['product'],'status':out['sourceStatus'],'http':summary},ensure_ascii=False,indent=2))
