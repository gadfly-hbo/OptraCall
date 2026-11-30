"""Read-only Git-object archive verifier; supports files[] and artifacts{}.
Usage: python3 verify-archives.py REPO SHA PREFIX [PREFIX...]
"""
import sys,subprocess,json,hashlib
repo,sha,*prefixes=sys.argv[1:]
def blob(prefix,name):return subprocess.check_output(['git','show',sha+':'+prefix.rstrip('/')+'/'+name],cwd=repo)
out=[]
for prefix in prefixes:
 mb=blob(prefix,'manifest.json');m=json.loads(mb);entries=m.get('files')or[dict(path=k,**v)for k,v in m['artifacts'].items()];files=[]
 for e in entries:
  b=blob(prefix,e['path']);files.append({'path':e['path'],'matches':len(b)==e['bytes']and hashlib.sha256(b).hexdigest()==e['sha256']})
 out.append({'prefix':prefix,'manifestSHA256':hashlib.sha256(mb).hexdigest(),'files':files,'pass':all(x['matches']for x in files)})
print(json.dumps({'candidate':sha,'archives':out},ensure_ascii=False,indent=2))
raise SystemExit(0 if all(x['pass']for x in out)else 1)
