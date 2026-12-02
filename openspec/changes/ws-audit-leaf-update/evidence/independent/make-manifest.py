from pathlib import Path
import hashlib,json,subprocess,time
root=Path('/workspace/issue177-independent');src=Path('/workspace/OptraCall-177-ws-audit')
def hashfile(p):return hashlib.sha256(p.read_bytes()).hexdigest()
head=subprocess.check_output(['git','-C',str(src),'rev-parse','HEAD']).decode().strip();assert head=='2493cbbc3b70a8d10cc33e5afcadc3b425099b73'
base='c6372fcf1ea80d151ec98c5cd17cb216de7d3f92';assert not subprocess.check_output(['git','-C',str(src),'status','--porcelain=v1','--untracked-files=all']).strip()
changed=subprocess.check_output(['git','-C',str(src),'diff','--name-only',base,head]).decode().splitlines()
sourcePaths=changed+['AGENTS.md','docs/engineering-workflow.md','docs/agent-session-integration.md','package.json','.github/workflows/check.yml','tests/local-asset-mcp.test.ts','tests/local-asset-mcp-runtime.test.ts','src/agent/local-asset-mcp.ts','src/agent/sdk.ts']
source=[{'path':str(p),'sha256':hashfile(src/p),'bytes':(src/p).stat().st_size} for p in sorted(set(sourcePaths))]
files=[p for p in root.iterdir() if p.is_file() and p.name!='manifest.json']+[p for p in (root/'raw').iterdir() if p.is_file()]+list((root/'baseline-audit').glob('package*.json'))
artifacts=[{'path':str(p.relative_to(root)),'sha256':hashfile(p),'bytes':p.stat().st_size} for p in sorted(files)]
manifest={'schemaVersion':1,'utc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'reviewer':'Codex /root/issue177_final_review (non-author; no implementation or GitHub writes)','candidate':head,'baseline':base,'remoteMainAtFinalCheck':base,'verdict':'PASS (independent fixed-candidate dependency-maintenance review only)','futureGates':{'actualPRHeadFullCheck':'PENDING','authorizedMerge':'PENDING','mergedMainPushCheck':'PENDING','issueClosure':'PENDING'},'sourceClean':True,'candidateAndInputFiles':source,'reviewArtifacts':artifacts,'manifestExcludes':['manifest.json itself','reproducible caches/tmp and synthetic runtime fixtures; none are required evidence'], 'authorEvidenceRawVerification':'raw/author-raw-verification.json','officialByteProof':'raw/official-installed-archive-comparison.json'}
(root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'verdict':manifest['verdict'],'sourceFiles':len(source),'reviewArtifacts':len(artifacts),'artifactBytes':sum(p['bytes'] for p in artifacts),'clean':True},ensure_ascii=False))
