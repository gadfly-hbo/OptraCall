/**
 * R-W1 (Issue #155): the owner-bound external-dispatch business port for the
 * original Task Agent, injected through the existing M5 caseDecisions pattern
 * (Host-built callback in the project-tasks agentOptions, real Pi tool calls
 * crossing IPC with the runtime-provided tool context — spec §3/§8/§9, AB03/AB12).
 *
 * The port validates the exact owner (the closure's projectId/taskId, never a
 * model argument), the work/grant/claim ledger facts and the current admission
 * before any effect. It exposes no domain objects, no credentials, no arbitrary
 * workspace paths and no direct store mutation: writes go through the same
 * Host ledger boundaries the HTTP routes use (recordReview / ExternalPublisher),
 * and the supplement promotion is one atomic `mutate` on the same ledger.
 */
import { ExternalWorkError, externalHash, externalText } from './external-work-types.ts';
import { createHash } from 'node:crypto';
import type { ExternalReviewDecisionKind, ReviewDecision, WorkGrant } from './external-work-types.ts';
import type { ExternalDispatch } from './external-dispatch.ts';
import type { ExternalWorkStore } from './external-work-store.ts';
import { externalWorkPublicationTemplate, renderExternalWorkIssue } from './external-work-issue.ts';
import type { ExternalWorkPublicationTemplate } from './external-work-issue.ts';
import { deliveryFileText, readVerifiedDeliveryFile } from './external-delivery-file.ts';
import { parseExternalWorkProposal, ExternalProposalError } from './external-work-proposal.ts';

export type ExternalAgentAction = 'propose' | 'work-read' | 'publish' | 'delivery-read' | 'review';
export const EXTERNAL_AGENT_ACTIONS: readonly ExternalAgentAction[] = ['propose', 'work-read', 'publish', 'delivery-read', 'review'];
const REVIEW_KINDS: readonly ExternalReviewDecisionKind[] = ['accepted', 'needs-supplement', 'rejected'];
const PUBLISH_ACTIONS = ['issue-create', 'issue-comment'] as const;
/** The content envelope stays below the shared 32 768-character SDK text bound. */
const MAX_TEXT_CHARS = 30_000;
/** A publicationTemplate body is handed back in bounded chunks; each stays inside one envelope. */
const TEMPLATE_CHUNK_CHARS = 8_000;

/** Account for JSON escaping as well as raw characters in a native tool envelope. */
function contentChunk(text: string, offset: number, encodedBudget: number): { text: string; nextOffset: number | null } {
  let length = Math.min(TEMPLATE_CHUNK_CHARS, Math.max(0, text.length - offset));
  if (JSON.stringify(text.slice(offset, offset + length)).length > encodedBudget) {
    let low = 0, high = length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (JSON.stringify(text.slice(offset, offset + mid)).length <= encodedBudget) low = mid;
      else high = mid - 1;
    }
    length = low;
  }
  const end = offset + length;
  return { text: text.slice(offset, end), nextOffset: end < text.length ? end : null };
}

/** Real tool context only; the runtime supplies identity, cancellation and currentness. */
export type ExternalAgentToolContext = { signal: AbortSignal; requestId: string; sessionId: string; toolCallId: string; assertCurrent: () => void };
export type ExternalAgentToolResult = { content: { type: 'text'; text: string }[]; details: Record<string, unknown>; isError?: boolean };
export type ExternalAgentPort = (action: ExternalAgentAction, input: Record<string, unknown>, context: ExternalAgentToolContext) => Promise<ExternalAgentToolResult>;

