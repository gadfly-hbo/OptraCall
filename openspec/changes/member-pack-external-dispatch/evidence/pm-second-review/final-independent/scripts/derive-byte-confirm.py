from pathlib import Path
import hashlib, json

root = Path('/workspace/issue176-pm-final-independent/raw/final-candidate-sdk-ui')
body = (root / 'frozen-body.txt').read_text()
dom = (root / 'ready-drawer-dom.txt').read_text()
source = json.loads((root / 'observations.json').read_text())
digest = hashlib.sha256(body.encode()).hexdigest()
result = {
    'candidate': source['candidate'],
    'displayedBodyEqualsFrozen': body in dom,
    'bodyBytes': len(body.encode()),
    'sha256': digest,
    'hashWasDisplayed': digest in dom,
    'uiTitle': source['uiTitle'],
    'publishedTitle': source['publishedTitle'],
    'titleEqualsUi': source['titleEqualsUi'],
    'publishBodyEqualsFrozen': source['publishBodyEqualsFrozen'],
}
(root / 'byte-confirm-observations.json').write_text(json.dumps(result, ensure_ascii=False, indent=2))
print(json.dumps(result, ensure_ascii=False, indent=2))
