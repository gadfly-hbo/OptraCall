/**
 * E12a 云端接单器协议核心（spec §6.1/§6.2、cloud-receiver-design §3/§5、AB09）。
 * 覆盖：register 身份、claim 唯一性（同/跨账户）、claimed 与 running 分开、lease 边界、
 * supplement/review/cancel 终局、grant 窗口、旧 revision、编辑/删除留痕、离线零本地通信。
 */
import test from 'node:test';
import { GENESIS_COMMIT } from './cloud-work-receiver-helpers.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CloudWorkReceiver } from '../src/host/cloud-work-receiver/receiver.ts';
import { applyCloudWorkRequest } from '../src/host/cloud-work-receiver/state.ts';
import { CLOUD_WORK_STATE_REF } from '../src/host/cloud-work-receiver/types.ts';
import {
  createMemoryCloud, makeIssueBody, makeRegister, makeRun, receiverConfig, v2CommentBody,
  PUBLISHER_ID, REPOSITORY, WORKER_A, WORKER_B, WRITER_ID,
} from './cloud-work-receiver-helpers.ts';

const clock = { t: Date.parse('2026-11-30T10:00:00.000Z') };
const iso = (ms: number) => new Date(ms).toISOString();

function setup(cloudOptions: Parameters<typeof createMemoryCloud>[0] = {}, configOverrides: Parameters<typeof receiverConfig>[0] = {}) {
  clock.t = Date.parse('2026-11-30T10:00:00.000Z');
  const cloud = createMemoryCloud(cloudOptions);
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => clock.t, ...configOverrides }), cloud.adapter);
  const fire = (commentId: number, envelope: 'created' | 'edited' | 'deleted' = 'created', runId = 'run-1') =>
    receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId, envelope, runId });
  return { cloud, receiver, fire };
}

test('register 只在 Issue 作者是已登记发布者时建立云端权威状态', async () => {
  const { cloud, fire } = setup();
  const comment = cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const report = await fire(comment.id);
  assert.equal(report.registered, true);
  assert.equal(report.skippedReason, undefined);
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.schema, 'optracall-cloud-work/v1');
  assert.equal(state.repository, REPOSITORY);
  assert.equal(state.issue, cloud.issue.number);
  assert.equal(state.work.workId, 'work-1');
  assert.equal(state.revision, 1);
  assert.equal(state.grant.publisherAccountId, String(PUBLISHER_ID));
  assert.deepEqual(state.grant.allowedGitHubAccounts, [String(PUBLISHER_ID), String(WORKER_A), String(WORKER_B)]);
  assert.equal(cloud.refs.get(CLOUD_WORK_STATE_REF) !== undefined, true, '状态 ref 必须已持久化');
});

test('assignee、关单、机器人显示名、正文自报 principal 都不授予登记或领取资格', async () => {
  // Issue 作者不是 publisher：即使 assignee 是允许账户、Issue 已关闭也不登记。
  const impostor = setup({ issueOverrides: { user: { id: WORKER_A, login: 'impostor' }, state: 'closed', assigneeIds: [WORKER_A] } });
  const c1 = impostor.cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const r1 = await impostor.fire(c1.id);
  assert.equal(r1.registered, false);
  assert.equal(r1.skippedReason, 'publisher-identity-mismatch');
  assert.equal(impostor.cloud.tip(), GENESIS_COMMIT, '身份不符时不得写入任何状态');

  // 正文自报 principal 是允许账户也没用：envelope 作者不在 allowedGitHubAccounts 即拒绝。
  const { cloud, fire } = setup();
  const outsider = cloud.addComment({ body: v2CommentBody('claim', { principal: String(WORKER_A) }), userId: 7777 });
  const report = await fire(outsider.id);
  assert.equal(report.registered, true);
  const processing = report.processed.find(item => item.commentId === outsider.id)!;
  assert.equal(processing.outcome, 'rejected');
  assert.equal(processing.reason, 'principal-not-allowed');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.phase, 'awaiting-claim');
});

