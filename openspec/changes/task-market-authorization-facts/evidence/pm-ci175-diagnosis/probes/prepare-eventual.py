from pathlib import Path
r=Path('/workspace/issue167-r2-independent/ci175-diagnosis')
for n in ['candidate','baseline']:
 gate=r/'runs'/(n+'-deterministic')/'gate'
 for f in gate.iterdir(): f.unlink()
 s=(r/n/'.local/ci175-deterministic.test.ts').read_text()
 s=s.replace('const idle = async (requestId: string) => {','const observedTransient: any[] = [];\n  const idle = async (requestId: string, configurationRetiring = false) => {')
 needle="      if(response.status!==200) console.error('CI175_DIAGNOSTIC_FAILURE '+JSON.stringify({requestId,status:response.status,body:await response.clone().text(),hostOutput:host.output(),dataRoot:host.dataRoot}));"
 insert=needle+'''
      if(configurationRetiring && response.status===409) {
        const rejection = await response.clone().json();
        if(rejection.code==='session_history_unavailable') {
          observedTransient.push({requestId,status:response.status,code:rejection.code});
          await new Promise(resolve=>setTimeout(resolve,20));
          continue;
        }
      }'''
 assert needle in s
 s=s.replace(needle,insert).replace('const afterConfig = await idle(changed);','const afterConfig = await idle(changed, true);\n  assert.equal(observedTransient.length,1,\'diagnostic schedule must reproduce exactly one fail-closed read\');\n  console.error(\'CI175_TRANSIENT_CLOSED \'+JSON.stringify({observedTransient,finalRequestId:afterConfig.task.lastRun.id,finalStatus:afterConfig.task.lastRun.status,hostOutput:host.output()}));')
 (r/n/'.local/ci175-eventual.test.ts').write_text(s)
