/**
 * E12a 纯裁定内核：register 初始化 + 单条请求的状态迁移（无 IO）。
 * 依据 spec §6.1/§6.2/§8、cloud-receiver-design §3/§5/§6、protocol-and-ledger-design §4。
 *
 * 云端台账是 work/revision/claim/epoch/lease 的唯一权威。本文件只做结构、身份、版本和
 * 资格裁定，不做专业核验；接受/不接受的业务判断仍在本地原 Agent。
 */
import type { ExternalWorkV2Register } from '../external-work-v2.ts';
import { ExternalWorkError } from '../external-work-types.ts';
import type {
  CloudApplyResult,
  CloudClaimRecord,
  CloudHistoryEntry,
  CloudReceipt,
  CloudRequestContext,
  CloudStateEvent,
  CloudWorkState,
  ParsedCloudRequest,
} from './types.ts';
import { CLOUD_WORK_STATE_SCHEMA, TERMINAL_CLOUD_WORK_PHASES } from './types.ts';

const PUBLISHER_ACTIONS = ['supplement', 'review', 'cancel'] as const;

function clone(state: CloudWorkState): CloudWorkState {
  return structuredClone(state);
}

export const MAX_CLOUD_STATE_RECORDS = 10_000;
export function assertCloudStateCapacity(state: CloudWorkState): void {
  const count = state.events.length + state.deliveries.length + state.controls.length + state.receipts.length + state.history.length;
  if (count >= MAX_CLOUD_STATE_RECORDS) throw new ExternalWorkError('cloud_receiver_state_full', 413);
}

export function initialCloudWorkState(register: ExternalWorkV2Register, issueNumber: number, repository: string, registerSha256: string): CloudWorkState {
  return {
    schema: CLOUD_WORK_STATE_SCHEMA,
    repository,
    issue: issueNumber,
    work: { workId: register.workId, projectId: register.projectId, taskId: register.taskId },
    revision: register.revision,
    grant: {
      publisherAccountId: register.publisherAccountId,
      allowedGitHubAccounts: [...register.allowedGitHubAccounts],
      goal: register.goal,
      scope: register.scope,
      forbidden: register.forbidden,
      criteria: register.criteria,
      validFrom: register.validFrom,
      validUntil: register.validUntil,
      resourcePolicy: { ...register.resourcePolicy },
      disclosureCount: register.disclosures.length,
      registerSha256,
    },
    phase: 'awaiting-claim',
    seq: 0,
    claimEpochCounter: 0,
    claim: null,
    events: [],
    deliveries: [],
    controls: [],
    receipts: [],
    history: [],
    lastWriter: null,
  };
}

type Mutable = { state: CloudWorkState; seq: number };

function makeEvent(m: Mutable, request: ParsedCloudRequest, context: CloudRequestContext, extra: Partial<CloudStateEvent>): CloudStateEvent {
  return {
    seq: m.seq,
    commentId: request.commentId,
    commentStatus: 'created',
    requestId: request.requestId,
    requestHash: request.requestHash,
    action: request.action,
    principal: request.principal,
    kind: 'request',
    acceptedAt: context.acceptedAt,
    runId: context.run.runId,
    eventId: context.run.eventId,
    ...extra,
  };
}

function makeReceipt(m: Mutable, request: ParsedCloudRequest, context: CloudRequestContext, outcome: CloudReceipt['outcome'], extra: Partial<CloudReceipt> = {}): CloudReceipt {
  return {
    requestId: request.requestId,
    requestHash: request.requestHash,
    action: request.action,
    principal: request.principal,
    outcome,
    seq: m.seq,
    revision: request.revision,
    acceptedAt: context.acceptedAt,
    commentCreatedAt: request.commentCreatedAt,
    inputCommentId: request.commentId,
    ...extra,
  };
}

function history(m: Mutable, context: CloudRequestContext, kind: CloudHistoryEntry['kind'], detail: Record<string, unknown>): void {
  m.state.history.push({ seq: m.seq, acceptedAt: context.acceptedAt, kind, detail });
}

function reject(m: Mutable, request: ParsedCloudRequest, context: CloudRequestContext, reason: string, extra: Partial<CloudReceipt> = {}): CloudApplyResult {
  const receipt = makeReceipt(m, request, context, 'rejected', { reason, ...extra });
  m.state.receipts.push(receipt);
  m.state.events.push(makeEvent(m, request, context, { outcome: 'rejected', reason }));
  m.state.seq = m.seq;
  return { nextState: m.state, receipt, event: m.state.events[m.state.events.length - 1]!, outcome: 'rejected', reason };
}

