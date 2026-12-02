from pathlib import Path
import hashlib, json, subprocess

root = Path('/workspace/issue176-pm-final-independent')
candidate = Path('/workspace/OptraCall-176-pm-final-independent')
frozen = Path('/workspace/OptraCall-170-pm-design-r2')
baseline = '8bb498fcbc0a756c7a4b7646b000cfb8c3680594'
def git(tree, *args):
    return subprocess.check_output(['git', '-C', str(tree), *args], text=True).strip()
def record(tree, rel):
    data = (tree / rel).read_bytes()
    return {'path': rel, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}

changed = git(candidate, 'diff', '--name-only', baseline + '..HEAD', '--', 'src', 'tests', 'scripts', 'docs', 'package.json', 'package-lock.json').splitlines()
extra = ['AGENTS.md', 'docs/engineering-workflow.md', 'docs/agent-session-integration.md', 'package.json', 'package-lock.json']
prefix = 'openspec/changes/member-pack-external-dispatch-design/v0.2/'
freeze_files = ['spec.md', 'tasks.md', 'demo-guide.md', 'ui-demo.html', 'demo-src/app.js', 'demo-src/base.css', 'demo-src/templates.ts', 'demo-src/crypto.js']
official = json.loads((root / 'raw/official-packages/comparison.json').read_text())
result = {
    'candidate': git(candidate, 'rev-parse', 'HEAD'), 'tree': git(candidate, 'rev-parse', 'HEAD^{tree}'),
    'status': git(candidate, 'status', '--porcelain'), 'workspace': str(candidate),
    'mainBaseline': baseline, 'r1Candidate': '1d8ef0ddda33102fdca8c1bf57c73c80d0e36293',
    'firstReviewEvidence': '4f75f46f3302fba3452088d2ef0345c648e0251d',
    'freeze': git(frozen, 'rev-parse', 'HEAD'), 'frozenWorkspace': str(frozen),
    'sourceAndChecks': [record(candidate, rel) for rel in sorted(set(changed + extra))],
    'frozenFiles': [record(frozen, prefix + name) for name in freeze_files],
    'toolchain': {'node': subprocess.check_output(['/workspace/scratch/visual-ci-toolchain/bin/node', '--version'], text=True).strip(), 'npm': '11.12.1', 'playwright': '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs', 'chromium': '/usr/bin/chromium'},
    'officialPackages': [{'name': item['name'], 'version': item['version'], 'installedPath': item['installedPath'], 'fileCount': item['fileCount'], 'integrityMatch': item['integrityMatch'], 'missing': item['missing'], 'extra': item['extra'], 'changed': item['changed']} for item in official],
    'scope': 'Product/input identities only. No live config, authorization, cookie, credentials or original runtime roots included.',
}
(root / 'inputs.json').write_text(json.dumps(result, ensure_ascii=False, indent=2))
print(json.dumps({'candidate': result['candidate'], 'tree': result['tree'], 'clean': not result['status'], 'sourceFiles': len(result['sourceAndChecks']), 'frozenFiles': len(result['frozenFiles'])}, ensure_ascii=False))
