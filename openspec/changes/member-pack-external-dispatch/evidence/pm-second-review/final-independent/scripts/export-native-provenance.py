from pathlib import Path
import hashlib, json, re

root=Path('/workspace/issue176-pm-final-independent')
blocked=re.compile(r'^(authorityToken|apiKey|accessToken|refreshToken|cookie|authorization|set-cookie|token|credentials)$',re.I)
def redact(value):
    if isinstance(value,dict): return {key:'[REDACTED]' if blocked.match(key) else redact(item) for key,item in value.items()}
    if isinstance(value,list): return [redact(item) for item in value]
    return value
sources=[]
for folder in ['fixed-binding-epoch-sdk','final-binding-sdk-v5']:
    http=json.loads((root/'raw'/folder/'http.json').read_text())
    rows=[item for item in http if item['method']=='GET' and isinstance(item['json'],dict) and item['json'].get('snapshot',{}).get('sessionFile')]
    native=Path(rows[0]['json']['snapshot']['sessionFile'])
    raw=native.read_bytes(); entries=[json.loads(line) for line in raw.decode().splitlines()]
    selected=[]
    for entry in entries:
        data=entry.get('data',{}); context=data.get('providedContext',{}) if isinstance(data,dict) else {}
        if entry.get('type')=='custom' and entry.get('customType')=='optracall.run' and data.get('phase')=='started' and any(token in context.get('originalUserText','') for token in ['SYNTHETIC_OLD_BINDING_TOOL_BODY_176','REAL_USER_WORDS_MUST_REMAIN_176']): selected.append(redact(entry))
        if entry.get('type')=='message' and entry.get('message',{}).get('role')=='user' and any(token in json.dumps(entry,ensure_ascii=False) for token in ['SYNTHETIC_OLD_BINDING_TOOL_BODY_176','REAL_USER_WORDS_MUST_REMAIN_176']): selected.append(redact(entry))
    target=root/'exports'/folder/'native-quote-provenance.jsonl';target.parent.mkdir(exist_ok=True,parents=True)
    target.write_text(''.join(json.dumps(entry,ensure_ascii=False)+'\n' for entry in selected))
    sources.append({'source':str(native),'sourceBytes':len(raw),'sourceSha256':hashlib.sha256(raw).hexdigest(),'export':str(target.relative_to(root)),'selectedEntries':len(selected)})
(root/'exports'/'native-provenance-index.json').write_text(json.dumps({'method':'Read-only exact original native started receipts and matching user messages, selected by synthetic audit markers; credential keys recursively redacted. No live runtime directory copied.','sources':sources},ensure_ascii=False,indent=2))
print(json.dumps({'nativeSources':len(sources),'entries':sum(item['selectedEntries'] for item in sources)}))
