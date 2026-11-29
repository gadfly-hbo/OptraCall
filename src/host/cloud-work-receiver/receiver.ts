/**
 * E12a 云端接单器编排：运行身份核验 → register 登记 → 全量未处理评论按稳定 ID 扫描 →
 * 每请求「先持久（CAS）后 ACK」→ ACK 丢失只核定补同一通知 → 状态证明 verifyStateProof。
 * 依据 spec §6.1/§6.2、cloud-receiver-design §2–§8、protocol-and-ledger-design §4。
 *
 * 本模块不执行外部代码、不读 OptraCall 数据根/资产库/令牌、不引入本地 service；
 * 全部 IO 只经 CloudWorkReceiverAdapter。评论不执行为脚本/表达式：协议段只作为
 * 严格 JSON 解析（external-work-v2.ts），身份只取 GitHub API envelope 稳定 ID。
 */
import { createHash } from 'node:crypto';
import { ExternalWorkError } from '../external-work-types.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment, parseOptraCallWorkV2Register, serializeExternalWorkV2Register } from '../external-work-v2.ts';
import type { ExternalWorkV2Register } from '../external-work-v2.ts';
import { applyCloudWorkRequest, initialCloudWorkState } from './state.ts';
import { cloudStatePath, findCommitBySeq, parseCommitSeq, persistCloudState, readCloudStateBase } from './cas.ts';
import type {
  CloudApplyResult,
  CloudIssueComment,
  CloudProcessReport,
  CloudReceipt,
  CloudRequestContext,
  CloudRunIdentity,
  CloudStateProofResult,
  CloudWorkReceiverAdapter,
  CloudWorkReceiverConfig,
  CloudWorkState,
  ParsedCloudRequest,
} from './types.ts';
import { CLOUD_WORK_STATE_REF, DEFAULT_CLOUD_LEASE_MINUTES } from './types.ts';

export type CloudIssueCommentEventInput = {
  issueNumber: number;
  commentId: number;
  envelope: 'created' | 'edited' | 'deleted';
  runId: string;
};

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const V2_FENCE = '```optracall-work/v2';
const ACK_FENCE_RE = /```optracall-work\/v2-ack\n([\s\S]*?)\n```/;
const MAX_ACK_HISTORY_WALK = 1000;

type AckPayload = {
  protocol: 'optracall-work/v2-ack';
  requestId: string;
  seq: number;
  stateCommit: string;
  outcome: string;
  workId: string;
  revision: number;
  reason?: string;
  claimId?: string;
  epoch?: number;
  leaseDeadline?: string;
  deliveryId?: string;
};

/** 确认评论正文完全由持久化结果决定：同一回执的补投逐字节一致。 */
function ackBody(payload: AckPayload): string {
  return `OptraCall 云端接单器回执：以下结果已先持久化到受保护状态 ref 的提交，再发布本确认。\n\n\`\`\`optracall-work/v2-ack\n${JSON.stringify(payload)}\n\`\`\`\n`;
}

function receiptAckPayload(receipt: CloudReceipt, workId: string, revision: number, stateCommit: string): AckPayload {
  return {
    protocol: 'optracall-work/v2-ack',
    requestId: receipt.requestId,
    seq: receipt.seq,
    stateCommit,
    outcome: receipt.outcome,
    workId,
    revision,
    ...(receipt.reason === undefined ? {} : { reason: receipt.reason }),
    ...(receipt.claimId === undefined ? {} : { claimId: receipt.claimId }),
    ...(receipt.epoch === undefined ? {} : { epoch: receipt.epoch }),
    ...(receipt.leaseDeadline === undefined ? {} : { leaseDeadline: receipt.leaseDeadline }),
    ...(receipt.deliveryId === undefined ? {} : { deliveryId: receipt.deliveryId }),
  };
}

/** 冲突回执不携带任何原收据字段：不泄漏别的工作/请求的收据内容。 */
function conflictAckPayload(requestId: string, seq: number, workId: string, revision: number, stateCommit: string): AckPayload {
  return { protocol: 'optracall-work/v2-ack', requestId, seq, stateCommit, outcome: 'conflict', workId, revision };
}

