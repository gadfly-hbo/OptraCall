import type { ExternalWork, WorkGrant, PublicationAttempt, ExternalTaskSummary, InternalChoice, ExternalAssetRef, ExternalConnectionRef, ExternalDisclosure, ExternalDeliveryRef, ExternalWorkSummaryEntry, ExternalWorkStatus, ExternalPublicationAction, ExternalPublicationStatus, ExternalRepositoryVisibility, ExternalResourcePolicy, ReviewDecision, ClaimStatus, CloudPullSnapshot, CloudPullAttempt, CloudPreserveReport, CloudPullFailureReason } from '../external-work-types.ts';
import type { ExternalStopRequestRecord, ResumePauseRecord } from '../external-work-store.ts';
import type { ExternalWorkPublicationTemplate } from '../external-work-issue.ts';

/** S6a browser client for the owner-bound external dispatch routes (same pattern as service-connections-client). */

export type ConfirmedOutboundPreview = {
  workId: string;
  grantId: string;
  validFrom: string;
  validUntil: string;
  bodySha256: string;
  memberPackEpoch?: { permissionDigest: string; bindingSelectionDigest: string };
};
export type ExternalOutboundPreviewResult = {
  title: string;
  body: string;
  bodySha256: string;
  bodyBytes: number;
  confirmedOutbound: ConfirmedOutboundPreview;
};
export type AvailableGithubConnectionView = {
  connectionId: string;
  revision: number;
  accountId: string;
  accountLabel?: string;
  repositories: string[];
  scopes: string[];
};
export type ExternalDispatchGrantInput = {
  goal: string;
  scope: string;
  forbidden: string;
  allowedExecutors: string[];
  /** Issue #167 R1：客户端只回传 Host 展示过的事实；Host 仍用自己的读取值覆盖。 */
  repository: { stableId: string; visibility: ExternalRepositoryVisibility };
  assetRefs: ExternalAssetRef[];
  /** Legacy grants only; a v2 grant carries no remote asset-read refs. */
  enterprise?: string;
  validUntil: string;
  summary: string;
  deliveryCriteria: string;
  targetExecutor?: string;
  inputs?: ExternalAssetRef[];
  autoResumeAllowed?: boolean;
  sourceCaseRef?: { caseId: string; issueId: string };
  /** R-U1: intake mode persisted on the grant; 'workbuddy' only for a joint-verified configuration. */
  mode?: 'github' | 'workbuddy';
  /** v0.5 E03: the new UI only sends optracall-work/v2 grants. */
  protocol?: 'optracall-work/v2';
  /** v2: only the enterpriseId is submitted; the Host back-fills the display name. */
  enterpriseId?: string;
  /** v2: must match the task's trusted GitHub binding. */
  connection?: ExternalConnectionRef;
  /** v2: stable GitHub account IDs from the trusted binding; identical to allowedExecutors. */
  allowedGitHubAccounts?: string[];
  /** v2: the exact texts allowed to leave for GitHub; zero excerpts is valid. */
  disclosures?: ExternalDisclosure[];
  /** Issue #176 F2: Host-rendered exact outbound preview confirmed by the user. */
  confirmedOutbound?: ConfirmedOutboundPreview;
};
export type MemberPackDispatchPolicyView = {
  restricted: boolean;
  isConstructionOwner: boolean;
  allowed: boolean;
  reason: string;
  scopeMode: 'none' | 'deny-detail' | 'allowlist';
  enterpriseId: string | null;
  effectiveValidUntil: string | null;
  permissionDigest: string;
  bindingSelectionDigest?: string | null;
  /** Original Task context floor, not a new permission authority. Unknown stays closed. */
  contextStartAt?: number | null;
  zeroExcerptOnly: boolean;
  hasHostBinding: boolean;
  bindingAccountId: string | null;
  bindingRepositories: string[];
};
export type ExternalDispatchView = { summary: ExternalTaskSummaryV2; pause: ResumePauseRecord | null; pull: { mode: 'manual'; polling: boolean }; memberPackPolicy?: MemberPackDispatchPolicyView };
export type ExternalAuthorizeResult = { grant: WorkGrant; work: ExternalWork };
export type ExternalCancelResult = { work: ExternalWork; stopRequest: ExternalStopRequestRecord };
export type ExternalPublishResult = { attempt: PublicationAttempt; dispatched: boolean };

