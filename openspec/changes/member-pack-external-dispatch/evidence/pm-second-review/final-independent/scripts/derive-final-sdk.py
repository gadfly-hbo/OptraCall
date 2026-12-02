from pathlib import Path
import hashlib,json
r=Path('/workspace/issue176-pm-final-independent/raw/final-binding-sdk-v5')
o=json.loads((r/'observations.json').read_text());body=(r/'frozen-body.txt').read_text();dom=(r/'ready-drawer-dom.txt').read_text();sha=hashlib.sha256(body.encode()).hexdigest()
out={key:o[key] for key in ['candidate','bindingEpoch','globalInvalidation','titleEqualsUi','publishBodyEqualsFrozen','localReasonFoundInAnyOutbound','personalTools','tools']}
out.update({'displayedBodyEqualsFrozen':body in dom,'bytes':len(body.encode()),'sha256':sha,'hashDisplayed':sha in dom})
(r/'byte-context-observations.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(json.dumps({'candidate':o['candidate'],'bytes':out['bytes'],'sha256':sha,'allByteTitleChecks':all(out[key] for key in ['titleEqualsUi','publishBodyEqualsFrozen','displayedBodyEqualsFrozen','hashDisplayed'])},ensure_ascii=False))
