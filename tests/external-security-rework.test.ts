import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError, externalAssetRefText } from '../src/host/external-work-types.ts';
import type { ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';
import { ExternalDeliveryPreservation } from '../src/host/external-delivery.ts';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import type { ExternalGrantInput } from '../src/host/external-dispatch.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import { registerWorkTools } from '../src/host/external-mcp/work-tools.ts';
import { startTestHost } from './fixtures/host-process.ts';

// Issue #155 首审退回安全返工（PM security-report S01–S06 ＋ runtime-report P1-R2/R03）。
// 每项把 PM 独立复现的前置反例固化为永久回归：先断言修复后的正确拒绝/隔离语义，
// 修复前必须真实 RED；不使用作者既有测试的通过记录关闭反例。合成时钟/合成身份，零真实网络。

const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const T0 = Date.parse('2026-12-01T12:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const PRINCIPAL_A = 'executor-a-synthetic';
const PRINCIPAL_B = 'executor-b-synthetic';

const expectCode = (expected: string) => (error: unknown) => {
  assert.ok(error instanceof ExternalWorkError, `expected ExternalWorkError with ${expected}, got ${String(error)}`);
  assert.equal((error as ExternalWorkError).code, expected);
  return true;
};

const assetRef = (id: string) => ({ authority: 'optracall/studio', id, version: 'published-v1', hash: sha256(`asset:${id}`) });

type ToolResult = { isError?: boolean; structuredContent?: Record<string, unknown> };
type ToolHandler = (args: Record<string, unknown>, extra: unknown) => Promise<ToolResult>;

/** 真实 registerWorkTools 注册回调（注入合成服务端认证上下文），不开 TLS 端口。 */
function toolHarness(store: ExternalWorkStore, now: () => number) {
  const tools = new Map<string, ToolHandler>();
  const server = { registerTool: (name: string, _config: unknown, handler: ToolHandler) => { tools.set(name, handler); } };
  registerWorkTools(server as never, { store, now });
  const call = async (name: string, args: Record<string, unknown>, principal: string): Promise<ToolResult> => {
    const handler = tools.get(name);
    assert.ok(handler, `tool ${name} must be registered`);
    return handler(args, { authInfo: { clientId: principal } });
  };
  return { call };
}

async function seedRig(t: { after(fn: () => Promise<void>): void }, options: { now?: () => number; clock?: { now: number } } = {}) {
  const clock = options.clock ?? { now: T0 };
  const now = options.now ?? (() => clock.now);
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-sec-rework-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  return { root, clock, now, store, tools: toolHarness(store, now) };
}

async function seedWork(store: ExternalWorkStore, now: () => number, suffix: string, executors: string[]): Promise<void> {
  const at = now();
  const grant: WorkGrant = {
    grantId: `grant-${suffix}`, grantVersion: 1, projectId: `project-${suffix}`, taskId: `task-${suffix}`,
    goal: `合成目标 ${suffix}`, scope: '仅限合成范围', forbidden: '',
    allowedExecutors: executors,
    repository: { stableId: 'openai/synthetic', visibility: 'private' },
    assetRefs: [assetRef('metric-1')], enterprise: '合成企业甲',
    validFrom: iso(at), validUntil: iso(at + 48 * HOUR),
    resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: true, createdAt: iso(at),
  };
  await store.createGrantWithWork(grant, {
    workId: `work-${suffix}`, projectId: grant.projectId, taskId: grant.taskId, revision: 1,
    summary: `合成摘要 ${suffix}`, deliveryCriteria: '合成交付标准', inputs: [assetRef('metric-1')],
    grantId: grant.grantId, grantVersion: grant.grantVersion, status: 'authorized',
    createdAt: iso(at), updatedAt: iso(at),
  } satisfies ExternalWork);
}

async function publishWork(store: ExternalWorkStore, workId: string, issueId = '101'): Promise<void> {
  const attempt = await store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha256(`issue-${workId}`) });
  await store.transitionPublication(attempt.operationId, 'submitted', { expectedStatus: 'prepared' });
  await store.transitionPublication(attempt.operationId, 'succeeded', { expectedStatus: 'submitted', resultRef: { repositoryId: 'openai/synthetic', issueId } });
}

