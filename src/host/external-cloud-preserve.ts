/**
 * v0.5 E06/E07：云端可信交付的本地字节保全（spec §6.3/§7/§8、AB11/AB12/AB13/AB16、R2-02/04/05）。
 *
 * 职责边界：拉取（ExternalCloudPull）只负责读取并固定云端可信状态投影；本模块在快照 finish 成功之后、
 * 同一次点击内、但状态分离地做"本地文件保全"——按可信原提交事实取得固定字节，校验后保存到 Host 分配的
 * external-delivery 路径，并把原 Agent 的真实交付正文一并落账。保全失败绝不影响已保存的快照；快照成功也
 * 不代表保全成功（两者分别展示）。
 *
 * 关键不变式：
 * - 仅对 proofStatus==='verified' 的快照保全；unproven/invalid → skipped:'unproven'，零读取零写入
 *   （spec L123：伪造/缺失证明仍待核，绝不假保全）。
 * - 评论正文按云端记录的 inputCommentId 在本轮 comments 中定位，重算 requestHash/commentTextSha256 必须
 *   与云端可信记录一致；找不到/不一致 → unknown（comment_missing/comment_hash_mismatch），绝不假成功。
 * - 文件字节只经原 connector 的 get_file_contents（固定 40 位 commit + 安全 path）读取，解码后 bytes/sha256
 *   必须与清单一致；任一缺失/错 hash/超限 → failed，且本交付已写入的文件全部清理，绝不留半成品。
 * - relativePath 只在台账与磁盘之间使用，绝不进入任何 Agent 可见输出（delivery-read 只出 logicalPath）。
 * - 完整内容幂等：同一 idempotencyKey（云端 requestId）已落账则复用原记录、磁盘不重复写。
 * - 本地晚拉取只核当前读权与字节：late 直接复制云端，绝不以当前时刻改判已按时接受的提交。
 * - 云端终止后续资格（accepted/rejected/cancelled/expired，或 claim 非 active）时，本地仍 active 的领取一律
 *   失效为 revoked（cloud_claim_ended），终止旧 claim/遗留资格；迟到交付仍按历史保全。
 *
 * 真实 GitHub MCP get_file_contents 输出形状未验证（NOT_RUN）；映射按官方 REST/MCP 语义，形状不符失败关闭。
 */
import { createHash } from 'node:crypto';
import { mkdir, open, rename, rm, unlink } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { ExternalWorkError, externalId } from './external-work-types.ts';
import type { CloudPreserveReport, CloudPreserveReportEntry, CloudPullSnapshot, CloudPullSnapshotDelivery } from './external-work-types.ts';
import type { ExternalWorkStore } from './external-work-store.ts';
import type { HostReadRequest, HostReadResult } from './service-connection-manager.ts';
import { unwrapToolResult, type CloudPullContext, type CloudPullRead } from './external-cloud-pull.ts';
import type { CloudDeliveryRecord, CloudHistoryEntry, CloudIssueComment, CloudWorkState } from './cloud-work-receiver/types.ts';
import { TERMINAL_CLOUD_WORK_PHASES } from './cloud-work-receiver/types.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment } from './external-work-v2.ts';
import type { ExternalWorkV2File } from './external-work-v2.ts';
import { validDeliveryPath } from './external-delivery.ts';

/** 与 external-work-v2 的交付限额一致（取低者）：单件 20MiB、总计 50MiB、最多 20 件。 */
export const CLOUD_PRESERVE_LIMITS = Object.freeze({ maxFiles: 20, maxSingleFileBytes: 20 * 1024 * 1024, maxTotalBytes: 50 * 1024 * 1024 });

export type PreserveReportEntry = CloudPreserveReportEntry;
export type PreserveReport = CloudPreserveReport;

