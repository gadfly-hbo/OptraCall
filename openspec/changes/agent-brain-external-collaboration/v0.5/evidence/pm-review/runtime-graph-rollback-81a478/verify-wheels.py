import pathlib,hashlib,json,zipfile,email,urllib.request,concurrent.futures,re
root=pathlib.Path(__file__).resolve().parent
expected={re.sub('[-_.]+','-',line.split('==')[0]).lower():line.strip().split('==')[1] for line in (root/'exact-versions.txt').read_text().splitlines() if line.strip()}
def verify(wheel):
 with zipfile.ZipFile(wheel) as z:
  paths=[n for n in z.namelist() if n.endswith('.dist-info/METADATA')];assert len(paths)==1
  msg=email.message_from_bytes(z.read(paths[0]));name,version=msg['Name'],msg['Version']
 canonical=re.sub('[-_.]+','-',name).lower();assert expected[canonical]==version,(name,version)
 url='https://pypi.org/pypi/'+name+'/'+version+'/json'
 with urllib.request.urlopen(url,timeout=30) as response: raw=response.read()
 (root/'metadata').mkdir(exist_ok=True);(root/'metadata'/(canonical+'.json')).write_bytes(raw)
 metadata=json.loads(raw);matches=[x for x in metadata['urls'] if x['filename']==wheel.name];assert len(matches)==1,wheel.name
 official=matches[0];actual=hashlib.sha256(wheel.read_bytes()).hexdigest()
 assert official['url'].startswith('https://files.pythonhosted.org/'),official['url']
 assert actual==official['digests']['sha256'] and wheel.stat().st_size==official['size'],wheel.name
 if canonical=='semantica':assert actual=='faf27d6259ae813ddb44c5213e2f8867592f27e6e3d6b47cea10f1844513799f'
 return {'name':name,'version':version,'file':wheel.name,'bytes':wheel.stat().st_size,'sha256':actual,'officialMetadataURL':url,'officialWheelURL':official['url'],'officialSHA256Matches':True,'officialBytesMatch':True}
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: files=list(pool.map(verify,sorted((root/'wheelhouse').glob('*.whl'))))
assert len(files)==len(expected)==70
assert {re.sub('[-_.]+','-',x['name']).lower() for x in files}==set(expected)
(root/'wheel-integrity.json').write_text(json.dumps({'platform':'CPython3.12 Linux x86_64 wheels, same exact versions as original macOS lock; not macOS binary reproduction','count':len(files),'allOfficialSHA256Match':True,'files':files},ensure_ascii=False,indent=2)+'\n')
(root/'requirements-semantic-py312-linux-x86_64.private.lock').write_text('# Private isolated engineering environment only. Same70 exact versions; Linux official wheel hashes.\n'+'\n'.join(f"{x['name']}=={x['version']} --hash=sha256:{x['sha256']}" for x in files)+'\n')
print(json.dumps({'verifiedOfficialWheels':len(files),'semantica':next(x for x in files if x['name'].lower()=='semantica')},indent=2))