const MANIFEST_A = { files: [{ path: 'reports/result.txt', sha256: sha256('synthetic-result-bytes'), bytes: 12 }] };
const FACTS_A = { done: ['SYNTHETIC-PRIVATE-A-RESULT'], notDone: [], failed: [], unknown: [] };

// ---------------------------------------------------------------------------
// S01 · work.deliver 不得把过期领取当当前交付（AB06/AB11/AB14）
// ---------------------------------------------------------------------------

test('S01: work.deliver after the lease lapsed never records a current delivery; it isolates late evidence and persists the expiry fact', async t => {
  const r = await seedRig(t);
  await seedWork(r.store, r.now, '1', [PRINCIPAL_A, PRINCIPAL_B]);
  await publishWork(r.store, 'work-1');
  const claimed = await r.tools.call('work.claim', { workId: 'work-1' }, PRINCIPAL_A);
  const claimId = String(claimed.structuredContent!.claimId);
  const epoch = Number(claimed.structuredContent!.epoch);
  // PM 前置：不重启、不 renew，直接把时钟推过 15 分钟租约（grant 仍有效）。
  r.clock.now += 16 * 60_000;
  // 台账单点防线：绕过工具直接落账同样拒绝（此时台账里 claim 仍是未标准化的 active）。
  await assert.rejects(
    r.store.recordDelivery({ workId: 'work-1', revision: 1, claimId, idempotencyKey: 's01-direct', manifestHash: sha256('other-manifest') }),
    expectCode('external_claim_expired'),
  );
  const deliver = await r.tools.call('work.deliver', {
    workId: 'work-1', revision: 1, claimId, epoch, idempotencyKey: 's01-key', manifest: MANIFEST_A, facts: FACTS_A,
  }, PRINCIPAL_A);
  assert.equal(deliver.isError, undefined, `expired-lease deliver must not error, got ${JSON.stringify(deliver.structuredContent)}`);
  const receipt = deliver.structuredContent!;
  assert.equal(receipt.late, true, 'an expired claim must never be recorded as a current (late:false) delivery');
  assert.equal(receipt.preservation, 'pending', 'late evidence never claims byte preservation');
  const stored = await r.store.getDelivery(String(receipt.deliveryId));
  assert.equal(stored?.late, true);
  const persistedClaim = await r.store.getClaim(claimId);
  assert.equal(persistedClaim?.status, 'expired', 'the expiry fact is durably persisted, not just reported');
  // 过期后新执行者领取再交付仍是当前路径（正向控制）。
  const fresh = await r.tools.call('work.claim', { workId: 'work-1' }, PRINCIPAL_B);
  assert.equal(fresh.isError, undefined);
  const current = await r.tools.call('work.deliver', {
    workId: 'work-1', revision: 1, claimId: String(fresh.structuredContent!.claimId), epoch: Number(fresh.structuredContent!.epoch),
    idempotencyKey: 's01-current', manifest: MANIFEST_A, facts: { done: [], notDone: [], failed: [], unknown: [] },
  }, PRINCIPAL_B);
  assert.equal(current.structuredContent!.late, false, 'a genuinely current claim still yields a current receipt');
});

test('S01b: work.deliver refuses a current delivery whose grant window already lapsed (ledger boundary)', async t => {
  const r = await seedRig(t);
  await seedWork(r.store, r.now, '1', [PRINCIPAL_A]);
  await publishWork(r.store, 'work-1');
  const claimed = await r.tools.call('work.claim', { workId: 'work-1', leaseMinutes: 60 }, PRINCIPAL_A);
  const claimId = String(claimed.structuredContent!.claimId);
  // 租约由 grant 封顶；直接把时钟推过 grant.validUntil，台账拒绝当前落账。
  r.clock.now += 49 * HOUR;
  await assert.rejects(
    r.store.recordDelivery({ workId: 'work-1', revision: 1, claimId, idempotencyKey: 's01b-key', manifestHash: sha256('manifest') }),
    expectCode('external_grant_not_valid'),
  );
});

