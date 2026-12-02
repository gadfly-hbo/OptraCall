import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ExternalDispatch, evaluateWorkMemberPackReadability } from '../src/host/external-dispatch.ts';
import type { ExternalGrantInput, MemberPackDispatchPolicyContext } from '../src/host/external-dispatch.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalCloudPull } from '../src/host/external-cloud-pull.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import { renderExternalWorkIssue } from '../src/host/external-work-issue.ts';
import { parseOptraCallWorkV2Register } from '../src/host/external-work-v2.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import { platformConfig, platformFromState } from './fixtures/cloud-platform.ts';
import type { WorkGrant, ExternalWork } from '../src/host/external-work-types.ts';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
async function temporary(fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'optracall-member-boundary-'));
  try { await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}

test('restricted confirmation requires an exact preview from the current permission and binding epoch; missing legacy binding evidence stays masked', async () => {
  await temporary(async dir => {
    const store = new ExternalWorkStore({ dataRoot: dir }); await store.init();
    const projectId = randomUUID(), taskId = randomUUID(), enterpriseId = randomUUID(), connectionId = randomUUID();
    const repo = 'synthetic-org/confirmed-preview', accountId = '90001';
    let epoch = hash('permission-1'), selection = hash('selection-1'), revokeAfterSnapshot = false, revoked = false;
    const published: Array<{ title?: string; body: string }> = [];
    const context = (): MemberPackDispatchPolicyContext => ({ restricted: true, allowed: !revoked, reason: revoked ? 'external_work_grant_revoked' : 'eligible', enterpriseId,
      scopeMode: 'deny-detail', permissionDigest: epoch, grantIds: ['original-grant'], effectiveValidUntil: null,
      binding: { connectionId, accountId, revision: 1, selectionDigest: selection, repositories: [repo] } });
    const dispatch = new ExternalDispatch({ store, profiles: () => ({ externalDispatchAllowed: true }), memberPackPolicy: async () => {
      const snapshot = context();
      if (revokeAfterSnapshot) { revoked = true; revokeAfterSnapshot = false; }
      return snapshot;
    },
      publisher: new ExternalPublisher({ store, hostContext: () => ({ assertCurrent: () => {} }), transport: { dispatch: async request => {
        published.push({ title: request.title, body: request.body });
        return { outcome: 'succeeded', repositoryId: repo, issueNumber: 801, serviceRef: 'synthetic-801' };
      } } }),
      qualifyAssets: () => new Set(), cloudReceiverReady: async () => ({ ready: true, configured: true }),
      trustedGithubBinding: async () => ({ connectionId, accountId, repositories: [repo] }), repositoryFact: async () => ({ visibility: 'private' }),
      enterpriseDirectory: { get: () => ({ id: enterpriseId, name: '合成企业' }), enterpriseIdForProject: () => enterpriseId, associateProject: () => {} } });
    const input: ExternalGrantInput = { protocol: 'optracall-work/v2', goal: '仅编写抽象方法', scope: '公开方法模板', forbidden: '不得读企业明细',
      summary: '独立标题', deliveryCriteria: '交回合成样例', allowedExecutors: [accountId], allowedGitHubAccounts: [accountId],
      repository: { stableId: repo, visibility: 'private' }, connection: { stableId: connectionId, accountId }, enterprise: '', enterpriseId,
      assetRefs: [], inputs: [], disclosures: [], validUntil: new Date(Date.now() + 3_600_000).toISOString() };
    await assert.rejects(dispatch.authorize(projectId, taskId, input), { code: 'external_outbound_preview_mismatch' });
    const preview = await dispatch.previewOutbound(projectId, taskId, input);
    epoch = hash('permission-2');
    await assert.rejects(dispatch.authorize(projectId, taskId, { ...input, confirmedOutbound: preview.confirmedOutbound }), { code: 'external_outbound_preview_mismatch' });
    epoch = hash('permission-1'); selection = hash('selection-2');
    await assert.rejects(dispatch.authorize(projectId, taskId, { ...input, confirmedOutbound: preview.confirmedOutbound }), { code: 'external_outbound_preview_mismatch' });
    assert.equal((await store.listWorks({ projectId, taskId })).length, 0);
    const current = await dispatch.previewOutbound(projectId, taskId, input);
    const { grant, work } = await dispatch.authorize(projectId, taskId, { ...input, confirmedOutbound: current.confirmedOutbound });
    assert.equal(hash(renderExternalWorkIssue(grant, work, 1, 'issue-create')), current.bodySha256);
    await dispatch.publish(projectId, taskId, { workId: work.workId, revision: 1, action: 'issue-create', body: current.body });
    assert.equal(published.length, 1);
    assert.equal(published[0]!.title, current.title, 'preview title must be the title actually handed to the original transport');
    assert.equal(published[0]!.body, current.body, 'preview body is also byte-identical at the original transport');
    const oldGrant = structuredClone(grant); delete oldGrant.memberPackPolicy!.bindingSelectionDigest;
    assert.equal(evaluateWorkMemberPackReadability(work, oldGrant, context()).readable, false);
    assert.equal(evaluateWorkMemberPackReadability(work, oldGrant, null).readable, true, 'ordinary historical contract is unchanged');
    revokeAfterSnapshot = true;
    assert.equal((await dispatch.evaluateWorkReadability(projectId, taskId, work.workId)).readable, false,
      'a policy snapshot read before the original Store I/O cannot authorize a return after withdrawal');
  });
});

