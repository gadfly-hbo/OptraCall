/**
 * v0.5 E05 纯单元测试：一键有界手动拉取 ExternalCloudPull（假 read 注入，不接 ServiceConnectionManager）。
 *
 * 覆盖 spec §6.3/§6.4、AB08/AB10/AB15/AB16 与实现简报第 4–12 条的全部正反例：
 * 前置核对零读取、Issue 正文/身份核对、云端可信状态读取与证明、去重保存、失败/取消保旧快照、
 * 不重叠与迟到响应不覆盖、按时提交晚拉取不改判迟到、账号/授权变化阻断、UNKNOWN 只读核定、不调模型/不通知。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ExternalCloudPull, unwrapToolResult } from '../src/host/external-cloud-pull.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import type { CloudPullBinding } from '../src/host/external-cloud-pull.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import type { WorkGrant, ExternalWork } from '../src/host/external-work-types.ts';
import type { HostReadRequest, HostReadResult } from '../src/host/service-connection-manager.ts';
import { serializeExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import type { ExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import { platformFromState, platformConfig, PLATFORM_WRITER } from './fixtures/cloud-platform.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import { cloudStatePath } from '../src/host/cloud-work-receiver/cas.ts';
import type { CloudWorkState, CloudWorkReceiverConfig } from '../src/host/cloud-work-receiver/types.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const REPO = 'openai/synthetic';
const PUBLISHER_ID = '9001';
const PUBLISHER_LOGIN = 'synthetic-publisher';
const ISSUE_NUMBER = 4242;
const TIP = 'a'.repeat(40);
const TREE = 'b'.repeat(40);
const BLOB = 'c'.repeat(40);
const RUN_SHA = 'd'.repeat(40);

const expectCode = (code: string) => (error: unknown) => {
  assert.ok(error instanceof ExternalWorkError, `expected ExternalWorkError, got ${String(error)}`);
  assert.equal((error as ExternalWorkError).code, code);
  return true;
};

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
  const disclosureText = '仅这段合成摘录获准外发。';
  return {
    grantId: `grant-${workId}`, grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成目标', scope: '仅合成范围', forbidden: '不得改生产',
    allowedExecutors: [PUBLISHER_ID], repository: { stableId: REPO, visibility: 'private' }, assetRefs: [],
    enterprise: '合成企业', validFrom: iso(T0 - HOUR), validUntil: iso(T0 + 100 * HOUR),
    resourcePolicy: { maxWorks: 4, windowHours: 24 }, autoResumeAllowed: false,
    protocol: 'optracall-work/v2', enterpriseId: 'enterprise-1',
    connection: { stableId: 'connection-1', accountId: PUBLISHER_ID }, allowedGitHubAccounts: [PUBLISHER_ID],
    disclosures: [{ source: { authority: 'enterprise', id: 'm1', version: 'v1', hash: sha256('src') }, text: disclosureText, sha256: sha256(disclosureText) }],
    createdAt: iso(T0), ...overrides,
  };
}
function makeWork(workId: string, overrides: Partial<ExternalWork> = {}): ExternalWork {
  return {
    workId, projectId: 'project-1', taskId: 'task-1', revision: 1, summary: '合成外派', deliveryCriteria: '合成验收',
    inputs: [], grantId: `grant-${workId}`, grantVersion: 1, status: 'authorized', createdAt: iso(T0), updatedAt: iso(T0), ...overrides,
  };
}
function stateFor(register: ExternalWorkV2Register, mutate?: (state: CloudWorkState) => void): { body: string; stateJson: string } {
  const body = serializeExternalWorkV2Register(register);
  const state = initialCloudWorkState(register, ISSUE_NUMBER, REPO, sha256(JSON.stringify(register)));
  mutate?.(state);
  for (const delivery of state.deliveries) if (!state.receipts.some(item => item.deliveryId === delivery.deliveryId)) state.receipts.push({ requestId: delivery.requestId, requestHash: delivery.requestHash, action: 'deliver', principal: delivery.principal, outcome: 'accepted', seq: state.seq, deliveryId: delivery.deliveryId, acceptedAt: delivery.acceptedAt, commentCreatedAt: delivery.commentCreatedAt, inputCommentId: delivery.inputCommentId });
  return { body, stateJson: JSON.stringify(state) };
}

type ReadLog = { request: HostReadRequest };
type Owner = { projectId: string; taskId: string };
/** 合成 connector：按官方 REST/MCP 语义返回；只读，任何写工具都不在白名单内。 */
function fakeRead(options: {
  body: string; stateJson: string; comments?: unknown[]; issueOverride?: Record<string, unknown>;
  rejectWith?: { tool?: string; code: string }; branches?: unknown; failCommit?: boolean; missingState?: boolean;
  log?: ReadLog[]; onRead?: (request: HostReadRequest) => void; run?: Record<string, unknown>; omitSeal?: boolean; tip?: string;
}): (owner: Owner, request: HostReadRequest) => Promise<HostReadResult> {
  const comments = options.comments ?? [];
  return async (_owner: Owner, request: HostReadRequest): Promise<HostReadResult> => {
    options.log?.push({ request });
    options.onRead?.(request);
    if (options.rejectWith && (!options.rejectWith.tool || options.rejectWith.tool === request.tool)) {
      return { outcome: 'rejected', code: options.rejectWith.code, repositoryId: request.repositoryId };
    }
    const ok = (value: unknown): HostReadResult => ({ outcome: 'succeeded', repositoryId: request.repositoryId, value: { structuredContent: value } });
    if (request.tool === 'github_evidence') {
      if (options.failCommit && request.method === 'commit') return { outcome: 'rejected', code: 'service_request_failed', repositoryId: request.repositoryId };
      if (options.branches && request.method === 'state-ref' || options.missingState && request.method === 'blob') return { outcome: 'rejected', code: 'service_evidence_missing', repositoryId: request.repositoryId };
      return ok(platformFromState({ stateJson: options.stateJson, tip: options.tip, omitSeal: options.omitSeal, runOverride: options.run }).read(request));
    }
    if (request.tool === 'issue_read' && request.method === 'get') {
      const issue = { number: ISSUE_NUMBER, body: options.body, user: { id: Number(PUBLISHER_ID), login: PUBLISHER_LOGIN }, state: 'open', ...(options.issueOverride ?? {}) };
      return ok(issue);
    }
    if (request.tool === 'issue_read' && request.method === 'get_comments') {
      // single page (< PER_PAGE) so pagination stops after page 1 unless the caller fills a page
      return ok(request.page && request.page > 1 ? [] : comments);
    }
    if (request.tool === 'list_branches') {
      return ok(options.branches ?? { branches: [{ name: 'optracall-work-state', commit: { sha: TIP } }] });
    }
    if (request.tool === 'get_commit') {
      if (options.failCommit) return { outcome: 'rejected', code: 'service_request_failed', repositoryId: request.repositoryId };
      return ok({ sha: request.sha, commit: { message: `optracall-work seq=0 request=register`, tree: { sha: TREE } }, parents: [] });
    }
    if (request.tool === 'get_file_contents') {
      if (options.missingState) return { outcome: 'rejected', code: 'service_request_failed', repositoryId: request.repositoryId };
      return ok({ sha: BLOB, encoding: 'base64', content: Buffer.from(options.stateJson, 'utf8').toString('base64') });
    }
    if (request.tool === 'get_workflow_run') {
      // `actor` is the account that triggered the run (the commenter), never the App writer identity.
      return ok({ id: Number(request.runId), event: 'issue_comment', run_attempt: 1, path: '.github/workflows/optracall-work-receiver.yml', head_sha: RUN_SHA, actor: { id: 4242 }, ...(options.run ?? {}) });
    }
    return { outcome: 'rejected', code: 'invalid_service_operation', repositoryId: request.repositoryId };
  };
}

