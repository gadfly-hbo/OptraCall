import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalPublisher, type GithubDispatchRequest, type GithubDispatchResult } from '../src/host/external-publish.ts';
import { createExternalAgentPort, type ExternalAgentAction, type ExternalAgentPort, type ExternalAgentToolContext } from '../src/host/external-agent-port.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const HOUR = 3_600_000;
const OWNER = { projectId: 'agent-port-project', taskId: 'agent-port-task' };
const FOREIGN = { projectId: 'other-project', taskId: 'other-task' };

type TransportCall = { request: GithubDispatchRequest; result: GithubDispatchResult };

function fakeTransport(reply: (request: GithubDispatchRequest) => GithubDispatchResult = () => ({ outcome: 'succeeded', repositoryId: 'owner/repo', issueNumber: 101, serviceRef: 'https://github.com/owner/repo/issues/101' })) {
  const calls: TransportCall[] = [];
  return { calls, transport: { dispatch: async (request: GithubDispatchRequest) => { const result = reply(request); calls.push({ request, result }); return result; } } };
}

function buildDispatch(store: ExternalWorkStore, options: { profileAllowed?: boolean; reply?: (request: GithubDispatchRequest) => GithubDispatchResult } = {}) {
  const { calls, transport } = fakeTransport(options.reply);
  const publisher = new ExternalPublisher({ store, transport });
  const dispatch = new ExternalDispatch({ store, publisher, profiles: () => ({ externalDispatchAllowed: options.profileAllowed !== false }), qualifyAssets: () => new Set<string>() });
  return { dispatch, calls };
}

async function fixture(t: { after(fn: () => Promise<void>): void }, options: { profileAllowed?: boolean; binding?: boolean } = {}) {
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'optracall-agent-port-'));
  const store = new ExternalWorkStore({ dataRoot });
  await store.init();
  const built = buildDispatch(store, options);
  let ownerWritable = true;
  const assertOwner = async (writable: boolean) => { if (writable && !ownerWritable) throw new ExternalWorkError('task_archived', 409); };
  const port = createExternalAgentPort({ projectId: OWNER.projectId, taskId: OWNER.taskId, store, dispatch: built.dispatch, publicationBindingAvailable: async () => options.binding !== false, assertOwner }) as ExternalAgentPort;
  const foreignPort = createExternalAgentPort({ projectId: FOREIGN.projectId, taskId: FOREIGN.taskId, store, dispatch: built.dispatch, publicationBindingAvailable: async () => options.binding !== false, assertOwner }) as ExternalAgentPort;
  t.after(async () => { await rm(dataRoot, { recursive: true, force: true }); });
  return { store, port, foreignPort, calls: built.calls, setOwnerWritable(value: boolean) { ownerWritable = value; } };
}

async function seedWork(store: ExternalWorkStore, owner: { projectId: string; taskId: string }, overrides: { validUntilOffsetMs?: number; validFromOffsetMs?: number; status?: 'authorized' | 'cancelled' } = {}) {
  const grantId = randomUUID(), workId = randomUUID();
  const now = Date.now(), stamp = new Date(now + (overrides.validFromOffsetMs ?? 0)).toISOString();
  await store.createGrantWithWork({
    grantId, grantVersion: 1, projectId: owner.projectId, taskId: owner.taskId,
    goal: '整理季度销售汇总并核对缺口', scope: '按原任务验收条件整理汇总', forbidden: '不得读取010原始数据',
    allowedExecutors: ['executor-a'], repository: { stableId: 'owner/repo', visibility: 'private' },
    assetRefs: [{ authority: 'studio-source', id: 'asset-1', version: 'v3', hash: sha('asset-1') }],
    enterprise: 'ent-1', validFrom: stamp, validUntil: new Date(now + (overrides.validUntilOffsetMs ?? 24 * HOUR)).toISOString(),
    resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: true, createdAt: stamp,
  }, {
    workId, projectId: owner.projectId, taskId: owner.taskId, revision: 1,
    summary: '整理季度销售汇总', deliveryCriteria: '覆盖全部四区数据并列出未核事项',
    inputs: [], grantId, grantVersion: 1, status: overrides.status ?? 'authorized', createdAt: stamp, updatedAt: stamp,
  });
  return { grantId, workId };
}