for (const mode of ['audit-with-unknown-cancel', 'revoked-during-store-write', 'revoked-between-comment-pages'] as const) {
  test(`audit boundary: ${mode} does not return/store new delivery references or resume the Agent`, async () => {
    await temporary(async dir => {
      const store = new ExternalWorkStore({ dataRoot: dir }); await store.init();
      const stamp = new Date().toISOString(), repo = 'synthetic-org/audit-boundary';
      const grant: WorkGrant = { grantId: randomUUID(), grantVersion: 1, projectId: 'project', taskId: 'task', goal: '抽象方法', scope: '零摘录', forbidden: '不得读明细',
        allowedExecutors: ['90001'], repository: { stableId: repo, visibility: 'private' }, assetRefs: [], enterprise: '合成企业', validFrom: stamp,
        validUntil: new Date(Date.now() + 3_600_000).toISOString(), resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: true,
        protocol: 'optracall-work/v2', enterpriseId: 'enterprise', connection: { stableId: 'connection', accountId: '90001' }, allowedGitHubAccounts: ['90001'], disclosures: [], createdAt: stamp };
      const work: ExternalWork = { workId: randomUUID(), projectId: 'project', taskId: 'task', revision: 1, summary: '审计合成工单', deliveryCriteria: '核对回执', inputs: [],
        grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: stamp, updatedAt: stamp };
      await store.createGrantWithWork(grant, work);
      const body = renderExternalWorkIssue(grant, work, 1, 'issue-create');
      const cloud = initialCloudWorkState(parseOptraCallWorkV2Register(body), 801, repo, hash('register'));
      cloud.seq = 1; cloud.phase = 'delivered';
      cloud.deliveries.push({ deliveryId: 'new-delivery', revision: 1, claimId: 'claim-1', epoch: 1, principal: '90001', requestId: 'deliver-1', requestHash: hash('request'),
        commentTextSha256: hash('body'), acceptedAt: stamp, commentCreatedAt: stamp, inputCommentId: 200,
        files: [{ repo, commit: 'a'.repeat(40), path: 'WITHHELD_NEW_CUSTOMER.csv', bytes: 10, sha256: hash('file'), mediaType: 'text/csv' }] });
      cloud.receipts.push({ requestId: 'deliver-1', requestHash: hash('request'), action: 'deliver', principal: '90001', outcome: 'accepted', seq: 1, deliveryId: 'new-delivery', acceptedAt: stamp, commentCreatedAt: stamp, inputCommentId: 200 });
      const platform = platformFromState({ stateJson: JSON.stringify(cloud), config: platformConfig(repo) });
      const publication = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: hash(body) });
      await store.transitionPublication(publication.operationId, 'submitted');
      await store.transitionPublication(publication.operationId, 'succeeded', { resultRef: { repositoryId: repo, issueId: '801' } });
      if (mode === 'audit-with-unknown-cancel') {
        const cancel = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-comment', bodyHash: hash('cancel'), control: { kind: 'cancel', requestId: 'cancel-1', requestHash: hash('cancel-request') } });
        await store.transitionPublication(cancel.operationId, 'submitted'); await store.transitionPublication(cancel.operationId, 'unknown');
      }
      let revoked = mode === 'audit-with-unknown-cancel', comments = 0, preserve = 0, resume = 0;
      const originalRecord = store.recordCloudPull.bind(store);
      store.recordCloudPull = async input => { const result = await originalRecord(input); if (mode === 'revoked-during-store-write') revoked = true; return result; };
      const pull = new ExternalCloudPull({ store, resolveBinding: async () => ({ connectionId: 'connection', accountId: '90001', repositories: [repo] }),
        receiverConfig: async () => platform.config, auditOnly: async () => revoked,
        read: async (_owner, request) => {
          let value: unknown;
          if (request.tool === 'github_evidence') value = platform.read(request);
          else if (request.tool === 'issue_read' && request.method === 'get') value = { number: 801, body, user: { id: 90001 }, state: 'open' };
          else if (request.tool === 'issue_read' && request.method === 'get_comments') {
            comments += 1;
            if (mode === 'revoked-between-comment-pages') revoked = true;
            value = Array.from({ length: mode === 'revoked-between-comment-pages' ? 100 : 1 }, (_, i) => ({ id: 200 + i, body: 'WITHHELD_NEW_BODY', user: { id: 90001 }, created_at: stamp, updated_at: stamp }));
          } else return { outcome: 'rejected', repositoryId: repo, code: 'service_tool_not_found' };
          return { outcome: 'succeeded', repositoryId: repo, value: { structuredContent: value } };
        }, preserve: async () => { preserve++; return { processed: [] }; }, onDeliveryPulled: async () => { resume++; } });
      const result = await pull.pull('project', 'task', work.workId);
      assert.equal(result.status, 'succeeded');
      assert.equal(comments, mode === 'audit-with-unknown-cancel' ? 0 : 1);
      assert.equal(preserve, 0); assert.equal(resume, 0);
      assert.equal(JSON.stringify(result).includes('WITHHELD_NEW_CUSTOMER.csv'), false);
      assert.equal(JSON.stringify(await store.getCloudPull(work.workId)).includes('WITHHELD_NEW_CUSTOMER.csv'), false);
      if (mode === 'audit-with-unknown-cancel') assert.equal((await store.listPublications(work.workId)).at(-1)?.status, 'unknown', 'no evidence means UNKNOWN, never blind retry');
    });
  });
}

