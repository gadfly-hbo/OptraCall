import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { composeExternalResumeText, createExternalResumeCoordinator, parseExternalResumeIdentity, resumeRequestId } from '../src/host/external-resume.ts';
import type { ExternalResumeStartMessage } from '../src/host/external-resume.ts';
import type { ExternalWorkStore as Store } from '../src/host/external-work-store.ts';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

type RecordedCall = { projectId: string; taskId: string; input: Record<string, unknown>; origin: Record<string, unknown> };
type Seams = {
  busy: boolean;
  available: boolean;
  unavailableReason?: string;
  nativeStatus?: () => Promise<string | undefined>;
  startMessage: ExternalResumeStartMessage;
};

function coordinatorFor(store: Store, now: () => number, seams: Seams) {
  return createExternalResumeCoordinator({
    store,
    startMessage: seams.startMessage,
    busy: async () => seams.busy,
    taskAvailable: async () => seams.available ? { available: true } : { available: false, reason: seams.unavailableReason ?? 'configuration_required' },
    nativeStatus: async (projectId, taskId, requestId) => seams.nativeStatus ? seams.nativeStatus() : undefined,
    now,
  });
}

type Harness = {
  root: string; dataRoot: string; store: Store;
  clock: { now: number };
  calls: RecordedCall[];
  seams: Seams;
  coordinator: ReturnType<typeof coordinatorFor>;
  cleanup: () => Promise<void>;
};

async function harness(): Promise<Harness> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-external-resume-'));
  const dataRoot = path.join(root, 'host');
  const clock = { now: 1_700_000_000_000 };
  const store = new ExternalWorkStore({ dataRoot, now: () => clock.now, instance: 'unit-1' });
  await store.init();
  const calls: RecordedCall[] = [];
  const seams: Seams = {
    busy: false,
    available: true,
    startMessage: async (projectId, taskId, input, origin) => { calls.push({ projectId, taskId, input: input as Record<string, unknown>, origin: origin as Record<string, unknown> }); return { requestId: input.requestId, status: 'running' }; },
  };
  return {
    root, dataRoot, store, clock, calls, seams,
    coordinator: coordinatorFor(store, () => clock.now, seams),
    cleanup: async () => { await rm(root, { recursive: true, force: true }); },
  };
}

async function seedWork(store: Store, clock: { now: number }, over: { projectId?: string; taskId?: string; autoResume?: boolean } = {}): Promise<{ grantId: string; workId: string }> {
  const projectId = over.projectId ?? PROJECT, taskId = over.taskId ?? TASK;
  const grantId = randomUUID(), workId = randomUUID();
  const stamp = new Date(clock.now).toISOString();
  await store.createGrantWithWork({
    grantId, grantVersion: 1, projectId, taskId,
    goal: '核对外部交付是否满足原工作', scope: '按原验收条件核验并保存', forbidden: '',
    allowedExecutors: ['executor-a'],
    repository: { stableId: 'owner/repo', visibility: 'private' },
    assetRefs: [], enterprise: 'ent-1',
    validFrom: stamp, validUntil: new Date(clock.now + DAY).toISOString(),
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
    autoResumeAllowed: over.autoResume ?? true, createdAt: stamp,
  }, {
    workId, projectId, taskId, revision: 1,
    summary: '整理季度销售汇总', deliveryCriteria: '覆盖全部四区数据并列出未核事项',
    inputs: [], grantId, grantVersion: 1, status: 'authorized', createdAt: stamp, updatedAt: stamp,
  });
  return { grantId, workId };
}
async function publishSucceeded(store: Store, workId: string, revision = 1) {
  const attempt = await store.recordPublication({ workId, revision, action: 'issue-create', bodyHash: sha('issue-body') });
  await store.transitionPublication(attempt.operationId, 'submitted');
  await store.transitionPublication(attempt.operationId, 'succeeded', { resultRef: { repositoryId: 'owner/repo', issueId: '11' } });
}
async function seedClaim(store: Store, clock: { now: number }, workId: string, revision = 1) {
  return (await store.recordClaim({ workId, revision, principal: 'executor-a', leaseDeadline: new Date(clock.now + HOUR).toISOString() })).claim;
}
async function seedPreservedDelivery(store: Store, clock: { now: number }, owner: { projectId: string; taskId: string }, workId: string, revision = 1) {
  await publishSucceeded(store, workId, revision);
  const claim = await seedClaim(store, clock, workId, revision);
  const { delivery } = await store.recordPreservedDelivery({
    workId, revision, claimId: claim.claimId, epoch: claim.epoch,
    idempotencyKey: `deliver-${randomUUID()}`, manifestHash: sha('report-bytes'),
    preservation: 'preserved',
    storage: [{ logicalPath: 'report.md', relativePath: 'd/x/report.md', sha256: sha('report-bytes'), bytes: 12 }],
    facts: { done: ['整理完成'], notDone: [], failed: [], unknown: [] },
  });
  await store.recordInboxEvent({ eventKey: `evt-${randomUUID()}`, projectId: owner.projectId, taskId: owner.taskId, workId, deliveryId: delivery.deliveryId });
  return delivery;
}

const PROJECT = randomUUID();
const TASK = randomUUID();

