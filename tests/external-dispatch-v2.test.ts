/**
 * Issue #155 v0.5 E03：`optracall-work/v2` 授权合同的 Host facade 测试。
 *
 * 覆盖（authorization-publish-design §1、spec §5/AB06/AB07）：
 * - v2 授权固化 protocol/enterpriseId/enterprise 名称/connection/allowedGitHubAccounts/disclosures；
 *   assetRefs/inputs 强制为空，防止旧远端资产资格被复用。
 * - 企业：名称由目录回填；项目未关联时经原 associateProject 入口关联；既有关联不同则拒绝。
 * - 账户/仓库/connection 必须匹配任务可信 binding；generic-agent/自报名称被拒绝。
 * - cloudReceiverReady 可注入；缺省与 ready:false 都阻断新 v2 外派，legacy 与内部路径不受影响。
 * - disclosures：Host 重算 UTF-8 sha256，坏 hash/超限/未合格来源分别拒绝；零摘录有效。
 * - autoResumeAllowed 缺省 true、可 false；取消零出站。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import type { GithubDispatchRequest, GithubDispatchResult } from '../src/host/external-publish.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError, externalAssetRefText } from '../src/host/external-work-types.ts';
import type { ExternalGrantInput } from '../src/host/external-dispatch.ts';
import type { CloudPullAttempt, CloudPullSnapshot, ExternalAssetRef, ExternalDisclosure } from '../src/host/external-work-types.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
let clock = T0;
const now = () => clock;

const expectCode = (expected: string) => (error: unknown) => {
  assert.ok(error instanceof ExternalWorkError, `expected ExternalWorkError, got ${String(error)}`);
  assert.equal((error as ExternalWorkError).code, expected);
  return true;
};
const assetRef = (id: string): ExternalAssetRef => ({ authority: 'studio-source', id, version: 'published-v1', hash: sha256(`asset:${id}`) });
const disclosure = (id: string, text: string, overrides: Partial<ExternalDisclosure> = {}): ExternalDisclosure => ({ source: assetRef(id), text, sha256: sha256(text), ...overrides });

const CONNECTION_ID = 'conn-uuid-1';
const ACCOUNT_ID = '90210';
const REPOSITORY = 'example-org/private-work';

type DirectoryCall = { kind: 'get' | 'associate'; id: string; projectId?: string };

async function fixture(t: { after(fn: () => Promise<void>): void }, options: {
  qualifiedIds?: string[];
  cloudReceiverReady?: () => Promise<{ ready: boolean; reason?: string }>;
  binding?: { connectionId: string; accountId: string; accountLabel?: string; repositories: readonly string[] } | null;
  enterprises?: Record<string, string>;
  projectEnterprise?: string;
} = {}) {
  clock = T0;
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-external-v2-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  const directoryCalls: DirectoryCall[] = [];
  const enterprises = options.enterprises ?? { 'ent-uuid-1': '合成企业甲', 'ent-uuid-2': '合成企业乙' };
  const assignments = new Map<string, string>(options.projectEnterprise ? [['project-1', options.projectEnterprise]] : []);
  const dispatch = new ExternalDispatch({
    store,
    profiles: () => ({ externalDispatchAllowed: true }),
    qualifyAssets: async (_projectId, refs) => new Set(refs.filter(ref => (options.qualifiedIds ?? ['metric-1', 'metric-2']).includes(ref.id)).map(externalAssetRefText)),
    now,
    enterpriseDirectory: {
      get: id => { directoryCalls.push({ kind: 'get', id }); return Object.hasOwn(enterprises, id) ? { id, name: enterprises[id]! } : undefined; },
      enterpriseIdForProject: projectId => assignments.get(projectId),
      associateProject: (projectId, id) => {
        directoryCalls.push({ kind: 'associate', id, projectId });
        const previous = assignments.get(projectId);
        if (previous && previous !== id) throw new ExternalWorkError('enterprise_assignment_conflict', 409);
        assignments.set(projectId, id);
        return { projectId, enterpriseId: id };
      },
    },
    trustedGithubBinding: async () => options.binding === null ? undefined : (options.binding ?? { connectionId: CONNECTION_ID, accountId: ACCOUNT_ID, accountLabel: 'synthetic-bot', repositories: [REPOSITORY, 'example-org/second'] }),
    // Issue #167 R6.1: a v2 confirmation is only accepted against a known Host fact identical to
    // what the client was shown; this fixture reads the synthetic private repository.
    repositoryFact: async () => ({ visibility: 'private', checkedAt: iso(T0) }),
    ...(options.cloudReceiverReady ? { cloudReceiverReady: options.cloudReceiverReady } : {}),
  });
  return { root, store, dispatch, directoryCalls, assignments };
}

function v2Input(overrides: Partial<ExternalGrantInput> = {}): ExternalGrantInput {
  return {
    protocol: 'optracall-work/v2',
    goal: '合成外派目标',
    scope: '仅限合成数据范围',
    forbidden: '禁止读取真实业务数据',
    allowedExecutors: [ACCOUNT_ID],
    allowedGitHubAccounts: [ACCOUNT_ID],
    repository: { stableId: REPOSITORY, visibility: 'private' },
    connection: { stableId: CONNECTION_ID, accountId: ACCOUNT_ID },
    enterpriseId: 'ent-uuid-1',
    assetRefs: [],
    inputs: [],
    disclosures: [disclosure('metric-1', '会员定义：连续 90 天内有购买行为的会员。')],
    validUntil: iso(clock + 24 * HOUR),
    summary: '合成工作摘要',
    deliveryCriteria: '合成交付标准',
    ...overrides,
  } as ExternalGrantInput;
}

const READY = () => Promise.resolve({ ready: true });

test('v2 authorize persists the full protocol grant with zero assetRefs/inputs and zero outbound records', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { grant, work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  assert.equal(grant.protocol, 'optracall-work/v2');
  assert.equal(grant.enterpriseId, 'ent-uuid-1');
  assert.equal(grant.enterprise, '合成企业甲', 'the enterprise name is back-filled by the Host directory, never client text');
  assert.deepEqual(grant.connection, { stableId: CONNECTION_ID, accountId: ACCOUNT_ID });
  assert.deepEqual(grant.allowedGitHubAccounts, [ACCOUNT_ID]);
  assert.deepEqual(grant.allowedExecutors, [ACCOUNT_ID], 'v2 executors are exactly the trusted GitHub accounts');
  assert.deepEqual(grant.assetRefs, [], 'v2 grants carry no remote asset-read qualification');
  assert.deepEqual(work.inputs, []);
  assert.equal(grant.disclosures?.length, 1);
  assert.equal(grant.disclosures?.[0]?.text, '会员定义：连续 90 天内有购买行为的会员。');
  assert.equal(grant.disclosures?.[0]?.sha256, sha256('会员定义：连续 90 天内有购买行为的会员。'));
  assert.equal(grant.autoResumeAllowed, true, 'autoResumeAllowed defaults to true');
  assert.equal(work.revision, 1);
  assert.equal(work.status, 'authorized');
  assert.deepEqual(await store.listPublications(work.workId), [], 'authorization itself is zero outbound');
  assert.deepEqual(await store.listClaims(work.workId), []);
  // the record re-reads through the strict schema:2 store validator
  const reloaded = await store.getGrant(grant.grantId);
  assert.equal(reloaded?.protocol, 'optracall-work/v2');
});

test('v2 enterprise binding: unassociated projects go through the original associateProject entry; a different association is refused', async t => {
  const { dispatch, directoryCalls, assignments } = await fixture(t, { cloudReceiverReady: READY });
  await dispatch.authorize('project-1', 'task-1', v2Input());
  assert.ok(directoryCalls.some(call => call.kind === 'associate' && call.id === 'ent-uuid-1' && call.projectId === 'project-1'), 'the original association entry is used when the project has none');
  assert.equal(assignments.get('project-1'), 'ent-uuid-1');
  // a second task of the now-associated project reuses the same enterprise without re-association noise
  const callsBefore = directoryCalls.filter(call => call.kind === 'associate').length;
  await dispatch.authorize('project-1', 'task-2', v2Input());
  assert.equal(directoryCalls.filter(call => call.kind === 'associate').length, callsBefore, 'an idempotent same-enterprise association creates no second assignment');
  // a different enterprise against the existing association is refused, never a silent switch
  await assert.rejects(dispatch.authorize('project-1', 'task-3', v2Input({ enterpriseId: 'ent-uuid-2' })), expectCode('external_enterprise_mismatch'));
  const { dispatch: d2 } = await fixture(t, { cloudReceiverReady: READY, projectEnterprise: 'ent-uuid-2' });
  await assert.rejects(d2.authorize('project-1', 'task-9', v2Input({ enterpriseId: 'ent-uuid-1' })), expectCode('external_enterprise_mismatch'));
});

test('v2 enterprise: an unknown enterpriseId is refused and the client never submits a display name as identity', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ enterpriseId: 'ent-does-not-exist' })), expectCode('external_enterprise_not_found'));
  assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), []);
  const missing = v2Input();
  delete (missing as Record<string, unknown>).enterpriseId;
  await assert.rejects(dispatch.authorize('project-1', 'task-1', missing), expectCode('external_grant_invalid'));
});

test('v2 authorize is gated by the injectable cloudReceiverReady seam; the default and ready:false both block new dispatch while internal stays open', async t => {
  // no seam injected at all → the honest default: not configured
  const { store, dispatch } = await fixture(t);
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_cloud_receiver_not_ready'));
  assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), [], 'a blocked authorize persists nothing');
  // internal choice and legacy works are untouched by the cloud-receiver gate
  await dispatch.chooseInternal('project-1', 'task-1');
  assert.notEqual(await store.getInternalChoice('project-1', 'task-1'), null);
  const legacy = await dispatch.authorize('project-2', 'task-1', {
    goal: '旧协议目标', scope: '旧协议片段', forbidden: '', allowedExecutors: ['principal-a'],
    repository: { stableId: REPOSITORY, visibility: 'private' }, assetRefs: [], enterprise: '合成企业甲',
    validUntil: iso(clock + 24 * HOUR), summary: '旧协议摘要', deliveryCriteria: '旧协议标准',
  });
  assert.equal(legacy.grant.protocol, undefined, 'legacy grants keep no protocol and stay readable');
  // explicit ready:false with a reason also blocks
  const { dispatch: notReady } = await fixture(t, { cloudReceiverReady: async () => ({ ready: false, reason: 'cloud_receiver_not_configured' }) });
  await assert.rejects(notReady.authorize('project-1', 'task-1', v2Input()), expectCode('external_cloud_receiver_not_ready'));
  // a synthetic ready adapter unblocks (isolated engineering only; never a claim about a real repository)
  const { dispatch: ready } = await fixture(t, { cloudReceiverReady: READY });
  const authorized = await ready.authorize('project-1', 'task-1', v2Input());
  assert.equal(authorized.grant.protocol, 'optracall-work/v2');
});

test('v2 identity: connection/account/repository must match the trusted task binding; generic-agent and self-declared names are refused', async t => {
  const { dispatch } = await fixture(t, { cloudReceiverReady: READY });
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ connection: { stableId: 'other-conn', accountId: ACCOUNT_ID } })), expectCode('external_connection_mismatch'));
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ connection: { stableId: CONNECTION_ID, accountId: 'someone-else' } })), expectCode('external_connection_mismatch'));
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: 'example-org/not-bound', visibility: 'private' } })), expectCode('external_repository_not_allowed'));
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ allowedExecutors: ['generic-agent'], allowedGitHubAccounts: ['generic-agent'] })),
    expectCode('external_account_not_trusted'),
  );
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ allowedExecutors: [ACCOUNT_ID, 'self-declared'], allowedGitHubAccounts: [ACCOUNT_ID, 'self-declared'] })),
    expectCode('external_account_not_trusted'),
  );
  // executors and GitHub accounts must be identical in v2
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ allowedExecutors: ['principal-a'] })), expectCode('external_grant_invalid'));
  // a task without any trusted binding cannot dispatch v2
  const { dispatch: unbound } = await fixture(t, { cloudReceiverReady: READY, binding: null });
  await assert.rejects(unbound.authorize('project-1', 'task-1', v2Input()), expectCode('external_connection_unavailable'));
});

test('v2 disclosures: the Host recomputes UTF-8 hashes, qualifies sources with the original seam, and accepts zero excerpts', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY, qualifiedIds: ['metric-1'] });
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ disclosures: [disclosure('metric-1', '真实正文', { sha256: 'f'.repeat(64) })] })),
    expectCode('external_disclosure_hash_mismatch'),
  );
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ disclosures: [disclosure('metric-3', '未合格来源的正文')] })),
    expectCode('external_asset_not_qualified'),
  );
  const oversized = 'A'.repeat(64 * 1024 + 1);
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ disclosures: [disclosure('metric-1', oversized)] })),
    expectCode('external_disclosure_invalid'),
  );
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ disclosures: [disclosure('metric-1', '')] })), expectCode('external_disclosure_invalid'));
  assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), [], 'every refused disclosure persists nothing');
  // zero excerpts is a valid authorization
  const zero = await dispatch.authorize('project-1', 'task-1', v2Input({ disclosures: [] }));
  assert.deepEqual(zero.grant.disclosures, []);
  // a correct multi-byte UTF-8 hash passes and is persisted verbatim
  const text = '门店口径：仅含四家直营店的会员记录。';
  const exact = await dispatch.authorize('project-2', 'task-1', v2Input({ disclosures: [disclosure('metric-1', text)] }));
  assert.equal(exact.grant.disclosures?.[0]?.sha256, sha256(text));
});

test('v2 forbids smuggling legacy remote-asset qualification: non-empty assetRefs/inputs or empty forbidden are refused', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ assetRefs: [assetRef('metric-1')] })), expectCode('external_grant_invalid'));
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ inputs: [assetRef('metric-1')] })), expectCode('external_grant_invalid'));
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ forbidden: '' })), expectCode('external_grant_invalid'));
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input({ mode: 'workbuddy' })), expectCode('external_grant_invalid'));
  assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), []);
});

test('v2 autoResumeAllowed defaults to true and persists an explicit false without touching quota policy', async t => {
  const { dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const on = await dispatch.authorize('project-1', 'task-1', v2Input());
  assert.equal(on.grant.autoResumeAllowed, true);
  await dispatch.cancelWork(on.work.workId, 'test');
  const off = await dispatch.authorize('project-1', 'task-2', v2Input({ autoResumeAllowed: false }));
  assert.equal(off.grant.autoResumeAllowed, false);
  assert.deepEqual(off.grant.resourcePolicy, { maxWorks: 1, windowHours: 24 }, 'the original default policy still applies');
});

test('v2 cancel keeps zero outbound and preserves the ledger facts; confirmation and cancel never publish', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const cancelled = await dispatch.cancelWork(work.workId, '用户取消', { projectId: 'project-1', taskId: 'task-1' });
  assert.equal(cancelled.work.status, 'cancelled');
  assert.equal(cancelled.stopRequest.status, 'confirmed');
  assert.equal(cancelled.stopRequest.kind, 'local-only');
  assert.deepEqual(await store.listPublications(work.workId), [], 'authorize+cancel produce zero external publications');
  assert.deepEqual(await store.listClaims(work.workId), []);
  assert.deepEqual(await store.listDeliveries(work.workId), []);
});

test('local cancellation atomically rejects a prepared publication before submission', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const prepared = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: sha256('prepared-only') });
  const result = await dispatch.cancelWork(work.workId, 'cancel unpublished');
  assert.equal(result.work.status, 'cancelled');
  assert.equal(result.stopRequest.kind, 'local-only');
  assert.equal((await store.getPublication(prepared.operationId))!.status, 'rejected');
  await assert.rejects(store.transitionPublication(prepared.operationId, 'submitted'), expectCode('external_publication_transition_forbidden'));
  assert.deepEqual(await store.listClaims(work.workId), []);
});

// —— v0.5 E07（spec §8/AB13/AB16、R2-04/05）：终止旧资格、完整内容幂等、额度不被抹除 ——

/** A dispatch backed by a synthetic succeeded publisher (the shared fixture dispatch has no publisher). */
function makePublisherDispatch(store: ExternalWorkStore): ExternalDispatch {
  const transport = {
    dispatch: async (request: GithubDispatchRequest): Promise<GithubDispatchResult> =>
      ({ outcome: 'succeeded', repositoryId: request.repositoryId, ...(request.action === 'issue-create' ? { issueNumber: 500 } : {}) }),
  };
  return new ExternalDispatch({
    store, publisher: new ExternalPublisher({ store, transport, now }),
    profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>(), now,
    repositoryFact: async () => ({ visibility: 'private', checkedAt: iso(clock) }),
  });
}
function pullAttempt(): CloudPullAttempt {
  return { roundId: 'round-1', status: 'succeeded', startedAt: iso(clock), finishedAt: iso(clock), requests: 1 };
}
function pullSnapshot(workId: string, phase: string): CloudPullSnapshot {
  return {
    workId, roundId: 'round-1', startedAt: iso(clock), finishedAt: iso(clock), pulledAt: iso(clock),
    cloudStateCommit: 'a'.repeat(40), cloudSeq: 1, cloudAcceptedAt: iso(clock),
    phase, revision: 1, claim: null, proofStatus: 'verified', deliveries: [],
    counts: { requests: 1, comments: 0, events: 0, saved: 0, duplicates: 0 },
  };
}