/**
 * v0.5 E09：本地保全/核验分区所需的每交付投影（Host summary 加法字段）。
 * pulledAt（本地拉取时间）与 cloudAcceptedAt（云端接受时间）分开；review 是该交付的最近一次
 * 原 Agent 结论；bodyPreview 是云端评论真实正文的前 200 字（Host 切片，UI 不再截断伪造）。
 */
export type ExternalDeliveryPreservationEntry = {
  deliveryId: string;
  revision: number;
  preservation: ExternalDeliveryRef['preservation'];
  late: boolean;
  preservationReason?: string;
  pulledAt?: string;
  cloudAcceptedAt?: string;
  review?: { decision: ReviewDecision['decision']; reason: string } | null;
  bodyPreview?: string | null;
  files: Array<{ logicalPath: string; sha256: string; bytes: number }>;
  links: Array<{ logicalPath: string; url: string }>;
};
/** v0.5 E09：summary 加法字段后的每 work 视图（旧 Host 响应缺字段时全部按缺省处理）。 */
export type ExternalWorkSummaryV2Entry = ExternalWorkSummaryEntry & {
  autoResumeAllowed?: boolean;
  stopRequests?: ExternalStopRequestRecord[];
  protocol?: 'optracall-work/v2';
  cloudPull?: { lastSuccess: CloudPullSnapshot | null; lastAttempt: CloudPullAttempt; preserve: CloudPreserveReport | null } | null;
  deliveryPreservation?: ExternalDeliveryPreservationEntry[];
  publicationTemplate?: ExternalWorkPublicationTemplate | null;
  /** Host 对已发布修订做的逐字节核对后的只读回放（sha256 与发布回执一致才暴露）。 */
  issuePreview?: { revision: number; body: string; bodySha256: string } | null;
};
export type ExternalTaskSummaryV2 = Omit<ExternalTaskSummary, 'works'> & { works: ExternalWorkSummaryV2Entry[] };

/** v0.5 E09：一键拉取的客户端封装。POST 触发一轮有界拉取；客户端断开即取消（signal 透传）。 */
export type ExternalCloudPullOutcome =
  | { status: 'succeeded'; snapshot: CloudPullSnapshot; record?: unknown; report?: { preserve?: CloudPreserveReport } }
  | { status: 'failed'; reason: CloudPullFailureReason; record?: unknown; requests: number }
  | { status: 'cancelled'; record?: unknown; requests: number };
