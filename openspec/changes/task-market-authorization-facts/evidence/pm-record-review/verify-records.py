import pathlib,json,hashlib,gzip,re,subprocess,datetime
root=pathlib.Path('/workspace/OptraCall-167-pm-evidence/openspec/changes/task-market-authorization-facts/evidence');out=pathlib.Path('/workspace/issue167-r2-independent/record-review');sha=lambda b:hashlib.sha256(b).hexdigest();results={}
for folder in ['pm-r2-baseline-817','pm-r2-fixed-592']:
 dest=root/folder;mf=json.loads((dest/'archive-manifest.json').read_text());src=pathlib.Path(mf['source']);entries=mf['files'];errors=[]
 for e in entries:
  a=dest/e['file'];b=src/e['file']
  if not a.is_file()or not b.is_file():errors.append({'file':e['file'],'archiveExists':a.exists(),'sourceExists':b.exists()});continue
  ab=a.read_bytes();bb=b.read_bytes()
  if len(ab)!=e['bytes']or sha(ab)!=e['sha256']or ab!=bb:errors.append({'file':e['file'],'archiveHash':sha(ab),'sourceHash':sha(bb),'manifestHash':e['sha256']})
 actual={str(p.relative_to(dest))for p in dest.rglob('*')if p.is_file()};listed={e['file']for e in entries}
 results[folder]={'candidate':mf['candidate'],'count':len(entries),'errors':errors,'extras':sorted(actual-listed),'missing':sorted(listed-actual),'conclusion':mf['conclusion'],'excluded':mf['excluded']}
checkroot=root/'pm-r2-checks';cm=json.loads((checkroot/'manifest.json').read_text());errors=[];rows=[]
for e in cm['files']:
 compressed=(checkroot/e['file']).read_bytes();raw=gzip.decompress(compressed);src=pathlib.Path(e['source']);same=raw==src.read_bytes();valid= len(raw)==e['raw_bytes']and sha(raw)==e['raw_sha256']and len(compressed)==e['gzip_bytes']and sha(compressed)==e['gzip_sha256']and same
 if not valid:errors.append(e['file'])
 rows.append({'file':e['file'],'rawMatches':same,'manifestMatches':valid,'associated_candidate':e['associated_candidate'],'run_identity':e['run_identity'],'gzipMtime':int.from_bytes(compressed[4:8],'little')})
results['checks']={'count':len(rows),'errors':errors,'rows':rows,'phase':cm['phase'],'fullCheck02Archived':any('full-check-02' in e['file']for e in cm['files'])}
links=[]
for p in [root/'report.md',root/'matrix.md',*[root/d/f for d in ['pm-r2-baseline-817','pm-r2-fixed-592']for f in ['report.md','matrix.md']],root/'pm-r2-checks/README.md']:
 for href in re.findall(r'\]\(([^)]+)\)',p.read_text()):
  target=href.split('#',1)[0]
  if not target or re.match(r'\w+://',target):continue
  target=target.removeprefix('<').removesuffix('>');resolved=(p.parent/target).resolve();links.append({'document':str(p.relative_to(root)),'href':href,'resolved':str(resolved),'exists':resolved.exists()})
results['links']={'count':len(links),'missing':[x for x in links if not x['exists']],'all':links}
repo='/workspace/OptraCall-167-pm-evidence';results['state']={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'evidenceHead':subprocess.check_output(['git','-C',repo,'rev-parse','HEAD'],text=True).strip(),'evidenceStatus':subprocess.check_output(['git','-C',repo,'status','--porcelain=v1'],text=True),'productHead':subprocess.check_output(['git','-C','/workspace/OptraCall-167-pm-sdk','rev-parse','HEAD'],text=True).strip(),'productStatus':subprocess.check_output(['git','-C','/workspace/OptraCall-167-pm-sdk','status','--porcelain=v1'],text=True)}
(out/'verification.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(json.dumps({k:({x:y for x,y in v.items()if x not in ['rows','all','excluded']}if isinstance(v,dict)else v)for k,v in results.items()},ensure_ascii=False,indent=2))
