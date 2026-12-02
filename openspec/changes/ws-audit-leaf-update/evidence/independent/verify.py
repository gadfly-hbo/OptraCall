from pathlib import Path
import subprocess,json,hashlib,gzip,urllib.request,tarfile,io,base64
r=Path('/workspace/OptraCall-177-ws-audit');out=Path('/workspace/issue177-independent');base='c6372fcf1ea80d151ec98c5cd17cb216de7d3f92';head='2493cbbc3b70a8d10cc33e5afcadc3b425099b73'
def git(*a):return subprocess.check_output(['git','-C',str(r),*a])
def sha(b):return hashlib.sha256(b).hexdigest()
def emit(name,data): (out/'raw'/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
def diff(a,b,p=''):
 if type(a)!=type(b):return [{'path':p,'before':a,'after':b}]
 if isinstance(a,dict):return sum([diff(a.get(k),b.get(k),p+'/'+k) for k in sorted(a.keys()|b.keys())],[])
 if isinstance(a,list):return [] if a==b else [{'path':p,'before':a,'after':b}]
 return [] if a==b else [{'path':p,'before':a,'after':b}]
old=json.loads(git('show',base+':package-lock.json'));new=json.loads((r/'package-lock.json').read_text());changes=diff(old,new)
assert sorted(x['path'] for x in changes)==['/packages/node_modules/ws/integrity','/packages/node_modules/ws/resolved','/packages/node_modules/ws/version']
assert git('show',base+':package.json')==(r/'package.json').read_bytes();assert new['packages']['node_modules/ws']['version']=='8.23.0'
paths=git('diff','--name-only',base,head).decode().splitlines();assert all(p=='package-lock.json' or p.startswith('openspec/changes/ws-audit-leaf-update/') for p in paths)
assert not git('status','--porcelain=v1','--untracked-files=all').strip();assert git('rev-parse','HEAD').decode().strip()==head
parents=[]
for p,v in new['packages'].items():
 for field in ['dependencies','optionalDependencies','peerDependencies']:
  if 'ws' in v.get(field,{}):parents.append({'path':p,'kind':field,'range':v[field]['ws'],'parentVersion':v['version']})
assert [{'path':x['path'],'range':x['range']} for x in parents]==[{'path':'node_modules/@google/genai','range':'^8.18.0'},{'path':'node_modules/openai','range':'^8.21.0'}]
emit('structural.json',{'candidate':head,'base':base,'changedPaths':paths,'dirty':False,'lockDiff':changes,'lockPackageCount':len(new['packages']),'packageJsonUnchanged':True,'overrides':json.loads((r/'package.json').read_text())['overrides'],'parents':parents})
latest=[]
for file,name in [('latest-agents.json','AGENTS.md'),('latest-workflow.json','docs/engineering-workflow.md'),('latest-integration.json','docs/agent-session-integration.md')]:
 payload=json.loads((out/'raw'/file).read_text());text=payload['structuredContent']['content'];assert text.encode()==(r/name).read_bytes();latest.append({'path':name,'remoteBlob':payload['structuredContent']['sha'],'sha256':sha(text.encode()),'sameAsLiveMain':True})
emit('guidance-identity.json',latest)
ev=r/'openspec/changes/ws-audit-leaf-update/evidence';index=json.loads((ev/'raw-index.json').read_text());checks=[]
for item in index:
 b=(ev/item['stored']).read_bytes();b=gzip.decompress(b) if item['stored'].endswith('.gz') else b
 assert len(b)==item['bytes'] and sha(b)==item['sha256'];checks.append({'file':item['stored'],'bytes':len(b),'sha256':sha(b),'verified':True})
for name in ['npm-ci.txt','boundary.txt','build.txt','compatibility.txt']:
 b=gzip.decompress((ev/(name+'.gz')).read_bytes());(out/'raw'/('author-'+name)).write_bytes(b)
emit('author-raw-verification.json',checks)
for name in ['audit-before.json','audit-after.json']:
 d=json.loads((ev/name).read_text());emit('author-summary-'+name,{'metadata':d['metadata'],'vulnerabilities':d['vulnerabilities']})
packagePaths=sorted(p for p in new['packages'] if p.startswith('node_modules/@earendil-works/') or p=='node_modules/@modelcontextprotocol/sdk')+['node_modules/ws']
archives=[]
for p in packagePaths:
 entry=new['packages'][p];name=p.removeprefix('node_modules/');ver=entry['version'];installed=r/p
 if '/node_modules/' in name:continue
 url='https://registry.npmjs.org/'+urllib.parse.quote(name,safe='@/')+'/'+ver
 with urllib.request.urlopen(url) as response: metadata=response.read()
 meta=json.loads(metadata);(out/'raw'/('registry-'+name.replace('/','_')+'-'+ver+'.json')).write_bytes(metadata)
 assert meta['dist']['tarball']==entry['resolved'];assert meta['dist']['integrity']==entry['integrity'];assert meta['version']==ver
 with urllib.request.urlopen(entry['resolved']) as response: blob=response.read()
 assert 'sha512-'+base64.b64encode(hashlib.sha512(blob).digest()).decode()==entry['integrity']
 official={}
 with tarfile.open(fileobj=io.BytesIO(blob),mode='r:gz') as tar:
  for member in tar:
   if member.isfile():official[member.name.removeprefix('package/')]=sha(tar.extractfile(member).read())
 actual={str(f.relative_to(installed)):sha(f.read_bytes()) for f in installed.rglob('*') if f.is_file() and 'node_modules' not in f.relative_to(installed).parts}
 mismatches=diff(official,actual);assert not mismatches,(name,mismatches[:5]);assert json.loads((installed/'package.json').read_text())['version']==ver
 digest=sha(json.dumps(official,sort_keys=True,separators=(',',':')).encode());archives.append({'package':name,'version':ver,'installedRealpath':str(installed.resolve()),'registry':url,'tarball':entry['resolved'],'integrity':entry['integrity'],'tarballBytes':len(blob),'tarballSha256':sha(blob),'officialOwnFileCount':len(official),'archiveVsInstalledExact':True,'fileManifestSha256':digest,'mismatches':mismatches})
 (out/'raw'/('files-'+name.replace('/','_')+'-'+ver+'.json.gz')).write_bytes(gzip.compress(json.dumps(official,sort_keys=True,indent=2).encode(),mtime=0))
 print(name,ver,len(official),'own official archive files exact')
emit('official-installed-archive-comparison.json',archives)
print(json.dumps({'structural':'PASS','allAuthorRawHashes':'PASS','guidanceLiveMainSame':'PASS','officialArchivesCompared':len(archives),'fileCount':sum(x['officialOwnFileCount'] for x in archives)},indent=2))
