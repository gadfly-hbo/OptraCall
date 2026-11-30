/**
 * E12a 持久 CAS（spec §6.1、cloud-receiver-design §4、cloud-receiver-research Git references）。
 * 覆盖：404 初始化 0 parent、单父历史、force 永不为 true、422 冲突重读重算不覆盖、
 * 并发唯一 claim、seq/提交消息/证明字段、先持久后 ACK。
 */
import test from 'node:test';
import { GENESIS_COMMIT } from './cloud-work-receiver-helpers.ts';
import assert from 'node:assert/strict';
import { CloudWorkReceiver } from '../src/host/cloud-work-receiver/receiver.ts';
import { CLOUD_WORK_STATE_REF } from '../src/host/cloud-work-receiver/types.ts';
import { findCommitBySeq, cloudStatePath, cloudStateCommitMessage } from '../src/host/cloud-work-receiver/cas.ts';
import {
  createMemoryCloud, makeRegister, makeIssueBody, receiverConfig, v2CommentBody,
  WORKER_A, WORKER_B, PUBLISHER_ID, REPOSITORY, WORKFLOW_PATH, REVIEWED_CODE_SHA, WRITER_ID,
} from './cloud-work-receiver-helpers.ts';

const clock = { t: Date.parse('2026-11-30T10:00:00.000Z') };

function setup(register = makeRegister()) {
  clock.t = Date.parse('2026-11-30T10:00:00.000Z');
  const cloud = createMemoryCloud({ register });
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => clock.t }), cloud.adapter);
  const fire = (commentId: number, envelope: 'created' | 'edited' | 'deleted' = 'created') =>
    receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId, envelope, runId: 'run-1' });
  return { cloud, receiver, fire };
}

test('从维护者预装的空 genesis 开始；每次运行提交都是单父快进', async () => {
  const { cloud, fire } = setup();
  assert.equal(cloud.refs.get(CLOUD_WORK_STATE_REF), GENESIS_COMMIT);
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'cas-claim' }), userId: WORKER_A });
  await fire(claim.id);

  // 沿 tip 走完整历史：根提交 0 parent，其余恰好 1 parent，绝不出现 merge。
  const chain: string[] = [];
  let sha = cloud.tip()!;
  for (;;) {
    const commit = cloud.commits.get(sha)!;
    assert.ok(commit.parents.length <= 1, '单父历史');
    chain.push(sha);
    if (!commit.parents.length) break;
    sha = commit.parents[0]!;
  }
  assert.ok(chain.length >= 2, 'register 初始化提交 + claim 提交');
  const root = cloud.commits.get(chain[chain.length - 1]!)!;
  assert.equal(root.parents.length, 0);
  assert.equal(root.sha, GENESIS_COMMIT, '运行不会创建或替换安装锚点');
  assert.equal(cloud.updateRefCalls.every(call => call.force === false), true, '任何 updateRef 都不得 force');
  assert.equal(cloud.updateRefCalls.every(call => call.ref === CLOUD_WORK_STATE_REF), true);
});

test('提交消息含 workId/seq/requestId；状态含 runId/eventId/workflowPath/reviewedCodeSha/writerId/parentCommit/acceptedAt', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'cas-msg' }), userId: WORKER_A });
  const report = await fire(claim.id);
  const tip = cloud.tip()!;
  const commit = cloud.commits.get(tip)!;
  assert.ok(commit.message.includes('work-1'));
  assert.ok(commit.message.includes('cas-msg'));
  assert.match(commit.message, /seq=\d+/);
  assert.equal(commit.message, cloudStateCommitMessage('work-1', cloud.stateAt(tip, cloud.issue.number)!.seq, 'cas-msg'));

  const state = cloud.stateAt(tip, cloud.issue.number)!;
  assert.equal(state.lastWriter!.runId, 'run-1');
  assert.equal(state.lastWriter!.eventId, 'issue_comment:1');
  assert.equal(state.lastWriter!.workflowPath, WORKFLOW_PATH);
  assert.equal(state.lastWriter!.reviewedCodeSha, REVIEWED_CODE_SHA);
  assert.equal(state.lastWriter!.writerId, WRITER_ID);
  assert.equal(state.lastWriter!.parentCommit, commit.parents[0]!);
  assert.equal(state.lastWriter!.acceptedAt, new Date(clock.t).toISOString());
  assert.equal(state.repository, REPOSITORY);
  assert.equal(report.stateCommit, tip);
  assert.equal(report.seq, state.seq);
  assert.equal(cloudStatePath(cloud.issue.number), `optracall-cloud-work/issue-${cloud.issue.number}.json`);
});