test('跨账户与同账户并发下 claim 唯一；已领取待开工与执行中分开', async () => {
  const { cloud, fire } = setup();
  const a = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'req-a' }), userId: WORKER_A });
  const b = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'req-b' }), userId: WORKER_B });
  const second = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'req-a2' }), userId: WORKER_A });

  const reportB = await fire(b.id); // 触发评论是 B，但扫描必须按稳定 ID 顺序处理 A、B、同账户第二实例
  const byComment = new Map(reportB.processed.map(item => [item.commentId, item]));
  assert.equal(byComment.get(a.id)!.outcome, 'accepted');
  assert.equal(byComment.get(b.id)!.outcome, 'rejected');
  assert.equal(byComment.get(b.id)!.reason, 'already-claimed');
  assert.equal(byComment.get(second.id)!.outcome, 'rejected', '同账户另一实例不能接管');

  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'claimed', 'claim 确认只是已领取待开工，不是执行中');
  assert.equal(state.claim!.principal, String(WORKER_A));
  assert.equal(state.claim!.epoch, 1);
  assert.equal(state.claim!.claimId, 'claim-work-1-r1-e1');
  assert.equal(state.claim!.leaseDeadline, iso(clock.t + 30 * 60_000), '默认 30 分钟 lease');

  const start = cloud.addComment({ body: v2CommentBody('start', { requestId: 'req-start', claimId: state.claim!.claimId, epoch: 1 }), userId: WORKER_A });
  await fire(start.id);
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.phase, 'running', 'start 后才进入执行中');

  // B 事后重放自己的 claim：不追溯替换已确认结果。
  const replay = await fire(b.id);
  const dup = replay.processed.find(item => item.commentId === b.id);
  assert.equal(dup, undefined, '已处理评论不得被再次裁定');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.claim!.principal, String(WORKER_A));
});

test('renew 不超过 grant；release 保留事实并结束占用；到期不复活', async () => {
  const register = makeRegister({ validUntil: '2026-11-30T10:45:00.000Z' });
  const { cloud, fire } = setup({ register });
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'req-c' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.claim!.leaseDeadline, '2026-11-30T10:30:00.000Z', '默认 30 分钟 lease');

  clock.t = Date.parse('2026-11-30T10:20:00.000Z');
  const renew = cloud.addComment({ body: v2CommentBody('renew', { requestId: 'req-r', claimId, epoch: 1 }), userId: WORKER_A });
  const renewReport = await fire(renew.id);
  assert.equal(renewReport.processed[0]!.outcome, 'accepted');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.claim!.leaseDeadline, '2026-11-30T10:45:00.000Z', '续租封顶在 grant 截止');

  clock.t = Date.parse('2026-11-30T11:00:00.000Z'); // grant 已过期
  const release = cloud.addComment({ body: v2CommentBody('release', { requestId: 'req-rel', claimId, epoch: 1 }), userId: WORKER_A });
  const releaseReport = await fire(release.id);
  assert.equal(releaseReport.processed[0]!.outcome, 'rejected');
  assert.equal(releaseReport.processed[0]!.reason, 'grant-expired');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.phase, 'expired', '超过 grant 后进入到期终局，不复活');

  const reClaim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'req-late-claim' }), userId: WORKER_B });
  const lateReport = await fire(reClaim.id);
  assert.equal(lateReport.processed[0]!.outcome, 'rejected');
  assert.equal(lateReport.processed[0]!.reason, 'work-closed');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.history.some(entry => entry.kind === 'late-request'), true, '迟到请求另存历史');
});

test('release 后占用结束可再领取；question 只收件不改阶段', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'q-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  const question = cloud.addComment({ body: v2CommentBody('question', { requestId: 'q-question' }), userId: WORKER_A });
  await fire(question.id);
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.phase, 'claimed');
  const release = cloud.addComment({ body: v2CommentBody('release', { requestId: 'q-release', claimId, epoch: 1 }), userId: WORKER_A });
  await fire(release.id);
  let state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'awaiting-claim');
  assert.equal(state.history.some(entry => entry.kind === 'closed-claim'), true);
  const claim2 = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'q-claim2' }), userId: WORKER_B });
  await fire(claim2.id);
  state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.claim!.principal, String(WORKER_B));
  assert.equal(state.claim!.epoch, 2, 'epoch 单调递增，旧 epoch 不可复用');
});

