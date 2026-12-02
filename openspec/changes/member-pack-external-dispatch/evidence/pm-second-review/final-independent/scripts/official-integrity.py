# Reproducible read-only archive comparison. Does not write source archives or installed packages.
from pathlib import Path
import hashlib,json,base64,tarfile
repo=Path('/workspace/OptraCall-176-pm-final-independent')
archives=Path('/workspace/OptraCall-176-first-evidence/openspec/changes/member-pack-external-dispatch/evidence/pm-first-review/independent/raw/official-packages')
out=Path('/workspace/issue176-pm-final-independent/raw/official-packages')
lock=json.loads((repo/'package-lock.json').read_text());rows=[]
for key,item in lock['packages'].items():
    if not ((key.startswith('node_modules/@earendil-works/pi-') and key.count('/')==2) or key=='node_modules/@modelcontextprotocol/sdk'):continue
    name=key.removeprefix('node_modules/');archive=archives/(name.replace('/','--')+'-'+item['version']+'.tgz');data=archive.read_bytes()
    actual='sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode();original={}
    with tarfile.open(archive,'r:gz') as tar:
        for member in tar:
            if member.isfile():original[member.name.removeprefix('package/')]=hashlib.sha256(tar.extractfile(member).read()).hexdigest()
    installed=repo/key
    local={str(p.relative_to(installed)):hashlib.sha256(p.read_bytes()).hexdigest() for p in installed.rglob('*') if p.is_file() and 'node_modules' not in p.relative_to(installed).parts}
    rows.append({'name':name,'version':item['version'],'archiveReadOnlySource':str(archive),'resolved':item['resolved'],'integrityExpected':item['integrity'],'integrityActual':actual,'integrityMatch':item['integrity']==actual,'installedPath':str(installed),'fileCount':len(original),'missing':sorted(set(original)-set(local)),'extra':sorted(set(local)-set(original)),'changed':sorted(k for k in original.keys()&local.keys() if original[k]!=local[k]),'files':local})
out.mkdir(exist_ok=True);(out/'comparison.json').write_text(json.dumps(rows,indent=2))
assert all(x['integrityMatch'] and not x['missing'] and not x['extra'] and not x['changed'] for x in rows)
print('PASS',len(rows),'packages',sum(x['fileCount'] for x in rows),'files')
