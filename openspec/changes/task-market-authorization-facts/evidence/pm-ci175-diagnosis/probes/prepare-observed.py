from pathlib import Path
r=Path('/workspace/issue167-r2-independent/ci175-diagnosis')
for n in ['candidate','baseline']:
 p=r/n/'src/host/native-session-snapshot.ts'
 # Restore original protection bytes, retaining savedHistory error diagnostic in separate file.
 import subprocess
 sha='74d824716cbca5f3066a55773d825473469578ab' if n=='candidate' else '52024598549d400f12a2d693ab17897dd76f7edb'
 p.write_bytes(subprocess.check_output(['git','-C','/workspace/OptraCall-167-pm-sdk','show',sha+':src/host/native-session-snapshot.ts']))
 s=(r/n/'.local/ci175-runtime.test.ts').read_text()
 needle='  releaseConfig();\n  const afterConfig = await idle(changed);'
 insert='''  releaseConfig();
  const observedErrors: any[] = [];
  const observations = await Promise.all(Array.from({length: 8}, async (_, observer) => {
    const rows: any[] = [];
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      const response = await host.request(route);
      const body = await response.json();
      rows.push({observer,status:response.status,code:body.code ?? body.error,requestId:body.task?.lastRun?.id,runStatus:body.task?.lastRun?.status,snapshotStatus:body.snapshot?.status});
      if(response.status!==200) observedErrors.push(rows.at(-1));
      if(response.status===200 && body.task?.lastRun?.id===changed && body.task.lastRun.status!=='running' && body.snapshot.status==='idle') break;
    }
    return rows;
  }));
  console.error('CI175_READ_OBSERVATIONS '+JSON.stringify({changed,observations,observedErrors,hostOutput:host.output()}));
  const afterConfig = await idle(changed);'''
 assert s.count(needle)==1
 (r/n/'.local/ci175-observed.test.ts').write_text(s.replace(needle,insert))
