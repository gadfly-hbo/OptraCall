from pathlib import Path
import hashlib,json,datetime
root=Path('/workspace/issue176-r1-independent')
excluded=[];rows=[]
unused_scripts={'focus-probe.mjs','product-states.mjs'}
for p in sorted(root.rglob('*')):
 if not p.is_file():continue
 rel=p.relative_to(root).as_posix()
 if rel in {'manifest.json','manifest.sha256','SEALED.txt'}:continue
 if rel.startswith('raw/product/data/') or rel.startswith('raw/product/projects/') or '/external-work/' in rel or rel in {'raw/product/fixture.json','raw/product/bootstrap-http.json','raw/product/fixture-refresh.json','raw/sdk-task-diagnostic.json','raw/migration-r2/http.json','raw/migration-r2/provider-requests.json','raw/migration-r2/wide-native.jsonl','raw/sdk-ui/http.json','raw/sdk-ui-r2/http.json','raw/sdk-ui-r3/http.json','raw/sdk-ui-r4/http.json','raw/revoke/http.json'} or (rel.startswith('scripts/') and p.name in unused_scripts):
  excluded.append(rel);continue
 data=p.read_bytes();rows.append({'path':rel,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
obj={'candidate':'1d8ef0ddda33102fdca8c1bf57c73c80d0e36293','freeze':'ee4afd104a0c3ac1529b772b795653b901598272','sealedAtUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'payloadCount':len(rows),'payloadBytes':sum(r['bytes'] for r in rows),'files':rows,'exclusionPolicy':'Live runtime data/projects/config/auth/credentials and unneeded unsanitized synthetic HTTP/provider logs excluded. Necessary redacted copies are under exports. Excluded originals remain local only.','excludedPaths':excluded}
manifest=json.dumps(obj,ensure_ascii=False,indent=2).encode();(root/'manifest.json').write_bytes(manifest);digest=hashlib.sha256(manifest).hexdigest();(root/'manifest.sha256').write_text(digest+'  manifest.json\n');(root/'SEALED.txt').write_text(f"R1 original candidate evidence sealed; stop writing this root.\nmanifest SHA256 {digest}\npayloads {len(rows)}, bytes {obj['payloadBytes']}\n")
print(json.dumps({'manifestSha256':digest,'payloads':len(rows),'bytes':obj['payloadBytes'],'excluded':len(excluded)},indent=2))
