/**
 * Issue #155 v0.5 E04：v2 发布的冻结合同（authorization-publish-design §4/§6.3–6.4）。
 *
 * 覆盖：
 * - external_work_publish 的 v2 body 必须与 renderExternalWorkIssue 模板逐字节一致；
 *   夹带额外来源/localhost MCP/原库路径 → external_publication_disclosure_conflict 且 transport 0 次、零台账预留。
 * - 首次 issue-create 与 supplement issue-comment 继续沿原 ExternalPublisher 的持久预留、单次出站、
 *   UNKNOWN 只读核定、同文幂等/异文冲突；修订沿同一 Issue，旧失败保留。
 * - legacy（无 protocol）工作保持原自由正文规则。
 * - deriveExternalWorkSupplement / externalWorkPublicationTemplate 从台账确定性推导当前修订模板。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import type { GithubDispatchRequest, GithubDispatchResult } from '../src/host/external-publish.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import type { ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';
import { renderExternalWorkIssue, deriveExternalWorkSupplement, externalWorkPublicationTemplate } from '../src/host/external-work-issue.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
let clock = T0;
const now = () => clock;
const DISCLOSURE_TEXT = '会员定义：连续 90 天内有购买行为的会员。';
const expectCode = (code: string) => (error: unknown) => { assert.ok(error instanceof ExternalWorkError, `expected ExternalWorkError(${code}), got ${String(error)}`); assert.equal((error as ExternalWorkError).code, code); return true; };

function v2Grant(overrides: Partial<WorkGrant> = {}): WorkGrant {
  return {
    grantId: randomUUID(), grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: ['90210'],
    repository: { stableId: 'example-org/private-work', visibility: 'private' },
    assetRefs: [], enterprise: '合成企业甲',
    validFrom: iso(T0), validUntil: iso(T0 + 48 * HOUR),
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
    autoResumeAllowed: true, createdAt: iso(T0),
    protocol: 'optracall-work/v2', enterpriseId: 'ent-uuid-1',
    connection: { stableId: 'conn-uuid-1', accountId: '90210' },
    allowedGitHubAccounts: ['90210'],
    disclosures: [{ source: { authority: 'studio-source', id: 'metric-1', version: 'published-v1', hash: sha256('asset:metric-1') }, text: DISCLOSURE_TEXT, sha256: sha256(DISCLOSURE_TEXT) }],
    ...overrides,
  } as WorkGrant;
}
function v2Work(grant: WorkGrant, overrides: Partial<ExternalWork> = {}): ExternalWork {
  return {
    workId: randomUUID(), projectId: 'project-1', taskId: 'task-1', revision: 1,
    summary: '合成工作摘要', deliveryCriteria: '合成验收标准', inputs: [],
    grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: iso(T0), updatedAt: iso(T0),
    ...overrides,
  };
}
function legacyPair() {
  const grant = {
    grantId: randomUUID(), grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '旧协议目标', scope: '旧协议片段', forbidden: '', allowedExecutors: ['principal-a'],
    repository: { stableId: 'example-org/private-work', visibility: 'private' as const },
    assetRefs: [], enterprise: '合成企业甲',
    validFrom: iso(T0), validUntil: iso(T0 + 48 * HOUR),
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
    autoResumeAllowed: true, createdAt: iso(T0),
  };
  return { grant, work: { workId: randomUUID(), projectId: 'project-1', taskId: 'task-1', revision: 1, summary: '旧协议摘要', deliveryCriteria: '旧协议标准', inputs: [], grantId: grant.grantId, grantVersion: 1, status: 'authorized' as const, createdAt: iso(T0), updatedAt: iso(T0) } };
}

type SyntheticGithub = { issues: Map<number, { title: string; body: string; comments: string[] }>; nextIssue: number };
function githubTransport(state: SyntheticGithub = { issues: new Map(), nextIssue: 101 }) {
  const calls: GithubDispatchRequest[] = [];
  const transport = {
    dispatch: async (request: GithubDispatchRequest): Promise<GithubDispatchResult> => {
      calls.push(structuredClone(request));
      if (request.action === 'issue-create') {
        const number = state.nextIssue++;
        state.issues.set(number, { title: request.title ?? '', body: request.body, comments: [] });
        return { outcome: 'succeeded', repositoryId: request.repositoryId, issueNumber: number };
      }
      const issue = state.issues.get(request.issueNumber!);
      if (!issue) return { outcome: 'rejected', repositoryId: request.repositoryId };
      issue.comments.push(request.body);
      return { outcome: 'succeeded', repositoryId: request.repositoryId, issueNumber: request.issueNumber };
    },
  };
  return { calls, transport, state };
}

async function fixture(t: { after(fn: () => Promise<void>): void }) {
  clock = T0;
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-publish-v2-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  const grant = v2Grant(), work = v2Work(grant);
  await store.createGrantWithWork(grant, work);
  const legacy = legacyPair();
  await store.createGrantWithWork(legacy.grant, legacy.work);
  const github = githubTransport();
  const publisher = new ExternalPublisher({ store, transport: github.transport, now });
  return { store, grant, work, legacy, github, publisher };
}

test('E04: a v2 publish accepts only the byte-identical frozen template and dispatches exactly once', async t => {
  const { store, grant, work, github, publisher } = await fixture(t);
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const first = await publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: template });
  assert.equal(first.dispatched, true);
  assert.equal(first.attempt.status, 'succeeded');
  assert.equal(github.calls.length, 1);
  assert.equal(github.calls[0]!.body, template, 'the exact frozen template leaves the Host verbatim');
  assert.equal(github.state.issues.get(101)!.body, template);
  // same body again → the original attempt, zero transport
  const repeated = await publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: template });
  assert.equal(repeated.dispatched, false);
  assert.equal(repeated.attempt.operationId, first.attempt.operationId);
  assert.equal(github.calls.length, 1);
  assert.equal((await store.listPublications(work.workId)).length, 1);
});

test('E04: a smuggled v2 body (extra source / localhost MCP / internal path) is a disclosure conflict with zero transport and zero reservation', async t => {
  const { store, grant, work, github, publisher } = await fixture(t);
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const smuggled = [
    template,
    '## 额外来源（未确认）',
    'UNCONFIRMED_EXTRA_SOURCE 门店经营明细',
    '本地 MCP 入口：http://localhost:3000/mcp',
    '原库地址：/Users/someone/OptraCall/data/010_draw',
  ].join('\n');
  await assert.rejects(publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: smuggled }), expectCode('external_publication_disclosure_conflict'));
  // even a single appended character breaks the byte-equality contract
  await assert.rejects(publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: `${template}\n` }), expectCode('external_publication_disclosure_conflict'));
  await assert.rejects(publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: template.replace('合成外派目标', '扩大的外派目标') }), expectCode('external_publication_disclosure_conflict'));
  assert.equal(github.calls.length, 0, 'zero outbound for a refused body');
  assert.deepEqual(await store.listPublications(work.workId), [], 'a refused body reserves no publication identity');
});

test('E04: an oversized v2 template is refused before publication, and a v2 issue-comment without a supplement review has no template', async t => {
  const { store, github, publisher } = await fixture(t);
  const huge = 'A'.repeat(64 * 1024);
  const bigGrant = v2Grant({
    disclosures: ['m1', 'm2', 'm3', 'm4'].map(id => ({ source: { authority: 'studio-source', id, version: 'published-v1', hash: sha256(`asset:${id}`) }, text: huge, sha256: sha256(huge) })),
  });
  const bigWork = v2Work(bigGrant);
  await store.createGrantWithWork(bigGrant, bigWork);
  await assert.rejects(publisher.publish({ workId: bigWork.workId, revision: 1, action: 'issue-create', body: huge }), expectCode('external_publication_invalid'));
  assert.equal(github.calls.length, 0);
  // issue-comment before any supplement review: no frozen revision body exists → conflict, zero transport
  const grant = v2Grant(), work = v2Work(grant);
  await store.createGrantWithWork(grant, work);
  await publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(grant, work, 1, 'issue-create') });
  await assert.rejects(publisher.publish({ workId: work.workId, revision: 1, action: 'issue-comment', body: '任意跟进评论' }), expectCode('external_publication_disclosure_conflict'));
  const callsAfter = github.calls.length;
  assert.equal(callsAfter, 1, 'only the legitimate create was dispatched');
});

test('PM: publisher controls reuse the same Issue; a local revision template cannot export a private review reason', async t => {
  const { store, grant, work, github, publisher } = await fixture(t);
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const created = await publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: template });
  const issueNumber = Number(created.attempt.issueId);
  const { claim } = await store.recordClaim({ workId: work.workId, revision: 1, principal: '90210', leaseDeadline: iso(clock + HOUR) });
  const manifestHash = sha256('report-bytes');
  const { delivery } = await store.recordPreservedDelivery({ workId: work.workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: `k-${randomUUID()}`, manifestHash, preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: sha256('x'), bytes: 1 }], facts: { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南未核'] } });
  const review = await store.recordReview({ workId: work.workId, deliveryId: delivery.deliveryId, decision: 'needs-supplement', reason: '未获披露的原资料 PRIVATE-001', deliveryHash: manifestHash });
  const context = await deriveExternalWorkSupplement(store, work.workId, 2);
  const unsafe = renderExternalWorkIssue(grant, { ...work, revision: 2 }, 2, 'issue-comment', context!);
  await assert.rejects(publisher.publish({ workId: work.workId, revision: 1, action: 'issue-comment', body: unsafe }), expectCode('external_publication_disclosure_conflict'));
  const result = await publisher.control({ workId: work.workId, reviewId: review.reviewId });
  assert.equal(result.attempt.status, 'succeeded');
  assert.equal(result.attempt.issueId, String(issueNumber));
  assert.ok(!github.state.issues.get(issueNumber)!.comments[0]!.includes(review.reason));
  assert.equal(github.state.issues.get(issueNumber)!.body, template);
  assert.equal(github.state.nextIssue, 102);
  assert.equal((await store.getWork(work.workId))!.revision, 1);
  assert.equal((await store.listReviews(work.workId)).length, 1);
  assert.equal((await store.listDeliveries(work.workId)).length, 1);
  assert.equal(await externalWorkPublicationTemplate(store, grant, work), null);
  const replay = await publisher.control({ workId: work.workId, reviewId: review.reviewId });
  assert.equal(replay.dispatched, false);
  assert.equal(github.state.issues.get(issueNumber)!.comments.length, 1);
});

test('PM: a known rejected control can retry once per explicit request; UNKNOWN and successful controls never resend', async t => {
  const { store, grant, work, publisher } = await fixture(t);
  await publisher.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(grant, work, 1, 'issue-create') });
  let calls = 0;
  const retrying = new ExternalPublisher({ store, transport: { dispatch: async request => {
    calls++;
    return calls === 1 ? { outcome: 'rejected' } : { outcome: 'unknown', repositoryId: request.repositoryId };
  } } });
  const first = await retrying.control({ workId: work.workId });
  assert.equal(first.attempt.status, 'rejected');
  const second = await retrying.control({ workId: work.workId });
  assert.equal(second.attempt.status, 'unknown');
  assert.equal(second.attempt.control!.retryOf, first.attempt.operationId);
  assert.notEqual(second.attempt.control!.requestId, first.attempt.control!.requestId);
  assert.equal(second.attempt.control!.intentId, first.attempt.control!.intentId);
  const repeated = await Promise.all([retrying.control({ workId: work.workId }), retrying.control({ workId: work.workId })]);
  assert.ok(repeated.every(result => !result.dispatched && result.attempt.operationId === second.attempt.operationId));
  assert.equal(calls, 2);
  assert.equal((await store.listPublications(work.workId)).filter(item => item.control).length, 2);
});

test('E04: a lost v2 response stays UNKNOWN, is never blindly re-sent and only a read-only probe settles it', async t => {
  clock = T0;
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-publish-v2-unknown-'));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  const grant = v2Grant(), work = v2Work(grant);
  await store.createGrantWithWork(grant, work);
  const calls: GithubDispatchRequest[] = [];
  const failing = new ExternalPublisher({ store, now, transport: { dispatch: async request => { calls.push(request); throw new Error('response lost in transit'); } } });
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const attempt = await failing.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: template });
  assert.equal(attempt.attempt.status, 'unknown');
  assert.equal(attempt.dispatched, true);
  // restart: a fresh publisher over the same ledger never re-dispatches the UNKNOWN identity
  const evidence = [{ repositoryId: 'example-org/private-work', bodyHash: sha256(template), author: 'fixture-account', issueId: '101' }];
  const restarted = new ExternalPublisher({ store, now, transport: { dispatch: async request => { calls.push(request); return { outcome: 'succeeded', repositoryId: request.repositoryId, issueNumber: 101 }; } }, probe: { search: async () => evidence } });
  const repeated = await restarted.publish({ workId: work.workId, revision: 1, action: 'issue-create', body: template });
  assert.equal(repeated.dispatched, false);
  assert.equal(repeated.attempt.status, 'unknown');
  assert.equal(calls.length, 1, 'the UNKNOWN publication is never blindly re-sent');
  const settled = await restarted.reconcile({ operationId: attempt.attempt.operationId, author: 'fixture-account' });
  assert.equal(settled.status, 'succeeded');
  assert.equal(settled.issueId, '101');
  assert.equal(calls.length, 1, 'reconciliation is read-only');
  await rm(root, { recursive: true, force: true });
});

test('E04: legacy works without a protocol keep the original free-form body contract', async t => {
  const { store, legacy, github, publisher } = await fixture(t);
  const body = '[OptraCall 外派工单] 目标：核对会员字段映射的业务口径';
  const first = await publisher.publish({ workId: legacy.work.workId, revision: 1, action: 'issue-create', body });
  assert.equal(first.attempt.status, 'succeeded');
  assert.equal(github.calls[0]!.body, body);
  // a different legacy body under the same identity keeps the original conflict semantics
  await assert.rejects(publisher.publish({ workId: legacy.work.workId, revision: 1, action: 'issue-create', body: `${body}\n第二版` }), expectCode('external_publication_conflict'));
  assert.equal(github.calls.length, 1);
  assert.equal((await store.listPublications(legacy.work.workId)).length, 1, 'the conflicting body is refused before any dispatch and never replaces the reserved identity');
});