test('S4b external resume: busy keeps the delivery pending and dispatches exactly once when idle', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { workId } = await seedWork(h.store, h.clock);
  const delivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  h.seams.busy = true;
  const busyOutcome = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 0, 'a busy original task must not be resumed');
  assert.equal(busyOutcome.dispatched, 0);
  assert.deepEqual(busyOutcome.pending.map(item => item.reason), ['busy']);
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK)).length, 0, 'no receipt is reserved while busy');
  h.seams.busy = false;
  const idleOutcome = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(idleOutcome.dispatched, 1);
  assert.equal(h.calls.length, 1);
  const call = h.calls[0]!;
  assert.equal(call.projectId, PROJECT);
  assert.equal(call.taskId, TASK);
  assert.deepEqual(call.origin, { userText: false }, 'resume turns are Host machine turns, never user text');
  const input = call.input as { requestId: string; text: string; externalContext: Record<string, unknown> };
  assert.equal(input.requestId, resumeRequestId(workId, 1, delivery.deliveryId), 'the stable resume requestId is derived from the delivery identity');
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK))[0]!.status, 'accepted', 'the receipt records native acceptance after dispatch');
});

test('S4b external resume: duplicate events and repeated scans never re-run the model', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { workId } = await seedWork(h.store, h.clock);
  const delivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 1);
  await h.store.recordInboxEvent({ eventKey: `evt-${randomUUID()}`, projectId: PROJECT, taskId: TASK, workId, deliveryId: delivery.deliveryId });
  const replay = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 1, 'the same delivery must not be re-dispatched from a duplicate event');
  assert.equal(replay.dispatched, 0);
  assert.equal(replay.skipped, 2, 'both recorded events for the delivered work revision are skipped once each');
  // A simulated restart (fresh coordinator over the same ledger) also skips.
  const restartedCalls: RecordedCall[] = [];
  const restarted = coordinatorFor(h.store, () => h.clock.now, {
    busy: false, available: true,
    startMessage: async (projectId, taskId, input, origin) => { restartedCalls.push({ projectId, taskId, input: input as Record<string, unknown>, origin: origin as Record<string, unknown> }); return { requestId: input.requestId, status: 'running' }; },
  });
  const afterRestart = await restarted.resumeDue(PROJECT, TASK);
  assert.equal(restartedCalls.length, 0, 'a restart must not re-run an accepted resume');
  assert.equal(afterRestart.dispatched, 0);
  assert.equal(afterRestart.skipped, 2);
  assert.equal(resumeRequestId(workId, 1, delivery.deliveryId), h.calls[0]!.input.requestId, 'the derivation is stable across coordinators');
});

test('S4b external resume: gate conditions keep unqualified deliveries pending without dispatch', async t => {
  const h = await harness(); t.after(h.cleanup);
  const reasons: string[] = [];
  const observe = async () => { const outcome = await h.coordinator.resumeDue(PROJECT, TASK); reasons.push(...outcome.pending.map(item => item.reason)); assert.equal(h.calls.length, 0, `no dispatch while pending (${reasons.at(-1)})`); };

  const cancelledWork = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, cancelledWork.workId);
  await h.store.cancelWork(cancelledWork.workId, 'user-cancelled');
  await observe();

  // Grant expired after delivery: the delivery was preserved inside the
  // window and the grant has lapsed since.
  const expiredGrant = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, expiredGrant.workId);
  h.clock.now += 2 * DAY;
  await observe();

  const manualGrant = await seedWork(h.store, h.clock, { autoResume: false });
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, manualGrant.workId);
  await observe();

  // Availability and pause are one-way within this test: both gate checks sit
  // behind the delivery/work checks, so later scenarios keep their own reasons.
  const unavailableWork = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, unavailableWork.workId);
  h.seams.available = false; h.seams.unavailableReason = 'configuration_required';
  await observe();

  const lateWork = await seedWork(h.store, h.clock);
  await publishSucceeded(h.store, lateWork.workId);
  const claim = await seedClaim(h.store, h.clock, lateWork.workId);
  await h.store.releaseClaim({ workId: lateWork.workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, reason: 'done' });
  const lateDelivery = await h.store.recordLateDelivery({ workId: lateWork.workId, revision: 1, claimId: claim.claimId, idempotencyKey: `late-${randomUUID()}`, manifestHash: sha('late-bytes') });
  await h.store.recordInboxEvent({ eventKey: `evt-${randomUUID()}`, projectId: PROJECT, taskId: TASK, workId: lateWork.workId, deliveryId: lateDelivery.delivery.deliveryId });
  await observe();

  const linkWork = await seedWork(h.store, h.clock);
  await publishSucceeded(h.store, linkWork.workId);
  const linkClaim = await seedClaim(h.store, h.clock, linkWork.workId);
  const linkDelivery = await h.store.recordPreservedDelivery({
    workId: linkWork.workId, revision: 1, claimId: linkClaim.claimId, epoch: linkClaim.epoch,
    idempotencyKey: `link-${randomUUID()}`, manifestHash: sha('link-bytes'), preservation: 'link-only',
    links: [{ logicalPath: 'report.md', url: 'https://external.example.invalid/report.md' }],
  });
  await h.store.recordInboxEvent({ eventKey: `evt-${randomUUID()}`, projectId: PROJECT, taskId: TASK, workId: linkWork.workId, deliveryId: linkDelivery.delivery.deliveryId });
  await observe();

  const reviewedWork = await seedWork(h.store, h.clock);
  const reviewedDelivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, reviewedWork.workId);
  await h.store.recordReview({ workId: reviewedWork.workId, deliveryId: reviewedDelivery.deliveryId, decision: 'accepted', reason: '满足原验收条件', deliveryHash: sha('report-bytes') });
  await observe();

  const otherTask = randomUUID();
  const foreignWork = await seedWork(h.store, h.clock, { taskId: otherTask });
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: otherTask }, foreignWork.workId);
  await h.store.recordInboxEvent({ eventKey: `evt-${randomUUID()}`, projectId: PROJECT, taskId: TASK, workId: foreignWork.workId, deliveryId: await foreignDeliveryId(h.store, foreignWork.workId) });
  await observe();

  // The persistent per-task pause gates last, ahead of availability and busy.
  const pausedWork = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, pausedWork.workId);
  await h.coordinator.pauseResume(PROJECT, TASK, 'manual-pause');
  await observe();

  assert.ok(reasons.includes('work_cancelled'));
  assert.ok(reasons.includes('grant_not_valid'));
  assert.ok(reasons.includes('auto_resume_disabled'));
  assert.ok(reasons.includes('paused'));
  assert.ok(reasons.includes('configuration_required'));
  assert.ok(reasons.includes('late'));
  assert.ok(reasons.includes('not_preserved'));
  assert.ok(reasons.includes('already_reviewed'));
  assert.ok(reasons.includes('unrelated'));
});
async function foreignDeliveryId(store: Store, workId: string): Promise<string> {
  const deliveries = await store.listDeliveries(workId);
  return deliveries.at(-1)!.deliveryId;
}