test('422 冲突触发重读重算：后到请求在新 tip 上落账，绝不覆盖先到结果', async () => {
  const { cloud, fire } = setup();
  // 预置状态（register + claim A 已落账）。
  const a = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'cas-a' }), userId: WORKER_A });
  await fire(a.id);
  const tipBeforeB = cloud.tip()!;

  // B 的 claim 运行时第一次 updateRef 注入 422：处理器必须重读（看到 A 的 claim）再重算落账。
  cloud.hooks.failUpdateRefTimes = 1;
  const b = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'cas-b' }), userId: WORKER_B });
  const report = await fire(b.id);
  const processing = report.processed.find(item => item.commentId === b.id)!;
  assert.equal(processing.outcome, 'rejected');
  assert.equal(processing.reason, 'already-claimed', '重读后必须看到 A 的既有 claim，而不是覆盖它');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.claim!.principal, String(WORKER_A), 'A 的 claim 完好');
  assert.equal(state.receipts.some(receipt => receipt.requestId === 'cas-b'), true, 'B 的拒绝回执也已落账');
  const commitB = cloud.commits.get(cloud.tip()!)!;
  assert.ok(commitB.parents.includes(tipBeforeB), 'B 的提交以 A 之后的 tip 为唯一父');
  assert.equal(cloud.updateRefCalls.every(call => call.force === false), true);
});

test('两个并发 run 竞争同一 claim：CAS 只放行一个胜者，败者重算为拒绝', async () => {
  const { cloud, receiver } = setup();
  const a = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'race-a' }), userId: WORKER_A });
  const b = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'race-b' }), userId: WORKER_B });
  // 两个 run 并发进入：都基于同一旧 tip 读取，先提交者胜，后提交者收 422 后重读重算。
  const [reportA, reportB] = await Promise.all([
    receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: a.id, envelope: 'created', runId: 'run-1' }),
    receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: b.id, envelope: 'created', runId: 'run-1' }),
  ]);
  const outcomes = [
    reportA.processed.filter(item => [a.id, b.id].includes(item.commentId)).map(item => item.outcome),
    reportB.processed.filter(item => [a.id, b.id].includes(item.commentId)).map(item => item.outcome),
  ].flat();
  const accepted = outcomes.filter(outcome => outcome === 'accepted');
  assert.equal(accepted.length, 1, `并发下恰好一个 claim 被接受：${JSON.stringify(outcomes)}`);
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.receipts.filter(receipt => receipt.action === 'claim' && receipt.outcome === 'accepted').length, 1);
  assert.equal(state.claimEpochCounter, 1);
});

test('seq 沿单父历史严格递增且与提交一一对应；findCommitBySeq 可定位历史提交', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'seq-claim' }), userId: WORKER_A });
  await fire(claim.id);
  const claimId = cloud.stateAt(null, cloud.issue.number)!.claim!.claimId;
  const start = cloud.addComment({ body: v2CommentBody('start', { requestId: 'seq-start', claimId, epoch: 1 }), userId: WORKER_A });
  await fire(start.id);
  const cancel = cloud.addComment({ body: v2CommentBody('cancel', { requestId: 'seq-cancel' }), userId: PUBLISHER_ID });
  await fire(cancel.id);

  const seqs: number[] = [];
  let sha = cloud.tip()!;
  for (;;) {
    const commit = cloud.commits.get(sha)!;
    if (commit.sha === GENESIS_COMMIT) break;
    const match = commit.message.match(/seq=(\d+)/)!;
    seqs.push(Number(match[1]));
    if (!commit.parents.length) break;
    sha = commit.parents[0]!;
  }
  for (let i = 0; i < seqs.length - 1; i += 1) assert.equal(seqs[i], seqs[i + 1]! + 1, 'seq 每次提交 +1，无跳号');

  const target = seqs[seqs.length - 2]!;
  const receipt = cloud.stateAt(null, cloud.issue.number)!.receipts.find(item => item.seq === target)!;
  const found = await findCommitBySeq(cloud.adapter, cloud.tip()!, target, { repository: REPOSITORY, issue: cloud.issue.number, workId: 'work-1', requestId: receipt.requestId, requestHash: receipt.requestHash, receipt });
  assert.ok(found);
  assert.ok(found!.message.includes(`seq=${target}`));
});

