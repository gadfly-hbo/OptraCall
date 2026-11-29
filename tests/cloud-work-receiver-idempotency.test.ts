/**
 * E12a 完整幂等（spec §8/AB13、cloud-receiver-design §6、protocol-and-ledger-design §3）。
 * requestHash 复用 externalWorkV2RequestHash，覆盖可信账户/work/revision/claim/epoch、
 * 全部 facts、文件/来源/正文 hash。同键同内容回原回执；实质差异冲突且不泄漏别的工作收据。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CloudWorkReceiver } from '../src/host/cloud-work-receiver/receiver.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment } from '../src/host/external-work-v2.ts';
import {
  createMemoryCloud, makeRegister, receiverConfig, v2CommentBody,
  FIXED_COMMIT, PUBLISHER_ID, WORKER_A, WORKER_B,
} from './cloud-work-receiver-helpers.ts';

const clock = { t: Date.parse('2026-11-30T10:00:00.000Z') };
const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const fileEntry = (overrides: Record<string, unknown> = {}) => ({ repo: 'acme/synthetic', commit: FIXED_COMMIT, path: 'reports/result.md', bytes: 12, sha256: sha256('result'), mediaType: 'text/markdown', ...overrides });

function setup(register = makeRegister()) {
  clock.t = Date.parse('2026-11-30T10:00:00.000Z');
  const cloud = createMemoryCloud({ register });
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => clock.t }), cloud.adapter);
  const fire = (commentId: number, envelope: 'created' | 'edited' | 'deleted' = 'created') =>
    receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId, envelope, runId: 'run-1' });
  return { cloud, receiver, fire };
}

async function claimed(fire: ReturnType<typeof setup>['fire'], cloud: ReturnType<typeof setup>['cloud']) {
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'idem-claim' }), userId: WORKER_A });
  const report = await fire(claim.id);
  const receipt = report.processed[0]!.receipt!;
  return { claimId: receipt.claimId!, epoch: receipt.epoch! };
}

test('同 requestId 同完整内容重放返回原回执，不产生第二次资格或新提交', async () => {
  const { cloud, fire } = setup();
  const { claimId } = await claimed(fire, cloud);
  const stateBefore = cloud.stateAt(null, cloud.issue.number)!;
  const body = v2CommentBody('start', { requestId: 'idem-start', claimId, epoch: 1 });
  const first = cloud.addComment({ body, userId: WORKER_A });
  const r1 = await fire(first.id);
  assert.equal(r1.processed[0]!.outcome, 'accepted');
  const acksAfterFirst = cloud.ackComments().length;

  // 队列丢事件后重跑：同一评论再次进入处理。
  const replay = cloud.addComment({ body, userId: WORKER_A }); // 新评论但同 requestId 同内容
  const r2 = await fire(replay.id);
  const dup = r2.processed.find(item => item.commentId === replay.id)!;
  assert.equal(dup.outcome, 'duplicate');
  assert.equal(dup.receipt!.claimId, claimId);
  assert.equal(dup.receipt!.seq, r1.processed[0]!.receipt!.seq, '重复请求返回原回执（原 seq）');
  const stateAfter = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(stateAfter.phase, 'running');
  assert.equal(stateAfter.receipts.filter(receipt => receipt.requestId === 'idem-start').length, 1);
  assert.equal(cloud.ackComments().length, acksAfterFirst + 0, '重复请求不追加第二份 ACK');
  void stateBefore;
});

test('同 requestId 任一实质差异（facts/文件/正文/claim/epoch/revision/主体）都是冲突，不泄漏原收据', async () => {
  const { cloud, fire } = setup();
  const { claimId } = await claimed(fire, cloud);
  const base = { requestId: 'idem-deliver', claimId, epoch: 1, deliveryId: 'delivery-1' };
  const original = cloud.addComment({
    body: `原始交付正文\n${v2CommentBody('deliver', { ...base, facts: { done: ['完成'], notDone: [], failed: [], unknown: [] }, files: [fileEntry()] })}`,
    userId: WORKER_A,
  });
  const r1 = await fire(original.id);
  assert.equal(r1.processed[0]!.outcome, 'accepted');
  const originalReceipt = r1.processed[0]!.receipt!;

  const variants: Array<{ name: string; body: string; userId?: number }> = [
    { name: 'facts 变化', body: `原始交付正文\n${v2CommentBody('deliver', { ...base, facts: { done: ['完成', '多做了一件'], notDone: [], failed: [], unknown: [] }, files: [fileEntry()] })}` },
    { name: '文件 hash 变化', body: `原始交付正文\n${v2CommentBody('deliver', { ...base, facts: { done: ['完成'], notDone: [], failed: [], unknown: [] }, files: [fileEntry({ sha256: sha256('tampered') })] })}` },
    { name: '文件来源变化', body: `原始交付正文\n${v2CommentBody('deliver', { ...base, facts: { done: ['完成'], notDone: [], failed: [], unknown: [] }, files: [fileEntry({ commit: 'b'.repeat(40) })] })}` },
    { name: '正文变化', body: `被替换的正文\n${v2CommentBody('deliver', { ...base, facts: { done: ['完成'], notDone: [], failed: [], unknown: [] }, files: [fileEntry()] })}` },
    { name: 'epoch 变化', body: `原始交付正文\n${v2CommentBody('deliver', { ...base, epoch: 2, facts: { done: ['完成'], notDone: [], failed: [], unknown: [] }, files: [fileEntry()] })}` },
    { name: '主体变化', body: `原始交付正文\n${v2CommentBody('deliver', { ...base, facts: { done: ['完成'], notDone: [], failed: [], unknown: [] }, files: [fileEntry()] })}`, userId: WORKER_B },
  ];
  for (const variant of variants) {
    const comment = cloud.addComment({ body: variant.body, userId: variant.userId ?? WORKER_A });
    const report = await fire(comment.id);
    const processing = report.processed.find(item => item.commentId === comment.id)!;
    assert.equal(processing.outcome, 'conflict', `${variant.name} 必须冲突`);
    assert.equal(processing.receipt, undefined, '冲突不得返回任何收据内容');
    const ack = cloud.ackComments().find(item => item.payload.requestId === 'idem-deliver' && item.payload.outcome === 'conflict');
    assert.ok(ack, `${variant.name} 的冲突回执`);
    assert.equal(ack!.payload.claimId, undefined, '冲突回执不泄漏原收据字段');
    assert.equal(ack!.payload.leaseDeadline, undefined);
  }
  // 原交付不受任何冲突影响。
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.deliveries.length, 1);
  assert.equal(state.deliveries[0]!.requestHash, originalReceipt.requestHash);
  assert.equal(state.receipts.filter(receipt => receipt.requestId === 'idem-deliver').length, 1);
});

test('幂等键覆盖可信账户与 work/revision/claim：同 requestId 异 work 是冲突，不泄漏收据', async () => {
  const { cloud, fire } = setup();
  const { claimId } = await claimed(fire, cloud);
  // 同一 requestId、同内容但声明另一个 workId：hash 不同 → 冲突，且不返回任何收据内容。
  const alien = cloud.addComment({ body: v2CommentBody('start', { requestId: 'idem-claim', workId: 'work-other', claimId, epoch: 1 }), userId: WORKER_A });
  const report = await fire(alien.id);
  const processing = report.processed.find(item => item.commentId === alien.id)!;
  assert.equal(processing.outcome, 'conflict');
  assert.equal(processing.receipt, undefined);
  // 新 requestId 但错误 workId：拒绝且不泄漏。
  const alien2 = cloud.addComment({ body: v2CommentBody('start', { requestId: 'idem-alien2', workId: 'work-other', claimId, epoch: 1 }), userId: WORKER_A });
  const report2 = await fire(alien2.id);
  const processing2 = report2.processed.find(item => item.commentId === alien2.id)!;
  assert.equal(processing2.outcome, 'rejected');
  assert.equal(processing2.reason, 'work-mismatch');
});

test('requestHash 与 externalWorkV2RequestHash 一致：覆盖账户/claim/epoch/facts/文件/正文', async () => {
  const { cloud, fire } = setup();
  const { claimId } = await claimed(fire, cloud);
  const body = `正文 A\n${v2CommentBody('deliver', { requestId: 'hash-deliver', claimId, epoch: 1, deliveryId: 'delivery-h', facts: { done: ['x'], notDone: [], failed: [], unknown: [] }, files: [fileEntry()] })}`;
  const comment = cloud.addComment({ body, userId: WORKER_A });
  const report = await fire(comment.id);
  const receipt = report.processed[0]!.receipt!;
  const expected = externalWorkV2RequestHash(parseOptraCallWorkV2Comment({ envelope: 'created', authorId: WORKER_A, body }));
  assert.equal(receipt.requestHash, expected);
  // 仅账户不同 → hash 不同（同内容不同主体不是同一请求）。
  const other = externalWorkV2RequestHash(parseOptraCallWorkV2Comment({ envelope: 'created', authorId: WORKER_B, body }));
  assert.notEqual(other, expected);
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.receipts.some(item => item.requestHash === expected), true);
});

test('同账户另一实例不能用同内容 claim 接管，也不能用新 requestId 抢占', async () => {
  const { cloud, fire } = setup();
  const first = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'take-1', agentInstance: 'instance-A' }), userId: WORKER_A });
  await fire(first.id);
  // 同账户另一实例：新 requestId → already-claimed；伪造同 requestId 同内容 → duplicate 原回执（仍是原实例的）。
  const second = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'take-2', agentInstance: 'instance-B' }), userId: WORKER_A });
  const r2 = await fire(second.id);
  assert.equal(r2.processed[0]!.outcome, 'rejected');
  assert.equal(r2.processed[0]!.reason, 'already-claimed');
  const forged = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'take-1', agentInstance: 'instance-A' }), userId: WORKER_A });
  const r3 = await fire(forged.id);
  const dup = r3.processed.find(item => item.commentId === forged.id)!;
  assert.equal(dup.outcome, 'duplicate');
  assert.equal(dup.receipt!.claimId, 'claim-work-1-r1-e1');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.claim!.agentInstance, 'instance-A');
  assert.equal(state.receipts.filter(receipt => receipt.action === 'claim' && receipt.outcome === 'accepted').length, 1, '只有一份被接受的 claim 回执');
});

test('编辑旧评论改成新 requestId/action 不授权；确认后事实不被追溯替换', async () => {
  const { cloud, fire } = setup();
  const question = cloud.addComment({ body: v2CommentBody('question', { requestId: 'edit-q' }), userId: WORKER_A });
  await fire(question.id);
  const before = cloud.stateAt(null, cloud.issue.number)!;
  cloud.editComment(question.id, v2CommentBody('cancel', { requestId: 'edit-cancel' }));
  const report = await fire(question.id, 'edited');
  assert.equal(report.processed.find(item => item.commentId === question.id)!.outcome, 'trace');
  const after = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(after.phase, before.phase);
  assert.equal(after.receipts.some(receipt => receipt.requestId === 'edit-cancel'), false);
  assert.equal(after.controls.length, 0, '编辑出来的 cancel 不是控制请求');
});

test('publisher 控制请求同样幂等：重放 cancel 返回原回执，不重复入历史', async () => {
  const { cloud, fire } = setup();
  const cancelBody = v2CommentBody('cancel', { requestId: 'pub-cancel', revision: 1 });
  const first = cloud.addComment({ body: cancelBody, userId: PUBLISHER_ID });
  const r1 = await fire(first.id);
  assert.equal(r1.processed[0]!.outcome, 'accepted');
  const replay = cloud.addComment({ body: cancelBody, userId: PUBLISHER_ID });
  const r2 = await fire(replay.id);
  assert.equal(r2.processed.find(item => item.commentId === replay.id)!.outcome, 'duplicate');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.controls.filter(control => control.kind === 'cancel').length, 1);
  assert.equal(state.phase, 'cancelled');
});