async function seedDelivery(store: ExternalWorkStore, owner: { projectId: string; taskId: string }, workId: string) {
  const now = Date.now();
  const attempt = await store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha('issue-body') });
  await store.transitionPublication(attempt.operationId, 'submitted');
  await store.transitionPublication(attempt.operationId, 'succeeded', { resultRef: { repositoryId: 'owner/repo', issueId: '11' } });
  const { claim } = await store.recordClaim({ workId, revision: 1, principal: 'executor-a', leaseDeadline: new Date(now + HOUR).toISOString() });
  const manifestHash = sha('delivery-manifest');
  const { delivery } = await store.recordPreservedDelivery({
    workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch,
    idempotencyKey: `deliver-${randomUUID()}`, manifestHash, preservation: 'preserved',
    storage: [{ logicalPath: 'report.md', relativePath: 'd/private/report.md', sha256: sha('report-bytes'), bytes: 12 }],
    assetsUsed: [{ authority: 'studio-source', id: 'asset-1', version: 'v3', hash: sha('asset-1') }],
    facts: { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南口径未核'] },
  });
  await store.recordInboxEvent({ eventKey: `evt-${randomUUID()}`, projectId: owner.projectId, taskId: owner.taskId, workId, deliveryId: delivery.deliveryId });
  return { claim, delivery, manifestHash };
}

function agentContext(overrides: Partial<ExternalAgentToolContext> = {}): ExternalAgentToolContext {
  return { signal: new AbortController().signal, requestId: 'request-1', sessionId: 'session-1', toolCallId: 'call-1', assertCurrent() {}, ...overrides };
}

async function callPort(port: ExternalAgentPort, action: ExternalAgentAction, input: Record<string, unknown>, context = agentContext()) {
  try { return { result: await port(action, input, context), portError: undefined as unknown as ExternalWorkError }; }
  catch (error) { return { result: undefined, portError: error as ExternalWorkError }; }
}

test('R-W1/AB03: external_work_read returns only the current task works with the grant snapshot, never a foreign task ledger', async t => {
  const f = await fixture(t);
  const owned = await seedWork(f.store, OWNER);
  const foreign = await seedWork(f.store, FOREIGN);
  const { portError, result } = await callPort(f.port, 'work-read', {});
  assert.equal(portError, undefined, `the port call must succeed: ${portError?.code}`);
  assert.ok(result);
  const text = result.content[0]!.text;
  assert.ok(text.includes(owned.workId), 'the current task work must be readable');
  assert.ok(!text.includes(foreign.workId), 'a foreign task work never leaks into the read');
  const value = JSON.parse(text) as { works: { workId: string; grant?: { goal?: string; validUntil?: string } }[] };
  assert.equal(value.works.length, 1);
  assert.equal(value.works[0]!.grant?.goal, '整理季度销售汇总并核对缺口', 'the grant snapshot stays readable for follow-up judgement');
  const foreignResult = await callPort(f.foreignPort, 'work-read', {});
  assert.ok(!foreignResult.result?.content[0].text.includes(owned.workId), 'the foreign owner port cannot read this task work');
});

test('R-W1/AB03: external_work_publish through the port really produces a succeeded publication, not an authorized stop', async t => {
  const f = await fixture(t);
  const { workId } = await seedWork(f.store, OWNER);
  const body = '外派工单正文：目标、范围、验收条件与交付方式。';
  const { portError, result } = await callPort(f.port, 'publish', { workId, revision: 1, action: 'issue-create', body });
  assert.equal(portError, undefined, `the publish must not fail: ${portError?.code}`);
  assert.equal(result?.details.attemptStatus, 'succeeded', 'the original Agent reaches a real publication receipt');
  assert.equal(f.calls.length, 1, 'exactly one outbound dispatch happened');
  assert.equal(f.calls[0]!.request.bodyHash, sha(body));
  assert.equal(f.calls[0]!.request.repositoryId, 'owner/repo');
  const publications = await f.store.listPublications(workId);
  assert.equal(publications.length, 1);
  assert.equal(publications[0]!.status, 'succeeded');
  assert.equal(publications[0]!.issueId, '101');
  const replay = await callPort(f.port, 'publish', { workId, revision: 1, action: 'issue-create', body });
  assert.equal(replay.portError, undefined);
  assert.equal(f.calls.length, 1, 'an identical repeat never re-dispatches');
});

