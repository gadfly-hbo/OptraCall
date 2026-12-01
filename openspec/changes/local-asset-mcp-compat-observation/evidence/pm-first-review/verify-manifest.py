from pathlib import Path
import hashlib,json,sys
root=Path(__file__).resolve().parent
manifest=json.loads((root/'manifest.json').read_text())
entries=manifest['files'];errors=[]
expected={e['path'] for e in entries}
actual={p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()}-{'manifest.json','manifest-self-check.json'}
if actual!=expected:errors.append({'inventoryMissing':sorted(expected-actual),'inventoryUnexpected':sorted(actual-expected)})
for e in entries:
 p=root/e['path']
 if not p.is_file() or p.is_symlink():errors.append({'path':e['path'],'error':'not regular file'});continue
 data=p.read_bytes()
 if len(data)!=e['bytes'] or hashlib.sha256(data).hexdigest()!=e['sha256']:errors.append({'path':e['path'],'error':'payload mismatch'})
 if '--check-origins' in sys.argv and e.get('originalPath'):
  origin=Path(e['originalPath'])
  if not origin.is_file() or origin.read_bytes()!=data:errors.append({'path':e['path'],'error':'original mismatch'})
result={'pass':not errors,'files':len(entries),'payloadBytes':sum(e['bytes'] for e in entries),'originalCopies':sum(e['kind']=='byte-identical-copy' for e in entries),'manifestSha256':hashlib.sha256((root/'manifest.json').read_bytes()).hexdigest(),'originsChecked':'--check-origins' in sys.argv,'errors':errors}
print(json.dumps(result,indent=2))
if errors:sys.exit(1)