/** A receiver ACK comment as the cloud receiver publishes it (optracall-work/v2-ack fence), authored by `authorId`. */
function ackComment(id: number, authorId: number | string, payload: Record<string, unknown>): Record<string, unknown> {
  return { id, body: `OptraCall 云端接单器回执：以下结果已先持久化到受保护状态 ref 的提交，再发布本确认。\n\n\`\`\`optracall-work/v2-ack\n${JSON.stringify(payload)}\n\`\`\`\n`, user: { id: Number(authorId), login: `writer-${authorId}` }, created_at: iso(T0), updated_at: iso(T0) };
}

async function fixture(t: { after(fn: () => Promise<void>): void }, options: { now?: () => number } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-e05-pull-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now: () => T0 });
  await store.init();
  return { root, store, now: options.now ?? (() => T0) };
}

/** Seed a v2 grant+work+succeeded anchor publication whose bodyHash matches the register body. */
async function seed(store: ExternalWorkStore, workId: string, body: string, options: { grant?: WorkGrant; work?: ExternalWork; issueId?: string } = {}): Promise<{ workId: string }> {
  await store.createGrantWithWork(options.grant ?? makeGrant(workId), options.work ?? makeWork(workId));
  if (options.issueId !== null) {
    const attempt = await store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha256(body) });
    await store.transitionPublication(attempt.operationId, 'submitted');
    await store.transitionPublication(attempt.operationId, 'succeeded', { resultRef: { repositoryId: REPO, issueId: options.issueId ?? String(ISSUE_NUMBER) } });
  }
  return { workId };
}

const defaultBinding: CloudPullBinding = { connectionId: 'connection-1', accountId: PUBLISHER_ID, repositories: [REPO] };
const nullConfig = async (): Promise<CloudWorkReceiverConfig | null> => null;

test('PM: standard embedded-resource MCP content is decoded; an isError result never becomes evidence', () => {
  const value = { sha: 'a'.repeat(40), content: 'exact bytes' };
  assert.deepEqual(unwrapToolResult({ content: [{ type: 'resource', resource: { uri: 'github://pinned', mimeType: 'application/json', text: JSON.stringify(value) } }] }), value);
  assert.throws(() => unwrapToolResult({ isError: true, structuredContent: value }));
});

for (const matches of [0, 1, 2]) test(`PM: UNKNOWN initial create resolves only one exact bounded read match (${matches} matches), with zero resend`, async t => {
  const { store } = await fixture(t);
  const workId = `lost-create-${matches}`, s = stateFor(makeRegister(workId));
  await store.createGrantWithWork(makeGrant(workId), makeWork(workId));
  const attempt = await store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha256(s.body) });
  await store.transitionPublication(attempt.operationId, 'submitted');
  await store.transitionPublication(attempt.operationId, 'unknown');
  const requests: HostReadRequest[] = [];
  const read = fakeRead({ body: s.body, stateJson: s.stateJson });
  const pull = makePull(store, async (owner, request) => {
    requests.push(request);
    if (request.tool === 'search_issues') return { outcome: 'succeeded', repositoryId: REPO, value: { structuredContent: { items: Array.from({ length: matches }, (_, index) => ({ number: ISSUE_NUMBER + index })) } } };
    return read(owner, request);
  }, { reconcilePublication: async input => new ExternalPublisher({ store, transport: { dispatch: async () => { assert.fail('read reconciliation must not dispatch'); } }, probe: input.probe }).reconcile(input) });
  const result = await pull.pull('project-1', 'task-1', workId);
  assert.equal((await store.getPublication(attempt.operationId))!.status, matches === 1 ? 'succeeded' : 'unknown');
  assert.equal(result.status, matches === 1 ? 'succeeded' : 'failed');
  assert.ok(requests.some(request => request.tool === 'search_issues' && request.repositoryId === REPO && request.searchText === workId));
  assert.ok(requests.length < 60);
});