test('R-W1/AB03: publish cross-checks owner, revision, binding, cancellation, grant window, internal choice, profile and write permission before any outbound call', async t => {
  const f = await fixture(t);
  const owned = await seedWork(f.store, OWNER);
  const foreign = await seedWork(f.store, FOREIGN);
  const base = { revision: 1, action: 'issue-create' as const, body: '正文' };

  const wrongOwner = await callPort(f.foreignPort, 'publish', { ...base, workId: owned.workId });
  assert.equal(wrongOwner.portError?.code, 'external_work_not_found', 'a work of another task is invisible from this port');
  const ownForeignWork = await callPort(f.port, 'publish', { ...base, workId: foreign.workId });
  assert.equal(ownForeignWork.portError?.code, 'external_work_not_found');
  const staleRevision = await callPort(f.port, 'publish', { ...base, workId: owned.workId, revision: 2 });
  assert.equal(staleRevision.portError?.code, 'external_publish_revision_stale');
  assert.equal(f.calls.length, 0, 'refusals leave zero outbound calls');
  assert.equal((await f.store.listPublications(owned.workId)).length, 0, 'a refused publish reserves no ledger identity');

  await f.store.recordInternalChoice(OWNER);
  const internal = await callPort(f.port, 'publish', { ...base, workId: owned.workId });
  assert.equal(internal.portError?.code, 'external_internal_choice', 'an internal choice stops the external dispatch path');
  assert.equal(f.calls.length, 0);

  const cancelled = await seedWork(f.store, FOREIGN, { status: 'cancelled' });
  const cancelledPortCall = await callPort(f.foreignPort, 'publish', { ...base, workId: cancelled.workId });
  assert.equal(cancelledPortCall.portError?.code, 'external_work_cancelled', 'a cancelled work is never dispatched');
  assert.equal(f.calls.length, 0);

  const expiredOwner = { projectId: 'exp-p', taskId: 'exp-t' };
  const expired = await seedWork(f.store, expiredOwner, { validFromOffsetMs: -25 * HOUR, validUntilOffsetMs: -HOUR });
  const expiredBuilt = buildDispatch(f.store);
  const expiredPort = createExternalAgentPort({ projectId: expiredOwner.projectId, taskId: expiredOwner.taskId, store: f.store, dispatch: expiredBuilt.dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {} }) as ExternalAgentPort;
  const expiredCall = await callPort(expiredPort, 'publish', { ...base, workId: expired.workId });
  assert.equal(expiredCall.portError?.code, 'external_grant_not_valid', 'an expired grant refuses publish before outbound');
  assert.equal(expiredBuilt.calls.length, 0);

  const forbiddenBuilt = buildDispatch(f.store, { profileAllowed: false });
  const restricted = await seedWork(f.store, { projectId: 'forbid-p', taskId: 'forbid-t' });
  const restrictedPort = createExternalAgentPort({ projectId: 'forbid-p', taskId: 'forbid-t', store: f.store, dispatch: forbiddenBuilt.dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {} }) as ExternalAgentPort;
  const restrictedCall = await callPort(restrictedPort, 'publish', { ...base, workId: restricted.workId });
  assert.equal(restrictedCall.portError?.code, 'external_profile_forbidden', 'a restricted profile never reaches the outbound transport');
  assert.equal(forbiddenBuilt.calls.length, 0);

  const bindingOwner = { projectId: 'bind-p', taskId: 'bind-t' };
  const bound = await seedWork(f.store, bindingOwner);
  const bindingBuilt = buildDispatch(f.store);
  const unboundPort = createExternalAgentPort({ projectId: bindingOwner.projectId, taskId: bindingOwner.taskId, store: f.store, dispatch: bindingBuilt.dispatch, publicationBindingAvailable: async () => false, assertOwner: async () => {} }) as ExternalAgentPort;
  const unboundCall = await callPort(unboundPort, 'publish', { ...base, workId: bound.workId });
  assert.equal(unboundCall.portError?.code, 'external_publish_binding_missing', 'without a verified GitHub binding the publish identity is not poisoned by a doomed attempt');
  assert.equal(bindingBuilt.calls.length, 0);
  assert.equal((await f.store.listPublications(bound.workId)).length, 0);

  f.setOwnerWritable(false);
  const notWritable = await callPort(f.port, 'publish', { ...base, workId: owned.workId });
  assert.equal(notWritable.portError?.code, 'task_archived', 'a read-only owner cannot publish');
  f.setOwnerWritable(true);
});

