/**
 * Issue #155 v0.5 E04：原 Agent 窄工具的 publicationTemplate 合同。
 *
 * 覆盖：
 * - external_work_read 对 v2 工作返回当前修订的 publicationTemplate（含 bodySha256）；legacy 工作没有模板。
 * - 模板超过单次返回上限时按 workId+templateOffset 分块读取，拼接后与冻结模板逐字节一致。
 * - external_work_publish 对 v2 只接受与模板逐字节一致的 body；夹带内容 → 冲突且 transport 0 次。
 * - needs-supplement 复核沿同 work/Issue 发布修订模板；legacy 复核追加保持原文案。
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
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';
import type { ExternalAgentToolContext, ExternalAgentToolResult } from '../src/host/external-agent-port.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import type { ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';
import { renderExternalWorkIssue } from '../src/host/external-work-issue.ts';
import { parseOptraCallWorkV2Comment } from '../src/host/external-work-v2.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
let clock = T0;
const now = () => clock;
const expectCode = (code: string) => (error: unknown) => { assert.ok(error instanceof ExternalWorkError, `expected ExternalWorkError(${code}), got ${String(error)}`); assert.equal((error as ExternalWorkError).code, code); return true; };

function v2Grant(overrides: Partial<WorkGrant> = {}): WorkGrant {
  const text = '会员定义：连续 90 天内有购买行为的会员。';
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
    disclosures: [{ source: { authority: 'studio-source', id: 'metric-1', version: 'published-v1', hash: sha256('asset:metric-1') }, text, sha256: sha256(text) }],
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
    resourcePolicy: { maxWorks: 2, windowHours: 24 },
    autoResumeAllowed: true, createdAt: iso(T0),
  };
  return { grant, work: { workId: randomUUID(), projectId: 'project-1', taskId: 'task-1', revision: 1, summary: '旧协议摘要', deliveryCriteria: '旧协议标准', inputs: [], grantId: grant.grantId, grantVersion: 1, status: 'authorized' as const, createdAt: iso(T0), updatedAt: iso(T0) } };
}

async function fixture(t: { after(fn: () => Promise<void>): void }) {
  clock = T0;
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-port-v2-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  const calls: GithubDispatchRequest[] = [];
  const state = { issues: new Map<number, { title: string; body: string; comments: string[] }>(), nextIssue: 101 };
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
  const dispatch = new ExternalDispatch({ store, publisher: new ExternalPublisher({ store, transport, now }), profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>(), now, repositoryFact: async () => ({ visibility: 'private', checkedAt: iso(clock) }) });
  const port = createExternalAgentPort({ projectId: 'project-1', taskId: 'task-1', store, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {}, now });
  const context = (): ExternalAgentToolContext => ({ signal: new AbortController().signal, requestId: 'req-1', sessionId: 'sess-1', toolCallId: 'call-1', assertCurrent: () => {} });
  const payload = (result: ExternalAgentToolResult) => JSON.parse(result.content[0]!.text) as Record<string, any>;
  return { store, dispatch, port, context, payload, calls, state };
}

async function publishedDelivery(t: { after(fn: () => Promise<void>): void }) {
  const f = await fixture(t);
  const grant = v2Grant({ disclosures: [] }), work = v2Work(grant);
  await f.store.createGrantWithWork(grant, work);
  await f.port('publish', { workId: work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(grant, work, 1, 'issue-create') }, f.context());
  const { claim } = await f.store.recordClaim({ workId: work.workId, revision: 1, principal: '90210', leaseDeadline: iso(clock + HOUR) });
  const manifestHash = sha256('report-bytes');
  const { delivery } = await f.store.recordPreservedDelivery({ workId: work.workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: randomUUID(), manifestHash, preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: sha256('x'), bytes: 1 }], facts: { done: ['完成'], notDone: [], failed: [], unknown: [] } });
  return { ...f, grant, work, delivery };
}

for (const decision of ['accepted', 'rejected'] as const) test(`PM: ${decision} sends a real publisher control, not merely a local review`, async t => {
  const f = await publishedDelivery(t);
  await f.port('review', { workId: f.work.workId, deliveryId: f.delivery.deliveryId, decision, reason: '仅在本地保留的业务理由', deliveryHash: f.delivery.manifestHash }, f.context());
  assert.equal(f.calls.length, 2);
  const control = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: '90210', body: f.calls[1]!.body });
  assert.equal(control.action, 'review');
  assert.equal(control.decision, decision);
  assert.equal(control.deliveryId, f.delivery.deliveryId);
  assert.ok(!f.calls[1]!.body.includes('仅在本地保留的业务理由'));
});

test('PM: supplement cannot export undisclosed original material or advance revision before cloud confirmation', async t => {
  const f = await publishedDelivery(t);
  const secret = '未获准披露的企业原始资料 PRIVATE-SOURCE-717';
  await f.port('review', { workId: f.work.workId, deliveryId: f.delivery.deliveryId, decision: 'needs-supplement', reason: secret, deliveryHash: f.delivery.manifestHash }, f.context());
  assert.equal(f.calls.length, 2);
  assert.ok(!f.calls[1]!.body.includes(secret));
  const control = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: '90210', body: f.calls[1]!.body });
  assert.equal(control.action, 'supplement');
  assert.equal(control.revision, 1);
  assert.equal((await f.store.getWork(f.work.workId))!.revision, 1);
  assert.equal((await f.store.listReviews(f.work.workId))[0]!.reason, secret);
});

test('PM: cancel publishes a v2 control and remains pullable pending cloud confirmation', async t => {
  const f = await publishedDelivery(t);
  const result = await f.dispatch.cancelWork(f.work.workId, '本地取消原因，不可自动披露', { projectId: 'project-1', taskId: 'task-1' });
  assert.equal(f.calls.length, 2);
  assert.equal(parseOptraCallWorkV2Comment({ envelope: 'created', authorId: '90210', body: f.calls[1]!.body }).action, 'cancel');
  assert.equal(result.work.status, 'authorized');
  assert.equal(result.stopRequest.status, 'requested');
  assert.ok(!f.calls[1]!.body.includes('本地取消原因'));
});

test('E04: work-read exposes the frozen publicationTemplate for v2 works and nothing for legacy works', async t => {
  const { store, port, context, payload } = await fixture(t);
  const grant = v2Grant(), work = v2Work(grant);
  await store.createGrantWithWork(grant, work);
  const legacy = legacyPair();
  await store.createGrantWithWork(legacy.grant, legacy.work);
  const result = payload(await port('work-read', {}, context()));
  const v2Entry = result.works.find((item: { workId: string }) => item.workId === work.workId);
  const legacyEntry = result.works.find((item: { workId: string }) => item.workId === legacy.work.workId);
  assert.equal(v2Entry.publicationTemplate.action, 'issue-create');
  assert.equal(v2Entry.publicationTemplate.revision, 1);
  assert.equal(v2Entry.publicationTemplate.body, renderExternalWorkIssue(grant, work, 1, 'issue-create'));
  assert.equal(v2Entry.publicationTemplate.bodySha256, sha256(v2Entry.publicationTemplate.body));
  assert.equal(legacyEntry.publicationTemplate ?? null, null, 'legacy works keep the free-form contract and carry no template');
});

test('E04: an oversized template is readable in exact chunks through workId + templateOffset', async t => {
  const { store, port, context, payload } = await fixture(t);
  const huge = 'A'.repeat(64 * 1024); // the maximal single disclosure, above the single-envelope bound once rendered
  const grant = v2Grant({ disclosures: [{ source: { authority: 'studio-source', id: 'metric-1', version: 'published-v1', hash: sha256('asset:metric-1') }, text: huge, sha256: sha256(huge) }] });
  const work = v2Work(grant);
  await store.createGrantWithWork(grant, work);
  const full = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  assert.ok(full.length > 32_768, 'the fixture template really exceeds one envelope');
  // the summary read stays bounded and honestly reports the omitted body
  const summary = payload(await port('work-read', {}, context()));
  const entry = summary.works.find((item: { workId: string }) => item.workId === work.workId);
  assert.equal(entry.publicationTemplate.bodySha256, sha256(full));
  assert.equal(entry.publicationTemplate.body, undefined);
  assert.equal(entry.publicationTemplate.bodyOmitted, true);
  // chunked focused reads reassemble the exact frozen body
  let offset = 0, reassembled = '', guard = 0;
  for (;;) {
    const chunk = payload(await port('work-read', { workId: work.workId, ...(offset > 0 ? { templateOffset: offset } : {}) }, context()));
    const template = chunk.publicationTemplate;
    assert.equal(template.action, 'issue-create');
    assert.equal(template.bodySha256, sha256(full));
    assert.equal(template.bodyChars, full.length);
    assert.equal(template.offset, offset);
    assert.ok(template.body.length > 0);
    assert.ok(JSON.stringify(chunk).length <= 32_768, 'every chunk stays inside the SDK text bound');
    reassembled += template.body;
    if (template.nextOffset === null || template.nextOffset === undefined) break;
    offset = template.nextOffset;
    assert.ok(++guard < 100, 'the chunk loop terminates');
  }
  assert.equal(reassembled, full, 'the reassembled template is byte-identical to the frozen render');
  // misuse is refused
  await assert.rejects(port('work-read', { templateOffset: 10 }, context()), expectCode('external_agent_input_invalid'));
  await assert.rejects(port('work-read', { workId: 'missing-work' }, context()), expectCode('external_work_not_found'));
  await assert.rejects(port('work-read', { workId: work.workId, templateOffset: full.length }, context()), expectCode('external_agent_input_invalid'));
});

test('E04: port publish only accepts the byte-identical template; smuggled bodies stay zero-transport', async t => {
  const { store, port, context, payload, calls } = await fixture(t);
  const grant = v2Grant(), work = v2Work(grant);
  await store.createGrantWithWork(grant, work);
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  await assert.rejects(
    port('publish', { workId: work.workId, revision: 1, action: 'issue-create', body: `${template}\n额外来源 UNCONFIRMED http://localhost:3000/mcp` }, context()),
    expectCode('external_publication_disclosure_conflict'),
  );
  assert.equal(calls.length, 0);
  const receipt = payload(await port('publish', { workId: work.workId, revision: 1, action: 'issue-create', body: template }, context()));
  assert.equal(receipt.status, 'succeeded');
  assert.equal(receipt.dispatched, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.body, template);
});

test('E04: a v2 needs-supplement review appends a consumable control to the same Issue and waits for cloud confirmation', async t => {
  const { store, port, context, payload, calls, state } = await fixture(t);
  const grant = v2Grant(), work = v2Work(grant);
  await store.createGrantWithWork(grant, work);
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  await port('publish', { workId: work.workId, revision: 1, action: 'issue-create', body: template }, context());
  const issueNumber = Number((await store.listPublications(work.workId))[0]!.issueId);
  const { claim } = await store.recordClaim({ workId: work.workId, revision: 1, principal: '90210', leaseDeadline: iso(clock + HOUR) });
  const manifestHash = sha256('report-bytes');
  const { delivery } = await store.recordPreservedDelivery({ workId: work.workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: `k-${randomUUID()}`, manifestHash, preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: sha256('x'), bytes: 1 }], facts: { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南未核'] } });
  const review = payload(await port('review', { workId: work.workId, deliveryId: delivery.deliveryId, decision: 'needs-supplement', reason: '华南区口径未核，需要补充。', deliveryHash: manifestHash }, context()));
  assert.equal(review.promotion.promoted, false);
  assert.equal(review.promotion.revision, 1);
  assert.equal(review.promotion.append, 'published:succeeded');
  const work2 = (await store.getWork(work.workId))!;
  assert.equal(work2.revision, 1);
  const comment = state.issues.get(issueNumber)!.comments[0]!;
  const control = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: '90210', body: comment });
  assert.equal(control.action, 'supplement');
  assert.equal(control.deliveryId, delivery.deliveryId);
  assert.equal(control.revision, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[1]!.action, 'issue-comment');
  assert.equal(calls[1]!.issueNumber, issueNumber, 'the revision follows the same Issue');
  // work-read now reports nothing pending on the published revision
  const after = payload(await port('work-read', {}, context()));
  const entry = after.works.find((item: { workId: string }) => item.workId === work.workId);
  assert.equal(entry.publicationTemplate ?? null, null);
});

test('PM: only an exact verified cloud receipt advances a supplement, retaining the original Issue and delivery', async t => {
  const f = await publishedDelivery(t);
  await f.port('review', { workId: f.work.workId, deliveryId: f.delivery.deliveryId, decision: 'needs-supplement', reason: '请补齐已授权标准', deliveryHash: f.delivery.manifestHash }, f.context());
  const publication = (await f.store.listPublications(f.work.workId)).find(item => item.control)!;
  const receipt = { requestId: publication.control!.requestId, requestHash: publication.control!.requestHash, principal: '90210', outcome: 'accepted' as const, revision: 2 };
  const snapshot = { workId: f.work.workId, roundId: 'pull-1', startedAt: iso(T0), finishedAt: iso(T0), pulledAt: iso(T0), cloudStateCommit: 'a'.repeat(40), cloudSeq: 5, cloudAcceptedAt: iso(T0), phase: 'awaiting-claim', revision: 2, claim: null, proofStatus: 'verified' as const, deliveries: [], controlReceipts: [receipt], counts: { requests: 1, comments: 1, events: 1, saved: 1, duplicates: 0 } };
  const record = (value: typeof snapshot | (Omit<typeof snapshot, 'proofStatus'> & { proofStatus: 'unproven' })) => f.store.recordCloudPull({ workId: f.work.workId, attempt: { roundId: 'pull-1', status: 'succeeded', startedAt: iso(T0), finishedAt: iso(T0), requests: 1 }, snapshot: value });
  await record({ ...snapshot, proofStatus: 'unproven' });
  assert.equal((await f.store.getWork(f.work.workId))!.revision, 1);
  await record({ ...snapshot, controlReceipts: [{ ...receipt, requestHash: sha256('forged') }] });
  assert.equal((await f.store.getWork(f.work.workId))!.revision, 1);
  await record({ ...snapshot, controlReceipts: [{ ...receipt, principal: 'another-account' }] });
  assert.equal((await f.store.getWork(f.work.workId))!.revision, 1);
  await record(snapshot);
  assert.equal((await f.store.getWork(f.work.workId))!.revision, 2);
  await record(snapshot);
  assert.equal((await f.store.getWork(f.work.workId))!.revision, 2, 're-reading the same receipt cannot advance twice');
  assert.equal((await f.store.listDeliveries(f.work.workId)).length, 1);
  assert.equal(f.state.issues.size, 1);
});

test('E04: legacy needs-supplement keeps the original append text and legacy publish stays free-form', async t => {
  const { store, port, context, calls, state } = await fixture(t);
  const legacy = legacyPair();
  await store.createGrantWithWork(legacy.grant, legacy.work);
  await port('publish', { workId: legacy.work.workId, revision: 1, action: 'issue-create', body: '[OptraCall 外派工单] 旧协议自由正文' }, context());
  const issueNumber = Number((await store.listPublications(legacy.work.workId))[0]!.issueId);
  const { claim } = await store.recordClaim({ workId: legacy.work.workId, revision: 1, principal: 'principal-a', leaseDeadline: iso(clock + HOUR) });
  const manifestHash = sha256('legacy-report');
  const { delivery } = await store.recordPreservedDelivery({ workId: legacy.work.workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: `k-${randomUUID()}`, manifestHash, preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: sha256('x'), bytes: 1 }], facts: { done: ['完成'], notDone: [], failed: [], unknown: [] } });
  await port('review', { workId: legacy.work.workId, deliveryId: delivery.deliveryId, decision: 'needs-supplement', reason: '旧协议补充原因', deliveryHash: manifestHash }, context());
  const comments = state.issues.get(issueNumber)!.comments;
  assert.equal(comments.length, 1);
  assert.ok(comments[0]!.includes('补充要求：旧协议补充原因'), 'the legacy append text is unchanged');
  assert.ok(comments[0]!.includes('旧交付保留可回看'));
  assert.ok(!comments[0]!.includes('optracall-work/v2'), 'legacy bodies carry no v2 machine section');
  assert.equal(calls.length, 2);
});
