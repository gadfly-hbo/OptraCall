import type { ExternalWork, WorkGrant, PublicationAttempt, ExternalTaskSummary, InternalChoice, ExternalAssetRef, ExternalConnectionRef, ExternalDisclosure, ExternalDeliveryRef, ExternalWorkSummaryEntry, ExternalWorkStatus, ExternalPublicationAction, ExternalPublicationStatus, ExternalResourcePolicy, ReviewDecision, ClaimStatus } from '../external-work-types.ts';
import type { ExternalStopRequestRecord, ResumePauseRecord } from '../external-work-store.ts';

/** S6a browser client for the owner-bound external dispatch routes (same pattern as service-connections-client). */

export type ExternalDispatchGrantInput = {
  goal: string;
  scope: string;
  forbidden: string;
  allowedExecutors: string[];
  repository: { stableId: string; visibility: 'private' | 'public' };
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
};
export type ExternalDispatchView = { summary: ExternalTaskSummary; pause: ResumePauseRecord | null };
export type ExternalAuthorizeResult = { grant: WorkGrant; work: ExternalWork };
export type ExternalCancelResult = { work: ExternalWork; stopRequest: ExternalStopRequestRecord };
export type ExternalPublishResult = { attempt: PublicationAttempt; dispatched: boolean };
export type ExternalDispatchSettings = {
  core: {
    github: { status: string; verified: boolean; accountLabel?: string };
    protectedMcp: { available: boolean; reason?: string };
    executorClosedLoop: { verified: boolean; reason?: string };
  };
  optional: { optional: true; defaultState: 'integration_unverified'; connection: string; ready: boolean; verification: { apiOnline: string; connector: string; joint: string }; quota: { limit: number } };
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
  external_disclosure_hash_mismatch: '披露摘录的正文与 hash 不一致；请重新读取候选后再确认。',
  external_disclosure_invalid: '披露摘录内容不合法（为空、超过 64KiB 或含控制字符）。',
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
  const value = await request<{ summary: ExternalTaskSummary; pause: ResumePauseRecord | null }>(owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`), 'GET', undefined, signal);
  assertOwner(value.summary, projectId, taskId);
  return { summary: value.summary, pause: value.pause ?? null };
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
export async function resumeExternalResume(projectId: string, taskId: string): Promise<{ pause: null; resumed?: ResumePauseRecord }> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/resume-resume`, 'POST', {});
}
export async function publishExternalWork(projectId: string, taskId: string, workId: string, input: { revision: number; action: 'issue-create' | 'issue-comment'; body: string }): Promise<ExternalPublishResult> {
  return request(`${owner(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`)}/works/${encodeURIComponent(workId)}/publish`, 'POST', input);
}
export async function readExternalDispatchSettings(signal?: AbortSignal): Promise<ExternalDispatchSettings> {
  return request('/api/external-dispatch/settings', 'GET', undefined, signal);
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
  enterprises: { id: string; name: string }[];
  associatedEnterpriseId: string | null;
  cloudReceiver: { ready: boolean; reason?: string };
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
  repository: { stableId: string; visibility: 'private' | 'public' };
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