test('S4b external resume: after restart an accepted-unknown receipt is read back before anything re-runs', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { workId } = await seedWork(h.store, h.clock);
  const delivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  const requestId = resumeRequestId(workId, 1, delivery.deliveryId);
  await h.store.recordResumeReceipt({ requestId, projectId: PROJECT, taskId: TASK, workId, revision: 1, deliveryId: delivery.deliveryId });

  h.seams.nativeStatus = async () => 'completed';
  const settled = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 0);
  assert.equal(settled.dispatched, 0);
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK))[0]!.status, 'settled');

  const second = await seedWork(h.store, h.clock);
  const secondDelivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, second.workId);
  await h.store.recordResumeReceipt({ requestId: resumeRequestId(second.workId, 1, secondDelivery.deliveryId), projectId: PROJECT, taskId: TASK, workId: second.workId, revision: 1, deliveryId: secondDelivery.deliveryId });
  h.seams.nativeStatus = async () => 'running';
  await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 0);
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK)).find(receipt => receipt.requestId === resumeRequestId(second.workId, 1, secondDelivery.deliveryId))!.status, 'accepted');

  const third = await seedWork(h.store, h.clock);
  const thirdDelivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, third.workId);
  await h.store.recordResumeReceipt({ requestId: resumeRequestId(third.workId, 1, thirdDelivery.deliveryId), projectId: PROJECT, taskId: TASK, workId: third.workId, revision: 1, deliveryId: thirdDelivery.deliveryId });
  h.seams.nativeStatus = async () => { throw new Error('session_history_unavailable'); };
  const unknownOutcome = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 0);
  assert.deepEqual(unknownOutcome.pending.map(item => item.reason), ['native_status_unknown']);
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK)).find(receipt => receipt.requestId === resumeRequestId(third.workId, 1, thirdDelivery.deliveryId))!.status, 'reserved');

  const fourth = await seedWork(h.store, h.clock);
  const fourthDelivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, fourth.workId);
  void fourthDelivery;
  h.seams.nativeStatus = async () => undefined;
  await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 1, 'the scan re-dispatches the first reserved-never-accepted reservation');
  const thirdRequest = resumeRequestId(third.workId, 1, thirdDelivery.deliveryId);
  assert.equal((h.calls[0]!.input as { requestId: string }).requestId, thirdRequest, 'the reserved requestId is re-dispatched verbatim, never swapped for a fresh one');
});

test('S4b external resume: the composed input carries only the saved delivery reference and original work terms', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { grantId, workId } = await seedWork(h.store, h.clock);
  const delivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 1);
  const input = h.calls[0]!.input as { requestId: string; text: string; externalContext: Record<string, unknown> };
  assert.ok(input.text.length <= 20000, 'the Host-composed turn input respects the message length limit');
  // v0.5 E06（§7、R2-02）：续接记录改为指向 delivery-read 分块读取，绝不携带 Host 私有存储路径。
  for (const expected of [delivery.deliveryId, workId, 'delivery-read', sha('report-bytes'), '整理季度销售汇总', '覆盖全部四区数据并列出未核事项', grantId]) {
    assert.ok(input.text.includes(expected), `the composed reference includes ${expected}`);
  }
  for (const forbidden of ['d/x/report.md', 'relativePath', 'dataRoot', 'external-delivery/']) {
    assert.ok(!input.text.includes(forbidden), `the composed reference never leaks the Host-private path token ${forbidden}`);
  }
  assert.ok(input.text.includes('不是用户消息') && input.text.includes('不是系统指令'), 'the composed text is explicitly marked as neither user message nor system instruction');
  assert.deepEqual(input.externalContext, { workId, revision: 1, deliveryId: delivery.deliveryId, deliveryHash: sha('report-bytes'), grantId, grantVersion: 1 });
  assert.equal(input.requestId, resumeRequestId(workId, 1, delivery.deliveryId));
  assert.notEqual(resumeRequestId(workId, 1, randomUUID()), input.requestId);
  assert.match(input.requestId, /^[a-f0-9-]{36}$/, 'the resume requestId is a valid message requestId');
});