function makePull(store: ExternalWorkStore, read: (owner: Owner, r: HostReadRequest) => Promise<HostReadResult>, options: {
  binding?: CloudPullBinding | ((call: number) => CloudPullBinding | undefined);
  receiverConfig?: () => Promise<CloudWorkReceiverConfig | null>;
  reconcilePublication?: (input: { operationId: string; author: string; probe: import('../src/host/external-publish.ts').PublicationProbe }) => Promise<unknown>;
  onDeliveryPulled?: (input: { workId: string; deliveryId: string }) => Promise<void>;
  preserve?: import('../src/host/external-cloud-preserve.ts').CloudPreserveFn;
  now?: () => number; roundId?: () => string;
} = {}): ExternalCloudPull {
  let calls = 0;
  const hasBinding = 'binding' in options;
  const resolveBinding = async (): Promise<CloudPullBinding | undefined> => {
    calls += 1;
    if (typeof options.binding === 'function') return options.binding(calls);
    if (!hasBinding) return defaultBinding;
    return options.binding as CloudPullBinding | undefined;
  };
  return new ExternalCloudPull({
    store, read, resolveBinding,
    receiverConfig: options.receiverConfig ?? (async () => platformConfig(REPO)),
    ...(options.reconcilePublication ? { reconcilePublication: options.reconcilePublication } : {}),
    ...(options.onDeliveryPulled ? { onDeliveryPulled: options.onDeliveryPulled } : {}),
    ...(options.preserve ? { preserve: options.preserve } : {}),
    now: options.now ?? (() => T0),
    ...(options.roundId ? { roundId: options.roundId } : {}),
  });
}

test('E06: the preservation report is persisted on the cloud pull record so a later GET still shows failed/unpreserved deliveries', async t => {
  const { store } = await fixture(t);
  const workId = 'w-preserve-report';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.seq = 1; state.phase = 'delivered';
    state.deliveries.push({ deliveryId: 'dl-x', revision: 1, claimId: 'cl-x', epoch: 1, principal: PUBLISHER_ID, requestId: 'rq-x', requestHash: '9'.repeat(64), commentTextSha256: '1'.repeat(64), acceptedAt: iso(T0), commentCreatedAt: iso(T0), inputCommentId: 300, files: [] });
  });
  await seed(store, workId, s.body);
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }), {
    preserve: async () => ({ processed: [{ deliveryId: 'dl-x', preservation: 'failed', reason: 'missing_pieces', files: 0, bytes: 0 }] }),
  });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  assert.equal(out.report?.preserve?.processed[0]?.preservation, 'failed');
  const persisted = await store.getCloudPull(workId);
  assert.equal(persisted?.preserve?.processed[0]?.deliveryId, 'dl-x', 'the failed preservation is a durable local fact, not only an HTTP response');
  assert.equal(persisted?.preserve?.processed[0]?.reason, 'missing_pieces');
  assert.equal((await store.listDeliveries(workId)).length, 0, 'a failed preservation still never fakes a ledger delivery');
});

// —— item 5：前置核对，任一不符即拒绝且零读取 ——

test('E05 item5: preflight refusals reject with zero connector reads', async t => {
  const { store } = await fixture(t);
  const register = makeRegister('w-nofile');
  const { body } = { body: serializeExternalWorkV2Register(register) };

  // work not found → 404, no read, no ledger row
  {
    const log: ReadLog[] = [];
    const pull = makePull(store, fakeRead({ body, stateJson: '{}', log }), { binding: defaultBinding });
    await assert.rejects(pull.pull('project-1', 'task-1', 'missing-work'), expectCode('external_work_not_found'));
    assert.equal(log.length, 0);
    assert.equal(await store.getCloudPull('missing-work'), null);
  }

  // seed a valid work for the remaining refusals
  const workId = 'w-preflight';
  const reg2 = makeRegister(workId);
  const s = stateFor(reg2);
  await seed(store, workId, s.body);

  // legacy grant (no protocol) → work-not-pullable, zero reads
  {
    const legacyId = 'w-legacy';
    const legacyGrant = makeGrant(legacyId, { protocol: undefined, enterpriseId: undefined, connection: undefined, allowedGitHubAccounts: undefined, disclosures: undefined, allowedExecutors: ['legacy-agent'] });
    await store.createGrantWithWork(legacyGrant, makeWork(legacyId, { grantId: legacyGrant.grantId }));
    const anchor = await store.recordPublication({ workId: legacyId, revision: 1, action: 'issue-create', bodyHash: sha256('legacy-body') });
    await store.transitionPublication(anchor.operationId, 'submitted');
    await store.transitionPublication(anchor.operationId, 'succeeded', { resultRef: { repositoryId: REPO, issueId: '7' } });
    const log: ReadLog[] = [];
    const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, log }));
    const out = await pull.pull('project-1', 'task-1', legacyId);
    assert.equal(out.status, 'failed');
    assert.equal((out as { reason?: string }).reason, 'work-not-pullable');
    assert.equal(log.length, 0, 'legacy work is refused before any read');
  }

  // not-published: authorized v2 work but no succeeded issue-create anchor
  {
    const npId = 'w-notpublished';
    await store.createGrantWithWork(makeGrant(npId), makeWork(npId));
    const log: ReadLog[] = [];
    const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, log }));
    const out = await pull.pull('project-1', 'task-1', npId);
    assert.equal((out as { reason?: string }).reason, 'not-published');
    assert.equal(log.length, 0);
  }

  // account_changed: binding accountId ≠ grant.connection.accountId
  {
    const log: ReadLog[] = [];
    const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, log }), { binding: { connectionId: 'connection-1', accountId: '999', repositories: [REPO] } });
    const out = await pull.pull('project-1', 'task-1', workId);
    assert.equal((out as { reason?: string }).reason, 'account_changed');
    assert.equal(log.length, 0, 'account mismatch is refused before any read');
  }

  // binding missing repository scope → account_changed, zero reads
  {
    const log: ReadLog[] = [];
    const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, log }), { binding: { connectionId: 'connection-1', accountId: PUBLISHER_ID, repositories: ['someone/else'] } });
    const out = await pull.pull('project-1', 'task-1', workId);
    assert.equal((out as { reason?: string }).reason, 'account_changed');
    assert.equal(log.length, 0);
  }

  // binding absent → account_changed, zero reads
  {
    const log: ReadLog[] = [];
    const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, log }), { binding: undefined });
    const out = await pull.pull('project-1', 'task-1', workId);
    assert.equal((out as { reason?: string }).reason, 'account_changed');
    assert.equal(log.length, 0);
  }
  void body;
});

