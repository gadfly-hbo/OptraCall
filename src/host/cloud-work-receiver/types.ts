/**
 * Issue #155 v0.5 E12a：受审 GitHub Actions 云端接单器的纯协议/状态/CAS/证明核心合同。
 *
 * 依据冻结件：spec §6.1/§6.2/§8/AB09/AB13/AB16、cloud-receiver-design §2–§8、
 * protocol-and-ledger-design §4。云端台账是 work/revision/claim/epoch/lease 的唯一权威；
 * 本模块不执行外部代码、不读取 OptraCall 数据根/资产库/令牌、不引入本地 service，
 * 也不做真实 GitHub REST——所有 IO 只经下面显式声明的只读/写入适配器接口。
 */
import type { ExternalWorkV2Action, ExternalWorkV2File } from '../external-work-v2.ts';
import type { CloudFinalization } from './finalization.ts';

export const CLOUD_WORK_STATE_SCHEMA = 'optracall-cloud-work/v1';
export const CLOUD_WORK_STATE_REF = 'refs/heads/optracall-work-state';
export const DEFAULT_CLOUD_LEASE_MINUTES = 30;
export const CANONICAL_EMPTY_TREE_SHA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** 云端工作阶段。claimed（已领取待开工）与 running（执行中，start 后）严格分开；终局阶段终止后续资格。 */
export type CloudWorkPhase = 'awaiting-claim' | 'claimed' | 'running' | 'delivered' | 'accepted' | 'rejected' | 'cancelled' | 'expired';
export const TERMINAL_CLOUD_WORK_PHASES: readonly CloudWorkPhase[] = ['accepted', 'rejected', 'cancelled', 'expired'];

export type CloudRunIdentity = {
  repository: string;
  runId: string;
  eventId: string;
  workflowPath: string;
  /** 本次运行检出的受审处理器代码版本（完整 40hex）。 */
  reviewedCodeSha: string;
  /** 实际写入主体稳定 ID；机器人显示名不是身份。 */
  writerId: string;
};

export type CloudIssueCommentStatus = 'created' | 'edited' | 'deleted';
export type CloudIssueComment = {
  /** 稳定评论 ID；扫描/去重顺序按它升序，不按 Actions 调度先后。 */
  id: number;
  body: string;
  user: { id: number; login: string };
  createdAt: string;
  /** updatedAt > createdAt 的历史评论在补扫中按 edited 处理，只留痕不授权。 */
  updatedAt: string;
  status: CloudIssueCommentStatus;
};

export type CloudIssueView = {
  number: number;
  body: string;
  user: { id: number; login: string };
  state: 'open' | 'closed';
  /** issue_comment 事件对 PR 也触发；云端接单器必须明确排除 PR。 */
  isPullRequest: boolean;
  assigneeIds: number[];
};

export type CloudRefValue = { commitSha: string };
export type CloudCommitValue = { sha: string; treeSha: string; parents: string[]; message: string };
export type CloudTreeEntry = { path: string; blobSha: string };

/** ref 条件更新冲突（等价 REST 422）；处理器必须重读重算，绝不 force。 */
export class CloudRefConflictError extends Error {
  constructor(message = 'ref update conflict') { super(message); this.name = 'CloudRefConflictError'; }
}

/**
 * 云端接单器唯一 IO 边界。真实 REST 适配器属于后续切片；本切片只用内存/本地模拟实现。
 * 读接口只读，写接口不含 force 语义：updateRef 的 force 参数必须为 false，true 即拒绝。
 */