// ---------------------------------------------------------------------------
// S02 · 异步保全跨租约到期后落账前必须复核全部当前资格（AB06/AB11/AB14）
// ---------------------------------------------------------------------------

test('S02: preserved byte commit straddling lease expiry is rechecked before ledger entry: isolated late evidence, never preserved/late:false', async t => {
  const r = await seedRig(t);
  await seedWork(r.store, r.now, '1', [PRINCIPAL_A]);
  await publishWork(r.store, 'work-1');
  const claimed = await r.tools.call('work.claim', { workId: 'work-1' }, PRINCIPAL_A);
  const claimId = String(claimed.structuredContent!.claimId);
  const epoch = Number(claimed.structuredContent!.epoch);
  const blobBytes = Buffer.from('synthetic-blob-content', 'utf8');
  // PM 前置：真实异步读取接缝在返回合成字节前推进时钟越过租约（12:00 → 12:16）。
  const preservation = new ExternalDeliveryPreservation({
    store: r.store, dataRoot: r.root, now: r.now,
    readGithubBlob: async () => { r.clock.now += 16 * 60_000; return { bytes: blobBytes, sha256: sha256(blobBytes) }; },
  });
  await preservation.init();
  const commit = await preservation.commit({
    workId: 'work-1', revision: 1, claimId, epoch, principal: PRINCIPAL_A,
    idempotencyKey: 's02-key',
    manifest: { files: [{ path: 'b/evidence.md', sha256: sha256(blobBytes), bytes: blobBytes.length, blob: { repo: 'openai/synthetic', commit: 'a'.repeat(40), blobPath: 'docs/evidence.md' } }] },
    facts: FACTS_A,
  });
  assert.equal(commit.late, true, 'the async commit must not mark a lapsed claim as a current preserved delivery');
  assert.equal(commit.delivery.late, true);
  assert.equal(commit.delivery.preservation, 'pending', 'late evidence never claims byte preservation');
  assert.ok(!commit.delivery.storage, 'no bytes are kept under an expired claim');
  const stored = await r.store.getDelivery(commit.delivery.deliveryId);
  assert.equal(stored?.late, true);
  assert.notEqual(stored?.preservation, 'preserved');
  const claimAfter = await r.store.getClaim(claimId);
  assert.equal(claimAfter?.status, 'expired', 'the lapsed lease fact is persisted at the ledger boundary');
  // 已发布的保全字节被回滚：d/ 树下不再暴露该交付。
  const published = await readdir(path.join(r.root, 'external-delivery', 'd')).catch(() => [] as string[]);
  assert.deepEqual(published, [], 'bytes saved under a claim that lapsed mid-flight are rolled back');
});

test('S02b: commit fully inside the lease still records a current preserved delivery (positive control)', async t => {
  const r = await seedRig(t);
  await seedWork(r.store, r.now, '1', [PRINCIPAL_A]);
  await publishWork(r.store, 'work-1');
  const claimed = await r.tools.call('work.claim', { workId: 'work-1' }, PRINCIPAL_A);
  const blobBytes = Buffer.from('in-lease-content', 'utf8');
  const preservation = new ExternalDeliveryPreservation({
    store: r.store, dataRoot: r.root, now: r.now,
    readGithubBlob: async () => ({ bytes: blobBytes, sha256: sha256(blobBytes) }),
  });
  await preservation.init();
  const commit = await preservation.commit({
    workId: 'work-1', revision: 1, claimId: String(claimed.structuredContent!.claimId), epoch: Number(claimed.structuredContent!.epoch), principal: PRINCIPAL_A,
    idempotencyKey: 's02b-key',
    manifest: { files: [{ path: 'b/in-lease.md', sha256: sha256(blobBytes), bytes: blobBytes.length, blob: { repo: 'openai/synthetic', commit: 'b'.repeat(40), blobPath: 'docs/in-lease.md' } }] },
    facts: FACTS_A,
  });
  assert.equal(commit.late, false);
  assert.equal(commit.delivery.preservation, 'preserved');
  assert.equal(commit.delivery.late, false);
});