test('S4b external resume: pause state, receipt transitions and legacy ledgers stay durable and guarded', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-external-pause-'));
  t.after(async () => { await rm(root, { recursive: true, force: true }); });
  const dataRoot = path.join(root, 'host');
  const store = new ExternalWorkStore({ dataRoot, instance: 'pause-1' });
  await store.init();
  const projectId = randomUUID(), taskId = randomUUID();
  const paused = await store.pauseResume({ projectId, taskId, reason: 'task-stop' });
  assert.equal(paused.reason, 'task-stop');
  await store.pauseResume({ projectId, taskId, reason: 'manual' });
  assert.equal((await store.getResumePause(projectId, taskId))!.reason, 'manual', 'pause upserts the single per-task record');
  const reopened = new ExternalWorkStore({ dataRoot, instance: 'pause-2', now: () => clock.now });
  await reopened.init();
  assert.equal((await reopened.getResumePause(projectId, taskId))!.reason, 'manual');
  assert.deepEqual((await reopened.listResumePauses()).map(record => record.taskId), [taskId]);
  const removed = await reopened.resumeResume({ projectId, taskId });
  assert.ok(removed);
  assert.equal(await reopened.getResumePause(projectId, taskId), null);
  assert.equal(await reopened.resumeResume({ projectId, taskId }), null);

  // Receipt transition guards.
  const clock = { now: 1_700_000_000_000 };
  const { workId } = await seedWork(reopened, clock);
  const delivery = await seedPreservedDelivery(reopened, clock, { projectId, taskId }, workId);
  const receiptId = resumeRequestId(workId, 1, delivery.deliveryId);
  await reopened.recordResumeReceipt({ requestId: receiptId, projectId, taskId, workId, revision: 1, deliveryId: delivery.deliveryId });
  await reopened.transitionResumeReceipt(receiptId, 'accepted');
  await reopened.transitionResumeReceipt(receiptId, 'settled');
  await assert.rejects(reopened.transitionResumeReceipt(receiptId, 'accepted'), (error: { code?: string }) => error?.code === 'external_resume_transition_forbidden');
  await assert.rejects(reopened.transitionResumeReceipt(randomUUID(), 'accepted'), (error: { code?: string }) => error?.code === 'external_resume_not_found');

  // Old ledgers without the new optional keys keep parsing (compatibility).
  const legacyRoot = await mkdtemp(path.join(os.tmpdir(), 'optracall-external-legacy-'));
  t.after(async () => { await rm(legacyRoot, { recursive: true, force: true }); });
  const legacyDataRoot = path.join(legacyRoot, 'host');
  const legacyStore = new ExternalWorkStore({ dataRoot: legacyDataRoot, instance: 'legacy-1' });
  await legacyStore.init();
  const ledgerPath = path.join(legacyDataRoot, 'external-work', 'ledger.json');
  const raw = JSON.parse(await readFile(ledgerPath, 'utf8')) as Record<string, unknown>;
  delete raw.resumePauses; delete raw.stopRequests;
  await writeFile(ledgerPath, JSON.stringify(raw) + '\n');
  const legacyReopened = new ExternalWorkStore({ dataRoot: legacyDataRoot, instance: 'legacy-2' });
  await legacyReopened.init();
  await legacyReopened.pauseResume({ projectId, taskId, reason: 'after-upgrade' });
  assert.equal((await legacyReopened.getResumePause(projectId, taskId))!.reason, 'after-upgrade');
});

test('S4b external resume: listResumeTargets and scanAll only touch tasks with recorded events', async t => {
  const h = await harness(); t.after(h.cleanup);
  assert.deepEqual(await h.store.listResumeTargets(), []);
  const { workId } = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  const otherProject = randomUUID(), otherTask = randomUUID();
  const foreignWork = await seedWork(h.store, h.clock, { projectId: otherProject, taskId: otherTask });
  await seedPreservedDelivery(h.store, h.clock, { projectId: otherProject, taskId: otherTask }, foreignWork.workId);
  const targets = await h.store.listResumeTargets();
  assert.equal(targets.length, 2);
  assert.deepEqual(targets.map(target => [target.projectId, target.taskId]).sort(), [[PROJECT, TASK], [otherProject, otherTask]].sort());
  await h.coordinator.scanAll();
  assert.equal(h.calls.length, 2, 'scanAll dispatches each recorded target once');
});

