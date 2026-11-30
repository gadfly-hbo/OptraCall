/**
 * E12a ACK/恢复/补扫/证明（spec §6.1/§6.3、cloud-receiver-design §4/§6/§7、AB09/AB13）。
 * 覆盖：提交成功丢 ACK、评论成功响应丢失、显式补扫去重不 dispatch、按时接受与晚拉分离、
 * 迟到交付隔离、verifyProof 全矩阵（错误 workflow/写者/代码版本、单父历史、保护撤销保持待核）。
 */
import test from 'node:test';
import { GENESIS_COMMIT } from './cloud-work-receiver-helpers.ts';
import assert from 'node:assert/strict';
import { CloudWorkReceiver } from '../src/host/cloud-work-receiver/receiver.ts';
import {
  createMemoryCloud, makeRegister, receiverConfig, v2CommentBody, makeRun,
  WORKER_A, PUBLISHER_ID, REVIEWED_CODE_SHA, WORKFLOW_PATH, WRITER_ID, REPOSITORY, FIXED_COMMIT,
} from './cloud-work-receiver-helpers.ts';

const clock = { t: Date.parse('2026-11-30T10:00:00.000Z') };
const iso = (ms: number) => new Date(ms).toISOString();

function setup(register = makeRegister()) {
  clock.t = Date.parse('2026-11-30T10:00:00.000Z');
  const cloud = createMemoryCloud({ register });
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => clock.t }), cloud.adapter);
  const fire = (commentId: number, envelope: 'created' | 'edited' | 'deleted' = 'created') =>
    receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId, envelope, runId: 'run-1' });
  const rescan = () => receiver.rescanIssue({ issueNumber: cloud.issue.number, runId: 'run-1' });
  return { cloud, receiver, fire, rescan };
}

test('提交成功但 ACK 丢失：恢复只核原提交与回执并补同一通知，不重新分配资格', async () => {
  const { cloud, fire, rescan } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'ack-lost' }), userId: WORKER_A });
  cloud.hooks.createCommentMode = 'throw'; // 状态提交成功，确认评论响应丢失
  const r1 = await fire(claim.id);
  assert.equal(r1.processed[0]!.outcome, 'accepted');
  const stateAfterCommit = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(stateAfterCommit.claim!.claimId, 'claim-work-1-r1-e1', '资格已在丢失 ACK 前持久化');
  assert.equal(cloud.ackComments().length, 0);

  cloud.hooks.createCommentMode = 'ok';
  const report = await rescan(); // 下一次事件/补扫恢复
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.claim!.claimId, 'claim-work-1-r1-e1', '不得重新分配资格');
  assert.equal(state.claim!.epoch, 1);
  assert.equal(state.receipts.filter(receipt => receipt.requestId === 'ack-lost').length, 1);
  const acks = cloud.ackComments().filter(item => item.payload.requestId === 'ack-lost');
  assert.equal(acks.length, 1, '恰好补发一份同一通知');
  assert.equal(acks[0]!.payload.outcome, 'accepted');
  assert.equal(acks[0]!.payload.seq, stateAfterCommit.receipts.find(receipt => receipt.requestId === 'ack-lost')!.seq);
  const ackCommit = acks[0]!.payload.stateCommit as string;
  assert.ok(cloud.commits.has(ackCommit), 'ACK 引用的状态提交真实存在');
  assert.ok(cloud.commits.get(ackCommit)!.message.includes('ack-lost'));
  // 恢复运行没有第二次处理该评论。
  assert.equal(report.processed.filter(item => item.commentId === claim.id && item.outcome === 'accepted').length, 0);
});

test('a lost conflict ACK is recovered from the persisted conflict event without issuing a second claim', async () => {
  const { cloud, fire, rescan } = setup();
  const original = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'ack-conflict' }), userId: WORKER_A });
  await fire(original.id);
  const replay = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'ack-conflict', agentInstance: 'other-instance' }), userId: WORKER_A });
  cloud.hooks.createCommentMode = 'throw';
  const report = await fire(replay.id);
  assert.equal(report.processed[0]!.outcome, 'conflict');
  assert.equal(report.processed[0]!.ack, undefined);
  cloud.hooks.createCommentMode = 'ok';
  await rescan();
  const conflictAcks = cloud.ackComments().filter(item => item.payload.requestId === 'ack-conflict' && item.payload.outcome === 'conflict');
  assert.equal(conflictAcks.length, 1, 'the lost conflict confirmation is restored exactly once');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.claim!.epoch, 1, 'conflict recovery cannot issue a second claim');
  assert.equal(state.receipts.filter(receipt => receipt.requestId === 'ack-conflict').length, 1, 'the original receipt is not duplicated');
});

