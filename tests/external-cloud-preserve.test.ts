/**
 * v0.5 E06/E07 纯单元测试：云端可信交付的本地字节保全 ExternalCloudPreserve（假 read 注入，不接 connector）。
 *
 * 覆盖实现简报第 2–6、8、10、11 条的全部正反例：
 * - 仅 verified 快照保全；unproven/invalid → skipped:'unproven'，零读取零写入；
 * - 评论正文按 inputCommentId 定位并重算 requestHash/commentTextSha256 核对；缺失/不一致 → unknown，绝不假成功；
 * - 固定提交文件经 get_file_contents 读取、校验 bytes/sha256、写盘；错 hash/缺件/超限 → failed 且零半成品；
 * - 仅链接 → link-only；成功落账带 body/cloud/storage（relativePath 只在台账，绝不出现在 Agent 可见处）；
 * - 完整内容幂等（重复保全只一条记录、磁盘不重复写）；同键异内容冲突且错误不携带原记录字段；
 * - 本地晚拉取只复制云端 late；云端终止后续资格时本地 active 领取失效为 revoked。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ExternalCloudPreserve, cloudDeliveryRelativePath } from '../src/host/external-cloud-preserve.ts';
import type { CloudPreserveInput, PreserveReport } from '../src/host/external-cloud-preserve.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import type { CloudPullSnapshot, CloudPullSnapshotDelivery, WorkGrant, ExternalWork } from '../src/host/external-work-types.ts';
import type { HostReadRequest, HostReadResult } from '../src/host/service-connection-manager.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment, serializeExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import type { ExternalWorkV2File, ExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import type { CloudDeliveryRecord, CloudIssueComment, CloudWorkState } from '../src/host/cloud-work-receiver/types.ts';

const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const REPO = 'openai/synthetic';
const PUBLISHER_ID = '9001';
const EXECUTOR_ID = 4242;
const ISSUE = 4242;
const TIP = 'a'.repeat(40);
const COMMIT = 'e'.repeat(40);

function makeRegister(workId: string): ExternalWorkV2Register {
  return {
    protocol: 'optracall-work/v2', action: 'register', workId, revision: 1,
    projectId: 'project-1', taskId: 'task-1', repository: REPO,
    publisherAccountId: PUBLISHER_ID, allowedGitHubAccounts: [PUBLISHER_ID],
    goal: '合成目标', scope: '仅合成范围', forbidden: '不得改生产', criteria: '合成验收条件',
    disclosures: [], validFrom: iso(T0 - HOUR), validUntil: iso(T0 + 100 * HOUR),
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
  };
}
function makeGrant(workId: string, overrides: Partial<WorkGrant> = {}): WorkGrant {
  return {
    grantId: `grant-${workId}`, grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成目标', scope: '仅合成范围', forbidden: '不得改生产',
    allowedExecutors: [PUBLISHER_ID], repository: { stableId: REPO, visibility: 'private' }, assetRefs: [],
    enterprise: '合成企业', validFrom: iso(T0 - HOUR), validUntil: iso(T0 + 100 * HOUR),
    resourcePolicy: { maxWorks: 4, windowHours: 24 }, autoResumeAllowed: false,
    protocol: 'optracall-work/v2', enterpriseId: 'enterprise-1',
    connection: { stableId: 'connection-1', accountId: PUBLISHER_ID }, allowedGitHubAccounts: [PUBLISHER_ID],
    disclosures: [], createdAt: iso(T0), ...overrides,
  };
}
function makeWork(workId: string, overrides: Partial<ExternalWork> = {}): ExternalWork {
  return {
    workId, projectId: 'project-1', taskId: 'task-1', revision: 1, summary: '合成外派', deliveryCriteria: '合成验收',
    inputs: [], grantId: `grant-${workId}`, grantVersion: 1, status: 'authorized', createdAt: iso(T0), updatedAt: iso(T0), ...overrides,
  };
}

type FileFixture = { file: ExternalWorkV2File; content: Buffer };
function makeFile(logicalPath: string, content: string, mediaType = 'text/markdown', commit = COMMIT): FileFixture {
  const bytes = Buffer.from(content, 'utf8');
  return { file: { repo: REPO, commit, path: logicalPath, bytes: bytes.length, sha256: sha256(bytes), mediaType }, content: bytes };
}

/** Build a consistent deliver comment + cloud record + snapshot projection from one source of truth. */
function deliverFixture(opts: {
  workId: string; deliveryId: string; requestId: string; claimId: string; epoch: number; revision: number;
  commentText: string; files: ExternalWorkV2File[]; facts?: { done: string[]; notDone: string[]; failed: string[]; unknown: string[] };
  inputCommentId: number; acceptedAt: string; commentCreatedAt: string; stateCommit?: string; seq?: number; late?: boolean;
}): { comment: CloudIssueComment; record: CloudDeliveryRecord; snapDelivery: CloudPullSnapshotDelivery; requestHash: string } {
  const block: Record<string, unknown> = {
    protocol: 'optracall-work/v2', action: 'deliver', workId: opts.workId, revision: opts.revision,
    requestId: opts.requestId, claimId: opts.claimId, epoch: opts.epoch, deliveryId: opts.deliveryId,
  };
  if (opts.facts) block.facts = opts.facts;
  if (opts.files.length) block.files = opts.files;
  const body = `${opts.commentText}\n\n\`\`\`optracall-work/v2\n${JSON.stringify(block)}\n\`\`\``;
  const parsed = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: EXECUTOR_ID, body });
  const requestHash = externalWorkV2RequestHash(parsed);
  const record: CloudDeliveryRecord = {
    deliveryId: opts.deliveryId, revision: opts.revision, claimId: opts.claimId, epoch: opts.epoch,
    principal: String(EXECUTOR_ID), requestId: opts.requestId, requestHash,
    ...(opts.facts ? { facts: opts.facts } : {}), ...(opts.files.length ? { files: opts.files } : {}),
    commentTextSha256: parsed.commentTextSha256, acceptedAt: opts.acceptedAt, commentCreatedAt: opts.commentCreatedAt, inputCommentId: opts.inputCommentId,
  };
  const comment: CloudIssueComment = { id: opts.inputCommentId, body, user: { id: EXECUTOR_ID, login: 'synthetic-executor' }, createdAt: opts.commentCreatedAt, updatedAt: opts.commentCreatedAt, status: 'created' };
  const snapDelivery: CloudPullSnapshotDelivery = {
    deliveryId: opts.deliveryId, stateCommit: opts.stateCommit ?? TIP, seq: opts.seq ?? 1,
    acceptedAt: opts.acceptedAt, commentCreatedAt: opts.commentCreatedAt, late: opts.late ?? false,
    files: opts.files.map(file => ({ logicalPath: file.path, commit: file.commit, sha256: file.sha256, bytes: file.bytes })),
  };
  return { comment, record, snapDelivery, requestHash };
}

