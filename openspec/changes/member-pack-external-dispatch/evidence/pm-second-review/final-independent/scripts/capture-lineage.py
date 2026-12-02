from pathlib import Path
import hashlib, json, subprocess

root = Path('/workspace/issue176-pm-final-independent')
repo = '/workspace/OptraCall-176-pm-final-independent'
def git(*args):
    return subprocess.check_output(['git', '-C', repo, *args])
main = '8bb498fcbc0a756c7a4b7646b000cfb8c3680594'
head = git('rev-parse', 'HEAD').decode().strip()
revisions = list(dict.fromkeys(['1d8ef0ddda33102fdca8c1bf57c73c80d0e36293', 'feac959d0a6d59cfc13d94e217fd23d1d6786bc6', 'a6c77e459273c8559c97e83140876e47955139f4', '9487d41b75e042cc594492e044ca42cb3c4e09eb', '6df2dbacc04281fb86924648f01ac36279148ae5', 'd424e0cd8461f3ac0ac5068d66cd63dea0d3c970', 'ba540551117f76d28e5e98e05738494cdf22a24e', 'f77866de893e92893f37cd3a464165f851048475', head]))
paths = git('diff', '--name-only', main + '..' + head, '--', 'src', 'tests', 'scripts', 'docs').decode().splitlines() + ['package.json', 'package-lock.json']
rows = []
for revision in revisions:
    files = []
    for name in sorted(set(paths)):
        process = subprocess.run(['git', '-C', repo, 'show', revision + ':' + name], capture_output=True)
        if process.returncode:
            files.append({'path': name, 'present': False})
        else:
            files.append({'path': name, 'bytes': len(process.stdout), 'sha256': hashlib.sha256(process.stdout).hexdigest()})
    rows.append({'candidate': revision, 'tree': git('rev-parse', revision + '^{tree}').decode().strip(), 'files': files})
out = root / 'raw' / 'lineage'
out.mkdir(exist_ok=True)
(out / 'source-identities.json').write_text(json.dumps({'method': 'Read-only git show of immutable historical sources; derived now, not relabelled as an original runtime capture.', 'revisions': rows}, ensure_ascii=False, indent=2))
print(json.dumps({'revisions': len(rows), 'paths': len(set(paths))}))