export class CloudWorkReceiver {
  readonly #config: CloudWorkReceiverConfig;
  readonly #adapter: CloudWorkReceiverAdapter;
  readonly #stateRef: string;
  readonly #leaseMinutes: number;
  readonly #now: () => number;

  constructor(config: CloudWorkReceiverConfig, adapter: CloudWorkReceiverAdapter) {
    if (!config.repository || !config.workflowPath || !/^[a-f0-9]{40}$/.test(config.reviewedCodeSha)) {
      throw new ExternalWorkError('cloud_receiver_config_invalid', 400);
    }
    this.#config = config;
    this.#adapter = adapter;
    this.#stateRef = config.stateRef ?? CLOUD_WORK_STATE_REF;
    this.#leaseMinutes = config.leaseMinutes ?? DEFAULT_CLOUD_LEASE_MINUTES;
    this.#now = config.now ?? (() => Date.now());
  }

  /** issue_comment 事件入口：处理该 Issue 的全部未处理合法评论，不只触发那一条。 */
  async handleIssueCommentEvent(input: CloudIssueCommentEventInput): Promise<CloudProcessReport> {
    const run = await this.#verifyRun(input.runId);
    if (!run) return { issueNumber: input.issueNumber, run: null, registered: false, skippedReason: 'run-identity-invalid', processed: [], stateCommit: null, seq: null };
    return this.#processIssue(input.issueNumber, run, { commentId: input.commentId, envelope: input.envelope });
  }

  /** 维护者显式补扫（workflow_dispatch）：同一幂等处理，不 dispatch、不产生新资格。 */
  async rescanIssue(input: { issueNumber: number; runId: string }): Promise<CloudProcessReport> {
    const run = await this.#verifyRun(input.runId);
    if (!run) return { issueNumber: input.issueNumber, run: null, registered: false, skippedReason: 'run-identity-invalid', processed: [], stateCommit: null, seq: null };
    return this.#processIssue(input.issueNumber, run, null);
  }

