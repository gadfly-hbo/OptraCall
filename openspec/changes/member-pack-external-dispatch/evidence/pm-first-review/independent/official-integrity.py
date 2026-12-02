import os,json,hashlib,base64,tarfile,urllib.request,pathlib
repo=pathlib.Path('/workspace/OptraCall-176-independent');out=pathlib.Path('/workspace/issue176-first-independent/raw/official-packages');out.mkdir(exist_ok=True)
lock=json.load(open(repo/'package-lock.json'));results=[]
for key,item in lock['packages'].items():
 if not ((key.startswith('node_modules/@earendil-works/pi-') and key.count('/')==2) or key=='node_modules/@modelcontextprotocol/sdk'):continue
 name=key.removeprefix('node_modules/');url=item['resolved'];archive=out/(name.replace('/','--')+'-'+item['version']+'.tgz');data=archive.read_bytes() if archive.exists() else urllib.request.urlopen(url,timeout=45).read();expected=item['integrity'];actual='sha512-'+base64.b64encode(hashlib.sha512(data).digest()).decode();archive.write_bytes(data)
 installed=repo/key;original={};members=[]
 with tarfile.open(archive,'r:gz') as tar:
  for member in tar:
   if not member.isfile():continue
   relative=member.name.removeprefix('package/');contents=tar.extractfile(member).read();original[relative]=hashlib.sha256(contents).hexdigest();members.append({'path':relative,'bytes':len(contents),'sha256':original[relative]})
 local={str(p.relative_to(installed)):hashlib.sha256(p.read_bytes()).hexdigest() for p in installed.rglob('*') if p.is_file() and 'node_modules' not in p.relative_to(installed).parts}
 missing=sorted(set(original)-set(local));extra=sorted(set(local)-set(original));changed=sorted(k for k in original.keys()&local.keys() if original[k]!=local[k]);symlinks=[str(p.relative_to(installed)) for p in installed.rglob('*') if p.is_symlink() and 'node_modules' not in p.relative_to(installed).parts]
 record={'name':name,'version':item['version'],'resolved':url,'integrityExpected':expected,'integrityActual':actual,'integrityMatch':expected==actual,'installedPath':str(installed),'fileCount':len(original),'missing':missing,'extra':extra,'changed':changed,'symlinks':symlinks,'files':members};results.append(record);print(name,item['version'],'files='+str(len(original)),'integrity='+str(expected==actual),'missing='+str(len(missing)),'extra='+str(len(extra)),'changed='+str(len(changed)))
(out/'comparison.json').write_text(json.dumps(results,indent=2));assert all(x['integrityMatch'] and not x['missing'] and not x['extra'] and not x['changed'] and not x['symlinks'] for x in results)
