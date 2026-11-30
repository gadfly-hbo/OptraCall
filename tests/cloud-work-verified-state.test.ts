import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cloudAncestorOrSelf, findLatestIssueState, readVerifiedCloudCommit } from '../src/host/cloud-work-receiver/verified-state.ts';
import { makeFinalization } from '../src/host/cloud-work-receiver/finalization.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import { makeRegister, makeRun, receiverConfig } from './cloud-work-receiver-helpers.ts';
import type { CloudCommitValue, CloudTreeEntry, CloudWorkReceiverAdapter, CloudWorkState } from '../src/host/cloud-work-receiver/types.ts';
import type { CloudFinalization } from '../src/host/cloud-work-receiver/finalization.ts';

const hash = (value: string) => createHash('sha1').update(value).digest('hex');
function fixture() {
  const root = '1'.repeat(40), empty = hash('empty');
  const config = receiverConfig({ genesisCommit: root, repositoryId: '123' });
  const run = makeRun('71', { eventId: 'issue_comment:1' });
  const trees = new Map<string, CloudTreeEntry[]>([[empty, []]]), blobs = new Map<string, string>();
  const commits = new Map<string, CloudCommitValue>([[root, { sha: root, treeSha: empty, parents: [], message: 'approved installation root' }]]);
  const seals = new Map<string, CloudFinalization>();
  const forbidden = async (): Promise<never> => { assert.fail('proof must be read-only'); };
  // Synthetic IO here tests history logic; platform signature/job/log facts are
  // exercised independently in cloud-work-finalization.test.ts, not faked as live GitHub.
  const adapter: CloudWorkReceiverAdapter = {
    checkProtection: async () => true,
    readCommit: async sha => commits.get(sha) ?? null, readTree: async sha => trees.get(sha) ?? [], readBlob: async sha => blobs.get(sha) ?? null,
    readFinalization: async input => seals.get(input.commit.sha) ?? null,
    readRef: async () => null, readIssue: async () => null, readComments: async () => [], readRun: async () => run,
    createBlob: forbidden, createTree: forbidden, createCommit: forbidden, updateRef: forbidden, createComment: forbidden,
  };
  function append(issue: number, workId: string, parent: string, prior?: CloudWorkState) {
    const state = prior ? structuredClone(prior) : initialCloudWorkState(makeRegister({ workId }), issue, config.repository, 'e'.repeat(64));
    if (prior) state.seq++;
    state.lastWriter = { ...run, parentCommit: parent, acceptedAt: '2026-11-30T10:00:00.000Z' };
    const stateBytes = JSON.stringify(state), blob = hash(stateBytes); blobs.set(blob, stateBytes);
    const path = `optracall-cloud-work/issue-${issue}.json`;
    const entries = [...trees.get(commits.get(parent)!.treeSha)!.filter(entry => entry.path !== path), { path, blobSha: blob }];
    const tree = hash(JSON.stringify(entries)); trees.set(tree, entries);
    const sha = hash(`${parent}:${tree}`), commit = { sha, treeSha: tree, parents: [parent], message: `optracall-work ${workId} seq=${state.seq} request=synthetic-${state.seq}` }; commits.set(sha, commit);
    seals.set(sha, makeFinalization({ stateCommit: sha, stateBytes, state, run, config, finalizedAt: '2026-11-30T10:00:00.500Z' }));
    return { sha, state, stateBytes, entries, commit, blob };
  }
  return { root, config, adapter, trees, commits, seals, append };
}

test('shared ref has one global parent chain while two Issues each legitimately begin at seq=0', async () => {
  const f = fixture(), a = f.append(7, 'work-A', f.root), b = f.append(8, 'work-B', a.sha);
  assert.ok(await readVerifiedCloudCommit(f.adapter, f.config, b.sha));
  assert.equal((await findLatestIssueState(f.adapter, b.sha, 7))!.commit.sha, a.sha);
  assert.equal((await findLatestIssueState(f.adapter, b.sha, 8))!.commit.sha, b.sha);
  assert.equal(await cloudAncestorOrSelf(f.adapter, b.sha, a.sha), true);
  assert.equal(await cloudAncestorOrSelf(f.adapter, a.sha, b.sha), false, 'a previously proved descendant detects rollback');
  const a2 = f.append(7, 'work-A', b.sha, a.state);
  assert.ok(await readVerifiedCloudCommit(f.adapter, f.config, a2.sha));
  assert.equal((await findLatestIssueState(f.adapter, a2.sha, 8))!.commit.sha, b.sha);
});

for (const problem of ['missing-seal', 'borrowed-seal', 'changed-other-issue', 'merge', 'missing-root-config', 'nonempty-genesis'] as const) test(`global proof refuses ${problem}`, async () => {
  const f = fixture(), a = f.append(7, 'work-A', f.root), b = f.append(8, 'work-B', a.sha);
  switch (problem) {
    case 'missing-seal': f.seals.delete(b.sha); break;
    case 'borrowed-seal': f.seals.set(b.sha, f.seals.get(a.sha)!); break;
    case 'changed-other-issue': f.trees.set(b.commit.treeSha, b.entries.map(entry => entry.path.includes('issue-7') ? { ...entry, blobSha: 'f'.repeat(40) } : entry)); break;
    case 'merge': b.commit.parents.push(f.root); break;
    case 'missing-root-config': delete f.config.genesisCommit; break;
    case 'nonempty-genesis': f.trees.set(f.commits.get(f.root)!.treeSha, a.entries); assert.equal(await readVerifiedCloudCommit(f.adapter, f.config, f.root), null); return;
  }
  assert.equal(await readVerifiedCloudCommit(f.adapter, f.config, b.sha), null);
});