// ---------------------------------------------------------------------------
// S03 · 全局幂等键不得泄漏其他 Task 的交付事实（AB07/AB11）
// A/B 两个 Task 相互不共享 allowedExecutors（PM 返工验收建议）。
// ---------------------------------------------------------------------------

test('S03: an idempotency key collision across two unrelated tasks is refused without leaking the other delivery facts (work.deliver)', async t => {
  const r = await seedRig(t);
  await seedWork(r.store, r.now, 'a', [PRINCIPAL_A]);
  await seedWork(r.store, r.now, 'b', [PRINCIPAL_B]);
  await publishWork(r.store, 'work-a');
  await publishWork(r.store, 'work-b');
  const claimA = await r.tools.call('work.claim', { workId: 'work-a' }, PRINCIPAL_A);
  const delivered = await r.tools.call('work.deliver', {
    workId: 'work-a', revision: 1, claimId: String(claimA.structuredContent!.claimId), epoch: Number(claimA.structuredContent!.epoch),
    idempotencyKey: 'shared-client-key', manifest: MANIFEST_A, facts: FACTS_A,
  }, PRINCIPAL_A);
  assert.equal(delivered.isError, undefined);
  const claimB = await r.tools.call('work.claim', { workId: 'work-b' }, PRINCIPAL_B);
  assert.equal(claimB.isError, undefined, 'B legitimately holds its own claim on its own work');
  const collision = await r.tools.call('work.deliver', {
    workId: 'work-b', revision: 1, claimId: String(claimB.structuredContent!.claimId), epoch: Number(claimB.structuredContent!.epoch),
    idempotencyKey: 'shared-client-key', manifest: MANIFEST_A, facts: { done: [], notDone: [], failed: [], unknown: [] },
  }, PRINCIPAL_B);
  assert.equal(collision.isError, true, 'B must not receive A\'s receipt through a colliding client key');
  const payload = collision.structuredContent!;
  assert.equal(payload.denied, 'external_delivery_idempotency_foreign');
  assert.equal(payload.facts, undefined, 'no other-task facts may leak');
  assert.equal(payload.workId, undefined, 'no other-task work identity may leak');
  const asJson = JSON.stringify(payload);
  assert.ok(!asJson.includes(String(delivered.structuredContent!.deliveryId)), 'the foreign receipt never exposes the original deliveryId');
  assert.ok(!asJson.includes('SYNTHETIC-PRIVATE-A-RESULT'), 'the foreign receipt never exposes another task private facts');
  // B 用自己的键正常提交不受影响；A 重放仍回自己的原收据。
  const bOk = await r.tools.call('work.deliver', {
    workId: 'work-b', revision: 1, claimId: String(claimB.structuredContent!.claimId), epoch: Number(claimB.structuredContent!.epoch),
    idempotencyKey: 'b-own-key', manifest: MANIFEST_A, facts: { done: [], notDone: [], failed: [], unknown: [] },
  }, PRINCIPAL_B);
  assert.equal(bOk.isError, undefined);
  const aReplay = await r.tools.call('work.deliver', {
    workId: 'work-a', revision: 1, claimId: String(claimA.structuredContent!.claimId), epoch: Number(claimA.structuredContent!.epoch),
    idempotencyKey: 'shared-client-key', manifest: MANIFEST_A, facts: FACTS_A,
  }, PRINCIPAL_A);
  assert.equal(aReplay.structuredContent!.deliveryId, delivered.structuredContent!.deliveryId, 'the owner still gets the original receipt');
  assert.equal(aReplay.structuredContent!.idempotent, true);
});

