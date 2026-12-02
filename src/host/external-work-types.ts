/**
 * External work business records (Issue #155 S1/E01).
 *
 * These are Host-owned business records, always bound to a real
 * `projectId/taskId`. They are deliberately separate from Case
 * `assignment.issue` identities, GitHub issue numbers and native
 * task results; no id in this file may be reused as another kind of
 * identity. Facts are recorded separately (publication / trigger /
 * claim / access / delivery / review); no single "success" field.
 */
export type ExternalAssetRef = { authority: string; id: string; version: string; hash: string };
/**
 * Issue #167 R1/R5：仓库可见性只能取 Host 读到的事实。`unknown` 表示 Host 未能核实
 * （未配置读取、403、形状不符）；它绝不回退 `private`，也不参与猜测。
 */
export type ExternalRepositoryVisibility = 'private' | 'public' | 'unknown';
export type ExternalRepositoryRef = { stableId: string; visibility: ExternalRepositoryVisibility };
/** 冻结显示映射（R5）：已知值照写，未核实如实标注。 */
export function repositoryVisibilityLabel(visibility: ExternalRepositoryVisibility): string {
  return visibility === 'public' ? 'public' : visibility === 'private' ? 'private' : '可见性未知（Host 未能核实）';
}
export type ExternalConnectionRef = { stableId: string; accountId: string };
export type ExternalDisclosure = { source: ExternalAssetRef; text: string; sha256: string; mediaType?: string };
export type ExternalResourcePolicy = { maxWorks: number; windowHours: number };

/** Per-dispatch default ceiling (1 work / 24h). An explicitly approved lower policy wins; anything above needs separate confirmation. */
export const DEFAULT_EXTERNAL_RESOURCE_POLICY: ExternalResourcePolicy = Object.freeze({ maxWorks: 1, windowHours: 24 });

export type ExternalWorkMemberPackPolicy = {
  contractVersion: 1;
  enterpriseId: string;
  projectId: string;
  taskId: string;
  scopeMode: 'deny-detail';
  permissionDigest: string;
  grantIds: string[];
  effectiveValidUntil?: string;
  bindingConnectionId: string;
  bindingAccountId: string;
  bindingRevision: number;
  bindingSelectionDigest?: string;
};

export type WorkGrant = {
  grantId: string;
  grantVersion: number;
  projectId: string;
  taskId: string;
  goal: string;
  scope: string;
  forbidden: string;
  allowedExecutors: string[];
  repository: ExternalRepositoryRef;
  assetRefs: ExternalAssetRef[];
  enterprise: string;
  validFrom: string;
  validUntil: string;
  resourcePolicy: ExternalResourcePolicy;
  autoResumeAllowed: boolean;
  protocol?: 'optracall-work/v2';
  enterpriseId?: string;
  connection?: ExternalConnectionRef;
  allowedGitHubAccounts?: string[];
  disclosures?: ExternalDisclosure[];
  /** Host-only frozen qualification snapshot for restricted member-pack consumer projects; never serialized into v2 register. */
  memberPackPolicy?: ExternalWorkMemberPackPolicy;
  sourceCaseRef?: { caseId: string; issueId: string };
  sourceConvention?: string;
  createdAt: string;
};

export type ExternalWorkStatus = 'authorized' | 'cancelled';
export type ExternalWork = {
  workId: string;
  projectId: string;
  taskId: string;
  revision: number;
  summary: string;
  deliveryCriteria: string;
  inputs: ExternalAssetRef[];
  targetExecutor?: string;
  grantId: string;
  grantVersion: number;
  status: ExternalWorkStatus;
  createdAt: string;
  updatedAt: string;
};

export type ExternalPublicationAction = 'issue-create' | 'issue-comment' | 'external-trigger';
export type ExternalPublicationStatus = 'prepared' | 'submitted' | 'succeeded' | 'rejected' | 'unknown';
/** Publisher intent and its cloud receipt are distinct from the local business review. */
export type ExternalControl = {
  kind: 'review' | 'supplement' | 'cancel';
  requestId: string;
  requestHash: string;
  /** Stable business intent; a retry is permitted only after a known rejection. */
  intentId?: string;
  retryOf?: string;
};
export type PublicationAttempt = {
  operationId: string;
  workId: string;
  revision: number;
  action: ExternalPublicationAction;
  /** SHA-256 of the exact outbound body; a different body under the same operation identity is a conflict. */
  bodyHash: string;
  control?: ExternalControl;
  serviceRef?: string;
  repositoryId?: string;
  issueId?: string;
  status: ExternalPublicationStatus;
  /** Diagnostic identity of the process that performed the submission; kept after later transitions. */
  submissionProcess?: string;
  createdAt: string;
  updatedAt: string;
};

