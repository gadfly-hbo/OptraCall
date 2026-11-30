"""Read an OptraCall archived evidence manifest and every file from Git objects.
Usage: python3 verify-archive.py REPO SHA [ARCHIVE_PREFIX] [ORIGINAL_EXPORT_DIR]
No checkout/source modification, credentials, provider or network required.
"""
import hashlib,json,subprocess,sys,pathlib
repo,sha=sys.argv[1:3]
prefix=(sys.argv[3] if len(sys.argv)>3 else 'openspec/changes/agent-brain-external-collaboration/v0.5/evidence/pm-review/runtime').rstrip('/')+'/'
original=pathlib.Path(sys.argv[4]) if len(sys.argv)>4 else None
def blob(name):
 p=subprocess.run(['git','show',sha+':'+prefix+name],cwd=repo,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 return p.stdout if p.returncode==0 else None
b=blob('manifest.json')
if b is None: raise SystemExit('manifest unavailable in fixed Git object')
m=json.loads(b); files=[]
for item in m['files']:
 v=blob(item['path']);row={'path':item['path'],'available':v is not None,'matchesManifest':v is not None and len(v)==item['bytes'] and hashlib.sha256(v).hexdigest()==item['sha256']}
 if original is not None: row['matchesOriginalExport']=v==(original/item['path']).read_bytes()
 files.append(row)
ok=all(x['matchesManifest'] and x.get('matchesOriginalExport',True) for x in files)
print(json.dumps({'candidate':sha,'manifestSHA256':hashlib.sha256(b).hexdigest(),'listedFiles':len(files),'availableFiles':sum(x['available'] for x in files),'pass':ok,'files':files},ensure_ascii=False,indent=2))
raise SystemExit(0 if ok else 1)