test('PM: cancel intent and expired external grant do not revoke historical Task read permission', async t => {
  const { store } = await fixture(t);
  for (const workId of ['w-cancel', 'w-expired']) {
    const reg = makeRegister(workId), s = stateFor(reg);
    await seed(store, workId, s.body);
    if (workId === 'w-cancel') await store.cancelWork(workId, 'owner cancelled');
    const log: ReadLog[] = [];
    const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, log }), { now: () => T0 + 101 * HOUR });
    const out = await pull.pull('project-1', 'task-1', workId);
    assert.equal(out.status, 'succeeded');
    assert.ok(log.length > 0);
    assert.ok(log.every(item => !['create_issue', 'add_issue_comment'].includes(item.request.tool)));
  }
});

// —— item 5：Issue 正文/身份核对 ——

test('E05 item5: edited issue body (hash mismatch) fails closed as issue_body_changed', async t => {
  const { store } = await fixture(t);
  const workId = 'w-bodyhash';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  // issue body returned by the connector differs from the published anchor body
  const pull = makePull(store, fakeRead({ body: s.body + '\n被编辑', stateJson: s.stateJson }));
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal((out as { reason?: string }).reason, 'issue_body_changed');
});

test('E05 item5: pull request is refused as work-not-pullable', async t => {
  const { store } = await fixture(t);
  const workId = 'w-pr';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, issueOverride: { pull_request: { url: 'https://github.com/x/pull/1' } } }));
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal((out as { reason?: string }).reason, 'work-not-pullable');
});

test('E05 item5: issue author not the registered publisher fails closed as account_changed', async t => {
  const { store } = await fixture(t);
  const workId = 'w-author';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, issueOverride: { user: { id: 777, login: 'impostor' } } }));
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal((out as { reason?: string }).reason, 'account_changed');
});

// —— item 4：可信云端状态读取与证明 ——

test('E05 item4: default null receiver config yields an unproven snapshot (receiver-config-missing)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-unproven';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }), { receiverConfig: nullConfig });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.equal(snap.proofStatus, 'unproven');
  assert.equal(snap.proofReason, 'receiver-config-missing');
  assert.equal(snap.cloudStateCommit, TIP);
  assert.equal(snap.workId, workId);
});

test('E05 item4: a fully proven state verifies with a matching config and run relationship', async t => {
  const { store } = await fixture(t);
  const workId = 'w-verified';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.lastWriter = { runId: '55', eventId: 'issue_comment:1', workflowPath: '.github/workflows/optracall-work-receiver.yml', reviewedCodeSha: RUN_SHA, writerId: PLATFORM_WRITER, parentCommit: null, acceptedAt: iso(T0) };
  });
  await seed(store, workId, s.body);
  const config = platformConfig(REPO);
  // The writer identity is proven by the ACK comment's API author id (state claims writer 5001,
  // the ACK was authored by 5001); run.actor (4242, the commenter) is never used as the writer.
  const ackComments = [ackComment(7001, PUBLISHER_ID, { protocol: 'optracall-work/v2-ack', requestId: 'req-register', seq: 0, stateCommit: TIP, outcome: 'accepted', workId, revision: 1 })];
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, comments: ackComments }), { receiverConfig: async () => config });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.equal(snap.proofStatus, 'verified', JSON.stringify(snap));
  assert.equal(snap.cloudAcceptedAt, iso(T0));
});

test('E05 item4: missing receiver job seal stays unproven even with a real run (actor is not the writer)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-no-ack';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.lastWriter = { runId: '55', eventId: 'issue_comment:1', workflowPath: '.github/workflows/optracall-work-receiver.yml', reviewedCodeSha: RUN_SHA, writerId: PLATFORM_WRITER, parentCommit: null, acceptedAt: iso(T0) };
  });
  await seed(store, workId, s.body);
  const config = platformConfig(REPO);
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, comments: [], omitSeal: true }), { receiverConfig: async () => config });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.notEqual(snap.proofStatus, 'verified', 'the post-CAS job seal is mandatory');
  assert.ok(snap.proofReason);
});

