from pathlib import Path
import hashlib,json,sys
root=Path(__file__).resolve().parent
manifest=json.loads((root/'manifest.json').read_text())
errors=[]
for row in manifest['files']:
 p=root/row['path']
 if not p.is_file() or p.is_symlink():errors.append({'path':row['path'],'reason':'not_regular_file'});continue
 b=p.read_bytes()
 if len(b)!=row['bytes'] or hashlib.sha256(b).hexdigest()!=row['sha256']:errors.append({'path':row['path'],'reason':'payload_mismatch'})
result={'pass':not errors,'files':len(manifest['files']),'bytes':sum(r['bytes']for r in manifest['files']),'manifestSha256':hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest(),'errors':errors}
print(json.dumps(result,indent=2))
sys.exit(0 if result['pass']else 1)
