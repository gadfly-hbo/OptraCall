"""Own bounded test-child diagnostic; never patches product/SDK source or objects."""
import pathlib,subprocess,json,time,os,signal,hashlib
root=pathlib.Path(__file__).resolve().parent
node='/workspace/OptraCall/.local/issue155-v05-fix/toolchain/bin/node'
base=root.parent/'followup-ef8b3fa/source'
cases=[('unfixed-ef',base,'ef8b3fa7fcefc94948e1b816c579f06b533cf723'),('fixed-331',root/'source','331545370bd75e8dd5004a3d969a6bba28a19c99')]
results=[]
for label,source,sha in cases:
 args=[node,'--import',str(root/'host-startup-fault.mjs'),'--test','--test-name-pattern=^MC01/04/05/06/07 SDK:','tests/project-data-context-host.test.ts']
 env=os.environ.copy();env['TMPDIR']=str(root/'tmp');env['PATH']=str(pathlib.Path(node).parent)+':'+env.get('PATH','')
 start=time.monotonic();p=subprocess.Popen(args,cwd=source,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
 timedout=False
 try:stdout,stderr=p.communicate(timeout=16)
 except subprocess.TimeoutExpired:
  timedout=True;os.killpg(p.pid,signal.SIGTERM)
  try:stdout,stderr=p.communicate(timeout=4)
  except subprocess.TimeoutExpired:os.killpg(p.pid,signal.SIGKILL);stdout,stderr=p.communicate()
 duration=time.monotonic()-start
 (root/'logs'/(label+'.stdout.txt')).write_bytes(stdout);(root/'logs'/(label+'.stderr.txt')).write_bytes(stderr)
 result={'case':label,'source':sha,'testFileSHA256':hashlib.sha256((source/'tests/project-data-context-host.test.ts').read_bytes()).hexdigest(),'faultPreloadSHA256':hashlib.sha256((root/'host-startup-fault.mjs').read_bytes()).hexdigest(),'command':args,'durationSeconds':duration,'aliveAfter16Seconds':timedout,'exit':p.returncode,'startupFailureObserved':b'Test Host startup timed out.'in(stdout+stderr),'scope':'Only own test child host startup is delayed; no Host/SDK loaded in delayed child','cleanupAction':'SIGTERM only this own diagnostic process group after16seconds'if timedout else'none; natural exit'};results.append(result)
 (root/'cleanup-probe-facts.json').write_text(json.dumps({'results':results},ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False),flush=True)
assert results[0]['aliveAfter16Seconds'] and results[0]['startupFailureObserved']
assert not results[1]['aliveAfter16Seconds'] and results[1]['exit']==1 and results[1]['startupFailureObserved']
print('PASS expected startup FAIL retained; provider leak corrected within this test case')
