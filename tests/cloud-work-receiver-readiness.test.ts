import test from 'node:test';
import assert from 'node:assert/strict';
import { assessCloudReceiverReadiness } from '../src/host/cloud-work-receiver/readiness.ts';
import { readVerifiedCloudCommit } from '../src/host/cloud-work-receiver/verified-state.ts';
import { createGithubCloudReadAdapter } from '../src/host/cloud-work-receiver/connector-read.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import { CloudWorkReceiver } from '../src/host/cloud-work-receiver/receiver.ts';
import { createMemoryCloud, receiverConfig, v2CommentBody, WORKER_A, GENESIS_COMMIT } from './cloud-work-receiver-helpers.ts';
import type { CloudWorkReceiverConfig } from '../src/host/cloud-work-receiver/types.ts';

async function installed() {
  const cloud = createMemoryCloud(), config = receiverConfig({ now: () => Date.parse('2026-11-30T10:00:00.000Z') });
  const receiver = new CloudWorkReceiver(config, cloud.adapter);
  const claim = cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  await receiver.handleIssueCommentEvent({ issueNumber: 7, commentId: claim.id, envelope: 'created', runId: 'run-1' });
  return { cloud, config, receiver };
}

test('unconfigured or incomplete trust domains stay unready with zero reads and zero writes', async () => {
  for (const config of [null, receiverConfig({ repositoryId: undefined }), receiverConfig({ genesisCommit: undefined }), receiverConfig({ trustedWriterIds: [] }), receiverConfig({ trustedWriterIds: ['display-name[bot]'] }), receiverConfig({ reviewedCodeSha: 'main' })]) {
    const cloud = createMemoryCloud(); let reads = 0;
    cloud.adapter.readRef = async () => { reads++; return null; };
    const result = await assessCloudReceiverReadiness(config, cloud.adapter);
    assert.equal(result.ready, false); assert.equal(reads, 0); assert.equal(cloud.updateRefCalls.length, 0);
  }
});

test('empty installed genesis remains unready until the maintainer validates a real comment-triggered synthetic Issue', async () => {
  const cloud = createMemoryCloud();
  const result = await assessCloudReceiverReadiness(receiverConfig(), cloud.adapter);
  assert.equal(result.ready, false); assert.equal(result.reason, 'run-unproven');
  assert.equal(cloud.tip(), GENESIS_COMMIT); assert.equal(cloud.updateRefCalls.length, 0);
});

test('I166: the original Host connector recognizes only the canonical empty-tree absence', async () => {
  const canonical = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
  const adapter = createGithubCloudReadAdapter('acme/synthetic', async request => {
    if (request.method === 'tree') throw new ExternalWorkError('cloud_evidence_missing', 404);
    throw new Error('unexpected read');
  });
  assert.deepEqual(await adapter.readTree(canonical), []);
  await assert.rejects(adapter.readTree('b'.repeat(40)), (error: unknown) => {
    assert.ok(error instanceof ExternalWorkError);
    assert.equal((error as ExternalWorkError).code, 'cloud_evidence_missing');
    return true;
  });
});

test('I166 negative controls: a materialized placeholder, wrong genesis or non-zero-parent root is never accepted', async () => {
  const cloud = createMemoryCloud();
  const root = cloud.commits.get(GENESIS_COMMIT)!;
  cloud.trees.set(root.treeSha, [{ path: 'optracall-cloud-work/issue-7.json', blobSha: '3'.repeat(40) }]);
  assert.equal(await readVerifiedCloudCommit(cloud.adapter, receiverConfig(), GENESIS_COMMIT), null);
  cloud.trees.set(root.treeSha, []);
  assert.equal(await readVerifiedCloudCommit(cloud.adapter, receiverConfig({ genesisCommit: 'f'.repeat(40) }), GENESIS_COMMIT), null);
  root.parents.push('a'.repeat(40));
  assert.equal(await readVerifiedCloudCommit(cloud.adapter, receiverConfig(), GENESIS_COMMIT), null);
});

test('the exact current sealed state proves setup read-only; generic assertions about a run are insufficient', async () => {
  const { cloud, config } = await installed();
  const writes = cloud.updateRefCalls.length, comments = cloud.createCommentCalls.length;
  assert.deepEqual(await assessCloudReceiverReadiness(config, cloud.adapter), { ready: true, checks: { config: 'pass', workflowFile: 'pass', stateRef: 'pass', protection: 'pass', runRelationship: 'pass' } });
  assert.equal(cloud.updateRefCalls.length, writes); assert.equal(cloud.createCommentCalls.length, comments);
  cloud.finalizations.delete(cloud.tip()!);
  assert.equal((await assessCloudReceiverReadiness(config, cloud.adapter)).ready, false);
});

for (const problem of ['ref-missing', 'ref-unreadable', 'protection', 'workflow', 'writer', 'code', 'repository-id', 'genesis'] as const) test(`readiness refuses ${problem} without installing or writing`, async () => {
  const { cloud, config } = await installed();
  const writes = cloud.updateRefCalls.length;
  let candidate: CloudWorkReceiverConfig = config;
  switch (problem) {
    case 'ref-missing': cloud.refs.clear(); break;
    case 'ref-unreadable': cloud.adapter.readRef = async () => { throw new Error('unavailable'); }; break;
    case 'protection': cloud.adapter.checkProtection = async () => false; break;
    case 'workflow': candidate = { ...config, workflowPath: '.github/workflows/other.yml' }; break;
    case 'writer': candidate = { ...config, trustedWriterIds: ['9999'] }; break;
    case 'code': candidate = { ...config, reviewedCodeSha: 'f'.repeat(40) }; break;
    case 'repository-id': candidate = { ...config, repositoryId: '9999' }; break;
    case 'genesis': candidate = { ...config, genesisCommit: 'f'.repeat(40) }; break;
  }
  assert.equal((await assessCloudReceiverReadiness(candidate, cloud.adapter)).ready, false);
  assert.equal(cloud.updateRefCalls.length, writes);
});

test('dispatch-only setup does not pretend the normal issue_comment trigger was verified', async () => {
  const cloud = createMemoryCloud();
  cloud.runs.set('run-1', { ...cloud.runs.get('run-1')!, eventId: 'workflow_dispatch:1' });
  const config = receiverConfig({ now: () => Date.parse('2026-11-30T10:00:00.000Z') });
  cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  await new CloudWorkReceiver(config, cloud.adapter).rescanIssue({ issueNumber: 7, runId: 'run-1' });
  assert.equal((await assessCloudReceiverReadiness(config, cloud.adapter)).ready, false);
  assert.ok(cloud.finalizations.size > 0);
});