test('E05 item4: an unrelated ACK cannot invalidate or impersonate independently signed platform evidence', async t => {
  const { store } = await fixture(t);
  const workId = 'w-ack-other';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.lastWriter = { runId: '55', eventId: 'issue_comment:1', workflowPath: '.github/workflows/optracall-work-receiver.yml', reviewedCodeSha: RUN_SHA, writerId: PLATFORM_WRITER, parentCommit: null, acceptedAt: iso(T0) };
  });
  await seed(store, workId, s.body);
  const config = platformConfig(REPO);
  const ackComments = [ackComment(7002, 7777, { protocol: 'optracall-work/v2-ack', requestId: 'req-register', seq: 0, stateCommit: TIP, outcome: 'accepted', workId, revision: 1 })];
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, comments: ackComments }), { receiverConfig: async () => config });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.equal(snap.proofStatus, 'verified', 'ACK author is neither the writer proof nor a veto');
});

test('E05 item4: untrusted writer keeps the snapshot unproven (never verified)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-untrusted';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.lastWriter = { runId: '55', eventId: 'issue_comment:1', workflowPath: '.github/workflows/optracall-work-receiver.yml', reviewedCodeSha: RUN_SHA, writerId: '666', parentCommit: null, acceptedAt: iso(T0) };
  });
  await seed(store, workId, s.body);
  const config = platformConfig(REPO);
  // An ACK authored by the trusted 5001 cannot make a state that claims writer 666 verify.
  const ackComments = [ackComment(7003, PUBLISHER_ID, { protocol: 'optracall-work/v2-ack', requestId: 'req-register', seq: 0, stateCommit: TIP, outcome: 'accepted', workId, revision: 1 })];
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, comments: ackComments }), { receiverConfig: async () => config });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.notEqual(snap.proofStatus, 'verified', 'an untrusted writer never verifies');
});

test('E05 item4: missing cloud state fails as cloud_state_missing without a snapshot', async t => {
  const { store } = await fixture(t);
  const workId = 'w-nostate';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  // no state branch → readRef returns null → readCloudStateBase yields state null
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, branches: { branches: [{ name: 'main', commit: { sha: TIP } }] } }));
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'failed');
  assert.equal((out as { reason?: string }).reason, 'cloud_state_missing');
  assert.equal((await store.getCloudPull(workId))?.lastSuccess, undefined);
});

test('E05 item4: an invalid cloud read shape fails closed (no guessing)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-shape';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, failCommit: true }));
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'failed');
  // get_commit rejection maps to connector_failed (a refused read, not a shape guess)
  assert.equal((out as { reason?: string }).reason, 'connector_failed');
});

// —— item 6：去重与保存 ——

test('E05 item6: repeated pull dedupes cloud events and never re-registers inbox facts', async t => {
  const { store } = await fixture(t);
  const workId = 'w-dedup';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.seq = 1;
    state.events.push({ seq: 1, commentId: 100, commentStatus: 'created', requestId: 'r1', requestHash: 'e'.repeat(64), action: 'claim', principal: PUBLISHER_ID, kind: 'request', outcome: 'accepted', acceptedAt: iso(T0), runId: '55', eventId: 'issue_comment:1' });
  });
  await seed(store, workId, s.body);
  const read = fakeRead({ body: s.body, stateJson: s.stateJson });
  const pull = makePull(store, read);
  const first = await pull.pull('project-1', 'task-1', workId);
  assert.equal(first.status, 'succeeded');
  const snap1 = (first as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.equal(snap1.counts.events, 1);
  assert.equal(snap1.counts.saved, 1);
  assert.equal(snap1.counts.duplicates, 0);
  assert.equal((await store.listInboxEvents('project-1', 'task-1')).filter(e => e.eventKey.startsWith(`cloud:${workId}:`)).length, 1);

  const second = await makePull(store, read).pull('project-1', 'task-1', workId);
  const snap2 = (second as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.equal(snap2.counts.saved, 0);
  assert.equal(snap2.counts.duplicates, 1);
  assert.equal((await store.listInboxEvents('project-1', 'task-1')).filter(e => e.eventKey.startsWith(`cloud:${workId}:`)).length, 1, 'inbox event is idempotent');
});

// —— item 7：失败/取消保旧快照 ——

test('E05 item7: a later failure keeps the old lastSuccess and only updates lastAttempt', async t => {
  const { store } = await fixture(t);
  const workId = 'w-keepold';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const ok = await makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }), { roundId: () => 'round-ok' }).pull('project-1', 'task-1', workId);
  assert.equal(ok.status, 'succeeded');
  const savedSnap = (await store.getCloudPull(workId))!.lastSuccess!;
  assert.equal(savedSnap.roundId, 'round-ok');

  // a subsequent failing round must not overwrite lastSuccess
  const bad = await makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, rejectWith: { tool: 'issue_read', code: 'service_request_failed' } }), { roundId: () => 'round-bad' }).pull('project-1', 'task-1', workId);
  assert.equal(bad.status, 'failed');
  const record = (await store.getCloudPull(workId))!;
  assert.equal(record.lastSuccess!.roundId, 'round-ok', 'old success snapshot is preserved');
  assert.equal(record.lastSuccess!.pulledAt, savedSnap.pulledAt, 'old success time is preserved');
  assert.equal(record.lastAttempt.roundId, 'round-bad');
  assert.equal(record.lastAttempt.status, 'failed');
});

// —— item 8：不重叠 + 迟到响应不覆盖 ——