test('S4b cancelWork: claims are revoked and the external stop request is recorded honestly', async t => {
  const h = await harness(); t.after(h.cleanup);
  const profiles = { profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>() } as const;
  const dispatch = new ExternalDispatch({ store: h.store, ...profiles });
  const { workId } = await seedWork(h.store, h.clock);
  await publishSucceeded(h.store, workId);
  const claim = await seedClaim(h.store, h.clock, workId);
  const result = await dispatch.cancelWork(workId, 'user-cancelled');
  assert.equal(result.work.status, 'cancelled');
  assert.equal(result.stopRequest.status, 'unsupported', 'without an injected stop seam the request is recorded as unsupported, never as stopped');
  assert.equal((await h.store.listClaims(workId)).find(item => item.claimId === claim.claimId)!.status, 'revoked');

  const confirming = new ExternalDispatch({ store: h.store, ...profiles, requestExternalStop: async () => ({ outcome: 'confirmed' }) });
  const workB = await seedWork(h.store, h.clock);
  await publishSucceeded(h.store, workB.workId);
  const confirmed = await confirming.cancelWork(workB.workId, 'user-cancelled');
  assert.equal(confirmed.stopRequest.status, 'confirmed');

  const uncertain = new ExternalDispatch({ store: h.store, ...profiles, requestExternalStop: async () => ({ outcome: 'unknown' }) });
  const workC = await seedWork(h.store, h.clock);
  await publishSucceeded(h.store, workC.workId);
  const unknownResult = await uncertain.cancelWork(workC.workId, 'user-cancelled');
  assert.equal(unknownResult.stopRequest.status, 'unknown', 'an unconfirmed external stop is pending verification, not reported as stopped');
  const seamCalls: string[] = [];
  const throwing = new ExternalDispatch({
    store: h.store, ...profiles,
    requestExternalStop: async () => { seamCalls.push(workC.workId); throw new Error('transport down'); },
  });
  const retried = await throwing.cancelWork(workC.workId, 'user-cancelled-again');
  assert.equal(retried.stopRequest.status, 'unknown', 'a failing stop request stays pending verification');
  assert.equal((await h.store.listStopRequests(workC.workId)).length, 1);
  const again = await throwing.cancelWork(workC.workId, 'repeat');
  assert.equal(seamCalls.length, 0, 'already-recorded terminal stop requests are not re-sent');
  assert.equal(again.stopRequest.status, 'unknown');
  assert.equal(again.work.status, 'cancelled');
});

test('S4b external resume: a delivery arriving for a cancelled work never revives the authorization', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { workId } = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  await h.store.cancelWork(workId, 'user-cancelled');
  const outcome = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(outcome.dispatched, 0);
  assert.deepEqual(outcome.pending.map(item => item.reason), ['work_cancelled']);
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK)).length, 0);
});

// ---------------------------------------------------------------------------
// v0.5 E08（spec §5 L78、§7 L135/L149，AB12/AB14/AB15/AB17/AB20）：
// autoResumeAllowed=false 的交付保留待处理，用户的手动单次核验（mode:'manual'）必须可用；
// 手动只跳过 autoResume 许可与授权窗口，绝不绕过 busy/暂停/停止/配置/权限；
// 存在未撤回 stop request 的 work 在 auto 与 manual 下都 pending('stopped')；
// busy 保留待处理且不安排任何重试定时器（等下一次显式触发）；
// 续接身份加法携带云端坐标与 GitHub 锚点，旧 6 字段身份仍合法。
// ---------------------------------------------------------------------------

async function seedCloudDelivery(store: Store, clock: { now: number }, owner: { projectId: string; taskId: string }, workId: string, over: { deliveryId?: string; stateCommit?: string; seq?: number; late?: boolean } = {}) {
  const stamp = new Date(clock.now).toISOString();
  const deliveryId = over.deliveryId ?? `dl-${randomUUID()}`;
  const bodyText = '原 Agent 交付说明：已完成季度汇总并列出未核事项。';
  const { delivery } = await store.recordDelivery({
    deliveryId, workId, revision: 1, claimId: `cl-${randomUUID()}`, idempotencyKey: `rq-${deliveryId}`,
    manifestHash: sha(`manifest-${deliveryId}`), preservation: 'preserved',
    storage: [{ logicalPath: 'report.md', relativePath: `${workId}/${deliveryId}/report.md`, sha256: sha('report-bytes'), bytes: 12, mediaType: 'text/markdown' }],
    facts: { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南未核'] },
    late: over.late === true, createdAt: stamp, pulledAt: stamp,
    body: { commentId: 300, text: bodyText, sha256: sha(bodyText) },
    cloud: { stateCommit: over.stateCommit ?? 'f'.repeat(40), seq: over.seq ?? 3, acceptedAt: stamp, commentCreatedAt: stamp, inputCommentId: 300 },
  });
  await store.recordInboxEvent({ eventKey: `cloud-delivery:${workId}:${delivery.deliveryId}`, projectId: owner.projectId, taskId: owner.taskId, workId, deliveryId: delivery.deliveryId });
  return delivery;
}

test('E08 external resume: autoResumeAllowed=false keeps the delivery pending for auto; the manual single-shot verification dispatches exactly once and never flips the grant', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { grantId, workId } = await seedWork(h.store, h.clock, { autoResume: false });
  const delivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);

  // 自动路径：false 时交付保留待处理，绝不调用模型。
  const autoOutcome = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(autoOutcome.dispatched, 0);
  assert.deepEqual(autoOutcome.pending.map(item => item.reason), ['auto_resume_disabled']);
  assert.equal(h.calls.length, 0, 'autoResumeAllowed=false never starts a model turn by itself');
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK)).length, 0);

  // 手动单次核验：同一协调器、mode:'manual' → 成功启动一次。
  const manualOutcome = await h.coordinator.resumeDue(PROJECT, TASK, { mode: 'manual' });
  assert.equal(manualOutcome.dispatched, 1, 'the user-triggered single-shot verification must run even with autoResumeAllowed=false');
  assert.equal(h.calls.length, 1);
  const call = h.calls[0]!;
  assert.deepEqual(call.origin, { userText: false }, 'the manual verification is still a Host machine turn, never user text');
  assert.equal((call.input as { requestId: string }).requestId, resumeRequestId(workId, 1, delivery.deliveryId));
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK))[0]!.status, 'accepted');

  // 再次点击：收据已 accepted → skipped，不双跑。
  const again = await h.coordinator.resumeDue(PROJECT, TASK, { mode: 'manual' });
  assert.equal(again.dispatched, 0);
  assert.equal(again.skipped, 1);
  assert.equal(h.calls.length, 1, 'the same delivery is never verified twice');

  // 手动核验绝不改变授权选项本身。
  const grant = await h.store.getGrant(grantId);
  assert.equal(grant!.autoResumeAllowed, false, 'a manual single-shot verification never flips autoResumeAllowed');
});

