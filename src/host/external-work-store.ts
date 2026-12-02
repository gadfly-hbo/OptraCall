import { constants } from 'node:fs';
import { chmod, lstat, mkdir, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import {
  ExternalWorkError,
  externalDate, externalEpoch, externalHash, externalId, externalKeys, externalRecord,
  externalRevision, externalText, parseExternalAssetRef, parseExternalAssetRefs,
} from './external-work-types.ts';
import type {
  Claim, ClaimStatus, CloudPreserveReport, CloudPreserveReportEntry, CloudPullAttempt, CloudPullAttemptStatus, CloudPullEvent, CloudPullFailureReason,
  CloudPullRecord, CloudPullSnapshot, ExternalDeliveryFacts, ExternalDeliveryRef, ExternalPublicationAction,
  ExternalPublicationStatus, ExternalRepositoryRef, ExternalResourcePolicy, ExternalReviewDecisionKind,
  ExternalWork, ExternalWorkStatus, InboxEvent, InternalChoice, PublicationAttempt,
  ResumeReceipt, ResumeStatus, ReviewDecision, WorkGrant,
} from './external-work-types.ts';

export type StoredExternalState = {
  schema: 1 | 2;
  version: number;
  grants: WorkGrant[];
  works: ExternalWork[];
  claims: Claim[];
  publications: PublicationAttempt[];
  deliveries: ExternalDeliveryRef[];
  reviews: ReviewDecision[];
  inboxEvents: InboxEvent[];
  resumeReceipts: ResumeReceipt[];
  internalChoices: InternalChoice[];
  resumePauses: ResumePauseRecord[];
  stopRequests: ExternalStopRequestRecord[];
  workbuddyConfigs: WorkBuddyConfigRecord[];
  executorAttempts: ExecutorAttempt[];
  /** v0.5 E05（schema 2 加法）：一键手动拉取的云端投影；旧 schema 1 文件缺键照常读为空。 */
  cloudPulls: CloudPullRecord[];
  cloudEvents: CloudPullEvent[];
  cloudHeads: { trustDomain: string; commit: string; updatedAt: string }[];
};

// —— S5 WorkBuddy 可选适配记录（schema:1 可选键；桩阶段仅类型与哨兵） ——

export const WORKBUDDY_TRIGGER_QUOTA = 3;
export type WorkBuddyTestStatus = 'unverified' | 'passed' | 'failed';
export type WorkBuddyConfigRecord = {
  configId: string;
  connection: string;
  apiOnline: WorkBuddyTestStatus;
  connector: WorkBuddyTestStatus;
  joint: WorkBuddyTestStatus;
  /** Derived invariant: true if and only if joint === 'passed'. Enforced at parse. */
  ready: boolean;
  jointEvidence?: string;
  replyCursor?: string;
  createdAt: string;
  updatedAt: string;
};
export type ExecutorAttemptStatus = 'prepared' | 'submitted' | 'unknown' | 'succeeded' | 'rejected';
export type ExecutorAttempt = {
  attemptId: string;
  grantId: string;
  grantVersion: number;
  workId: string;
  revision: number;
  connection: string;
  /** SHA-256 of the exact outbound trigger message. */
  bodyHash: string;
  /** Official message-history cursor/trigger receipt; never a task, session or claim identity. */
  messageId?: string;
  submissionProcess?: string;
  reason?: string;
  status: ExecutorAttemptStatus;
  createdAt: string;
  updatedAt: string;
};

/** Persistent per-task pause of the external-delivery automatic resume (S4b). One record per owner. */
export type ResumePauseRecord = { projectId: string; taskId: string; reason: string; pausedAt: string };
export type ExternalStopRequestStatus = 'requested' | 'confirmed' | 'unknown' | 'failed' | 'unsupported';
/** Durable record of one outbound external-stop request for a cancelled work (pending verification until confirmed). */
export type ExternalStopRequestRecord = { stopRequestId: string; workId: string; kind?: 'local-only' | 'cloud-control' | 'executor-stop'; status: ExternalStopRequestStatus; createdAt: string; updatedAt: string };

const MAX_FILE_BYTES = 64 * 1024 * 1024;
const MAX_RECORDS = 10000;
const PROCESS_INSTANCE = `${process.pid}:${randomUUID()}`;
const WORK_STATUSES: readonly ExternalWorkStatus[] = ['authorized', 'cancelled'];
const PUBLICATION_ACTIONS: readonly ExternalPublicationAction[] = ['issue-create', 'issue-comment', 'external-trigger'];
const PUBLICATION_STATUSES: readonly ExternalPublicationStatus[] = ['prepared', 'submitted', 'succeeded', 'rejected', 'unknown'];
const CLAIM_STATUSES: readonly ClaimStatus[] = ['active', 'released', 'revoked', 'expired'];
const PRESERVATIONS: readonly ExternalDeliveryRef['preservation'][] = ['pending', 'preserved', 'failed', 'unknown', 'link-only'];
const PRESERVED_OUTCOMES: readonly ExternalDeliveryRef['preservation'][] = ['preserved', 'failed', 'link-only'];
const REVIEW_DECISIONS: readonly ExternalReviewDecisionKind[] = ['accepted', 'needs-supplement', 'rejected'];
const RESUME_STATUSES: readonly ResumeStatus[] = ['reserved', 'accepted', 'settled', 'unknown'];
const STOP_REQUEST_STATUSES: readonly ExternalStopRequestStatus[] = ['requested', 'confirmed', 'unknown', 'failed', 'unsupported'];
const WORKBUDDY_TEST_STATUSES: readonly WorkBuddyTestStatus[] = ['unverified', 'passed', 'failed'];
const EXECUTOR_ATTEMPT_STATUSES: readonly ExecutorAttemptStatus[] = ['prepared', 'submitted', 'unknown', 'succeeded', 'rejected'];
const CLOUD_PULL_ATTEMPT_STATUSES: readonly CloudPullAttemptStatus[] = ['succeeded', 'failed', 'cancelled'];
const CLOUD_PULL_FAILURE_REASONS: readonly CloudPullFailureReason[] = ['account_changed', 'binding_changed', 'connector_failed', 'rate_limited', 'cloud_state_missing', 'cloud_read_shape_invalid', 'issue_body_changed', 'not-published', 'work-not-pullable', 'sync_in_progress', 'cancelled', 'host_closing', 'grant_expired', 'work_cancelled', 'budget_exceeded', 'cloud_proof_unproven', 'cloud_history_changed', 'cloud_trust_changed'];
const CLOUD_PULL_PROOF_STATUSES: readonly CloudPullSnapshot['proofStatus'][] = ['verified', 'unproven', 'invalid'];
const emptyState = (): StoredExternalState => ({ schema: 1, version: 0, grants: [], works: [], claims: [], publications: [], deliveries: [], reviews: [], inboxEvents: [], resumeReceipts: [], internalChoices: [], resumePauses: [], stopRequests: [], workbuddyConfigs: [], executorAttempts: [], cloudPulls: [], cloudEvents: [], cloudHeads: [] });

/** Drop explicit `undefined` optional fields so strict key checks stay exact. */
function clean(value: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) if (item !== undefined) result[key] = item;
  return result;
}
function strings(value: unknown, max: number, count: number, allowEmpty = false): string[] {
  if (!Array.isArray(value) || value.length > count) throw new ExternalWorkError('external_record_invalid', 503);
  return value.map(item => allowEmpty && item === '' ? '' : externalText(item, max));
}
function policyValue(value: unknown, max: number): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1 || Number(value) > max) throw new ExternalWorkError('external_record_invalid', 503);
  return Number(value);
}
function parsePolicy(value: unknown): ExternalResourcePolicy {
  if (!externalRecord(value)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(value, ['maxWorks', 'windowHours']);
  return { maxWorks: policyValue(value.maxWorks, 1000), windowHours: policyValue(value.windowHours, 24 * 366) };
}
function parseRepository(value: unknown): ExternalRepositoryRef {
  if (!externalRecord(value)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(value, ['stableId', 'visibility']);
  // Issue #167 R1: `unknown`（Host 未能核实）是一等记录；旧 private/public 记录照常可读。
  if (value.visibility !== 'private' && value.visibility !== 'public' && value.visibility !== 'unknown') throw new ExternalWorkError('external_record_invalid', 503);
  return { stableId: externalText(value.stableId, 300), visibility: value.visibility };
}
function parseSourceCaseRef(value: unknown): { caseId: string; issueId: string } {
  if (!externalRecord(value)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(value, ['caseId', 'issueId']);
  return { caseId: externalText(value.caseId, 200), issueId: externalText(value.issueId, 200) };
}

function parseConnection(value: unknown): NonNullable<WorkGrant['connection']> {
  if (!externalRecord(value)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(value, ['stableId', 'accountId']);
  return { stableId: externalText(value.stableId, 300), accountId: externalText(value.accountId, 100) };
}
function parseDisclosures(value: unknown): NonNullable<WorkGrant['disclosures']> {
  if (!Array.isArray(value) || value.length > 50) throw new ExternalWorkError('external_record_invalid', 503);
  return value.map(item => {
    if (!externalRecord(item)) throw new ExternalWorkError('external_record_invalid', 503);
    externalKeys(item, ['source', 'text', 'sha256', 'mediaType']);
    const text = item.text;
    if (typeof text !== 'string' || !text.length || text !== text.trim() || text.includes('\u0000') || Buffer.byteLength(text, 'utf8') > 64 * 1024 || createHash('sha256').update(text).digest('hex') !== externalHash(item.sha256)) throw new ExternalWorkError('external_record_invalid', 503);
    return { source: parseExternalAssetRef(item.source), text, sha256: externalHash(item.sha256), ...(item.mediaType === undefined ? {} : { mediaType: externalText(item.mediaType, 100) }) };
  });
}

function parseMemberPackPolicy(value: unknown, grant: WorkGrant): NonNullable<WorkGrant['memberPackPolicy']> {
  if (!externalRecord(value)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(clean(value), ['contractVersion', 'enterpriseId', 'projectId', 'taskId', 'scopeMode', 'permissionDigest', 'grantIds', 'effectiveValidUntil', 'bindingConnectionId', 'bindingAccountId', 'bindingRevision', 'bindingSelectionDigest']);
  if (value.contractVersion !== 1 || value.scopeMode !== 'deny-detail') throw new ExternalWorkError('external_record_invalid', 503);
  const enterpriseId = externalId(value.enterpriseId);
  const projectId = externalId(value.projectId);
  const taskId = externalId(value.taskId);
  const permissionDigest = externalHash(value.permissionDigest);
  const grantIds = strings(value.grantIds, 100, 100);
  if (!grantIds.length || new Set(grantIds).size !== grantIds.length) throw new ExternalWorkError('external_record_invalid', 503);
  const effectiveValidUntil = value.effectiveValidUntil === undefined ? undefined : externalDate(value.effectiveValidUntil);
  const bindingConnectionId = externalId(value.bindingConnectionId);
  const bindingAccountId = externalText(value.bindingAccountId, 100);
  const bindingRevision = externalRevision(value.bindingRevision);
  const bindingSelectionDigest = value.bindingSelectionDigest === undefined ? undefined : externalHash(value.bindingSelectionDigest);
  if (
    enterpriseId !== grant.enterpriseId
    || projectId !== grant.projectId
    || taskId !== grant.taskId
    || !grant.connection
    || bindingConnectionId !== grant.connection.stableId
    || bindingAccountId !== grant.connection.accountId
    || grant.assetRefs.length > 0
    || (grant.disclosures?.length ?? 0) > 0
  ) {
    throw new ExternalWorkError('external_record_invalid', 503);
  }
  return {
    contractVersion: 1,
    enterpriseId,
    projectId,
    taskId,
    scopeMode: 'deny-detail',
    permissionDigest,
    grantIds,
    ...(effectiveValidUntil ? { effectiveValidUntil } : {}),
    bindingConnectionId,
    bindingAccountId,
    bindingRevision,
    ...(bindingSelectionDigest ? { bindingSelectionDigest } : {}),
  };
}

function parseGrant(input: unknown, corrupt = 'external_record_invalid'): WorkGrant {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['grantId', 'grantVersion', 'projectId', 'taskId', 'goal', 'scope', 'forbidden', 'allowedExecutors', 'repository', 'assetRefs', 'enterprise', 'validFrom', 'validUntil', 'resourcePolicy', 'autoResumeAllowed', 'createdAt', 'sourceCaseRef', 'sourceConvention', 'protocol', 'enterpriseId', 'connection', 'allowedGitHubAccounts', 'disclosures', 'memberPackPolicy']);
    const allowedExecutors = strings(input.allowedExecutors, 200, 50);
    if (!allowedExecutors.length || new Set(allowedExecutors).size !== allowedExecutors.length) throw new Error();
    const grant: WorkGrant = {
      grantId: externalId(input.grantId), grantVersion: externalRevision(input.grantVersion),
      projectId: externalId(input.projectId), taskId: externalId(input.taskId),
      goal: externalText(input.goal, 4000), scope: externalText(input.scope, 4000),
      forbidden: input.forbidden === '' ? '' : externalText(input.forbidden, 4000),
      allowedExecutors,
      repository: parseRepository(input.repository),
      assetRefs: parseExternalAssetRefs(input.assetRefs),
      enterprise: externalText(input.enterprise, 200),
      validFrom: externalDate(input.validFrom), validUntil: externalDate(input.validUntil),
      resourcePolicy: parsePolicy(input.resourcePolicy),
      autoResumeAllowed: input.autoResumeAllowed === true,
      createdAt: externalDate(input.createdAt),
    };
    if (!Number.isFinite(Date.parse(grant.validFrom)) || Date.parse(grant.validFrom) > Date.parse(grant.validUntil)) throw new Error();
    if (grant.assetRefs.length > 50) throw new Error();
    if (input.sourceCaseRef !== undefined) grant.sourceCaseRef = parseSourceCaseRef(input.sourceCaseRef);
    if (input.sourceConvention !== undefined) grant.sourceConvention = externalText(input.sourceConvention, 2000);
    const extensionKeys = ['enterpriseId', 'connection', 'allowedGitHubAccounts', 'disclosures'] as const;
    if (input.protocol !== undefined) {
      if (input.protocol !== 'optracall-work/v2' || extensionKeys.some(key => input[key] === undefined) || !grant.forbidden) throw new Error();
      grant.protocol = 'optracall-work/v2';
      grant.enterpriseId = externalId(input.enterpriseId);
      grant.connection = parseConnection(input.connection);
      grant.allowedGitHubAccounts = strings(input.allowedGitHubAccounts, 100, 50);
      if (!grant.allowedGitHubAccounts.length || new Set(grant.allowedGitHubAccounts).size !== grant.allowedGitHubAccounts.length || JSON.stringify(grant.allowedExecutors) !== JSON.stringify(grant.allowedGitHubAccounts) || !grant.allowedGitHubAccounts.includes(grant.connection.accountId)) throw new Error();
      grant.disclosures = parseDisclosures(input.disclosures);
      if (input.memberPackPolicy !== undefined) grant.memberPackPolicy = parseMemberPackPolicy(input.memberPackPolicy, grant);
    } else if (extensionKeys.some(key => input[key] !== undefined) || input.memberPackPolicy !== undefined) throw new Error();
    return grant;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseWork(input: unknown, corrupt = 'external_record_invalid'): ExternalWork {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['workId', 'projectId', 'taskId', 'revision', 'summary', 'deliveryCriteria', 'inputs', 'targetExecutor', 'grantId', 'grantVersion', 'status', 'createdAt', 'updatedAt']);
    const inputs = parseExternalAssetRefs(input.inputs);
    if (inputs.length > 50) throw new Error();
    const work: ExternalWork = {
      workId: externalId(input.workId), projectId: externalId(input.projectId), taskId: externalId(input.taskId),
      revision: externalRevision(input.revision),
      summary: externalText(input.summary, 4000), deliveryCriteria: externalText(input.deliveryCriteria, 4000),
      inputs,
      grantId: externalId(input.grantId), grantVersion: externalRevision(input.grantVersion),
      status: input.status as ExternalWorkStatus,
      createdAt: externalDate(input.createdAt), updatedAt: externalDate(input.updatedAt),
    };
    if (!WORK_STATUSES.includes(work.status)) throw new Error();
    if (input.targetExecutor !== undefined) work.targetExecutor = externalText(input.targetExecutor, 200);
    return work;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parsePublicationControl(input: unknown): NonNullable<PublicationAttempt['control']> {
  if (!externalRecord(input)) throw new ExternalWorkError('external_record_invalid', 400);
  externalKeys(input, ['kind', 'requestId', 'requestHash', 'intentId', 'retryOf']);
  if (!['review', 'supplement', 'cancel'].includes(String(input.kind))) throw new ExternalWorkError('external_record_invalid', 400);
  return { kind: input.kind as 'review' | 'supplement' | 'cancel', requestId: externalText(input.requestId, 200), requestHash: externalHash(input.requestHash), ...(input.intentId === undefined ? {} : { intentId: externalText(input.intentId, 200) }), ...(input.retryOf === undefined ? {} : { retryOf: externalId(input.retryOf) }) };
}
function parsePublication(input: unknown, corrupt = 'external_record_invalid'): PublicationAttempt {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['operationId', 'workId', 'revision', 'action', 'bodyHash', 'control', 'serviceRef', 'repositoryId', 'issueId', 'submissionProcess', 'status', 'createdAt', 'updatedAt']);
    const attempt: PublicationAttempt = {
      operationId: externalId(input.operationId), workId: externalId(input.workId), revision: externalRevision(input.revision),
      action: input.action as ExternalPublicationAction, bodyHash: externalHash(input.bodyHash),
      status: input.status as ExternalPublicationStatus,
      createdAt: externalDate(input.createdAt), updatedAt: externalDate(input.updatedAt),
    };
    if (!PUBLICATION_ACTIONS.includes(attempt.action) || !PUBLICATION_STATUSES.includes(attempt.status)) throw new Error();
    if (input.control !== undefined) {
      if (attempt.action !== 'issue-comment') throw new Error();
      attempt.control = parsePublicationControl(input.control);
    }
    if (input.serviceRef !== undefined) attempt.serviceRef = externalText(input.serviceRef, 300);
    if (input.repositoryId !== undefined) attempt.repositoryId = externalText(input.repositoryId, 300);
    if (input.issueId !== undefined) attempt.issueId = externalText(input.issueId, 200);
    if (attempt.status === 'succeeded' && !attempt.repositoryId) throw new Error();
    // Diagnostic only: which process performed the submission. Kept after later transitions.
    if (input.submissionProcess !== undefined) attempt.submissionProcess = externalText(input.submissionProcess, 100);
    return attempt;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseClaim(input: unknown, corrupt = 'external_record_invalid'): Claim {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['claimId', 'workId', 'revision', 'principal', 'epoch', 'leaseDeadline', 'reason', 'status', 'createdAt', 'updatedAt']);
    const claim: Claim = {
      claimId: externalId(input.claimId), workId: externalId(input.workId), revision: externalRevision(input.revision),
      principal: externalText(input.principal, 300), epoch: externalEpoch(input.epoch),
      leaseDeadline: externalDate(input.leaseDeadline),
      status: input.status as ClaimStatus,
      createdAt: externalDate(input.createdAt), updatedAt: externalDate(input.updatedAt),
    };
    if (!CLAIM_STATUSES.includes(claim.status)) throw new Error();
    if (claim.status === 'active') { if (input.reason !== undefined) throw new Error(); }
    else claim.reason = externalText(input.reason, 500);
    return claim;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseFacts(value: unknown): ExternalDeliveryFacts {
  if (!externalRecord(value)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(value, ['done', 'notDone', 'failed', 'unknown']);
  return { done: strings(value.done, 1000, 50), notDone: strings(value.notDone, 1000, 50), failed: strings(value.failed, 1000, 50), unknown: strings(value.unknown, 1000, 50) };
}
function parseStorageEntries(value: unknown): ExternalDeliveryRef['storage'] {
  if (!Array.isArray(value) || value.length > 20) throw new Error();
  return value.map(item => {
    if (!externalRecord(item)) throw new Error();
    externalKeys(item, ['logicalPath', 'relativePath', 'sha256', 'bytes', 'mediaType']);
    if (!Number.isSafeInteger(item.bytes) || Number(item.bytes) < 0) throw new Error();
    return { logicalPath: externalText(item.logicalPath, 300), relativePath: externalText(item.relativePath, 400), sha256: externalHash(item.sha256), bytes: Number(item.bytes), ...(item.mediaType === undefined ? {} : { mediaType: externalText(item.mediaType, 100) }) };
  });
}
function parseLinkEntries(value: unknown): ExternalDeliveryRef['links'] {
  if (!Array.isArray(value) || value.length > 20) throw new Error();
  return value.map(item => {
    if (!externalRecord(item)) throw new Error();
    externalKeys(item, ['logicalPath', 'url']);
    return { logicalPath: externalText(item.logicalPath, 300), url: externalText(item.url, 2000) };
  });
}
function parseDeliveryBody(value: unknown): ExternalDeliveryRef['body'] {
  if (!externalRecord(value)) throw new Error();
  externalKeys(value, ['commentId', 'text', 'sha256']);
  // 正文可多行（含换行），但有界（≤64KiB UTF-8）且绝不含 NUL；hash 必须与正文重算一致。
  const text = value.text;
  if (typeof text !== 'string' || !text.length || text !== text.trim() || text.includes('\u0000') || Buffer.byteLength(text, 'utf8') > 64 * 1024) throw new Error();
  const sha256 = externalHash(value.sha256);
  if (!Number.isSafeInteger(value.commentId) || Number(value.commentId) < 1) throw new Error();
  if (createHash('sha256').update(text, 'utf8').digest('hex') !== sha256) throw new Error();
  return { commentId: Number(value.commentId), text, sha256 };
}
function parseDeliveryCloud(value: unknown): ExternalDeliveryRef['cloud'] {
  if (!externalRecord(value)) throw new Error();
  externalKeys(value, ['stateCommit', 'seq', 'acceptedAt', 'commentCreatedAt', 'inputCommentId']);
  const stateCommit = externalText(value.stateCommit, 40);
  if (!/^[a-f0-9]{40}$/i.test(stateCommit)) throw new Error();
  if (!Number.isSafeInteger(value.seq) || Number(value.seq) < 0) throw new Error();
  if (!Number.isSafeInteger(value.inputCommentId) || Number(value.inputCommentId) < 1) throw new Error();
  return { stateCommit: stateCommit.toLowerCase(), seq: Number(value.seq), acceptedAt: externalDate(value.acceptedAt), commentCreatedAt: externalDate(value.commentCreatedAt), inputCommentId: Number(value.inputCommentId) };
}
function hasPreservedCommentBody(body: ExternalDeliveryRef['body']): boolean {
  return Boolean(body && body.text.trim().length > 0 && createHash('sha256').update(body.text, 'utf8').digest('hex') === body.sha256);
}

function parseDelivery(input: unknown, corrupt = 'external_record_invalid'): ExternalDeliveryRef {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['deliveryId', 'workId', 'revision', 'claimId', 'idempotencyKey', 'manifestHash', 'preservation', 'storage', 'links', 'preservationReason', 'assetsUsed', 'facts', 'late', 'createdAt', 'pulledAt', 'body', 'cloud']);
    const delivery: ExternalDeliveryRef = {
      deliveryId: externalId(input.deliveryId), workId: externalId(input.workId), revision: externalRevision(input.revision),
      claimId: externalId(input.claimId), idempotencyKey: externalText(input.idempotencyKey, 200),
      manifestHash: externalHash(input.manifestHash),
      preservation: input.preservation as ExternalDeliveryRef['preservation'],
      assetsUsed: parseExternalAssetRefs(input.assetsUsed),
      facts: parseFacts(input.facts),
      late: input.late === true,
      createdAt: externalDate(input.createdAt),
    };
    if (!PRESERVATIONS.includes(delivery.preservation) || delivery.assetsUsed.length > 50) throw new Error();
    if (input.storage !== undefined) delivery.storage = parseStorageEntries(input.storage);
    if (input.links !== undefined) delivery.links = parseLinkEntries(input.links);
    if (input.preservationReason !== undefined) delivery.preservationReason = externalText(input.preservationReason, 500);
    if (input.pulledAt !== undefined) delivery.pulledAt = externalDate(input.pulledAt);
    if (input.body !== undefined) delivery.body = parseDeliveryBody(input.body);
    if (input.cloud !== undefined) delivery.cloud = parseDeliveryCloud(input.cloud);
    // Cloud comments are exact preserved UTF-8 bytes in the durable ledger too.
    // Legacy uploads keep their file requirement; empty metadata never counts.
    if (delivery.preservation === 'preserved' && !delivery.storage?.length
      && !(delivery.cloud && hasPreservedCommentBody(delivery.body))) throw new Error();
    return delivery;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseReview(input: unknown, corrupt = 'external_record_invalid'): ReviewDecision {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['reviewId', 'workId', 'deliveryId', 'decision', 'reason', 'deliveryHash', 'createdAt']);
    const review: ReviewDecision = {
      reviewId: externalId(input.reviewId), workId: externalId(input.workId), deliveryId: externalId(input.deliveryId),
      decision: input.decision as ExternalReviewDecisionKind,
      reason: externalText(input.reason, 2000), deliveryHash: externalHash(input.deliveryHash),
      createdAt: externalDate(input.createdAt),
    };
    if (!REVIEW_DECISIONS.includes(review.decision)) throw new Error();
    return review;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseInboxEvent(input: unknown, corrupt = 'external_record_invalid'): InboxEvent {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['eventKey', 'projectId', 'taskId', 'workId', 'deliveryId', 'receivedAt']);
    const event: InboxEvent = {
      eventKey: externalText(input.eventKey, 300), projectId: externalId(input.projectId), taskId: externalId(input.taskId),
      receivedAt: externalDate(input.receivedAt),
    };
    if (input.workId !== undefined) event.workId = externalId(input.workId);
    if (input.deliveryId !== undefined) event.deliveryId = externalId(input.deliveryId);
    return event;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseResumeReceipt(input: unknown, corrupt = 'external_record_invalid'): ResumeReceipt {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['requestId', 'projectId', 'taskId', 'workId', 'revision', 'deliveryId', 'status', 'createdAt', 'updatedAt']);
    const receipt: ResumeReceipt = {
      requestId: externalId(input.requestId), projectId: externalId(input.projectId), taskId: externalId(input.taskId),
      workId: externalId(input.workId), revision: externalRevision(input.revision), deliveryId: externalId(input.deliveryId),
      status: input.status as ResumeStatus,
      createdAt: externalDate(input.createdAt), updatedAt: externalDate(input.updatedAt),
    };
    if (!RESUME_STATUSES.includes(receipt.status)) throw new Error();
    return receipt;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseInternalChoice(input: unknown, corrupt = 'external_record_invalid'): InternalChoice {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['projectId', 'taskId', 'mode', 'decidedAt']);
    if (input.mode !== 'internal') throw new Error();
    return { projectId: externalId(input.projectId), taskId: externalId(input.taskId), mode: 'internal', decidedAt: externalDate(input.decidedAt) };
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseResumePause(input: unknown, corrupt = 'external_record_invalid'): ResumePauseRecord {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['projectId', 'taskId', 'reason', 'pausedAt']);
    return { projectId: externalId(input.projectId), taskId: externalId(input.taskId), reason: externalText(input.reason, 200), pausedAt: externalDate(input.pausedAt) };
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseStopRequest(input: unknown, corrupt = 'external_record_invalid'): ExternalStopRequestRecord {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['stopRequestId', 'workId', 'kind', 'status', 'createdAt', 'updatedAt']);
    const record: ExternalStopRequestRecord = {
      stopRequestId: externalId(input.stopRequestId), workId: externalId(input.workId),
      status: input.status as ExternalStopRequestStatus,
      createdAt: externalDate(input.createdAt), updatedAt: externalDate(input.updatedAt),
    };
    if (input.kind !== undefined) {
      if (!['local-only', 'cloud-control', 'executor-stop'].includes(String(input.kind))) throw new Error();
      record.kind = input.kind as ExternalStopRequestRecord['kind'];
    }
    if (!STOP_REQUEST_STATUSES.includes(record.status)) throw new Error();
    return record;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
/** The user-selectable readiness is exactly the joint-test fact; no single test or combination of singles may enable it. */
function parseWorkBuddyConfig(input: unknown, corrupt = 'external_record_invalid'): WorkBuddyConfigRecord {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['configId', 'connection', 'apiOnline', 'connector', 'joint', 'jointEvidence', 'ready', 'replyCursor', 'createdAt', 'updatedAt']);
    const config: WorkBuddyConfigRecord = {
      configId: externalId(input.configId), connection: externalText(input.connection, 200),
      apiOnline: input.apiOnline as WorkBuddyTestStatus, connector: input.connector as WorkBuddyTestStatus, joint: input.joint as WorkBuddyTestStatus,
      ready: input.ready === true,
      createdAt: externalDate(input.createdAt), updatedAt: externalDate(input.updatedAt),
    };
    if (!WORKBUDDY_TEST_STATUSES.includes(config.apiOnline) || !WORKBUDDY_TEST_STATUSES.includes(config.connector) || !WORKBUDDY_TEST_STATUSES.includes(config.joint)) throw new Error();
    if (config.ready !== (config.joint === 'passed')) throw new Error();
    if (input.jointEvidence !== undefined) config.jointEvidence = externalText(input.jointEvidence, 300);
    if (input.replyCursor !== undefined) config.replyCursor = externalText(input.replyCursor, 200);
    return config;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseExecutorAttempt(input: unknown, corrupt = 'external_record_invalid'): ExecutorAttempt {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['attemptId', 'grantId', 'grantVersion', 'workId', 'revision', 'connection', 'bodyHash', 'messageId', 'submissionProcess', 'reason', 'status', 'createdAt', 'updatedAt']);
    const attempt: ExecutorAttempt = {
      attemptId: externalId(input.attemptId), grantId: externalId(input.grantId), grantVersion: externalRevision(input.grantVersion),
      workId: externalId(input.workId), revision: externalRevision(input.revision),
      connection: externalText(input.connection, 200), bodyHash: externalHash(input.bodyHash),
      status: input.status as ExecutorAttemptStatus,
      createdAt: externalDate(input.createdAt), updatedAt: externalDate(input.updatedAt),
    };
    if (!EXECUTOR_ATTEMPT_STATUSES.includes(attempt.status)) throw new Error();
    // A succeeded trigger exists only with its message-history receipt (cursor, not an identity of its own).
    if (attempt.status === 'succeeded' && typeof input.messageId !== 'string') throw new Error();
    if (input.messageId !== undefined) attempt.messageId = externalText(input.messageId, 200);
    if (input.submissionProcess !== undefined) attempt.submissionProcess = externalText(input.submissionProcess, 100);
    if (input.reason !== undefined) attempt.reason = externalText(input.reason, 300);
    return attempt;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
/**
 * Serial occupancy of one WorkBuddy connection: at most one OptraCall work may sit in a
 * triggered/claimed execution phase. Unresolved in-flight triggers (prepared/submitted/unknown),
 * an active claim, or an unclosed succeeded trigger keep the phase occupied — never released by
 * "no messages" or timeouts alone.
 */
function workBuddyExecutionPhase(state: StoredExternalState, connection: string, now: number): { workId: string; reason: 'trigger-in-flight' | 'claim-active' | 'triggered-awaiting-closure' } | null {
  for (const work of state.works) {
    if (work.status === 'cancelled') continue;
    const attempts = state.executorAttempts.filter(item => item.workId === work.workId && item.connection === connection);
    if (attempts.some(item => item.status === 'prepared' || item.status === 'submitted' || item.status === 'unknown')) return { workId: work.workId, reason: 'trigger-in-flight' };
    const activeClaim = state.claims.find(claim => claim.workId === work.workId && claim.status === 'active' && Date.parse(claim.leaseDeadline) > now);
    if (activeClaim) return { workId: work.workId, reason: 'claim-active' };
    const grant = state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion);
    if (!grant || Date.parse(grant.validUntil) <= now) continue;
    const openTriggered = attempts.some(item => item.status === 'succeeded' && !state.deliveries.some(delivery => delivery.workId === work.workId && delivery.revision === item.revision && state.reviews.some(review => review.deliveryId === delivery.deliveryId)));
    if (openTriggered) return { workId: work.workId, reason: 'triggered-awaiting-closure' };
  }
  return null;
}

/** v0.5 E05：拉取尝试/成功投影/云端事件的严格解析器。原因与状态只认固定枚举，绝不放宽。 */
function parseCloudPullAttempt(input: unknown, corrupt = 'external_record_invalid'): CloudPullAttempt {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['roundId', 'status', 'reason', 'startedAt', 'finishedAt', 'requests']);
    const attempt: CloudPullAttempt = {
      roundId: externalId(input.roundId), status: input.status as CloudPullAttemptStatus,
      startedAt: externalDate(input.startedAt), finishedAt: externalDate(input.finishedAt),
    };
    if (!CLOUD_PULL_ATTEMPT_STATUSES.includes(attempt.status)) throw new Error();
    if (input.reason !== undefined) {
      attempt.reason = input.reason as CloudPullFailureReason;
      if (!CLOUD_PULL_FAILURE_REASONS.includes(attempt.reason)) throw new Error();
    }
    if (input.requests !== undefined) {
      if (!Number.isSafeInteger(input.requests) || Number(input.requests) < 0) throw new Error();
      attempt.requests = Number(input.requests);
    }
    return attempt;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseCloudPullSnapshot(input: unknown, corrupt = 'external_record_invalid'): CloudPullSnapshot {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['workId', 'roundId', 'startedAt', 'finishedAt', 'pulledAt', 'cloudStateCommit', 'cloudTipCommit', 'trustDomain', 'cloudSeq', 'cloudAcceptedAt', 'phase', 'revision', 'claim', 'proofStatus', 'proofReason', 'deliveries', 'controlReceipts', 'counts']);
    const snapshot: CloudPullSnapshot = {
      workId: externalId(input.workId), roundId: externalId(input.roundId),
      startedAt: externalDate(input.startedAt), finishedAt: externalDate(input.finishedAt), pulledAt: externalDate(input.pulledAt),
      cloudStateCommit: externalText(input.cloudStateCommit, 64),
      cloudSeq: Number.isSafeInteger(input.cloudSeq) && Number(input.cloudSeq) >= 0 ? Number(input.cloudSeq) : (() => { throw new Error(); })(),
      cloudAcceptedAt: input.cloudAcceptedAt === null ? null : externalDate(input.cloudAcceptedAt),
      phase: externalText(input.phase, 40), revision: externalRevision(input.revision),
      claim: input.claim === null ? null : parseCloudPullSnapshotClaim(input.claim),
      proofStatus: input.proofStatus as CloudPullSnapshot['proofStatus'],
      deliveries: parseCloudPullSnapshotDeliveries(input.deliveries),
      counts: parseCloudPullCounts(input.counts),
    };
    if (!CLOUD_PULL_PROOF_STATUSES.includes(snapshot.proofStatus)) throw new Error();
    if (input.cloudTipCommit !== undefined) {
      if (typeof input.cloudTipCommit !== 'string' || !/^[a-f0-9]{40}$/.test(input.cloudTipCommit)) throw new Error();
      snapshot.cloudTipCommit = input.cloudTipCommit;
    }
    if (input.trustDomain !== undefined) snapshot.trustDomain = externalHash(input.trustDomain);
    if (input.controlReceipts !== undefined) {
      if (!Array.isArray(input.controlReceipts) || input.controlReceipts.length > 5000) throw new Error();
      snapshot.controlReceipts = input.controlReceipts.map(item => {
        if (!externalRecord(item)) throw new Error();
        externalKeys(clean(item), ['requestId', 'requestHash', 'principal', 'outcome', 'revision', 'reason']);
        if (!['accepted', 'rejected', 'late'].includes(String(item.outcome))) throw new Error();
        return { requestId: externalText(item.requestId, 200), requestHash: externalHash(item.requestHash), principal: externalText(item.principal, 300), outcome: item.outcome as 'accepted' | 'rejected' | 'late', ...(item.revision === undefined ? {} : { revision: externalRevision(item.revision) }), ...(item.reason === undefined ? {} : { reason: externalText(item.reason, 200) }) };
      });
    }
    if (input.proofReason !== undefined) snapshot.proofReason = externalText(input.proofReason, 200);
    return snapshot;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseCloudPullSnapshotClaim(input: unknown): NonNullable<CloudPullSnapshot['claim']> {
  if (!externalRecord(input)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(input, ['claimId', 'principal', 'epoch', 'leaseDeadline', 'status']);
  return { claimId: externalText(input.claimId, 200), principal: externalText(input.principal, 300), epoch: externalEpoch(input.epoch), leaseDeadline: externalDate(input.leaseDeadline), status: externalText(input.status, 40) };
}
function parseCloudPullSnapshotDeliveries(input: unknown): CloudPullSnapshot['deliveries'] {
  if (!Array.isArray(input) || input.length > 1000) throw new ExternalWorkError('external_record_invalid', 503);
  return input.map(item => {
    if (!externalRecord(item)) throw new ExternalWorkError('external_record_invalid', 503);
    externalKeys(item, ['deliveryId', 'stateCommit', 'seq', 'acceptedAt', 'commentCreatedAt', 'late', 'files']);
    return {
      deliveryId: externalText(item.deliveryId, 200), stateCommit: externalText(item.stateCommit, 64),
      seq: externalRevision(item.seq), acceptedAt: externalDate(item.acceptedAt), commentCreatedAt: externalDate(item.commentCreatedAt),
      late: item.late === true,
      files: parseCloudPullDeliveryFiles(item.files),
    };
  });
}
function parseCloudPullDeliveryFiles(input: unknown): CloudPullSnapshot['deliveries'][number]['files'] {
  if (!Array.isArray(input) || input.length > 20) throw new ExternalWorkError('external_record_invalid', 503);
  return input.map(item => {
    if (!externalRecord(item)) throw new ExternalWorkError('external_record_invalid', 503);
    externalKeys(item, ['logicalPath', 'commit', 'sha256', 'bytes']);
    if (!Number.isSafeInteger(item.bytes) || Number(item.bytes) < 0) throw new ExternalWorkError('external_record_invalid', 503);
    return { logicalPath: externalText(item.logicalPath, 300), commit: externalText(item.commit, 64), sha256: externalHash(item.sha256), bytes: Number(item.bytes) };
  });
}
function parseCloudPullCounts(input: unknown): CloudPullSnapshot['counts'] {
  if (!externalRecord(input)) throw new ExternalWorkError('external_record_invalid', 503);
  externalKeys(input, ['requests', 'comments', 'events', 'saved', 'duplicates']);
  const num = (value: unknown) => { if (!Number.isSafeInteger(value) || Number(value) < 0) throw new ExternalWorkError('external_record_invalid', 503); return Number(value); };
  return { requests: num(input.requests), comments: num(input.comments), events: num(input.events), saved: num(input.saved), duplicates: num(input.duplicates) };
}
function parseCloudPullRecord(input: unknown, corrupt = 'external_record_invalid'): CloudPullRecord {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['workId', 'lastSuccess', 'lastAttempt', 'preserve']);
    const record: CloudPullRecord = { workId: externalId(input.workId), lastAttempt: parseCloudPullAttempt(input.lastAttempt, corrupt) };
    if (input.lastSuccess !== undefined) record.lastSuccess = parseCloudPullSnapshot(input.lastSuccess, corrupt);
    if (input.preserve !== undefined) record.preserve = parseCloudPreserveReport(input.preserve, corrupt);
    return record;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseCloudPreserveReport(input: unknown, corrupt = 'external_record_invalid'): CloudPreserveReport {
  try {
    if (!externalRecord(input) || !Array.isArray(input.processed) || input.processed.length > 1000) throw new Error();
    externalKeys(input, ['processed', 'skipped']);
    if (input.skipped !== undefined && input.skipped !== 'unproven' && input.skipped !== 'no-deliveries') throw new Error();
    return {
      processed: input.processed.map(item => {
        if (!externalRecord(item)) throw new Error();
        externalKeys(item, ['deliveryId', 'preservation', 'reason', 'files', 'bytes']);
        if (!['preserved', 'failed', 'unknown', 'link-only'].includes(String(item.preservation))) throw new Error();
        if (!Number.isSafeInteger(item.files) || Number(item.files) < 0 || !Number.isSafeInteger(item.bytes) || Number(item.bytes) < 0) throw new Error();
        return {
          deliveryId: externalText(item.deliveryId, 200), preservation: item.preservation as CloudPreserveReportEntry['preservation'],
          ...(item.reason === undefined ? {} : { reason: externalText(item.reason, 200) }), files: Number(item.files), bytes: Number(item.bytes),
        };
      }),
      ...(input.skipped === undefined ? {} : { skipped: input.skipped }),
    };
  } catch { throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}
function parseCloudPullEvent(input: unknown, corrupt = 'external_record_invalid'): CloudPullEvent {
  try {
    if (!externalRecord(input)) throw new Error();
    externalKeys(clean(input), ['workId', 'commentId', 'seq', 'requestHash', 'action', 'outcome', 'reason', 'acceptedAt', 'pulledAt', 'roundId']);
    const event: CloudPullEvent = {
      workId: externalId(input.workId),
      commentId: Number.isSafeInteger(input.commentId) && Number(input.commentId) >= 0 ? Number(input.commentId) : (() => { throw new Error(); })(),
      seq: externalRevision(input.seq),
      acceptedAt: externalDate(input.acceptedAt), pulledAt: externalDate(input.pulledAt), roundId: externalId(input.roundId),
    };
    if (input.requestHash !== undefined) event.requestHash = externalHash(input.requestHash);
    if (input.action !== undefined) event.action = externalText(input.action, 40);
    if (input.outcome !== undefined) event.outcome = externalText(input.outcome, 40);
    if (input.reason !== undefined) event.reason = externalText(input.reason, 200);
    return event;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError(corrupt, corrupt === 'external_store_corrupt' ? 503 : 400); }
}

function parseState(input: unknown): StoredExternalState {  const corrupt = (message = 'external_store_corrupt'): ExternalWorkError => new ExternalWorkError(message, 503);
  try {
    if (!externalRecord(input) || (input.schema !== 1 && input.schema !== 2) || !Number.isSafeInteger(input.version) || Number(input.version) < 0) throw corrupt();
    externalKeys(input, ['schema', 'version', 'grants', 'works', 'claims', 'publications', 'deliveries', 'reviews', 'inboxEvents', 'resumeReceipts', 'internalChoices', 'resumePauses', 'stopRequests', 'workbuddyConfigs', 'executorAttempts', 'cloudPulls', 'cloudEvents', 'cloudHeads']);
    // S4b/S5/E05 optional keys: ledgers written before them stay readable (missing → empty).
    const lists = ['grants', 'works', 'claims', 'publications', 'deliveries', 'reviews', 'inboxEvents', 'resumeReceipts', 'internalChoices', 'resumePauses', 'stopRequests', 'workbuddyConfigs', 'executorAttempts', 'cloudPulls', 'cloudEvents', 'cloudHeads'] as const;
    for (const key of lists) { const raw = input[key] ?? []; if (!Array.isArray(raw) || (raw as unknown[]).length > MAX_RECORDS) throw corrupt(); }
    const total = lists.reduce((sum, key) => sum + ((input[key] ?? []) as unknown[]).length, 0);
    if (total > MAX_RECORDS) throw corrupt('external_store_full');
    const state: StoredExternalState = { schema: input.schema, version: Number(input.version), grants: [], works: [], claims: [], publications: [], deliveries: [], reviews: [], inboxEvents: [], resumeReceipts: [], internalChoices: [], resumePauses: [], stopRequests: [], workbuddyConfigs: [], executorAttempts: [], cloudPulls: [], cloudEvents: [], cloudHeads: [] };
    state.workbuddyConfigs = ((input.workbuddyConfigs ?? []) as unknown[]).map(item => parseWorkBuddyConfig(item, 'external_store_corrupt'));
    state.executorAttempts = ((input.executorAttempts ?? []) as unknown[]).map(item => parseExecutorAttempt(item, 'external_store_corrupt'));
    state.grants = (input.grants as unknown[]).map(item => parseGrant(item, 'external_store_corrupt'));
    state.works = (input.works as unknown[]).map(item => parseWork(item, 'external_store_corrupt'));
    state.claims = (input.claims as unknown[]).map(item => parseClaim(item, 'external_store_corrupt'));
    state.publications = (input.publications as unknown[]).map(item => parsePublication(item, 'external_store_corrupt'));
    state.deliveries = (input.deliveries as unknown[]).map(item => parseDelivery(item, 'external_store_corrupt'));
    state.reviews = (input.reviews as unknown[]).map(item => parseReview(item, 'external_store_corrupt'));
    state.inboxEvents = (input.inboxEvents as unknown[]).map(item => parseInboxEvent(item, 'external_store_corrupt'));
    state.resumeReceipts = (input.resumeReceipts as unknown[]).map(item => parseResumeReceipt(item, 'external_store_corrupt'));
    state.internalChoices = (input.internalChoices as unknown[]).map(item => parseInternalChoice(item, 'external_store_corrupt'));
    state.resumePauses = ((input.resumePauses ?? []) as unknown[]).map(item => parseResumePause(item, 'external_store_corrupt'));
    state.stopRequests = ((input.stopRequests ?? []) as unknown[]).map(item => parseStopRequest(item, 'external_store_corrupt'));
    state.cloudPulls = ((input.cloudPulls ?? []) as unknown[]).map(item => parseCloudPullRecord(item, 'external_store_corrupt'));
    state.cloudEvents = ((input.cloudEvents ?? []) as unknown[]).map(item => parseCloudPullEvent(item, 'external_store_corrupt'));
    state.cloudHeads = ((input.cloudHeads ?? []) as unknown[]).map(value => {
      if (!externalRecord(value)) throw new ExternalWorkError('external_store_corrupt', 503);
      externalKeys(value, ['trustDomain', 'commit', 'updatedAt']);
      if (typeof value.commit !== 'string' || !/^[a-f0-9]{40}$/.test(value.commit)) throw new ExternalWorkError('external_store_corrupt', 503);
      return { trustDomain: externalHash(value.trustDomain), commit: value.commit, updatedAt: externalDate(value.updatedAt) };
    });

    const unique = <T, K>(items: T[], key: (item: T) => K, message = 'external_store_corrupt') => {
      const seen = new Set<K>();
      for (const item of items) { const identity = key(item); if (seen.has(identity)) throw corrupt(message); seen.add(identity); }
    };
    unique(state.grants, item => item.grantId);
    unique(state.works, item => item.workId);
    unique(state.claims, item => item.claimId);
    unique(state.publications, item => item.operationId);
    unique(state.deliveries, item => item.deliveryId);
    unique(state.deliveries, item => item.idempotencyKey);
    unique(state.reviews, item => item.reviewId);
    unique(state.inboxEvents, item => item.eventKey);
    unique(state.resumeReceipts, item => item.requestId);
    unique(state.internalChoices, item => `${item.projectId}\u0000${item.taskId}`);
    unique(state.resumePauses, item => `${item.projectId}\u0000${item.taskId}`);
    unique(state.cloudHeads, item => item.trustDomain);
    unique(state.stopRequests, item => item.stopRequestId);
    const grants = new Map(state.grants.map(item => [item.grantId, item]));
    const works = new Map(state.works.map(item => [item.workId, item]));
    const claims = new Map(state.claims.map(item => [item.claimId, item]));
    const deliveries = new Map(state.deliveries.map(item => [item.deliveryId, item]));
    const grantOf = (work: ExternalWork) => {
      const grant = grants.get(work.grantId);
      if (!grant || grant.grantVersion !== work.grantVersion || grant.projectId !== work.projectId || grant.taskId !== work.taskId) throw corrupt();
      return grant;
    };
    for (const work of state.works) grantOf(work);
    for (const claim of state.claims) {
      const work = works.get(claim.workId);
      if (!work || claim.revision > work.revision) throw corrupt();
    }
    for (const publication of state.publications) {
      const work = works.get(publication.workId);
      if (!work || publication.revision > work.revision) throw corrupt();
    }
    for (const delivery of state.deliveries) {
      const work = works.get(delivery.workId);
      if (!work) throw corrupt();
      // v0.5 E06/E07（schema 2 加法）：云端保全交付（携带 cloud 坐标）引用的是云端可信 claimId，
      // 云端是 claim 的唯一权威、本地绝不伪造 claim 记录，故豁免本地 claim 存在性核对；仍要求 work 存在
      // 且 revision 不超前。旧交付（无 cloud）保持原有本地 claim 绑定不变式。
      if (delivery.cloud !== undefined) { if (delivery.revision > work.revision) throw corrupt(); continue; }
      const claim = claims.get(delivery.claimId);
      if (!claim || claim.workId !== delivery.workId || claim.revision !== delivery.revision) throw corrupt();
    }
    for (const review of state.reviews) {
      const delivery = deliveries.get(review.deliveryId);
      if (!delivery || delivery.workId !== review.workId || delivery.manifestHash !== review.deliveryHash) throw corrupt();
    }
    for (const event of state.inboxEvents) {
      if (event.workId !== undefined && !works.has(event.workId)) throw corrupt();
      if (event.deliveryId !== undefined && !deliveries.has(event.deliveryId)) throw corrupt();
    }
    for (const receipt of state.resumeReceipts) {
      const work = works.get(receipt.workId), delivery = deliveries.get(receipt.deliveryId);
      if (!work || !delivery || delivery.workId !== receipt.workId) throw corrupt();
    }
    for (const stopRequest of state.stopRequests) {
      if (!works.has(stopRequest.workId)) throw corrupt();
    }
    // v0.5 E05：云端投影记录/事件必须挂在真实 work 上；每 workId 一条投影；事件按 (workId, commentId, requestHash) 唯一。
    unique(state.cloudPulls, item => item.workId);
    unique(state.cloudEvents, item => `${item.workId}\u0000${item.commentId}\u0000${item.requestHash ?? item.seq}`);
    for (const pull of state.cloudPulls) {
      if (!works.has(pull.workId)) throw corrupt();
      if (pull.lastSuccess && pull.lastSuccess.workId !== pull.workId) throw corrupt();
    }
    for (const event of state.cloudEvents) {
      if (!works.has(event.workId)) throw corrupt();
    }
    unique(state.workbuddyConfigs, item => item.configId);
    unique(state.workbuddyConfigs, item => item.connection);
    unique(state.executorAttempts, item => item.attemptId);
    const openTriggers = new Set<string>();
    for (const attempt of state.executorAttempts) {
      const work = works.get(attempt.workId);
      if (!work || attempt.revision > work.revision) throw corrupt();
      if (attempt.grantId !== work.grantId || attempt.grantVersion !== work.grantVersion) throw corrupt();
      if (attempt.status !== 'rejected') {
        const key = `${attempt.workId}\u0000${attempt.revision}`;
        if (openTriggers.has(key)) throw corrupt();
        openTriggers.add(key);
      }
    }
    return state;
  } catch (error) { if (error instanceof ExternalWorkError && error.code !== 'external_record_invalid') throw error; throw new ExternalWorkError('external_store_corrupt', 503); }
}

/** v0.5 E06/E07：云端可信交付的本地保全落账输入（recordDelivery 携带 cloud 时走此分支）。 */
export type RecordCloudDeliveryInput = {
  /** 云端 deliveryId：v2 的交付身份锚（执行者/ACK/delivery-read/续接共用），不是本地二次生成的 UUID。 */
  deliveryId?: string;
  workId: string; revision: number; claimId: string; idempotencyKey: string; manifestHash: string;
  preservation: 'preserved' | 'failed' | 'unknown' | 'link-only';
  storage?: ExternalDeliveryRef['storage']; links?: ExternalDeliveryRef['links']; preservationReason?: string;
  assetsUsed?: ExternalDeliveryRef['assetsUsed']; facts?: ExternalDeliveryFacts; late?: boolean;
  createdAt?: string; pulledAt?: string; body?: ExternalDeliveryRef['body']; cloud: ExternalDeliveryRef['cloud'];
};

/**
 * One private atomic ledger keeps external-work business records apart from
 * native task results. Every mutation goes through a file lock plus an
 * expected-version CAS, so concurrent writers and restarts cannot produce
 * half records or silently revive uncertain external actions.
 */
export class ExternalWorkStore {
  readonly dataRoot: string;
  readonly root: string;
  readonly file: string;
  readonly lockPath: string;
  #ready = false;
  readonly #now: () => number;
  readonly #instance: string;
  constructor(options: { dataRoot: string; now?: () => number; instance?: string }) {
    this.#now = options.now ?? (() => Date.now());
    // Process identity for startup normalization; injectable so tests can
    // simulate a genuine restart without spawning a second process.
    this.#instance = options.instance ?? PROCESS_INSTANCE;
    this.dataRoot = path.resolve(options.dataRoot); this.root = path.join(this.dataRoot, 'external-work'); this.file = path.join(this.root, 'ledger.json'); this.lockPath = path.join(this.root, '.store.lock');
  }
  #stamp(): string { return new Date(this.#now()).toISOString(); }
  async #directory(directory: string): Promise<void> {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const stat = await lstat(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new ExternalWorkError('external_store_unsafe', 503);
    await chmod(directory, 0o700);
  }
  async init(): Promise<void> {
    await this.#directory(this.dataRoot); await this.#directory(this.root);
    await this.#locked(async () => {
      const existed = await this.#exists();
      const state = await this.#load(true);
      let changed = !existed;
      for (const publication of state.publications) {
        // An interrupted submission can have taken effect; startup never retries it.
        if (publication.status === 'submitted' && publication.submissionProcess !== this.#instance) { publication.status = 'unknown'; publication.updatedAt = this.#stamp(); changed = true; }
      }
      for (const attempt of state.executorAttempts) {
        // Same rule for WorkBuddy trigger attempts: a foreign submitted receipt is uncertain.
        if (attempt.status === 'submitted' && attempt.submissionProcess !== this.#instance) { attempt.status = 'unknown'; attempt.updatedAt = this.#stamp(); changed = true; }
      }
      for (const claim of state.claims) {
        if (claim.status === 'active' && Date.parse(claim.leaseDeadline) <= this.#now()) { claim.status = 'expired'; claim.reason = 'lease_expired'; claim.updatedAt = this.#stamp(); changed = true; }
      }
      if (changed) await this.#save(state);
      else await chmod(this.file, 0o600);
    });
    this.#ready = true;
  }
  async #exists(): Promise<boolean> { try { await lstat(this.file); return true; } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false; throw new ExternalWorkError('external_store_unsafe', 503); } }
  #assertReady(): void { if (!this.#ready) throw new ExternalWorkError('external_store_not_initialized', 503); }
  async #regular(file: string, allowMissing = false): Promise<void> {
    try { const entry = await lstat(file); if (!entry.isFile() || entry.isSymbolicLink() || entry.nlink !== 1) throw new ExternalWorkError('external_store_unsafe', 503); }
    catch (error) { if (allowMissing && (error as NodeJS.ErrnoException).code === 'ENOENT') return; if (error instanceof ExternalWorkError) throw error; throw new ExternalWorkError('external_store_unsafe', 503); }
  }
  async #load(allowMissing = false): Promise<StoredExternalState> {
    for (const directory of [this.dataRoot, this.root]) { const entry = await lstat(directory); if (!entry.isDirectory() || entry.isSymbolicLink()) throw new ExternalWorkError('external_store_unsafe', 503); }
    for (let attempt = 0; attempt < 8; attempt++) {
      let handle;
      try {
        handle = await open(this.file, constants.O_RDONLY | constants.O_NOFOLLOW);
        const entry = await handle.stat();
        // The original writer atomically renames a complete replacement. If
        // that happens after open, the old handle has no links. Reopen the
        // current file within this one read; never accept a hard link, relax
        // path checks, or reinterpret malformed bytes as a retryable race.
        if (entry.isFile() && entry.nlink === 0) continue;
        if (!entry.isFile() || entry.nlink !== 1 || entry.size > MAX_FILE_BYTES) throw new Error();
        const bytes = await handle.readFile();
        if (bytes.byteLength > MAX_FILE_BYTES) throw new Error();
        return parseState(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
      } catch (error) {
        if (allowMissing && (error as NodeJS.ErrnoException).code === 'ENOENT') return emptyState();
        throw error instanceof ExternalWorkError ? error : new ExternalWorkError('external_store_corrupt', 503);
      } finally { await handle?.close(); }
    }
    throw new ExternalWorkError('external_store_busy', 409);
  }
  async #save(state: StoredExternalState, assertCurrent?: () => Promise<void>): Promise<void> {
    const bytes = Buffer.from(JSON.stringify(state) + '\n');
    if (bytes.length > MAX_FILE_BYTES) throw new ExternalWorkError('external_store_full', 413);
    const temporary = path.join(this.root, `.ledger-${randomUUID()}.tmp`);
    let handle;
    try {
      await this.#regular(this.file, true);
      handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      await handle.chmod(0o600); await handle.writeFile(bytes); await handle.sync(); await handle.close(); handle = undefined;
      await assertCurrent?.();
      await rename(temporary, this.file);
      const directory = await open(this.root, constants.O_RDONLY | constants.O_NOFOLLOW);
      try { await directory.sync(); } finally { await directory.close(); }
    } catch (error) { if (error instanceof ExternalWorkError) throw error; throw new ExternalWorkError('external_store_write_failed', 503); }
    finally { await handle?.close(); await unlink(temporary).catch(() => {}); }
  }
  async #locked<T>(operation: () => Promise<T>): Promise<T> {
    const deadline = Date.now() + 5000;
    let handle;
    while (!handle) {
      try { handle = await open(this.lockPath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new ExternalWorkError('external_store_unsafe', 503);
        // A holder that releases between our EEXIST and this check is not an
        // integrity problem; the next O_EXCL attempt re-creates the lock.
        await this.#regular(this.lockPath, true);
        if (Date.now() >= deadline) throw new ExternalWorkError('external_store_busy', 409);
        await new Promise(resolve => setTimeout(resolve, 10 + Math.floor(Math.random() * 15)));
      }
    }
    const own = await handle.stat();
    try { await handle.writeFile(JSON.stringify({ process: PROCESS_INSTANCE, createdAt: new Date().toISOString() })); return await operation(); }
    finally {
      await handle.close();
      try { const current = await lstat(this.lockPath); if (current.ino === own.ino && current.dev === own.dev && current.isFile() && current.nlink === 1) await unlink(this.lockPath); }
      catch { /* A changed lock is never removed on another writer's behalf. */ }
    }
  }
  /** Exclusive read-modify-write with an expected-version guard; callers mutate the loaded state in place. */
  async mutate<T>(operation: (state: StoredExternalState) => T | Promise<T>, expectedVersion?: number, assertCurrent?: () => Promise<void>): Promise<T> {
    this.#assertReady();
    return this.#locked(async () => {
      const state = await this.#load();
      if (expectedVersion !== undefined && (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0 || expectedVersion !== state.version)) throw new ExternalWorkError('external_store_conflict', 409);
      await assertCurrent?.();
      const value = await operation(state);
      state.version++; await this.#save(state, assertCurrent);
      return structuredClone(value);
    });
  }
  async #change<T>(operation: (state: StoredExternalState) => T | Promise<T>, assertCurrent?: () => Promise<void>): Promise<T> {
    // Internal mutations always apply to the newest committed state; the
    // expectedVersion CAS remains available to callers that need it.
    return this.mutate(operation, undefined, assertCurrent);
  }
  #capacity(state: StoredExternalState, add = 1): void {
    const total = state.grants.length + state.works.length + state.claims.length + state.publications.length + state.deliveries.length + state.reviews.length + state.inboxEvents.length + state.resumeReceipts.length + state.internalChoices.length + state.resumePauses.length + state.stopRequests.length + state.workbuddyConfigs.length + state.executorAttempts.length + state.cloudPulls.length + state.cloudEvents.length + state.cloudHeads.length;
    if (total + add > MAX_RECORDS) throw new ExternalWorkError('external_store_full', 413);
  }
  async version(): Promise<number> { this.#assertReady(); return (await this.#load()).version; }

  async getGrant(grantId: string): Promise<WorkGrant | null> { this.#assertReady(); const grant = (await this.#load()).grants.find(item => item.grantId === externalId(grantId)); return grant ? structuredClone(grant) : null; }
  async listGrants(options: { projectId?: string; taskId?: string } = {}): Promise<WorkGrant[]> {
    this.#assertReady();
    const projectId = options.projectId === undefined ? undefined : externalId(options.projectId);
    const taskId = options.taskId === undefined ? undefined : externalId(options.taskId);
    return structuredClone((await this.#load()).grants.filter(grant => (projectId === undefined || grant.projectId === projectId) && (taskId === undefined || grant.taskId === taskId)));
  }
  async getWork(workId: string): Promise<ExternalWork | null> { this.#assertReady(); const work = (await this.#load()).works.find(item => item.workId === externalId(workId)); return work ? structuredClone(work) : null; }
  async listWorks(options: { projectId?: string; taskId?: string } = {}): Promise<ExternalWork[]> {
    this.#assertReady();
    const projectId = options.projectId === undefined ? undefined : externalId(options.projectId);
    const taskId = options.taskId === undefined ? undefined : externalId(options.taskId);
    return structuredClone((await this.#load()).works.filter(work => (projectId === undefined || work.projectId === projectId) && (taskId === undefined || work.taskId === taskId)));
  }
  async getClaim(claimId: string): Promise<Claim | null> { this.#assertReady(); const claim = (await this.#load()).claims.find(item => item.claimId === externalId(claimId)); return claim ? structuredClone(claim) : null; }
  async listClaims(workId: string): Promise<Claim[]> { this.#assertReady(); return structuredClone((await this.#load()).claims.filter(claim => claim.workId === externalId(workId))); }
  async getPublication(operationId: string): Promise<PublicationAttempt | null> { this.#assertReady(); const publication = (await this.#load()).publications.find(item => item.operationId === externalId(operationId)); return publication ? structuredClone(publication) : null; }
  async listPublications(workId: string, revision?: number): Promise<PublicationAttempt[]> {
    this.#assertReady();
    const target = externalId(workId);
    return structuredClone((await this.#load()).publications.filter(publication => publication.workId === target && (revision === undefined || publication.revision === externalRevision(revision))));
  }
  async getDelivery(deliveryId: string): Promise<ExternalDeliveryRef | null> { this.#assertReady(); const delivery = (await this.#load()).deliveries.find(item => item.deliveryId === externalId(deliveryId)); return delivery ? structuredClone(delivery) : null; }
  async listDeliveries(workId: string): Promise<ExternalDeliveryRef[]> { this.#assertReady(); return structuredClone((await this.#load()).deliveries.filter(delivery => delivery.workId === externalId(workId))); }
  async listReviews(workId: string): Promise<ReviewDecision[]> { this.#assertReady(); return structuredClone((await this.#load()).reviews.filter(review => review.workId === externalId(workId))); }
  async listInboxEvents(projectId: string, taskId: string): Promise<InboxEvent[]> { this.#assertReady(); const owner = { projectId: externalId(projectId), taskId: externalId(taskId) }; return structuredClone((await this.#load()).inboxEvents.filter(event => event.projectId === owner.projectId && event.taskId === owner.taskId)); }
  async listResumeReceipts(projectId: string, taskId: string): Promise<ResumeReceipt[]> { this.#assertReady(); const owner = { projectId: externalId(projectId), taskId: externalId(taskId) }; return structuredClone((await this.#load()).resumeReceipts.filter(receipt => receipt.projectId === owner.projectId && receipt.taskId === owner.taskId)); }
  async getInternalChoice(projectId: string, taskId: string): Promise<InternalChoice | null> {
    this.#assertReady();
    const owner = { projectId: externalId(projectId), taskId: externalId(taskId) };
    return structuredClone((await this.#load()).internalChoices.find(item => item.projectId === owner.projectId && item.taskId === owner.taskId) ?? null);
  }
  async listInternalChoices(): Promise<InternalChoice[]> { this.#assertReady(); return structuredClone((await this.#load()).internalChoices); }

  /** Persist the initial grant together with its revision-1 work atomically. */
  async createGrantWithWork(grantInput: WorkGrant, workInput: ExternalWork, expectedVersion?: number): Promise<{ grant: WorkGrant; work: ExternalWork }> {
    const grant = parseGrant(grantInput, 'external_grant_invalid');
    const work = parseWork(workInput, 'external_work_invalid');
    grant.createdAt = this.#stamp();
    work.createdAt = this.#stamp(); work.updatedAt = this.#stamp();
    if (work.revision !== 1) throw new ExternalWorkError('external_work_invalid', 400);
    if (work.grantId !== grant.grantId || work.grantVersion !== grant.grantVersion || work.projectId !== grant.projectId || work.taskId !== grant.taskId) throw new ExternalWorkError('external_work_invalid', 400);
    return this.mutate(state => {
      if (state.grants.some(item => item.grantId === grant.grantId) || state.works.some(item => item.workId === work.workId)) throw new ExternalWorkError('external_record_conflict', 409);
      this.#capacity(state, 2);
      if (grant.protocol === 'optracall-work/v2') state.schema = 2;
      state.grants.push(grant); state.works.push(work);
      return { grant: structuredClone(grant), work: structuredClone(work) };
    }, expectedVersion);
  }
  /** Durable "this task proceeds internally" intent; one record per task, zero external records. */
  async recordInternalChoice(input: { projectId: string; taskId: string }): Promise<InternalChoice> {
    const choice: InternalChoice = { projectId: externalId(input.projectId), taskId: externalId(input.taskId), mode: 'internal', decidedAt: this.#stamp() };
    return this.#change(state => {
      const existing = state.internalChoices.find(item => item.projectId === choice.projectId && item.taskId === choice.taskId);
      if (existing) { existing.decidedAt = choice.decidedAt; return structuredClone(existing); }
      this.#capacity(state);
      state.internalChoices.push(choice);
      return structuredClone(choice);
    });
  }
  /** Host-side work cancellation: zero external action, active claims lose validity, facts stay. */
  async cancelWork(workId: string, reason: string): Promise<ExternalWork> {
    const target = externalId(workId), why = externalText(reason, 500);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === target);
      if (!work) throw new ExternalWorkError('external_work_not_found', 404);
      if (work.status === 'cancelled') return structuredClone(work);
      work.status = 'cancelled'; work.updatedAt = this.#stamp();
      for (const claim of state.claims) {
        if (claim.workId === target && claim.status === 'active') { claim.status = 'revoked'; claim.reason = why; claim.updatedAt = this.#stamp(); }
      }
      return structuredClone(work);
    });
  }
  /** Cancel a never-submitted authorization in the same transaction as the
   * publication guard. A concurrent publisher either owns submitted or loses. */
  async cancelUnpublishedV2(workId: string, reason: string): Promise<ExternalWork | null> {
    const target = externalId(workId), why = externalText(reason, 500);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === target);
      const grant = work ? state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion) : undefined;
      if (!work || grant?.protocol !== 'optracall-work/v2') throw new ExternalWorkError('external_work_not_found', 404);
      const publications = state.publications.filter(item => item.workId === target);
      if (publications.some(item => ['submitted', 'unknown', 'succeeded'].includes(item.status))) return null;
      for (const item of publications) if (item.status === 'prepared') { item.status = 'rejected'; item.updatedAt = this.#stamp(); }
      work.status = 'cancelled'; work.updatedAt = this.#stamp();
      for (const claim of state.claims) if (claim.workId === target && claim.status === 'active') { claim.status = 'revoked'; claim.reason = why; claim.updatedAt = this.#stamp(); }
      return structuredClone(work);
    });
  }
  /** Reserve the unique per-(work, revision, action, control request) identity. */
  async recordPublication(input: { workId: string; revision: number; action: ExternalPublicationAction; bodyHash: string; control?: PublicationAttempt['control'] }): Promise<PublicationAttempt> {
    const request = { workId: externalId(input.workId), revision: externalRevision(input.revision), action: input.action as ExternalPublicationAction, bodyHash: externalHash(input.bodyHash), ...(input.control === undefined ? {} : { control: parsePublicationControl(input.control) }) };
    if (request.control && request.action !== 'issue-comment') throw new ExternalWorkError('external_publication_invalid', 400);
    if (!PUBLICATION_ACTIONS.includes(request.action)) throw new ExternalWorkError('external_publication_invalid', 400);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === request.workId);
      if (!work) throw new ExternalWorkError('external_work_not_found', 404);
      if (work.status === 'cancelled') throw new ExternalWorkError('external_work_cancelled', 409);
      if (request.revision > work.revision) throw new ExternalWorkError('external_publication_invalid', 400);
      const existing = state.publications.find(item => item.workId === request.workId && item.revision === request.revision && item.action === request.action && item.control?.requestId === request.control?.requestId);
      if (existing) {
        if (existing.bodyHash !== request.bodyHash) throw new ExternalWorkError('external_publication_conflict', 409);
        return structuredClone(existing);
      }
      // 返工 S06：新的发布预留是外部写入的前置账，须在当前有效授权窗口内（终态收据回看不受影响）。
      const grant = state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion);
      const now = this.#now();
      if (!grant || (!request.control || request.control.kind === 'supplement') && !(Date.parse(grant.validFrom) <= now && now < Date.parse(grant.validUntil))) throw new ExternalWorkError('external_grant_not_valid', 409);
      this.#capacity(state);
      const attempt: PublicationAttempt = { operationId: randomUUID(), ...request, status: 'prepared', createdAt: this.#stamp(), updatedAt: this.#stamp() };
      state.publications.push(attempt);
      return structuredClone(attempt);
    });
  }
  async transitionPublication(operationId: string, status: ExternalPublicationStatus, options: { expectedStatus?: ExternalPublicationStatus; reconciled?: boolean; resultRef?: { serviceRef?: string; repositoryId?: string; issueId?: string } } = {}): Promise<PublicationAttempt> {
    const target = externalId(operationId);
    if (!PUBLICATION_STATUSES.includes(status)) throw new ExternalWorkError('external_publication_invalid', 400);
    return this.#change(state => {
      const attempt = state.publications.find(item => item.operationId === target);
      if (!attempt) throw new ExternalWorkError('external_publication_not_found', 404);
      if (options.expectedStatus !== undefined && attempt.status !== options.expectedStatus) throw new ExternalWorkError('external_publication_conflict', 409);
      const allowed: Record<ExternalPublicationStatus, ExternalPublicationStatus[]> = { prepared: ['submitted', 'rejected'], submitted: ['succeeded', 'rejected', 'unknown'], unknown: options.reconciled === true ? ['succeeded', 'rejected'] : [], succeeded: [], rejected: [] };
      if (!allowed[attempt.status].includes(status)) throw new ExternalWorkError('external_publication_transition_forbidden', 409);
      if (status === 'submitted') {
        // 返工 S06（AB05/AB14, spec §7）：submitted 是出站调用的原子前置——新外部写入必须
        // 处于当前有效授权窗口（服务端注入时钟）；终态收据与 UNKNOWN 核定回看不受影响。
        const work = state.works.find(item => item.workId === attempt.workId);
        if (work?.status === 'cancelled') throw new ExternalWorkError('external_work_cancelled', 409);
        const grant = work ? state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion) : undefined;
        const moment = this.#now();
        if (!work || !grant || (!attempt.control || attempt.control.kind === 'supplement') && !(Date.parse(grant.validFrom) <= moment && moment < Date.parse(grant.validUntil))) throw new ExternalWorkError('external_grant_not_valid', 409);
        attempt.submissionProcess = this.#instance;
      }
      if (status === 'succeeded') {
        if (!options.resultRef?.repositoryId) throw new ExternalWorkError('external_publication_result_required', 400);
        if (options.resultRef.serviceRef !== undefined) attempt.serviceRef = externalText(options.resultRef.serviceRef, 300);
        attempt.repositoryId = externalText(options.resultRef.repositoryId, 300);
        if (options.resultRef.issueId !== undefined) attempt.issueId = externalText(options.resultRef.issueId, 200);
      }
      attempt.status = status; attempt.updatedAt = this.#stamp();
      return structuredClone(attempt);
    });
  }
  /**
   * Atomic single-claim ledger: one active claim per (work, revision). The
   * same principal repeating its request receives the original receipt;
   * competitors receive a conflict. Leases are capped by grant validity.
   */
  async recordClaim(input: { workId: string; revision: number; principal: string; leaseDeadline: string }): Promise<{ claim: Claim; idempotent: boolean }> {
    const request = { workId: externalId(input.workId), revision: externalRevision(input.revision), principal: externalText(input.principal, 300) };
    const requestedDeadline = externalDate(input.leaseDeadline);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === request.workId);
      if (!work) throw new ExternalWorkError('external_work_not_found', 404);
      if (work.status === 'cancelled') throw new ExternalWorkError('external_work_cancelled', 409);
      if (request.revision > work.revision) throw new ExternalWorkError('external_claim_not_permitted', 403);
      const published = state.publications.some(item => item.workId === request.workId && item.revision === request.revision && item.status === 'succeeded');
      if (!published) throw new ExternalWorkError('external_claim_not_permitted', 403);
      // spec §6：已接受（准确 revision 存在 accepted ReviewDecision）不能直接重新领取；
      // 补充晋升的新 revision 才有新的有效领取资格（§8）。幂等重放在下方先行返回原收据。
      const acceptedRevision = state.reviews.some(review => review.workId === request.workId && review.decision === 'accepted'
        && state.deliveries.some(delivery => delivery.deliveryId === review.deliveryId && delivery.revision === request.revision));
      const grant = state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion);
      if (!grant || Date.parse(grant.validUntil) <= this.#now()) throw new ExternalWorkError('external_grant_not_valid', 409);
      if (!grant.allowedExecutors.includes(request.principal)) throw new ExternalWorkError('external_claim_not_permitted', 403);
      if (Date.parse(requestedDeadline) <= this.#now()) throw new ExternalWorkError('external_claim_lease_invalid', 400);
      const active = state.claims.find(item => item.workId === request.workId && item.revision === request.revision && item.status === 'active');
      if (active) {
        if (active.principal !== request.principal) throw new ExternalWorkError('external_claim_conflict', 409);
        return { claim: structuredClone(active), idempotent: true };
      }
      if (acceptedRevision) throw new ExternalWorkError('external_work_accepted_review', 409);
      this.#capacity(state);
      const epoch = state.claims.filter(item => item.workId === request.workId && item.revision === request.revision).reduce((max, item) => Math.max(max, item.epoch), 0) + 1;
      const claim: Claim = { claimId: randomUUID(), workId: request.workId, revision: request.revision, principal: request.principal, epoch, leaseDeadline: Date.parse(grant.validUntil) < Date.parse(requestedDeadline) ? grant.validUntil : requestedDeadline, status: 'active', createdAt: this.#stamp(), updatedAt: this.#stamp() };
      state.claims.push(claim);
      return { claim: structuredClone(claim), idempotent: false };
    });
  }
  #claimForMutation(state: StoredExternalState, input: { workId: string; revision: number; claimId: string; epoch: number }): Claim {
    const claim = state.claims.find(item => item.claimId === externalId(input.claimId));
    if (!claim || claim.workId !== externalId(input.workId) || claim.revision !== externalRevision(input.revision)) throw new ExternalWorkError('external_claim_not_found', 404);
    if (claim.epoch !== externalEpoch(input.epoch)) throw new ExternalWorkError('external_claim_epoch_conflict', 409);
    if (claim.status !== 'active') throw new ExternalWorkError('external_claim_conflict', 409);
    return claim;
  }
  /**
   * Persist the expiry fact before reporting it, so a late release/renewal
   * leaves a durable expired record instead of discarding the fact with the
   * failed mutation. Only the matching epoch can trigger this normalization.
   * Public for the delivery paths that discover a lapsed lease at commit time.
   */
  async expireClaimIfLapsed(input: { workId: string; revision: number; claimId: string; epoch: number }): Promise<boolean> {
    return this.#change(state => {
      const claim = state.claims.find(item => item.claimId === externalId(input.claimId) && item.workId === externalId(input.workId) && item.revision === externalRevision(input.revision));
      if (!claim || claim.epoch !== externalEpoch(input.epoch)) return false;
      if (claim.status === 'active' && Date.parse(claim.leaseDeadline) <= this.#now()) {
        claim.status = 'expired'; claim.reason = 'lease_expired'; claim.updatedAt = this.#stamp();
        return true;
      }
      return false;
    });
  }
  async renewClaim(input: { workId: string; revision: number; claimId: string; epoch: number; leaseDeadline: string }): Promise<Claim> {
    const requestedDeadline = externalDate(input.leaseDeadline);
    if (await this.expireClaimIfLapsed(input)) throw new ExternalWorkError('external_claim_expired', 409);
    return this.#change(state => {
      const claim = this.#claimForMutation(state, input);
      const work = state.works.find(item => item.workId === claim.workId)!;
      const grant = state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion);
      if (!grant || Date.parse(grant.validUntil) <= this.#now()) throw new ExternalWorkError('external_grant_not_valid', 409);
      if (Date.parse(requestedDeadline) <= this.#now()) throw new ExternalWorkError('external_claim_lease_invalid', 400);
      claim.leaseDeadline = Date.parse(grant.validUntil) < Date.parse(requestedDeadline) ? grant.validUntil : requestedDeadline;
      claim.updatedAt = this.#stamp();
      return structuredClone(claim);
    });
  }
  async releaseClaim(input: { workId: string; revision: number; claimId: string; epoch: number; reason: string }): Promise<Claim> {
    const reason = externalText(input.reason, 500);
    if (await this.expireClaimIfLapsed(input)) throw new ExternalWorkError('external_claim_expired', 409);
    return this.#change(state => {
      const claim = this.#claimForMutation(state, input);
      claim.status = 'released'; claim.reason = reason; claim.updatedAt = this.#stamp();
      return structuredClone(claim);
    });
  }
  /**
   * v0.5 E07（spec §8/AB16）：云端已终止本 work 的后续资格（accepted/rejected/cancelled/expired，
   * 或 delivered 后 claim 已结束，或云端 claim 非 active）时，把本地仍 active 的领取一律失效为 revoked
   * （reason cloud_claim_ended）。只把 active→revoked，保留原 epoch/lease/主体事实，绝不删除历史领取，
   * 也绝不触碰内部 Task 自身的本地资产权限（那只与外派 claim 独立）。返回被失效的领取数。
   */
  async revokeActiveClaimsForCloudEnd(workId: string, reason: string, retain?: Pick<Claim, 'claimId' | 'revision' | 'epoch' | 'principal'>): Promise<number> {
    const target = externalId(workId);
    const why = externalText(reason, 500);
    return this.#change(state => {
      let revoked = 0;
      for (const claim of state.claims) {
        const sameCloudClaim = retain && claim.claimId === retain.claimId && claim.revision === retain.revision
          && claim.epoch === retain.epoch && claim.principal === retain.principal;
        if (claim.workId === target && claim.status === 'active' && !sameCloudClaim) { claim.status = 'revoked'; claim.reason = why; claim.updatedAt = this.#stamp(); revoked += 1; }
      }
      return revoked;
    });
  }
  /**
   * 幂等键身份域（返工 S03）：键属于授权主体＋工作身份（work/claim principal）。跨 work 或
   * 跨主体的同键命中是明确冲突，绝不返回他人/他任务的收据、facts、storage 或 links；
   * 同主体同 work 的同内容重放回原收据、异文冲突。调用方须在原子变体内使用。
   */
  #idempotencyHit(state: StoredExternalState, request: { workId: string; claimId: string; idempotencyKey: string; manifestHash: string }): { delivery: ExternalDeliveryRef; idempotent: boolean } | null {
    const hit = state.deliveries.find(item => item.idempotencyKey === request.idempotencyKey);
    if (!hit) return null;
    const hitClaim = state.claims.find(item => item.claimId === hit.claimId);
    const ownClaim = state.claims.find(item => item.claimId === request.claimId);
    if (hit.workId !== request.workId || !hitClaim || !ownClaim || hitClaim.principal !== ownClaim.principal) throw new ExternalWorkError('external_delivery_idempotency_foreign', 409);
    if (hit.manifestHash !== request.manifestHash) throw new ExternalWorkError('external_delivery_conflict', 409);
    return { delivery: structuredClone(hit), idempotent: true };
  }
  /** Deliveries bind to the current active claim; the idempotency key admits exactly one content.
   * v0.5 E06/E07：当携带 `cloud`（云端可信来源坐标）时走云端保全落账分支——云端是 claim/lease/按时性的
   * 唯一权威，本地按可信原提交事实保存固定字节，不要求本地 active claim、不以当前时刻改判，完整内容幂等。 */
  async recordDelivery(input: { deliveryId?: string; workId: string; revision: number; claimId: string; idempotencyKey: string; manifestHash: string; assetsUsed?: ExternalDeliveryRef['assetsUsed']; facts?: ExternalDeliveryFacts; late?: boolean; preservation?: 'preserved' | 'failed' | 'unknown' | 'link-only'; storage?: ExternalDeliveryRef['storage']; links?: ExternalDeliveryRef['links']; preservationReason?: string; createdAt?: string; pulledAt?: string; body?: ExternalDeliveryRef['body']; cloud?: ExternalDeliveryRef['cloud'] }, assertCurrent?: () => Promise<void>): Promise<{ delivery: ExternalDeliveryRef; idempotent: boolean }> {
    if (input.cloud !== undefined) return this.#recordCloudDelivery(input as RecordCloudDeliveryInput, assertCurrent);
    const request = { workId: externalId(input.workId), revision: externalRevision(input.revision), claimId: externalId(input.claimId), idempotencyKey: externalText(input.idempotencyKey, 200), manifestHash: externalHash(input.manifestHash) };
    const assetsUsed = input.assetsUsed === undefined ? [] : parseExternalAssetRefs(input.assetsUsed);
    const facts: ExternalDeliveryFacts = input.facts === undefined ? { done: [], notDone: [], failed: [], unknown: [] } : parseFacts(input.facts);
    const late = input.late === true;
    return this.#change(state => {
      const work = state.works.find(item => item.workId === request.workId);
      if (!work || request.revision > work.revision) throw new ExternalWorkError('external_delivery_invalid', 400);
      const existing = this.#idempotencyHit(state, request);
      if (existing) return existing;
      const claim = state.claims.find(item => item.claimId === request.claimId);
      if (!claim || claim.workId !== request.workId || claim.revision !== request.revision || claim.status !== 'active') throw new ExternalWorkError('external_delivery_claim_invalid', 409);
      // 返工 S01：当前交付在原子台账边界复核全部当前资格——grant 窗口先于租约（§7/§9）。
      const now = this.#now();
      const grant = state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion);
      if (!grant || !(Date.parse(grant.validFrom) <= now && now < Date.parse(grant.validUntil))) throw new ExternalWorkError('external_grant_not_valid', 409);
      if (Date.parse(claim.leaseDeadline) <= now) throw new ExternalWorkError('external_claim_expired', 409);
      this.#capacity(state);
      const delivery: ExternalDeliveryRef = { deliveryId: randomUUID(), ...request, preservation: 'pending', assetsUsed, facts, late, createdAt: this.#stamp() };
      state.deliveries.push(delivery);
      return { delivery: structuredClone(delivery), idempotent: false };
    });
  }

  /**
   * v0.5 E06/E07（spec §6.3/§8、AB11/AB13/AB16）：云端可信交付的本地保全落账。与 recordDelivery 的
   * 当前领取路径严格分开——云端是 work/claim/epoch/lease/按时性的唯一权威，本地保存是"按可信原提交事实
   * 取得固定字节"，绝不重新构造一个"现在提交"的 claim 调用，也绝不用当前时刻改判已按时接受的提交。
   * 因此本路径不要求本地存在 active claim、不复核 grant 窗口/租约为"当前有效"（晚拉取只核当前读权与字节，
   * 读权由拉取/读取层保证）；late 直接复制云端。完整内容幂等：同一 idempotencyKey（=云端 requestId）下
   * workId/manifestHash/revision/claimId/late/facts/body.sha256 全同 → 返回原记录、不重写；任一不同 →
   * external_delivery_conflict（409），错误对象绝不携带原记录任何字段（不泄漏别的工作收据）。
   */
  async #recordCloudDelivery(input: RecordCloudDeliveryInput, assertCurrent?: () => Promise<void>): Promise<{ delivery: ExternalDeliveryRef; idempotent: boolean }> {
    const request = { workId: externalId(input.workId), revision: externalRevision(input.revision), claimId: externalId(input.claimId), idempotencyKey: externalText(input.idempotencyKey, 200), manifestHash: externalHash(input.manifestHash) };
    const preservation = input.preservation;
    if (!['preserved', 'failed', 'unknown', 'link-only'].includes(preservation)) throw new ExternalWorkError('external_delivery_invalid', 400);
    const storage = input.storage === undefined ? undefined : parseStorageEntries(input.storage);
    const links = input.links === undefined ? undefined : parseLinkEntries(input.links);
    const reason = input.preservationReason === undefined ? undefined : externalText(input.preservationReason, 500);
    const assetsUsed = input.assetsUsed === undefined ? [] : parseExternalAssetRefs(input.assetsUsed);
    const facts: ExternalDeliveryFacts = input.facts === undefined ? { done: [], notDone: [], failed: [], unknown: [] } : parseFacts(input.facts);
    const late = input.late === true;
    const body = input.body === undefined ? undefined : parseDeliveryBody(input.body);
    const cloud = parseDeliveryCloud(input.cloud);
    if (preservation === 'preserved' && !storage?.length && !hasPreservedCommentBody(body)) throw new ExternalWorkError('external_delivery_invalid', 400);
    const createdAt = input.createdAt === undefined ? this.#stamp() : externalDate(input.createdAt);
    const pulledAt = input.pulledAt === undefined ? this.#stamp() : externalDate(input.pulledAt);
    const factsKey = JSON.stringify(facts);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === request.workId);
      if (!work || request.revision > work.revision) throw new ExternalWorkError('external_delivery_invalid', 400);
      const hit = state.deliveries.find(item => item.idempotencyKey === request.idempotencyKey);
      if (hit) {
        // 完整内容幂等：全部实质字段一致才复用原记录；任一不同即冲突，且冲突错误不回带任何原字段。
        const same = hit.workId === request.workId && hit.manifestHash === request.manifestHash
          && hit.revision === request.revision && hit.claimId === request.claimId && hit.late === late
          && JSON.stringify(hit.facts) === factsKey && (hit.body?.sha256 ?? null) === (body?.sha256 ?? null);
        if (!same) throw new ExternalWorkError('external_delivery_conflict', 409);
        return { delivery: structuredClone(hit), idempotent: true };
      }
      this.#capacity(state);
      if (state.schema === 1) state.schema = 2;
      // 云端 deliveryId 是身份锚：同一交付不能在另一 idempotencyKey 下再落一行（冲突，不泄漏原行）。
      const deliveryId = input.deliveryId === undefined ? randomUUID() : externalId(input.deliveryId, 200);
      if (input.deliveryId !== undefined && state.deliveries.some(item => item.deliveryId === deliveryId)) throw new ExternalWorkError('external_delivery_conflict', 409);
      const delivery: ExternalDeliveryRef = {
        deliveryId, workId: request.workId, revision: request.revision, claimId: request.claimId,
        idempotencyKey: request.idempotencyKey, manifestHash: request.manifestHash,
        preservation, assetsUsed, facts, late, createdAt, pulledAt, cloud,
      };
      if (storage !== undefined) delivery.storage = storage;
      if (links !== undefined) delivery.links = links;
      if (reason !== undefined) delivery.preservationReason = reason;
      if (body !== undefined) delivery.body = body;
      state.deliveries.push(delivery);
      return { delivery: structuredClone(delivery), idempotent: false };
    }, assertCurrent);
  }
  /** Review decisions bind the exact delivered hash; they never rewrite the delivery. */
  async recordReview(input: { workId: string; deliveryId: string; decision: ExternalReviewDecisionKind; reason: string; deliveryHash: string }): Promise<ReviewDecision> {
    const request = { workId: externalId(input.workId), deliveryId: externalId(input.deliveryId), decision: input.decision as ExternalReviewDecisionKind, reason: externalText(input.reason, 2000), deliveryHash: externalHash(input.deliveryHash) };
    if (!REVIEW_DECISIONS.includes(request.decision)) throw new ExternalWorkError('external_review_invalid', 400);
    return this.#change(state => {
      const delivery = state.deliveries.find(item => item.deliveryId === request.deliveryId);
      if (!delivery || delivery.workId !== request.workId) throw new ExternalWorkError('external_delivery_not_found', 404);
      if (delivery.manifestHash !== request.deliveryHash) throw new ExternalWorkError('external_review_hash_conflict', 409);
      const existing = state.reviews.find(item => item.workId === request.workId && item.deliveryId === request.deliveryId && item.deliveryHash === request.deliveryHash && item.decision === request.decision && item.reason === request.reason);
      if (existing) return structuredClone(existing);
      this.#capacity(state);
      const review: ReviewDecision = { reviewId: randomUUID(), ...request, createdAt: this.#stamp() };
      state.reviews.push(review);
      return structuredClone(review);
    });
  }
  async recordInboxEvent(input: { eventKey: string; projectId: string; taskId: string; workId?: string; deliveryId?: string }): Promise<{ event: InboxEvent; idempotent: boolean }> {
    const event = parseInboxEvent({ ...input, receivedAt: this.#stamp() }, 'external_record_invalid');
    return this.#change(state => {
      const existing = state.inboxEvents.find(item => item.eventKey === event.eventKey);
      if (existing) return { event: structuredClone(existing), idempotent: true };
      if (event.workId !== undefined && !state.works.some(item => item.workId === event.workId)) throw new ExternalWorkError('external_record_invalid', 400);
      if (event.deliveryId !== undefined && !state.deliveries.some(item => item.deliveryId === event.deliveryId)) throw new ExternalWorkError('external_record_invalid', 400);
      this.#capacity(state);
      state.inboxEvents.push(event);
      return { event: structuredClone(event), idempotent: false };
    });
  }

  // —— v0.5 E05：一键有界手动拉取的云端投影台账（schema 2 加法；旧 schema 1 文件首次写入新字段才升到 2） ——

  /** 去重保存一条云端状态事件；键为 (workId, commentId, requestHash ?? seq)。重复拉取不重复登记。 */
  async recordCloudEvent(input: { workId: string; commentId: number; seq: number; requestHash?: string; action?: string; outcome?: string; reason?: string; acceptedAt: string; roundId: string }): Promise<{ event: CloudPullEvent; idempotent: boolean }> {
    const event = parseCloudPullEvent({ ...input, pulledAt: this.#stamp() }, 'external_record_invalid');
    return this.#change(state => {
      if (!state.works.some(item => item.workId === event.workId)) throw new ExternalWorkError('external_work_not_found', 404);
      const existing = state.cloudEvents.find(item => item.workId === event.workId && item.commentId === event.commentId && (item.requestHash ?? item.seq) === (event.requestHash ?? event.seq));
      if (existing) return { event: structuredClone(existing), idempotent: true };
      this.#capacity(state);
      if (state.schema === 1) state.schema = 2;
      state.cloudEvents.push(event);
      return { event: structuredClone(event), idempotent: false };
    });
  }
  /**
   * 保存一次拉取尝试的事实。成功（带 snapshot）才替换 lastSuccess；失败/取消只更新 lastAttempt，
   * 绝不覆盖旧成功投影与旧时间（spec §6.3：失败/取消/限额保留旧事实和更新时间，不清空成无人领取/无交付）。
   */
  async getCloudHead(trustDomain: string): Promise<string | null> {
    this.#assertReady();
    const domain = externalHash(trustDomain);
    return (await this.#load()).cloudHeads.find(item => item.trustDomain === domain)?.commit ?? null;
  }
  /** Reserve the proven repository/ref history before importing any work facts.
   * The caller proved ancestry under its exact expected head. A competing
   * history advance requires a fresh read, never partial business import. */
  async advanceCloudHead(trustDomain: string, commit: string, expected: string | null): Promise<void> {
    const domain = externalHash(trustDomain);
    if (!/^[a-f0-9]{40}$/.test(commit) || expected !== null && !/^[a-f0-9]{40}$/.test(expected)) throw new ExternalWorkError('external_record_invalid', 400);
    await this.#change(state => {
      const known = state.cloudHeads.find(item => item.trustDomain === domain);
      if (known?.commit === commit) return;
      if ((known?.commit ?? null) !== expected) throw new ExternalWorkError('external_cloud_history_changed', 409);
      if (known) { known.commit = commit; known.updatedAt = this.#stamp(); }
      else { this.#capacity(state); state.cloudHeads.push({ trustDomain: domain, commit, updatedAt: this.#stamp() }); }
    });
  }
  async recordCloudPull(input: { workId: string; attempt: CloudPullAttempt; snapshot?: CloudPullSnapshot }): Promise<CloudPullRecord> {
    const workId = externalId(input.workId);
    const attempt = parseCloudPullAttempt(input.attempt, 'external_record_invalid');
    const snapshot = input.snapshot === undefined ? undefined : parseCloudPullSnapshot(input.snapshot, 'external_record_invalid');
    if (snapshot && snapshot.workId !== workId) throw new ExternalWorkError('external_record_invalid', 400);
    // 成功必须携带该轮成功投影；带 snapshot 的 attempt 只能是 succeeded，反之 succeeded 必须有 snapshot。
    if ((attempt.status === 'succeeded') !== (snapshot !== undefined)) throw new ExternalWorkError('external_record_invalid', 400);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === workId);
      if (!work) throw new ExternalWorkError('external_work_not_found', 404);
      let record = state.cloudPulls.find(item => item.workId === workId);
      const known = record?.lastSuccess;
      if (snapshot && known?.proofStatus === 'verified') {
        if (snapshot.proofStatus !== 'verified') throw new ExternalWorkError('external_cloud_snapshot_unproven', 409);
        if (known.trustDomain !== snapshot.trustDomain) throw new ExternalWorkError('external_cloud_trust_changed', 409);
        if (snapshot.cloudSeq < known.cloudSeq || snapshot.cloudSeq === known.cloudSeq && snapshot.cloudStateCommit !== known.cloudStateCommit) throw new ExternalWorkError('external_cloud_history_changed', 409);
      }
      if (snapshot?.proofStatus === 'verified') {
        const grant = state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion);
        for (const publication of state.publications.filter(item => item.workId === workId && item.control)) {
          const control = publication.control!;
          const receipt = snapshot.controlReceipts?.find(item => item.requestId === control.requestId && item.requestHash === control.requestHash && item.principal === grant?.connection?.accountId);
          if (receipt?.outcome !== 'accepted') continue;
          if (control.kind === 'supplement' && receipt.revision === publication.revision + 1 && snapshot.revision >= receipt.revision && work.revision === publication.revision) {
            work.revision = receipt.revision; work.updatedAt = this.#stamp();
            for (const claim of state.claims) if (claim.workId === workId && claim.revision < work.revision && claim.status === 'active') { claim.status = 'revoked'; claim.reason = 'cloud_supplement_confirmed'; claim.updatedAt = this.#stamp(); }
          }
          if (control.kind === 'cancel') {
            work.status = 'cancelled'; work.updatedAt = this.#stamp();
            for (const claim of state.claims) if (claim.workId === workId && claim.status === 'active') { claim.status = 'revoked'; claim.reason = 'cloud_cancel_confirmed'; claim.updatedAt = this.#stamp(); }
            for (const stop of state.stopRequests) if (stop.workId === workId && stop.kind === 'cloud-control') { stop.status = 'confirmed'; stop.updatedAt = this.#stamp(); }
          }
        }
      }
      if (!record) {
        this.#capacity(state);
        record = { workId, lastAttempt: attempt };
        if (snapshot) record.lastSuccess = snapshot;
        if (state.schema === 1) state.schema = 2;
        state.cloudPulls.push(record);
        return structuredClone(record);
      }
      record.lastAttempt = attempt;
      if (snapshot) { record.lastSuccess = snapshot; delete record.preserve; } // 只有成功才替换旧成功投影；新快照的保全报告随后单独落账
      if (state.schema === 1) state.schema = 2;
      return structuredClone(record);
    });
  }
  /**
   * 落账最近一次成功快照之后的本地保全报告（preserved/failed/unknown/link-only 逐交付）。只在仍是活动轮次时写；
   * 失败/取消的拉取不会走到这里（它们没有新快照）。页面刷新后仍能看到"未保全/失败"及原因（spec §6.4）。
   */
  async recordCloudPullPreserve(input: { workId: string; report: CloudPreserveReport }): Promise<CloudPullRecord> {
    const workId = externalId(input.workId);
    const report = parseCloudPreserveReport(input.report, 'external_record_invalid');
    return this.#change(state => {
      const record = state.cloudPulls.find(item => item.workId === workId);
      if (!record || !record.lastSuccess) throw new ExternalWorkError('external_record_invalid', 409);
      record.preserve = report;
      return structuredClone(record);
    });
  }
  async getCloudPull(workId: string): Promise<CloudPullRecord | null> {
    this.#assertReady();
    const target = externalId(workId);
    const found = (await this.#load()).cloudPulls.find(item => item.workId === target);
    return found ? structuredClone(found) : null;
  }
  /** 只读视图：按 owner 过滤，供 GET 摘要显示"尚未拉取/上次成功时间/仅代表该次记录"。 */
  async listCloudPulls(options: { projectId?: string; taskId?: string } = {}): Promise<CloudPullRecord[]> {
    this.#assertReady();
    const state = await this.#load();
    const owners = options.projectId === undefined || options.taskId === undefined
      ? undefined
      : new Set(state.works.filter(work => work.projectId === externalId(options.projectId) && work.taskId === externalId(options.taskId)).map(work => work.workId));
    return structuredClone(state.cloudPulls.filter(pull => owners === undefined || owners.has(pull.workId)));
  }

  /** Stable resume requestId reserved before dispatch; identical repeats return the original receipt. */
  async recordResumeReceipt(input: { requestId: string; projectId: string; taskId: string; workId: string; revision: number; deliveryId: string; status?: ResumeStatus }): Promise<{ receipt: ResumeReceipt; idempotent: boolean }> {    const receipt = parseResumeReceipt({ ...input, status: input.status ?? 'reserved', createdAt: this.#stamp(), updatedAt: this.#stamp() }, 'external_record_invalid');
    return this.#change(state => {
      const existing = state.resumeReceipts.find(item => item.requestId === receipt.requestId);
      if (existing) {
        if (existing.projectId !== receipt.projectId || existing.taskId !== receipt.taskId || existing.workId !== receipt.workId || existing.revision !== receipt.revision || existing.deliveryId !== receipt.deliveryId) throw new ExternalWorkError('external_resume_conflict', 409);
        return { receipt: structuredClone(existing), idempotent: true };
      }
      const work = state.works.find(item => item.workId === receipt.workId);
      const delivery = state.deliveries.find(item => item.deliveryId === receipt.deliveryId);
      if (!work || !delivery || delivery.workId !== receipt.workId) throw new ExternalWorkError('external_record_invalid', 400);
      this.#capacity(state);
      state.resumeReceipts.push(receipt);
      return { receipt: structuredClone(receipt), idempotent: false };
    });
  }

  // —— S4b 续接/暂停/停止待核扩展（schema:1 可选键，旧台账缺键照常解析） ——

  /** Persistent per-task resume pause; one upserted record per owner. */
  async pauseResume(input: { projectId: string; taskId: string; reason: string }): Promise<ResumePauseRecord> {
    const record: ResumePauseRecord = { projectId: externalId(input.projectId), taskId: externalId(input.taskId), reason: externalText(input.reason, 200), pausedAt: this.#stamp() };
    return this.#change(state => {
      const existing = state.resumePauses.find(item => item.projectId === record.projectId && item.taskId === record.taskId);
      if (existing) { existing.reason = record.reason; existing.pausedAt = record.pausedAt; return structuredClone(existing); }
      this.#capacity(state);
      state.resumePauses.push(record);
      return structuredClone(record);
    });
  }
  /** Clear the pause; returns the removed record, or null when none was set. */
  async resumeResume(input: { projectId: string; taskId: string }): Promise<ResumePauseRecord | null> {
    const owner = { projectId: externalId(input.projectId), taskId: externalId(input.taskId) };
    return this.#change(state => {
      const index = state.resumePauses.findIndex(item => item.projectId === owner.projectId && item.taskId === owner.taskId);
      if (index < 0) return null;
      const [removed] = state.resumePauses.splice(index, 1);
      return structuredClone(removed!);
    });
  }
  async getResumePause(projectId: string, taskId: string): Promise<ResumePauseRecord | null> {
    this.#assertReady();
    const owner = { projectId: externalId(projectId), taskId: externalId(taskId) };
    return structuredClone((await this.#load()).resumePauses.find(item => item.projectId === owner.projectId && item.taskId === owner.taskId) ?? null);
  }
  async listResumePauses(): Promise<ResumePauseRecord[]> { this.#assertReady(); return structuredClone((await this.#load()).resumePauses); }

  /**
   * Guarded resume-receipt transition (reserved→accepted/settled/unknown,
   * accepted→settled/unknown, unknown→accepted/settled). Same-status repeats
   * are idempotent; settled receipts are final and never rewound.
   */
  async transitionResumeReceipt(requestId: string, status: ResumeStatus): Promise<ResumeReceipt> {
    const target = externalId(requestId);
    if (!RESUME_STATUSES.includes(status)) throw new ExternalWorkError('external_resume_invalid', 400);
    return this.#change(state => {
      const receipt = state.resumeReceipts.find(item => item.requestId === target);
      if (!receipt) throw new ExternalWorkError('external_resume_not_found', 404);
      if (receipt.status !== status) {
        const allowed: Record<ResumeStatus, ResumeStatus[]> = { reserved: ['accepted', 'settled', 'unknown'], accepted: ['settled', 'unknown'], unknown: ['accepted', 'settled'], settled: [] };
        if (!allowed[receipt.status].includes(status)) throw new ExternalWorkError('external_resume_transition_forbidden', 409);
        receipt.status = status; receipt.updatedAt = this.#stamp();
      }
      return structuredClone(receipt);
    });
  }

  /** Durable outbound stop-request fact; the stable per-work identity keeps repeats idempotent. */
  async recordStopRequest(input: { stopRequestId: string; workId: string; kind?: ExternalStopRequestRecord['kind']; status: ExternalStopRequestStatus }): Promise<ExternalStopRequestRecord> {
    const record = parseStopRequest({ ...input, createdAt: this.#stamp(), updatedAt: this.#stamp() });
    if (!STOP_REQUEST_STATUSES.includes(record.status)) throw new ExternalWorkError('external_stop_request_invalid', 400);
    return this.#change(state => {
      const existing = state.stopRequests.find(item => item.stopRequestId === record.stopRequestId);
      if (existing) return structuredClone(existing);
      if (!state.works.some(item => item.workId === record.workId)) throw new ExternalWorkError('external_work_not_found', 404);
      this.#capacity(state);
      state.stopRequests.push(record);
      return structuredClone(record);
    });
  }
  /** requested→confirmed/unknown/failed/unsupported; unknown may resolve later; terminal states never change. */
  async transitionStopRequest(stopRequestId: string, status: ExternalStopRequestStatus): Promise<ExternalStopRequestRecord> {
    const target = externalId(stopRequestId);
    if (!STOP_REQUEST_STATUSES.includes(status)) throw new ExternalWorkError('external_stop_request_invalid', 400);
    return this.#change(state => {
      const record = state.stopRequests.find(item => item.stopRequestId === target);
      if (!record) throw new ExternalWorkError('external_stop_request_not_found', 404);
      if (record.status !== status) {
        const allowed: Record<ExternalStopRequestStatus, ExternalStopRequestStatus[]> = { requested: ['confirmed', 'unknown', 'failed', 'unsupported'], confirmed: [], unknown: ['confirmed', 'failed'], failed: [], unsupported: [] };
        const retryCloudControl = record.kind === 'cloud-control' && record.status !== 'confirmed';
        if (!retryCloudControl && !allowed[record.status].includes(status)) throw new ExternalWorkError('external_stop_request_transition_forbidden', 409);
        record.status = status; record.updatedAt = this.#stamp();
      }
      return structuredClone(record);
    });
  }
  async getStopRequest(stopRequestId: string): Promise<ExternalStopRequestRecord | null> {
    this.#assertReady();
    const target = externalId(stopRequestId);
    return structuredClone((await this.#load()).stopRequests.find(item => item.stopRequestId === target) ?? null);
  }
  async listStopRequests(workId?: string): Promise<ExternalStopRequestRecord[]> {
    this.#assertReady();
    const target = workId === undefined ? undefined : externalId(workId);
    return structuredClone((await this.#load()).stopRequests.filter(item => target === undefined || item.workId === target));
  }
  /** Distinct owners with recorded inbox events; the restart scan walks exactly these. */
  async listResumeTargets(): Promise<{ projectId: string; taskId: string }[]> {
    this.#assertReady();
    const seen = new Map<string, { projectId: string; taskId: string }>();
    for (const event of (await this.#load()).inboxEvents) seen.set(`${event.projectId}\u0000${event.taskId}`, { projectId: event.projectId, taskId: event.taskId });
    return [...seen.values()];
  }

  // —— S4a 交付保全扩展（schema 兼容；S1 recordDelivery 语义保持不动） ——

  /** Raw ledger probe by global idempotency key. Callers MUST scope the hit to their own
   * work/authorization identity (返工 S03) before returning anything; never surface the
   * result of a foreign hit. Record paths use #idempotencyHit inside their atomic mutation. */
  async findDeliveryByIdempotencyKey(key: string): Promise<ExternalDeliveryRef | null> {
    this.#assertReady();
    const idempotencyKey = externalText(key, 200);
    const found = (await this.#load()).deliveries.find(item => item.idempotencyKey === idempotencyKey);
    return found ? structuredClone(found) : null;
  }

  /**
   * 字节保全交付落账（delivery.commit 当前领取路径）。幂等键先按授权主体与工作身份域裁定
   * （返工 S03）；新记录在同一原子变体内复核当前领取/授权全部资格（claim active、epoch、
   * grant 窗口、leaseDeadline）——即"异步保存后提交前核当前领取/授权"（返工 S02），
   * 过期/撤销不可在此刻标完整。preservation 仅允许
   * preserved（须带非空 storage）/failed/link-only；late 恒为 false（迟到证据走
   * recordLateDelivery，绝不保字节）。
   */
  async recordPreservedDelivery(input: {
    workId: string; revision: number; claimId: string; epoch: number; idempotencyKey: string; manifestHash: string;
    preservation: 'preserved' | 'failed' | 'link-only'; storage?: ExternalDeliveryRef['storage'];
    links?: ExternalDeliveryRef['links']; preservationReason?: string;
    assetsUsed?: ExternalDeliveryRef['assetsUsed']; facts?: ExternalDeliveryFacts;
  }): Promise<{ delivery: ExternalDeliveryRef; idempotent: boolean }> {
    const request = { workId: externalId(input.workId), revision: externalRevision(input.revision), claimId: externalId(input.claimId), epoch: externalEpoch(input.epoch), idempotencyKey: externalText(input.idempotencyKey, 200), manifestHash: externalHash(input.manifestHash) };
    if (!PRESERVED_OUTCOMES.includes(input.preservation)) throw new ExternalWorkError('external_delivery_invalid', 400);
    const storage = input.storage === undefined ? undefined : parseStorageEntries(input.storage);
    const links = input.links === undefined ? undefined : parseLinkEntries(input.links);
    const reason = input.preservationReason === undefined ? undefined : externalText(input.preservationReason, 500);
    const assetsUsed = input.assetsUsed === undefined ? [] : parseExternalAssetRefs(input.assetsUsed);
    const facts: ExternalDeliveryFacts = input.facts === undefined ? { done: [], notDone: [], failed: [], unknown: [] } : parseFacts(input.facts);
    if (input.preservation === 'preserved' && !(storage?.length)) throw new ExternalWorkError('external_delivery_invalid', 400);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === request.workId);
      if (!work || request.revision > work.revision) throw new ExternalWorkError('external_delivery_invalid', 400);
      const existing = this.#idempotencyHit(state, request);
      if (existing) return existing;
      const claim = state.claims.find(item => item.claimId === request.claimId);
      if (!claim || claim.workId !== request.workId || claim.revision !== request.revision || claim.status !== 'active') throw new ExternalWorkError('external_delivery_claim_invalid', 409);
      if (claim.epoch !== request.epoch) throw new ExternalWorkError('external_delivery_epoch_conflict', 409);
      const grant = state.grants.find(item => item.grantId === work.grantId && item.grantVersion === work.grantVersion);
      const now = this.#now();
      if (!grant || !(Date.parse(grant.validFrom) <= now && now < Date.parse(grant.validUntil))) throw new ExternalWorkError('external_grant_not_valid', 409);
      // 返工 S02：异步保存后、落账前复核全部当前资格——租约同样必须仍有效。
      if (Date.parse(claim.leaseDeadline) <= now) throw new ExternalWorkError('external_claim_expired', 409);
      this.#capacity(state);
      const delivery: ExternalDeliveryRef = {
        deliveryId: randomUUID(), workId: request.workId, revision: request.revision, claimId: request.claimId,
        idempotencyKey: request.idempotencyKey, manifestHash: request.manifestHash,
        preservation: input.preservation, assetsUsed, facts, late: false, createdAt: this.#stamp(),
      };
      if (storage !== undefined) delivery.storage = storage;
      if (links !== undefined) delivery.links = links;
      if (reason !== undefined) delivery.preservationReason = reason;
      state.deliveries.push(delivery);
      return { delivery: structuredClone(delivery), idempotent: false };
    });
  }

  /**
   * 迟到隔离证据（S3b work-tools 的迟到不变式回并至台账单一来源）：历史已授权身份（非
   * active 领取）可提交隔离迟到证据——引用完整、幂等键唯一、容量上限，late=true 且
   * preservation 恒为 pending，不覆盖当前交付、不恢复资产资格；active 领取必须走当前路径。
   */
  async recordLateDelivery(input: { workId: string; revision: number; claimId: string; idempotencyKey: string; manifestHash: string; assetsUsed?: ExternalDeliveryRef['assetsUsed']; facts?: ExternalDeliveryFacts }): Promise<{ delivery: ExternalDeliveryRef; idempotent: boolean }> {
    const request = { workId: externalId(input.workId), revision: externalRevision(input.revision), claimId: externalId(input.claimId), idempotencyKey: externalText(input.idempotencyKey, 200), manifestHash: externalHash(input.manifestHash) };
    const assetsUsed = input.assetsUsed === undefined ? [] : parseExternalAssetRefs(input.assetsUsed);
    const facts: ExternalDeliveryFacts = input.facts === undefined ? { done: [], notDone: [], failed: [], unknown: [] } : parseFacts(input.facts);
    return this.#change(state => {
      const work = state.works.find(item => item.workId === request.workId);
      if (!work || request.revision > work.revision) throw new ExternalWorkError('external_delivery_invalid', 400);
      const claim = state.claims.find(item => item.claimId === request.claimId);
      if (!claim || claim.workId !== request.workId || claim.revision !== request.revision) throw new ExternalWorkError('external_delivery_claim_invalid', 409);
      if (claim.status === 'active') throw new ExternalWorkError('external_delivery_epoch_conflict', 409);
      const existing = this.#idempotencyHit(state, request);
      if (existing) return existing;
      this.#capacity(state);
      const delivery: ExternalDeliveryRef = {
        deliveryId: randomUUID(), workId: request.workId, revision: request.revision, claimId: request.claimId,
        idempotencyKey: request.idempotencyKey, manifestHash: request.manifestHash,
        preservation: 'pending', assetsUsed, facts, late: true, createdAt: this.#stamp(),
      };
      state.deliveries.push(delivery);
      return { delivery: structuredClone(delivery), idempotent: false };
    });
  }

  // —— S5 WorkBuddy 可选适配：配置状态机与触发额度/串行台账 ——

  /** Register the optional adapter configuration; the created record is integration_unverified and disabled. */
  async recordWorkBuddyConfig(input: { configId: string; connection: string }): Promise<WorkBuddyConfigRecord> {
    const request = { configId: externalId(input.configId), connection: externalText(input.connection, 200) };
    return this.#change(state => {
      const existing = state.workbuddyConfigs.find(item => item.configId === request.configId || item.connection === request.connection);
      if (existing) {
        if (existing.configId !== request.configId || existing.connection !== request.connection) throw new ExternalWorkError('external_workbuddy_conflict', 409);
        return structuredClone(existing);
      }
      this.#capacity(state);
      const config: WorkBuddyConfigRecord = { ...request, apiOnline: 'unverified', connector: 'unverified', joint: 'unverified', ready: false, createdAt: this.#stamp(), updatedAt: this.#stamp() };
      state.workbuddyConfigs.push(config);
      return structuredClone(config);
    });
  }
  /** Single API/online or Connector fact. It never touches readiness — only the joint test may enable. */
  async recordWorkBuddySingleTest(input: { configId: string; kind: 'api-online' | 'connector'; outcome: 'passed' | 'failed' }): Promise<WorkBuddyConfigRecord> {
    if ((input.kind !== 'api-online' && input.kind !== 'connector') || (input.outcome !== 'passed' && input.outcome !== 'failed')) throw new ExternalWorkError('external_workbuddy_invalid', 400);
    return this.#change(state => {
      const config = state.workbuddyConfigs.find(item => item.configId === externalId(input.configId));
      if (!config) throw new ExternalWorkError('external_workbuddy_config_missing', 404);
      if (input.kind === 'api-online') config.apiOnline = input.outcome; else config.connector = input.outcome;
      config.ready = config.joint === 'passed';
      config.updatedAt = this.#stamp();
      return structuredClone(config);
    });
  }
  /** Joint closed-loop verdict (engineering: isolated synthetic vendor simulation; real account is E08). */
  async markWorkBuddyJointTest(input: { configId: string; outcome: 'passed' | 'failed'; evidence?: string }): Promise<WorkBuddyConfigRecord> {
    if (input.outcome !== 'passed' && input.outcome !== 'failed') throw new ExternalWorkError('external_workbuddy_invalid', 400);
    const evidence = input.evidence === undefined ? undefined : externalText(input.evidence, 300);
    return this.#change(state => {
      const config = state.workbuddyConfigs.find(item => item.configId === externalId(input.configId));
      if (!config) throw new ExternalWorkError('external_workbuddy_config_missing', 404);
      config.joint = input.outcome;
      config.ready = input.outcome === 'passed';
      if (evidence !== undefined) config.jointEvidence = evidence;
      config.updatedAt = this.#stamp();
      return structuredClone(config);
    });
  }
  async getWorkBuddyConfig(configId: string): Promise<WorkBuddyConfigRecord | null> {
    this.#assertReady();
    const target = externalId(configId);
    const found = (await this.#load()).workbuddyConfigs.find(item => item.configId === target);
    return found ? structuredClone(found) : null;
  }
  async setWorkBuddyReplyCursor(configId: string, cursor: string): Promise<WorkBuddyConfigRecord> {
    const target = externalId(configId), value = externalText(cursor, 200);
    return this.#change(state => {
      const config = state.workbuddyConfigs.find(item => item.configId === target);
      if (!config) throw new ExternalWorkError('external_workbuddy_config_missing', 404);
      config.replyCursor = value;
      config.updatedAt = this.#stamp();
      return structuredClone(config);
    });
  }
  /** Read-only serial-occupancy view for one connection. */
  async getWorkBuddyActiveExecution(connection: string): Promise<{ workId: string; reason: string } | null> {
    this.#assertReady();
    const target = externalText(connection, 200);
    const phase = workBuddyExecutionPhase(await this.#load(), target, this.#now());
    return phase ? structuredClone(phase) : null;
  }
  /**
   * Reserve the unique trigger attempt for one (work, revision). Gates run inside the atomic
   * mutation: idempotent repeat (same body) returns the original attempt; the per-grant quota
   * counts every non-rejected attempt across turns/revisions (submitted/UNKNOWN occupy); another
   * work holding the connection's execution phase refuses the new trigger without consuming quota.
   */
  async recordExecutorAttempt(input: { grantId: string; grantVersion: number; workId: string; revision: number; connection: string; bodyHash: string }): Promise<ExecutorAttempt> {
    const request = { grantId: externalId(input.grantId), grantVersion: externalRevision(input.grantVersion), workId: externalId(input.workId), revision: externalRevision(input.revision), connection: externalText(input.connection, 200), bodyHash: externalHash(input.bodyHash) };
    return this.#change(state => {
      const work = state.works.find(item => item.workId === request.workId);
      if (!work || request.revision > work.revision) throw new ExternalWorkError('external_workbuddy_invalid', 400);
      if (work.status === 'cancelled') throw new ExternalWorkError('external_work_cancelled', 409);
      const grant = state.grants.find(item => item.grantId === request.grantId && item.grantVersion === request.grantVersion);
      if (!grant || grant.grantId !== work.grantId || grant.grantVersion !== work.grantVersion) throw new ExternalWorkError('external_workbuddy_invalid', 400);
      if (Date.parse(grant.validUntil) <= this.#now()) throw new ExternalWorkError('external_grant_not_valid', 409);
      const existing = state.executorAttempts.find(item => item.workId === request.workId && item.revision === request.revision && item.status !== 'rejected');
      if (existing) {
        if (existing.bodyHash !== request.bodyHash) throw new ExternalWorkError('external_workbuddy_trigger_conflict', 409);
        return structuredClone(existing);
      }
      const used = state.executorAttempts.filter(item => item.grantId === request.grantId && item.status !== 'rejected').length;
      if (used >= WORKBUDDY_TRIGGER_QUOTA) throw new ExternalWorkError('external_workbuddy_quota_exhausted', 429);
      const phase = workBuddyExecutionPhase(state, request.connection, this.#now());
      if (phase && phase.workId !== request.workId) throw new ExternalWorkError('external_workbuddy_serial_occupied', 409);
      this.#capacity(state);
      const attempt: ExecutorAttempt = { attemptId: randomUUID(), ...request, status: 'prepared', createdAt: this.#stamp(), updatedAt: this.#stamp() };
      state.executorAttempts.push(attempt);
      return structuredClone(attempt);
    });
  }
  /**
   * Guarded trigger transition. prepared→submitted/rejected; submitted→succeeded/rejected/unknown;
   * unknown resolves only with `reconciled`; terminal states never change. succeeded requires the
   * message receipt (cursor) — without it the caller must degrade to unknown.
   */
  async transitionExecutorAttempt(attemptId: string, status: ExecutorAttemptStatus, options: { expectedStatus?: ExecutorAttemptStatus; reconciled?: boolean; messageId?: string; reason?: string } = {}): Promise<ExecutorAttempt> {
    const target = externalId(attemptId);
    if (status === 'prepared' || !EXECUTOR_ATTEMPT_STATUSES.includes(status)) throw new ExternalWorkError('external_workbuddy_invalid', 400);
    return this.#change(state => {
      const attempt = state.executorAttempts.find(item => item.attemptId === target);
      if (!attempt) throw new ExternalWorkError('external_workbuddy_attempt_not_found', 404);
      if (options.expectedStatus !== undefined && attempt.status !== options.expectedStatus) throw new ExternalWorkError('external_workbuddy_conflict', 409);
      const allowed: Record<ExecutorAttemptStatus, ExecutorAttemptStatus[]> = { prepared: ['submitted', 'rejected'], submitted: ['succeeded', 'rejected', 'unknown'], unknown: options.reconciled === true ? ['succeeded', 'rejected'] : [], succeeded: [], rejected: [] };
      if (!allowed[attempt.status].includes(status)) throw new ExternalWorkError('external_workbuddy_transition_forbidden', 409);
      if (status === 'succeeded') {
        if (typeof options.messageId !== 'string' || !options.messageId.length) throw new ExternalWorkError('external_workbuddy_result_required', 400);
        attempt.messageId = externalText(options.messageId, 200);
      }
      if (status === 'submitted') attempt.submissionProcess = this.#instance;
      if (options.reason !== undefined) attempt.reason = externalText(options.reason, 300);
      attempt.status = status;
      attempt.updatedAt = this.#stamp();
      return structuredClone(attempt);
    });
  }
  async getExecutorAttempt(attemptId: string): Promise<ExecutorAttempt | null> {
    this.#assertReady();
    const target = externalId(attemptId);
    const found = (await this.#load()).executorAttempts.find(item => item.attemptId === target);
    return found ? structuredClone(found) : null;
  }
  async listExecutorAttempts(workId?: string): Promise<ExecutorAttempt[]> {
    this.#assertReady();
    const target = workId === undefined ? undefined : externalId(workId);
    return structuredClone((await this.#load()).executorAttempts.filter(item => target === undefined || item.workId === target));
  }
}