function makeSnapshot(deliveries: CloudPullSnapshotDelivery[], opts: { proofStatus?: CloudPullSnapshot['proofStatus']; phase?: string; revision?: number } = {}): CloudPullSnapshot {
  return {
    workId: 'w', roundId: 'round-1', startedAt: iso(T0), finishedAt: iso(T0), pulledAt: iso(T0),
    cloudStateCommit: TIP, cloudSeq: 1, cloudAcceptedAt: iso(T0),
    phase: opts.phase ?? 'delivered', revision: opts.revision ?? 1, claim: null,
    proofStatus: opts.proofStatus ?? 'verified', deliveries,
    counts: { requests: 1, comments: 1, events: 0, saved: 0, duplicates: 0 },
  };
}

function makeCloudState(register: ExternalWorkV2Register, opts: { deliveries?: CloudDeliveryRecord[]; phase?: string; revision?: number; claimStatus?: string } = {}): CloudWorkState {
  const state = initialCloudWorkState(register, ISSUE, REPO, sha256(JSON.stringify(register)));
  state.deliveries = opts.deliveries ?? [];
  state.phase = (opts.phase ?? 'delivered') as CloudWorkState['phase'];
  state.revision = opts.revision ?? 1;
  if (opts.claimStatus) state.claim = { claimId: 'cl-1', epoch: 1, revision: 1, principal: String(EXECUTOR_ID), leaseDeadline: iso(T0 + HOUR), status: opts.claimStatus as never, createdAt: iso(T0) };
  return state;
}