/**
 * preserve 依赖入参。除简报列出的 workId/snapshot/comments/read/context/isCurrentRound 外，额外携带本轮
 * 读取到的可信云端状态 cloudState：E05 快照投影（CloudPullSnapshotDelivery）只含 deliveryId/stateCommit/seq/
 * acceptedAt/commentCreatedAt/late/files，缺少 §3/§5 必需的云端可信 CloudDeliveryRecord 字段（claimId/requestId/
 * requestHash/revision/epoch/facts/commentTextSha256/inputCommentId）。这些是"云端记录"的唯一可信来源，绝不能
 * 从可能被编辑的当前评论自证，故由拉取把已读到的 cloudState 一并交给保全（见交接回报的偏离说明）。
 */
export type CloudPreserveInput = {
  workId: string;
  snapshot: CloudPullSnapshot;
  comments: CloudIssueComment[];
  cloudState: CloudWorkState;
  read: CloudPullRead;
  context: CloudPullContext;
  isCurrentRound: () => boolean;
  /** Same original work-policy gate as pull; re-admit around each byte read/write. */
  canPreserve?: () => Promise<boolean>;
};
export type CloudPreserveFn = (input: CloudPreserveInput) => Promise<PreserveReport>;

const sha256 = (value: string | Buffer): string => createHash('sha256').update(value).digest('hex');
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** 交付逻辑存储相对路径（dataRoot/external-delivery 之下）；workId/deliveryId 必须是安全单段名。 */
export function cloudDeliveryRelativePath(workId: string, deliveryId: string, logicalPath: string): string {
  return `${workId}/${deliveryId}/${logicalPath}`;
}
function safeSegment(value: string): boolean {
  return value.length > 0 && value.length <= 100 && !value.includes('/') && !value.includes('\\') && value !== '.' && value !== '..' && !/[\u0000-\u001f\u007f]/.test(value);
}