test('deliver 结束占用进入已交付待核验；已交付不能因 claim 结束而重领', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'd-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  const deliver = cloud.addComment({
    body: `合成报告正文 SENTINEL\n${v2CommentBody('deliver', { requestId: 'd-deliver', claimId, epoch: 1, deliveryId: 'delivery-1', facts: { done: ['完成'], notDone: [], failed: [], unknown: [] } })}`,
    userId: WORKER_A,
  });
  const report = await fire(deliver.id);
  assert.equal(report.processed[0]!.outcome, 'accepted');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'delivered');
  assert.equal(state.deliveries.length, 1);
  assert.equal(state.deliveries[0]!.deliveryId, 'delivery-1');
  assert.equal(state.deliveries[0]!.acceptedAt, iso(clock.t), 'acceptedAt=状态提交时刻');
  assert.ok(state.deliveries[0]!.commentCreatedAt, '评论 createdAt 另记');

  const reClaim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'd-reclaim' }), userId: WORKER_B });
  const reReport = await fire(reClaim.id);
  assert.equal(reReport.processed[0]!.outcome, 'rejected');
  assert.equal(reReport.processed[0]!.reason, 'delivered-not-reclaimable');
});

test('supplement 是同 Issue 新 revision；旧失败/claim/交付保留；cancel/review 终止后续资格', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 's-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  const deliver = cloud.addComment({
    body: `交付正文\n${v2CommentBody('deliver', { requestId: 's-deliver', claimId, epoch: 1, deliveryId: 'delivery-1', facts: { done: [], notDone: [], failed: ['失败项保留'], unknown: ['UNKNOWN 保留'] } })}`,
    userId: WORKER_A,
  });
  await fire(deliver.id);
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.phase, 'delivered');

  // 执行者不能发控制请求；只有 publisher 可以。
  const fakeSupplement = cloud.addComment({ body: v2CommentBody('supplement', { requestId: 's-fake' }), userId: WORKER_A });
  const fakeReport = await fire(fakeSupplement.id);
  assert.equal(fakeReport.processed[0]!.outcome, 'rejected');
  assert.equal(fakeReport.processed[0]!.reason, 'principal-not-allowed');

  const supplement = cloud.addComment({ body: v2CommentBody('supplement', { requestId: 's-sup', revision: 1 }), userId: PUBLISHER_ID });
  const supReport = await fire(supplement.id);
  assert.equal(supReport.processed[0]!.outcome, 'accepted');
  let state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.revision, 2);
  assert.equal(state.phase, 'awaiting-claim');
  assert.equal(state.deliveries.length, 1, '旧交付保留');
  assert.equal(state.deliveries[0]!.facts!.failed[0], '失败项保留');
  assert.equal(state.deliveries[0]!.facts!.unknown[0], 'UNKNOWN 保留');
  assert.equal(state.history.some(entry => entry.kind === 'revision-superseded'), true);

  // 旧 revision 的迟到事件不追溯替换。
  const oldRevision = cloud.addComment({ body: v2CommentBody('claim', { requestId: 's-old', revision: 1 }), userId: WORKER_B });
  const oldReport = await fire(oldRevision.id);
  assert.equal(oldReport.processed[0]!.outcome, 'rejected');
  assert.equal(oldReport.processed[0]!.reason, 'revision-mismatch');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.revision, 2);

  // review 必须显式携带 accepted/rejected；没有 decision 的旧格式只留痕，不授控制资格。
  const missingDecision = cloud.addComment({ body: v2CommentBody('review', { requestId: 's-review-missing', revision: 2, deliveryId: 'delivery-1' }), userId: PUBLISHER_ID });
  const missingDecisionReport = await fire(missingDecision.id);
  assert.equal(missingDecisionReport.processed[0]!.outcome, 'trace');
  assert.equal(missingDecisionReport.processed[0]!.reason, 'protocol-invalid');

  // A revision-2 review may not accept revision-1 bytes or end its new claim.
  const review = cloud.addComment({ body: v2CommentBody('review', { requestId: 's-review', revision: 2, deliveryId: 'delivery-1', decision: 'accepted' }), userId: PUBLISHER_ID });
  const reviewReport = await fire(review.id);
  assert.equal(reviewReport.processed[0]!.outcome, 'rejected');
  assert.equal(reviewReport.processed[0]!.reason, 'delivery-unknown');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.phase, 'awaiting-claim');
  const nextClaim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 's-r2-claim', revision: 2 }), userId: WORKER_A });
  await fire(nextClaim.id);
  const active = cloud.stateAt(null, cloud.issue.number)!.claim!;
  const nextDelivery = cloud.addComment({ body: `修订二交付正文\n${v2CommentBody('deliver', { requestId: 's-r2-deliver', revision: 2, claimId: active.claimId, epoch: active.epoch, deliveryId: 'delivery-2' })}`, userId: WORKER_A });
  await fire(nextDelivery.id);
  const currentReview = cloud.addComment({ body: v2CommentBody('review', { requestId: 's-r2-review', revision: 2, deliveryId: 'delivery-2', decision: 'accepted' }), userId: PUBLISHER_ID });
  assert.equal((await fire(currentReview.id)).processed[0]!.outcome, 'accepted');
  state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'accepted');
  assert.equal(state.controls.find(control => control.kind === 'review')!.decision, 'accepted');
  const afterReview = cloud.addComment({ body: v2CommentBody('claim', { requestId: 's-after', revision: 2 }), userId: WORKER_A });
  const afterReport = await fire(afterReview.id);
  assert.equal(afterReport.processed[0]!.outcome, 'rejected');
  assert.equal(afterReport.processed[0]!.reason, 'work-closed');
});

