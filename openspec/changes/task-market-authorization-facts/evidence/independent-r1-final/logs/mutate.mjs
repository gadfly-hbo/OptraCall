// Independent R1-final mutation probe. Runs only inside .local/r1-final/mutation (git archive of d77d109).
// Restores via file backups; never touches the real worktree; no git writes.
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from 'node:fs';
import { execSync } from 'node:child_process';

const D = 'src/host/external-dispatch.ts';
const P = 'src/host/external-agent-port.ts';
const H = 'src/host/ui/external-proposal-state.ts';
const TESTS = 'tests/external-repository-facts.test.ts tests/external-proposal-state.test.ts tests/external-dispatch-facts-ui.test.ts';

const mutations = [
  { id: 'M1-authorize-fact-gate-off', file: D,
    from: "if (fact.visibility === 'unknown' || fact.visibility !== normalized.repository.visibility) {",
    to: "if (false) {" },
  { id: 'M2-authorize-unknown-clause-removed', file: D,
    from: "if (fact.visibility === 'unknown' || fact.visibility !== normalized.repository.visibility) {",
    to: "if (fact.visibility !== normalized.repository.visibility) {" },
  { id: 'M3-publish-fail-open-without-seam', file: D,
    from: "  async #assertRepositoryVisibility(work: ExternalWork): Promise<void> {\n    const grant",
    to: "  async #assertRepositoryVisibility(work: ExternalWork): Promise<void> {\n    if (!this.#repositoryFact) return;\n    const grant" },
  { id: 'M4-publish-unknown-clause-removed', file: D,
    from: "if (fact.visibility === 'unknown' || fact.visibility !== grant.repository.visibility) throw",
    to: "if (fact.visibility !== grant.repository.visibility) throw" },
  { id: 'M5-failure-requestId-wrong', file: P,
    from: "\n            requestId: context.requestId,",
    to: "\n            requestId: 'some-other-run'," },
  { id: 'M6-old-failure-skip-removed', file: H,
    from: "      if (!currentRun) continue;\n      const structured",
    to: "      const structured" },
];

function run(logFile) {
  let exit = 0;
  try { execSync(`node --test ${TESTS} > ${logFile} 2>&1`, { stdio: 'ignore' }); }
  catch (e) { exit = e.status ?? 1; }
  const log = readFileSync(logFile, 'utf8');
  const pass = (log.match(/ℹ pass (\d+)/) || [])[1];
  const fail = (log.match(/ℹ fail (\d+)/) || [])[1];
  return { exit, pass, fail };
}

const baseline = run('../mutation-baseline.log');
console.log(`baseline: exit=${baseline.exit} pass=${baseline.pass} fail=${baseline.fail}`);
if (baseline.exit !== 0) { console.log('BASELINE NOT GREEN — abort'); process.exit(1); }

for (const m of mutations) {
  const src = readFileSync(m.file, 'utf8');
  if (!src.includes(m.from)) { console.log(`${m.id}: PATTERN NOT FOUND`); process.exit(1); }
  copyFileSync(m.file, m.file + '.bak');
  writeFileSync(m.file, src.replace(m.from, m.to));
  const r = run(`../mutation-${m.id}.log`);
  const detected = r.exit !== 0 && Number(r.fail) > 0;
  console.log(`${m.id}: exit=${r.exit} pass=${r.pass} fail=${r.fail} detected=${detected}`);
  copyFileSync(m.file + '.bak', m.file);
  if (readFileSync(m.file, 'utf8') !== src) { console.log(`${m.id}: RESTORE MISMATCH`); process.exit(1); }
  unlinkSync(m.file + '.bak');
}

const restored = run('../mutation-restore.log');
console.log(`restore: exit=${restored.exit} pass=${restored.pass} fail=${restored.fail}`);