/** 从评论自由正文里提取 http(s) 链接（仅登记，绝不下载）。 */
function extractLinks(text: string): string[] {
  const found = [...text.matchAll(/https?:\/\/[^\s<>"')\]]+/g)].map(match => match[0]);
  return [...new Set(found)].slice(0, 20);
}
function containsOnlyLinks(text: string): boolean {
  const rest = text.replace(/\[[^\]]*\]\(https?:\/\/[^\s)]+\)/g, '')
    .replace(/https?:\/\/[^\s<>"')\]]+/g, '').replace(/[\s<>()[\].,;:!?，。；：！、]/g, '');
  return rest.length === 0;
}
function linkLogicalPath(url: string, index: number): string {
  try {
    const parsed = new URL(url);
    const last = parsed.pathname.split('/').filter(Boolean).pop();
    return last && validDeliveryPath(last) ? last : `external-link-${index + 1}`;
  } catch { return `external-link-${index + 1}`; }
}

export type ExternalCloudPreserveOptions = { store: ExternalWorkStore; dataRoot: string; now?: () => number };

/**
 * 云端交付保全器。Host 装配一个实例并把它的方法作为 ExternalCloudPull 的 preserve 依赖注入。
 * 每次成功拉取后调用一次 preserve()；实例无状态（活动轮次由拉取的 isCurrentRound 提供）。
 */
export class ExternalCloudPreserve {
  readonly #store: ExternalWorkStore;
  readonly #root: string;
  readonly #now: () => number;

  constructor(options: ExternalCloudPreserveOptions) {
    if (!options || typeof options.store !== 'object' || typeof options.dataRoot !== 'string' || !options.dataRoot.length) throw new ExternalWorkError('cloud_preserve_invalid', 400);
    this.#store = options.store;
    this.#root = path.join(options.dataRoot, 'external-delivery');
    this.#now = options.now ?? (() => Date.now());
  }

  async preserve(input: CloudPreserveInput): Promise<PreserveReport> {
    const report: PreserveReport = { processed: [] };
    // 仅对可信证明的快照保全；unproven/invalid 零读取零写入（spec L123）。
    if (input.snapshot.proofStatus !== 'verified') { report.skipped = 'unproven'; return report; }
    await this.#assertCurrent(input);

    const workId = externalId(input.workId);
    const work = await this.#store.getWork(workId);
    if (!work) { report.skipped = 'no-deliveries'; return report; }
    const grant = await this.#store.getGrant(work.grantId);
    const repositoryId = grant && grant.grantVersion === work.grantVersion ? grant.repository.stableId : null;
    const owner = { projectId: work.projectId, taskId: work.taskId };
    await this.#assertCurrent(input);

    // E07 §11：云端终止后续资格时，本地仍 active 的领取一律失效（同一轮内，与是否有新交付无关）。
    await this.#revokeTerminatedClaims(input.cloudState, workId);

    if (input.snapshot.deliveries.length === 0) { report.skipped = 'no-deliveries'; return report; }
    for (const snapDelivery of input.snapshot.deliveries) {
      if (!input.isCurrentRound()) break; // 被新一轮接管：停止写入，绝不用迟到结果覆盖
      if (input.context.signal?.aborted) break;
      try {
        await this.#preserveOne(input, snapDelivery, owner, repositoryId, workId, report);
      } catch (error) {
        // 单个交付保全失败不影响其他交付与已保存快照；如实记 failed（绝不假成功）。
        report.processed.push({ deliveryId: snapDelivery.deliveryId, preservation: 'failed', reason: error instanceof ExternalWorkError ? error.code : 'save_failed', files: 0, bytes: 0 });
      }
    }
    return report;
  }

  /** 云端 phase 终局或 claim 非 active → 本地 active 领取失效为 revoked（cloud_claim_ended）。 */
  async #revokeTerminatedClaims(cloudState: CloudWorkState, workId: string): Promise<void> {
    const phaseTerminated = (TERMINAL_CLOUD_WORK_PHASES as readonly string[]).includes(cloudState.phase);
    const retain = !phaseTerminated && cloudState.claim?.status === 'active' ? cloudState.claim : undefined;
    await this.#store.revokeActiveClaimsForCloudEnd(workId, 'cloud_claim_ended', retain);
  }

  async #preserveOne(input: CloudPreserveInput, snap: CloudPullSnapshotDelivery, owner: { projectId: string; taskId: string }, repositoryId: string | null, workId: string, report: PreserveReport): Promise<void> {
    const deliveryId = snap.deliveryId;
    // 1) 定位云端可信记录（按时交付在 state.deliveries；迟到交付在 history 的 late-delivery）。
    const record = input.cloudState.deliveries.find(item => item.deliveryId === deliveryId);
    const lateEntry = record ? undefined : input.cloudState.history.find(item => item.kind === 'late-delivery' && isRecord(item.detail) && item.detail.deliveryId === deliveryId);
    if (!record && !lateEntry) { report.processed.push({ deliveryId, preservation: 'unknown', reason: 'comment_missing', files: 0, bytes: 0 }); return; }

    const trusted = record
      ? { claimId: record.claimId, requestId: record.requestId, requestHash: record.requestHash, revision: record.revision, epoch: record.epoch, facts: record.facts, commentTextSha256: record.commentTextSha256, inputCommentId: record.inputCommentId as number | undefined, files: record.files ?? [] }
      : this.#fromLateEntry(lateEntry!, input.cloudState.revision);

    // 2) 定位并核验交付评论正文（§3）：找不到/不一致 → unknown，绝不假成功、不保文件。
    const comment = trusted.inputCommentId !== undefined
      ? input.comments.find(item => item.id === trusted.inputCommentId)
      : this.#findCommentByDeliveryId(input.comments, deliveryId);
    if (!comment) { report.processed.push({ deliveryId, preservation: 'unknown', reason: 'comment_missing', files: 0, bytes: 0 }); return; }
    let parsed;
    try { parsed = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: comment.user.id, body: comment.body }); }
    catch { report.processed.push({ deliveryId, preservation: 'unknown', reason: 'comment_missing', files: 0, bytes: 0 }); return; }
    if (parsed.action !== 'deliver' || parsed.deliveryId !== deliveryId) { report.processed.push({ deliveryId, preservation: 'unknown', reason: 'comment_missing', files: 0, bytes: 0 }); return; }
    const recomputedRequestHash = externalWorkV2RequestHash(parsed);
    if (recomputedRequestHash !== trusted.requestHash || parsed.commentTextSha256 !== trusted.commentTextSha256) {
      report.processed.push({ deliveryId, preservation: 'unknown', reason: 'comment_hash_mismatch', files: 0, bytes: 0 });
      return;
    }
    const inputCommentId = comment.id;
    const body = { commentId: inputCommentId, text: parsed.commentText, sha256: parsed.commentTextSha256 };
    const cloud = { stateCommit: snap.stateCommit, seq: snap.seq, acceptedAt: snap.acceptedAt, commentCreatedAt: snap.commentCreatedAt, inputCommentId };
    const facts = trusted.facts ?? { done: [], notDone: [], failed: [], unknown: [] };

    // 完整内容幂等：已落账（preserved/link-only）则复用原记录、磁盘不重复写。
    const existing = await this.#store.findDeliveryByIdempotencyKey(trusted.requestId);
    await this.#assertCurrent(input);
    if (existing && existing.workId === workId && (existing.preservation === 'preserved' || existing.preservation === 'link-only')) {
      const bytes = (existing.storage ?? []).reduce((sum, entry) => sum + entry.bytes, 0);
      report.processed.push({ deliveryId, preservation: existing.preservation, files: existing.storage?.length ?? existing.links?.length ?? 0, bytes });
      return;
    }

    // A comment is itself a supported delivery. URLs inside a report are never
    // fetched and do not turn its readable body into an attachment-only receipt.
    const manifest = snap.files;
    if (manifest.length === 0) {
      const urls = extractLinks(parsed.commentText);
      const onlyLinks = urls.length > 0 && containsOnlyLinks(parsed.commentText);
      const hasBody = parsed.commentText.trim().length > 0 || Object.values(facts).some(items => items.some(item => item.trim().length > 0));
      if (!onlyLinks && hasBody) {
        await this.#assertCurrent(input);
        await this.#store.recordDelivery({
          deliveryId, workId, revision: trusted.revision, claimId: trusted.claimId, idempotencyKey: trusted.requestId, manifestHash: trusted.requestHash,
          preservation: 'preserved', storage: [], facts, assetsUsed: [], late: snap.late, createdAt: snap.acceptedAt, pulledAt: new Date(this.#now()).toISOString(), body, cloud,
        }, () => this.#assertCurrent(input));
        report.processed.push({ deliveryId, preservation: 'preserved', files: 0, bytes: 0 });
        return;
      }
      if (urls.length === 0) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'missing_pieces', files: 0, bytes: 0 }); return; }
      const links = urls.map((url, index) => ({ logicalPath: linkLogicalPath(url, index), url }));
      await this.#assertCurrent(input);
      await this.#store.recordDelivery({
        deliveryId, workId, revision: trusted.revision, claimId: trusted.claimId, idempotencyKey: trusted.requestId, manifestHash: trusted.requestHash,
        preservation: 'link-only', links, facts, assetsUsed: [], late: snap.late, createdAt: snap.acceptedAt, pulledAt: new Date(this.#now()).toISOString(), body, cloud,
      }, () => this.#assertCurrent(input));
      report.processed.push({ deliveryId, preservation: 'link-only', files: links.length, bytes: 0 });
      return;
    }

    // 4) 固定提交文件字节：全量下载并校验后才落盘；任一缺失/错 hash/超限 → failed 且零半成品。
    if (!repositoryId || !safeSegment(workId) || !safeSegment(deliveryId)) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'missing_pieces', files: 0, bytes: 0 }); return; }
    if (manifest.length > CLOUD_PRESERVE_LIMITS.maxFiles) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'file_too_large', files: 0, bytes: 0 }); return; }
    let totalBytes = 0;
    for (const file of manifest) { if (file.bytes > CLOUD_PRESERVE_LIMITS.maxSingleFileBytes) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'file_too_large', files: 0, bytes: 0 }); return; } totalBytes += file.bytes; }
    if (totalBytes > CLOUD_PRESERVE_LIMITS.maxTotalBytes) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'file_too_large', files: 0, bytes: 0 }); return; }

    const prepared: Array<{ logicalPath: string; sha256: string; bytes: number; mediaType: string | undefined; data: Buffer }> = [];
    for (const file of manifest) {
      if (!validDeliveryPath(file.logicalPath) || !/^[a-f0-9]{40}$/i.test(file.commit)) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'missing_pieces', files: 0, bytes: 0 }); return; }
      const data = await this.#readBlob(input, owner, repositoryId, file, trusted.files);
      if (data === null) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'missing_pieces', files: 0, bytes: 0 }); return; }
      if (data.length !== file.bytes) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'content_hash_mismatch', files: 0, bytes: 0 }); return; }
      if (sha256(data) !== file.sha256) { report.processed.push({ deliveryId, preservation: 'failed', reason: 'content_hash_mismatch', files: 0, bytes: 0 }); return; }
      const mediaType = trusted.files.find(item => item.path === file.logicalPath)?.mediaType;
      prepared.push({ logicalPath: file.logicalPath, sha256: file.sha256, bytes: file.bytes, mediaType, data });
    }

    // 落盘（先全量校验通过）；写入中途失败 → 清理本交付目录，failed(save_failed)，零半成品。
    const deliveryDir = path.join(this.#root, workId, deliveryId);
    try {
      await this.#assertCurrent(input);
      await this.#writeDelivery(deliveryDir, prepared, input);
      await this.#assertCurrent(input);
    } catch {
      await rm(deliveryDir, { recursive: true, force: true }).catch(() => {});
      report.processed.push({ deliveryId, preservation: 'failed', reason: 'save_failed', files: 0, bytes: 0 });
      return;
    }
    const storage = prepared.map(file => ({ logicalPath: file.logicalPath, relativePath: cloudDeliveryRelativePath(workId, deliveryId, file.logicalPath), sha256: file.sha256, bytes: file.bytes, ...(file.mediaType === undefined ? {} : { mediaType: file.mediaType }) }));
    try {
      await this.#assertCurrent(input);
      await this.#store.recordDelivery({
        deliveryId, workId, revision: trusted.revision, claimId: trusted.claimId, idempotencyKey: trusted.requestId, manifestHash: trusted.requestHash,
        preservation: 'preserved', storage, facts, assetsUsed: [], late: snap.late, createdAt: snap.acceptedAt, pulledAt: new Date(this.#now()).toISOString(), body, cloud,
      }, () => this.#assertCurrent(input));
    } catch (error) {
      // 落账失败（如冲突）：清理已写字节，绝不留半成品；冲突错误原样抛出由上层记 failed。
      await rm(deliveryDir, { recursive: true, force: true }).catch(() => {});
      if (error instanceof ExternalWorkError && error.code === 'external_delivery_conflict') throw error;
      report.processed.push({ deliveryId, preservation: 'failed', reason: 'save_failed', files: 0, bytes: 0 });
      return;
    }
    report.processed.push({ deliveryId, preservation: 'preserved', files: prepared.length, bytes: totalBytes });
  }

  #fromLateEntry(entry: CloudHistoryEntry, revision: number): { claimId: string; requestId: string; requestHash: string; revision: number; epoch: number; facts?: CloudDeliveryRecord['facts']; commentTextSha256: string; inputCommentId: number | undefined; files: ExternalWorkV2File[] } {
    const detail = entry.detail as Record<string, unknown>;
    const text = (key: string): string => typeof detail[key] === 'string' ? detail[key] as string : '';
    const files = Array.isArray(detail.files) ? (detail.files as unknown[]).filter(isRecord).map(item => ({ repo: String(item.repo ?? ''), commit: String(item.commit ?? ''), path: String(item.path ?? ''), bytes: Number(item.bytes ?? 0), sha256: String(item.sha256 ?? ''), mediaType: String(item.mediaType ?? '') })) : [];
    return {
      claimId: text('claimId'), requestId: text('requestId'), requestHash: text('requestHash'), revision, epoch: Number(detail.epoch ?? 1),
      facts: isRecord(detail.facts) ? detail.facts as CloudDeliveryRecord['facts'] : undefined,
      commentTextSha256: text('commentTextSha256'), inputCommentId: undefined, files,
    };
  }

  #findCommentByDeliveryId(comments: CloudIssueComment[], deliveryId: string): CloudIssueComment | undefined {
    for (const comment of comments) {
      if (!comment.body.includes('optracall-work/v2')) continue;
      try { const parsed = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: comment.user.id, body: comment.body }); if (parsed.action === 'deliver' && parsed.deliveryId === deliveryId) return comment; }
      catch { /* 非交付评论：跳过 */ }
    }
    return undefined;
  }

  /** 经原 connector 的 get_file_contents（固定 commit + 安全 path）读取字节；形状不符/拒绝/超限一律 null（失败关闭）。 */
  async #readBlob(input: CloudPreserveInput, owner: { projectId: string; taskId: string }, repositoryId: string, file: CloudPullSnapshotDelivery['files'][number], trustedFiles: ExternalWorkV2File[]): Promise<Buffer | null> {
    await this.#assertCurrent(input);
    // 文件必须来自原授权仓库（清单 repo 与授权仓库一致），绝不通向任意外链。
    const repo = trustedFiles.find(item => item.path === file.logicalPath)?.repo;
    if (repo && repo.toLowerCase() !== repositoryId.toLowerCase()) return null;
    const hostContext = { ...(input.context.signal ? { signal: input.context.signal } : {}), ...(input.context.hostContext?.assertCurrent ? { assertCurrent: input.context.hostContext.assertCurrent } : {}) };
    const request: HostReadRequest = { repositoryId, tool: 'github_evidence', method: 'file', path: file.logicalPath, sha: file.commit.toLowerCase(), hostContext };
    let result: HostReadResult;
    try { result = await input.read(owner, request); }
    catch { return null; }
    await this.#assertCurrent(input);
    if (result.outcome === 'rejected') return null;
    let payload: unknown;
    try { payload = unwrapToolResult(result.value); } catch { return null; }
    if (!isRecord(payload)) return null;
    const encoding = typeof payload.encoding === 'string' ? payload.encoding : undefined;
    const raw = typeof payload.content === 'string' ? payload.content : null;
    if (raw === null || encoding !== 'base64') return null;
    const data = Buffer.from(raw, 'base64');
    if (data.length > CLOUD_PRESERVE_LIMITS.maxSingleFileBytes) return null;
    return data;
  }

  /** 原子写盘：目录 0700、文件 0600（tmp O_EXCL|O_NOFOLLOW → write+fsync → rename）。 */
  async #writeDelivery(deliveryDir: string, files: Array<{ logicalPath: string; data: Buffer }>, input: CloudPreserveInput): Promise<void> {
    await this.#safeDirectory(deliveryDir);
    for (const file of files) {
      await this.#assertCurrent(input);
      const target = path.join(deliveryDir, ...file.logicalPath.split('/'));
      const resolved = path.resolve(target);
      if (!resolved.startsWith(path.resolve(deliveryDir) + path.sep)) throw new ExternalWorkError('external_delivery_unsafe', 503); // 路径穿越防护
      await this.#safeDirectory(path.dirname(target));
      const temporary = path.join(path.dirname(target), `.preserve-${createHash('sha256').update(file.logicalPath).digest('hex').slice(0, 12)}.tmp`);
      let handle;
      try {
        handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
        await this.#assertCurrent(input);
        await handle.writeFile(file.data);
        await handle.sync();
        await handle.close();
        handle = undefined;
        await this.#assertCurrent(input);
        await rename(temporary, target);
      } finally { await handle?.close(); await unlink(temporary).catch(() => {}); }
    }
  }

  async #safeDirectory(directory: string): Promise<void> {
    await mkdir(directory, { recursive: true, mode: 0o700 });
  }

  async #assertCurrent(input: CloudPreserveInput): Promise<void> {
    if (!input.isCurrentRound() || input.context.signal?.aborted) throw new ExternalWorkError('cancelled', 409);
    if (input.canPreserve && !await input.canPreserve()) throw new ExternalWorkError('external_profile_forbidden', 403);
    if (!input.isCurrentRound() || input.context.signal?.aborted) throw new ExternalWorkError('cancelled', 409);
  }
}