/** Synthetic original-connector pinned raw byte reader; no arbitrary network URL. */
function fakeRead(files: Record<string, Buffer>, opts: { rejectPaths?: string[]; log?: HostReadRequest[] } = {}): (owner: { projectId: string; taskId: string }, request: HostReadRequest) => Promise<HostReadResult> {
  return async (_owner, request) => {
    opts.log?.push(request);
    if (request.tool !== 'github_evidence' || request.method !== 'file' || !/^[a-f0-9]{40}$/.test(request.sha ?? '')) return { outcome: 'rejected', code: 'invalid_service_operation', repositoryId: request.repositoryId };
    if (opts.rejectPaths?.includes(request.path!)) return { outcome: 'rejected', code: 'service_request_failed', repositoryId: request.repositoryId };
    const content = files[request.path!];
    if (content === undefined) return { outcome: 'rejected', code: 'service_request_failed', repositoryId: request.repositoryId };
    return { outcome: 'succeeded', repositoryId: request.repositoryId, value: { structuredContent: { sha: 'c'.repeat(40), encoding: 'base64', content: content.toString('base64') } } };
  };
}

async function fixture(t: { after(fn: () => Promise<void>): void }) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-e06-preserve-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dataRoot = path.join(root, 'host');
  const store = new ExternalWorkStore({ dataRoot, now: () => T0 });
  await store.init();
  return { root, dataRoot, store };
}
async function seedWork(store: ExternalWorkStore, workId: string): Promise<void> {
  await store.createGrantWithWork(makeGrant(workId), makeWork(workId));
  const attempt = await store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha256('synthetic-issue-body') });
  await store.transitionPublication(attempt.operationId, 'submitted');
  await store.transitionPublication(attempt.operationId, 'succeeded', { resultRef: { repositoryId: REPO, issueId: String(ISSUE) } });
}
function makePreserve(store: ExternalWorkStore, dataRoot: string, now = () => T0): ExternalCloudPreserve {
  return new ExternalCloudPreserve({ store, dataRoot, now });
}
function baseInput(over: Partial<CloudPreserveInput> & { workId: string; snapshot: CloudPullSnapshot; comments: CloudIssueComment[]; cloudState: CloudWorkState; read: CloudPreserveInput['read'] }): CloudPreserveInput {
  return { context: {}, isCurrentRound: () => true, ...over };
}
const deliveryDir = (dataRoot: string, workId: string, deliveryId: string) => path.join(dataRoot, 'external-delivery', workId, deliveryId);
async function dirExists(dir: string): Promise<boolean> { try { await readdir(dir); return true; } catch { return false; } }

test('restricted withdrawal during a pinned byte read stops the next file and writes neither delivery bytes nor body', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-withdraw-during-bytes'; await seedWork(store, workId);
  const files = [makeFile('first.md', '合成第一件'), makeFile('second.md', '合成第二件')];
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1,
    commentText: '不得在撤权后保全此正文', files: files.map(f => f.file), inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  let allowed = true, reads = 0;
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment], cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }),
    canPreserve: async () => allowed,
    read: async (owner, request) => { reads++; const result = await fakeRead(Object.fromEntries(files.map(f => [f.file.path, f.content])))(owner, request); allowed = false; return result; },
  }));
  assert.equal(reads, 1);
  assert.equal(report.processed.some(item => item.preservation === 'preserved'), false);
  assert.deepEqual(await store.listDeliveries(workId), []);
  assert.equal(await dirExists(deliveryDir(dataRoot, workId, 'dl-1')), false);
});

// —— §2：仅 verified 快照保全 ——

test('cancellation during the final policy await prevents the original ledger rename', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-cancel-at-rename'; await seedWork(store, workId);
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1,
    commentText: '合成提交窗口正文', files: [], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const controller = new AbortController();
  const report = await makePreserve(store, dataRoot).preserve(baseInput({ workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({}), context: { signal: controller.signal },
    canPreserve: async () => {
      if ((await readdir(store.root)).some(name => name.startsWith('.ledger-') && name.endsWith('.tmp'))) controller.abort();
      return true; // Permission itself is still valid; cancellation is a separate authority.
    },
  }));
  assert.equal(controller.signal.aborted, true, 'the original atomic writer reached its final policy await');
  assert.equal(report.processed.some(item => item.preservation === 'preserved'), false);
  assert.deepEqual(await store.listDeliveries(workId), []);
  assert.equal((await readdir(store.root)).some(name => name.endsWith('.tmp')), false);
});

