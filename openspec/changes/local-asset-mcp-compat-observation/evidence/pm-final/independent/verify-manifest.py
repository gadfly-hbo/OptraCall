from pathlib import Path
import json,hashlib,sys
r=Path(__file__).resolve().parent;m=json.loads((r/'manifest.json').read_text());errors=[]
for row in m['files']:
 p=r/row['path']
 if not p.is_file()or p.is_symlink():errors.append(row['path']);continue
 b=p.read_bytes()
 if len(b)!=row['bytes']or hashlib.sha256(b).hexdigest()!=row['sha256']:errors.append(row['path'])
x={'pass':not errors,'files':len(m['files']),'bytes':sum(row['bytes']for row in m['files']),'manifestSha256':hashlib.sha256((r/'manifest.json').read_bytes()).hexdigest(),'errors':errors};print(json.dumps(x,indent=2));sys.exit(0 if x['pass']else 1)