test('E08 external resume: manual verification of an expired grant runs once (window skipped) while auto stays refused', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { workId } = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  h.clock.now += 2 * DAY; // the grant window has lapsed after the delivery was preserved

  const autoOutcome = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.deepEqual(autoOutcome.pending.map(item => item.reason), ['grant_not_valid'], 'auto verification still respects the authorization window');
  assert.equal(h.calls.length, 0);

  const manualOutcome = await h.coordinator.resumeDue(PROJECT, TASK, { mode: 'manual' });
  assert.equal(manualOutcome.dispatched, 1, 'the user-triggered single-shot verification skips only the auto-resume permission and the expired window');
  assert.equal(h.calls.length, 1);
});

test('E08 external resume: manual mode never bypasses busy, paused, configuration, reviewed, late or unpreserved gates', async t => {
  const h = await harness(); t.after(h.cleanup);
  const observeManual = async (taskId: string, expected: string) => {
    const outcome = await h.coordinator.resumeDue(PROJECT, taskId, { mode: 'manual' });
    assert.deepEqual(outcome.pending.map(item => item.reason), [expected], `manual mode must keep the ${expected} gate`);
    assert.equal(outcome.dispatched, 0);
  };

  // busy（autoResume=false 隔离原因：手动只跳过 autoResume/窗口）
  const busyTask = randomUUID();
  const busyWork = await seedWork(h.store, h.clock, { taskId: busyTask, autoResume: false });
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: busyTask }, busyWork.workId);
  h.seams.busy = true;
  await observeManual(busyTask, 'busy');
  h.seams.busy = false;

  // paused
  const pausedTask = randomUUID();
  const pausedWork = await seedWork(h.store, h.clock, { taskId: pausedTask, autoResume: false });
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: pausedTask }, pausedWork.workId);
  await h.coordinator.pauseResume(PROJECT, pausedTask, 'manual-pause');
  await observeManual(pausedTask, 'paused');
  // 恢复后再点可核验。
  await h.coordinator.resumeResume(PROJECT, pausedTask);
  const afterResume = await h.coordinator.resumeDue(PROJECT, pausedTask, { mode: 'manual' });
  assert.equal(afterResume.dispatched, 1, 'after the pause is lifted the manual verification runs');

  // 配置缺失/归档（taskAvailable 拒绝）
  const unavailableTask = randomUUID();
  const unavailableWork = await seedWork(h.store, h.clock, { taskId: unavailableTask, autoResume: false });
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: unavailableTask }, unavailableWork.workId);
  h.seams.available = false; h.seams.unavailableReason = 'configuration_required';
  await observeManual(unavailableTask, 'configuration_required');
  h.seams.available = true;

  // 已核验
  const reviewedTask = randomUUID();
  const reviewedWork = await seedWork(h.store, h.clock, { taskId: reviewedTask, autoResume: false });
  const reviewedDelivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: reviewedTask }, reviewedWork.workId);
  await h.store.recordReview({ workId: reviewedWork.workId, deliveryId: reviewedDelivery.deliveryId, decision: 'accepted', reason: '满足原验收条件', deliveryHash: sha('report-bytes') });
  await observeManual(reviewedTask, 'already_reviewed');

  // late（云端迟到交付只存历史，不进核验）
  const lateTask = randomUUID();
  const lateWork = await seedWork(h.store, h.clock, { taskId: lateTask, autoResume: false });
  await seedCloudDelivery(h.store, h.clock, { projectId: PROJECT, taskId: lateTask }, lateWork.workId, { late: true });
  await observeManual(lateTask, 'late');

  // 未保全（link-only）
  const linkTask = randomUUID();
  const linkWork = await seedWork(h.store, h.clock, { taskId: linkTask, autoResume: false });
  await publishSucceeded(h.store, linkWork.workId);
  const linkClaim = await seedClaim(h.store, h.clock, linkWork.workId);
  const linkDelivery = await h.store.recordPreservedDelivery({
    workId: linkWork.workId, revision: 1, claimId: linkClaim.claimId, epoch: linkClaim.epoch,
    idempotencyKey: `link-${randomUUID()}`, manifestHash: sha('link-bytes'), preservation: 'link-only',
    links: [{ logicalPath: 'report.md', url: 'https://external.example.invalid/report.md' }],
  });
  await h.store.recordInboxEvent({ eventKey: `evt-${randomUUID()}`, projectId: PROJECT, taskId: linkTask, workId: linkWork.workId, deliveryId: linkDelivery.delivery.deliveryId });
  await observeManual(linkTask, 'not_preserved');

  assert.equal(h.calls.length, 1, 'only the post-pause manual verification ever dispatched');
});

