from pathlib import Path
import shutil,json,hashlib,datetime,tarfile,os
r=Path('/workspace/ui181-independent');out=r/'export';out.mkdir(exist_ok=False)
files=[]
for pattern in ['*.mjs','*.py','*.md','*.csv','*.json','*.log']:
 files+=list(r.glob(pattern))
files=[p for p in files if p.name not in ['seal.json']]
files+=list((r/'input').glob('*'))
files+=list((r/'contacts').glob('*.jpg'))
for phase in ['baseline','candidate','candidate-c3']:
 files+=list((r/phase/'images').glob('*.png'))
 for name in ['identity.json','audit.json','bound-audit.json','bound-audit-fixture1.json']:
  p=r/phase/name
  if p.exists():files.append(p)
for p in sorted(set(files)):
 assert p.is_file()and not p.is_symlink(),p
 relative=p.relative_to(r);assert not set(relative.parts)&{'private-data','private-projects','node_modules','dist','source','checkout-c3'}
 target=out/relative;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,target)
for source,name in [(r/'source/dist/optracall-build.json','build-c1.json'),(r/'checkout-c3/dist/optracall-build.json','build-c3.json'),(Path('/workspace/ui-consistency-evidence/baseline-r2/dist/optracall-build.json'),'build-baseline.json')]:shutil.copy2(source,out/name)
payload=[]
for p in sorted(out.rglob('*')):
 if p.is_file():payload.append({'path':p.relative_to(out).as_posix(),'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
manifest={'schema':1,'scope':'Explicit public allowlist: synthetic screenshots, fixture/browser scripts, sanitized measurements and logs, public inputs; no live data/config/auth/cookies/db/project roots or installed/source trees. Synthetic fixture source includes fixed unusable provider placeholder only.','reviewer':'/root/ui181_independent','baseline':'9cb05ba732b55413fbdb3fff095860de95cb93d0','candidate':'6670ed4537af3b37f0e5849921e1e64a3249748c','createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'payloadFiles':len(payload),'payloadBytes':sum(x['bytes']for x in payload),'files':payload}
(out/'MANIFEST.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
# Ensure allowed images are raw product PNG or explicitly marked derived contact JPG.
assert len(list(out.glob('candidate-c3/images/*.png')))==160
assert len(list(out.glob('candidate/images/*.png')))==160
assert len(list(out.glob('baseline/images/*.png')))==43
for x in payload:assert not any(s in x['path'].lower()for s in ['auth.json','settings.json','connections.json','storage-state','sqlite','cookie.json']),x
for p in out.rglob('*'):
 if p.is_file():p.chmod(0o444)
for p in sorted(out.rglob('*'),reverse=True):
 if p.is_dir():p.chmod(0o555)
out.chmod(0o555)
archive=r/'ui181-independent-c3-evidence.tar.gz'
with tarfile.open(archive,'w:gz')as tar:tar.add(out,arcname='independent')
seal={'sealedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'export':str(out),'payloadFiles':len(payload),'payloadBytes':manifest['payloadBytes'],'allFilesIncludingManifest':len(payload)+1,'allBytesIncludingManifest':sum(p.stat().st_size for p in out.rglob('*')if p.is_file()),'manifestSha256':hashlib.sha256((out/'MANIFEST.json').read_bytes()).hexdigest(),'archive':str(archive),'archiveBytes':archive.stat().st_size,'archiveSha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'source':'6670ed4537af3b37f0e5849921e1e64a3249748c','sourceTree':'69d799ccb79960449a6fa33c61ffdbed1bd90448','stoppedWriting':True}
(r/'seal.json').write_text(json.dumps(seal,indent=2)+'\n');print(json.dumps(seal,indent=2))