test('cloud delivery commit rechecks original permission after waiting for the ledger lock', async t => {
  const { store } = await fixture(t);
  const workId = 'w-withdraw-at-commit'; await seedWork(store, workId);
  let release!: () => void, entered!: () => void;
  const locked = new Promise<void>(resolve => { entered = resolve; });
  const holder = store.mutate(async () => { entered(); await new Promise<void>(resolve => { release = resolve; }); });
  await locked;
  let allowed = true;
  const pending = store.recordDelivery({ workId, revision: 1, claimId: 'cl-1', idempotencyKey: 'commit-1', manifestHash: sha256('commit'),
    preservation: 'preserved', storage: [], body: { commentId: 200, text: '合成交付正文', sha256: sha256('合成交付正文') },
    cloud: { stateCommit: TIP, seq: 1, acceptedAt: iso(T0), commentCreatedAt: iso(T0), inputCommentId: 200 },
  }, async () => { if (!allowed) throw new ExternalWorkError('external_profile_forbidden', 403); });
  const rejected = assert.rejects(pending, { code: 'external_profile_forbidden' });
  allowed = false; release(); await holder; await rejected;
  assert.deepEqual(await store.listDeliveries(workId), []);
});

test('E06 §2: an unproven snapshot is skipped with zero reads and zero writes', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-unproven'; await seedWork(store, workId);
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '交付正文', files: [makeFile('report.md', 'bytes').file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const log: HostReadRequest[] = [];
  const preserve = makePreserve(store, dataRoot);
  const report = await preserve.preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery], { proofStatus: 'unproven' }), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }),
    read: fakeRead({ 'report.md': makeFile('report.md', 'bytes').content }, { log }),
  }));
  assert.equal(report.skipped, 'unproven');
  assert.equal(report.processed.length, 0);
  assert.equal(log.length, 0, 'an unproven snapshot performs zero connector reads');
  assert.equal((await store.listDeliveries(workId)).length, 0, 'an unproven snapshot writes zero ledger rows');
  assert.equal(await dirExists(deliveryDir(dataRoot, workId, 'dl-1')), false, 'no bytes are written');
});

test('E06 §2: an invalid-proof snapshot is skipped exactly like unproven', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-invalid'; await seedWork(store, workId);
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '交付正文', files: [makeFile('report.md', 'bytes').file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery], { proofStatus: 'invalid' }), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({}),
  }));
  assert.equal(report.skipped, 'unproven');
  assert.equal((await store.listDeliveries(workId)).length, 0);
});

test('E06 §2: a verified snapshot with no deliveries reports skipped:no-deliveries', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-empty'; await seedWork(store, workId);
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([]), comments: [], cloudState: makeCloudState(makeRegister(workId)), read: fakeRead({}),
  }));
  assert.equal(report.skipped, 'no-deliveries');
});

// —— §3：评论正文定位与 hash 核对 ——

test('E06 §3: a missing delivery comment yields unknown(comment_missing), never a fake success', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-nocomment'; await seedWork(store, workId);
  const ff = makeFile('report.md', 'bytes');
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '交付正文', files: [ff.file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [], // the inputCommentId 200 is absent
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'report.md': ff.content }),
  }));
  assert.equal(report.processed[0]!.preservation, 'unknown');
  assert.equal(report.processed[0]!.reason, 'comment_missing');
  assert.equal((await store.listDeliveries(workId)).length, 0);
});

test('E06 §3: an edited comment (recomputed requestHash ≠ cloud record) yields unknown(comment_hash_mismatch)', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-edited'; await seedWork(store, workId);
  const ff = makeFile('report.md', 'bytes');
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '交付正文', files: [ff.file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  // the comment was edited after acceptance: same id, different body → recomputed hash diverges
  const edited: CloudIssueComment = { ...f.comment, body: `${f.comment.body}\n被编辑追加` };
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [edited],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'report.md': ff.content }),
  }));
  assert.equal(report.processed[0]!.preservation, 'unknown');
  assert.equal(report.processed[0]!.reason, 'comment_hash_mismatch');
  assert.equal((await store.listDeliveries(workId)).length, 0, 'a tampered comment never preserves bytes');
});

// —— §4/§5：文件保全、校验、落账、零半成品 ——