for (const phase of ['accepted', 'rejected', 'expired', 'cancelled']) test(`a verified ${phase} work permits internal continuation and a fresh authorized work after its real quota window`, async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const pub = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: sha256('original exact approved work') });
  await store.transitionPublication(pub.operationId, 'submitted');
  await store.transitionPublication(pub.operationId, 'succeeded', { resultRef: { repositoryId: REPOSITORY, issueId: '500' } });
  await store.recordCloudPull({ workId: work.workId, attempt: pullAttempt(), snapshot: pullSnapshot(work.workId, phase) });
  assert.ok(await dispatch.chooseInternal('project-1', 'task-1'));
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_policy_rate_limited'));
  clock += 25 * HOUR;
  const next = await dispatch.authorize('project-1', 'task-1', v2Input({ summary: 'Separately confirmed new fragment' }));
  assert.notEqual(next.work.workId, work.workId);
  assert.notEqual(next.grant.grantId, work.grantId);
  assert.equal((await store.listWorks()).length, 2);
  assert.equal((await store.listPublications(work.workId))[0]!.operationId, pub.operationId);
});

test('unproven or unresolved ended work cannot silently free a new external slot', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const pending = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: sha256('lost exact submission') });
  await store.transitionPublication(pending.operationId, 'submitted');
  await store.transitionPublication(pending.operationId, 'unknown');
  clock += 25 * HOUR;
  for (const snapshot of [{ ...pullSnapshot(work.workId, 'rejected'), proofStatus: 'unproven' as const }, { ...pullSnapshot(work.workId, 'rejected'), revision: 2 }]) {
    await store.recordCloudPull({ workId: work.workId, attempt: pullAttempt(), snapshot });
    await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_work_active'));
  }
  await store.recordCloudPull({ workId: work.workId, attempt: pullAttempt(), snapshot: pullSnapshot(work.workId, 'rejected') });
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_work_pending_verification'));
  assert.equal((await store.listWorks()).length, 1);
});

