"""Explicit payload allowlist; dry-run until complete CI provenance is imported."""
from pathlib import Path
import datetime,hashlib,json,re,sys

root=Path('/workspace/issue176-pm-final-independent')
top={'report.md','matrix.md','commands.md','user-gallery.md','inputs.json'}
controls={'manifest.json','manifest.sha256','SEALED.txt'}
blocked_parts={'data','projects','external-work','external-delivery','node_modules','.git'}
json_names={'observations.json','comparison.json','import.json','source-identities.json','diagnosis-readback.json','host-auto-user-exemption.json','fixture-failure-explanation.json','publication-diagnostic.json','byte-confirm-observations.json','byte-context-observations.json','masked-observations.json','final-audit.json','identity.json','ci-readback.json','run.json','jobs.json','skipped-tests.json'}
image_folders={'binding-epoch-first-open','fixed-binding-epoch-sdk','summary-input','reviewed-invalid-inputs','final-binding-first-open','final-binding-sdk-v5','final-api-dom-readback-v2','final-representatives'}
text_folders={'final-binding-sdk-v5','final-api-dom-readback-v2','final-representatives','reviewed-invalid-inputs','summary-input'}
def approved(rel):
    parts=rel.parts
    if any(part in blocked_parts for part in parts): return False
    if len(parts)==1: return rel.name in top
    if parts[0]=='exports': return rel.suffix in {'.json','.jsonl','.md'}
    if parts[0]=='scripts': return rel.suffix in {'.mjs','.py'} and rel.name!='demo-review.mjs'
    if parts[0]!='raw': return False
    if rel.suffix in {'.log','.exit'}: return True
    if rel.name=='tool-errors.txt': return True
    if rel.name=='upstream.json' and len(parts)==3: return True
    if rel.suffix=='.json' and (rel.name in json_names or rel.name.endswith(('identity.json','runtime.json'))): return True
    if rel.suffix=='.png' and len(parts)>2 and parts[1] in image_folders: return True
    if rel.suffix=='.txt' and len(parts)>2 and parts[1] in text_folders: return True
    if parts[1]=='lineage' and rel.name in {'matrix-d424-interim.md','report-pre-final-interim.md'}: return True
    return False

if (root/'SEALED.txt').exists(): raise SystemExit('Already sealed; do not write again.')
rows=[];excluded=0
for file in sorted(root.rglob('*')):
    if not file.is_file():continue
    rel=file.relative_to(root)
    if rel.as_posix() in controls:continue
    if not approved(rel): excluded+=1;continue
    data=file.read_bytes();rows.append({'path':rel.as_posix(),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
largest=max(rows,key=lambda row:row['bytes'])
summary={'candidate':'a26e44dd51f96e6dec1552a2e1935250218e1c9a','payloadCount':len(rows),'payloadBytes':sum(row['bytes']for row in rows),'largest':largest,'excludedFiles':excluded,'under100MiBPerFile':largest['bytes']<100*1024*1024}
assert summary['under100MiBPerFile']
assert json.loads((root/'inputs.json').read_text())['candidate']==summary['candidate']
ci=json.loads((root/'raw/final-ci/ci-readback.json').read_text())
assert ci['headSha']==summary['candidate'] and ci['conclusion']=='success' and ci['scopeFull'] and ci['checkSuccess'] and ci['buildStamp'] and ci['auditHighSuccess'] and ci['fail']==0
keys=re.compile(r'^(authorityToken|apiKey|accessToken|refreshToken|cookie|authorization|set-cookie|token|credentials)$',re.I)
def inspect(value):
    if isinstance(value,dict):
        for key,item in value.items():
            if keys.match(key): assert item=='[REDACTED]',f'Unredacted credential key {key}'
            else: inspect(item)
    elif isinstance(value,list):
        for item in value: inspect(item)
paths={row['path']for row in rows}
for row in rows:
    if row['path'].startswith('exports/') and row['path'].endswith(('.json','.jsonl')):
        content=(root/row['path']).read_text()
        if row['path'].endswith('.jsonl'):
            for line in content.splitlines(): inspect(json.loads(line))
        else: inspect(json.loads(content))
for target in re.findall(r'\]\(([^)]+)\)',(root/'user-gallery.md').read_text()):
    assert target in paths,f'Gallery link is not an approved payload: {target}'
if '--dry-run' in sys.argv: print(json.dumps(summary,ensure_ascii=False,indent=2));raise SystemExit()
obj={**summary,'freeze':'ee4afd104a0c3ac1529b772b795653b901598272','sealedAtUTC':datetime.datetime.now(datetime.timezone.utc).isoformat(),'files':rows,'exclusionPolicy':'Only this explicit allowlist is approved for copying. No live runtime data/projects/config/cookies/credentials, fixture.json, raw HTTP/provider logs or full native files. Necessary redacted exports and exact source identities are included. Excluded local originals remain read-only evidence, not approved payload.','priorR1Seal':'ffb436f971008612fd863d74b49b97ed02daae6b951ca658c0eded50cdb0c439'}
data=json.dumps(obj,ensure_ascii=False,indent=2).encode();(root/'manifest.json').write_bytes(data);sha=hashlib.sha256(data).hexdigest();(root/'manifest.sha256').write_text(sha+'  manifest.json\n');(root/'SEALED.txt').write_text(f'A26 independent final evidence sealed. Stop writing this root.\nmanifest SHA256 {sha}\npayloads {len(rows)}, bytes {summary["payloadBytes"]}\nlargest {largest["path"]}: {largest["bytes"]} bytes\n')
print(json.dumps({**summary,'manifestSha256':sha},ensure_ascii=False,indent=2))