test('E05 item8: concurrent pull of the same work is refused sync_in_progress (409)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-overlap';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  let release!: (r: HostReadResult) => void;
  const gate = new Promise<HostReadResult>(resolve => { release = resolve; });
  const slowRead = async (owner: Owner, request: HostReadRequest): Promise<HostReadResult> => {
    if (request.tool === 'issue_read' && request.method === 'get') return gate;
    return fakeRead({ body: s.body, stateJson: s.stateJson })(owner, request);
  };
  const pull = makePull(store, slowRead);
  const first = pull.pull('project-1', 'task-1', workId);
  // let the first pull reach the gate
  await new Promise(r => setTimeout(r, 5));
  await assert.rejects(pull.pull('project-1', 'task-1', workId), expectCode('sync_in_progress'));
  release({ outcome: 'succeeded', repositoryId: REPO, value: { structuredContent: { number: ISSUE_NUMBER, body: s.body, user: { id: Number(PUBLISHER_ID), login: PUBLISHER_LOGIN }, state: 'open' } } });
  const done = await first;
  assert.equal(done.status, 'succeeded');
});

test('E05 item8: a cancelled round that is superseded never overwrites the new round (late response discarded)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-late';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const ac = new AbortController();
  let releaseA!: (r: HostReadResult) => void;
  const gateA = new Promise<HostReadResult>(resolve => { releaseA = resolve; });
  let aHitGate = false;
  const readA = async (owner: Owner, request: HostReadRequest): Promise<HostReadResult> => {
    if (!aHitGate && request.tool === 'issue_read' && request.method === 'get') { aHitGate = true; return gateA; }
    return fakeRead({ body: s.body, stateJson: s.stateJson })(owner, request);
  };
  const pullA = makePull(store, readA, { roundId: () => 'round-A' });
  const firstA = pullA.pull('project-1', 'task-1', workId, { signal: ac.signal });
  await new Promise(r => setTimeout(r, 5));
  // cancel A, then start B which takes over and completes
  ac.abort();
  const pullB = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }), { roundId: () => 'round-B' });
  const outB = await pullB.pull('project-1', 'task-1', workId);
  assert.equal(outB.status, 'succeeded');
  // now release A's gated read; A must detect it is superseded and discard silently
  releaseA({ outcome: 'succeeded', repositoryId: REPO, value: { structuredContent: { number: ISSUE_NUMBER, body: s.body, user: { id: Number(PUBLISHER_ID), login: PUBLISHER_LOGIN }, state: 'open' } } });
  await firstA;
  const record = (await store.getCloudPull(workId))!;
  assert.equal(record.lastSuccess!.roundId, 'round-B', 'the late round-A response never overwrites round-B');
});

test('E05 item8: cancelling an in-flight (current) round records lastAttempt=cancelled without a snapshot', async t => {
  const { store } = await fixture(t);
  const workId = 'w-cancelled';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const ac = new AbortController();
  const read = async (owner: Owner, request: HostReadRequest): Promise<HostReadResult> => {
    if (request.tool === 'issue_read' && request.method === 'get') { ac.abort(); }
    return fakeRead({ body: s.body, stateJson: s.stateJson })(owner, request);
  };
  const pull = makePull(store, read);
  const out = await pull.pull('project-1', 'task-1', workId, { signal: ac.signal });
  assert.equal(out.status, 'cancelled');
  const record = (await store.getCloudPull(workId))!;
  assert.equal(record.lastAttempt.status, 'cancelled');
  assert.equal(record.lastSuccess, undefined, 'a cancelled round never fabricates a success snapshot');
});

// —— item 9：按时提交晚拉取不改判迟到 ——

test('E05 item9: a cloud-accepted on-time delivery pulled 5h later stays late=false with a separate pulledAt', async t => {
  const { store } = await fixture(t);
  const workId = 'w-late-pull';
  const reg = makeRegister(workId);
  const acceptedAt = iso(T0); // accepted on time within the lease
  const s = stateFor(reg, state => {
    state.seq = 1; state.phase = 'delivered';
    state.deliveries.push({ deliveryId: 'dl-1', revision: 1, claimId: 'cl-1', epoch: 1, principal: PUBLISHER_ID, requestId: 'rq-1', requestHash: 'f'.repeat(64), commentTextSha256: '1'.repeat(64), acceptedAt, commentCreatedAt: acceptedAt, inputCommentId: 200, files: [{ repo: REPO, commit: TIP, path: 'report.md', bytes: 10, sha256: '2'.repeat(64), mediaType: 'text/markdown' }] });
    state.receipts.push({ requestId: 'rq-1', requestHash: 'f'.repeat(64), action: 'deliver', principal: PUBLISHER_ID, outcome: 'accepted', seq: 1, deliveryId: 'dl-1', acceptedAt, commentCreatedAt: acceptedAt, inputCommentId: 200 });
  });
  await seed(store, workId, s.body);
  // local clock is 5 hours after the cloud acceptance
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }), { now: () => T0 + 5 * HOUR });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.equal(snap.deliveries.length, 1);
  assert.equal(snap.deliveries[0]!.late, false, 'a late LOCAL pull never re-judges the cloud-accepted on-time delivery as late');
  assert.equal(snap.deliveries[0]!.acceptedAt, acceptedAt, 'the cloud acceptedAt is copied verbatim');
  assert.equal(snap.pulledAt, iso(T0 + 5 * HOUR), 'the local pull time is recorded separately');
  assert.equal(snap.deliveries[0]!.files[0]!.logicalPath, 'report.md');
});

