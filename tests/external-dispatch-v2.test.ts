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
import { createHash } from 'node:crypto';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError, externalAssetRefText } from '../src/host/external-work-types.ts';
import type { ExternalGrantInput } from '../src/host/external-dispatch.ts';
import type { ExternalAssetRef, ExternalDisclosure } from '../src/host/external-work-types.ts';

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
  assert.equal(cancelled.stopRequest.status, 'unsupported');
  assert.deepEqual(await store.listPublications(work.workId), [], 'authorize+cancel produce zero external publications');
  assert.deepEqual(await store.listClaims(work.workId), []);
  assert.deepEqual(await store.listDeliveries(work.workId), []);
});
