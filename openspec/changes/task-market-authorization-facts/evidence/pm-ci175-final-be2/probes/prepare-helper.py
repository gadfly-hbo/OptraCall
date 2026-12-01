from pathlib import Path
r=Path('/workspace/issue167-ci-final-independent');s=(r/'source/tests/case-project-declarations-runtime.test.ts').read_text();a=s.index('  let retiringHistoryConflicts = 0;');b=s.index('  const start = async',a);helper=s[a:b]
p=r/'source/.local';p.mkdir(exist_ok=True)
(p/'actual-helper.ts').write_text("import { readJson } from '../tests/fixtures/joint-context.ts';\nexport function makeHelper(host: {request: (route: string)=>Promise<Response>}, route: string) {\n"+helper+"return { idle, conflicts: () => retiringHistoryConflicts };\n}\n")
(r/'logs/extracted-helper.txt').write_text(helper)
