"""Classify retained diagnostic output; do not rewrite the original probe FAIL."""
import pathlib,json,re,hashlib
r=pathlib.Path(__file__).resolve().parent;x=json.loads((r/'cleanup-probe-facts.json').read_text());old,new=x['results'];oldout=(r/'logs/unfixed-ef.stdout.txt').read_text();newout=(r/'logs/fixed-331.stdout.txt').read_text();olderr=(r/'logs/unfixed-ef.stderr.txt').read_text();newerr=(r/'logs/fixed-331.stderr.txt').read_text()
# The unfinished Node test worker reports the failing case line immediately,
# but the failure stack/reason is emitted only when the worker exits naturally.
old_failure=re.search(r'✖ MC01/04/05/06/07 SDK:.*\((1[0-9]{4}\.[0-9]+)ms\)',oldout+olderr)
assert old_failure and old['aliveAfter16Seconds'] and old['cleanupAction'].startswith('SIGTERM only')
assert not new['aliveAfter16Seconds'] and new['exit']==1 and 'Test Host startup timed out.'in(newout+newerr)
assert old['faultPreloadSHA256']==new['faultPreloadSHA256']
old_source=r.parent/'followup-ef8b3fa/source';new_source=r/'source'
old_helper=(old_source/'tests/fixtures/host-process.ts').read_bytes();new_helper=(new_source/'tests/fixtures/host-process.ts').read_bytes();assert old_helper==new_helper
result={'conclusion':'PASS_CLEANUP_ONLY_NOT_STARTUP_OR_TEST_PASS','oldFailedCaseAtMilliseconds':float(old_failure.group(1)),'oldAliveAfter16Seconds':True,'ownOldProcessGroupStoppedAfter16Seconds':True,'newNaturalExitSeconds':new['durationSeconds'],'newNaturalExitCode':1,'expectedStartupFAILPreserved':True,'sameFaultPreloadSHA256':new['faultPreloadSHA256'],'sameOriginalHostFixtureSHA256':hashlib.sha256(new_helper).hexdigest(),'originalProbeAssertionFailurePreserved':'cleanup-probe.py incorrectly required literal startup error text in unfinished old worker output; old FAIL line existed but reason stack was buffered. Raw facts/stdout/stderr unchanged. This classifier uses actual fail line/liveness plus source-bound same no-ready injection and explicit fixed timeout error.','underlyingHostStartupFailureCause':'Not fixed or diagnosed by cleanup change; injected startup failure deliberately remains a failure','scope':'Only MC01 provider cleanup registration; not all fixtures or wholefullcheck'}
(r/'cleanup-analysis.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False,indent=2))