export type CloudWorkReceiverAdapter = {
  readRef(ref: string): Promise<CloudRefValue | null>;
  readCommit(commitSha: string): Promise<CloudCommitValue | null>;
  readTree(treeSha: string): Promise<CloudTreeEntry[]>;
  readBlob(blobSha: string): Promise<string | null>;
  createBlob(content: string): Promise<string>;
  createTree(entries: CloudTreeEntry[]): Promise<string>;
  createCommit(input: { message: string; treeSha: string; parents: string[] }): Promise<string>;
  updateRef(ref: string, commitSha: string, force: boolean): Promise<void>;
  readIssue(issueNumber: number): Promise<CloudIssueView | null>;
  readComments(issueNumber: number): Promise<CloudIssueComment[]>;
  createComment(issueNumber: number, body: string): Promise<{ id: number; createdAt: string }>;
  readRun(runId: string): Promise<CloudRunIdentity | null>;
  /** Platform-authenticated marker or exact proof freshly produced by this same
   * reviewed invocation. A missing capability never falls back to JSON claims. */
  readFinalization?(input: { commit: CloudCommitValue; state: CloudWorkState; stateBytes: string; config: CloudWorkReceiverConfig }): Promise<CloudFinalization | null>;
  /** Synchronous durable log output after CAS and final clock check, before ACK. */
  publishFinalization?(marker: CloudFinalization): void;
  checkProtection?(config: CloudWorkReceiverConfig): Promise<boolean>;
};

export type CloudWorkReceiverConfig = {
  repository: string;
  /** GitHub numeric repository identity; names may be renamed or reused. */
  repositoryId?: string;
  stateRef?: string;
  workflowPath: string;
  reviewedCodeSha: string;
  /** 安装时登记的受信写者稳定 ID 集合；空集合表示未就绪，任何写入都被拒绝。 */
  trustedWriterIds: string[];
  /** Independently approved App IDs in the protected ref allowlist, not bot display names. */
  trustedAppIds?: string[];
  /** Maintainer-installed immutable root of the protected runtime ref. */
  genesisCommit?: string;
  leaseMinutes?: number;
  now?: () => number;
  maxCasAttempts?: number;
};

export type CloudReceiverContext = { projectId?: string; taskId?: string; repositoryId?: string; check?: boolean };

export type CloudGrantSnapshot = {
  publisherAccountId: string;
  allowedGitHubAccounts: string[];
  goal: string;
  scope: string;
  forbidden: string;
  criteria: string;
  validFrom: string;
  validUntil: string;
  resourcePolicy: { maxWorks: number; windowHours: number };
  disclosureCount: number;
  registerSha256: string;
};

export type CloudClaimRecord = {
  claimId: string;
  epoch: number;
  revision: number;
  principal: string;
  agentInstance?: string;
  leaseDeadline: string;
  status: 'active' | 'released' | 'delivered' | 'expired' | 'superseded' | 'cancelled';
  startedAt?: string;
  endedAt?: string;
  endReason?: string;
  createdAt: string;
};

export type CloudDeliveryRecord = {
  deliveryId: string;
  revision: number;
  claimId: string;
  epoch: number;
  principal: string;
  requestId: string;
  requestHash: string;
  facts?: { done: string[]; notDone: string[]; failed: string[]; unknown: string[] };
  files?: ExternalWorkV2File[];
  commentTextSha256: string;
  /** 云端可信接受时刻（最终状态提交时刻）；按时性只由它判定。 */
  acceptedAt: string;
  /** 评论自身创建时刻，另记；Actions 排队跨期不能凭它冒称已被接受。 */
  commentCreatedAt: string;
  inputCommentId: number;
};

export type CloudControlRecord = {
  kind: 'supplement' | 'review' | 'cancel';
  decision?: 'accepted' | 'rejected';
  revision: number;
  principal: string;
  requestId: string;
  requestHash: string;
  deliveryId?: string;
  commentTextSha256: string;
  acceptedAt: string;
  inputCommentId: number;
};

export type CloudReceiptOutcome = 'accepted' | 'rejected' | 'late';
export type CloudReceipt = {
  requestId: string;
  requestHash: string;
  action: ExternalWorkV2Action;
  principal: string;
  outcome: CloudReceiptOutcome;
  reason?: string;
  seq: number;
  claimId?: string;
  epoch?: number;
  leaseDeadline?: string;
  deliveryId?: string;
  revision?: number;
  /** 状态提交时刻（ISO）。 */
  acceptedAt: string;
  commentCreatedAt: string;
  inputCommentId: number;
};