test('E05 item9: a cloud late-delivery stays late=true in the projection', async t => {
  const { store } = await fixture(t);
  const workId = 'w-cloud-late';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.seq = 1; state.phase = 'expired';
    state.history.push({ seq: 1, acceptedAt: iso(T0), kind: 'late-delivery', detail: { deliveryId: 'dl-late', commentCreatedAt: iso(T0 - HOUR), files: [{ repo: REPO, commit: TIP, path: 'late.md', bytes: 4, sha256: '3'.repeat(64), mediaType: 'text/markdown' }] } });
    state.receipts.push({ requestId: 'late-rq', requestHash: 'f'.repeat(64), action: 'deliver', principal: PUBLISHER_ID, outcome: 'late', seq: 1, deliveryId: 'dl-late', acceptedAt: iso(T0), commentCreatedAt: iso(T0 - HOUR), inputCommentId: 200 });
  });
  await seed(store, workId, s.body);
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }));
  const out = await pull.pull('project-1', 'task-1', workId);
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  const late = snap.deliveries.find(d => d.deliveryId === 'dl-late');
  assert.ok(late, 'the late delivery is projected');
  assert.equal(late!.late, true, 'a cloud late flag is preserved verbatim');
});

// —— item 10：账号/授权变化阻断 ——

test('E05 item10: an epoch/binding change mid-read fails as binding_changed with zero partial writes', async t => {
  const { store } = await fixture(t);
  const workId = 'w-bindingchanged';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.seq = 1;
    state.events.push({ seq: 1, commentId: 100, commentStatus: 'created', requestId: 'r1', requestHash: 'e'.repeat(64), action: 'claim', principal: PUBLISHER_ID, kind: 'request', outcome: 'accepted', acceptedAt: iso(T0), runId: '55', eventId: 'issue_comment:1' });
  });
  await seed(store, workId, s.body);
  // issue read succeeds, then the comment read is refused as a binding change
  const read = async (owner: Owner, request: HostReadRequest): Promise<HostReadResult> => {
    if (request.tool === 'issue_read' && request.method === 'get_comments') return { outcome: 'rejected', code: 'service_binding_changed', repositoryId: request.repositoryId };
    return fakeRead({ body: s.body, stateJson: s.stateJson })(owner, request);
  };
  const pull = makePull(store, read);
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'failed');
  assert.equal((out as { reason?: string }).reason, 'binding_changed');
  assert.equal((await store.listInboxEvents('project-1', 'task-1')).length, 0, 'zero partial writes on a binding change');
  assert.equal((await store.getCloudPull(workId))!.lastSuccess, undefined);
});

test('E05 item10: an account change detected before persistence refuses with account_changed', async t => {
  const { store } = await fixture(t);
  const workId = 'w-acct-flip';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  // first resolveBinding (preflight) OK, second (pre-persistence) returns a different account
  let n = 0;
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }), { binding: () => { n += 1; return n === 1 ? defaultBinding : { connectionId: 'connection-1', accountId: '888', repositories: [REPO] }; } });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'failed');
  assert.equal((out as { reason?: string }).reason, 'account_changed');
  assert.equal((await store.getCloudPull(workId))!.lastSuccess, undefined, 'no snapshot written when the account changed');
});

test('E05 item10: an account change at the pre-persistence check leaves zero partial writes (no inbox facts, UNKNOWN stays unknown)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-acct-flip-partial';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.seq = 1;
    state.events.push({ seq: 1, commentId: 1000, commentStatus: 'created', requestId: 'req-claim-1', requestHash: 'a'.repeat(64), action: 'claim', principal: PUBLISHER_ID, kind: 'request', acceptedAt: iso(T0), runId: '55', eventId: 'issue_comment:1', outcome: 'rejected', reason: 'not-yet-valid' });
  });
  await seed(store, workId, s.body);
  const commentBody = 'synthetic follow-up comment body';
  const stuck = await store.recordPublication({ workId, revision: 1, action: 'issue-comment', bodyHash: sha256(commentBody) });
  await store.transitionPublication(stuck.operationId, 'submitted');
  await store.transitionPublication(stuck.operationId, 'unknown', { expectedStatus: 'submitted' });
  const comments = [{ id: 500, body: commentBody, user: { id: Number(PUBLISHER_ID), login: PUBLISHER_LOGIN }, created_at: iso(T0), updated_at: iso(T0) }];
  let reconciled = 0;
  let n = 0;
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson, comments }), {
    binding: () => { n += 1; return n === 1 ? defaultBinding : { connectionId: 'connection-1', accountId: '888', repositories: [REPO] }; },
    reconcilePublication: async () => { reconciled += 1; return {}; },
  });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'failed');
  assert.equal((out as { reason?: string }).reason, 'account_changed');
  assert.equal((await store.getCloudPull(workId))!.lastSuccess, undefined, 'no snapshot');
  assert.equal((await store.listInboxEvents('project-1', 'task-1')).length, 0, 'no cloud event may be recorded under a changed account');
  assert.equal(reconciled, 0, 'UNKNOWN publications are not reconciled under a changed account');
  const publication = (await store.listPublications(workId)).find(item => item.operationId === stuck.operationId)!;
  assert.equal(publication.status, 'unknown', 'the publication stays UNKNOWN — never settled by a round whose account changed');
});

// —— item 11：UNKNOWN 只读核定，零出站写入 ——