export type ExternalAgentPortOptions = {
  projectId: string;
  taskId: string;
  store: ExternalWorkStore;
  dispatch: ExternalDispatch;
  /** True only while the task has a verified GitHub binding; checked before any publication identity is reserved. */
  publicationBindingAvailable: () => Promise<boolean>;
  /** Fresh owner re-admission: writable=true for ledger writes, false for reads. */
  assertOwner: (writable: boolean) => Promise<void>;
  /**
   * v0.5 E06（spec §7、AB12、R2-02）：Host-only 保全文件读取接缝。入参是台账内部的 relativePath
   * （dataRoot/external-delivery 之下），返回精确字节；由 Host 闭合 dataRoot 并做路径穿越防护。
   * port 只把 logicalPath 与内容块交给 Agent，relativePath/dataRoot 绝不跨越 port。缺省时文件块不可读。
   */
  readPreservedFile?: (input: { relativePath: string }) => Promise<Buffer | null>;
  /** Restricted member-pack consumer project: enforces zero-excerpt propose, issue-create-only publish, and policy re-admission on every read/review. */
  restrictedZeroExcerpt?: boolean;
  /** Re-checks current member-pack policy readability for one work before & after I/O. */
  evaluateWorkReadable?: (workId: string) => Promise<{ readable: boolean; reason?: string }>;
  isClosing?: () => boolean;
  now?: () => number;
};

const runUnavailable = () => new ExternalWorkError('external_work_run_unavailable', 409);
const inputInvalid = () => new ExternalWorkError('external_agent_input_invalid', 400);

function boundedText(payload: unknown, fallback: unknown): string {
  const text = JSON.stringify(payload);
  return text.length <= MAX_TEXT_CHARS ? text : JSON.stringify(fallback);
}

