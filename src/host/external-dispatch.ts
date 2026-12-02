import { randomUUID, createHash } from 'node:crypto';
import {
  DEFAULT_EXTERNAL_RESOURCE_POLICY, ExternalWorkError,
  externalAssetRefText, externalDate, externalHash, externalText, parseExternalAssetRef,
} from './external-work-types.ts';
import type {
  ExternalAssetRef, ExternalConnectionRef, ExternalDisclosure, ExternalRepositoryRef, ExternalRepositoryVisibility, ExternalResourcePolicy,
  ExternalTaskSummary, ExternalWork, ExternalWorkSummaryEntry, InternalChoice, WorkGrant,
} from './external-work-types.ts';
import type { ExternalStopRequestRecord, ExternalStopRequestStatus, ExecutorAttempt, ExternalWorkStore } from './external-work-store.ts';
import type { ExternalPublisher, PublishAction, PublishResult } from './external-publish.ts';
import { renderExternalWorkIssue } from './external-work-issue.ts';
import type { CloudReceiverContext } from './cloud-work-receiver/types.ts';
import { TERMINAL_CLOUD_WORK_PHASES } from './cloud-work-receiver/types.ts';

/** Optional WorkBuddy trigger port (S5); the Host injects the ready adapter, dispatch adds the mode gate. */
export type WorkBuddyTriggerPort = { trigger(input: { workId: string; revision: number }): Promise<{ attempt: ExecutorAttempt; dispatched: boolean }> };

/** Stable per-work external-stop request identity (uuid-shaped, never a claim or delivery id). */
export const externalStopRequestId = (workId: string): string => {
  const hash = createHash('sha256').update(JSON.stringify(['optracall-external-stop-v1', externalText(workId, 100)])).digest('hex');
  return `${hash.slice(0,8)}-${hash.slice(8,12)}-8${hash.slice(13,16)}-${((parseInt(hash[16]!,16)&3)|8).toString(16)}${hash.slice(17,20)}-${hash.slice(20,32)}`;
};
export const externalCloudCancelRequestId = (workId: string): string => externalStopRequestId(`cloud-cancel-v2:${workId}`);

/** Host-supplied profile view; the derived server.ts admission rules stay the single source. */
export type ExternalTaskProfile = { externalDispatchAllowed: boolean; reason?: string };
export type ExternalProfileLookup = (projectId: string, taskId: string) => ExternalTaskProfile | undefined;
/** Injected original-qualification seam: returns the qualified exact asset ref keys for this project. */
export type ExternalAssetQualification = (projectId: string, refs: ExternalAssetRef[]) => Promise<Set<string>> | Set<string>;

/**
 * v0.5 E03 (spec §5): the cloud receiver readiness seam. A v2 authorize must pass
 * through it; the honest default (no seam) is not-configured, which blocks new
 * external dispatch while the internal path and the local MCP stay open.
 */
export type CloudReceiverReadiness = { ready: boolean; reason?: string; configured?: boolean; checkedAt?: string };
/** The task's trusted GitHub binding, projected from `dispatchOwner.task.serviceConnections.github`; never a self-declared identity. */
export type ExternalTrustedGithubBinding = { connectionId: string; accountId: string; accountLabel?: string; repositories: readonly string[] };
/**
 * Issue #167 R1/R5: the Host repository-fact seam. It reads the real repository metadata over the
 * original trusted read-only connector; `checkedAt` is stamped only when a known fact was verified.
 * Missing/absent/403/shape-mismatch answers are "unknown" — the caller never guesses `private`.
 */
export type ExternalRepositoryFact = { visibility: ExternalRepositoryVisibility; checkedAt?: string; reason?: 'repository_metadata_capability_missing' | 'read_failed' };
export type ExternalRepositoryFactLookup = (projectId: string, taskId: string, repositoryId: string) => Promise<ExternalRepositoryFact | undefined>;
export type ExternalRepositoryFactRow = { stableId: string; visibility: ExternalRepositoryVisibility; checkedAt?: string; reason?: 'repository_metadata_capability_missing' | 'read_failed' };
/** Original enterprise directory seam (EnterpriseScopeStore): the name is back-filled by the Host, association goes through the original entry. */
export type ExternalEnterpriseDirectory = {
  get(enterpriseId: string): { id: string; name: string } | undefined;
  enterpriseIdForProject(projectId: string): string | undefined;
  associateProject(projectId: string, enterpriseId: string): unknown;
};

export type MemberPackDispatchPolicyContext = {
  restricted: boolean;
  allowed: boolean;
  reason: string;
  enterpriseId: string | null;
  scopeMode: 'none' | 'deny-detail' | 'allowlist';
  permissionDigest: string;
  grantIds: string[];
  effectiveValidUntil: string | null;
  binding?: { connectionId: string; accountId: string; revision: number; selectionDigest?: string; repositories: readonly string[] } | null;
};

export function evaluateWorkMemberPackReadability(
  work: Pick<ExternalWork, 'projectId' | 'taskId' | 'grantId' | 'grantVersion'>,
  grant: WorkGrant | null,
  policyCtx: MemberPackDispatchPolicyContext | null | undefined,
): { readable: boolean; reason?: string; restricted: boolean } {
  if (!policyCtx || !policyCtx.restricted) return { readable: true, restricted: false };
  if (!policyCtx.allowed || policyCtx.scopeMode !== 'deny-detail') {
    return { readable: false, reason: policyCtx.reason || 'member_pack_scope_restricted', restricted: true };
  }
  if (!grant || grant.grantVersion !== work.grantVersion || grant.protocol !== 'optracall-work/v2') {
    return { readable: false, reason: 'legacy_policy_unverified', restricted: true };
  }
  const mp = grant.memberPackPolicy;
  if (!mp) return { readable: false, reason: 'legacy_policy_unverified', restricted: true };
  if (
    mp.contractVersion !== 1
    || mp.scopeMode !== 'deny-detail'
    || mp.enterpriseId !== policyCtx.enterpriseId
    || mp.projectId !== work.projectId
    || mp.taskId !== work.taskId
    || mp.permissionDigest !== policyCtx.permissionDigest
  ) {
    return { readable: false, reason: 'member_pack_policy_changed', restricted: true };
  }
  const frozenIds = [...mp.grantIds].sort();
  const currentIds = [...policyCtx.grantIds].sort();
  if (frozenIds.length !== currentIds.length || frozenIds.some((id, idx) => id !== currentIds[idx])) {
    return { readable: false, reason: 'member_pack_policy_changed', restricted: true };
  }
  if (
    !policyCtx.binding
    || mp.bindingConnectionId !== policyCtx.binding.connectionId
    || mp.bindingAccountId !== policyCtx.binding.accountId
    || mp.bindingRevision !== policyCtx.binding.revision
    || !mp.bindingSelectionDigest
    || mp.bindingSelectionDigest !== policyCtx.binding.selectionDigest
    || !policyCtx.binding.repositories.some(repo => repo.toLowerCase() === grant.repository.stableId.toLowerCase())
  ) {
    return { readable: false, reason: 'member_pack_binding_changed', restricted: true };
  }
  if (policyCtx.effectiveValidUntil && Date.parse(grant.validUntil) > Date.parse(policyCtx.effectiveValidUntil)) {
    return { readable: false, reason: 'member_pack_grant_period_exceeded', restricted: true };
  }
  return { readable: true, restricted: true };
}

export type ConfirmedOutboundPreview = {
  workId: string;
  grantId: string;
  validFrom: string;
  validUntil: string;
  bodySha256: string;
  /** Original permission/binding facts at preview time, never a new grant authority. */
  memberPackEpoch?: { permissionDigest: string; bindingSelectionDigest: string };
};

export type ExternalOutboundPreviewResult = {
  title: string;
  body: string;
  bodySha256: string;
  bodyBytes: number;
  confirmedOutbound: ConfirmedOutboundPreview;
};