test('R-W1/AB12: external_delivery_read returns preserved manifest, facts and actual asset refs for own deliveries only', async t => {
  const f = await fixture(t);
  const { workId } = await seedWork(f.store, OWNER);
  const { delivery, manifestHash } = await seedDelivery(f.store, OWNER, workId);
  const { portError, result } = await callPort(f.port, 'delivery-read', { deliveryId: delivery.deliveryId });
  assert.equal(portError, undefined, `delivery read must succeed: ${portError?.code}`);
  const text = result!.content[0]!.text;
  assert.ok(text.includes(manifestHash), 'the exact manifest hash is returned');
  assert.ok(text.includes('report.md') && text.includes(sha('report-bytes')), 'preserved storage entries are readable');
  assert.ok(!text.includes('d/private/report.md'), 'the internal storage path never crosses the port');
  assert.ok(text.includes('华南口径未核'), 'delivery facts arrive intact');
  assert.ok(text.includes('asset-1'), 'the actually used asset refs are readable');
  const foreign = await callPort(f.foreignPort, 'delivery-read', { deliveryId: delivery.deliveryId });
  assert.equal(foreign.portError?.code, 'external_delivery_not_found', 'another owner cannot read this delivery');
});

test('R-W1/AB12: external_delivery_review is the production caller of recordReview with accept/reject and the exact hash', async t => {
  const f = await fixture(t);
  const { workId } = await seedWork(f.store, OWNER);
  const { delivery, manifestHash } = await seedDelivery(f.store, OWNER, workId);
  assert.equal((await f.store.listReviews(workId)).length, 0);
  const wrongHash = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'accepted', reason: '口径已核对。', deliveryHash: sha('wrong') });
  assert.equal(wrongHash.portError?.code, 'external_review_hash_conflict', 'a review must bind the accurate delivery hash');
  assert.equal((await f.store.listReviews(workId)).length, 0);
  const accepted = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'accepted', reason: '覆盖四区且未核事项已列出，接受交付。', deliveryHash: manifestHash });
  assert.equal(accepted.portError, undefined, `the accept review must persist: ${accepted.portError?.code}`);
  const reviews = await f.store.listReviews(workId);
  assert.equal(reviews.length, 1, 'recordReview must have this production caller');
  assert.equal(reviews[0]!.decision, 'accepted');
  assert.equal(reviews[0]!.deliveryHash, manifestHash);
  assert.equal((await f.store.getWork(workId))!.revision, 1, 'an accepted review never promotes a revision');
  const rejected = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'rejected', reason: '缺华南数据，交付不满足验收条件。', deliveryHash: manifestHash });
  assert.equal(rejected.portError, undefined);
  assert.equal((await f.store.listReviews(workId)).length, 2);
  assert.equal((await f.store.getDelivery(delivery.deliveryId))!.manifestHash, manifestHash, 'a review never rewrites the delivery');
});

test('R-W1/AB12: a needs-supplement review promotes the same work revision+1, revokes the old claim, appends the original Issue and widens nothing', async t => {
  const f = await fixture(t);
  const { workId, grantId } = await seedWork(f.store, OWNER);
  const { claim, delivery, manifestHash } = await seedDelivery(f.store, OWNER, workId);
  const review = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'needs-supplement', reason: '华南区口径未核，需要补充说明。', deliveryHash: manifestHash });
  assert.equal(review.portError, undefined, `the supplement review must persist: ${review.portError?.code}`);
  const promoted = await f.store.getWork(workId);
  assert.equal(promoted!.revision, 2, 'spec §8: supplement adds a new work revision on the same workId');
  assert.equal(promoted!.grantId, grantId, 'the supplement never re-signs or widens the grant');
  assert.equal(promoted!.grantVersion, 1);
  const claims = await f.store.listClaims(workId);
  const promotedClaim = claims.find(item => item.claimId === claim.claimId);
  assert.equal(promotedClaim!.status, 'revoked', 'the old claim loses validity on supplement promotion');
  assert.ok(promotedClaim!.reason);
  assert.equal((await f.store.getDelivery(delivery.deliveryId))!.manifestHash, manifestHash, 'the old delivery stays intact for review');
  const appendCall = f.calls.find(call => call.request.action === 'issue-comment');
  assert.ok(appendCall, 'the supplement appends to the original Issue through the publisher');
  assert.equal(appendCall!.request.revision, 2);
  assert.equal(appendCall!.request.issueNumber, 11, 'the append stays on the one anchor Issue');
  assert.ok(appendCall!.request.body.includes(delivery.deliveryId) && appendCall!.request.body.includes(manifestHash), 'the append references the exact old delivery');
  assert.ok(appendCall!.request.body.includes('华南区口径未核'), 'the append carries the recorded supplement requirement');
  const publications = await f.store.listPublications(workId, 2);
  assert.equal(publications.length, 1);
  assert.equal(publications[0]!.status, 'succeeded');
  const grant = await f.store.getGrant(grantId);
  assert.deepEqual(grant!.allowedExecutors, ['executor-a'], 'promotion does not add executors');
  assert.equal(grant!.assetRefs.length, 1, 'promotion does not add assets');
  const reclaims = await f.store.recordClaim({ workId, revision: 2, principal: 'executor-a', leaseDeadline: new Date(Date.now() + HOUR).toISOString() });
  assert.equal(reclaims.claim.status, 'active', 'the promoted revision gains a new valid claim');
  const replay = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'needs-supplement', reason: '同一次补充要求的重放。', deliveryHash: manifestHash });
  assert.equal(replay.portError, undefined);
  assert.equal((await f.store.getWork(workId))!.revision, 2, 'a repeated supplement review on the old delivery never double-promotes');
  assert.equal(f.calls.filter(call => call.request.action === 'issue-comment').length, 1, 'the append identity is not re-dispatched');
});