test('review rejected ends the work and claim without creating a new revision or erasing delivery history', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'rj-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  const deliver = cloud.addComment({ body: `正文\n${v2CommentBody('deliver', { requestId: 'rj-deliver', claimId, epoch: 1, deliveryId: 'rj-delivery-1' })}`, userId: WORKER_A });
  await fire(deliver.id);
  const review = cloud.addComment({ body: v2CommentBody('review', { requestId: 'rj-review', deliveryId: 'rj-delivery-1', decision: 'rejected' }), userId: PUBLISHER_ID });
  const report = await fire(review.id);
  assert.equal(report.processed[0]!.outcome, 'accepted');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'rejected');
  assert.equal(state.revision, 1);
  assert.equal(state.deliveries.length, 1);
  assert.equal(state.controls.find(control => control.kind === 'review')!.decision, 'rejected');
  const late = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'rj-after' }), userId: WORKER_A });
  const lateReport = await fire(late.id);
  assert.equal(lateReport.processed[0]!.outcome, 'rejected');
  assert.equal(lateReport.processed[0]!.reason, 'work-closed');
  const supplement = cloud.addComment({ body: v2CommentBody('supplement', { requestId: 'rj-no-revival', deliveryId: 'rj-delivery-1' }), userId: PUBLISHER_ID });
  const supplementReport = await fire(supplement.id);
  assert.equal(supplementReport.processed[0]!.outcome, 'rejected');
  assert.equal(supplementReport.processed[0]!.reason, 'work-closed');
  const after = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(after.revision, 1);
  assert.equal(after.phase, 'rejected');
  assert.equal(after.claim, null);
});