function accept(m: Mutable, request: ParsedCloudRequest, context: CloudRequestContext, extra: Partial<CloudReceipt> = {}): CloudApplyResult {
  const receipt = makeReceipt(m, request, context, 'accepted', extra);
  m.state.receipts.push(receipt);
  m.state.events.push(makeEvent(m, request, context, { outcome: 'accepted', ...(request.facts ? { facts: request.facts } : {}) }));
  m.state.seq = m.seq;
  return { nextState: m.state, receipt, event: m.state.events[m.state.events.length - 1]!, outcome: 'accepted' };
}

function closeActiveClaim(m: Mutable, context: CloudRequestContext, status: CloudClaimRecord['status'], kind: CloudHistoryEntry['kind']): void {
  const claim = m.state.claim;
  if (!claim) return;
  const closed: CloudClaimRecord = { ...claim, status, endedAt: context.acceptedAt, endReason: status };
  m.state.history.push({ seq: m.seq, acceptedAt: context.acceptedAt, kind, detail: { claim: closed } });
  m.state.claim = null;
}

/**
 * 单条请求的纯裁定。返回 nextState=null 表示状态无需变更（重复请求返回原回执）。
 * 每次裁定的 seq 由调用方保证基于最新持久 base（CAS 冲突后必须重读重算再调用本函数）。
 */