test('R-W1/AB12: the supplement append defers honestly without a verified binding and stays recoverable afterwards', async t => {
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'optracall-agent-port-bind-'));
  const store = new ExternalWorkStore({ dataRoot });
  await store.init();
  let binding = false;
  const built = buildDispatch(store);
  const owner = { projectId: 'late-bind-p', taskId: 'late-bind-t' };
  const port = createExternalAgentPort({ projectId: owner.projectId, taskId: owner.taskId, store, dispatch: built.dispatch, publicationBindingAvailable: async () => binding, assertOwner: async () => {} }) as ExternalAgentPort;
  t.after(async () => { await rm(dataRoot, { recursive: true, force: true }); });
  const { workId } = await seedWork(store, owner);
  const { delivery, manifestHash } = await seedDelivery(store, owner, workId);
  const first = await callPort(port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'needs-supplement', reason: '需要补充华南数据说明。', deliveryHash: manifestHash }, agentContext());
  assert.equal(first.portError, undefined);
  assert.equal((first.result!.details.promotion as { append?: string }).append, 'deferred:external_publish_binding_missing', 'the deferral is an explicit fact, not a fake success');
  assert.equal((await store.getWork(workId))!.revision, 2, 'the local promotion is not rolled back by the missing binding');
  assert.equal((await store.listPublications(workId, 2)).length, 0, 'no poisoned append identity was reserved');
  binding = true;
  const recovered = await callPort(port, 'publish', { workId, revision: 2, action: 'issue-comment', body: '补充要求已具备连接，沿原Issue追加。' });
  assert.equal(recovered.portError, undefined, 'after the user binds a verified connection, the Agent can append on the promoted revision');
  assert.equal((await store.listPublications(workId, 2)).length, 1);
});

test('R-W1: the port refuses a revoked tool context and forwards the real Host tool identity', async t => {
  const f = await fixture(t);
  const { workId } = await seedWork(f.store, OWNER);
  const { delivery, manifestHash } = await seedDelivery(f.store, OWNER, workId);
  let valid = true;
  const revoked = agentContext({ assertCurrent: () => { if (!valid) throw new ExternalWorkError('external_work_run_unavailable', 409); } });
  valid = false;
  const refused = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'accepted', reason: '撤销后的迟到调用不得入账。', deliveryHash: manifestHash }, revoked);
  assert.equal(refused.portError?.code, 'external_work_run_unavailable', 'a revoked run context cannot record a review');
  assert.equal((await f.store.listReviews(workId)).length, 0);
  const abortedController = new AbortController();
  abortedController.abort();
  const aborted = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'accepted', reason: '中止信号后不得入账。', deliveryHash: manifestHash }, agentContext({ signal: abortedController.signal }));
  assert.equal(aborted.portError?.code, 'external_work_run_unavailable', 'an aborted signal cannot record a review');
  assert.equal((await f.store.listReviews(workId)).length, 0);
  valid = true;
  const ok = await callPort(f.port, 'review', { workId, deliveryId: delivery.deliveryId, decision: 'accepted', reason: '授权内接受。', deliveryHash: manifestHash }, revoked);
  assert.equal(ok.portError, undefined, 'a live context still works after the negative cases');
  const review = (await f.store.listReviews(workId))[0]!;
  assert.equal(review.decision, 'accepted');
});

test('R-W1: unknown actions fail closed without touching the ledger', async t => {
  const f = await fixture(t);
  const { workId } = await seedWork(f.store, OWNER);
  const unknown = await callPort(f.port, 'work-deliver' as ExternalAgentAction, { workId });
  assert.ok(unknown.portError, 'the port rejects actions outside its contract');
  assert.equal((await f.store.listReviews(workId)).length, 0);
});
