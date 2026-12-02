"""Verify the sealed payload against committed Git blobs, not just local files."""
from pathlib import Path
import subprocess, json, hashlib, sys

ref = sys.argv[1] if len(sys.argv) > 1 else 'HEAD'
prefix = 'openspec/changes/workspace-ui-consistency/evidence/'
def git(*args):
    return subprocess.check_output(['git', *args])
manifest = json.loads(git('show', f'{ref}:{prefix}manifest.json'))
expected = {x['path'] for x in manifest['files']}
actual = {x.decode().removeprefix(prefix) for x in git('ls-tree', '-r', '--name-only', ref, '--', prefix).splitlines()}
assert actual == expected | {'manifest.json','manifest.sha256'}, (sorted(actual-expected),sorted(expected-actual))
for item in manifest['files']:
    raw = git('show', f"{ref}:{prefix}{item['path']}")
    assert len(raw) == item['bytes'], item['path']
    assert hashlib.sha256(raw).hexdigest() == item['sha256'], item['path']
assert sum(x['bytes'] for x in manifest['files']) == manifest['payloadBytes']
assert len(manifest['files']) == manifest['payloadCount']
print(f"PASS {ref}: {manifest['payloadCount']} payloads/{manifest['payloadBytes']} bytes; exact Git blob coverage")