test('评论已创建但响应不明：重读核定既有 ACK，不双发通知、不双发状态', async () => {
  const { cloud, fire, rescan } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'ack-unknown' }), userId: WORKER_A });
  cloud.hooks.createCommentMode = 'create-then-throw'; // 评论实际已创建，响应丢失
  await fire(claim.id);
  assert.equal(cloud.ackComments().filter(item => item.payload.requestId === 'ack-unknown').length, 1);
  cloud.hooks.createCommentMode = 'ok';
  const stateBefore = cloud.stateAt(null, cloud.issue.number)!;
  await rescan();
  await rescan();
  assert.equal(cloud.ackComments().filter(item => item.payload.requestId === 'ack-unknown').length, 1, '不得重复发布');
  const stateAfter = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(stateAfter.claim!.claimId, stateBefore.claim!.claimId);
  assert.equal(stateAfter.receipts.length, stateBefore.receipts.length);
});

test('补扫按稳定评论 ID 处理全部未处理合法评论并去重；不 dispatch、不产生新资格', async () => {
  const { cloud, receiver, rescan } = setup();
  // 队列丢事件：三条评论都没有触发过运行。
  const q1 = cloud.addComment({ body: v2CommentBody('question', { requestId: 'scan-q' }), userId: WORKER_A });
  const q2 = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'scan-claim' }), userId: WORKER_A });
  const q3 = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'scan-claim-b' }), userId: 7777 });
  const report = await rescan();
  const byId = new Map(report.processed.map(item => [item.commentId, item]));
  assert.equal(byId.get(q1.id)!.outcome, 'accepted');
  assert.equal(byId.get(q2.id)!.outcome, 'accepted');
  assert.equal(byId.get(q3.id)!.outcome, 'rejected');
  assert.ok(q1.id < q2.id && q2.id < q3.id, '稳定 ID 顺序');
  assert.equal(report.processed.map(item => item.commentId).join(','), [q1.id, q2.id, q3.id].join(','), '按 ID 升序处理');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.claim!.principal, String(WORKER_A));

  // 再次补扫：全部去重，无新提交、无新评论（除恢复缺失 ACK 外零外发）。
  const tipBefore = cloud.tip();
  const commentsBefore = cloud.comments.length;
  const again = await rescan();
  assert.equal(again.processed.length, 0);
  assert.equal(cloud.tip(), tipBefore, '幂等补扫不产生新状态提交');
  assert.equal(cloud.comments.length, commentsBefore, '幂等补扫不产生新评论');
  // rescan 不是 dispatch：不触发任何 workflow/运行。
  assert.equal(cloud.runs.size, 1);
  void receiver;
});