test('S03b: byte-preservation commit and the store ledger paths scope the idempotency key to the authorized identity domain', async t => {
  const r = await seedRig(t);
  await seedWork(r.store, r.now, 'a', [PRINCIPAL_A]);
  await seedWork(r.store, r.now, 'b', [PRINCIPAL_B]);
  await publishWork(r.store, 'work-a');
  await publishWork(r.store, 'work-b');
  const claimA = await r.tools.call('work.claim', { workId: 'work-a' }, PRINCIPAL_A);
  const claimB = await r.tools.call('work.claim', { workId: 'work-b' }, PRINCIPAL_B);
  const claimAId = String(claimA.structuredContent!.claimId);
  const manifestHash = sha256('s03-manifest');
  await r.store.recordDelivery({ workId: 'work-a', revision: 1, claimId: claimAId, idempotencyKey: 's03-shared', manifestHash, facts: FACTS_A });
  // delivery.commit 入口：跨 work 同键 → 明确冲突拒绝，不回 A 的收据。
  const preservation = new ExternalDeliveryPreservation({ store: r.store, dataRoot: r.root, now: r.now });
  await preservation.init();
  await assert.rejects(
    preservation.commit({
      workId: 'work-b', revision: 1, claimId: String(claimB.structuredContent!.claimId), epoch: Number(claimB.structuredContent!.epoch), principal: PRINCIPAL_B,
      idempotencyKey: 's03-shared',
      manifest: { files: [{ path: 'link-only.md', link: 'https://example.invalid/only' }] },
      facts: { done: [], notDone: [], failed: [], unknown: [] },
    }),
    expectCode('external_delivery_idempotency_foreign'),
  );
  // 台账原子边界：recordPreservedDelivery / recordLateDelivery 同样限定身份域。
  await assert.rejects(
    r.store.recordPreservedDelivery({
      workId: 'work-b', revision: 1, claimId: String(claimB.structuredContent!.claimId), epoch: Number(claimB.structuredContent!.epoch),
      idempotencyKey: 's03-shared', manifestHash, preservation: 'link-only',
      links: [{ logicalPath: 'l.md', url: 'https://example.invalid/l' }],
    }),
    expectCode('external_delivery_idempotency_foreign'),
  );
  await r.store.releaseClaim({ workId: 'work-b', revision: 1, claimId: String(claimB.structuredContent!.claimId), epoch: Number(claimB.structuredContent!.epoch), reason: 'setup' });
  await assert.rejects(
    r.store.recordLateDelivery({ workId: 'work-b', revision: 1, claimId: String(claimB.structuredContent!.claimId), idempotencyKey: 's03-shared', manifestHash }),
    expectCode('external_delivery_idempotency_foreign'),
  );
  // 同主体同 work 重放仍回原收据（正向控制）。
  const replay = await r.store.recordDelivery({ workId: 'work-a', revision: 1, claimId: claimAId, idempotencyKey: 's03-shared', manifestHash, facts: FACTS_A });
  assert.equal(replay.idempotent, true);
});

// ---------------------------------------------------------------------------
// S04 · 已接受（accepted ReviewDecision）的 work/revision 不得重新领取（AB06/AB14）
// ---------------------------------------------------------------------------