export async function pullExternalWork(projectId: string, taskId: string, workId: string, signal?: AbortSignal): Promise<{ pull: ExternalCloudPullOutcome }> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/works/${encodeURIComponent(workId)}/pull`, 'POST', {}, signal);
}

/** v0.5 E08/E09：手动单次核验（resume-resume）的真实结果；pending 原因原样展示，不自动重试。 */
export type ExternalResumeOutcome = { dispatched: number; skipped: number; pending: Array<{ deliveryId: string; reason: string }> };

/** v0.5 E09：拉取失败/取消原因枚举 → 中文（只翻译固定枚举，绝不携带正文/令牌/自由文本）。 */
export const cloudPullFailureText: Record<string, string> = {
  account_changed: '账号资格已变化，本次未导入新状态。',
  binding_changed: '任务的 GitHub 绑定已变化，请核对任务账号连接。',
  connector_failed: 'GitHub 连接读取失败，请核对连接后重试。',
  rate_limited: 'GitHub 读取被限流，请稍后重试。',
  cloud_state_missing: '云端可信状态记录缺失；接单器可能尚未登记本工作。',
  cloud_read_shape_invalid: '云端状态读取结果不合法，本次未导入。',
  cloud_proof_unproven: '本次云端状态尚无完整证明，已保留旧快照。',
  cloud_history_changed: '云端历史与本机已保存的记录不连续，请维护者核对；旧快照保留。',
  cloud_trust_changed: '接单器可信配置已变化，请核对原授权；旧快照保留。',
  issue_body_changed: '工单登记正文已变化，只读核定前不导入新状态。',
  'not-published': '工单尚未确认发布，没有可拉取的云端状态。',
  'work-not-pullable': '当前工作不处于可拉取状态。',
  sync_in_progress: '已有一轮拉取正在进行。',
  cancelled: '本次拉取已取消。',
  host_closing: '本机服务正在关闭，拉取已中止。',
  grant_expired: '外派授权期限已结束；历史事实保留，可只读核定。',
  work_cancelled: '外派已取消，停止拉取。',
  budget_exceeded: '本轮读取额度已用尽。',
};
export const cloudPullFailureLabel = (reason: string | undefined, fallback = '本次拉取未完成。'): string => (reason ? cloudPullFailureText[reason] ?? `本次拉取未完成（${reason}）。` : fallback);

/** v0.5 E09：resume-resume pending 原因 → 中文（未知原因保留原枚举，可定位）。 */
export const resumePendingText: Record<string, string> = {
  busy: '原任务正忙',
  paused: '原任务核验已暂停',
  auto_resume_disabled: '本次授权未允许自动核验',
  grant_not_valid: '授权窗口已变化',
  stopped: '已记录停止请求',
  late: '迟到交付已隔离',
  not_preserved: '交付未保全',
  already_reviewed: '该交付已有核验结论',
  task_unavailable: '原任务当前不可运行',
  work_cancelled: '外派已取消',
  work_not_found: '工作记录缺失',
  grant_mismatch: '授权版本不匹配',
  unrelated: '记录不属于本任务',
  no_delivery_binding: '交付绑定缺失',
  delivery_missing: '交付记录缺失',
  native_status_unknown: '原会话状态未知',
  dispatch_failed: '派发失败',
};
export const resumePendingLabel = (reason: string): string => resumePendingText[reason] ?? `待处理（${reason}）`;

/**
 * v0.5 E09：云端 phase → 主状态文案（spec §6 L127 七类；claimed=已领取，待开工 与 running=执行中 严格分开）。
 * 未知 phase 如实标待核并保留原枚举，绝不猜测。
 */
export type CloudPhaseView = { label: string; tone: 'green' | 'amber' | 'red' | 'gray' };
export function cloudPhaseView(phase: string | undefined): CloudPhaseView {
  switch (phase) {
    case 'awaiting-claim': return { label: '等待领取', tone: 'gray' };
    case 'claim-pending': return { label: '领取请求待云端确认', tone: 'amber' };
    case 'claimed': return { label: '已领取，待开工', tone: 'gray' };
    case 'running': return { label: '执行中', tone: 'green' };
    case 'delivered': return { label: '已交付，待拉取或核验', tone: 'amber' };
    case 'accepted': return { label: '云端已接受', tone: 'green' };
    case 'rejected': return { label: '云端已不接受', tone: 'red' };
    case 'cancelled': return { label: '云端已取消，停止待核', tone: 'red' };
    case 'expired': return { label: '云端已到期', tone: 'red' };
    default: return { label: `云端状态待核（${phase ?? 'unknown'}）`, tone: 'amber' };
  }
}
/** 本地保全状态 → 文案（已保全／未保全／仅链接／待核／失败〈原因〉）。 */
export const preservationLabel = (preservation: string, reason?: string): string =>
  preservation === 'preserved' ? '已保全'
  : preservation === 'link-only' ? '仅链接'
  : preservation === 'unknown' ? '待核'
  : preservation === 'failed' ? `失败（${reason ?? '原因未记录'}）`
  : '未保全';
/** A pull can preserve its cloud snapshot while failing to create any local DeliveryRef. */
export const unpreservedCloudDeliveries = (pull: ExternalWorkSummaryV2Entry['cloudPull']) =>
  pull?.preserve?.processed.filter(entry => entry.preservation === 'failed' || entry.preservation === 'unknown') ?? [];
export const preservationFailureReason = (reason?: string): string => ({
  content_hash_mismatch: '文件内容与交付清单不一致', comment_hash_mismatch: '交付评论与云端记录不一致',
  comment_missing: '交付评论缺失，尚无法核对', missing_pieces: '交付材料缺失或不可读取',
  file_too_large: '交付文件超过本次保全额度', save_failed: '本机保存失败',
}[reason ?? ''] ?? '保全原因待核');
/** 冻结 Demo 的本地时间格式（zh-CN、24 小时制）；无效时间如实返回原值。 */
export const localTime = (iso: string | undefined | null): string => {
  if (!iso) return '';
  const moment = Date.parse(iso);
  return Number.isFinite(moment) ? new Date(moment).toLocaleString('zh-CN', { hour12: false }) : iso;
};
export type ExternalDispatchSettings = {
  core: {
    github: { status: string; verified: boolean; accountLabel?: string; repositories?: string[] };
    protectedMcp: { available: boolean; reason?: string };
    executorClosedLoop: { verified: boolean; reason?: string };
  };
  optional: { optional: true; defaultState: 'integration_unverified'; connection: string; ready: boolean; verification: { apiOnline: string; connector: string; joint: string }; quota: { limit: number } };
  /** v0.5 E09 加法：云端接单器的真实就绪状态；workflow 细节只在 ready 且 Host 提供时出现。 */
  cloudReceiver?: { ready: boolean; configured?: boolean; checkedAt?: string; reason?: string; workflow?: { path: string; stateRef?: string; reviewedCodeSha?: string } };
  /** v0.5 E09 加法：最近一次任务会话观察到的本地资产 MCP 能力；null＝尚无会话记录。 */
  localMcp?: {
    observedAt: string;
    projectId?: string;
    taskId?: string;
    sessionId?: string;
    requestId?: string;
    lifecycle?: 'live' | 'closed' | 'historical' | 'unknown';
    source?: 'live-session' | 'native-history';
    scanCoverage?: {
      complete: boolean;
      scannedSessions: number;
      totalSessions: number;
      unscannedSessions: number;
      unreadableSessions?: number;
      truncatedReason?: 'file_budget_exhausted' | 'byte_budget_exhausted';
    };
    tools?: string[];
    clientCalls?: number;
    serverHandlerCalls?: number;
    failedCalls?: number;
    cancelledCalls?: number;
    validationFailures?: number;
    directCalls?: number;
    codemodeCalls?: number;
    failure?: string;
  } | null;
};

const errorMessages: Record<string, string> = {
  external_profile_forbidden: '当前任务或项目不能使用外派；内部工作沿原权限继续。',
  external_enterprise_required: '外派授权需要明确的企业范围；不回退默认。',
  external_grant_invalid: '外派授权输入不完整或有越界字段；请核对外派范围后重试。',
  external_grant_expired: '授权期限必须明确晚于当前时间。',
  external_grant_rate_limited: '已达当前授权策略的频次上限；先核对原工作或明确调整策略。',
  external_policy_exceeds_default: '资源策略不能超过默认上限；需要更高额度时另行确认。',
  external_policy_rate_limited: '当前窗口内外派次数已达上限；请先核对原工作。',
  external_asset_not_qualified: '所选资产不在原 Studio/语义目录当前资格内；请缩小或更换资产范围。',
  external_work_active: '已有进行中的外派工作；请先在原工作内取消或核对，再切换完成方式。',
  external_work_not_found: '外派工作不存在或不属于当前任务。',
  external_publisher_unconfigured: '发布通道尚未装配；本轮未产生任何出站动作。',
  external_publish_binding_missing: '本任务还没有已核验的 GitHub 协作绑定；请先在右栏任务账号连接开启。',
  external_workbuddy_unconfigured: 'WorkBuddy 适配未装配；纯 GitHub 路径不受影响。',
  external_workbuddy_not_ready: 'WorkBuddy 联合验证未通过，保持禁用。',
  external_dispatch_owner_mismatch: '返回的外派台账属于其他任务或项目；已拒绝显示。请刷新核对归属。',
  external_cloud_receiver_not_ready: '云端接单器未就绪（尚未完成一次性接入），本次未创建新外派；内部完成与本地资产读取不受影响。',
  external_enterprise_not_found: '所选企业不存在；请刷新后重新选择。',
  external_enterprise_mismatch: '项目已关联其他企业；不能静默切换企业范围，请先在原企业入口核对。',
  external_enterprise_directory_unavailable: '企业目录暂不可用；本次未产生任何外派记录。',
  external_connection_mismatch: 'GitHub 连接身份已变化或与所选连接不匹配；请刷新任务账号连接后重试。',
  external_connection_unavailable: '本任务还没有可信的 GitHub 协作绑定；请先在任务账号连接开启 GitHub 协作。',
  external_repository_not_allowed: '所选仓库不在当前可信连接的授权范围内。',
  external_account_not_trusted: '允许的 GitHub 账户必须来自当前可信连接；不接受 generic-agent 或自报名称。',
  external_repository_visibility_changed: '仓库可见性已变化（或本次无法核实）：本次未发布任何内容，原确认不再覆盖当前披露范围；请重新核对仓库可见性并确认新的外派范围。',
  external_disclosure_hash_mismatch: '披露摘录的正文与 hash 不一致；请重新读取候选后再确认。',
  external_disclosure_invalid: '披露摘录内容不合法（为空、超过 64KiB 或含控制字符）。',
  external_v2_protocol_required: '受限会员包消费项目仅支持 optracall-work/v2 冻结工单通道，不回落旧版协议。',
  external_zero_excerpt_required: '受限会员包消费项目仅支持零摘录外派，不能附带资料摘录或资产引用。',
  external_grant_exceeds_project_authority: '工单有效期不能超过企业权责方授予的项目外派资格有效期。',
  external_work_policy_unverified: '该工单缺当前权限核定证据或权限已变化，原文仅保全、不返回。',
  external_comment_publish_forbidden: '受限会员包任务只允许发布冻结工单正文，不开放任意评论出站。',
  external_outbound_preview_mismatch: '实际出站正文与刚才预览确认的字节不一致，本次已拒绝且零出站；请刷新预览后重新确认。',
  sync_in_progress: '已有一轮拉取正在进行；等待完成或取消后再试。',
  host_closing: '本机服务正在关闭，本次操作已中止。',
};
export const memberPackPolicyReasonText = (policy: MemberPackDispatchPolicyView | undefined): string => {
  if (!policy) return '资格核对中';
  if (!policy.restricted && policy.isConstructionOwner) return '本项目是建设主项目，沿原合同，不由本窄出口接管';
  if (!policy.restricted) return '普通项目，按原外派合同';
  if (policy.allowed) {
    return policy.hasHostBinding ? '资格齐备（零摘录外派）' : '已获外派资格 · 待绑定 Host 连接';
  }
  switch (policy.reason) {
    case 'detail_allowlist_not_eligible': return '本期不对有明细读取权的消费项目开放外派';
    case 'external_work_grant_missing': return '企业权责方尚未授予本项目零摘录外派资格';
    case 'external_work_grant_expired': return '项目外派资格已到期';
    case 'external_work_grant_revoked': return '权限已撤回，本地已冻结';
    case 'member_pack_external_dispatch_disabled': return '受限会员包外派未启用（默认关闭或已回退）；仅保留安全取消与审计';
    case 'member_pack_disabled': return '会员包处于只读回退状态，暂不可新建外派';
    default: return '当前项目暂不具备受控零摘录外派资格';
  }
};
export class ExternalDispatchRequestError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status: number) {
    super(errorMessages[code] ?? (status === 409 ? '外派或任务正在使用中，或状态已变化。请刷新核对原记录。' : status === 403 ? '当前任务或账号未获得所需授权，请核对外派范围与连接。' : status === 404 ? '外派工作或任务不存在，请刷新核对。' : '外派操作未完成，原任务与输入保留，请核对原记录后重试。'));
    this.name = 'ExternalDispatchRequestError';
    this.code = code; this.status = status;
  }
}
export class ExternalDispatchUncertain extends Error {
  constructor() { super('本次外派操作的结果尚未确认。请先刷新台账状态；不会自动重复提交。'); this.name = 'ExternalDispatchUncertain'; }
}
export const externalDispatchErrorText = (error: unknown) => error instanceof ExternalDispatchRequestError || error instanceof ExternalDispatchUncertain ? error.message : '暂时无法读取外派台账，请检查本机服务后重试。';

async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { method, mode: 'same-origin', credentials: 'omit', cache: 'no-store', headers: { 'content-type': 'application/json', 'x-optracall-client': '1' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...(signal ? { signal } : {}) });
  } catch (error) {
    if (signal?.aborted || method === 'GET') throw error;
    throw new ExternalDispatchUncertain();
  }
  let value: unknown;
  try { value = await response.json(); } catch { if (method !== 'GET' && response.status >= 500) throw new ExternalDispatchUncertain(); throw new ExternalDispatchRequestError('external_dispatch_response_invalid', response.status); }
  if (!response.ok) {
    const code = value && typeof value === 'object' && 'code' in value && typeof value.code === 'string' ? value.code : 'external_dispatch_request_failed';
    throw new ExternalDispatchRequestError(code, response.status);
  }
  return value as T;
}

const owner = (path: string) => `${path}/external-dispatch`;

function assertOwner(summary: { projectId: string; taskId: string; works: unknown[] }, projectId: string, taskId: string): void {
  if (!summary || summary.projectId !== projectId || summary.taskId !== taskId || !Array.isArray(summary.works)) throw new ExternalDispatchRequestError('external_dispatch_owner_mismatch', 409);
}

export async function readTaskExternalDispatch(projectId: string, taskId: string, signal?: AbortSignal): Promise<ExternalDispatchView> {
  const value = await request<{ summary: ExternalTaskSummaryV2; pause: ResumePauseRecord | null; pull?: { mode: 'manual'; polling: boolean }; memberPackPolicy?: MemberPackDispatchPolicyView }>(owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`), 'GET', undefined, signal);
  assertOwner(value.summary, projectId, taskId);
  // 缺省 pull 字段按最保守语义处理：手动、零轮询（旧 Host 也不会因此变成自动拉取）。
  return { summary: value.summary, pause: value.pause ?? null, pull: value.pull ?? { mode: 'manual', polling: false }, ...(value.memberPackPolicy ? { memberPackPolicy: value.memberPackPolicy } : {}) };
}
export async function setTaskExternalDispatchBinding(projectId: string, taskId: string, input: { enabled: boolean; expectedConnectionRevision?: number; scopes?: string[]; repositories?: string[] }): Promise<{ task: unknown; memberPackPolicy?: MemberPackDispatchPolicyView }> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/binding`, 'PUT', input);
}
export async function previewExternalWorkOutbound(projectId: string, taskId: string, grant: ExternalDispatchGrantInput, signal?: AbortSignal): Promise<{ preview: ExternalOutboundPreviewResult }> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/preview-outbound`, 'POST', grant, signal);
}
export async function authorizeExternalWork(projectId: string, taskId: string, grant: ExternalDispatchGrantInput): Promise<ExternalAuthorizeResult> {
  const value = await request<ExternalAuthorizeResult>(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/authorize`, 'POST', grant);
  if (!value?.grant?.grantId || !value?.work?.workId) throw new ExternalDispatchRequestError('external_dispatch_response_invalid', 409);
  return value;
}
export async function chooseInternalCompletion(projectId: string, taskId: string): Promise<{ choice: InternalChoice }> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/choose-internal`, 'POST', {});
}
export async function cancelExternalWork(projectId: string, taskId: string, workId: string, reason: string): Promise<ExternalCancelResult> {
  const value = await request<ExternalCancelResult>(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/works/${encodeURIComponent(workId)}/cancel`, 'POST', { reason });
  if (!value?.work || value.work.workId !== workId || !value?.stopRequest?.stopRequestId) throw new ExternalDispatchRequestError('external_dispatch_owner_mismatch', 409);
  return value;
}
export async function pauseExternalResume(projectId: string, taskId: string, reason: string): Promise<{ pause: ResumePauseRecord }> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/pause-resume`, 'POST', { reason });
}
export async function resumeExternalResume(projectId: string, taskId: string): Promise<{ pause: null; resumed?: ResumePauseRecord; resume?: ExternalResumeOutcome }> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/resume-resume`, 'POST', {});
}
export async function publishExternalWork(projectId: string, taskId: string, workId: string, input: { revision: number; action: 'issue-create' | 'issue-comment'; body: string }): Promise<ExternalPublishResult> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/works/${encodeURIComponent(workId)}/publish`, 'POST', input);
}
export async function readExternalDispatchSettings(signal?: AbortSignal): Promise<ExternalDispatchSettings> {
  return request('/api/external-dispatch/settings', 'GET', undefined, signal);
}
export async function checkExternalCloudReceiver(repositoryId: string): Promise<{ cloudReceiver: NonNullable<ExternalDispatchSettings['cloudReceiver']> }> {
  return request('/api/external-dispatch/receiver-check', 'POST', { repositoryId });
}
/** R-U1: the real qualified-asset authorization candidates (exact name/version/authority/scope). */
export type ExternalAssetCandidate = ExternalAssetRef & { title: string; scope: string };
export async function readExternalAssetCandidates(projectId: string, taskId: string, signal?: AbortSignal): Promise<{ projectId: string; taskId: string; candidates: ExternalAssetCandidate[] }> {
  const value = await request<{ projectId: string; taskId: string; candidates: ExternalAssetCandidate[] }>(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/asset-candidates`, 'GET', undefined, signal);
  if (!value || value.projectId !== projectId || value.taskId !== taskId || !Array.isArray(value.candidates)) throw new ExternalDispatchRequestError('external_dispatch_owner_mismatch', 409);
  return value;
}

/** v0.5 E03: trusted drawer inputs — the task's real GitHub binding, the enterprise directory as names, and the honest cloud-receiver state. */
export type ExternalDispatchOptions = {
  projectId: string;
  taskId: string;
  github: { connectionId: string; accountId: string; accountLabel?: string; repositories: string[] } | null;
  /** Issue #176 F5: Host-verified GitHub connections available for Host-only task binding on restricted tasks. */
  availableGithubConnections?: AvailableGithubConnectionView[];
  /** Issue #167 R1（加法）：每个准入仓的真实可见性事实；旧 Host 缺字段时按未知处理。 */
  repositoryFacts?: { stableId: string; visibility: ExternalRepositoryVisibility; checkedAt?: string; reason?: 'repository_metadata_capability_missing' | 'read_failed' }[];
  enterprises: { id: string; name: string }[];
  associatedEnterpriseId: string | null;
  cloudReceiver: { ready: boolean; configured?: boolean; checkedAt?: string; reason?: string };
  zeroExcerptOnly?: boolean;
  memberPackPolicy?: MemberPackDispatchPolicyView;
};
export async function readExternalDispatchOptions(projectId: string, taskId: string, signal?: AbortSignal): Promise<ExternalDispatchOptions> {
  const value = await request<ExternalDispatchOptions>(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/dispatch-options`, 'GET', undefined, signal);
  if (!value || value.projectId !== projectId || value.taskId !== taskId || !Array.isArray(value.enterprises)) throw new ExternalDispatchRequestError('external_dispatch_owner_mismatch', 409);
  return value;
}

