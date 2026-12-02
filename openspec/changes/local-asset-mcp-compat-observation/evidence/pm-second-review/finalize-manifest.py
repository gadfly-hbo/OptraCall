from pathlib import Path
import json,hashlib,datetime
root=Path(__file__).resolve().parent
selected=[]
for p in root.iterdir():
 if p.is_file() and not p.is_symlink() and p.suffix in {'.md','.ts','.py'}:selected.append(p)
for prefix in ['raw','logs','main-audit','native','responses-native','scan/native']:
 folder=root/prefix
 if folder.exists():selected.extend(p for p in folder.rglob('*')if p.is_file()and not p.is_symlink())
ui=root/'ui'
selected.extend(p for p in ui.iterdir()if p.is_file()and not p.is_symlink()and p.suffix in {'.html','.jpg'})
selected.extend(p for p in (ui/'shots').glob('*.png')if not p.is_symlink())
files=[]
for p in sorted(set(selected)):
 b=p.read_bytes();files.append({'path':str(p.relative_to(root)),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
manifest={'schemaVersion':1,'candidate':'ec141eceec0eb4433a479d086fcd3b3e1a8f9297','main':'c6372fcf1ea80d151ec98c5cd17cb216de7d3f92','frozen':'7cc59ea57d16848667d3f743d37c743dfb5650d1','createdAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'Read-only independent R1 second review; curated synthetic/public evidence. Runtime Host auth/settings/configuration directories, node_modules, dist and candidate test caches are excluded. Original early loading captures and failures are preserved, not promoted to passed states.','fullCheck':'PARTIAL_CANCELLED by PM instruction after four early failures; scoped isolation3PASS1SKIP preserved.','files':files,'pngOriginals':len(list((ui/'shots').glob('*.png'))),'contactSheets':len(list(ui.glob('*contact*.jpg')))}
(root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'files':len(files),'bytes':sum(row['bytes']for row in files),'pngOriginals':manifest['pngOriginals'],'contactSheets':manifest['contactSheets']},indent=2))