export function createExternalAgentPort(options: ExternalAgentPortOptions): ExternalAgentPort {
  const projectId = externalText(options.projectId, 100);
  const taskId = externalText(options.taskId, 100);
  const { store, dispatch } = options;
  const now = options.now ?? (() => Date.now());
  const stamp = () => new Date(now()).toISOString();

  const live = (context: ExternalAgentToolContext) => {
    if (options.isClosing?.()) throw runUnavailable();
    context.assertCurrent();
    if (context.signal.aborted) throw runUnavailable();
  };
  const requiredText = (value: unknown, max: number) => {
    try { return externalText(value, max); } catch { throw inputInvalid(); }
  };
  const grantWindow = (grant: WorkGrant | null, grantVersion: number) => {
    if (!grant || grant.grantVersion !== grantVersion) return false;
    const moment = now();
    return Date.parse(grant.validFrom) <= moment && moment < Date.parse(grant.validUntil);
  };

  /**
   * spec §8: a needs-supplement review keeps the same workId and the original
   * Issue, adds one work revision referencing the exact old delivery, and the
   * old active claim loses validity. Grant, executors, assets and the resource
   * policy are untouched — a supplement never widens anything. Idempotent: the
   * bump applies only while the reviewed delivery still sits on the current
   * revision, so a replay after a crash or a repeat review cannot double-promote.
   */
  async function promoteSupplement(workId: string, review: ReviewDecision): Promise<{ promoted: boolean; revision: number }> {
    const previous = await store.getWork(workId);
    if (!previous || previous.projectId !== projectId || previous.taskId !== taskId) throw new ExternalWorkError('external_work_not_found', 404);
    if (previous.status === 'cancelled') throw new ExternalWorkError('external_work_cancelled', 409);
    return store.mutate(state => {
      const current = state.works.find(item => item.workId === workId);
      if (!current || current.projectId !== projectId || current.taskId !== taskId) throw new ExternalWorkError('external_work_not_found', 404);
      if (current.status === 'cancelled') throw new ExternalWorkError('external_work_cancelled', 409);
      const delivery = state.deliveries.find(item => item.deliveryId === review.deliveryId);
      const stillPending = state.reviews.some(item => item.reviewId === review.reviewId && item.workId === workId && item.decision === 'needs-supplement')
        && delivery !== undefined && delivery.revision === current.revision;
      if (!stillPending) return { promoted: false, revision: current.revision };
      const from = current.revision;
      current.revision = from + 1;
      current.updatedAt = stamp();
      for (const claim of state.claims) {
        if (claim.workId === workId && claim.revision === from && claim.status === 'active') { claim.status = 'revoked'; claim.reason = 'supplement_promotion'; claim.updatedAt = stamp(); }
      }
      return { promoted: true, revision: from + 1 };
    });
  }

  async function assertReadable(workId: string): Promise<void> {
    if (!options.evaluateWorkReadable) return;
    const verdict = await options.evaluateWorkReadable(workId);
    if (!verdict.readable) throw new ExternalWorkError('external_work_policy_unverified', 403);
  }

  /**
   * v0.5 E04: a focused read of one work's frozen publicationTemplate, handed back in bounded chunks
   * (workId + templateOffset). The body is byte-stable, so the Agent can reassemble the exact bytes to
   * publish. A missing/legacy/already-published work reports publicationTemplate: null.
   */
  async function readPublicationTemplate(workId: string, offset: number, context: ExternalAgentToolContext): Promise<ExternalAgentToolResult> {
    await options.assertOwner(false);
    await assertReadable(workId);
    const work = await store.getWork(workId);
    if (!work || work.projectId !== projectId || work.taskId !== taskId) throw new ExternalWorkError('external_work_not_found', 404);
    const grant = await store.getGrant(work.grantId);
    const matched = grant && grant.grantVersion === work.grantVersion ? grant : null;
    const template: ExternalWorkPublicationTemplate | null = matched ? await externalWorkPublicationTemplate(store, matched, work) : null;
    live(context);
    await assertReadable(workId);
    if (!template) {
      const payload = { projectId, taskId, workId: work.workId, publicationTemplate: null };
      return { content: [{ type: 'text', text: JSON.stringify(payload) }], details: { type: 'optracall.external-work-read', workId: work.workId, template: false } };
    }
    const bodyChars = template.body.length;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= bodyChars) throw inputInvalid();
    const body = template.body.slice(offset, offset + TEMPLATE_CHUNK_CHARS);
    const nextOffset = offset + body.length < bodyChars ? offset + body.length : null;
    const payload = { projectId, taskId, workId: work.workId, publicationTemplate: { action: template.action, revision: template.revision, bodySha256: template.bodySha256, bodyChars, offset, body, nextOffset } };
    return { content: [{ type: 'text', text: JSON.stringify(payload) }], details: { type: 'optracall.external-work-read', workId: work.workId, template: true, action: template.action, offset, ...(nextOffset === null ? {} : { nextOffset }) } };
  }

  async function readWorks(input: Record<string, unknown>, context: ExternalAgentToolContext): Promise<ExternalAgentToolResult> {
    await options.assertOwner(false);
    if (input.templateOffset !== undefined && input.workId === undefined) throw inputInvalid();
    if (input.workId !== undefined) {
      const workId = requiredText(input.workId, 100);
      if (input.templateOffset !== undefined && !Number.isSafeInteger(input.templateOffset)) throw inputInvalid();
      return readPublicationTemplate(workId, input.templateOffset === undefined ? 0 : Number(input.templateOffset), context);
    }
    const [summary, works] = await Promise.all([
      dispatch.summarize(projectId, taskId),
      store.listWorks({ projectId, taskId }),
    ]);
    const entries: Array<Record<string, unknown>> = [];
    for (const entry of summary.works) {
      const work = works.find(item => item.workId === entry.workId);
      const readability = options.evaluateWorkReadable ? await options.evaluateWorkReadable(entry.workId) : { readable: true };
      if (!readability.readable || entry.contentMasked) {
        entries.push({
          workId: entry.workId,
          revision: entry.revision,
          status: entry.status,
          contentMasked: true,
          notice: '历史工单，当前权限未核定',
        });
        continue;
      }
      const grant = work ? await store.getGrant(work.grantId) : null;
      const matched = grant && work && grant.grantVersion === work.grantVersion ? grant : null;
      // v0.5 E04: a v2 work carries the frozen publicationTemplate for its current revision so the
      // original Agent publishes byte-exactly; legacy works carry none and keep the free-form contract.
      const template = matched && work ? await externalWorkPublicationTemplate(store, matched, work) : null;
      live(context);
      await assertReadable(entry.workId);
      entries.push({
        ...entry,
        deliveryCriteria: work?.deliveryCriteria ?? null,
        inputs: work?.inputs ?? [],
        grant: matched ? {
          goal: matched.goal, scope: matched.scope, forbidden: matched.forbidden,
          allowedExecutors: matched.allowedExecutors, repository: matched.repository.stableId,
          enterprise: matched.enterprise, validFrom: matched.validFrom, validUntil: matched.validUntil,
          autoResumeAllowed: matched.autoResumeAllowed,
        } : null,
        ...(template ? { publicationTemplate: { action: template.action, revision: template.revision, bodySha256: template.bodySha256, bodyChars: template.body.length, body: template.body } } : {}),
      });
    }
    const base = { projectId, taskId, internalChoice: summary.internalChoice };
    const details = { type: 'optracall.external-work-read', workCount: entries.length };
    const fullText = JSON.stringify({ ...base, works: entries });
    if (fullText.length <= MAX_TEXT_CHARS) return { content: [{ type: 'text', text: fullText }], details };
    // Too large to inline the template bodies: keep the metadata (sha256/chars) and drop the body so the
    // Agent re-reads it exactly through workId + templateOffset. Never silently truncate the frozen bytes.
    const slim = entries.map(item => item.publicationTemplate ? { ...item, publicationTemplate: { action: (item.publicationTemplate as Record<string, unknown>).action, revision: (item.publicationTemplate as Record<string, unknown>).revision, bodySha256: (item.publicationTemplate as Record<string, unknown>).bodySha256, bodyChars: (item.publicationTemplate as Record<string, unknown>).bodyChars, bodyOmitted: true } } : item);
    const slimText = JSON.stringify({ ...base, works: slim });
    if (slimText.length <= MAX_TEXT_CHARS) return { content: [{ type: 'text', text: slimText }], details };
    const fallback = {
      ...base, truncated: true,
      works: slim.map(item => item.contentMasked
        ? { workId: item.workId, revision: item.revision, status: item.status, contentMasked: true, notice: item.notice }
        : { workId: item.workId, revision: item.revision, status: item.status, deliveryCount: item.deliveryCount, reviewCount: item.reviewCount, latestReview: item.latestReview, ...(item.publicationTemplate ? { publicationTemplate: item.publicationTemplate } : {}) }),
    };
    return { content: [{ type: 'text', text: JSON.stringify(fallback) }], details };
  }

  async function publish(input: Record<string, unknown>, context: ExternalAgentToolContext): Promise<ExternalAgentToolResult> {
    await options.assertOwner(true);
    const workId = requiredText(input.workId, 100);
    if (!Number.isSafeInteger(input.revision) || Number(input.revision) < 1) throw inputInvalid();
    const revision = Number(input.revision);
    const action = input.action;
    if (typeof action !== 'string' || !PUBLISH_ACTIONS.includes(action as typeof PUBLISH_ACTIONS[number])) throw inputInvalid();
    if (options.restrictedZeroExcerpt && action !== 'issue-create') throw new ExternalWorkError('external_comment_publish_forbidden', 403);
    if (typeof input.body !== 'string' || !input.body.length || input.body.includes('\u0000') || input.body.length > 200_000) throw inputInvalid();
    const work = await store.getWork(workId);
    if (!work || work.projectId !== projectId || work.taskId !== taskId) throw new ExternalWorkError('external_work_not_found', 404);
    await assertReadable(workId);
    if (work.status === 'cancelled') throw new ExternalWorkError('external_work_cancelled', 409);
    if (revision !== work.revision) throw new ExternalWorkError('external_publish_revision_stale', 409);
    if (await store.getInternalChoice(projectId, taskId)) throw new ExternalWorkError('external_internal_choice', 409);
    const grant = await store.getGrant(work.grantId);
    if (!grant || grant.grantVersion !== work.grantVersion) throw new ExternalWorkError('external_work_not_found', 404);
    if (!grantWindow(grant, work.grantVersion)) throw new ExternalWorkError('external_grant_not_valid', 409);
    if (!await options.publicationBindingAvailable()) throw new ExternalWorkError('external_publish_binding_missing', 409);
    context.assertCurrent();
    await assertReadable(workId);
    // From here the publisher owns the durable attempt identity; a late run
    // revocation must not hide or replay an already-outbound fact.
    const result = await dispatch.publish(projectId, taskId, { workId, revision, action: action as 'issue-create' | 'issue-comment', body: input.body });
    const receipt = { operationId: result.attempt.operationId, status: result.attempt.status, dispatched: result.dispatched, ...(result.attempt.issueId === undefined ? {} : { issueId: result.attempt.issueId }) };
    return {
      content: [{ type: 'text', text: JSON.stringify(receipt) }],
      details: { type: 'optracall.external-work-publish', workId, revision, action, attemptStatus: result.attempt.status, dispatched: result.dispatched },
    };
  }

  async function readDelivery(input: Record<string, unknown>, context: ExternalAgentToolContext): Promise<ExternalAgentToolResult> {
    await options.assertOwner(false);
    const deliveryId = requiredText(input.deliveryId, 100);
    const delivery = await store.getDelivery(deliveryId);
    const work = delivery ? await store.getWork(delivery.workId) : null;
    if (!delivery || !work || work.projectId !== projectId || work.taskId !== taskId) throw new ExternalWorkError('external_delivery_not_found', 404);
    await assertReadable(work.workId);
    const claim = await store.getClaim(delivery.claimId);
    const reviews = (await store.listReviews(delivery.workId)).filter(item => item.deliveryId === delivery.deliveryId);
    live(context);
    await assertReadable(work.workId);
    // 元数据：本机保全条目只出逻辑路径与 hash/字节数/mediaType；Host 内部存储路径（relativePath/dataRoot）
    // 绝不跨越 port（spec §7/§8、AB12、R2-02）。云端来源坐标 cloud 只含 GitHub 事实，不含本机路径。
    const meta = {
      deliveryId: delivery.deliveryId, workId: delivery.workId, revision: delivery.revision,
      claimId: delivery.claimId, claimStatus: claim?.status ?? null,
      manifestHash: delivery.manifestHash, preservation: delivery.preservation,
      ...(delivery.preservationReason === undefined ? {} : { preservationReason: delivery.preservationReason }),
      storage: (delivery.storage ?? []).map(({ logicalPath, sha256, bytes, mediaType }) => ({ logicalPath, sha256, bytes, ...(mediaType === undefined ? {} : { mediaType }) })),
      links: delivery.links ?? [],
      assetsUsed: delivery.assetsUsed,
      facts: delivery.facts,
      late: delivery.late,
      createdAt: delivery.createdAt,
      ...(delivery.cloud === undefined ? {} : { cloud: { stateCommit: delivery.cloud.stateCommit, seq: delivery.cloud.seq, acceptedAt: delivery.cloud.acceptedAt, commentCreatedAt: delivery.cloud.commentCreatedAt, inputCommentId: delivery.cloud.inputCommentId } }),
      reviews: reviews.map(item => ({ reviewId: item.reviewId, decision: item.decision, reason: item.reason, createdAt: item.createdAt })),
    };
    const fallback = { deliveryId: delivery.deliveryId, workId: delivery.workId, revision: delivery.revision, manifestHash: delivery.manifestHash, preservation: delivery.preservation, truncated: true };
    const details = { type: 'optracall.external-delivery-read', deliveryId: delivery.deliveryId, preservation: delivery.preservation };

    // A legal facts/manifest record may fill the whole 64KiB input budget. Keep its
    // own resumable stream separate from body/file content rather than replacing
    // every read with an unrecoverable `truncated` receipt.
    const metadataText = JSON.stringify(meta);
    const metadataOnly = input.metadataOffset !== undefined;
    const metadataOffset = metadataOnly ? Number(input.metadataOffset) : 0;
    if (!Number.isSafeInteger(metadataOffset) || metadataOffset < 0
      || metadataOnly && (input.logicalPath !== undefined || input.bodyOffset !== undefined || input.fileOffset !== undefined)) throw inputInvalid();
    const metadataChunk = contentChunk(metadataText, metadataOffset, TEMPLATE_CHUNK_CHARS);
    const responseMeta = metadataOnly || metadataText.length > 12_000
      ? { deliveryId: delivery.deliveryId, workId: delivery.workId, revision: delivery.revision,
        manifestHash: delivery.manifestHash, preservation: delivery.preservation,
        metadata: { text: metadataChunk.text, offset: metadataOffset, nextOffset: metadataChunk.nextOffset,
          textChars: metadataText.length, sha256: createHash('sha256').update(metadataText).digest('hex') } }
      : meta;
    if (metadataOnly) return {
      content: [{ type: 'text', text: boundedText(responseMeta, fallback) }],
      details: { ...details, metadataOffset, ...(metadataChunk.nextOffset === null ? {} : { nextMetadataOffset: metadataChunk.nextOffset }) },
    };
    if (delivery.body && createHash('sha256').update(delivery.body.text, 'utf8').digest('hex') !== delivery.body.sha256) {
      throw new ExternalWorkError('external_delivery_preserved_bytes_mismatch', 409);
    }

    // v0.5 E06：保全文件字节分块读取（传 logicalPath [+fileOffset]）。text/* 或无 mediaType 按 utf-8 文本块；
    // 二进制只回 { binary:true, bytes, sha256 }，绝不把内容当文本交给 Agent。块大小沿用 TEMPLATE_CHUNK_CHARS。
    if (input.logicalPath !== undefined) {
      const logicalPath = requiredText(input.logicalPath, 300);
      const entry = (delivery.storage ?? []).find(item => item.logicalPath === logicalPath);
      if (!entry) throw inputInvalid();
      const fileOffset = input.fileOffset === undefined ? 0 : Number(input.fileOffset);
      if (!Number.isSafeInteger(fileOffset) || fileOffset < 0) throw inputInvalid();
      const bytes = await readVerifiedDeliveryFile(entry, options.readPreservedFile);
      live(context);
      await assertReadable(work.workId);
      if (bytes === null) {
        const payload = { ...responseMeta, file: { logicalPath, sha256: entry.sha256, bytes: entry.bytes, available: false } };
        return { content: [{ type: 'text', text: boundedText(payload, fallback) }], details: { ...details, logicalPath, available: false } };
      }

      const text = deliveryFileText(bytes, entry.mediaType);
      if (text === null) {
        const payload = { ...responseMeta, file: { logicalPath, sha256: entry.sha256, bytes: entry.bytes, binary: true } };
        return { content: [{ type: 'text', text: boundedText(payload, fallback) }], details: { ...details, logicalPath, binary: true } };
      }
      const textChars = text.length;
      const part = contentChunk(text, fileOffset, 16_000);
      const nextFileOffset = part.nextOffset;
      const payload = { ...responseMeta, file: { logicalPath, sha256: entry.sha256, bytes: entry.bytes, textChars, text: part.text, fileOffset, nextFileOffset } };
      return { content: [{ type: 'text', text: boundedText(payload, fallback) }], details: { ...details, logicalPath, offset: fileOffset, ...(nextFileOffset === null ? {} : { nextFileOffset }) } };
    }

    // v0.5 E06：原 Agent 真实正文分块读取（不传 logicalPath）。bodyOffset 指定起点，块大小沿用
    // TEMPLATE_CHUNK_CHARS；body.sha256 供 Agent 重组后核对精确字节。无 body 的旧交付返回 body:null。
    const bodyOffset = input.bodyOffset === undefined ? 0 : Number(input.bodyOffset);
    if (!Number.isSafeInteger(bodyOffset) || bodyOffset < 0) throw inputInvalid();
    let body: Record<string, unknown> | null = null;
    if (delivery.body) {
      const textChars = delivery.body.text.length;
      const part = contentChunk(delivery.body.text, bodyOffset, 16_000);
      body = { commentId: delivery.body.commentId, sha256: delivery.body.sha256, textChars, text: part.text, bodyOffset, nextBodyOffset: part.nextOffset };
    }
    const payload = { ...responseMeta, body };
    return { content: [{ type: 'text', text: boundedText(payload, fallback) }], details: { ...details, ...(body === null ? {} : { bodyOffset, ...(body.nextBodyOffset === null ? {} : { nextBodyOffset: body.nextBodyOffset }) }) } };
  }

  async function reviewDelivery(input: Record<string, unknown>, context: ExternalAgentToolContext): Promise<ExternalAgentToolResult> {
    await options.assertOwner(true);
    const workId = requiredText(input.workId, 100);
    const deliveryId = requiredText(input.deliveryId, 100);
    const decision = input.decision;
    if (typeof decision !== 'string' || !REVIEW_KINDS.includes(decision as ExternalReviewDecisionKind)) throw inputInvalid();
    const reason = requiredText(input.reason, 2000);
    let deliveryHash: string;
    try { deliveryHash = externalHash(input.deliveryHash); } catch { throw inputInvalid(); }
    const work = await store.getWork(workId);
    if (!work || work.projectId !== projectId || work.taskId !== taskId) throw new ExternalWorkError('external_work_not_found', 404);
    await assertReadable(workId);
    context.assertCurrent();
    // The review itself is a durable business fact of this owner; hash binding
    // and delivery/work association are re-checked inside the store atomically.
    const review = await store.recordReview({ workId, deliveryId, decision: decision as ExternalReviewDecisionKind, reason, deliveryHash });
    const currentGrant = await store.getGrant(work.grantId);
    if (currentGrant?.protocol === 'optracall-work/v2') {
      let publication: { status: string; operationId?: string; reason?: string };
      if (!await options.publicationBindingAvailable()) publication = { status: 'deferred', reason: 'external_publish_binding_missing' };
      else {
        context.assertCurrent();
        try {
          await assertReadable(workId);
          const result = await dispatch.control(projectId, taskId, { workId, reviewId: review.reviewId });
          publication = { status: result.attempt.status, operationId: result.attempt.operationId };
        } catch (error) { publication = { status: 'failed', reason: error instanceof ExternalWorkError ? error.code : 'external_publish_failed' }; }
      }
      const receipt = { reviewId: review.reviewId, decision: review.decision, workId, deliveryId,
        publication, cloudConfirmation: 'pending-manual-pull',
        promotion: decision === 'needs-supplement' ? { promoted: false, revision: work.revision, append: `published:${publication.status}` } : null };
      return { content: [{ type: 'text', text: JSON.stringify(receipt) }], details: { type: 'optracall.external-delivery-review', ...receipt } };
    }
    if (options.restrictedZeroExcerpt) {
      throw new ExternalWorkError('external_v2_protocol_required', 403);
    }
    let promotion: { promoted: boolean; revision: number; append?: string } | undefined;
    if (decision === 'needs-supplement') {
      promotion = await promoteSupplement(workId, review);
      const grant = await store.getGrant(work.grantId);
      if (!grantWindow(grant ?? null, work.grantVersion)) promotion.append = 'deferred:external_grant_not_valid';
      else if (!await options.publicationBindingAvailable()) promotion.append = 'deferred:external_publish_binding_missing';
      else {
        const delivery = await store.getDelivery(deliveryId);
        // v0.5 E04: a v2 revision is the frozen template rendered from the same snapshot the publisher
        // will re-derive, so the append is byte-identical and never widens scope. Legacy keeps its text.
        const body = grant?.protocol === 'optracall-work/v2'
          ? renderExternalWorkIssue(grant, work, promotion.revision, 'issue-comment', { fromRevision: promotion.revision - 1, deliveryId, deliveryHash: review.deliveryHash, reason: review.reason })
          : [
            `[OptraCall 补充要求] work ${workId} 修订 ${promotion.revision - 1}→${promotion.revision}`,
            `引用旧交付 ${deliveryId} manifest ${delivery?.manifestHash ?? review.deliveryHash}`,
            `补充要求：${review.reason}`,
            '旧交付保留可回看；旧领取已失去有效资格，新的有效领取按新修订执行；补充不扩大目标、执行者、资产与授权范围。',
          ].join('\n');
        try {
          const result = await dispatch.publish(projectId, taskId, { workId, revision: promotion.revision, action: 'issue-comment', body });
          promotion.append = `published:${result.attempt.status}`;
        } catch (error) {
          // The local promotion stays; the append fact is reported as it failed.
          promotion.append = `failed:${error instanceof ExternalWorkError ? error.code : 'external_publish_failed'}`;
        }
      }
    }
    return {
      content: [{ type: 'text', text: JSON.stringify({ reviewId: review.reviewId, decision: review.decision, workId, deliveryId, promotion: promotion ?? null }) }],
      details: {
        type: 'optracall.external-delivery-review', reviewId: review.reviewId, decision: review.decision,
        workId, deliveryId, promotion: promotion ?? null,
      },
    };
  }

  return async (action, input, context) => {
    live(context);
    if (!EXTERNAL_AGENT_ACTIONS.includes(action)) throw new ExternalWorkError('external_agent_action_invalid', 400);
    switch (action) {
      case 'propose': {
        await options.assertOwner(true);
        live(context);
        let proposal;
        try {
          proposal = parseExternalWorkProposal(input);
        } catch (error) {
          if (!(error instanceof ExternalWorkError)) throw error;
          // Issue #167 R2/R5: a failed preparation is a structured tool error, not a silent
          // non-result and not a success suggestion. `isError` keeps it out of the "prepared"
          // state in the original conversation, and code/field let the same Agent self-correct.
          const field = error instanceof ExternalProposalError ? error.field : undefined;
          const code = error instanceof ExternalProposalError ? error.code
            : error.code === 'external_proposal_too_large' ? error.code
              : 'external_proposal_invalid';
          // Issue #167 R6.2: the failure carries the same request identity as a success, so the UI
          // can attribute it to this run and an older failure never masquerades as this round's.
          const failure = {
            type: 'optracall.external-work-proposal-error', code,
            ...(field === undefined ? {} : { field }),
            requestId: context.requestId,
            message: error.code === 'external_proposal_too_large'
              ? '外派建议内容过大（超过单次工具结果上限）；请缩小 goal/scope/forbidden/deliveryCriteria 或摘录数量后重试。'
              : error.message,
          };
          return { content: [{ type: 'text', text: JSON.stringify(failure) }], details: failure, isError: true };
        }
        if (options.restrictedZeroExcerpt && (proposal.disclosureRefs?.length ?? 0) > 0) {
          const failure = {
            type: 'optracall.external-work-proposal-error',
            code: 'external_zero_excerpt_required',
            requestId: context.requestId,
            message: '受限会员包消费项目仅支持零摘录外派，不能附带任何资料摘录或资产引用；请改为抽象任务描述后重试。',
          };
          return { content: [{ type: 'text', text: JSON.stringify(failure) }], details: failure, isError: true };
        }
        const payload = { type: 'optracall.external-work-proposal', projectId, taskId, proposal, requestId: context.requestId, sessionId: context.sessionId, toolCallId: context.toolCallId };
        if (JSON.stringify(payload).length > MAX_TEXT_CHARS) {
          const failure = { type: 'optracall.external-work-proposal-error', code: 'external_proposal_too_large', requestId: context.requestId, message: '外派建议内容过大（超过单次工具结果上限）；请缩小 goal/scope/forbidden/deliveryCriteria 或摘录数量后重试。' };
          return { content: [{ type: 'text', text: JSON.stringify(failure) }], details: failure, isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(payload) }], details: payload };
      }
      case 'work-read': return readWorks(input, context);
      case 'publish': return publish(input, context);
      case 'delivery-read': return readDelivery(input, context);
      case 'review': return reviewDelivery(input, context);
    }
  };
}