test('S04: a work revision with an accepted review cannot be claimed again; a supplemented revision still can', async t => {
  const r = await seedRig(t);
  await seedWork(r.store, r.now, '1', [PRINCIPAL_A, PRINCIPAL_B]);
  await publishWork(r.store, 'work-1');
  const claimA = await r.tools.call('work.claim', { workId: 'work-1' }, PRINCIPAL_A);
  const delivered = await r.tools.call('work.deliver', {
    workId: 'work-1', revision: 1, claimId: String(claimA.structuredContent!.claimId), epoch: Number(claimA.structuredContent!.epoch),
    idempotencyKey: 's04-key', manifest: MANIFEST_A, facts: FACTS_A,
  }, PRINCIPAL_A);
  const deliveryId = String(delivered.structuredContent!.deliveryId);
  const manifestHash = String(delivered.structuredContent!.manifestHash);
  await r.store.recordReview({ workId: 'work-1', deliveryId, decision: 'accepted', reason: '合成核验接受', deliveryHash: manifestHash });
  await r.tools.call('work.release', { workId: 'work-1', claimId: String(claimA.structuredContent!.claimId), epoch: Number(claimA.structuredContent!.epoch), reason: 'done' }, PRINCIPAL_A);
  // PM 前置反例：B 立即重新领取同一 work/revision。
  const reclaim = await r.tools.call('work.claim', { workId: 'work-1' }, PRINCIPAL_B);
  assert.equal(reclaim.isError, true, 'an accepted work revision must never be re-claimable');
  assert.equal(reclaim.structuredContent!.denied, 'external_work_accepted_review');
  await assert.rejects(
    r.store.recordClaim({ workId: 'work-1', revision: 1, principal: PRINCIPAL_A, leaseDeadline: iso(r.now() + 15 * 60_000) }),
    expectCode('external_work_accepted_review'),
  );
  // spec §8：要求补充晋升新 revision 后，新的有效领取再执行（同 Issue 追加，§5）。
  await r.store.mutate(state => { const work = state.works.find(item => item.workId === 'work-1'); if (work) { work.revision = 2; work.updatedAt = iso(r.now()); } });
  const attempt2 = await r.store.recordPublication({ workId: 'work-1', revision: 2, action: 'issue-comment', bodyHash: sha256('supplement-body') });
  await r.store.transitionPublication(attempt2.operationId, 'submitted', { expectedStatus: 'prepared' });
  await r.store.transitionPublication(attempt2.operationId, 'succeeded', { expectedStatus: 'submitted', resultRef: { repositoryId: 'openai/synthetic', issueId: '101' } });
  const fresh = await r.tools.call('work.claim', { workId: 'work-1' }, PRINCIPAL_B);
  assert.equal(fresh.isError, undefined, `a new revision after supplement stays claimable, got ${JSON.stringify(fresh.structuredContent)}`);
});

// ---------------------------------------------------------------------------
// S05 · 取消不消除已占用/可能已执行的外部动作；再委派核在途未知并按真实历史计额度
// ---------------------------------------------------------------------------

function grantInput(overrides: Partial<ExternalGrantInput> = {}): ExternalGrantInput {
  return {
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: ['principal-a'], repository: { stableId: 'openai/synthetic', visibility: 'private' },
    assetRefs: [], enterprise: '合成企业甲', validUntil: '', summary: '合成外派工单', deliveryCriteria: '合成交付标准',
    ...overrides,
  };
}

