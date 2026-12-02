"""Export only review-relevant local synthetic HTTP/provider records; never live runtime roots."""
from pathlib import Path
import hashlib, json, re

root = Path('/workspace/issue176-pm-final-independent')
blocked = re.compile(r'^(authorityToken|apiKey|accessToken|refreshToken|cookie|authorization|set-cookie|token|credentials)$', re.I)
def redact(value):
    if isinstance(value, dict):
        return {key: '[REDACTED]' if blocked.match(key) else redact(item) for key, item in value.items()}
    if isinstance(value, list):
        return [redact(item) for item in value]
    return value

sources = []
folders = {'migration-r2', 'reviewed-sdk-ui', 'final-candidate-sdk-ui', 'final-candidate-realtime-permission', 'representatives', 'final-representatives', 'binding-epoch-first-open', 'binding-epoch-sdk', 'fixed-binding-epoch-first-open', 'fixed-binding-epoch-sdk'}
folders.update(path.name for path in (root/'raw').iterdir() if path.is_dir() and path.name.startswith(('final-binding-', 'final-api-dom-readback')))
for folder in sorted(folders):
    names = ['http.json', 'provider-requests.json']
    if folder in ('final-binding-product', 'final-binding-product-v3'):
        names.append('bootstrap-http.json')
    for name in names:
        path = root / 'raw' / folder / name
        if path.is_file():
            data = path.read_bytes()
            target = root / 'exports' / folder / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(json.dumps(redact(json.loads(data)), ensure_ascii=False, indent=2))
            sources.append({'source': str(path.relative_to(root)), 'sourceBytes': len(data), 'sourceSha256': hashlib.sha256(data).hexdigest(), 'export': str(target.relative_to(root))})
(root / 'exports' / 'redaction-index.json').write_text(json.dumps({'rule': 'Recursive exact-key credential/header redaction. Sources are synthetic and remain local, not payload. Live data/project/config/auth roots are never exported.', 'sources': sources}, ensure_ascii=False, indent=2))
rows=[]
for path in sorted((root/'exports').rglob('*')):
    if path.is_file() and path.name!='index.md':
        rel=path.relative_to(root/'exports').as_posix()
        rows.append(f'| [{rel}]({rel}) | '+('必要原件递归脱敏导出' if path.name in {'http.json','provider-requests.json','bootstrap-http.json','native-quote-provenance.jsonl'} else '来源hash/长度及脱敏说明')+' |')
(root/'exports/index.md').write_text('# 获准脱敏导出索引\n\n原HTTP/provider/raw native保持本机只读，不整体归档；下列为获准载荷，不含live配置、cookie或credentials。原source hash/长度在index JSON。\n\n| 文件 | 范围 |\n| --- | --- |\n'+'\n'.join(rows)+'\n')
print(json.dumps({'exports': len(sources)}, ensure_ascii=False))