test('状态文件按 Issue 分路径共存：其他工单的 tree 条目在提交中保留', async () => {
  const cloud = createMemoryCloud({ register: makeRegister() });
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => clock.t }), cloud.adapter);
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'tree-claim' }), userId: WORKER_A });
  await receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: claim.id, envelope: 'created', runId: 'run-1' });
  // A second real registered Issue writes and seals its own seq=0 on the shared ref.
  const otherRegister = makeRegister({ workId: 'work-99' });
  const second = new CloudWorkReceiver(receiverConfig({ now: () => clock.t }), {
    ...cloud.adapter,
    readIssue: async number => number === 99 ? { ...cloud.issue, number: 99, body: makeIssueBody(otherRegister) } : cloud.adapter.readIssue(number),
    readComments: async number => number === 99 ? [] : cloud.adapter.readComments(number),
  });
  await second.rescanIssue({ issueNumber: 99, runId: 'run-1' });

  // 本工单的下一个提交必须保留 issue-99 文件。
  const start = cloud.addComment({ body: v2CommentBody('start', { requestId: 'tree-start', claimId: 'claim-work-1-r1-e1', epoch: 1 }), userId: WORKER_A });
  await receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: start.id, envelope: 'created', runId: 'run-1' });
  const entries = await cloud.adapter.readTree(cloud.commits.get(cloud.tip()!)!.treeSha);
  assert.ok(entries.some(entry => entry.path === cloudStatePath(99)), '其他工单状态文件不得被覆盖或丢弃');
  assert.ok(entries.some(entry => entry.path === cloudStatePath(cloud.issue.number)));
});

test('先持久后 ACK：确认评论只在其状态提交成功后出现，且引用准确 stateCommit/seq/requestId/outcome', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'ack-order' }), userId: WORKER_A });
  const calls: string[] = [];
  const originalCreateComment = cloud.adapter.createComment;
  cloud.adapter.createComment = async (issueNumber, body) => {
    calls.push(`comment@${cloud.tip() ?? 'none'}`);
    return originalCreateComment(issueNumber, body);
  };
  const report = await fire(claim.id);
  assert.equal(report.processed[0]!.outcome, 'accepted');
  assert.equal(calls.length > 0, true, '必须发布确认评论');
  const tipAtAck = calls[0]!.slice('comment@'.length);
  assert.notEqual(tipAtAck, 'none');
  const ack = cloud.ackComments().find(item => item.payload.requestId === 'ack-order')!;
  assert.equal(ack.payload.stateCommit, tipAtAck, 'ACK 引用其收据所在的状态提交');
  assert.equal(ack.payload.seq, report.processed[0]!.receipt!.seq);
  assert.equal(ack.payload.outcome, 'accepted');
  assert.equal(ack.payload.claimId, 'claim-work-1-r1-e1');
  assert.ok(ack.payload.leaseDeadline);
  // ACK 评论不是 v2 请求块，后续扫描不会把它当输入。
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.events.some(event => event.kind === 'request' && event.principal === String(WRITER_ID)), false);
});