test('a local accepted business review still waits for verified cloud settlement before another external work', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const pub = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: sha256('approved original') });
  await store.transitionPublication(pub.operationId, 'submitted');
  await store.transitionPublication(pub.operationId, 'succeeded', { resultRef: { repositoryId: REPOSITORY, issueId: '500' } });
  const { claim } = await store.recordClaim({ workId: work.workId, revision: 1, principal: ACCOUNT_ID, leaseDeadline: iso(clock + HOUR) });
  const { delivery } = await store.recordPreservedDelivery({ workId: work.workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: 'accepted-local-only', manifestHash: sha256('exact manifest'), preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'synthetic/r.md', sha256: sha256('x'), bytes: 1 }] });
  await store.recordReview({ workId: work.workId, deliveryId: delivery.deliveryId, decision: 'accepted', reason: 'Business review complete, cloud feedback still pending', deliveryHash: delivery.manifestHash });
  clock += 25 * HOUR;
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_work_active'));
  await assert.rejects(dispatch.chooseInternal('project-1', 'task-1'), expectCode('external_work_active'));
  assert.equal((await store.listWorks()).length, 1);
});

test('E07 §11: dispatch.publish refuses a cloud-terminated work with external_work_terminated', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const pubDispatch = makePublisherDispatch(store);
  for (const phase of ['accepted', 'rejected', 'cancelled', 'expired']) {
    await store.recordCloudPull({ workId: work.workId, attempt: pullAttempt(), snapshot: pullSnapshot(work.workId, phase) });
    await assert.rejects(
      pubDispatch.publish('project-1', 'task-1', { workId: work.workId, revision: 1, action: 'issue-create', body: '终止后的新出站' }),
      expectCode('external_work_terminated'),
      `a cloud ${phase} phase terminates further outbound`,
    );
  }
});