export type ClaimStatus = 'active' | 'released' | 'revoked' | 'expired';
export type Claim = {
  claimId: string;
  workId: string;
  revision: number;
  principal: string;
  epoch: number;
  leaseDeadline: string;
  status: ClaimStatus;
  reason?: string;
  createdAt: string;
  updatedAt: string;
};

export type DeliveryPreservation = 'pending' | 'preserved' | 'failed' | 'unknown' | 'link-only';
export type ExternalDeliveryFacts = { done: string[]; notDone: string[]; failed: string[]; unknown: string[] };
/** Host 分配的 external-delivery 存储条目；relativePath 在 dataRoot/external-delivery 之下，绝不指向 native 060_reports。 */
export type ExternalDeliveryStorageEntry = { logicalPath: string; relativePath: string; sha256: string; bytes: number; mediaType?: string };
/** 仅登记的外部链接：字节未在本机保全，绝不冒充"字节已验"。 */
export type ExternalDeliveryLinkEntry = { logicalPath: string; url: string };
/**
 * v0.5 E06（schema 2 加法）：交付评论的原 Agent 真实正文。text 是云端可信交付评论去掉机器段后的
 * 自由正文（UTF-8，≤64KiB）；sha256 是它的重算 hash，与云端记录 commentTextSha256 核对一致才落账。
 * commentId 是来源评论的稳定 ID（inputCommentId）。正文只经 delivery-read 分块交给原 Agent，
 * 绝不携带 Host 私有路径。
 */
export type ExternalDeliveryBody = { commentId: number; text: string; sha256: string };
/**
 * v0.5 E06（schema 2 加法）：交付的云端可信来源坐标。stateCommit/seq 固定本次读取的云端状态版本；
 * acceptedAt 是云端可信接受时刻（按时性唯一来源）；commentCreatedAt 是评论自身创建时刻（另记）；
 * inputCommentId 是交付评论的稳定 ID。这些只用于审计与续接引用，绝不授予新的出站资格。
 */
export type ExternalDeliveryCloud = { stateCommit: string; seq: number; acceptedAt: string; commentCreatedAt: string; inputCommentId: number };
export type ExternalDeliveryRef = {
  deliveryId: string;
  workId: string;
  revision: number;
  claimId: string;
  idempotencyKey: string;
  manifestHash: string;
  preservation: DeliveryPreservation;
  /** preservation=preserved 时必须非空；link-only 交付可同时携带已验字节的 storage 条目。 */
  storage?: ExternalDeliveryStorageEntry[];
  links?: ExternalDeliveryLinkEntry[];
  /** failed/unknown 的审计原因（missing_pieces/content_hash_mismatch/blob_hash_mismatch/save_failed 等）。 */
  preservationReason?: string;
  assetsUsed: ExternalAssetRef[];
  facts: ExternalDeliveryFacts;
  late: boolean;
  createdAt: string;
  /** v0.5 E05（schema 2 加法）：云端投影交付的本地实际拉取时刻；createdAt 保持云端可信 acceptedAt。 */
  pulledAt?: string;
  /** v0.5 E06（schema 2 加法）：原 Agent 交付评论的真实正文（仅云端保全交付携带）。 */
  body?: ExternalDeliveryBody;
  /** v0.5 E06（schema 2 加法）：云端可信来源坐标（仅云端保全交付携带）。 */
  cloud?: ExternalDeliveryCloud;
};

export type ExternalReviewDecisionKind = 'accepted' | 'needs-supplement' | 'rejected';
export type ReviewDecision = {
  reviewId: string;
  workId: string;
  deliveryId: string;
  decision: ExternalReviewDecisionKind;
  reason: string;
  /** Exact hash of the delivery this decision talks about. */
  deliveryHash: string;
  createdAt: string;
};

export type InboxEvent = {
  eventKey: string;
  projectId: string;
  taskId: string;
  workId?: string;
  deliveryId?: string;
  receivedAt: string;
};

// —— v0.5 E05：一键有界手动拉取的云端投影台账（schema 2 加法；缺键的旧台账照常读为 schema 1） ——
// 云端是 work/claim/epoch/lease/按时性的唯一权威；本地只保存"该次读取"的有来源投影，
// 绝不把 lastSuccess 与 lastAttempt 合并成一个 status，也绝不用当前时刻改判云端已接受的按时提交。