test('only an exact verified cancel ACK settles its unknown execution slot; real quota and other unknowns remain', async t => {
  for (const mode of ['valid', 'wrong-id', 'wrong-hash', 'wrong-principal', 'wrong-revision', 'unproven', 'unknown-create', 'other-unknown']) {
    await t.test(mode, async () => temporary(async dir => {
      let now = Date.now(); const stamp = new Date(now).toISOString(), repo = 'synthetic-org/cancel-slot';
      const store = new ExternalWorkStore({ dataRoot: dir, now: () => now }); await store.init();
      const grant: WorkGrant = { grantId: randomUUID(), grantVersion: 1, projectId: 'project', taskId: 'task', goal: '方法', scope: '零摘录', forbidden: '禁真实数据',
        allowedExecutors: ['90001'], repository: { stableId: repo, visibility: 'private' }, assetRefs: [], enterprise: '合成企业', validFrom: stamp,
        validUntil: new Date(now + 3_600_000).toISOString(), resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: false,
        protocol: 'optracall-work/v2', enterpriseId: 'enterprise', connection: { stableId: 'connection', accountId: '90001' }, allowedGitHubAccounts: ['90001'], disclosures: [], createdAt: stamp };
      const work: ExternalWork = { workId: randomUUID(), projectId: 'project', taskId: 'task', revision: 1, summary: '旧工单', deliveryCriteria: '回执', inputs: [],
        grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: stamp, updatedAt: stamp };
      await store.createGrantWithWork(grant, work);
      const create = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: hash('create') });
      await store.transitionPublication(create.operationId, 'submitted');
      await store.transitionPublication(create.operationId, mode === 'unknown-create' ? 'unknown' : 'succeeded', { resultRef: { repositoryId: repo, issueId: '801' } });
      const cancel = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-comment', bodyHash: hash('cancel'), control: { kind: 'cancel', requestId: 'cancel-1', requestHash: hash('cancel-request') } });
      await store.transitionPublication(cancel.operationId, 'submitted'); await store.transitionPublication(cancel.operationId, 'unknown');
      if (mode === 'other-unknown') {
        const other = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-comment', bodyHash: hash('other') });
        await store.transitionPublication(other.operationId, 'submitted'); await store.transitionPublication(other.operationId, 'unknown');
      }
      await store.cancelWork(work.workId, 'local-freeze');
      await store.recordStopRequest({ stopRequestId: 'stop-1', workId: work.workId, kind: 'cloud-control', status: 'unknown' });
      await store.recordCloudPull({ workId: work.workId, attempt: { roundId: 'round-1', status: 'succeeded', startedAt: stamp, finishedAt: stamp, requests: 1 }, snapshot: {
        workId: work.workId, roundId: 'round-1', startedAt: stamp, finishedAt: stamp, pulledAt: stamp, cloudStateCommit: 'a'.repeat(40), cloudTipCommit: 'a'.repeat(40),
        cloudSeq: 1, cloudAcceptedAt: stamp, phase: 'cancelled', revision: 1, claim: null, proofStatus: mode === 'unproven' ? 'unproven' : 'verified', trustDomain: hash('domain'), deliveries: [],
        controlReceipts: [{ requestId: mode === 'wrong-id' ? 'other-1' : 'cancel-1', requestHash: mode === 'wrong-hash' ? hash('wrong') : hash('cancel-request'),
          principal: mode === 'wrong-principal' ? '90002' : '90001', outcome: 'accepted', revision: mode === 'wrong-revision' ? 2 : 1 }],
        counts: { requests: 1, comments: 0, events: 0, saved: 0, duplicates: 0 },
      } });
      const dispatch = new ExternalDispatch({ store, now: () => now, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set(),
        trustedGithubBinding: async () => ({ connectionId: 'connection', accountId: '90001', repositories: [repo] }), repositoryFact: async () => ({ visibility: 'private' }),
        cloudReceiverReady: async () => ({ ready: true, configured: true }),
        enterpriseDirectory: { get: () => ({ id: 'enterprise', name: '合成企业' }), enterpriseIdForProject: () => 'enterprise', associateProject: () => {} } });
      const input = (): ExternalGrantInput => ({ protocol: 'optracall-work/v2', goal: '新方法', scope: '新片段', forbidden: '禁真实数据', summary: '下一片段', deliveryCriteria: '回执',
        allowedExecutors: ['90001'], allowedGitHubAccounts: ['90001'], repository: { stableId: repo, visibility: 'private' }, connection: { stableId: 'connection', accountId: '90001' },
        enterprise: '', enterpriseId: 'enterprise', assetRefs: [], inputs: [], disclosures: [], validUntil: new Date(now + 3_600_000).toISOString() });
      if (mode === 'valid') await assert.rejects(dispatch.authorize('project', 'task', input()), { code: 'external_policy_rate_limited' });
      now += 25 * 3_600_000;
      if (mode === 'valid') assert.ok((await dispatch.authorize('project', 'task', input())).work);
      else await assert.rejects(dispatch.authorize('project', 'task', input()), { code: 'external_work_pending_verification' });
      assert.equal((await store.getPublication(cancel.operationId))?.status, 'unknown', 'semantic execution ACK never fabricates exact publication-byte evidence');
    }));
  }
});