test('按时接受以云端 acceptedAt 为准：Actions 排队后处理仍按时，晚拉取不改判；迟到交付隔离', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'time-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  // 评论创建于 lease 内，但 Actions 排队 20 分钟后才处理：acceptedAt=状态提交时刻，仍在 lease 内 → 按时。
  const deliver = cloud.addComment({
    body: `交付正文\n${v2CommentBody('deliver', { requestId: 'time-deliver', claimId, epoch: 1, deliveryId: 'delivery-t', files: [{ repo: REPOSITORY, commit: FIXED_COMMIT, path: 'reports/a.md', bytes: 10, sha256: 'e'.repeat(64), mediaType: 'text/markdown' }] })}`,
    userId: WORKER_A,
    createdAt: iso(clock.t + 5 * 60_000),
  });
  clock.t = Date.parse('2026-11-30T10:25:00.000Z');
  const onTime = await fire(deliver.id);
  assert.equal(onTime.processed[0]!.outcome, 'accepted');
  const delivery = cloud.stateAt(null, cloud.issue.number)!.deliveries[0]!;
  assert.equal(delivery.acceptedAt, iso(clock.t), 'acceptedAt=状态提交时刻');
  assert.equal(delivery.commentCreatedAt, iso(Date.parse('2026-11-30T10:05:00.000Z')), '评论 createdAt 另记');
  assert.notEqual(delivery.acceptedAt, delivery.commentCreatedAt);

  // 本地几小时后才拉取（只读）：acceptedAt 不变，不因当前时间改判迟到。
  clock.t = Date.parse('2026-11-30T18:00:00.000Z');
  const { receiver } = { receiver: new CloudWorkReceiver(receiverConfig({ now: () => clock.t }), cloud.adapter) };
  const projection = await receiver.readState(cloud.issue.number);
  assert.equal(projection.state!.deliveries[0]!.acceptedAt, delivery.acceptedAt);
  assert.equal(projection.state!.phase, 'delivered');

  // 真正逾期的提交：处理时刻已过 lease → 隔离为迟到，不进入 deliveries，不假装接受。
  const late = setup();
  const lateClaim = late.cloud.addComment({ body: v2CommentBody('claim', { requestId: 'late-claim' }), userId: WORKER_A });
  await late.fire(lateClaim.id);
  const lateClaimId = late.cloud.stateAt(null, late.cloud.issue.number)!.claim!.claimId;
  clock.t = Date.parse('2026-11-30T12:00:00.000Z'); // lease 10:30 已过
  const lateDeliver = late.cloud.addComment({
    body: `迟交正文\n${v2CommentBody('deliver', { requestId: 'late-deliver', claimId: lateClaimId, epoch: 1, deliveryId: 'delivery-late' })}`,
    userId: WORKER_A,
  });
  const lateReport = await late.fire(lateDeliver.id);
  assert.equal(lateReport.processed[0]!.outcome, 'late');
  assert.equal(lateReport.processed[0]!.reason, 'lease-expired');
  const lateState = late.cloud.stateAt(null, late.cloud.issue.number)!;
  assert.equal(lateState.deliveries.length, 0, '迟到提交不进入有效交付');
  assert.equal(lateState.phase, 'expired');
  const lateEntry = lateState.history.find(entry => entry.kind === 'late-delivery')!;
  assert.equal(lateEntry.detail.deliveryId, 'delivery-late', '迟到交付另存历史，事实保留');
});

test('verifyProof：完整证明链通过；错误 workflow/写者/代码版本/合并历史/自报 commit 均不通过', async () => {
  const { cloud, receiver, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'proof-claim' }), userId: WORKER_A });
  const report = await fire(claim.id);
  const stateCommit = report.stateCommit!;

  const ok = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: stateCommit, repository: REPOSITORY });
  assert.equal(ok.outcome, 'verified');
  assert.equal(ok.ready, true);
  assert.equal(ok.stateCommit, stateCommit);
  assert.equal(ok.workflowPath, WORKFLOW_PATH);
  assert.equal(ok.reviewedCodeSha, REVIEWED_CODE_SHA);
  assert.equal(ok.writerId, WRITER_ID);
  assert.equal(ok.runId, 'run-1');
  assert.ok(ok.seq && ok.seq >= 1);
  assert.ok(ok.acceptedAt);

  // 仓库不符。
  const wrongRepo = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: stateCommit, repository: 'evil/other' });
  assert.equal(wrongRepo.outcome, 'invalid');
  assert.equal(wrongRepo.ready, false);

  // 状态里的 workflowPath/代码版本/写者被篡改（伪造提交并快进状态 ref，模拟写者保护失效）。
  const forge = async (mutate: (state: Record<string, unknown>) => void) => {
    const state = JSON.parse(JSON.stringify(cloud.stateAt(stateCommit, cloud.issue.number)!)) as Record<string, unknown>;
    mutate(state);
    const blob = await cloud.adapter.createBlob(JSON.stringify(state));
    const others = (await cloud.adapter.readTree(cloud.commits.get(stateCommit)!.treeSha))
      .filter(entry => !entry.path.startsWith('optracall-cloud-work/'));
    const tree = await cloud.adapter.createTree([{ path: `optracall-cloud-work/issue-${cloud.issue.number}.json`, blobSha: blob }, ...others]);
    const parent = cloud.tip()!;
    const forged = await cloud.adapter.createCommit({ message: cloud.commits.get(stateCommit)!.message, treeSha: tree, parents: [parent] });
    await cloud.adapter.updateRef('refs/heads/optracall-work-state', forged, false);
    return forged;
  };
  const badWorkflowCommit = await forge(state => { (state.lastWriter as Record<string, unknown>).workflowPath = '.github/workflows/evil.yml'; });
  const badWorkflow = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: badWorkflowCommit, repository: REPOSITORY });
  assert.equal(badWorkflow.outcome, 'pending');
  assert.equal(badWorkflow.reason, 'global-tip-unproven');
  assert.equal(badWorkflow.ready, false);

  const badWriterCommit = await forge(state => { (state.lastWriter as Record<string, unknown>).writerId = '7777'; });
  const badWriter = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: badWriterCommit, repository: REPOSITORY });
  assert.equal(badWriter.outcome, 'pending');
  assert.equal(badWriter.reason, 'global-tip-unproven');
  assert.equal(badWriter.ready, false);

  const badShaCommit = await forge(state => { (state.lastWriter as Record<string, unknown>).reviewedCodeSha = 'f'.repeat(40); });
  const badSha = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: badShaCommit, repository: REPOSITORY });
  assert.equal(badSha.outcome, 'pending');
  assert.equal(badSha.reason, 'global-tip-unproven');
  assert.equal(badSha.ready, false);

  // 正文自报 commit / 机器人显示名不够证明：不存在的 commit 保持待核。
  const selfReported = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: 'd'.repeat(40), repository: REPOSITORY });
  assert.equal(selfReported.outcome, 'pending');
  assert.equal(selfReported.ready, false);
});

