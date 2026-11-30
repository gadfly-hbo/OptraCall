import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFinalization, finalizationsFromLog, FINALIZATION_PREFIX, finalizedState } from '../src/host/cloud-work-receiver/finalization.ts';
import { readGithubStateFinalization } from '../src/host/cloud-work-receiver/github-state-proof.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import { makeRegister, receiverConfig, makeRun } from './cloud-work-receiver-helpers.ts';
import type { GithubHostRead } from '../src/host/github-host-read.ts';

const candidateAt = '2026-11-30T10:00:00.000Z', finalizedAt = '2026-11-30T10:00:00.500Z';
function fixture() {
  const config = receiverConfig({ genesisCommit: 'c'.repeat(40), repositoryId: '123' }), run = makeRun('71', { eventId: 'issue_comment:2' });
  const state = initialCloudWorkState(makeRegister(), 7, config.repository, 'e'.repeat(64));
  const commit = { sha: 'a'.repeat(40), treeSha: 'b'.repeat(40), parents: ['c'.repeat(40)], message: 'optracall-work work-1 seq=0 request=register' };
  state.lastWriter = { ...run, parentCommit: commit.parents[0]!, acceptedAt: candidateAt };
  const stateBytes = JSON.stringify(state), marker = makeFinalization({ stateCommit: commit.sha, stateBytes, state, run, finalizedAt, config });
  const facts = {
    commit: { sha: commit.sha, parents: [{ sha: commit.parents[0] }], commit: { message: commit.message, tree: { sha: commit.treeSha }, verification: { verified: true, reason: 'valid' } }, author: { id: Number(run.writerId) }, committer: { id: Number(run.writerId), login: 'synthetic-bot' } },
    protection: { enforce_admins: { enabled: true }, allow_deletions: { enabled: false }, allow_force_pushes: { enabled: false }, restrictions: { users: [{ id: Number(run.writerId) }], apps: [], teams: [] } },
    run: { id: 71, run_attempt: 2, event: 'issue_comment', path: config.workflowPath, head_sha: 'd'.repeat(40), repository: { full_name: config.repository, id: 123 } },
    jobs: { total_count: 1, jobs: [{ id: 72, run_id: 71, run_attempt: 2, name: 'Receive work protocol comments', head_sha: 'd'.repeat(40), status: 'completed', conclusion: 'failure', started_at: candidateAt, completed_at: '2026-11-30T10:00:01.000Z' }] },
    logs: { text: `2026-11-30T10:00:00.501Z ${FINALIZATION_PREFIX}${JSON.stringify(marker)}\nfailed: ACK response lost\n` },
  };
  const calls: GithubHostRead[] = [];
  const read = async (request: GithubHostRead) => {
    calls.push(request);
    switch (request.method) {
      case 'commit': return facts.commit;
      case 'protection': return facts.protection;
      case 'branch-rules': return [];
      case 'run': return facts.run;
      case 'jobs': return facts.jobs;
      case 'job-logs': return facts.logs;
      case 'file': return { encoding: 'base64', content: Buffer.from('fixed reviewed workflow bytes').toString('base64') };
      default: assert.fail(`unexpected evidence ${request.method}`);
    }
  };
  return { config, run, state, stateBytes, commit, marker, facts, calls, read, verify: () => readGithubStateFinalization({ config, state, stateBytes, commit, read }) };
}

test('exact signed commit and failed receiver job prove a pre-ACK durable transaction at its post-CAS upper bound', async () => {
  const f = fixture();
  assert.deepEqual(await f.verify(), f.marker);
  assert.ok(f.calls.every(call => call.repositoryId === f.config.repository));
  assert.ok(f.calls.some(call => call.method === 'run' && call.attempt === 2));
  assert.ok(f.calls.some(call => call.method === 'job-logs' && call.jobId === 72));
  assert.ok(f.calls.length < 10);
  const projected = finalizedState(f.state, f.marker);
  assert.equal(projected.lastWriter!.acceptedAt, finalizedAt);
  assert.equal(JSON.stringify(f.state), f.stateBytes, 'proof hashes original immutable bytes, never the normalized projection');
});

for (const problem of ['signature', 'writer', 'force', 'admin', 'run-attempt', 'job-run', 'job-attempt', 'job-head', 'in-progress', 'missing-log', 'forged-state', 'quoted-marker', 'duplicate-marker', 'outside-job-time'] as const) test(`platform proof refuses ${problem}`, async () => {
  const f = fixture();
  switch (problem) {
    case 'signature': f.facts.commit.commit.verification.verified = false; break;
    case 'writer': f.facts.commit.committer.id = 9999; break;
    case 'force': f.facts.protection.allow_force_pushes.enabled = true; break;
    case 'admin': f.facts.protection.enforce_admins.enabled = false; break;
    case 'run-attempt': f.facts.run.run_attempt++; break;
    case 'job-run': f.facts.jobs.jobs[0]!.run_id++; break;
    case 'job-attempt': f.facts.jobs.jobs[0]!.run_attempt++; break;
    case 'job-head': f.facts.jobs.jobs[0]!.head_sha = 'f'.repeat(40); break;
    case 'in-progress': f.facts.jobs.jobs[0]!.status = 'in_progress'; break;
    case 'missing-log': f.facts.logs.text = ''; break;
    case 'forged-state': f.state.phase = 'accepted'; break;
    case 'quoted-marker': f.facts.logs.text = `> ${FINALIZATION_PREFIX}${JSON.stringify(f.marker)}`; break;
    case 'duplicate-marker': f.facts.logs.text += `${FINALIZATION_PREFIX}${JSON.stringify(f.marker)}\n`; break;
    case 'outside-job-time': f.facts.jobs.jobs[0]!.completed_at = candidateAt; break;
  }
  assert.equal(await f.verify(), null);
});

test('workflow source advancing on main is allowed only with complete bytes equal to the reviewed workflow', async () => {
  const f = fixture();
  const read = async (request: GithubHostRead) => request.method === 'file' && request.sha === f.facts.run.head_sha ? { encoding: 'base64', content: Buffer.from('different workflow').toString('base64') } : f.read(request);
  assert.equal(await readGithubStateFinalization({ ...f, read }), null);
});

test('marker parser rejects embedded, truncated, extra-field and noncanonical time evidence', () => {
  const f = fixture(), line = `${FINALIZATION_PREFIX}${JSON.stringify(f.marker)}`;
  assert.deepEqual(finalizationsFromLog(line), [f.marker]);
  for (const invalid of [`quote ${line}`, `> ${line}`, line.slice(0, -1), `${FINALIZATION_PREFIX}${JSON.stringify({ ...f.marker, extra: true })}`, `${FINALIZATION_PREFIX}${JSON.stringify({ ...f.marker, finalizedAt: '2026-11-30' })}`]) assert.deepEqual(finalizationsFromLog(invalid), []);
});


test('verified App author and GitHub web-flow signing committer are separate identities, never inferred from actor or ACK', async () => {
  const f = fixture();
  f.facts.commit.committer = { id: 19864447, login: 'web-flow' };
  assert.deepEqual(await f.verify(), f.marker);
  f.facts.commit.author.id = 9999;
  assert.equal(await f.verify(), null, 'a verified GitHub signature cannot substitute a human author for the registered writer');
});