/** 固定失败/取消原因枚举：报告里只放这些与数字，不放正文/令牌/自由文本。 */
export type CloudPullFailureReason =
  | 'account_changed' | 'binding_changed' | 'connector_failed' | 'rate_limited'
  | 'cloud_state_missing' | 'cloud_read_shape_invalid' | 'issue_body_changed'
  | 'not-published' | 'work-not-pullable' | 'sync_in_progress' | 'cancelled'
  | 'host_closing' | 'grant_expired' | 'work_cancelled' | 'budget_exceeded'
  | 'cloud_proof_unproven' | 'cloud_history_changed' | 'cloud_trust_changed';
export type CloudPullAttemptStatus = 'succeeded' | 'failed' | 'cancelled';
/** 单次拉取尝试的可回看事实；失败/取消只更新它，绝不覆盖 lastSuccess。 */
export type CloudPullAttempt = {
  roundId: string;
  status: CloudPullAttemptStatus;
  reason?: CloudPullFailureReason;
  startedAt: string;
  finishedAt: string;
  /** 本轮实际发起的连接器读取次数（有界；报告只放数字）。 */
  requests?: number;
};
export type CloudPullDeliveryFile = { logicalPath: string; commit: string; sha256: string; bytes: number };
export type CloudPullSnapshotDelivery = {
  deliveryId: string;
  stateCommit: string;
  seq: number;
  acceptedAt: string;
  commentCreatedAt: string;
  /** 直接复制云端 state 里的 late；晚拉取绝不改判已按时接受的提交。 */
  late: boolean;
  files: CloudPullDeliveryFile[];
};
export type CloudPullSnapshotClaim = { claimId: string; principal: string; epoch: number; leaseDeadline: string; status: string } | null;
export type CloudPullCounts = { requests: number; comments: number; events: number; saved: number; duplicates: number };
/** 一次成功拉取固定下来的不可变云端状态投影；仅代表该次记录，不声称实时或覆盖未来变化。 */
export type CloudPullSnapshot = {
  workId: string;
  roundId: string;
  startedAt: string;
  finishedAt: string;
  pulledAt: string;
  cloudStateCommit: string;
  /** Captured global ref watermark, distinct from this Issue's latest source commit. */
  cloudTipCommit?: string;
  trustDomain?: string;
  cloudSeq: number;
  /** state.lastWriter.acceptedAt；缺失时为 null（不猜测、不冒名）。 */
  cloudAcceptedAt: string | null;
  phase: string;
  revision: number;
  claim: CloudPullSnapshotClaim;
  proofStatus: 'verified' | 'unproven' | 'invalid';
  proofReason?: string;
  deliveries: CloudPullSnapshotDelivery[];
  /** Exact request identity, copied only from the state verified for this pull. */
  controlReceipts?: { requestId: string; requestHash: string; principal: string; outcome: 'accepted' | 'rejected' | 'late'; revision?: number; reason?: string }[];
  counts: CloudPullCounts;
};
/** 每 workId 一条：上次成功投影与上次尝试分开保存。 */
/** 一次点击内本地保全的结果（spec §6.4「本地另记…未保全/保全、失败」）：随 CloudPullRecord 持久化，页面刷新后仍可见。 */
export type CloudPreserveReportEntry = { deliveryId: string; preservation: 'preserved' | 'failed' | 'unknown' | 'link-only'; reason?: string; files: number; bytes: number };
export type CloudPreserveReport = { processed: CloudPreserveReportEntry[]; skipped?: 'unproven' | 'no-deliveries' };
export type CloudPullRecord = {
  workId: string;
  lastSuccess?: CloudPullSnapshot;
  lastAttempt: CloudPullAttempt;
  /** 最近一次成功快照之后的保全报告；只在仍是活动轮次时写入。 */
  preserve?: CloudPreserveReport;
};
/** 去重保存的云端状态事件投影；键为 (workId, commentId, requestHash)。 */
export type CloudPullEvent = {
  workId: string;
  commentId: number;
  seq: number;
  requestHash?: string;
  action?: string;
  outcome?: string;
  reason?: string;
  acceptedAt: string;
  pulledAt: string;
  roundId: string;
};

export type ResumeStatus = 'reserved' | 'accepted' | 'settled' | 'unknown';
export type ResumeReceipt = {
  requestId: string;
  projectId: string;
  taskId: string;
  workId: string;
  revision: number;
  deliveryId: string;
  status: ResumeStatus;
  createdAt: string;
  updatedAt: string;
};

/** Durable "this task proceeds internally" intent. Recorded with zero external side effects. */
export type InternalChoice = { projectId: string; taskId: string; mode: 'internal'; decidedAt: string };