test('cloud state capacity fails closed instead of growing without a bound', async () => {
  const { cloud, fire } = setup();
  const initial = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'capacity-initial' }), userId: WORKER_A });
  await fire(initial.id);
  const state = cloud.stateAt(null, cloud.issue.number)!;
  state.events = Array.from({ length: 10_000 }, () => ({ seq: 1, commentId: 1, commentStatus: 'created' as const, kind: 'request' as const, acceptedAt: iso(clock.t), runId: 'run-1', eventId: 'event-run-1' }));
  const request = { action: 'claim' as const, workId: 'work-1', revision: 1, requestId: 'capacity', principal: String(WORKER_A), commentText: '', commentTextSha256: 'a'.repeat(64), requestHash: 'b'.repeat(64), commentId: 999, commentCreatedAt: iso(clock.t) };
  assert.throws(() => applyCloudWorkRequest(state, request, { acceptedAt: iso(clock.t), nowMillis: clock.t, leaseMinutes: 30, run: makeRun('run-1') }), (error: unknown) => (error as { code?: string }).code === 'cloud_receiver_state_full');
  assert.equal(state.events.length, 10_000, 'a full state cannot append another event');
});

test('cancel 由 publisher 终止；执行者请求与迟到评论只入历史', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'c-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const cancel = cloud.addComment({ body: v2CommentBody('cancel', { requestId: 'c-cancel' }), userId: PUBLISHER_ID });
  const report = await fire(cancel.id);
  assert.equal(report.processed[0]!.outcome, 'accepted');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'cancelled');
  assert.equal(state.history.some(entry => entry.kind === 'closed-claim'), true);
  const late = cloud.addComment({ body: v2CommentBody('start', { requestId: 'c-late', claimId: 'claim-work-1-r1-e1', epoch: 1 }), userId: WORKER_A });
  const lateReport = await fire(late.id);
  assert.equal(lateReport.processed[0]!.outcome, 'rejected');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.phase, 'cancelled');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.history.some(entry => entry.kind === 'late-request'), true);
});

test('edited/deleted 评论只留痕：不授新 requestId/action、不撤销已确认事实', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'e-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;

  // 把已确认的 claim 评论编辑成 release：只留痕，claim 仍然有效。
  cloud.editComment(claim.id, v2CommentBody('release', { requestId: 'e-hijack', claimId, epoch: 1 }));
  const editedReport = await fire(claim.id, 'edited');
  const trace = editedReport.processed.find(item => item.commentId === claim.id)!;
  assert.equal(trace.outcome, 'trace');
  let state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.claim!.claimId, claimId);
  assert.equal(state.claim!.status, 'active');
  assert.equal(state.events.some(event => event.commentId === claim.id && event.kind === 'comment-trace'), true);
  assert.equal(state.receipts.some(receipt => receipt.requestId === 'e-hijack'), false, '编辑不得授予新 requestId');

  // 未处理过的评论被编辑后到达：同样只留痕，即使正文含合法 claim。
  const fresh = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'e-fresh' }), userId: WORKER_B });
  cloud.editComment(fresh.id, v2CommentBody('claim', { requestId: 'e-fresh-2' }));
  const freshReport = await fire(fresh.id, 'edited');
  assert.equal(freshReport.processed.find(item => item.commentId === fresh.id)!.outcome, 'trace');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.claim!.principal, String(WORKER_A));

  // 删除同样只留痕。
  const deleted = cloud.addComment({ body: v2CommentBody('question', { requestId: 'e-del' }), userId: WORKER_A });
  cloud.deleteComment(deleted.id);
  const delReport = await fire(deleted.id, 'deleted');
  assert.equal(delReport.processed.find(item => item.commentId === deleted.id)!.outcome, 'trace');
});

