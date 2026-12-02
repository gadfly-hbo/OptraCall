from pathlib import Path
import shutil, hashlib, json, datetime

src = Path('/workspace/ui-consistency-evidence')
dst = Path('/workspace/OptraCall-ui-consistency/openspec/changes/workspace-ui-consistency/evidence/author')
dst.mkdir(parents=True, exist_ok=True)
names = '''commands-and-limits.md npm-ci.log baseline-build.log targeted-ui.log c3-build.log baseline-audit.log candidate-audit.log shell-red.log shell-green.log baseline-host.log baseline-r2-host.log first-sweep-service-interrupted.log candidate-fixed-resume-host.log fresh-sweep.log focus-rAF-diagnosis.json c3-sweep.log c3-sweep-r2.log host.mjs failed-host-draft-route.mjs seed-extra.mjs audit.mjs assert-coherence.py sweep-before-async-focus.mjs sweep-c3-wrong-back-selector.mjs sweep.mjs archive-author.py'''.split()
names += ['baseline-r2/audit.json','baseline-r2/identity.json','baseline-r2/dist/optracall-build.json','candidate-r1/audit.json','candidate-r1/identity.json','candidate-r1/dist/optracall-build.json','candidate-fixed/sweep/facts.json','candidate-fresh/sweep/facts.json','candidate-c3/identity.json','candidate-c3/dist/optracall-build.json','candidate-c3/http-build-verification.json']
names += [str(p.relative_to(src)) for p in (src/'baseline-r2').glob('*.png')]
names += [str(p.relative_to(src)) for p in (src/'candidate-r1').glob('*.png')]
names += [str(p.relative_to(src)) for p in (src/'candidate-c3/sweep').iterdir() if p.is_file() and p.suffix in ('.png','.json')]
items = []
for n in sorted(set(names)):
    p = src/n
    assert p.is_file(), n
    assert not any(k in p.parts for k in ('data','projects','auth.json','settings.json')), n
    q = dst/n
    q.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(p,q)
    raw = q.read_bytes()
    items.append({'path':n,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'sourceMtimeUTC':datetime.datetime.fromtimestamp(p.stat().st_mtime,datetime.timezone.utc).isoformat()})
manifest = {'schema':1,'productSource':'6670ed4537af3b37f0e5849921e1e64a3249748c','baseline':'9cb05ba732b55413fbdb3fff095860de95cb93d0','scope':'Allowlisted synthetic screenshots, scripts, measurement and logs only; no live/config/auth/cookies/data roots','payloadCount':len(items),'payloadBytes':sum(x['bytes'] for x in items),'files':items}
(dst/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
(dst/'manifest.sha256').write_text(''.join(f"{x['sha256']}  {x['path']}\n" for x in items))
actual = {str(p.relative_to(dst)) for p in dst.rglob('*') if p.is_file()}
assert actual == {x['path'] for x in items}|{'manifest.json','manifest.sha256'}
print(json.dumps({k:manifest[k] for k in ('payloadCount','payloadBytes')}))