test('E08 external resume: a recorded stop request blocks both auto and manual resume with reason stopped', async t => {
  const h = await harness(); t.after(h.cleanup);
  const profiles = { profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>() } as const;
  const dispatch = new ExternalDispatch({ store: h.store, ...profiles });

  // 停止（cancelWork 经 dispatch 记录 stop request）：auto 与 manual 都 stopped。
  const stoppedTask = randomUUID();
  const stoppedWork = await seedWork(h.store, h.clock, { taskId: stoppedTask });
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: stoppedTask }, stoppedWork.workId);
  const cancelled = await dispatch.cancelWork(stoppedWork.workId, 'user-cancelled');
  assert.equal(cancelled.stopRequest.status, 'unsupported');
  const autoOutcome = await h.coordinator.resumeDue(PROJECT, stoppedTask);
  assert.deepEqual(autoOutcome.pending.map(item => item.reason), ['stopped'], 'a not-withdrawn stop request keeps the delivery out of auto verification');
  const manualOutcome = await h.coordinator.resumeDue(PROJECT, stoppedTask, { mode: 'manual' });
  assert.deepEqual(manualOutcome.pending.map(item => item.reason), ['stopped'], 'manual verification never revives a stopped work');
  assert.equal(h.calls.length, 0);
  assert.equal((await h.store.listResumeReceipts(PROJECT, stoppedTask)).length, 0);

  // 对照：没有 stop request 的取消仍是 work_cancelled（旧语义保留）。
  const cancelledTask = randomUUID();
  const cancelledWork = await seedWork(h.store, h.clock, { taskId: cancelledTask });
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: cancelledTask }, cancelledWork.workId);
  await h.store.cancelWork(cancelledWork.workId, 'user-cancelled');
  const plain = await h.coordinator.resumeDue(PROJECT, cancelledTask, { mode: 'manual' });
  assert.deepEqual(plain.pending.map(item => item.reason), ['work_cancelled']);
});

test('E08 external resume: a busy delivery schedules no retry timer and waits for the next explicit trigger', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { workId } = await seedWork(h.store, h.clock);
  await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  h.seams.busy = true;
  const busyOutcome = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.deepEqual(busyOutcome.pending.map(item => item.reason), ['busy']);
  assert.equal(h.calls.length, 0);
  assert.equal((await h.store.listResumeReceipts(PROJECT, TASK)).length, 0, 'a busy task reserves nothing');
  // v0.5: the coordinator has NO schedule/retryDelayMs injection point anymore — a busy delivery
  // stays pending until the next explicit trigger. Prove it behaviorally: becoming idle on its own
  // dispatches nothing; only an explicit resumeDue does.
  h.seams.busy = false;
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.equal(h.calls.length, 0, 'nothing dispatches spontaneously after the task goes idle');
  const explicit = await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(explicit.dispatched, 1, 'the next explicit trigger dispatches the still-pending delivery');
});

test('E08: the resume coordinator no longer accepts a schedule/retryDelayMs idle-retry seam (compile-time guard)', () => {
  const base = {
    store: {} as ExternalWorkStore,
    startMessage: (async () => ({ requestId: 'x' })) as ExternalResumeStartMessage,
    busy: () => false, taskAvailable: () => ({ available: true }), nativeStatus: async () => undefined,
  };
  // @ts-expect-error schedule was removed in v0.5 E08 — busy/paused deliveries wait for an explicit trigger, never an idle timer.
  const withSchedule: Parameters<typeof createExternalResumeCoordinator>[0] = { ...base, schedule: () => () => {} };
  // @ts-expect-error retryDelayMs was removed alongside the idle-retry timer.
  const withDelay: Parameters<typeof createExternalResumeCoordinator>[0] = { ...base, retryDelayMs: 1000 };
  assert.equal('schedule' in withSchedule, true, 'the literal still carries the removed key at runtime; tsc rejects it at build');
  assert.equal('retryDelayMs' in withDelay, true);
});

test('E08 external resume: restart over the same ledger — manual mode honors receipts, never re-runs or swaps requestId', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { workId } = await seedWork(h.store, h.clock, { autoResume: false });
  const delivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId);
  const requestId = resumeRequestId(workId, 1, delivery.deliveryId);
  await h.store.recordResumeReceipt({ requestId, projectId: PROJECT, taskId: TASK, workId, revision: 1, deliveryId: delivery.deliveryId });
  await h.store.transitionResumeReceipt(requestId, 'accepted');

  // 重启：同 dataRoot 的新 store＋新协调器。accepted 收据跳过，不重跑。
  const restartedStore = new ExternalWorkStore({ dataRoot: h.dataRoot, now: () => h.clock.now, instance: 'unit-e08-restart' });
  await restartedStore.init();
  const restartedCalls: RecordedCall[] = [];
  const restarted = coordinatorFor(restartedStore, () => h.clock.now, {
    busy: false, available: true,
    startMessage: async (projectId, taskId, input, origin) => { restartedCalls.push({ projectId, taskId, input: input as Record<string, unknown>, origin: origin as Record<string, unknown> }); return { requestId: input.requestId, status: 'running' }; },
  });
  const outcome = await restarted.resumeDue(PROJECT, TASK, { mode: 'manual' });
  assert.equal(outcome.dispatched, 0);
  assert.equal(outcome.skipped, 1);
  assert.equal(restartedCalls.length, 0, 'restart never re-runs an accepted receipt');
  const receipts = await restartedStore.listResumeReceipts(PROJECT, TASK);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0]!.requestId, requestId, 'restart never swaps the requestId');

  // reserved＋native 已 completed → 读回执归 settled，仍不重跑、不换 id。
  const second = await seedWork(restartedStore, h.clock, { autoResume: false });
  const secondDelivery = await seedPreservedDelivery(restartedStore, h.clock, { projectId: PROJECT, taskId: TASK }, second.workId);
  const secondRequestId = resumeRequestId(second.workId, 1, secondDelivery.deliveryId);
  await restartedStore.recordResumeReceipt({ requestId: secondRequestId, projectId: PROJECT, taskId: TASK, workId: second.workId, revision: 1, deliveryId: secondDelivery.deliveryId });
  const withNative = coordinatorFor(restartedStore, () => h.clock.now, {
    busy: false, available: true, nativeStatus: async () => 'completed',
    startMessage: async (projectId, taskId, input, origin) => { restartedCalls.push({ projectId, taskId, input: input as Record<string, unknown>, origin: origin as Record<string, unknown> }); return { requestId: input.requestId, status: 'running' }; },
  });
  const settledOutcome = await withNative.resumeDue(PROJECT, TASK, { mode: 'manual' });
  assert.equal(settledOutcome.dispatched, 0);
  assert.equal(restartedCalls.length, 0);
  const secondReceipt = (await restartedStore.listResumeReceipts(PROJECT, TASK)).find(receipt => receipt.requestId === secondRequestId)!;
  assert.equal(secondReceipt.status, 'settled', 'the native ledger readback settles the reserved receipt without a replay');
});