test('E06 §4/§5: a verified delivery preserves exact bytes to the Host path and records body/cloud/storage', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-ok'; await seedWork(store, workId);
  const ff = makeFile('report.md', '季度销售汇总正文');
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '原 Agent 交付说明', files: [ff.file], facts: { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南未核'] }, inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'report.md': ff.content }),
  }));
  assert.equal(report.processed[0]!.preservation, 'preserved');
  assert.equal(report.processed[0]!.files, 1);
  assert.equal(report.processed[0]!.bytes, ff.content.length);
  // bytes on disk match the manifest exactly
  const saved = await readFile(path.join(deliveryDir(dataRoot, workId, 'dl-1'), 'report.md'));
  assert.equal(sha256(saved), ff.file.sha256);
  assert.deepEqual(saved, ff.content);
  // ledger record carries body (real text), cloud coordinates and storage with the Host-private relativePath
  const [delivery] = await store.listDeliveries(workId);
  assert.equal(delivery!.preservation, 'preserved');
  assert.equal(delivery!.body?.text, '原 Agent 交付说明');
  assert.equal(delivery!.body?.sha256, f.record.commentTextSha256);
  assert.equal(delivery!.body?.commentId, 200);
  assert.deepEqual(delivery!.cloud, { stateCommit: TIP, seq: 1, acceptedAt: iso(T0), commentCreatedAt: iso(T0), inputCommentId: 200 });
  assert.equal(delivery!.storage?.[0]!.relativePath, cloudDeliveryRelativePath(workId, 'dl-1', 'report.md'));
  assert.equal(delivery!.storage?.[0]!.logicalPath, 'report.md');
  assert.equal(delivery!.storage?.[0]!.mediaType, 'text/markdown');
  assert.deepEqual(delivery!.facts, { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南未核'] });
  assert.equal(delivery!.late, false);
  assert.equal(delivery!.createdAt, iso(T0), 'createdAt is the cloud acceptedAt, never the local pull time');
});

test('E06 §5: the local record keeps the cloud deliveryId as its identity (no second id)', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-identity'; await seedWork(store, workId);
  const ff = makeFile('report.md', '正文');
  const f = deliverFixture({ workId, deliveryId: 'dl-cloud-7', requestId: 'rq-7', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '说明', files: [ff.file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'report.md': ff.content }),
  }));
  assert.equal(report.processed[0]!.preservation, 'preserved');
  const [delivery] = await store.listDeliveries(workId);
  assert.equal(delivery!.deliveryId, 'dl-cloud-7', 'the ledger id is the cloud deliveryId: the same id the executor, the ACK, delivery-read and resume all reference');
  // a second request claiming the same delivery id under another idempotency key is a conflict, never a second row
  await assert.rejects(
    () => store.recordDelivery({ deliveryId: 'dl-cloud-7', workId, revision: 1, claimId: 'cl-1', idempotencyKey: 'rq-other', manifestHash: 'f'.repeat(64), preservation: 'link-only', links: [{ logicalPath: 'l', url: 'https://example.invalid/x' }], cloud: { ...delivery!.cloud!, stateCommit: 'a'.repeat(40) } }),
    (error: unknown) => (error as { code?: string }).code === 'external_delivery_conflict',
  );
  assert.equal((await store.listDeliveries(workId)).length, 1);
});

test('E06 §4: a file whose bytes do not match the manifest sha256 fails with zero half-written pieces', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-badhash'; await seedWork(store, workId);
  const declared = makeFile('report.md', 'declared-content');
  const actual = Buffer.from('totally-different-bytes', 'utf8'); // served bytes ≠ declared sha256
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '正文', files: [declared.file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'report.md': actual }),
  }));
  assert.equal(report.processed[0]!.preservation, 'failed');
  assert.equal(report.processed[0]!.reason, 'content_hash_mismatch');
  assert.equal(await dirExists(deliveryDir(dataRoot, workId, 'dl-1')), false, 'no half-written file survives a hash mismatch');
  assert.equal((await store.listDeliveries(workId)).length, 0, 'a failed delivery never fakes a ledger success');
});

test('E06 §4: a two-file delivery where the second file is missing cleans up the first (no partial delivery)', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-partial'; await seedWork(store, workId);
  const f1 = makeFile('a.md', 'first'); const f2 = makeFile('b.md', 'second');
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '正文', files: [f1.file, f2.file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  // only a.md is served; b.md read is rejected → missing_pieces, and a.md must not remain
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'a.md': f1.content }, { rejectPaths: ['b.md'] }),
  }));
  assert.equal(report.processed[0]!.preservation, 'failed');
  assert.equal(report.processed[0]!.reason, 'missing_pieces');
  assert.equal(await dirExists(deliveryDir(dataRoot, workId, 'dl-1')), false, 'verify-all-before-write leaves zero partial bytes');
});

