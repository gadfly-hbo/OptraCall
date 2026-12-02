from pathlib import Path
import json,hashlib,datetime
r=Path(__file__).resolve().parent;selected=[]
selected.extend(p for p in r.iterdir()if p.is_file()and not p.is_symlink()and p.suffix in{'.md','.py','.ts'})
for prefix in ['raw','logs','native','scan/native']:
 d=r/prefix
 if d.exists():selected.extend(p for p in d.rglob('*')if p.is_file()and not p.is_symlink())
selected.extend(p for p in (r/'ui/shots').glob('*.png')if not p.is_symlink());selected.extend(p for p in (r/'ui').glob('contact*.jpg'))
files=[]
for p in sorted(set(selected)):
 b=p.read_bytes();files.append({'path':str(p.relative_to(r)),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
x={'schemaVersion':1,'candidate':'a36040c460ee4e95e3837a5ef899da3cc466452d','functionalSource':'d11d21485689c168c622b3eb923df7413bbd736c','createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Non-author final functional PASS; full npm check pending at observed prefix, audit #177 blocked, user screenshot confirmation and PR/CI pending. Only synthetic/public curated evidence, excludes Host auth/settings/config roots, install/dist/cache. Prior191 payload bytes preserved and reverified in fixed candidate, not duplicated.','pngOriginals':len(list((r/'ui/shots').glob('*.png'))),'files':files}
(r/'manifest.json').write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'files':len(files),'bytes':sum(row['bytes']for row in files),'pngOriginals':x['pngOriginals']},indent=2))