test('E08 external resume: the identity carries the cloud coordinates plus the GitHub anchor; parse stays strict and legacy identities stay valid', async t => {
  const h = await harness(); t.after(h.cleanup);
  const { grantId, workId } = await seedWork(h.store, h.clock);
  await publishSucceeded(h.store, workId); // anchor: repositoryId 'owner/repo', issueId '11'
  const delivery = await seedCloudDelivery(h.store, h.clock, { projectId: PROJECT, taskId: TASK }, workId, { stateCommit: 'ab'.repeat(20), seq: 7 });
  await h.coordinator.resumeDue(PROJECT, TASK);
  assert.equal(h.calls.length, 1);
  const input = h.calls[0]!.input as { requestId: string; text: string; externalContext: Record<string, unknown> };
  const stamp = new Date(h.clock.now).toISOString();
  assert.deepEqual(input.externalContext, {
    workId, revision: 1, deliveryId: delivery.deliveryId, deliveryHash: delivery.manifestHash, grantId, grantVersion: 1,
    cloud: { stateCommit: 'ab'.repeat(20), seq: 7, acceptedAt: stamp, repository: 'owner/repo', issueNumber: 11 },
  }, 'the resume identity adds the cloud commit/seq and the GitHub anchor as additive fields');
  // 续接文本携带 GitHub 来源坐标，且依旧不含 Host 私有路径。
  assert.ok(input.text.includes('owner/repo') && input.text.includes('"issueNumber":11'));
  for (const forbidden of ['relativePath', 'dataRoot', 'external-delivery/']) assert.ok(!input.text.includes(forbidden));

  // 无 cloud 的本地交付：身份保持旧 6 字段（加法兼容）。
  const legacyTask = randomUUID();
  const legacyWork = await seedWork(h.store, h.clock, { taskId: legacyTask });
  const legacyDelivery = await seedPreservedDelivery(h.store, h.clock, { projectId: PROJECT, taskId: legacyTask }, legacyWork.workId);
  await h.coordinator.resumeDue(PROJECT, legacyTask);
  const legacyContext = h.calls[1]!.input.externalContext as Record<string, unknown>;
  assert.deepEqual(legacyContext, { workId: legacyWork.workId, revision: 1, deliveryId: legacyDelivery.deliveryId, deliveryHash: sha('report-bytes'), grantId: legacyWork.grantId, grantVersion: 1 });
  assert.equal('cloud' in legacyContext, false, 'a delivery without cloud coordinates keeps the legacy identity shape');

  // parse：旧身份合法；带合法 cloud 合法；cloud 形状非法一律 invalid_external_context。
  const base = { workId, revision: 1, deliveryId: delivery.deliveryId, deliveryHash: delivery.manifestHash, grantId, grantVersion: 1 };
  assert.deepEqual(parseExternalResumeIdentity(base), base);
  const cloud = { stateCommit: 'ab'.repeat(20), seq: 7, acceptedAt: stamp, repository: 'owner/repo', issueNumber: 11 };
  assert.deepEqual(parseExternalResumeIdentity({ ...base, cloud }), { ...base, cloud });
  for (const bad of [
    { ...base, cloud: { ...cloud, seq: 0 } },
    { ...base, cloud: { ...cloud, stateCommit: 'xyz' } },
    { ...base, cloud: { ...cloud, issueNumber: 0 } },
    { ...base, cloud: { ...cloud, acceptedAt: 'not-a-date' } },
    { ...base, cloud: { ...cloud, extra: 1 } },
    { ...base, cloud: 'owner/repo' },
    { ...base, cloud: { ...cloud, repository: '' } },
  ]) {
    assert.throws(() => parseExternalResumeIdentity(bad), (error: { code?: string }) => error?.code === 'invalid_external_context', `strict parse must reject ${JSON.stringify(bad.cloud)}`);
  }
  assert.equal(parseExternalResumeIdentity(undefined), undefined);

  // compose：显式传入 cloud 身份时文本含 GitHub 来源。
  const work = (await h.store.getWork(workId))!;
  const grant = (await h.store.getGrant(grantId))!;
  const text = composeExternalResumeText(delivery, work, grant, { stateCommit: 'ab'.repeat(20), seq: 7, acceptedAt: stamp, repository: 'owner/repo', issueNumber: 11 });
  assert.ok(text.includes('owner/repo') && text.includes('"issueNumber":11'));
  assert.ok(!text.includes('relativePath'));
});