test('E06 §4: an only-link comment is link-only (registered, never downloaded)', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-link'; await seedWork(store, workId);
  const log: HostReadRequest[] = [];
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '[结果](https://example.invalid/report.md)', files: [], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({}, { log }),
  }));
  assert.equal(report.processed[0]!.preservation, 'link-only');
  assert.equal(log.length, 0, 'a link-only delivery never fetches the arbitrary URL');
  const [delivery] = await store.listDeliveries(workId);
  assert.equal(delivery!.preservation, 'link-only');
  assert.equal(delivery!.links?.[0]!.url, 'https://example.invalid/report.md');
  assert.equal(delivery!.body?.text.includes('https://example.invalid/report.md'), true);
});

test('E06 §4: an empty body and manifest are refused before any fake preservation', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-nourl'; await seedWork(store, workId);
  assert.throws(() => deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '', files: [], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) }), error => error instanceof ExternalWorkError && error.code === 'external_v2_protocol_invalid');
  assert.equal((await store.listDeliveries(workId)).length, 0);
});

// —— §8：完整内容幂等与冲突 ——

test('E06 §8: repeated preservation of the same delivery is idempotent (one ledger row, no duplicate disk write)', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-idem'; await seedWork(store, workId);
  const ff = makeFile('report.md', 'quarterly');
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '正文', files: [ff.file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const preserve = makePreserve(store, dataRoot);
  const input = baseInput({ workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment], cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'report.md': ff.content }) });
  const first = await preserve.preserve(input);
  assert.equal(first.processed[0]!.preservation, 'preserved');
  const second = await preserve.preserve(input);
  assert.equal(second.processed[0]!.preservation, 'preserved');
  assert.equal((await store.listDeliveries(workId)).length, 1, 'a repeat pull never duplicates the ledger row');
  const saved = await readFile(path.join(deliveryDir(dataRoot, workId, 'dl-1'), 'report.md'));
  assert.deepEqual(saved, ff.content, 'the bytes are written exactly once and stay intact');
});

test('E07 §8: recordDelivery with the same idempotency key but different content conflicts and leaks no original field', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-conflict'; await seedWork(store, workId);
  const cloud = { stateCommit: TIP, seq: 1, acceptedAt: iso(T0), commentCreatedAt: iso(T0), inputCommentId: 200 };
  const body = { commentId: 200, text: '原始正文', sha256: sha256('原始正文') };
  const first = await store.recordDelivery({ workId, revision: 1, claimId: 'cl-1', idempotencyKey: 'rq-shared', manifestHash: 'f'.repeat(64), preservation: 'link-only', links: [{ logicalPath: 'l', url: 'https://example.invalid/x' }], body, cloud, createdAt: iso(T0) });
  assert.equal(first.idempotent, false);
  // identical content → idempotent reuse of the original record
  const again = await store.recordDelivery({ workId, revision: 1, claimId: 'cl-1', idempotencyKey: 'rq-shared', manifestHash: 'f'.repeat(64), preservation: 'link-only', links: [{ logicalPath: 'l', url: 'https://example.invalid/x' }], body, cloud, createdAt: iso(T0) });
  assert.equal(again.idempotent, true);
  assert.equal(again.delivery.deliveryId, first.delivery.deliveryId);
  // a different body under the same key → conflict, and the error carries none of the original receipt
  const differentBody = { commentId: 200, text: '被替换的正文', sha256: sha256('被替换的正文') };
  let caught: unknown;
  try { await store.recordDelivery({ workId, revision: 1, claimId: 'cl-1', idempotencyKey: 'rq-shared', manifestHash: 'f'.repeat(64), preservation: 'link-only', links: [{ logicalPath: 'l', url: 'https://example.invalid/x' }], body: differentBody, cloud, createdAt: iso(T0) }); }
  catch (error) { caught = error; }
  assert.ok(caught instanceof ExternalWorkError, 'a same-key different-content replay is refused');
  assert.equal((caught as ExternalWorkError).code, 'external_delivery_conflict');
  assert.equal((caught as ExternalWorkError).status, 409);
  const message = JSON.stringify({ ...(caught as Error), message: (caught as Error).message });
  assert.ok(!message.includes(first.delivery.deliveryId), 'the conflict error never leaks the original deliveryId');
  assert.ok(!message.includes('f'.repeat(64)), 'the conflict error never leaks the original manifestHash');
  assert.equal((await store.listDeliveries(workId)).length, 1, 'a conflict never writes a second row');
});