test('E05 item11: unknown publications are reconciled read-only from this round data with zero writes', async t => {
  const { store } = await fixture(t);
  const workId = 'w-unknown';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  // add an UNKNOWN issue-comment publication whose body equals a comment we will read
  const commentBody = 'synthetic follow-up comment body';
  const stuck = await store.recordPublication({ workId, revision: 1, action: 'issue-comment', bodyHash: sha256(commentBody) });
  await store.transitionPublication(stuck.operationId, 'submitted');
  await store.transitionPublication(stuck.operationId, 'unknown', { expectedStatus: 'submitted' });
  const comments = [{ id: 500, body: commentBody, user: { id: Number(PUBLISHER_ID), login: PUBLISHER_LOGIN }, created_at: iso(T0), updated_at: iso(T0) }];
  const reconcileCalls: { operationId: string; author: string }[] = [];
  const writeTools: string[] = [];
  const log: ReadLog[] = [];
  const read = fakeRead({ body: s.body, stateJson: s.stateJson, comments, log, onRead: r => { if ((r.tool as string).includes('write') || (r.tool as string).includes('comment') && r.method === undefined) writeTools.push(r.tool); } });
  const pull = makePull(store, read, {
    reconcilePublication: async (input) => { reconcileCalls.push({ operationId: input.operationId, author: input.author }); const matches = await input.probe.search({ repositoryId: REPO, bodyHash: sha256(commentBody) }); assert.equal(matches.length, 1, 'the round-scoped probe finds the exact published comment'); return {}; },
  });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  assert.equal(reconcileCalls.length, 1, 'the unknown publication is reconciled exactly once');
  assert.equal(reconcileCalls[0]!.operationId, stuck.operationId);
  assert.equal(writeTools.length, 0, 'the pull performs zero outbound writes');
  for (const entry of log) assert.ok(['issue_read', 'github_evidence'].includes(entry.request.tool), `only read tools are used, saw ${entry.request.tool}`);
});

// —— item 12：拉取不调模型、不通知 ——

test('E05 item12: onDeliveryPulled is never called in E05 (deliveries stay pending, never preserved)', async t => {
  const { store } = await fixture(t);
  const workId = 'w-nonotify';
  const reg = makeRegister(workId);
  const s = stateFor(reg, state => {
    state.seq = 1; state.phase = 'delivered';
    state.deliveries.push({ deliveryId: 'dl-x', revision: 1, claimId: 'cl-x', epoch: 1, principal: PUBLISHER_ID, requestId: 'rq-x', requestHash: '9'.repeat(64), commentTextSha256: '1'.repeat(64), acceptedAt: iso(T0), commentCreatedAt: iso(T0), inputCommentId: 300, files: [] });
  });
  await seed(store, workId, s.body);
  let notified = 0;
  const pull = makePull(store, fakeRead({ body: s.body, stateJson: s.stateJson }), { onDeliveryPulled: async () => { notified += 1; } });
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  assert.equal(notified, 0, 'E05 never triggers the resume notification');
  // the local deliveries ledger has NO preserved cloud delivery (projection lives in the snapshot only)
  assert.equal((await store.listDeliveries(workId)).length, 0);
});

// —— item 2：请求有界（评论分页 ≤5 页×100） ——

test('E05 item2: comment pagination is bounded at 5 pages of 100', async t => {
  const { store } = await fixture(t);
  const workId = 'w-pages';
  const reg = makeRegister(workId);
  const s = stateFor(reg);
  await seed(store, workId, s.body);
  const fullPage = Array.from({ length: 100 }, (_v, i) => ({ id: 1000 + i, body: `c${i}`, user: { id: Number(PUBLISHER_ID), login: PUBLISHER_LOGIN }, created_at: iso(T0), updated_at: iso(T0) }));
  let commentPages = 0;
  const read = async (owner: Owner, request: HostReadRequest): Promise<HostReadResult> => {
    if (request.tool === 'issue_read' && request.method === 'get_comments') { commentPages += 1; return { outcome: 'succeeded', repositoryId: request.repositoryId, value: { structuredContent: fullPage } }; }
    return fakeRead({ body: s.body, stateJson: s.stateJson })(owner, request);
  };
  const pull = makePull(store, read);
  const out = await pull.pull('project-1', 'task-1', workId);
  assert.equal(out.status, 'succeeded');
  assert.equal(commentPages, 5, 'comment reads stop at the hard 5-page bound even when every page is full');
  const snap = (out as { snapshot: import('../src/host/external-work-types.ts').CloudPullSnapshot }).snapshot;
  assert.equal(snap.counts.comments, 500);
  assert.ok(snap.counts.requests > 0);
});


test('PM: a first pull of another work cannot bypass this instance’s already observed repository history', async t => {
  const { store } = await fixture(t);
  const a = stateFor(makeRegister('history-work-A'));
  const b = stateFor(makeRegister('history-work-B'), state => {
    state.seq = 1;
    state.events.push({ seq: 1, commentId: 100, commentStatus: 'created', requestId: 'r1', requestHash: 'e'.repeat(64), action: 'claim', principal: PUBLISHER_ID, kind: 'request', outcome: 'accepted', acceptedAt: iso(T0), runId: '55', eventId: 'issue_comment:1' });
  });
  await seed(store, 'history-work-A', a.body);
  await seed(store, 'history-work-B', b.body);
  const first = await makePull(store, fakeRead({ body: a.body, stateJson: a.stateJson, tip: 'a'.repeat(40) })).pull('project-1', 'task-1', 'history-work-A');
  assert.equal(first.status, 'succeeded');
  assert.equal(first.snapshot.proofStatus, 'verified');
  const other = await makePull(store, fakeRead({ body: b.body, stateJson: b.stateJson, tip: 'b'.repeat(40) })).pull('project-1', 'task-1', 'history-work-B');
  assert.equal(other.status, 'failed');
  assert.equal(other.reason, 'cloud_history_changed');
  assert.equal((await store.getCloudPull('history-work-B'))!.lastSuccess, undefined);
  assert.equal((await store.getCloudPull('history-work-A'))!.lastSuccess!.cloudTipCommit, 'a'.repeat(40));
  assert.deepEqual(await store.listInboxEvents('project-1', 'task-1'), [], 'the rejected fork imports no partial inbox fact');
});
