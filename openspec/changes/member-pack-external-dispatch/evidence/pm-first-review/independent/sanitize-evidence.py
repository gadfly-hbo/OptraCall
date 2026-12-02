import pathlib,json,hashlib,gzip
root=pathlib.Path('/workspace/issue176-first-independent');records=[]
keys={'apikey','accesstoken','refreshtoken','authoritytoken','authorization','cookie','clientsecret','password','passcode'}
def sha(b):return hashlib.sha256(b).hexdigest()
def redact(obj):
 if isinstance(obj,list):return [redact(x) for x in obj]
 if isinstance(obj,dict):
  return {k:('[redacted synthetic authentication; sha256='+sha(str(v).encode())+'; utf8Bytes='+str(len(str(v).encode()))+']' if k.lower() in keys and v is not None else redact(v)) for k,v in obj.items()}
 return obj
for src,dst in [('raw/product/fixture.json','raw/product/fixture.sanitized.json'),('raw/product/bootstrap-http.json','raw/product/bootstrap-http.sanitized.json'),('raw/product/states-http.json','raw/product/states-http.sanitized.json'),('raw/product-attempt2/bootstrap-http.json','raw/product-attempt2-bootstrap.sanitized.json'),('raw/migration/provider-requests.json','raw/migration/provider-requests.sanitized.json'),('raw/migration-r2/provider-requests.json','raw/migration-r2/provider-requests.sanitized.json'),('raw/migration-r2/http.json','raw/migration-r2/http.sanitized.json')]:
 data=(root/src).read_bytes();output=(json.dumps(redact(json.loads(data)),ensure_ascii=False,indent=2)+'\n').encode();(root/dst).write_bytes(output);records.append({'source':src,'sourceBytes':len(data),'sourceSha256':sha(data),'payload':dst,'payloadBytes':len(output),'payloadSha256':sha(output),'scope':'Only synthetic authentication field values redacted; task/tool/business evidence retained.'})
(root/'raw/redaction-index.json').write_text(json.dumps(records,indent=2)+'\n')
print('Sanitized',len(records),'synthetic-response payloads')