  /** 只读当前状态（本地拉取投影用）；不写入、不发确认、不重新分配任何资格。 */
  async readState(issueNumber: number): Promise<{ state: CloudWorkState | null; stateCommit: string | null }> {
    const base = await readCloudStateBase(this.#adapter, this.#stateRef, issueNumber);
    return { state: base.state, stateCommit: base.tipCommit };
  }

  async #verifyRun(runId: string): Promise<CloudRunIdentity | null> {
    const run = await this.#adapter.readRun(runId);
    if (!run) return null;
    if (run.repository !== this.#config.repository) return null;
    if (run.workflowPath !== this.#config.workflowPath) return null;
    if (run.reviewedCodeSha !== this.#config.reviewedCodeSha) return null;
    // 机器人显示名不是身份：只认安装时登记的受信写者稳定 ID。
    if (!this.#config.trustedWriterIds.includes(run.writerId)) return null;
    return run;
  }

  async #processIssue(
    issueNumber: number,
    run: CloudRunIdentity,
    trigger: { commentId: number; envelope: 'created' | 'edited' | 'deleted' } | null,
  ): Promise<CloudProcessReport> {
    const adapter = this.#adapter;
    const issue = await adapter.readIssue(issueNumber);
    if (!issue) return { issueNumber, run, registered: false, skippedReason: 'not-found', processed: [], stateCommit: null, seq: null };
    // issue_comment 对 PR 也触发：必须明确排除。
    if (issue.isPullRequest) return { issueNumber, run, registered: false, skippedReason: 'pull-request', processed: [], stateCommit: null, seq: null };

    let base = await readCloudStateBase(adapter, this.#stateRef, issueNumber);
    let register: ExternalWorkV2Register | null = null;
    if (!base.state) {
      // 初始授权只来自冻结 Issue 正文的 register 块；issue.user.id 必须是已登记发布者。
      // 普通 assignee、关闭 Issue、机器人名称或评论自报字段都不授予权限。
      try { register = parseOptraCallWorkV2Register(issue.body); } catch {
        return { issueNumber, run, registered: false, skippedReason: 'register-invalid', processed: [], stateCommit: null, seq: null };
      }
      if (String(issue.user.id) !== register.publisherAccountId) {
        return { issueNumber, run, registered: false, skippedReason: 'publisher-identity-mismatch', processed: [], stateCommit: null, seq: null };
      }
      const frozen = register;
      const registerSha = sha256(serializeExternalWorkV2Register(frozen));
      const persisted = await persistCloudState(
        adapter,
        { stateRef: this.#stateRef, issueNumber, maxCasAttempts: this.#config.maxCasAttempts },
        (fresh) => {
          if (fresh.state) return null; // 并发运行已登记：采用其状态，不重复初始化。
          const nowMillis = this.#now();
          return {
            state: initialCloudWorkState(frozen, issueNumber, this.#config.repository, registerSha),
            requestId: 'register',
            workId: frozen.workId,
            acceptedAt: new Date(nowMillis).toISOString(),
          };
        },
        { run },
      );
      base = await readCloudStateBase(adapter, this.#stateRef, issueNumber);
      if (!base.state) throw new ExternalWorkError('cloud_receiver_register_failed', 503);
      void persisted;
    }

    const comments = await adapter.readComments(issueNumber);
    const processedKeys = new Set(base.state.events.map(event => `${event.commentId}:${event.commentStatus}`));
    const processedCommentIds = new Set(base.state.events.map(event => event.commentId));
    const report: CloudProcessReport = { issueNumber, run, registered: true, processed: [], stateCommit: base.tipCommit, seq: base.state.seq };

    const sorted = [...comments].sort((a, b) => a.id - b.id);
    for (const comment of sorted) {
      // 接单器自己发布的确认评论不是协议输入。
      if (String(comment.user.id) === run.writerId) continue;
      const status = this.#effectiveStatus(comment, trigger);
      if (status !== 'created') {
        // edited/deleted 只留痕：不授新 requestId/action，不反写已确认事实。
        const key = `${comment.id}:${status}`;
        if (processedKeys.has(key)) continue;
        if (!comment.body.includes(V2_FENCE) && !processedCommentIds.has(comment.id)) continue;
        const persisted = await this.#persistTrace(base.state!, run, comment, status);
        processedKeys.add(key);
        processedCommentIds.add(comment.id);
        report.processed.push({ commentId: comment.id, outcome: 'trace' });
        if (persisted) { report.stateCommit = persisted.stateCommit; report.seq = persisted.state.seq; base = { state: persisted.state, tipCommit: persisted.stateCommit, tree: base.tree }; }
        continue;
      }
      if (processedKeys.has(`${comment.id}:created`)) continue;
      if (!comment.body.includes(V2_FENCE)) continue; // 非协议评论：忽略，不留痕

      let parsedRequest: ParsedCloudRequest;
      try {
        const request = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: comment.user.id, body: comment.body });
        parsedRequest = { ...request, requestHash: externalWorkV2RequestHash(request), commentId: comment.id, commentCreatedAt: comment.createdAt };
      } catch {
        // 结构非法：留痕去重，无回执（没有可信 requestId 可引用）。
        const persisted = await this.#persistTrace(base.state!, run, comment, 'created', 'protocol-invalid');
        processedKeys.add(`${comment.id}:created`);
        report.processed.push({ commentId: comment.id, outcome: 'trace', reason: 'protocol-invalid' });
        if (persisted) { report.stateCommit = persisted.stateCommit; report.seq = persisted.state.seq; base = { state: persisted.state, tipCommit: persisted.stateCommit, tree: base.tree }; }
        continue;
      }

      // 先持久后 ACK：裁定在 CAS build 内基于每次重读的最新状态重算。
      let applyResult: CloudApplyResult | null = null;
      const persisted = await persistCloudState(
        adapter,
        { stateRef: this.#stateRef, issueNumber, maxCasAttempts: this.#config.maxCasAttempts },
        (fresh) => {
          const current = fresh.state ?? base.state!;
          const nowMillis = this.#now();
          const context: CloudRequestContext = { acceptedAt: new Date(nowMillis).toISOString(), nowMillis, leaseMinutes: this.#leaseMinutes, run };
          applyResult = applyCloudWorkRequest(current, parsedRequest, context);
          if (!applyResult.nextState) return null;
          return { state: applyResult.nextState, requestId: parsedRequest.requestId, workId: current.work.workId, acceptedAt: context.acceptedAt };
        },
        { run },
      );
      processedKeys.add(`${comment.id}:created`);
      const currentState = persisted ? persisted.state : (await readCloudStateBase(adapter, this.#stateRef, issueNumber)).state!;
      if (persisted) { report.stateCommit = persisted.stateCommit; report.seq = persisted.state.seq; }
      const result = applyResult!;
      if (result.outcome === 'conflict' || !result.receipt) {
        const stateCommit = persisted?.stateCommit ?? report.stateCommit!;
        const ack = await this.#ensureAck(issueNumber, conflictAckPayload(parsedRequest.requestId, result.event.seq, currentState.work.workId, currentState.revision, stateCommit));
        report.processed.push({ commentId: comment.id, outcome: 'conflict', action: parsedRequest.action, requestId: parsedRequest.requestId, reason: result.reason, ...(ack ? { ack } : {}) });
      } else {
        const receipt = result.receipt;
        // duplicate 回放的原回执属于历史提交：按 seq 定位原提交，不把新提交冒充原收据位置。
        const stateCommit = persisted && result.outcome !== 'duplicate'
          ? persisted.stateCommit
          : (await findCommitBySeq(adapter, report.stateCommit!, receipt.seq))?.sha ?? report.stateCommit!;
        const ack = await this.#ensureAck(issueNumber, receiptAckPayload(receipt, currentState.work.workId, receipt.revision ?? currentState.revision, stateCommit));
        report.processed.push({
          commentId: comment.id,
          outcome: result.outcome === 'duplicate' ? 'duplicate' : result.outcome,
          action: parsedRequest.action,
          requestId: parsedRequest.requestId,
          ...(result.reason === undefined ? {} : { reason: result.reason }),
          receipt,
          ...(ack ? { ack } : {}),
        });
      }
      base = { state: currentState, tipCommit: report.stateCommit, tree: base.tree };
    }

    // 恢复：为所有仍缺失确认评论的既有回执补同一通知（提交成功丢 ACK / 响应不明）。
    await this.#recoverMissingAcks(issueNumber);
    return report;
  }

  #effectiveStatus(comment: CloudIssueComment, trigger: { commentId: number; envelope: 'created' | 'edited' | 'deleted' } | null): 'created' | 'edited' | 'deleted' {
    if (trigger && trigger.commentId === comment.id) return trigger.envelope;
    if (comment.status === 'deleted') return 'deleted';
    if (comment.status === 'edited') return 'edited';
    // 补扫没有事件 envelope：updatedAt 晚于 createdAt 的历史评论按 edited 处理，只留痕。
    if (comment.updatedAt > comment.createdAt) return 'edited';
    return 'created';
  }

  async #persistTrace(state: CloudWorkState, run: CloudRunIdentity, comment: CloudIssueComment, status: 'created' | 'edited' | 'deleted', reason?: string) {
    return persistCloudState(
      this.#adapter,
      { stateRef: this.#stateRef, issueNumber: state.issue, maxCasAttempts: this.#config.maxCasAttempts },
      (fresh) => {
        const current = fresh.state ?? state;
        if (current.events.some(event => event.commentId === comment.id && event.commentStatus === status)) return null;
        const nowMillis = this.#now();
        const next = structuredClone(current);
        next.seq += 1;
        next.events.push({
          seq: next.seq,
          commentId: comment.id,
          commentStatus: status,
          kind: reason === 'protocol-invalid' ? 'protocol-invalid' : 'comment-trace',
          outcome: 'trace',
          ...(reason === undefined ? {} : { reason }),
          acceptedAt: new Date(nowMillis).toISOString(),
          runId: run.runId,
          eventId: run.eventId,
        });
        return { state: next, requestId: `trace-${comment.id}-${status}`, workId: current.work.workId, acceptedAt: new Date(nowMillis).toISOString() };
      },
      { run },
    );
  }

  /** 读回全部评论核定既有确认；缺失才补同一通知，绝不重新分配资格。 */
  async #ensureAck(issueNumber: number, payload: AckPayload): Promise<{ stateCommit: string; commentId: number; reposted: boolean } | undefined> {
    const comments = await this.#adapter.readComments(issueNumber);
    const existing = findAckComment(comments, payload.requestId, payload.seq);
    if (existing) return { stateCommit: payload.stateCommit, commentId: existing.id, reposted: false };
    try {
      const created = await this.#adapter.createComment(issueNumber, ackBody(payload));
      return { stateCommit: payload.stateCommit, commentId: created.id, reposted: true };
    } catch {
      // ACK 不明：状态已持久，下一次事件/补扫只读核定并按需补同一通知，不双发状态。
      return undefined;
    }
  }

  async #recoverMissingAcks(issueNumber: number): Promise<void> {
    const base = await readCloudStateBase(this.#adapter, this.#stateRef, issueNumber);
    if (!base.state || !base.tipCommit) return;
    const comments = await this.#adapter.readComments(issueNumber);
    for (const receipt of base.state.receipts) {
      if (findAckComment(comments, receipt.requestId, receipt.seq)) continue;
      const commit = await findCommitBySeq(this.#adapter, base.tipCommit, receipt.seq);
      if (!commit) continue; // 定位不到原提交：保持待核，不猜测、不重新分配资格。
      const payload = receiptAckPayload(receipt, base.state.work.workId, receipt.revision ?? base.state.revision, commit.sha);
      try {
        await this.#adapter.createComment(issueNumber, ackBody(payload));
      } catch {
        return; // 响应仍不明：留给下一次恢复，不重试风暴。
      }
    }
    // 冲突也是已持久化的确认事实：ACK 丢失时按 conflict event 的 seq 定位原提交，
    // 只补同一冲突通知，不新增 receipt、claim 或任何新资格。
    for (const event of base.state.events) {
      if (event.outcome !== 'conflict' || !event.requestId || findAckComment(comments, event.requestId, event.seq)) continue;
      const commit = await findCommitBySeq(this.#adapter, base.tipCommit, event.seq);
      if (!commit) continue;
      const payload = conflictAckPayload(event.requestId, event.seq, base.state.work.workId, base.state.revision, commit.sha);
      try {
        await this.#adapter.createComment(issueNumber, ackBody(payload));
      } catch {
        return; // 响应仍不明：留给下一次恢复，不重试风暴。
      }
    }
  }

  /**
   * 消费者证明核验（spec §6.1、cloud-receiver-design §7）：固定 repository、workflow 路径、
   * 受审代码版本、run/event 关系、受信写者、状态 ref 单父历史与 acceptedAt/seq。
   * 仅机器人名称或正文自报 commit 不够；证明缺失/保护撤销保持待核（pending），绝不标 ready。
   */
  async verifyStateProof(input: { issueNumber: number; commitSha: string; repository: string }): Promise<CloudStateProofResult> {
    const pending = (reason: string): CloudStateProofResult => ({ outcome: 'pending', reason, ready: false });
    const invalid = (reason: string): CloudStateProofResult => ({ outcome: 'invalid', reason, ready: false });
    if (input.repository !== this.#config.repository) return invalid('repository-mismatch');
    const ref = await this.#adapter.readRef(this.#stateRef);
    if (!ref) return pending('state-ref-missing');
    const commit = await this.#adapter.readCommit(input.commitSha);
    if (!commit) return pending('commit-missing');
    if (!(await isAncestorOrSelf(this.#adapter, ref.commitSha, input.commitSha))) return invalid('not-in-history');

    const entries = await this.#adapter.readTree(commit.treeSha);
    const entry = entries.find(item => item.path === cloudStatePath(input.issueNumber));
    if (!entry) return pending('state-unavailable');
    const content = await this.#adapter.readBlob(entry.blobSha);
    if (content === null) return pending('state-unavailable');
    let state: CloudWorkState;
    try {
      const parsed = JSON.parse(content) as CloudWorkState;
      if (parsed.schema !== 'optracall-cloud-work/v1') return invalid('state-corrupt');
      state = parsed;
    } catch { return invalid('state-corrupt'); }
    if (state.repository !== input.repository) return invalid('repository-mismatch');
    if (state.issue !== input.issueNumber) return invalid('issue-mismatch');
    const writer = state.lastWriter;
    if (!writer) return pending('writer-proof-missing');
    if (writer.workflowPath !== this.#config.workflowPath) return invalid('workflow-mismatch');
    if (writer.reviewedCodeSha !== this.#config.reviewedCodeSha) return invalid('code-version-mismatch');
    if (!this.#config.trustedWriterIds.includes(writer.writerId)) return invalid('writer-not-trusted');
    if (!Number.isFinite(Date.parse(writer.acceptedAt))) return invalid('accepted-at-invalid');

    // run/event 关系：登记的 run 必须真实可读且与状态字段一致；不可读保持待核。
    const run = await this.#adapter.readRun(writer.runId);
    if (!run) return pending('run-unverifiable');
    if (run.repository !== state.repository || run.workflowPath !== writer.workflowPath || run.reviewedCodeSha !== writer.reviewedCodeSha
      || run.writerId !== writer.writerId || run.eventId !== writer.eventId) return invalid('run-mismatch');

    // 提交消息 seq 与状态 seq 一致，且整条历史单父、seq 连续到 0。
    const messageSeq = parseCommitSeq(commit.message);
    if (messageSeq === null || messageSeq !== state.seq) return invalid('seq-chain-broken');
    let current = commit;
    let currentSeq = messageSeq;
    for (let step = 0; step < MAX_ACK_HISTORY_WALK; step += 1) {
      if (current.parents.length > 1) return invalid('merge-commit-in-history');
      const parentSha = current.parents[0];
      if (parentSha === undefined) {
        if (currentSeq !== 0) return invalid('seq-chain-broken');
        break;
      }
      const parent = await this.#adapter.readCommit(parentSha);
      if (!parent) return pending('history-unavailable');
      const parentSeq = parseCommitSeq(parent.message);
      if (parentSeq === null || parentSeq + 1 !== currentSeq) return invalid('seq-chain-broken');
      current = parent;
      currentSeq = parentSeq;
    }
    return {
      outcome: 'verified',
      ready: true,
      repository: state.repository,
      issueNumber: state.issue,
      seq: state.seq,
      stateCommit: input.commitSha,
      acceptedAt: writer.acceptedAt,
      workflowPath: writer.workflowPath,
      reviewedCodeSha: writer.reviewedCodeSha,
      writerId: writer.writerId,
      runId: writer.runId,
      eventId: writer.eventId,
    };
  }
}

function findAckComment(comments: CloudIssueComment[], requestId: string, seq: number): CloudIssueComment | undefined {
  for (const comment of comments) {
    const match = comment.body.match(ACK_FENCE_RE);
    if (!match) continue;
    try {
      const payload = JSON.parse(match[1]!) as AckPayload;
      if (payload.protocol === 'optracall-work/v2-ack' && payload.requestId === requestId && payload.seq === seq) return comment;
    } catch { /* 非本协议确认评论：忽略 */ }
  }
  return undefined;
}

async function isAncestorOrSelf(adapter: CloudWorkReceiverAdapter, tip: string, target: string): Promise<boolean> {
  let current: string | undefined = tip;
  for (let step = 0; step < MAX_ACK_HISTORY_WALK && current; step += 1) {
    if (current === target) return true;
    const commit = await adapter.readCommit(current);
    if (!commit) return false;
    current = commit.parents[0];
  }
  return false;
}