test('非法协议评论留痕且无回执；PR 事件与非工单 Issue 被排除', async () => {
  const { cloud, fire } = setup();
  const bad = cloud.addComment({ body: '```optracall-work/v2\n{"protocol":"optracall-work/v2","action":"claim"}\n```', userId: WORKER_A });
  const badReport = await fire(bad.id);
  assert.equal(badReport.processed[0]!.outcome, 'trace');
  assert.equal(badReport.processed[0]!.reason, 'protocol-invalid');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.receipts.length, 0);

  const pr = setup({ issueOverrides: { isPullRequest: true } });
  const prComment = pr.cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const prReport = await pr.fire(prComment.id);
  assert.equal(prReport.skippedReason, 'pull-request');
  assert.equal(pr.cloud.tip(), GENESIS_COMMIT);

  const notWork = setup({ register: null });
  const plainComment = notWork.cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const plainReport = await notWork.fire(plainComment.id);
  assert.equal(plainReport.registered, false);
  assert.equal(plainReport.skippedReason, 'register-invalid');
  assert.equal(notWork.cloud.tip(), GENESIS_COMMIT);
});

test('错误 workflow/受审代码版本/写者身份的运行被整体拒绝，零写入', async () => {
  const badWorkflow = setup({ runs: [makeRun('run-1', { workflowPath: '.github/workflows/evil.yml' })] });
  let comment = badWorkflow.cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  let report = await badWorkflow.fire(comment.id);
  assert.equal(report.skippedReason, 'run-identity-invalid');
  assert.equal(badWorkflow.cloud.tip(), GENESIS_COMMIT);

  const badSha = setup({ runs: [makeRun('run-1', { reviewedCodeSha: 'f'.repeat(40) })] });
  comment = badSha.cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  report = await badSha.fire(comment.id);
  assert.equal(report.skippedReason, 'run-identity-invalid');

  const badWriter = setup({ runs: [makeRun('run-1', { writerId: '8888' })] });
  comment = badWriter.cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  report = await badWriter.fire(comment.id);
  assert.equal(report.skippedReason, 'run-identity-invalid');

  const unknownRun = setup();
  comment = unknownRun.cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  report = await unknownRun.fire(comment.id, 'created', 'run-missing');
  assert.equal(report.skippedReason, 'run-identity-invalid');
  assert.equal(unknownRun.cloud.tip(), GENESIS_COMMIT);
});

test('离线零本地通信：仅内存适配器即可完成领取/开工/交付全链，模块不引入本地 service', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'o-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  const start = cloud.addComment({ body: v2CommentBody('start', { requestId: 'o-start', claimId, epoch: 1 }), userId: WORKER_A });
  await fire(start.id);
  const deliver = cloud.addComment({
    body: `离线交付正文 OFFLINE_SENTINEL\n${v2CommentBody('deliver', { requestId: 'o-deliver', claimId, epoch: 1, deliveryId: 'delivery-offline' })}`,
    userId: WORKER_A,
  });
  const report = await fire(deliver.id);
  assert.equal(report.processed[0]!.outcome, 'accepted');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'delivered');
  assert.equal(state.deliveries[0]!.deliveryId, 'delivery-offline');

  // 静态边界：模块只允许依赖外派协议/类型文件与 node:crypto，绝不引入本地 service/store/fs/网络/子进程。
  const moduleDir = new URL('../src/host/cloud-work-receiver/', import.meta.url);
  for (const file of ['types.ts', 'state.ts', 'cas.ts', 'receiver.ts', 'finalization.ts', 'verified-state.ts', 'state-path.ts']) {
    const source = readFileSync(fileURLToPath(new URL(file, moduleDir)), 'utf8');
    const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map(match => match[1]!);
    for (const specifier of imports) {
      const allowed = specifier === 'node:crypto'
        || specifier === '../external-work-v2.ts'
        || specifier === '../external-work-types.ts'
        || ['./types.ts', './state.ts', './cas.ts', './receiver.ts', './finalization.ts', './verified-state.ts', './state-path.ts'].includes(specifier);
      assert.ok(allowed, `cloud-work-receiver/${file} 越界依赖 ${specifier}`);
    }
    for (const forbidden of ['child_process', 'node:fs', 'node:http', 'node:https', 'node:net', 'fetch(', 'XMLHttpRequest']) {
      assert.ok(!source.includes(forbidden), `cloud-work-receiver/${file} 不得包含 ${forbidden}`);
    }
  }
});