export type ExternalGrantInput = {
  goal: string;
  scope: string;
  forbidden: string;
  allowedExecutors: string[];
  repository: ExternalRepositoryRef;
  assetRefs: ExternalAssetRef[];
  enterprise: string;
  validUntil: string;
  summary: string;
  deliveryCriteria: string;
  targetExecutor?: string;
  inputs?: ExternalAssetRef[];
  resourcePolicy?: { maxWorks?: number; windowHours?: number };
  autoResumeAllowed?: boolean;
  sourceCaseRef?: { caseId: string; issueId: string };
  sourceConvention?: string;
  /** R-U1 (spec §3/AB02/AB03): the optional intake mode. 'workbuddy' only for a joint-verified configuration; the default stays pure GitHub. */
  mode?: 'github' | 'workbuddy';
  /** v0.5 E03: new UI work is always 'optracall-work/v2'; absent protocol keeps legacy work readable. */
  protocol?: 'optracall-work/v2';
  /** v2: the client submits only the enterpriseId; the display name is back-filled by the Host directory. */
  enterpriseId?: string;
  /** v2: must match the task's trusted GitHub binding (connectionId + accountId). */
  connection?: ExternalConnectionRef;
  /** v2: stable GitHub account IDs from the trusted binding; identical to allowedExecutors. */
  allowedGitHubAccounts?: string[];
  /** v2: the exact texts allowed to leave for GitHub, with source refs and UTF-8 sha256; empty is valid. */
  disclosures?: ExternalDisclosure[];
  /** Issue #176 F2: optional Host-generated outbound preview anchor verified byte-for-byte on authorize. */
  confirmedOutbound?: ConfirmedOutboundPreview;
};

type NormalizedGrant = {
  goal: string; scope: string; forbidden: string;
  allowedExecutors: string[];
  repository: ExternalRepositoryRef;
  assetRefs: ExternalAssetRef[]; inputs: ExternalAssetRef[];
  enterprise: string;
  validUntil: string;
  summary: string; deliveryCriteria: string;
  targetExecutor?: string;
  resourcePolicy: ExternalResourcePolicy;
  autoResumeAllowed: boolean;
  sourceCaseRef?: { caseId: string; issueId: string };
  sourceConvention?: string;
  /** v0.5 E03: present exactly when the input declared protocol 'optracall-work/v2'. */
  protocol?: 'optracall-work/v2';
  enterpriseId?: string;
  connection?: ExternalConnectionRef;
  allowedGitHubAccounts?: string[];
  disclosures?: ExternalDisclosure[];
};

const HOUR_MS = 3_600_000;

/**
 * Owner-bound dispatch facade. The Host constructs it with a narrow store and
 * injected qualification/profile seams; it never exposes the session domain,
 * credentials, arbitrary sessionFiles or workspaces. Authorization records
 * intent and facts only. GitHub publication is reachable only through an
 * injected Host-built ExternalPublisher; triggering and asset access belong
 * to later slices and stay unreachable from here.
 */
export class ExternalDispatch {
  readonly #store: ExternalWorkStore;
  readonly #profiles: ExternalProfileLookup;
  readonly #qualifyAssets: ExternalAssetQualification;
  readonly #publisher?: ExternalPublisher;
  readonly #requestExternalStop?: (input: { workId: string; reason: string }) => Promise<{ outcome: 'confirmed' | 'unknown' | 'failed' | 'unsupported'; detail?: string }>;
  readonly #workbuddy?: WorkBuddyTriggerPort;
  readonly #workbuddyReady?: () => Promise<boolean>;
  readonly #cloudReceiverReady?: (context?: CloudReceiverContext) => Promise<CloudReceiverReadiness> | CloudReceiverReadiness;
  readonly #trustedGithubBinding?: (projectId: string, taskId: string) => Promise<ExternalTrustedGithubBinding | undefined>;
  readonly #repositoryFact?: ExternalRepositoryFactLookup;
  readonly #enterpriseDirectory?: ExternalEnterpriseDirectory;
  readonly #memberPackPolicy?: (projectId: string, taskId: string) => Promise<MemberPackDispatchPolicyContext | null>;
  readonly #now: () => number;
  constructor(options: { store: ExternalWorkStore; profiles: ExternalProfileLookup; qualifyAssets: ExternalAssetQualification; now?: () => number; publisher?: ExternalPublisher; requestExternalStop?: (input: { workId: string; reason: string }) => Promise<{ outcome: 'confirmed' | 'unknown' | 'failed' | 'unsupported'; detail?: string }>; workbuddy?: WorkBuddyTriggerPort; workbuddyReady?: () => Promise<boolean>; cloudReceiverReady?: (context?: CloudReceiverContext) => Promise<CloudReceiverReadiness> | CloudReceiverReadiness; trustedGithubBinding?: (projectId: string, taskId: string) => Promise<ExternalTrustedGithubBinding | undefined>; repositoryFact?: ExternalRepositoryFactLookup; enterpriseDirectory?: ExternalEnterpriseDirectory; memberPackPolicy?: (projectId: string, taskId: string) => Promise<MemberPackDispatchPolicyContext | null> }) {
    this.#store = options.store;
    this.#profiles = options.profiles;
    this.#qualifyAssets = options.qualifyAssets;
    this.#publisher = options.publisher;
    this.#requestExternalStop = options.requestExternalStop;
    this.#workbuddy = options.workbuddy;
    this.#workbuddyReady = options.workbuddyReady;
    this.#cloudReceiverReady = options.cloudReceiverReady;
    this.#trustedGithubBinding = options.trustedGithubBinding;
    this.#repositoryFact = options.repositoryFact;
    this.#enterpriseDirectory = options.enterpriseDirectory;
    this.#memberPackPolicy = options.memberPackPolicy;
    this.#now = options.now ?? (() => Date.now());
  }

  async evaluateWorkReadability(projectId: string, taskId: string, workId: string): Promise<{ readable: boolean; reason?: string; restricted: boolean }> {
    const owner = this.#owner(projectId, taskId);
    const policyCtx = this.#memberPackPolicy ? await this.#memberPackPolicy(owner.projectId, owner.taskId) : null;
    if (!policyCtx?.restricted) return { readable: true, restricted: false };
    const work = await this.#store.getWork(externalText(workId, 100));
    if (!work || work.projectId !== owner.projectId || work.taskId !== owner.taskId) return { readable: false, reason: 'external_work_not_found', restricted: true };
    const grant = await this.#store.getGrant(work.grantId);
    const finalPolicyCtx = this.#memberPackPolicy ? await this.#memberPackPolicy(owner.projectId, owner.taskId) : policyCtx;
    const before = evaluateWorkMemberPackReadability(work, grant, policyCtx);
    const after = evaluateWorkMemberPackReadability(work, grant, finalPolicyCtx);
    return before.readable ? after : before;
  }

  async assertWorkReadable(projectId: string, taskId: string, workId: string): Promise<void> {
    const result = await this.evaluateWorkReadability(projectId, taskId, workId);
    if (!result.readable) throw new ExternalWorkError('external_work_policy_unverified', 403);
  }

  async isWorkAuditOnly(projectId: string, taskId: string, workId: string): Promise<boolean> {
    const result = await this.evaluateWorkReadability(projectId, taskId, workId);
    return result.restricted && !result.readable;
  }