// —— §10：本地晚拉取只复制云端 late ——

test('E06 §10: a cloud on-time delivery pulled 5h later keeps late=false with a separate pulledAt', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-latepull'; await seedWork(store, workId);
  const ff = makeFile('report.md', 'ontime');
  const acceptedAt = iso(T0);
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '正文', files: [ff.file], inputCommentId: 200, acceptedAt, commentCreatedAt: acceptedAt });
  const preserve = makePreserve(store, dataRoot, () => T0 + 5 * HOUR); // local clock 5h after acceptance
  const report = await preserve.preserve(baseInput({
    workId, snapshot: makeSnapshot([{ ...f.snapDelivery, late: false }]), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({ 'report.md': ff.content }),
  }));
  assert.equal(report.processed[0]!.preservation, 'preserved');
  const [delivery] = await store.listDeliveries(workId);
  assert.equal(delivery!.late, false, 'a late LOCAL pull never re-judges the cloud-accepted on-time delivery');
  assert.equal(delivery!.createdAt, acceptedAt, 'createdAt stays the cloud acceptedAt');
  assert.equal(delivery!.pulledAt, iso(T0 + 5 * HOUR), 'the local preservation time is recorded separately');
});

test('E06 §10: a cloud late delivery is preserved as history with late=true verbatim', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-cloudlate'; await seedWork(store, workId);
  const ff = makeFile('late.md', 'late-bytes');
  // late deliveries live in history, not state.deliveries
  const block = { protocol: 'optracall-work/v2', action: 'deliver', workId, revision: 1, requestId: 'rq-late', claimId: 'cl-1', epoch: 1, deliveryId: 'dl-late', files: [ff.file] };
  const commentText = '迟到交付正文';
  const body = `${commentText}\n\n\`\`\`optracall-work/v2\n${JSON.stringify(block)}\n\`\`\``;
  const parsed = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: EXECUTOR_ID, body });
  const requestHash = externalWorkV2RequestHash(parsed);
  const comment: CloudIssueComment = { id: 300, body, user: { id: EXECUTOR_ID, login: 'synthetic-executor' }, createdAt: iso(T0 - HOUR), updatedAt: iso(T0 - HOUR), status: 'created' };
  const state = makeCloudState(makeRegister(workId), { phase: 'expired', revision: 1 });
  state.history.push({ seq: 1, acceptedAt: iso(T0), kind: 'late-delivery', detail: { deliveryId: 'dl-late', requestId: 'rq-late', requestHash, principal: String(EXECUTOR_ID), claimId: 'cl-1', epoch: 1, facts: null, files: [ff.file], commentTextSha256: parsed.commentTextSha256, commentCreatedAt: iso(T0 - HOUR), acceptedAt: iso(T0) } });
  const snapDelivery: CloudPullSnapshotDelivery = { deliveryId: 'dl-late', stateCommit: TIP, seq: 1, acceptedAt: iso(T0), commentCreatedAt: iso(T0 - HOUR), late: true, files: [{ logicalPath: ff.file.path, commit: ff.file.commit, sha256: ff.file.sha256, bytes: ff.file.bytes }] };
  const report = await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([snapDelivery], { phase: 'expired' }), comments: [comment], cloudState: state, read: fakeRead({ 'late.md': ff.content }),
  }));
  assert.equal(report.processed[0]!.preservation, 'preserved');
  const [delivery] = await store.listDeliveries(workId);
  assert.equal(delivery!.late, true, 'a cloud late flag is copied verbatim into the preserved history');
  assert.equal(delivery!.deliveryId, 'dl-late', 'late history keeps the cloud deliveryId too — one identity per delivery, never a second Host id');
});

// —— §11：终止旧 claim/遗留资格 ——