test('verifyProof：保护撤销/状态缺失、合并及断链均不给可信状态', async () => {
  // 状态 ref 不存在（保护撤销/未初始化）。
  const empty = setup();
  empty.cloud.refs.clear();
  const missing = await empty.receiver.verifyStateProof({ issueNumber: empty.cloud.issue.number, commitSha: 'a1'.padEnd(40, '0'), repository: REPOSITORY });
  assert.equal(missing.outcome, 'pending');
  assert.equal(missing.reason, 'state-ref-missing');
  assert.equal(missing.ready, false);

  const { cloud, receiver, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'hist-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const tip = cloud.tip()!;

  // 合并提交（两个父）混入历史 → invalid。
  const blob = await cloud.adapter.createBlob(JSON.stringify(cloud.stateAt(tip, cloud.issue.number)));
  const tree = await cloud.adapter.createTree([{ path: `optracall-cloud-work/issue-${cloud.issue.number}.json`, blobSha: blob }]);
  const side = await cloud.adapter.createCommit({ message: 'side seq=99 request=x', treeSha: tree, parents: [] });
  const merge = await cloud.adapter.createCommit({ message: cloud.commits.get(tip)!.message, treeSha: tree, parents: [tip, side] });
  await cloud.adapter.updateRef('refs/heads/optracall-work-state', merge, false);
  const mergeResult = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: merge, repository: REPOSITORY });
  assert.equal(mergeResult.outcome, 'pending');
  assert.equal(mergeResult.reason, 'global-tip-unproven');
  assert.equal(mergeResult.ready, false);

  // seq 断链：提交消息 seq 与父链不连续 → invalid。
  const gapCommit = await cloud.adapter.createCommit({ message: 'optracall-work work-1 seq=42 request=gap', treeSha: tree, parents: [merge] });
  await cloud.adapter.updateRef('refs/heads/optracall-work-state', gapCommit, false);
  const gap = await receiver.verifyStateProof({ issueNumber: cloud.issue.number, commitSha: gapCommit, repository: REPOSITORY });
  assert.equal(gap.outcome, 'pending');
  assert.equal(gap.reason, 'global-tip-unproven');
  assert.equal(gap.ready, false);
});

test('run 身份不可读（Actions 元数据缺失）时拒绝处理，零写入', async () => {
  const cloud = createMemoryCloud({ register: makeRegister(), runs: [] });
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => clock.t, trustedWriterIds: [WRITER_ID] }), cloud.adapter);
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'norun' }), userId: WORKER_A });
  const report = await receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: claim.id, envelope: 'created', runId: 'run-1' });
  assert.equal(report.skippedReason, 'run-identity-invalid');
  assert.equal(cloud.tip(), GENESIS_COMMIT);
  // 受信写者集合为空 = 未安装就绪：即使 run 存在也拒绝。
  const cloud2 = createMemoryCloud({ register: makeRegister() });
  const receiver2 = new CloudWorkReceiver(receiverConfig({ now: () => clock.t, trustedWriterIds: [] }), cloud2.adapter);
  const claim2 = cloud2.addComment({ body: v2CommentBody('claim', { requestId: 'norun2' }), userId: WORKER_A });
  const report2 = await receiver2.handleIssueCommentEvent({ issueNumber: cloud2.issue.number, commentId: claim2.id, envelope: 'created', runId: 'run-1' });
  assert.equal(report2.skippedReason, 'run-identity-invalid');
  assert.equal(cloud2.tip(), GENESIS_COMMIT);
  void makeRun;
  void PUBLISHER_ID;
});