for (const action of ['deliver', 'renew', 'start'] as const) test(`post-CAS ${action} crossing the OLD lease stays unsealed/pending; later rescan cannot launder it`, async () => {
  const { cloud, fire } = setup();
  const claimComment = cloud.addComment({ body: v2CommentBody('claim', { requestId: `late-${action}-claim` }), userId: WORKER_A });
  await fire(claimComment.id);
  const claim = cloud.stateAt(null, cloud.issue.number)!.claim!;
  const requestId = `late-${action}`;
  const comment = cloud.addComment({ body: `${action === 'deliver' ? '完整交付正文\n' : ''}${v2CommentBody(action, { requestId, claimId: claim.claimId, epoch: claim.epoch, ...(action === 'deliver' ? { deliveryId: 'late-after-cas' } : {}) })}`, userId: WORKER_A });
  const patch = cloud.adapter.updateRef;
  cloud.adapter.updateRef = async (...args) => { await patch(...args); clock.t = Date.parse(claim.leaseDeadline) + 1; };
  await assert.rejects(fire(comment.id), (error: unknown) => (error as { code?: string }).code === 'cloud_receiver_finalization_unproven');
  const candidate = cloud.tip()!;
  assert.equal(cloud.finalizations.has(candidate), false, 'a pre-CAS timestamp cannot seal this candidate');
  assert.equal(cloud.ackComments().some(ack => ack.payload.requestId === requestId), false);
  const writes = cloud.updateRefCalls.length;
  await assert.rejects(fire(comment.id), (error: unknown) => (error as { code?: string }).code === 'cloud_receiver_parent_unproven');
  assert.equal(cloud.updateRefCalls.length, writes, 'a missing marker blocks all subsequent derivation');
  assert.equal(cloud.finalizations.has(candidate), false);
  assert.equal(cloud.ackComments().some(ack => ack.payload.requestId === requestId), false, 'rescan cannot backfill an accepted ACK');
});

test('pre-CAS crossing may safely rebuild as late, because the unsealed orphan never updated the ref', async () => {
  const { cloud, fire } = setup();
  const comment = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'pre-cas-claim' }), userId: WORKER_A });
  await fire(comment.id);
  const claim = cloud.stateAt(null, cloud.issue.number)!.claim!;
  const deliver = cloud.addComment({ body: `交付正文\n${v2CommentBody('deliver', { requestId: 'pre-cas-deliver', claimId: claim.claimId, epoch: claim.epoch, deliveryId: 'pre-cas-delivery' })}`, userId: WORKER_A });
  const create = cloud.adapter.createCommit;
  cloud.adapter.createCommit = async input => { const sha = await create(input); clock.t = Date.parse(claim.leaseDeadline) + 1; return sha; };
  const before = cloud.updateRefCalls.length;
  const report = await fire(deliver.id);
  assert.equal(report.processed[0]!.outcome, 'late');
  assert.equal(cloud.updateRefCalls.length, before + 1, 'only the re-evaluated late transaction reaches the ref');
  assert.equal(cloud.stateAt(null, cloud.issue.number)!.deliveries.length, 0);
  assert.ok(cloud.finalizations.has(cloud.tip()!));
  assert.equal(cloud.ackComments().find(ack => ack.payload.requestId === 'pre-cas-deliver')!.payload.outcome, 'late');
});

test('marker output failure after durable CAS remains pending and never emits or recovers a success ACK', async () => {
  const { cloud, fire } = setup();
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'marker-claim' }), userId: WORKER_A });
  cloud.hooks.failFinalization = true;
  await assert.rejects(fire(claim.id));
  const tip = cloud.tip()!, writes = cloud.updateRefCalls.length;
  assert.equal(cloud.finalizations.has(tip), false);
  assert.equal(cloud.ackComments().length, 0);
  cloud.hooks.failFinalization = false;
  await assert.rejects(fire(claim.id), (error: unknown) => (error as { code?: string }).code === 'cloud_receiver_parent_unproven');
  assert.equal(cloud.updateRefCalls.length, writes);
  assert.equal(cloud.finalizations.has(tip), false, 'later availability cannot fabricate the lost proof');
  assert.equal(cloud.ackComments().length, 0);
});

test('a deleted runtime ref cannot be silently reinstalled by an ordinary comment', async () => {
  const { cloud, fire } = setup();
  cloud.refs.clear();
  const claim = cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  await assert.rejects(fire(claim.id), (error: unknown) => (error as { code?: string }).code === 'cloud_receiver_state_ref_missing');
  assert.equal(cloud.updateRefCalls.length, 0);
  assert.equal(cloud.ackComments().length, 0);
});