test('E07 §11: a non-terminal cloud phase (delivered) never trips the termination gate', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const pubDispatch = makePublisherDispatch(store);
  await store.recordCloudPull({ workId: work.workId, attempt: pullAttempt(), snapshot: pullSnapshot(work.workId, 'delivered') });
  let code: string | undefined;
  try { await pubDispatch.publish('project-1', 'task-1', { workId: work.workId, revision: 1, action: 'issue-create', body: '补充/核验出站' }); }
  catch (error) { code = error instanceof ExternalWorkError ? error.code : 'unexpected'; }
  assert.notEqual(code, 'external_work_terminated', 'delivered is not terminal: the termination gate must not fire');
});

test('E07 §11: no cloud snapshot yet never fabricates a termination', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const pubDispatch = makePublisherDispatch(store);
  let code: string | undefined;
  try { await pubDispatch.publish('project-1', 'task-1', { workId: work.workId, revision: 1, action: 'issue-create', body: '首次出站' }); }
  catch (error) { code = error instanceof ExternalWorkError ? error.code : 'unexpected'; }
  assert.notEqual(code, 'external_work_terminated', 'without a pulled snapshot the work is not assumed terminated');
});

test('E07 §11: a cancelled work with an UNKNOWN publication is never deleted and keeps occupying the quota window', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const attempt = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: sha256('outbound') });
  await store.transitionPublication(attempt.operationId, 'submitted');
  await store.transitionPublication(attempt.operationId, 'unknown', { expectedStatus: 'submitted' });
  const pending = await dispatch.cancelWork(work.workId, '用户取消', { projectId: 'project-1', taskId: 'task-1' });
  assert.equal(pending.work.status, 'authorized');
  assert.equal(pending.stopRequest.status, 'unknown');
  assert.equal(pending.stopRequest.kind, 'cloud-control');
  const pubs = await store.listPublications(work.workId);
  assert.equal(pubs.some(p => p.status === 'unknown'), true, 'the UNKNOWN outbound fact survives cancellation — never deleted');
  // the unverified outbound keeps blocking re-dispatch (it still occupies the slot; quota is not silently freed)
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_work_active'));
  // Even the lower-level cancelled-state guard keeps UNKNOWN occupying its slot.
  await store.cancelWork(work.workId, 'synthetic confirmed cancellation');
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_work_pending_verification'));
});