export function applyCloudWorkRequest(state: CloudWorkState, request: ParsedCloudRequest, context: CloudRequestContext): CloudApplyResult {
  assertCloudStateCapacity(state);
  const next = clone(state);
  const m: Mutable = { state: next, seq: next.seq + 1 };

  // 1) 幂等：同 requestId 同完整内容回原回执；任一实质差异冲突且不泄漏原收据内容。
  const existing = next.receipts.find(receipt => receipt.requestId === request.requestId);
  if (existing) {
    if (existing.requestHash === request.requestHash) {
      next.events.push(makeEvent(m, request, context, { outcome: 'duplicate' }));
      next.seq = m.seq;
      return { nextState: next, receipt: existing, event: next.events[next.events.length - 1]!, outcome: 'duplicate' };
    }
    next.events.push(makeEvent(m, request, context, { kind: 'duplicate-conflict', outcome: 'conflict', reason: 'request-id-reused' }));
    next.seq = m.seq;
    return { nextState: next, event: next.events[next.events.length - 1]!, outcome: 'conflict', reason: 'request-id-reused' };
  }

  // 2) 身份与对象：workId、账户分权（envelope ID，不信正文 principal）。
  if (request.workId !== next.work.workId) return reject(m, request, context, 'work-mismatch');
  const isPublisherAction = (PUBLISHER_ACTIONS as readonly string[]).includes(request.action);
  if (isPublisherAction) {
    if (request.principal !== next.grant.publisherAccountId) return reject(m, request, context, 'principal-not-allowed');
  } else if (!next.grant.allowedGitHubAccounts.includes(request.principal)) {
    return reject(m, request, context, 'principal-not-allowed');
  }

  // 3) 版本：旧 revision 的迟到事件不追溯替换已确认结果。
  if (request.revision !== next.revision) {
    if (request.revision < next.revision) history(m, context, 'late-request', { requestId: request.requestId, action: request.action, revision: request.revision });
    return reject(m, request, context, 'revision-mismatch');
  }

  // 4) 终局阶段终止后续资格；迟到另存历史。supplement 是唯一的合法新 revision 路径。
  const terminal = TERMINAL_CLOUD_WORK_PHASES.includes(next.phase);
  if (request.action === 'cancel') {
    if (next.phase === 'cancelled') return reject(m, request, context, 'already-cancelled');
  } else if (request.action === 'supplement') {
    if (terminal) return reject(m, request, context, next.phase === 'cancelled' ? 'work-cancelled' : 'work-closed');
  } else if (terminal) {
    history(m, context, 'late-request', { requestId: request.requestId, action: request.action, phase: next.phase });
    return reject(m, request, context, 'work-closed');
  }

  // 5) grant 窗口（执行者动作）：未生效拒绝；已过有效期进入到期终局，不复活。
  if (!isPublisherAction || request.action === 'supplement') {
    if (context.nowMillis < Date.parse(next.grant.validFrom)) return reject(m, request, context, 'not-yet-valid');
    if (context.nowMillis > Date.parse(next.grant.validUntil)) {
      if (!TERMINAL_CLOUD_WORK_PHASES.includes(next.phase)) {
        closeActiveClaim(m, context, 'expired', 'closed-claim');
        next.phase = 'expired';
      }
      return reject(m, request, context, 'grant-expired');
    }
  }

  const activeClaim = next.claim && next.claim.status === 'active' ? next.claim : null;
  const matchesClaim = (claim: CloudClaimRecord | null): boolean =>
    claim !== null && claim.claimId === request.claimId && claim.epoch === request.epoch && claim.principal === request.principal;

  switch (request.action) {
    case 'claim': {
      if (next.phase === 'delivered') return reject(m, request, context, 'delivered-not-reclaimable');
      if (next.phase !== 'awaiting-claim') return reject(m, request, context, 'already-claimed');
      const epoch = next.claimEpochCounter + 1;
      const leaseDeadline = new Date(Math.min(context.nowMillis + context.leaseMinutes * 60_000, Date.parse(next.grant.validUntil))).toISOString();
      next.claimEpochCounter = epoch;
      next.claim = {
        claimId: `claim-${next.work.workId}-r${next.revision}-e${epoch}`,
        epoch,
        revision: next.revision,
        principal: request.principal,
        ...(request.agentInstance === undefined ? {} : { agentInstance: request.agentInstance }),
        leaseDeadline,
        status: 'active',
        createdAt: context.acceptedAt,
      };
      next.phase = 'claimed';
      return accept(m, request, context, { claimId: next.claim.claimId, epoch, leaseDeadline });
    }
    case 'start':
    case 'progress':
    case 'renew':
    case 'release':
    case 'deliver': {
      // 当前领取与有效期限；同账户另一实例（不同 claimId/epoch）不能接管。
      if (!activeClaim || !matchesClaim(activeClaim)) return reject(m, request, context, 'claim-mismatch');
      const leaseExpired = context.nowMillis > Date.parse(activeClaim.leaseDeadline);
      if (request.action === 'deliver') {
        if (next.phase === 'delivered') return reject(m, request, context, 'already-delivered');
        if (!request.deliveryId) return reject(m, request, context, 'delivery-id-missing');
        if (next.deliveries.some(delivery => delivery.deliveryId === request.deliveryId)) return reject(m, request, context, 'delivery-id-reused');
        const grantExpired = context.nowMillis > Date.parse(next.grant.validUntil);
        if (!leaseExpired && !grantExpired) {
          next.deliveries.push({
            deliveryId: request.deliveryId!,
            revision: next.revision,
            claimId: activeClaim.claimId,
            epoch: activeClaim.epoch,
            principal: request.principal,
            requestId: request.requestId,
            requestHash: request.requestHash,
            ...(request.facts ? { facts: request.facts } : {}),
            ...(request.files ? { files: request.files } : {}),
            commentTextSha256: request.commentTextSha256,
            acceptedAt: context.acceptedAt,
            commentCreatedAt: request.commentCreatedAt,
            inputCommentId: request.commentId,
          });
          closeActiveClaim(m, context, 'delivered', 'closed-claim');
          next.phase = 'delivered';
          return accept(m, request, context, { deliveryId: request.deliveryId, claimId: activeClaim.claimId, epoch: activeClaim.epoch });
        }
        // 真正逾期的提交隔离迟到：不入有效交付，事实另存历史，资格到期不复活。
        history(m, context, 'late-delivery', {
          deliveryId: request.deliveryId, requestId: request.requestId, requestHash: request.requestHash,
          principal: request.principal, claimId: activeClaim.claimId, epoch: activeClaim.epoch,
          facts: request.facts ?? null, files: request.files ?? null,
          commentTextSha256: request.commentTextSha256, commentCreatedAt: request.commentCreatedAt,
          acceptedAt: context.acceptedAt,
        });
        closeActiveClaim(m, context, 'expired', 'closed-claim');
        next.phase = 'expired';
        const receipt = makeReceipt(m, request, context, 'late', { reason: grantExpired ? 'grant-expired' : 'lease-expired', deliveryId: request.deliveryId });
        next.receipts.push(receipt);
        next.events.push(makeEvent(m, request, context, { outcome: 'late', reason: receipt.reason }));
        next.seq = m.seq;
        return { nextState: next, receipt, event: next.events[next.events.length - 1]!, outcome: 'late', reason: receipt.reason };
      }
      if (leaseExpired) {
        closeActiveClaim(m, context, 'expired', 'closed-claim');
        next.phase = 'expired';
        return reject(m, request, context, 'lease-expired');
      }
      if (request.action === 'start') {
        if (next.phase === 'running') return reject(m, request, context, 'already-running');
        next.claim = { ...activeClaim, startedAt: context.acceptedAt };
        next.phase = 'running';
        return accept(m, request, context, { claimId: activeClaim.claimId, epoch: activeClaim.epoch, leaseDeadline: activeClaim.leaseDeadline });
      }
      if (request.action === 'progress') {
        // 进展是执行者报告，不证明实际效果：只留痕，不改阶段。
        return accept(m, request, context, { claimId: activeClaim.claimId, epoch: activeClaim.epoch });
      }
      if (request.action === 'renew') {
        const leaseDeadline = new Date(Math.min(context.nowMillis + context.leaseMinutes * 60_000, Date.parse(next.grant.validUntil))).toISOString();
        next.claim = { ...activeClaim, leaseDeadline };
        return accept(m, request, context, { claimId: activeClaim.claimId, epoch: activeClaim.epoch, leaseDeadline });
      }
      // release：结束占用，保留已发生/UNKNOWN 事实，不自动重派。
      closeActiveClaim(m, context, 'released', 'closed-claim');
      next.phase = 'awaiting-claim';
      return accept(m, request, context, {});
    }
    case 'question': {
      // 有界收件：云端不代答业务问题，等本地拉取后由原 Agent 在原披露范围决定回复。
      return accept(m, request, context, {});
    }
    case 'supplement': {
      if (request.deliveryId && !next.deliveries.some(delivery => delivery.deliveryId === request.deliveryId && delivery.revision === next.revision)) return reject(m, request, context, 'delivery-unknown');
      const fromRevision = next.revision;
      closeActiveClaim(m, context, 'superseded', 'superseded-claim');
      history(m, context, 'revision-superseded', { revision: fromRevision, requestId: request.requestId });
      next.controls.push({
        kind: 'supplement', revision: fromRevision, principal: request.principal,
        requestId: request.requestId, requestHash: request.requestHash,
        ...(request.deliveryId ? { deliveryId: request.deliveryId } : {}),
        commentTextSha256: request.commentTextSha256, acceptedAt: context.acceptedAt, inputCommentId: request.commentId,
      });
      next.revision = fromRevision + 1;
      next.phase = 'awaiting-claim';
      return accept(m, request, context, { revision: next.revision });
    }
    case 'review': {
      if (!request.decision) return reject(m, request, context, 'decision-required');
      if (!request.deliveryId || !next.deliveries.some(delivery => delivery.deliveryId === request.deliveryId && delivery.revision === next.revision)) {
        return reject(m, request, context, 'delivery-unknown');
      }
      closeActiveClaim(m, context, 'superseded', 'closed-claim');
      next.controls.push({
        kind: 'review', decision: request.decision, revision: next.revision, principal: request.principal,
        requestId: request.requestId, requestHash: request.requestHash, deliveryId: request.deliveryId,
        commentTextSha256: request.commentTextSha256, acceptedAt: context.acceptedAt, inputCommentId: request.commentId,
      });
      // 接受/不接受的专业结论在本地原 Agent；云端只登记发布者控制并终止后续外部资格。
      next.phase = request.decision;
      return accept(m, request, context, { deliveryId: request.deliveryId });
    }
    case 'cancel': {
      history(m, context, 'phase-before-terminal', { phase: next.phase, requestId: request.requestId });
      closeActiveClaim(m, context, 'cancelled', 'closed-claim');
      next.controls.push({
        kind: 'cancel', revision: next.revision, principal: request.principal,
        requestId: request.requestId, requestHash: request.requestHash,
        commentTextSha256: request.commentTextSha256,
        acceptedAt: context.acceptedAt, inputCommentId: request.commentId,
      });
      next.phase = 'cancelled';
      return accept(m, request, context, {});
    }
    default:
      return reject(m, request, context, 'unsupported-action');
  }
}