  /**
   * Issue #167 R1: read one repository fact. Any missing seam, thrown error (403/offline/…) or
   * unexpected answer is `unknown`; the client claim and the old default are never substituted.
   */
  async #readRepositoryFact(projectId: string, taskId: string, repositoryId: string): Promise<ExternalRepositoryFact> {
    if (!this.#repositoryFact) return { visibility: 'unknown', reason: 'read_failed' };
    try {
      const fact = await this.#repositoryFact(projectId, taskId, repositoryId);
      if (!fact) return { visibility: 'unknown', reason: 'read_failed' };
      const visibility = fact.visibility;
      const reason = fact.reason === 'repository_metadata_capability_missing' ? 'repository_metadata_capability_missing' : 'read_failed';
      if (visibility !== 'public' && visibility !== 'private' && visibility !== 'unknown') return { visibility: 'unknown', reason };
      if (visibility === 'unknown') return { visibility, reason };
      const checkedAt = typeof fact.checkedAt === 'string' && Number.isFinite(Date.parse(fact.checkedAt)) ? fact.checkedAt : new Date(this.#now()).toISOString();
      return { visibility, checkedAt };
    } catch { return { visibility: 'unknown', reason: 'read_failed' }; }
  }

  /** Issue #167 R1/R3: per-repository facts for the authorization drawer; no binding means no facts. */
  async repositoryFacts(projectId: string, taskId: string): Promise<ExternalRepositoryFactRow[]> {
    const owner = this.#owner(projectId, taskId);
    if (!this.#trustedGithubBinding) return [];
    const binding = await this.#trustedGithubBinding(owner.projectId, owner.taskId).catch(() => undefined);
    if (!binding) return [];
    const rows: ExternalRepositoryFactRow[] = [];
    for (const stableId of binding.repositories) {
      const fact = await this.#readRepositoryFact(owner.projectId, owner.taskId, stableId);
      rows.push({ stableId, visibility: fact.visibility, ...(fact.checkedAt === undefined ? {} : { checkedAt: fact.checkedAt }), ...(fact.visibility === 'unknown' && fact.reason !== undefined ? { reason: fact.reason } : {}) });
    }
    return rows;
  }

  /** R-U1: the real qualification seam, exposed read-only so the UI candidate list is exactly what authorize would accept. */
  async qualifiedRefs(projectId: string, refs: ExternalAssetRef[]): Promise<Set<string>> {
    return this.#qualifyAssets(externalText(projectId, 100), refs);
  }

  #owner(projectId: string, taskId: string): { projectId: string; taskId: string } {
    return { projectId: externalText(projectId, 100), taskId: externalText(taskId, 100) };
  }

  #normalizeGrantInput(input: ExternalGrantInput): NormalizedGrant {
    const fail = (code: string, status = 400): never => { throw new ExternalWorkError(code, status); };
    if (typeof input !== 'object' || input === null) fail('external_grant_invalid');
    // v0.5 E03: the protocol switch is validated first so every v2-only rule below has a single gate.
    const isV2 = (input as { protocol?: unknown }).protocol !== undefined;
    if (isV2 && input.protocol !== 'optracall-work/v2') fail('external_grant_invalid');
    const text = (value: unknown, max: number, code = 'external_grant_invalid'): string => { try { return externalText(value, max); } catch { return fail(code); } };
    const allowedExecutors = Array.isArray(input.allowedExecutors) ? input.allowedExecutors.map(item => text(item, 200)) : fail('external_grant_invalid');
    if (!allowedExecutors.length || allowedExecutors.length > 50 || new Set(allowedExecutors).size !== allowedExecutors.length) fail('external_grant_invalid');
    // Issue #167 R6.1: the submitted visibility is only what the client was shown. A v2 authorize
    // treats it as the confirmed scope and refuses unless the Host fact is known and identical; it
    // is never overwritten with a different fact and never becomes truth by itself.
    const repository = typeof input.repository === 'object' && input.repository !== null
      && (input.repository.visibility === 'private' || input.repository.visibility === 'public' || input.repository.visibility === 'unknown')
      ? { stableId: text(input.repository.stableId, 300), visibility: input.repository.visibility }
      : fail('external_grant_invalid');
    const assetRef = (value: unknown): ExternalAssetRef => { try { return parseExternalAssetRef(value); } catch { return fail('external_grant_invalid'); } };
    const assetRefs = Array.isArray(input.assetRefs) ? input.assetRefs.map(assetRef) : fail('external_grant_invalid');
    if (assetRefs.length > 50) fail('external_grant_invalid');
    const inputs = input.inputs === undefined ? [] : Array.isArray(input.inputs) ? input.inputs.map(assetRef) : fail('external_grant_invalid');
    if (inputs.length > 50) fail('external_grant_invalid');
    // v2 clients submit only the enterpriseId; the display name is back-filled by the Host directory in authorize.
    const enterprise = isV2 ? '' : text(input.enterprise, 200, 'external_enterprise_required');
    let validUntil = '';
    try { validUntil = externalDate(input.validUntil); } catch { fail('external_grant_invalid'); }
    if (Date.parse(validUntil) <= this.#now()) fail('external_grant_expired');
    const targetExecutor = input.targetExecutor === undefined ? undefined : text(input.targetExecutor, 200);
    if (targetExecutor !== undefined && !allowedExecutors.includes(targetExecutor)) fail('external_grant_invalid');
    const resourcePolicy: ExternalResourcePolicy = { ...DEFAULT_EXTERNAL_RESOURCE_POLICY };
    if (input.resourcePolicy !== undefined) {
      const provided = input.resourcePolicy;
      if (typeof provided !== 'object' || provided === null) fail('external_grant_invalid');
      if (provided.maxWorks !== undefined) {
        if (!Number.isSafeInteger(provided.maxWorks) || provided.maxWorks < 1) fail('external_grant_invalid');
        if (provided.maxWorks > DEFAULT_EXTERNAL_RESOURCE_POLICY.maxWorks) fail('external_policy_exceeds_default');
        resourcePolicy.maxWorks = provided.maxWorks;
      }
      if (provided.windowHours !== undefined) {
        if (!Number.isSafeInteger(provided.windowHours) || provided.windowHours < 1) fail('external_grant_invalid');
        if (provided.windowHours > DEFAULT_EXTERNAL_RESOURCE_POLICY.windowHours) fail('external_policy_exceeds_default');
        resourcePolicy.windowHours = provided.windowHours;
      }
    }
    const autoResumeAllowed = input.autoResumeAllowed === undefined ? true : input.autoResumeAllowed === true;
    const normalized: NormalizedGrant = {
      goal: text(input.goal, 4000), scope: text(input.scope, 4000),
      forbidden: input.forbidden === '' ? '' : text(input.forbidden, 4000),
      allowedExecutors, repository, assetRefs, inputs,
      enterprise, validUntil,
      summary: text(input.summary, 4000), deliveryCriteria: text(input.deliveryCriteria, 4000),
      targetExecutor, resourcePolicy, autoResumeAllowed,
    };
    // R-U1: the intake mode is a persisted grant choice. WorkBuddy mode names the
    // optional executor and defaults its target; the pure GitHub path stays byte-identical.
    const mode = input.mode === undefined ? 'github' : input.mode === 'github' || input.mode === 'workbuddy' ? input.mode : fail('external_grant_invalid');
    if (mode === 'workbuddy') {
      if (!normalized.allowedExecutors.includes('workbuddy')) normalized.allowedExecutors.push('workbuddy');
      if (normalized.targetExecutor === undefined) normalized.targetExecutor = 'workbuddy';
    }
    // v0.5 E03 (spec §5, AB06/AB07): the v2 grant contract. The synchronous field rules live
    // here; the trusted-identity/enterprise/readiness checks that need Host seams run in authorize.
    if (isV2) {
      if (mode !== 'github') fail('external_grant_invalid'); // v2 never rides the WorkBuddy intake
      if (normalized.assetRefs.length || normalized.inputs.length) fail('external_grant_invalid'); // no remote asset-read qualification in v2
      if (!normalized.forbidden) fail('external_grant_invalid'); // an explicit forbidden list is part of the v2 contract
      normalized.protocol = 'optracall-work/v2';
      normalized.enterpriseId = text(input.enterpriseId, 100);
      const connection = input.connection;
      normalized.connection = typeof connection === 'object' && connection !== null
        ? { stableId: text(connection.stableId, 300), accountId: text(connection.accountId, 100) }
        : fail('external_grant_invalid');
      const accounts = Array.isArray(input.allowedGitHubAccounts) ? input.allowedGitHubAccounts.map(item => text(item, 100)) : fail('external_grant_invalid');
      if (!accounts.length || accounts.length > 50 || new Set(accounts).size !== accounts.length) fail('external_grant_invalid');
      // executors and GitHub accounts must be identical, in the same order (the store re-checks byte equality)
      if (JSON.stringify(normalized.allowedExecutors) !== JSON.stringify(accounts)) fail('external_grant_invalid');
      normalized.allowedGitHubAccounts = accounts;
      const disclosures = Array.isArray(input.disclosures) ? input.disclosures : fail('external_grant_invalid');
      if (disclosures.length > 50) fail('external_grant_invalid');
      normalized.disclosures = disclosures.map((item): ExternalDisclosure => {
        if (typeof item !== 'object' || item === null) fail('external_grant_invalid');
        const source = assetRef(item.source);
        const body = item.text;
        if (typeof body !== 'string' || !body.length || body !== body.trim() || body.includes('\u0000') || Buffer.byteLength(body, 'utf8') > 64 * 1024) fail('external_disclosure_invalid');
        let hash = '';
        try { hash = externalHash(item.sha256); } catch { fail('external_disclosure_invalid'); }
        // the Host always recomputes the UTF-8 hash of the exact text; a mismatch is a hard refusal
        if (createHash('sha256').update(body, 'utf8').digest('hex') !== hash) fail('external_disclosure_hash_mismatch');
        return { source, text: body, sha256: hash, ...(item.mediaType === undefined ? {} : { mediaType: text(item.mediaType, 100) }) };
      });
    } else if (input.enterpriseId !== undefined || input.connection !== undefined || input.allowedGitHubAccounts !== undefined || input.disclosures !== undefined) {
      fail('external_grant_invalid'); // v2 extension fields without the protocol are a corrupt request
    }
    if (input.sourceCaseRef !== undefined) {
      const source = input.sourceCaseRef;
      if (typeof source !== 'object' || source === null) fail('external_grant_invalid');
      normalized.sourceCaseRef = { caseId: text(source.caseId, 200), issueId: text(source.issueId, 200) };
    }
    if (input.sourceConvention !== undefined) normalized.sourceConvention = text(input.sourceConvention, 2000);
    return normalized;
  }

  /** Read-only per-task summary for Task cards / project rows / Case rows. */
  async summarize(projectId: string, taskId: string): Promise<ExternalTaskSummary> {
    const owner = this.#owner(projectId, taskId);
    const [works, choice, initialPolicyCtx] = await Promise.all([
      this.#store.listWorks({ projectId: owner.projectId, taskId: owner.taskId }),
      this.#store.getInternalChoice(owner.projectId, owner.taskId),
      this.#memberPackPolicy ? this.#memberPackPolicy(owner.projectId, owner.taskId) : Promise.resolve(null),
    ]);
    const rows = await Promise.all(works.map(async work => {
      const [grant, publications, claims, deliveries, reviews] = await Promise.all([
        this.#store.getGrant(work.grantId),
        this.#store.listPublications(work.workId),
        this.#store.listClaims(work.workId),
        this.#store.listDeliveries(work.workId),
        this.#store.listReviews(work.workId),
      ]);
      return { work, grant, publications, claims, deliveries, reviews };
    }));
    // Issue #176 F3: re-check memberPackPolicy AFTER all async I/O so concurrent revocation during I/O
    // immediately masks summary/review fields before returning.
    const finalPolicyCtx = this.#memberPackPolicy ? await this.#memberPackPolicy(owner.projectId, owner.taskId) : initialPolicyCtx;
    const entries: ExternalWorkSummaryEntry[] = [];
    for (const { work, grant, publications, claims, deliveries, reviews } of rows) {
      const initialReadability = evaluateWorkMemberPackReadability(work, grant, initialPolicyCtx);
      const finalReadability = evaluateWorkMemberPackReadability(work, grant, finalPolicyCtx);
      const restricted = initialReadability.restricted || finalReadability.restricted;
      const readable = initialReadability.readable && finalReadability.readable;
      const maskReason = !finalReadability.readable ? finalReadability.reason : initialReadability.reason;
      const masked = restricted && !readable;
      const activeClaim = claims.find(claim => claim.status === 'active' && claim.revision === work.revision);
      const lastReview = reviews.length ? reviews[reviews.length - 1]! : null;
      entries.push({
        workId: work.workId,
        revision: work.revision,
        status: work.status,
        summary: masked ? '历史工单，当前权限未核定' : work.summary,
        grantId: work.grantId,
        grantVersion: work.grantVersion,
        createdAt: work.createdAt,
        publications: publications.map(publication => ({ operationId: publication.operationId, action: publication.action, status: publication.status, createdAt: publication.createdAt, updatedAt: publication.updatedAt, ...(publication.control ? { control: publication.control } : {}), ...(publication.issueId === undefined ? {} : { issueId: publication.issueId }) })),
        claim: activeClaim ? { claimId: activeClaim.claimId, principal: activeClaim.principal, epoch: activeClaim.epoch, leaseDeadline: activeClaim.leaseDeadline, status: activeClaim.status, createdAt: activeClaim.createdAt } : null,
        deliveryCount: deliveries.length,
        reviewCount: reviews.length,
        latestReview: lastReview ? { decision: lastReview.decision, reason: masked ? '' : lastReview.reason, createdAt: lastReview.createdAt } : null,
        ...(restricted ? { contentMasked: masked, policyMatched: readable, ...(masked && maskReason ? { maskReason } : {}) } : {}),
      });
    }
    return { projectId: owner.projectId, taskId: owner.taskId, internalChoice: choice?.decidedAt ?? null, works: entries };
  }

  /** Record the internal path choice. Zero Issue, zero trigger, zero asset change. */
  async #workHasEnded(work: ExternalWork): Promise<boolean> {
    if (work.status === 'cancelled') return true;
    if ((await this.#store.getGrant(work.grantId))?.protocol === 'optracall-work/v2') {
      const snapshot = (await this.#store.getCloudPull(work.workId))?.lastSuccess;
      return snapshot?.proofStatus === 'verified' && snapshot.revision === work.revision
        && (TERMINAL_CLOUD_WORK_PHASES as readonly string[]).includes(snapshot.phase);
    }
    return (await this.#store.listReviews(work.workId)).some(review => review.decision === 'accepted');
  }

  async chooseInternal(projectId: string, taskId: string): Promise<InternalChoice> {
    const owner = this.#owner(projectId, taskId);
    const works = await this.#store.listWorks({ projectId: owner.projectId, taskId: owner.taskId });
    for (const work of works) if (work.status === 'authorized' && !(await this.#workHasEnded(work))) throw new ExternalWorkError('external_work_active', 409);
    return this.#store.recordInternalChoice(owner);
  }

  /** Confirm one dispatch: validate, intersect with original asset qualification, persist grant + revision-1 work. */
  async authorize(projectId: string, taskId: string, grantInput: ExternalGrantInput): Promise<{ grant: WorkGrant; work: ExternalWork }> {
    const owner = this.#owner(projectId, taskId);
    const profile = this.#profiles(owner.projectId, owner.taskId);
    if (!profile || profile.externalDispatchAllowed !== true) throw new ExternalWorkError('external_profile_forbidden', 403);
    const initialMemberPolicy = this.#memberPackPolicy ? await this.#memberPackPolicy(owner.projectId, owner.taskId) : null;
    if (initialMemberPolicy?.restricted && (!initialMemberPolicy.allowed || initialMemberPolicy.scopeMode !== 'deny-detail')) {
      throw new ExternalWorkError('external_profile_forbidden', 403);
    }
    // R-U1 (spec §3/§4, AB03): the optional WorkBuddy intake mode is only acceptable for the
    // concrete configuration whose real joint verification passed. Unverified, offline or
    // absent adapters keep their 403 and record nothing; the GitHub default is untouched.
    if (grantInput && typeof grantInput === 'object' && grantInput.mode === 'workbuddy' && grantInput.protocol === undefined) {
      if (initialMemberPolicy?.restricted) throw new ExternalWorkError('external_profile_forbidden', 403);
      const ready = this.#workbuddyReady ? await this.#workbuddyReady() : false;
      if (ready !== true) throw new ExternalWorkError('external_workbuddy_not_ready', 403);
    }
    const normalized = this.#normalizeGrantInput(grantInput);
    if (initialMemberPolicy?.restricted) {
      if (normalized.protocol !== 'optracall-work/v2') throw new ExternalWorkError('external_v2_protocol_required', 403);
      if (normalized.assetRefs.length > 0 || normalized.inputs.length > 0 || (normalized.disclosures?.length ?? 0) > 0) {
        throw new ExternalWorkError('external_zero_excerpt_required', 403);
      }
      if (!initialMemberPolicy.enterpriseId || normalized.enterpriseId !== initialMemberPolicy.enterpriseId) {
        throw new ExternalWorkError('external_enterprise_mismatch', 409);
      }
      if (initialMemberPolicy.effectiveValidUntil && Date.parse(normalized.validUntil) > Date.parse(initialMemberPolicy.effectiveValidUntil)) {
        throw new ExternalWorkError('external_grant_exceeds_project_authority', 400);
      }
      const previewEpoch = grantInput.confirmedOutbound?.memberPackEpoch;
      if (!initialMemberPolicy.binding?.selectionDigest
        || previewEpoch?.permissionDigest !== initialMemberPolicy.permissionDigest
        || previewEpoch?.bindingSelectionDigest !== initialMemberPolicy.binding.selectionDigest) {
        throw new ExternalWorkError('external_outbound_preview_mismatch', 409);
      }
    }
    if (normalized.protocol === 'optracall-work/v2' && !this.#cloudReceiverReady) throw new ExternalWorkError('external_cloud_receiver_not_ready', 409);
    // v0.5 E03: the trusted-identity checks run against Host seams only — the enterprise name comes
    // from the original directory (association through the original entry, a different existing
    // association is refused), and connection/account/repository must match the task's verified
    // GitHub binding. generic-agent labels or self-declared names never qualify.
    if (normalized.protocol === 'optracall-work/v2') {
      if (!this.#enterpriseDirectory) throw new ExternalWorkError('external_enterprise_directory_unavailable', 503);
      const enterprise = this.#enterpriseDirectory.get(normalized.enterpriseId!);
      if (!enterprise) throw new ExternalWorkError('external_enterprise_not_found', 400);
      // a different existing association is refused (never a silent switch); an unassociated
      // project goes through the original associateProject entry.
      const associated = this.#enterpriseDirectory.enterpriseIdForProject(owner.projectId);
      if (associated !== undefined && associated !== normalized.enterpriseId) throw new ExternalWorkError('external_enterprise_mismatch', 409);
      normalized.enterprise = enterprise.name;
      if (!this.#trustedGithubBinding) throw new ExternalWorkError('external_connection_unavailable', 409);
      const binding = await this.#trustedGithubBinding(owner.projectId, owner.taskId);
      if (!binding) throw new ExternalWorkError('external_connection_unavailable', 409);
      if (normalized.connection!.stableId !== binding.connectionId || normalized.connection!.accountId !== binding.accountId) throw new ExternalWorkError('external_connection_mismatch', 409);
      const boundRepositories = new Set(binding.repositories.map(repository => repository.toLowerCase()));
      if (!boundRepositories.has(normalized.repository.stableId.toLowerCase())) throw new ExternalWorkError('external_repository_not_allowed', 403);
      for (const account of normalized.allowedGitHubAccounts!) {
        if (account !== binding.accountId) throw new ExternalWorkError('external_account_not_trusted', 403);
      }
      const readiness = this.#cloudReceiverReady ? await this.#cloudReceiverReady({ ...owner, repositoryId: normalized.repository.stableId, check: true }) : { ready: false, reason: 'cloud_receiver_not_configured' };
      if (!readiness?.ready) throw new ExternalWorkError('external_cloud_receiver_not_ready', 409);
      if (this.#profiles(owner.projectId, owner.taskId)?.externalDispatchAllowed !== true) throw new ExternalWorkError('external_profile_forbidden', 403);
      // Issue #167 R6.1: the confirmation only covers the visibility the user was shown. The Host
      // re-reads the fact and refuses whenever the submitted value is not exactly that fact, or the
      // fact cannot be verified: no overwrite, no re-labelling, no grant/work/quota. The enterprise
      // association below is a real side effect, so it runs only after this gate.
      const fact = await this.#readRepositoryFact(owner.projectId, owner.taskId, normalized.repository.stableId);
      if (fact.visibility === 'unknown' || fact.visibility !== normalized.repository.visibility) {
        throw new ExternalWorkError('external_repository_visibility_changed', 409);
      }
      normalized.repository = { stableId: normalized.repository.stableId, visibility: fact.visibility };
      if (associated === undefined) {
        try { await this.#enterpriseDirectory.associateProject(owner.projectId, normalized.enterpriseId!); }
        catch { throw new ExternalWorkError('external_enterprise_mismatch', 409); }
      }
    }
    const combined = [...normalized.assetRefs, ...normalized.inputs, ...(normalized.disclosures?.map(disclosure => disclosure.source) ?? [])];
    if (combined.length) {
      const qualified = await this.#qualifyAssets(owner.projectId, combined);
      for (const ref of combined) {
        if (!qualified.has(externalAssetRefText(ref))) throw new ExternalWorkError('external_asset_not_qualified', 403);
      }
    }
    const taskWorks = await this.#store.listWorks({ projectId: owner.projectId, taskId: owner.taskId });
    // A local v2 review is an outbound intent, not cloud settlement. Only a
    // verified terminal state of this revision frees the in-flight guard.
    // The original history/UNKNOWN and quota checks still apply afterwards.
    for (const work of taskWorks) if (!(await this.#workHasEnded(work))) throw new ExternalWorkError('external_work_active', 409);
    // Rework S05 (AB04/AB14, spec §3/§9): cancellation never erases an already-occupied or possibly
    // executed external action. A cancelled work with an unverified in-flight external action
    // (publication/trigger submitted or UNKNOWN, or a stop request still requested/unknown/failed)
    // blocks re-dispatch until reconciled ("停止待核"); a cancelled work whose external action is
    // confirmed executed keeps occupying the real quota window instead of silently freeing it.
    // A cancelled work with zero outbound history frees nothing and blocks nothing: no side effect
    // ever left this Host.
    const cancelledWithHistory = new Set<string>();
    for (const work of taskWorks) {
      const publications = await this.#store.listPublications(work.workId);
      const attempts = await this.#store.listExecutorAttempts(work.workId);
      const stopRequests = await this.#store.listStopRequests(work.workId);
      const settledCancels = new Set<string>();
      if (work.status === 'cancelled' && publications.some(item => item.control?.kind === 'cancel' && ['submitted', 'unknown'].includes(item.status))) {
        const [priorGrant, pull] = await Promise.all([this.#store.getGrant(work.grantId), this.#store.getCloudPull(work.workId)]);
        const snapshot = pull?.lastSuccess;
        if (priorGrant?.protocol === 'optracall-work/v2' && priorGrant.grantVersion === work.grantVersion && priorGrant.connection
          && snapshot?.proofStatus === 'verified' && snapshot.trustDomain && snapshot.phase === 'cancelled' && snapshot.revision === work.revision) {
          for (const publication of publications) {
            const control = publication.control;
            if (publication.action === 'issue-comment' && control?.kind === 'cancel'
              && snapshot.controlReceipts?.some(receipt => receipt.requestId === control.requestId && receipt.requestHash === control.requestHash
                && receipt.principal === priorGrant.connection!.accountId && receipt.outcome === 'accepted' && receipt.revision === publication.revision)) {
              settledCancels.add(publication.operationId);
            }
          }
        }
      }
      // An exact verified cancel ACK settles its execution slot, not its byte-level publication
      // receipt. Preserve UNKNOWN and the real quota history; all other uncertain actions still block.
      const unverifiedAction = publications.some(publication => (publication.status === 'submitted' || publication.status === 'unknown') && !settledCancels.has(publication.operationId))
        || attempts.some(attempt => attempt.status === 'submitted' || attempt.status === 'unknown')
        || stopRequests.some(stop => stop.status === 'requested' || stop.status === 'unknown' || stop.status === 'failed');
      if (unverifiedAction) throw new ExternalWorkError('external_work_pending_verification', 409);
      const executedHistory = publications.some(publication => publication.status === 'submitted' || publication.status === 'succeeded' || publication.status === 'unknown')
        || attempts.some(attempt => attempt.status === 'submitted' || attempt.status === 'succeeded' || attempt.status === 'unknown');
      if (executedHistory) cancelledWithHistory.add(work.workId);
    }
    const windowMs = normalized.resourcePolicy.windowHours * HOUR_MS;
    const withinWindow = taskWorks.filter(work => (work.status !== 'cancelled' || cancelledWithHistory.has(work.workId)) && this.#now() - Date.parse(work.createdAt) < windowMs).length;
    if (withinWindow >= normalized.resourcePolicy.maxWorks) throw new ExternalWorkError('external_policy_rate_limited', 429);
    const finalMemberPolicy = this.#memberPackPolicy ? await this.#memberPackPolicy(owner.projectId, owner.taskId) : null;
    if (Boolean(initialMemberPolicy?.restricted) !== Boolean(finalMemberPolicy?.restricted)) {
      throw new ExternalWorkError('external_profile_forbidden', 403);
    }
    if (finalMemberPolicy?.restricted) {
      if (
        !finalMemberPolicy.allowed
        || finalMemberPolicy.scopeMode !== 'deny-detail'
        || !finalMemberPolicy.enterpriseId
        || finalMemberPolicy.enterpriseId !== normalized.enterpriseId
        || !finalMemberPolicy.grantIds.length
        || !finalMemberPolicy.binding
        || !normalized.connection
        || finalMemberPolicy.binding.connectionId !== normalized.connection.stableId
        || finalMemberPolicy.binding.accountId !== normalized.connection.accountId
        || !finalMemberPolicy.binding.repositories.some(repo => repo.toLowerCase() === normalized.repository.stableId.toLowerCase())
      ) {
        throw new ExternalWorkError('external_profile_forbidden', 403);
      }
      if (finalMemberPolicy.effectiveValidUntil && Date.parse(normalized.validUntil) > Date.parse(finalMemberPolicy.effectiveValidUntil)) {
        throw new ExternalWorkError('external_grant_exceeds_project_authority', 400);
      }
    }
    const now = this.#now();
    let stamp = new Date(now).toISOString();
    let grantId: string = randomUUID();
    let workId: string = randomUUID();
    const confirmed = grantInput.confirmedOutbound;
    if (finalMemberPolicy?.restricted && (
      !confirmed
      || !finalMemberPolicy.binding?.selectionDigest
      || confirmed.memberPackEpoch?.permissionDigest !== finalMemberPolicy.permissionDigest
      || confirmed.memberPackEpoch?.bindingSelectionDigest !== finalMemberPolicy.binding.selectionDigest
      || initialMemberPolicy?.permissionDigest !== finalMemberPolicy.permissionDigest
      || initialMemberPolicy?.binding?.selectionDigest !== finalMemberPolicy.binding.selectionDigest
    )) throw new ExternalWorkError('external_outbound_preview_mismatch', 409);
    if (confirmed !== undefined) {
      if (
        typeof confirmed !== 'object' || confirmed === null
        || typeof confirmed.workId !== 'string' || !/^[a-f0-9-]{36}$/i.test(confirmed.workId)
        || typeof confirmed.grantId !== 'string' || !/^[a-f0-9-]{36}$/i.test(confirmed.grantId)
        || typeof confirmed.validFrom !== 'string' || !Number.isFinite(Date.parse(confirmed.validFrom))
        || typeof confirmed.validUntil !== 'string' || confirmed.validUntil !== normalized.validUntil
        || typeof confirmed.bodySha256 !== 'string' || !/^[a-f0-9]{64}$/.test(confirmed.bodySha256)
      ) {
        throw new ExternalWorkError('external_outbound_preview_mismatch', 409);
      }
      if (Math.abs(now - Date.parse(confirmed.validFrom)) > 30 * 60_000) {
        throw new ExternalWorkError('external_outbound_preview_mismatch', 409);
      }
      if (await this.#store.getWork(confirmed.workId) || await this.#store.getGrant(confirmed.grantId)) {
        throw new ExternalWorkError('external_outbound_preview_mismatch', 409);
      }
      stamp = confirmed.validFrom;
      grantId = confirmed.grantId;
      workId = confirmed.workId;
    }
    const grant: WorkGrant = {
      grantId,
      grantVersion: 1,
      projectId: owner.projectId,
      taskId: owner.taskId,
      goal: normalized.goal,
      scope: normalized.scope,
      forbidden: normalized.forbidden,
      allowedExecutors: normalized.allowedExecutors,
      repository: normalized.repository,
      assetRefs: normalized.assetRefs,
      enterprise: normalized.enterprise,
      validFrom: stamp,
      validUntil: normalized.validUntil,
      resourcePolicy: normalized.resourcePolicy,
      autoResumeAllowed: normalized.autoResumeAllowed,
      createdAt: stamp,
    };
    if (normalized.sourceCaseRef !== undefined) grant.sourceCaseRef = normalized.sourceCaseRef;
    if (normalized.sourceConvention !== undefined) grant.sourceConvention = normalized.sourceConvention;
    // v0.5 E03: the v2 extension fields are persisted with the grant; the store's strict
    // schema:2 validator re-checks the full contract (hash recomputation included).
    if (normalized.protocol === 'optracall-work/v2') {
      grant.protocol = 'optracall-work/v2';
      grant.enterpriseId = normalized.enterpriseId!;
      grant.connection = normalized.connection!;
      grant.allowedGitHubAccounts = normalized.allowedGitHubAccounts!;
      grant.disclosures = normalized.disclosures!;
      if (finalMemberPolicy?.restricted && finalMemberPolicy.binding) {
        grant.memberPackPolicy = {
          contractVersion: 1,
          enterpriseId: finalMemberPolicy.enterpriseId!,
          projectId: owner.projectId,
          taskId: owner.taskId,
          scopeMode: 'deny-detail',
          permissionDigest: finalMemberPolicy.permissionDigest,
          grantIds: [...finalMemberPolicy.grantIds],
          ...(finalMemberPolicy.effectiveValidUntil ? { effectiveValidUntil: finalMemberPolicy.effectiveValidUntil } : {}),
          bindingConnectionId: finalMemberPolicy.binding.connectionId,
          bindingAccountId: finalMemberPolicy.binding.accountId,
          bindingRevision: finalMemberPolicy.binding.revision,
          ...(finalMemberPolicy.binding.selectionDigest ? { bindingSelectionDigest: finalMemberPolicy.binding.selectionDigest } : {}),
        };
      }
    }
    const work: ExternalWork = {
      workId,
      projectId: owner.projectId,
      taskId: owner.taskId,
      revision: 1,
      summary: normalized.summary,
      deliveryCriteria: normalized.deliveryCriteria,
      inputs: normalized.inputs,
      grantId: grant.grantId,
      grantVersion: grant.grantVersion,
      status: 'authorized',
      createdAt: stamp,
      updatedAt: stamp,
    };
    if (normalized.targetExecutor !== undefined) work.targetExecutor = normalized.targetExecutor;
    if (confirmed !== undefined) {
      if (grant.protocol !== 'optracall-work/v2') throw new ExternalWorkError('external_outbound_preview_mismatch', 409);
      const rendered = renderExternalWorkIssue(grant, work, 1, 'issue-create');
      const renderedSha = createHash('sha256').update(rendered, 'utf8').digest('hex');
      if (renderedSha !== confirmed.bodySha256) throw new ExternalWorkError('external_outbound_preview_mismatch', 409);
    }
    return this.#store.createGrantWithWork(grant, work);
  }

  /**
   * Issue #176 F2: Read-only preview of the exact outbound Issue title, body, UTF-8 byte length,
   * and SHA-256 produced by the real renderExternalWorkIssue renderer. Zero side effects.
   */
  async previewOutbound(projectId: string, taskId: string, grantInput: ExternalGrantInput): Promise<ExternalOutboundPreviewResult> {
    const owner = this.#owner(projectId, taskId);
    const normalized = this.#normalizeGrantInput(grantInput);
    if (normalized.protocol !== 'optracall-work/v2') throw new ExternalWorkError('external_v2_protocol_required', 400);
    const memberPolicy = this.#memberPackPolicy ? await this.#memberPackPolicy(owner.projectId, owner.taskId) : null;
    if (memberPolicy?.restricted) {
      if (!memberPolicy.allowed || memberPolicy.scopeMode !== 'deny-detail' || !memberPolicy.binding?.selectionDigest) {
        throw new ExternalWorkError('external_profile_forbidden', 403);
      }
      if (normalized.assetRefs.length > 0 || normalized.inputs.length > 0 || (normalized.disclosures?.length ?? 0) > 0) {
        throw new ExternalWorkError('external_zero_excerpt_required', 403);
      }
      if (memberPolicy.effectiveValidUntil && Date.parse(normalized.validUntil) > Date.parse(memberPolicy.effectiveValidUntil)) {
        throw new ExternalWorkError('external_grant_exceeds_project_authority', 400);
      }
    }
    if (this.#enterpriseDirectory) {
      const enterprise = this.#enterpriseDirectory.get(normalized.enterpriseId!);
      if (!enterprise) throw new ExternalWorkError('external_enterprise_not_found', 400);
      normalized.enterprise = enterprise.name;
    }
    const stamp = new Date(this.#now()).toISOString();
    const grantId = randomUUID();
    const workId = randomUUID();
    const grant: WorkGrant = {
      grantId,
      grantVersion: 1,
      projectId: owner.projectId,
      taskId: owner.taskId,
      goal: normalized.goal,
      scope: normalized.scope,
      forbidden: normalized.forbidden,
      allowedExecutors: normalized.allowedExecutors,
      repository: normalized.repository,
      assetRefs: normalized.assetRefs,
      enterprise: normalized.enterprise,
      validFrom: stamp,
      validUntil: normalized.validUntil,
      resourcePolicy: normalized.resourcePolicy,
      autoResumeAllowed: normalized.autoResumeAllowed,
      createdAt: stamp,
      protocol: 'optracall-work/v2',
      enterpriseId: normalized.enterpriseId!,
      connection: normalized.connection!,
      allowedGitHubAccounts: normalized.allowedGitHubAccounts!,
      disclosures: normalized.disclosures!,
    };
    const work: ExternalWork = {
      workId,
      projectId: owner.projectId,
      taskId: owner.taskId,
      revision: 1,
      summary: normalized.summary,
      deliveryCriteria: normalized.deliveryCriteria,
      inputs: normalized.inputs,
      grantId,
      grantVersion: 1,
      status: 'authorized',
      createdAt: stamp,
      updatedAt: stamp,
    };
    const body = renderExternalWorkIssue(grant, work, 1, 'issue-create');
    const bodySha256 = createHash('sha256').update(body, 'utf8').digest('hex');
    const bodyBytes = Buffer.byteLength(body, 'utf8');
    return {
      title: work.summary,
      body,
      bodySha256,
      bodyBytes,
      confirmedOutbound: { workId, grantId, validFrom: stamp, validUntil: normalized.validUntil, bodySha256,
        ...(memberPolicy?.restricted ? { memberPackEpoch: { permissionDigest: memberPolicy.permissionDigest, bindingSelectionDigest: memberPolicy.binding!.selectionDigest! } } : {}),
      },
    };
  }

  /**
   * Host-side cancellation. Zero external action; facts and UNKNOWN stay recorded.
   * The claims lose validity first; then the external stop request is recorded
   * durably before the injected seam runs. An unconfirmed or failing request is
   * kept pending verification ('unknown') — never reported as stopped. Terminal
   * records are never re-sent for the same work.
   * Rework R03 (AB14/AB17, spec §4/§9): when an owner context is supplied (the
   * task-scoped HTTP route always does), the work must belong to exactly this
   * projectId/taskId before anything is cancelled — a foreign work id addressed
   * through another task's URL is refused with 404 and leaves the ledger
   * untouched. The URL task's write permission is never a qualification to
   * manage someone else's work.
   */
  async cancelWork(workId: string, reason: string, owner?: { projectId: string; taskId: string; autoRevoke?: boolean }): Promise<{ work: ExternalWork; stopRequest: ExternalStopRequestRecord }> {
    const why = externalText(reason, 500);
    const target = externalText(workId, 100);
    if (owner) {
      const scoped = { projectId: externalText(owner.projectId, 100), taskId: externalText(owner.taskId, 100) };
      const work = await this.#store.getWork(target);
      if (!work || work.projectId !== scoped.projectId || work.taskId !== scoped.taskId) throw new ExternalWorkError('external_work_not_found', 404);
    }
    const current = await this.#store.getWork(target);
    const grant = current ? await this.#store.getGrant(current.grantId) : null;
    if (current && grant?.protocol === 'optracall-work/v2') {
      // Local intent pauses automatic handling immediately; it is not a cloud ACK.
      await this.#store.pauseResume({ projectId: current.projectId, taskId: current.taskId, reason: why });
      const stopRequestId = externalCloudCancelRequestId(target);
      const local = await this.#store.cancelUnpublishedV2(target, why);
      if (local) return { work: local, stopRequest: await this.#store.recordStopRequest({ stopRequestId, workId: target, kind: 'local-only', status: 'confirmed' }) };
      const existingStop = await this.#store.getStopRequest(stopRequestId);
      const publications = await this.#store.listPublications(target);
      const anchor = publications.some(item => item.action === 'issue-create' && item.status === 'succeeded' && item.issueId);
      // AC10: repeated revocation events MUST NOT resend an already-attempted cancel or overwrite UNKNOWN facts.
      // Exception: if a prior stopRequest was recorded while publish was UNKNOWN (no anchor yet), and an audit
      // pull later found the anchor, one finite cancel attempt is allowed if no cancel publication exists yet.
      const hasCancelPublication = publications.some(item => item.control?.kind === 'cancel');
      if (existingStop) {
        if (existingStop.status === 'confirmed' || existingStop.status === 'unknown') {
          if (!(anchor && !hasCancelPublication)) return { work: current, stopRequest: existingStop };
        }
        if (owner?.autoRevoke && existingStop.status !== 'unknown') {
          return { work: current, stopRequest: existingStop };
        }
      }
      let stopRequest = existingStop ?? await this.#store.recordStopRequest({ stopRequestId, workId: target, kind: 'cloud-control', status: 'requested' });
      let status: ExternalStopRequestStatus = 'unknown';
      if (anchor) {
        if (!this.#publisher) status = 'unsupported';
        else {
          try {
            const result = await this.control(current.projectId, current.taskId, { workId: target });
            status = result.attempt.status === 'succeeded' ? 'requested' : result.attempt.status === 'rejected' ? 'failed' : 'unknown';
          } catch (error) {
            // Structural checks precede submission. An unanchored UNKNOWN is
            // reconciled by a later explicit pull; cancellation never resends it.
            if (!(error instanceof ExternalWorkError)) throw error;
            status = 'failed';
          }
        }
      }
      if (stopRequest.status !== status) stopRequest = await this.#store.transitionStopRequest(stopRequestId, status);
      return { work: current, stopRequest };
    }
    const work = await this.#store.cancelWork(target, why);
    const stopRequestId = externalStopRequestId(work.workId);
    const existing = await this.#store.getStopRequest(stopRequestId);
    if (existing && existing.status !== 'requested') return { work, stopRequest: existing };
    if (!this.#requestExternalStop) {
      return { work, stopRequest: existing ?? await this.#store.recordStopRequest({ stopRequestId, workId: work.workId, status: 'unsupported' }) };
    }
    await (existing ?? await this.#store.recordStopRequest({ stopRequestId, workId: work.workId, status: 'requested' }));
    let outcome: ExternalStopRequestStatus;
    try {
      const result = await this.#requestExternalStop({ workId: work.workId, reason: why });
      outcome = result && ['confirmed', 'unknown', 'failed', 'unsupported'].includes(result.outcome) ? result.outcome : 'unknown';
    } catch {
      // The outbound effect is uncertain; the request stays pending verification.
      outcome = 'unknown';
    }
    return { work, stopRequest: await this.#store.transitionStopRequest(stopRequestId, outcome) };
  }

  /**
   * Owner-bound publish entry: the work must belong to the given owner and the
   * profile must still allow external dispatch, then orchestration delegates
   * to the injected Host-built publisher. Without one, zero outbound action
   * is reachable from here.
   */
  async publish(projectId: string, taskId: string, input: { workId: string; revision: number; action: PublishAction; body: string }): Promise<PublishResult> {
    if (!this.#publisher) throw new ExternalWorkError('external_publisher_unconfigured', 503);
    const owner = this.#owner(projectId, taskId);
    const profile = this.#profiles(owner.projectId, owner.taskId);
    if (!profile || profile.externalDispatchAllowed !== true) throw new ExternalWorkError('external_profile_forbidden', 403);
    const workId = externalText(input.workId, 100);
    const work = await this.#store.getWork(workId);
    if (!work || work.projectId !== owner.projectId || work.taskId !== owner.taskId) throw new ExternalWorkError('external_work_not_found', 404);
    const readabilityBefore = await this.evaluateWorkReadability(owner.projectId, owner.taskId, work.workId);
    if (readabilityBefore.restricted) {
      if (!readabilityBefore.readable) throw new ExternalWorkError('external_work_policy_unverified', 403);
      // AC08: restricted member-pack tasks only allow deterministic issue-create; arbitrary issue-comment is rejected.
      if (input.action !== 'issue-create') throw new ExternalWorkError('external_comment_publish_forbidden', 403);
    }
    // v0.5 E07（spec §8/AB16、R2-04/05）：云端已终止本 work 的后续资格（accepted/rejected/cancelled/expired）
    // 时，拒绝任何新的出站发布——终止旧 claim/遗留资格，不因本期远端入口停用而留下可重新启用的授权漏洞。
    // 判定只依据本地已拉取保存的可信云端快照 phase；尚未拉取（无快照）不臆断终止。
    const cloudPull = await this.#store.getCloudPull(workId);
    const cloudPhase = cloudPull?.lastSuccess?.phase;
    if (cloudPull?.lastSuccess?.proofStatus === 'verified' && cloudPhase !== undefined && (TERMINAL_CLOUD_WORK_PHASES as readonly string[]).includes(cloudPhase)) throw new ExternalWorkError('external_work_terminated', 409);
    await this.#assertRepositoryVisibility(work);
    if (readabilityBefore.restricted) {
      await this.assertWorkReadable(owner.projectId, owner.taskId, work.workId);
    }
    return this.#publisher.publish({ workId: work.workId, revision: input.revision, action: input.action, body: input.body });
  }

  /**
   * Issue #167 R6.1: the last gate before any outbound. A v2 grant froze one known visibility; the
   * publish may leave only when the repository still reads exactly that known value. A different
   * value, unknown↔known, or any unverifiable read (no seam, 403, offline, malformed) refuses with
   * zero reservation and zero transport: the frozen confirmation no longer covers what would leave,
   * so the user must confirm again. The frozen grant is never silently rewritten or replayed.
   */
  async #assertRepositoryVisibility(work: ExternalWork): Promise<void> {
    const grant = await this.#store.getGrant(work.grantId);
    if (!grant || grant.grantVersion !== work.grantVersion || grant.protocol !== 'optracall-work/v2') return;
    const fact = await this.#readRepositoryFact(work.projectId, work.taskId, grant.repository.stableId);
    if (fact.visibility === 'unknown' || fact.visibility !== grant.repository.visibility) throw new ExternalWorkError('external_repository_visibility_changed', 409);
  }

  async control(projectId: string, taskId: string, input: { workId: string; reviewId?: string }): Promise<PublishResult> {
    if (!this.#publisher) throw new ExternalWorkError('external_publisher_unconfigured', 503);
    const owner = this.#owner(projectId, taskId);
    const work = await this.#store.getWork(input.workId);
    if (!work || work.projectId !== owner.projectId || work.taskId !== owner.taskId) throw new ExternalWorkError('external_work_not_found', 404);
    const isCancelControl = input.reviewId === undefined;
    if (!isCancelControl) {
      if (this.#profiles(owner.projectId, owner.taskId)?.externalDispatchAllowed !== true) throw new ExternalWorkError('external_profile_forbidden', 403);
      await this.assertWorkReadable(owner.projectId, owner.taskId, work.workId);
    } else {
      // AC10/AC11: finite cancel control after member-pack permission revocation or rollback is the sole
      // post-revocation exception. It exempts only member-pack eligibility — never owner, v2 grant,
      // original Host connection/account/repo, or deterministic cancel bytes (verified by publisher/transport).
      const profile = this.#profiles(owner.projectId, owner.taskId);
      const policyCtx = this.#memberPackPolicy ? await this.#memberPackPolicy(owner.projectId, owner.taskId) : null;
      if (!profile?.externalDispatchAllowed && !policyCtx?.restricted) {
        throw new ExternalWorkError('external_profile_forbidden', 403);
      }
    }
    return this.#publisher.control(input);
  }

  /**
   * Optional WorkBuddy mode (S5). The adapter is Host-injected; without one the mode is
   * simply unavailable and the pure GitHub path is untouched. The mode gate checks the
   * restricted profile and exact work ownership before delegating to the adapter, which
   * enforces the integration_unverified readiness, quota and serial-occupancy contract.
   */
  async triggerWorkBuddy(projectId: string, taskId: string, input: { workId: string; revision: number }): Promise<{ attempt: ExecutorAttempt; dispatched: boolean }> {
    if (!this.#workbuddy) throw new ExternalWorkError('external_workbuddy_unconfigured', 503);
    const owner = this.#owner(projectId, taskId);
    const profile = this.#profiles(owner.projectId, owner.taskId);
    if (!profile || profile.externalDispatchAllowed !== true) throw new ExternalWorkError('external_profile_forbidden', 403);
    const workId = externalText(input.workId, 100);
    const work = await this.#store.getWork(workId);
    if (!work || work.projectId !== owner.projectId || work.taskId !== owner.taskId) throw new ExternalWorkError('external_work_not_found', 404);
    return this.#workbuddy.trigger({ workId: work.workId, revision: input.revision });
  }
}
