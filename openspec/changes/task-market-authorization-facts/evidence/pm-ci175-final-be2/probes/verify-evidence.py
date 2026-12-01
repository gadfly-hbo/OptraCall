from pathlib import Path
import json,hashlib
r=Path('/workspace/issue167-ci-final-independent');old=Path('/workspace/issue167-r2-independent/pm-fix-review');logs=old/'logs'
compare=json.loads((logs/'official-compare-592.json').read_text());print('official original summary',str(compare)[:1800])
for name in ['browser-results.json','settings-results.json']:
 v=json.loads((logs/name).read_text());print(name,{k:v.get(k) for k in ['candidate','build','pageErrors','providerRequests']});print('capture count',len(v['captures']))
shots=[]
for p in sorted((old/'shots').glob('*.png')):
 assert p.with_suffix('.json').exists();j=json.loads(p.with_suffix('.json').read_text());shots.append({'path':str(p),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sidecar':str(p.with_suffix('.json'))})
(r/'logs/inherited-shot-manifest.json').write_text(json.dumps(shots,indent=2));assert len(shots)==50
# Compare copied dependency package files to exact original packages; no install or mutations.
packages=['@earendil-works/pi-coding-agent','@earendil-works/pi-agent-core','@earendil-works/pi-ai','@earendil-works/pi-codemode','@earendil-works/pi-mcp','@earendil-works/pi-tui','@earendil-works/pi-telemetry','@modelcontextprotocol/sdk']
result=[]
for name in packages:
 a=Path('/workspace/OptraCall-167-pm-sdk/node_modules')/name;b=r/'source/node_modules'/name
 files={str(x.relative_to(a)):hashlib.sha256(x.read_bytes()).hexdigest() for x in a.rglob('*') if x.is_file()};copies={str(x.relative_to(b)):hashlib.sha256(x.read_bytes()).hexdigest() for x in b.rglob('*') if x.is_file()};assert files==copies
 result.append({'package':name,'version':json.loads((b/'package.json').read_text())['version'],'files':len(files),'differences':0})
(r/'logs/copied-packages.json').write_text(json.dumps(result,indent=2));print('copied packages',result)