/** v0.5 E03: exact outward-text disclosure candidates with real source/limitations; faults stay locatable, an empty catalog is honest. */
export type ExternalDisclosureCandidate = { ref: ExternalAssetRef; title: string; text: string; sha256: string; source: string; limitations: string[]; truncated: boolean };
export type ExternalDisclosureCandidateFault = { ref: ExternalAssetRef | null; code: string; detail: string };
export type ExternalDisclosureCandidatesView = { projectId: string; taskId: string; candidates: ExternalDisclosureCandidate[]; faults: ExternalDisclosureCandidateFault[]; catalog: 'ok' | 'empty' | 'unavailable' | 'no-enterprise' };
export async function readExternalDisclosureCandidates(projectId: string, taskId: string, signal?: AbortSignal): Promise<ExternalDisclosureCandidatesView> {
  const value = await request<ExternalDisclosureCandidatesView>(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/disclosure-candidates`, 'GET', undefined, signal);
  if (!value || value.projectId !== projectId || value.taskId !== taskId || !Array.isArray(value.candidates) || !Array.isArray(value.faults)) throw new ExternalDispatchRequestError('external_dispatch_owner_mismatch', 409);
  return value;
}

/** S6b read-only delivery view: per-work ledger facts (publications/claim/grant/deliveries/reviews), never a merged success flag. */
export type ExternalDeliveryGrantView = {
  grantId: string;
  grantVersion: number;
  goal: string;
  scope: string;
  enterprise: string;
  allowedExecutors: string[];
  repository: { stableId: string; visibility: ExternalRepositoryVisibility };
  validFrom: string;
  validUntil: string;
  assetRefs: ExternalAssetRef[];
  /** v0.5 E03: the complete frozen authorization for the read-only snapshot. */
  forbidden?: string;
  resourcePolicy?: ExternalResourcePolicy;
  autoResumeAllowed?: boolean;
  protocol?: 'optracall-work/v2';
  enterpriseId?: string;
  connection?: ExternalConnectionRef;
  allowedGitHubAccounts?: string[];
  disclosures?: ExternalDisclosure[];
};
export type ExternalDeliveryWorkEntry = {
  workId: string;
  revision: number;
  status: ExternalWorkStatus;
  summary: string;
  deliveryCriteria: string;
  createdAt: string;
  /** R-U1: the persisted intake mode; 'workbuddy' when the optional verified adapter was chosen. */
  targetExecutor?: string | null;
  publications: Array<{ operationId: string; action: ExternalPublicationAction; status: ExternalPublicationStatus; issueId?: string }>;
  claim: { claimId: string; principal: string; epoch: number; leaseDeadline: string; status: ClaimStatus } | null;
  grant: ExternalDeliveryGrantView | null;
  deliveries: ExternalDeliveryRef[];
  reviews: ReviewDecision[];
  cloudPull?: ExternalWorkSummaryV2Entry['cloudPull'];
  stopRequests?: ExternalWorkSummaryV2Entry['stopRequests'];
};
export type ExternalDeliveriesView = { projectId: string; taskId: string; works: ExternalDeliveryWorkEntry[] };
/** S6b read-only asset view: the exact allowlist plus delivery-declared references. */
export type ExternalAssetReferenceEntry = { deliveryId: string; revision: number; createdAt: string; preservation: string; assetsUsed: ExternalAssetRef[] };
export type ExternalAssetWorkEntry = { workId: string; revision: number; status: ExternalWorkStatus; summary: string; grant: ExternalDeliveryGrantView | null; references: ExternalAssetReferenceEntry[] };
export type ExternalAssetsView = { projectId: string; taskId: string; works: ExternalAssetWorkEntry[] };
/** S6b read-only per-project summary feed for Case/project task rows. */
export type ExternalProjectSummaries = { projectId: string; tasks: Array<{ taskId: string; works: ExternalWorkSummaryEntry[] }> };

export async function readTaskExternalDeliveries(projectId: string, taskId: string, signal?: AbortSignal): Promise<ExternalDeliveriesView> {
  const value = await request<ExternalDeliveriesView>(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/deliveries`, 'GET', undefined, signal);
  assertOwner(value, projectId, taskId);
  return value;
}
export async function readTaskExternalAssets(projectId: string, taskId: string, signal?: AbortSignal): Promise<ExternalAssetsView> {
  const value = await request<ExternalAssetsView>(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/assets`, 'GET', undefined, signal);
  assertOwner(value, projectId, taskId);
  return value;
}
export async function readProjectExternalSummaries(projectId: string, signal?: AbortSignal): Promise<ExternalProjectSummaries> {
  return request<ExternalProjectSummaries>(`/api/projects/${encodeURIComponent(projectId)}/external-dispatch/summaries`, 'GET', undefined, signal);
}