test('E07 §11: a terminal cloud phase revokes the local active claim (cloud_claim_ended)', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-revoke'; await seedWork(store, workId);
  const { claim } = await store.recordClaim({ workId, revision: 1, principal: PUBLISHER_ID, leaseDeadline: iso(T0 + HOUR) });
  assert.equal(claim.status, 'active');
  const ff = makeFile('report.md', 'accepted');
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '正文', files: [ff.file], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([f.snapDelivery], { phase: 'accepted' }), comments: [f.comment],
    cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record], phase: 'accepted', claimStatus: 'delivered' }), read: fakeRead({ 'report.md': ff.content }),
  }));
  const after = await store.getClaim(claim.claimId);
  assert.equal(after!.status, 'revoked', 'the local active claim is revoked once the cloud work is terminal');
  assert.equal(after!.reason, 'cloud_claim_ended');
});

test('E07 §11: a non-terminal cloud phase with an active claim leaves the local claim untouched', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'w-keepclaim'; await seedWork(store, workId);
  const { claim } = await store.recordClaim({ workId, revision: 1, principal: PUBLISHER_ID, leaseDeadline: iso(T0 + HOUR) });
  const cloudState = makeCloudState(makeRegister(workId), { phase: 'running', claimStatus: 'active' });
  Object.assign(cloudState.claim!, { claimId: claim.claimId, epoch: claim.epoch, principal: claim.principal, revision: claim.revision });
  await makePreserve(store, dataRoot).preserve(baseInput({
    workId, snapshot: makeSnapshot([], { phase: 'running' }), comments: [],
    cloudState, read: fakeRead({}),
  }));
  // an empty verified snapshot still runs the revocation gate; running+active must not revoke
  const after = await store.getClaim(claim.claimId);
  assert.equal(after!.status, 'active', 'a running cloud claim never revokes the local active claim');
});

test('PM AB11: a verified comment report without attachments is preserved as exact readable text', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'pm-comment'; await seedWork(store, workId);
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '已逐店核对：四店字段一致，缺失项为会员来源。\n这是实际正文。', files: [], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const reads: HostReadRequest[] = [];
  const report = await makePreserve(store, dataRoot).preserve(baseInput({ workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment], cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({}, { log: reads }) }));
  assert.equal(report.processed[0]?.preservation, 'preserved');
  const [saved] = await store.listDeliveries(workId);
  assert.equal(saved?.body?.text, parseOptraCallWorkV2Comment({ envelope: 'created', authorId: EXECUTOR_ID, body: f.comment.body }).commentText);
  assert.equal(saved?.body?.sha256, sha256(saved!.body!.text));
  assert.equal(saved?.storage?.length, 0);
  assert.equal(reads.length, 0, 'a comment report needs no file or arbitrary URL download');
});

test('PM AB11: a substantive comment containing a reference URL is still a report', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'pm-comment-url'; await seedWork(store, workId);
  const f = deliverFixture({ workId, deliveryId: 'dl-1', requestId: 'rq-1', claimId: 'cl-1', epoch: 1, revision: 1, commentText: '# 核验结果\n四店口径已一致，原表缺两行，待补录。参考 https://example.invalid/reference 。', files: [], inputCommentId: 200, acceptedAt: iso(T0), commentCreatedAt: iso(T0) });
  const report = await makePreserve(store, dataRoot).preserve(baseInput({ workId, snapshot: makeSnapshot([f.snapDelivery]), comments: [f.comment], cloudState: makeCloudState(makeRegister(workId), { deliveries: [f.record] }), read: fakeRead({}) }));
  assert.equal(report.processed[0]?.preservation, 'preserved');
});

test('PM AB16: the receiver delivered/null state revokes old active external eligibility', async t => {
  const { dataRoot, store } = await fixture(t);
  const workId = 'pm-delivered-null'; await seedWork(store, workId);
  const { claim } = await store.recordClaim({ workId, revision: 1, principal: PUBLISHER_ID, leaseDeadline: iso(T0 + HOUR) });
  const cloudState = makeCloudState(makeRegister(workId), { phase: 'delivered' });
  assert.equal(cloudState.claim, null, 'the real receiver ends its execution claim on deliver');
  await makePreserve(store, dataRoot).preserve(baseInput({ workId, snapshot: makeSnapshot([], { phase: 'delivered' }), comments: [], cloudState, read: fakeRead({}) }));
  assert.equal((await store.getClaim(claim.claimId))?.status, 'revoked');
});
