from pathlib import Path
import subprocess,json,hashlib,re,datetime,gzip
out=Path('/workspace/issue167-r2-independent/record-review');src='/workspace/OptraCall-167-pm-sdk';er='/workspace/OptraCall-167-pm-evidence';base='59236f6e13d89fd56ed346326fd68ab1e6e7bf32';head='74d824716cbca5f3066a55773d825473469578ab';E='36014eb0d886e6c3b2c9faebbbb49bdf57230e23';prefix='openspec/changes/task-market-authorization-facts/';evidence=prefix+'evidence/';git=lambda repo,*args:subprocess.check_output(['git','-C',repo,*args],text=True);sha=lambda b:hashlib.sha256(b).hexdigest()
assert git(src,'rev-parse','HEAD').strip()==head and git(er,'rev-parse','HEAD').strip()==E
states={k:git(src,*a)for k,a in {'status':['status','--porcelain=v1','--untracked-files=all'],'staged':['diff','--cached','--name-status'],'unstaged':['diff','--name-status'],'untracked':['ls-files','--others','--exclude-standard']}.items()};assert all(not v for v in states.values())
paths=git(src,'diff','--name-only',base,head).splitlines();assert set(paths)=={prefix+'tasks.md',prefix+'result.md'}
entries=lambda rev:{name:meta for meta,name in (line.split('\t',1)for line in git(src,'ls-tree','-r','--full-tree',rev).splitlines())};a,b=entries(base),entries(head);assert a.keys()==b.keys();changed=[p for p in a if a[p]!=b[p]];assert set(changed)==set(paths)
result=git(src,'show',head+':'+prefix+'result.md');tasks=git(src,'show',head+':'+prefix+'tasks.md');assert '- [x] PM04 ' in tasks and '- [ ] PM05 ' in tasks and '- [ ] PM06 'in tasks
links=[]
for u in re.findall(r'\]\((https://github.com/gadfly-hbo/OptraCall/blob/'+E+r'/[^)]+)\)',result):
 path=u.split('/blob/'+E+'/',1)[1];blob=subprocess.check_output(['git','-C',er,'show',E+':'+path]);working=(Path(er)/path).read_bytes();assert blob==working;links.append({'url':u,'path':path,'commitBlobExists':True,'matchesWorkingArchive':True,'sha256':sha(blob)})
assert len(links)==5
copies=[]
for f in ['final-ready-review.md','final-ready-verification.json']:
 path=evidence+'pm-record-review/'+f;arc=subprocess.check_output(['git','-C',er,'show',E+':'+path]);original=(out/f).read_bytes();assert arc==original;copies.append({'file':f,'bytes':len(arc),'sha256':sha(arc),'matchesOriginal':True})
Eparent=git(er,'rev-parse',E+'^').strip();Epaths=git(er,'diff','--name-status',Eparent,E).splitlines();nonEvidence=[p for p in Epaths if not p.split('\t')[-1].startswith(evidence)];assert not nonEvidence
# Prior reviewed archive groups are now fixed at E; revalidate manifest originals, never rerun product.
root=Path(er)/evidence;checks=[]
for folder in ['pm-r2-baseline-817','pm-r2-fixed-592','pm-record-review']:
 mf=json.loads((root/folder/'archive-manifest.json').read_text());source=Path(mf.get('source',str(out)));errors=[]
 for e in mf['files']:
  file=root/folder/e['file'];raw=file.read_bytes();original=source/e['file'];
  if len(raw)!=e['bytes']or sha(raw)!=e['sha256']or raw!=original.read_bytes():errors.append(e['file'])
 assert not errors;checks.append({'folder':folder,'files':len(mf['files']),'errors':errors})
ready=git(er,'show',E+':'+evidence+'pm-r2-ready.md');assert 'final-ready-review.md' in ready and '未取得最终真实产品截图用户确认' in ready
output={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'candidate':head,'testedSource':base,'productSource':src,'worktreeStates':states,'changedTrackedPaths':paths,'allTrackedPathsCompared':len(a),'onlyTwoDocumentationBlobsChanged':changed,'evidenceCommit':E,'evidenceParent':Eparent,'evidenceChangeEntries':len(Epaths),'evidenceNonEvidencePaths':nonEvidence,'fixedGitHubBlobLinks':links,'finalReadyCopies':copies,'fixedArchiveChecks':checks,'PM04Complete':True,'PM05UserConfirmationPending':True,'PM06PRMergeCIPending':True,'recordedRuntimeSource':base,'runtimeReexecutedOn74d':False,'mappedScope':'592 full check/audit and independent actual592 UI50 images retain the same product/config/build/test/spec inputs under74d; actual run and screenshot identity remains592','preparationNote':'Initial checker expected six new result links but the actual text contains five; corrected count only, all five immutable E blobs exist. No product failure.','conclusion':'PASS no-impact source mapping; remote delivery/readback and user screenshot confirmation remain later actions'};(out/'final-source-map.json').write_text(json.dumps(output,ensure_ascii=False,indent=2));print({k:v for k,v in output.items()if k not in ['fixedGitHubBlobLinks','finalReadyCopies']})