test('S05: cancelling a work with an unverified external action blocks blind re-dispatch and keeps the historical quota occupancy', async t => {
  const r = await seedRig(t);
  const qualify = async (_projectId: string, refs: { authority: string; id: string; version: string; hash: string }[]) => new Set(refs.map(externalAssetRefText));
  const dispatch = new ExternalDispatch({ store: r.store, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: qualify, now: r.now });
  const { work: first } = await dispatch.authorize('project-1', 'task-1', grantInput({ validUntil: iso(r.now() + 48 * HOUR) }));
  // PM 前置：首次发布提交后丢回执 → publication UNKNOWN；装配未配置远端 stop 接缝 → stopRequest unsupported。
  const attempt = await r.store.recordPublication({ workId: first.workId, revision: 1, action: 'issue-create', bodyHash: sha256('issue-body') });
  await r.store.transitionPublication(attempt.operationId, 'submitted', { expectedStatus: 'prepared' });
  await r.store.transitionPublication(attempt.operationId, 'unknown', { expectedStatus: 'submitted' });
  await dispatch.cancelWork(first.workId, 'misdispatch');
  // 未核定在途动作前，同目标的再委派必须拒绝（待核），且不落第二份工作。
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', grantInput({ validUntil: iso(r.now() + 48 * HOUR) })),
    expectCode('external_work_pending_verification'),
  );
  assert.equal((await r.store.listWorks({ projectId: 'project-1', taskId: 'task-1' })).length, 1, 'a blocked re-dispatch persists no second work');
  // 只读核定 UNKNOWN 后：不再处于停止待核，但真实历史仍占 24h 名额（取消不盲目腾出额度）。
  await r.store.transitionPublication(attempt.operationId, 'succeeded', { expectedStatus: 'unknown', reconciled: true, resultRef: { repositoryId: 'openai/synthetic', issueId: '101' } });
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', grantInput({ validUntil: iso(r.now() + 48 * HOUR) })),
    expectCode('external_policy_rate_limited'),
  );
  // 窗口过后按真实历史自然放行。
  r.clock.now += 24 * HOUR + 60_000;
  const next = await dispatch.authorize('project-1', 'task-1', grantInput({ validUntil: iso(r.now() + 48 * HOUR), summary: '窗口后的下一份工作' }));
  assert.equal(next.work.status, 'authorized');
  // 从未发生过外部动作的取消（零发布/零触发）仍可按既有合同同窗重派。
  const { work: clean } = await dispatch.authorize('project-2', 'task-2', grantInput({ validUntil: iso(r.now() + 48 * HOUR) }));
  await dispatch.cancelWork(clean.workId, 'misdispatch-no-external');
  const replacement = await dispatch.authorize('project-2', 'task-2', grantInput({ validUntil: iso(r.now() + 48 * HOUR), summary: '无外部历史的重派' }));
  assert.equal(replacement.work.status, 'authorized');
});

// ---------------------------------------------------------------------------
// S06 · grant 到期后禁止新外部写入；终态收据只读回看仍可用（AB05/AB14）
// ---------------------------------------------------------------------------

test('S06: publishing a new external write after the grant lapsed is refused with zero transport calls; terminal receipts stay readable', async t => {
  const r = await seedRig(t);
  const qualify = async (_projectId: string, refs: { authority: string; id: string; version: string; hash: string }[]) => new Set(refs.map(externalAssetRefText));
  const dispatch = new ExternalDispatch({ store: r.store, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: qualify, now: r.now });
  const { work } = await dispatch.authorize('project-1', 'task-1', grantInput({ validUntil: iso(r.now() + 48 * HOUR) }));
  const calls: unknown[] = [];
  const transport = { dispatch: async (request: { action: string }) => { calls.push(structuredClone(request)); return { outcome: 'succeeded' as const, repositoryId: 'openai/synthetic', issueNumber: 101 }; } };
  const publisher = new ExternalPublisher({ store: r.store, transport, now: r.now });
  const created = await publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: '合成工单正文' });
  assert.equal(created.attempt.status, 'succeeded');
  assert.equal(calls.length, 1);
  // PM 前置：grant 48h 到期后（时钟推进 49h）为同一 work/revision 发起新的 issue-comment。
  r.clock.now += 49 * HOUR;
  await assert.rejects(
    publisher.publish({ workId: work.workId, revision: 1, action: 'issue-comment', body: '过期后的追加' }),
    expectCode('external_grant_not_valid'),
  );
  assert.equal(calls.length, 1, 'an expired authorization produces zero new outbound calls');
  // 已终态收据只读回看：重复原请求回原 attempt，不再出站。
  const replay = await publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: '合成工单正文' });
  assert.equal(replay.attempt.operationId, created.attempt.operationId);
  assert.equal(replay.dispatched, false);
  assert.equal(calls.length, 1);
  // 台账边界同样拒绝在过期 grant 下预留新的发布身份。
  await assert.rejects(
    r.store.recordPublication({ workId: work.workId, revision: 1, action: 'issue-comment', bodyHash: sha256('late-body') }),
    expectCode('external_grant_not_valid'),
  );
});