test('E07 §11: a cancelled work with executed history still counts toward resourcePolicy.maxWorks', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input()); // default maxWorks = 1
  const attempt = await store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-create', bodyHash: sha256('outbound') });
  await store.transitionPublication(attempt.operationId, 'submitted');
  await store.transitionPublication(attempt.operationId, 'succeeded', { resultRef: { repositoryId: REPOSITORY, issueId: '500' } });
  const pending = await dispatch.cancelWork(work.workId, '用户取消', { projectId: 'project-1', taskId: 'task-1' });
  assert.equal(pending.work.status, 'authorized');
  assert.equal(pending.stopRequest.status, 'unsupported');
  await store.cancelWork(work.workId, 'synthetic confirmed cancellation');
  for (const stop of await store.listStopRequests(work.workId)) await store.transitionStopRequest(stop.stopRequestId, 'confirmed');
  // the executed (succeeded) outbound is retained and occupies the window → a second authorize is rate-limited
  await assert.rejects(dispatch.authorize('project-1', 'task-1', v2Input()), expectCode('external_policy_rate_limited'));
});

test('E07 §8: recordDelivery full-content idempotency reuses the original; a content change conflicts with no leak', async t => {
  const { store, dispatch } = await fixture(t, { cloudReceiverReady: READY });
  const { work } = await dispatch.authorize('project-1', 'task-1', v2Input());
  const cloud = { stateCommit: 'a'.repeat(40), seq: 1, acceptedAt: iso(clock), commentCreatedAt: iso(clock), inputCommentId: 200 };
  const body = { commentId: 200, text: '原 Agent 正文', sha256: sha256('原 Agent 正文') };
  const base = { workId: work.workId, revision: 1, claimId: 'cloud-claim', idempotencyKey: 'rq-1', manifestHash: 'f'.repeat(64), preservation: 'link-only' as const, links: [{ logicalPath: 'l', url: 'https://example.invalid/x' }], body, cloud, createdAt: iso(clock) };
  const first = await store.recordDelivery(base);
  assert.equal(first.idempotent, false);
  const again = await store.recordDelivery(base);
  assert.equal(again.idempotent, true, 'identical full content reuses the original receipt');
  assert.equal(again.delivery.deliveryId, first.delivery.deliveryId);
  assert.equal((await store.listDeliveries(work.workId)).length, 1, 'a repeat never writes a second row');
  const changedBody = { commentId: 200, text: '被替换正文', sha256: sha256('被替换正文') };
  let caught: unknown;
  try { await store.recordDelivery({ ...base, body: changedBody }); } catch (error) { caught = error; }
  assert.ok(caught instanceof ExternalWorkError, 'a same-key different-content replay is refused');
  assert.equal((caught as ExternalWorkError).code, 'external_delivery_conflict');
  assert.equal((caught as ExternalWorkError).status, 409);
  const leaked = JSON.stringify({ ...(caught as Error), message: (caught as Error).message });
  assert.ok(!leaked.includes(first.delivery.deliveryId), 'the conflict error leaks no original deliveryId');
  assert.ok(!leaked.includes('f'.repeat(64)), 'the conflict error leaks no original manifestHash');
});
