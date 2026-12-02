import pathlib,json,hashlib,datetime
root=pathlib.Path('/workspace/issue176-first-independent')
excluded_prefixes=['raw/product/data/','raw/product/projects/','raw/product-attempt1/','raw/product-attempt2/']
excluded_files={'manifest.json','manifest.sha256','raw/product/fixture.json','raw/product/bootstrap-http.json','raw/product/states-http.json','raw/migration/provider-requests.json','raw/migration-r2/provider-requests.json','raw/migration-r2/http.json','raw/migration/http.json'}
files=[];excluded=[]
for p in sorted(root.rglob('*')):
 if not p.is_file():continue
 rel=p.relative_to(root).as_posix()
 if rel in excluded_files or any(rel.startswith(x) for x in excluded_prefixes):
  if rel not in {'manifest.json','manifest.sha256'}:excluded.append(rel)
  continue
 data=p.read_bytes();files.append({'path':rel,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
manifest={'schema':1,'candidate':'5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6','mainBase':'8bb498fcbc0a756c7a4b7646b000cfb8c3680594','frozenDesign':'ee4afd104a0c3ac1529b772b795653b901598272','reviewer':'Codex /root/issue176_first_independent; independent of all candidate authors','conclusion':'REQUEST_CHANGES','findings':{'P1':5,'P2':2},'sealedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'payloadCount':len(files),'payloadBytes':sum(x['bytes']for x in files),'files':files,'exclusionPolicy':'Self-manifest/seal; ephemeral product auth/config/connection and project runtime roots; raw authentication-bearing JSON replaced with explicitly indexed sanitized copies; huge first migration polling JSON retained losslessly as gzip. No real credentials or private business data accessed. Excluded runtime paths remain local and are not archive payloads.','excludedLocalFiles':excluded}
data=(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode();(root/'manifest.json').write_bytes(data);digest=hashlib.sha256(data).hexdigest();(root/'manifest.sha256').write_text(f'{digest}  manifest.json  bytes={len(data)}\n')
print(json.dumps({'payloadCount':manifest['payloadCount'],'payloadBytes':manifest['payloadBytes'],'manifestBytes':len(data),'manifestSha256':digest,'conclusion':manifest['conclusion']}))