// ---------------------------------------------------------------------------
// R03 · 跨 Task URL 不得取消另一 owner 的 work（AB14/AB17, spec §4/§9）
// ---------------------------------------------------------------------------

test('R03: cancelWork with an owner context refuses foreign works at the facade boundary', async t => {
  const r = await seedRig(t);
  const qualify = async (_projectId: string, refs: { authority: string; id: string; version: string; hash: string }[]) => new Set(refs.map(externalAssetRefText));
  const dispatch = new ExternalDispatch({ store: r.store, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: qualify, now: r.now });
  const { work } = await dispatch.authorize('project-a', 'task-a', grantInput({ validUntil: iso(r.now() + 48 * HOUR) }));
  await r.tools.call('work.claim', { workId: work.workId }, PRINCIPAL_A).catch(() => {});
  // 另一 owner 的准确上下文取消：404 且台账零变更。
  await assert.rejects(
    dispatch.cancelWork(work.workId, 'cross-owner-cancel', { projectId: 'project-b', taskId: 'task-b' }),
    expectCode('external_work_not_found'),
  );
  assert.equal((await r.store.getWork(work.workId))?.status, 'authorized', 'a foreign cancel changes nothing');
  assert.deepEqual(await r.store.listStopRequests(work.workId), [], 'a foreign cancel records no stop request');
  // 准确 owner 取消正常生效。
  const cancelled = await dispatch.cancelWork(work.workId, 'user-cancelled', { projectId: 'project-a', taskId: 'task-a' });
  assert.equal(cancelled.work.status, 'cancelled');
});

test('R03b: the task-scoped cancel route refuses another owner work id with 403/404 and never 200', { timeout: 90_000 }, async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-sec-r03-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const host = await startTestHost({ dataRoot: path.join(root, 'host'), projectsRoot: path.join(root, 'projects') });
  t.after(async () => { await host.close().catch(() => {}); });
  const configured = await host.request('/api/configuration', 'PUT', { name: '安全返工', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1', model: 'synthetic-sec-rework', apiKey: 'synthetic-sec-rework-only' });
  assert.equal(configured.status, 200, await configured.clone().text());
  const routeFor = async (name: string) => {
    const project = await (await host.request('/api/projects', 'POST', { name })).json();
    const task = await (await host.request(`/api/projects/${project.project.id}/tasks`, 'POST', { name })).json();
    return { taskId: task.task.id, route: `/api/projects/${project.project.id}/tasks/${task.task.id}/external-dispatch` };
  };
  const a = await routeFor('外派A');
  const b = await routeFor('外派B');
  const grant = {
    goal: '核对合成口径', scope: '仅合成范围', forbidden: '', allowedExecutors: ['generic-agent'],
    repository: { stableId: 'example-org/private-work', visibility: 'private' }, assetRefs: [], inputs: [],
    enterprise: 'ent-1', validUntil: new Date(Date.now() + HOUR).toISOString(),
    summary: 'A 的工作片段', deliveryCriteria: '合成标准',
  };
  const authorized = await (await host.request(`${a.route}/authorize`, 'POST', grant)).json();
  const workId: string = authorized.work.workId;
  // 跨 owner：通过 B 的 URL 取消 A 的 work —— 修复前实际为 200。
  const foreign = await host.request(`${b.route}/works/${workId}/cancel`, 'POST', { reason: '跨任务取消' });
  assert.ok(foreign.status === 403 || foreign.status === 404, `cross-owner cancel must be refused, got ${foreign.status}`);
  const stillThere = await (await host.request(a.route, 'GET')).json();
  assert.equal(stillThere.summary.works[0].status, 'authorized', 'the foreign cancel request changed nothing in A\'s ledger');
  // 准确 owner 路径继续可用。
  const mine = await host.request(`${a.route}/works/${workId}/cancel`, 'POST', { reason: '本人取消' });
  assert.equal(mine.status, 200, await mine.clone().text());
  const after = await (await host.request(a.route, 'GET')).json();
  assert.equal(after.summary.works[0].status, 'cancelled');
});