export type CloudStateEvent = {
  seq: number;
  commentId: number;
  commentStatus: CloudIssueCommentStatus;
  requestId?: string;
  requestHash?: string;
  action?: ExternalWorkV2Action;
  principal?: string;
  kind: 'request' | 'protocol-invalid' | 'comment-trace' | 'duplicate-conflict';
  outcome?: CloudReceiptOutcome | 'duplicate' | 'conflict' | 'trace';
  reason?: string;
  /** progress/deliver 上报的事实留痕（进展是执行者报告，不证明实际效果）。 */
  facts?: { done: string[]; notDone: string[]; failed: string[]; unknown: string[] };
  acceptedAt: string;
  runId: string;
  eventId: string;
};

export type CloudHistoryEntry = {
  seq: number;
  acceptedAt: string;
  kind: 'late-delivery' | 'superseded-claim' | 'closed-claim' | 'revision-superseded' | 'late-request' | 'phase-before-terminal';
  detail: Record<string, unknown>;
};

export type CloudWorkState = {
  schema: typeof CLOUD_WORK_STATE_SCHEMA;
  repository: string;
  issue: number;
  work: { workId: string; projectId: string; taskId: string };
  revision: number;
  grant: CloudGrantSnapshot;
  phase: CloudWorkPhase;
  seq: number;
  claimEpochCounter: number;
  claim: CloudClaimRecord | null;
  events: CloudStateEvent[];
  deliveries: CloudDeliveryRecord[];
  controls: CloudControlRecord[];
  receipts: CloudReceipt[];
  history: CloudHistoryEntry[];
  /** 最近一次状态提交的运行/写者证明字段（proof 消费者核对）。 */
  lastWriter: {
    runId: string;
    eventId: string;
    workflowPath: string;
    reviewedCodeSha: string;
    writerId: string;
    parentCommit: string | null;
    acceptedAt: string;
  } | null;
};

export type CloudProcessOutcome = 'accepted' | 'rejected' | 'late' | 'duplicate' | 'conflict' | 'trace' | 'skipped';
export type CloudCommentProcessing = {
  commentId: number;
  outcome: CloudProcessOutcome;
  action?: ExternalWorkV2Action;
  requestId?: string;
  reason?: string;
  receipt?: CloudReceipt;
  /** 本次为该请求发布/核定的确认评论（含 stateCommit/seq/requestId/outcome）。 */
  ack?: { stateCommit: string; commentId: number; reposted: boolean };
};

export type CloudProcessReport = {
  issueNumber: number;
  run: CloudRunIdentity | null;
  registered: boolean;
  skippedReason?: 'run-identity-invalid' | 'not-found' | 'pull-request' | 'publisher-identity-mismatch' | 'register-invalid';
  processed: CloudCommentProcessing[];
  stateCommit: string | null;
  seq: number | null;
};

export type CloudStateProofOutcome = 'verified' | 'pending' | 'invalid';
export type CloudStateProofResult = {
  outcome: CloudStateProofOutcome;
  reason?: string;
  repository?: string;
  issueNumber?: number;
  seq?: number;
  stateCommit?: string;
  globalTipCommit?: string;
  trustDomain?: string;
  state?: CloudWorkState;
  acceptedAt?: string;
  workflowPath?: string;
  reviewedCodeSha?: string;
  writerId?: string;
  runId?: string;
  eventId?: string;
  /** 保护撤销/证明缺失时保持待核，绝不标 ready。 */
  ready: false | true;
};

export type ParsedCloudRequest = {
  action: ExternalWorkV2Action;
  workId: string;
  revision: number;
  requestId: string;
  principal: string;
  agentInstance?: string;
  claimId?: string;
  epoch?: number;
  deliveryId?: string;
  decision?: 'accepted' | 'rejected';
  facts?: { done: string[]; notDone: string[]; failed: string[]; unknown: string[] };
  files?: ExternalWorkV2File[];
  commentText: string;
  commentTextSha256: string;
  requestHash: string;
  commentId: number;
  commentCreatedAt: string;
};

export type CloudRequestContext = {
  /** 状态提交时刻候选（= acceptedAt 来源），ISO。 */
  acceptedAt: string;
  nowMillis: number;
  leaseMinutes: number;
  run: CloudRunIdentity;
};

export type CloudApplyResult = {
  /** null 表示状态无需变更（重复请求返回原回执）。 */
  nextState: CloudWorkState | null;
  receipt?: CloudReceipt;
  event: CloudStateEvent;
  outcome: CloudProcessOutcome;
  reason?: string;
};