/** Read-only per-task summary derived from the separate fact records; never a merged "success" flag. */
export type ExternalWorkSummaryEntry = {
  workId: string;
  revision: number;
  status: ExternalWorkStatus;
  summary: string;
  grantId: string;
  grantVersion: number;
  createdAt: string;
  publications: Array<{ operationId: string; action: ExternalPublicationAction; status: ExternalPublicationStatus; issueId?: string; createdAt?: string; updatedAt?: string; control?: ExternalControl }>;
  claim: { claimId: string; principal: string; epoch: number; leaseDeadline: string; status: ClaimStatus; createdAt?: string } | null;
  deliveryCount: number;
  reviewCount: number;
  latestReview: { decision: ExternalReviewDecisionKind; reason: string; createdAt?: string } | null;
  /** True when historical/unverified/revoked content is masked under current member-pack re-admission. */
  contentMasked?: boolean;
  maskReason?: string;
  policyMatched?: boolean;
};
export type ExternalTaskSummary = {
  projectId: string;
  taskId: string;
  internalChoice: string | null;
  works: ExternalWorkSummaryEntry[];
};

export class ExternalWorkError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status = 400) { super('外派业务记录操作未能完成。'); this.name = 'ExternalWorkError'; this.code = code; this.status = status; }
}

export function externalRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function externalKeys(value: object, allowed: readonly string[]): void {
  // Unknown keys are corrupt; required fields are enforced by their own validators.
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new ExternalWorkError('external_record_invalid', 503);
}
export function externalText(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.length || value !== value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw new ExternalWorkError('external_record_invalid', 503);
  return value;
}
export function externalOptionalText(value: unknown, max: number): string | undefined {
  return value === undefined ? undefined : externalText(value, max);
}
export function externalHash(value: unknown): string {
  const text = externalText(value, 64);
  if (!/^[a-f0-9]{64}$/.test(text)) throw new ExternalWorkError('external_record_invalid', 503);
  return text;
}
export function externalDate(value: unknown): string {
  const text = externalText(value, 40);
  if (!Number.isFinite(Date.parse(text)) || new Date(text).toISOString() !== text) throw new ExternalWorkError('external_record_invalid', 503);
  return text;
}
export function externalRevision(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1) throw new ExternalWorkError('external_record_invalid', 503);
  return Number(value);
}
export function externalEpoch(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1) throw new ExternalWorkError('external_record_invalid', 503);
  return Number(value);
}
export function externalId(value: unknown, max = 100): string {
  return externalText(value, max);
}
export function parseExternalAssetRef(value: unknown): ExternalAssetRef {
  if (!externalRecord(value)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(value, ['authority', 'id', 'version', 'hash']);
  return { authority: externalText(value.authority, 200), id: externalText(value.id, 300), version: externalText(value.version, 200), hash: externalHash(value.hash) };
}
export function parseExternalAssetRefs(value: unknown): ExternalAssetRef[] {
  if (!Array.isArray(value)) throw new ExternalWorkError('external_record_invalid', 503);
  return value.map(parseExternalAssetRef);
}
export function externalAssetRefText(ref: ExternalAssetRef): string {
  return `${ref.authority}/${ref.id}@${ref.version}#${ref.hash}`;
}

/**
 * Issue #167 R1：把一次真实 repository 元数据读取映射成冻结的可见性事实。
 * 只接受精确形状：精确 full_name 匹配的 repository 对象，`visibility` 为 public/private，
 * 或 `private` 为布尔值。`internal`（企业内部仓）、缺字段、非布尔、403 正文、别的仓库、
 * 非对象一律 `unknown` —— 绝不猜 `private`，也不把 `internal` 说成 public/private。
 */
export function repositoryVisibilityFromMetadata(value: unknown, repositoryId: string): ExternalRepositoryVisibility {
  const wanted = repositoryId.toLowerCase();
  const unwrap = (input: unknown): unknown => externalRecord(input) && input.structuredContent !== undefined ? input.structuredContent : input;
  const exact = (candidate: unknown): ExternalRepositoryVisibility => {
    if (!externalRecord(candidate)) return 'unknown';
    if (typeof candidate.full_name !== 'string' || candidate.full_name.toLowerCase() !== wanted) return 'unknown';
    if (candidate.visibility === 'public') return 'public';
    if (candidate.visibility === 'private') return 'private';
    if (candidate.visibility === undefined) {
      if (candidate.private === true) return 'private';
      if (candidate.private === false) return 'public';
    }
    return 'unknown';
  };
  const body = unwrap(value);
  if (!externalRecord(body)) return 'unknown';
  if (Array.isArray(body.items)) {
    for (const item of body.items) {
      const mapped = exact(item);
      if (mapped !== 'unknown') return mapped;
    }
    return 'unknown';
  }
  return exact(body);
}
