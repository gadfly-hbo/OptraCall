from pathlib import Path
import subprocess,json,time,os,sys
root=Path('/workspace/issue177-independent')
name,cwd,*argv=sys.argv[1:]
env=os.environ.copy();env['PATH']='/workspace/scratch/visual-ci-toolchain/bin:'+env['PATH'];env['TMPDIR']=str(root/'tmp');env['npm_config_cache']=str(root/'npm-cache');env['XDG_CACHE_HOME']=str(root/'cache');env['PI_CODING_AGENT_DIR']=str(root/'pi-agent')
for p in ['tmp','npm-cache','cache','pi-agent']:(root/p).mkdir(exist_ok=True)
t=time.time();r=subprocess.run(argv,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
(root/'raw'/f'{name}.txt').write_bytes(r.stdout)
row={'name':name,'cwd':cwd,'argv':argv,'exit':r.returncode,'seconds':round(time.time()-t,3),'utc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'output':f'raw/{name}.txt','envOverrides':{k:env[k] for k in ['PATH','TMPDIR','npm_config_cache','XDG_CACHE_HOME','PI_CODING_AGENT_DIR']}}
with (root/'commands.jsonl').open('a') as f:f.write(json.dumps(row,ensure_ascii=False)+'\n')
print(json.dumps(row,ensure_ascii=False));print(r.stdout.decode(errors='replace')[-15000:]);sys.exit(r.returncode)
