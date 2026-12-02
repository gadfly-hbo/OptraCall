from pathlib import Path
import subprocess, json, re, hashlib, argparse

p=argparse.ArgumentParser()
p.add_argument('--run',required=True)
p.add_argument('--sha',required=True)
p.add_argument('--event',required=True,choices=['pull_request','push'])
p.add_argument('--directory',required=True)
a=p.parse_args()
root=Path(a.directory);root.mkdir(parents=True,exist_ok=True)
def api(endpoint):
    return json.loads(subprocess.check_output(['gh','api','repos/gadfly-hbo/OptraCall/'+endpoint],text=True))
run=api('actions/runs/'+a.run)
jobs=api('actions/runs/'+a.run+'/jobs')
assert run['head_sha']==a.sha and run['event']==a.event
assert run['name']=='Check' and run['path']=='.github/workflows/check.yml'
assert run['status']=='completed' and run['conclusion']=='success'
assert len(jobs['jobs'])==1
job=jobs['jobs'][0]
assert job['name']=='check' and job['conclusion']=='success'
steps={s['name']:s for s in job['steps']}
for name in ['Select validation scope','Run npm ci --ignore-scripts','Run npm run check','Run npm audit --audit-level=high']:
    assert steps[name]['conclusion']=='success',name
log=(root/'job.log').read_text()
for text in [a.sha,'Validation scope: full','node: v25.9.0','npm: 11.12.1','check:agent-sessions','Trial build: 0.1.0-mvp.4 '+a.sha[:7]]:
    assert text in log,text
counts={key:int(re.findall(r'ℹ '+key+r' (\d+)',log)[-1]) for key in ['tests','pass','fail','cancelled','skipped','todo']}
assert counts['tests']==4473 and counts['fail']==0 and counts['cancelled']==0 and counts['todo']==0
assert counts['pass']+counts['skipped']==counts['tests']
for name,value in [('run.json',run),('jobs.json',jobs)]:
    (root/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
moderate_matches=re.findall(r'(\d+) moderate severity vulnerabilit',log)
moderate=int(moderate_matches[-1]) if moderate_matches else 0
result={'run':int(a.run),'job':job['id'],'event':a.event,'head':a.sha,'url':run['html_url'],
        'conclusion':'success','scope':'full','node':'25.9.0','npm':'11.12.1',
        'counts':counts,'build':True,'highAudit':True,'remainingAudit':str(moderate)+' moderate, no high/critical',
        'logBytes':(root/'job.log').stat().st_size,
        'logSHA256':hashlib.sha256((root/'job.log').read_bytes()).hexdigest()}
(root/'verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(result,ensure_ascii=False))
