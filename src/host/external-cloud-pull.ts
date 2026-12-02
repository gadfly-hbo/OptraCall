/**
 * v0.5 E05：一键有界手动拉取（spec §6.3/§6.4、AB08/AB10/AB15/AB16、protocol-and-ledger-design §5）。
 *
 * 本地默认零状态轮询；只有一次显式点击才发起一轮**有界、可取消**的只读拉取：读取准确工单的
 * Issue/评论/云端可信状态，校验来源与身份，去重保存云端投影，绝不 dispatch、不写评论、不重新 claim、
 * 不调模型、不通知续接。所有读取只经原 connector 的 Host-only 有界读（ServiceConnectionManager.dispatchHostRead，
 * 由 Host 注入的 read seam 承载），不新建任何 GitHub HTTP 客户端。
 *
 * 云端是 work/claim/epoch/lease/按时性的唯一权威；本地只保存"该次读取"的有来源投影：
 * - 失败/取消/限额只更新 lastAttempt，绝不覆盖旧成功快照与旧时间（不清空成"无人领取/无交付"）。
 * - 晚拉取不改判迟到：late 直接来自云端 state，本地只另记实际 pulledAt。
 * - 账号/仓库/授权变化立即阻止或返回，不切换身份；epoch 变化返回 binding_changed 且零部分写入。
 * - 同一 workId 同步中再次拉取返回 sync_in_progress；取消后允许新一轮；被取消/迟到的旧轮次在任何
 *   await 之后核对"自己是否仍是活动轮次且未中止"，否则静默丢弃结果、不写台账。
 * - 维护者一次性接入的 receiver config 缺失（产品默认 null）时快照照常保存但 proofStatus='unproven'。
 *
 * 真实 GitHub MCP 输出形状未验证（NOT_RUN）：适配器映射按官方 REST/MCP 语义构造，隔离测试用合成形状。
 */
import { createHash, randomUUID } from 'node:crypto';
import { ExternalWorkError, externalId } from './external-work-types.ts';
import type {
  CloudPreserveReport, CloudPullAttempt, CloudPullFailureReason, CloudPullRecord, CloudPullSnapshot,
  CloudPullSnapshotDelivery, PublicationAttempt,
} from './external-work-types.ts';
import type { ExternalWorkStore } from './external-work-store.ts';
import type { HostReadRequest, HostReadResult } from './service-connection-manager.ts';
import { CloudWorkReceiver } from './cloud-work-receiver/receiver.ts';
import { readCloudStateBase, findCommitBySeq } from './cloud-work-receiver/cas.ts';
import type {
  CloudIssueComment, CloudIssueView, CloudReceiverContext, CloudWorkReceiverConfig, CloudWorkState,
} from './cloud-work-receiver/types.ts';
import { CLOUD_WORK_STATE_REF } from './cloud-work-receiver/types.ts';
import { parseOptraCallWorkV2Register } from './external-work-v2.ts';
import type { PublicationProbe } from './external-publish.ts';
import type { CloudPreserveFn, PreserveReport } from './external-cloud-preserve.ts';
import { createGithubCloudReadAdapter } from './cloud-work-receiver/connector-read.ts';
import { cloudAncestorOrSelf } from './cloud-work-receiver/verified-state.ts';

/** 每类读取的硬上限（spec §6.3：请求有界、可分页；不是持续循环）。 */
export const MAX_COMMENT_PAGES = 5;
export const PER_PAGE = 100;
/** Total state/proof read budget; each single-parent history walk also has its own hard bound. */
export const MAX_TOTAL_REQUESTS = 4000;

const sha256 = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Host-only 读 seam：server 侧据 owner 解析该 Task 的 GitHub 绑定并调用 dispatchHostRead；本模块只见请求/结果。 */
export type CloudPullRead = (owner: { projectId: string; taskId: string }, request: HostReadRequest) => Promise<HostReadResult>;
export type CloudPullBinding = { connectionId: string; accountId: string; repositories: readonly string[] };
export type CloudPullResolveBinding = (projectId: string, taskId: string) => Promise<CloudPullBinding | undefined>;

export type CloudPullContext = { signal?: AbortSignal; hostContext?: { assertCurrent?(): void } };
export type CloudPullOutcome =
  | { status: 'succeeded'; snapshot: CloudPullSnapshot; record: CloudPullRecord; report?: { preserve?: PreserveReport } }
  | { status: 'failed'; reason: CloudPullFailureReason; record?: CloudPullRecord; requests: number }
  | { status: 'cancelled'; record?: CloudPullRecord; requests: number };

type Deps = {
  store: ExternalWorkStore;
  read: CloudPullRead;
  resolveBinding: CloudPullResolveBinding;
  /** 维护者一次性接入的可信 receiver 配置；产品默认 null（proofStatus 记为 unproven）。 */
  receiverConfig: (context?: CloudReceiverContext) => Promise<CloudWorkReceiverConfig | null>;
  /**
   * UNKNOWN 发布的只读核定（server 侧接到现有 externalPublisher.reconcile）；probe 由本模块
   * 用本轮实际读到的 Issue/评论数据构造，找不到准确匹配保持 unknown，绝不重发。
   */
  reconcilePublication?: (input: { operationId: string; author: string; probe: PublicationProbe }) => Promise<unknown>;
  /** 仅当交付 preservation==='preserved' && late!==true 时才可能被调用；v0.5 E08 起由 server 接线（登记收件事实并按授权通知原 owner）。 */
  onDeliveryPulled?: (input: { workId: string; deliveryId: string }) => Promise<void>;
  /**
   * v0.5 E06：快照 finish 成功之后、同一次点击内（但状态分离）执行的本地字节保全。保全失败绝不影响
   * 已保存的快照；仅对 proofStatus==='verified' 的快照保全。报告随 pull 响应一起返回（report.preserve）。
   */
  preserve?: CloudPreserveFn;
  /** AC10/AC11: true when a restricted member-pack work's policy is revoked/unverified; pull only audits publication/cancel receipts and NEVER preserves new delivery bodies or triggers Agent resume. */
  auditOnly?: (projectId: string, taskId: string, workId: string) => Promise<boolean>;
  /** AC10: invoked when an audit-only pull reconciles a previously UNKNOWN publication anchor so the Host can attempt the one-time finite cancel. */
  onAnchorReconciledWhileAuditOnly?: (input: { projectId: string; taskId: string; workId: string }) => Promise<void>;
  now?: () => number;
  roundId?: () => string;
};

/** MCP CallToolResult 稳健解包：structuredContent → data → result → content[] 文本 JSON；形状不符失败关闭。 */
export function unwrapToolResult(value: unknown): unknown {
  if (isRecord(value)) {
    if (value.isError === true) throw new ExternalWorkError('cloud_read_shape_invalid', 502);
    if (value.structuredContent !== undefined && value.structuredContent !== null) return value.structuredContent;
    if (value.data !== undefined && value.data !== null) return value.data;
    if (value.result !== undefined && value.result !== null) return value.result;
    if (Array.isArray(value.content)) {
      for (const part of value.content) {
        if (isRecord(part)) {
          const text = part.type === 'text' ? part.text : part.type === 'resource' && isRecord(part.resource) ? part.resource.text : undefined;
          if (typeof text !== 'string') continue;
          try { return JSON.parse(text); } catch { /* Protocol prose is not evidence. */ }
        }
      }
    }
  }
  throw new ExternalWorkError('cloud_read_shape_invalid', 502);
}

function asText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
/** 40-hex commit sha（大小写不敏感，归一为小写）。 */
function asCommitSha(value: unknown): string | null {
  return typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value) ? value.toLowerCase() : null;
}

type InflightEntry = { roundId: string; signal?: AbortSignal };

/**
 * 一键有界手动拉取编排器。Host 每次装配一个实例；每次点击调用一次 pull()。
 * 实例内维护 per-workId 的活动轮次表以实现"不重叠、取消后允许新一轮、迟到响应不覆盖"。
 */
export class ExternalCloudPull {
  readonly #store: ExternalWorkStore;
  readonly #read: CloudPullRead;
  readonly #resolveBinding: CloudPullResolveBinding;
  readonly #receiverConfig: (context?: CloudReceiverContext) => Promise<CloudWorkReceiverConfig | null>;
  readonly #reconcilePublication?: Deps['reconcilePublication'];
  readonly #onDeliveryPulled?: Deps['onDeliveryPulled'];
  readonly #preserve?: Deps['preserve'];
  readonly #auditOnly?: Deps['auditOnly'];
  readonly #onAnchorReconciledWhileAuditOnly?: Deps['onAnchorReconciledWhileAuditOnly'];
  readonly #now: () => number;
  readonly #roundId: () => string;
  readonly #inflight = new Map<string, InflightEntry>();

  constructor(deps: Deps) {
    if (!deps || typeof deps.read !== 'function' || typeof deps.resolveBinding !== 'function' || typeof deps.receiverConfig !== 'function') {
      throw new ExternalWorkError('cloud_pull_invalid', 400);
    }
    this.#store = deps.store;
    this.#read = deps.read;
    this.#resolveBinding = deps.resolveBinding;
    this.#receiverConfig = deps.receiverConfig;
    this.#reconcilePublication = deps.reconcilePublication;
    this.#onDeliveryPulled = deps.onDeliveryPulled;
    this.#preserve = deps.preserve;
    this.#auditOnly = deps.auditOnly;
    this.#onAnchorReconciledWhileAuditOnly = deps.onAnchorReconciledWhileAuditOnly;
    this.#now = deps.now ?? (() => Date.now());
    this.#roundId = deps.roundId ?? (() => randomUUID());
  }

  /** 只读视图：某 work 的上次成功投影与上次尝试（供 GET 路由）。 */
  async view(workId: string): Promise<{ lastSuccess: CloudPullSnapshot | null; lastAttempt: CloudPullAttempt | null; preserve: CloudPreserveReport | null }> {
    const record = await this.#store.getCloudPull(externalId(workId));
    return { lastSuccess: record?.lastSuccess ?? null, lastAttempt: record?.lastAttempt ?? null, preserve: record?.preserve ?? null };
  }

  /** 是否存在进行中的（未取消的）拉取轮次；供路由在不启动新轮次时探测重叠。 */
  inProgress(workId: string): boolean {
    const entry = this.#inflight.get(externalId(workId));
    return entry !== undefined && !(entry.signal?.aborted ?? false);
  }

  async pull(projectId: string, taskId: string, workId: string, context: CloudPullContext = {}): Promise<CloudPullOutcome> {
    const owner = { projectId: externalId(projectId), taskId: externalId(taskId) };
    const target = externalId(workId);
    const signal = context.signal;
    const roundId = this.#roundId();
    const startedAt = new Date(this.#now()).toISOString();

    // 不重叠：同一 workId 已有未取消的活动轮次 → sync_in_progress（HTTP 409）。取消后允许新一轮接管。
    const existing = this.#inflight.get(target);
    if (existing && !(existing.signal?.aborted ?? false)) throw new ExternalWorkError('sync_in_progress', 409);
    this.#inflight.set(target, { roundId, ...(signal ? { signal } : {}) });

    const state = { requests: 0, comments: 0, events: 0, saved: 0, duplicates: 0 };
    // 是否仍是本 workId 登记的活动轮次（未被新一轮接管）。用于"迟到响应不覆盖"：被接管即静默丢弃、不写台账。
    const isCurrentRound = (): boolean => this.#inflight.get(target)?.roundId === roundId;

    try {
      const outcome = await this.#run(owner, target, roundId, startedAt, state, context, isCurrentRound);
      return outcome;
    } finally {
      // 仅当自己仍是登记轮次时才清理，避免覆盖接管的新轮次。
      if (this.#inflight.get(target)?.roundId === roundId) this.#inflight.delete(target);
    }
  }

  async #run(
    owner: { projectId: string; taskId: string },
    workId: string,
    roundId: string,
    startedAt: string,
    state: { requests: number; comments: number; events: number; saved: number; duplicates: number },
    context: CloudPullContext,
    isCurrentRound: () => boolean,
  ): Promise<CloudPullOutcome> {
    const signal = context.signal;
    const assertCurrent = context.hostContext?.assertCurrent;
    const store = this.#store;
    // Once narrowed, this whole round remains audit-only even if permission is restored.
    let isAuditOnly = false;
    const checkAuditOnly = async (): Promise<boolean> => {
      isAuditOnly = isAuditOnly || (this.#auditOnly ? Boolean(await this.#auditOnly(owner.projectId, owner.taskId, workId)) : false);
      return isAuditOnly;
    };
    const auditSnapshot = (snapshot: CloudPullSnapshot): CloudPullSnapshot => ({ ...snapshot, claim: null, deliveries: [],
      controlReceipts: snapshot.controlReceipts?.filter(item => publicationsForAudit.has(item.requestId)),
      counts: { ...snapshot.counts, comments: 0, events: 0, saved: 0, duplicates: 0 },
    });
    const publicationsForAudit = new Set<string>();

    // 统一的有界读封装：预算、取消、closing、拒绝映射都在这里，绝不新建 HTTP 客户端。
    const doRead = async (request: Omit<HostReadRequest, 'hostContext'>): Promise<unknown> => {
      if (signal?.aborted) throw new ExternalWorkError('cancelled', 409);
      try { assertCurrent?.(); } catch { throw new ExternalWorkError('host_closing', 503); }
      if (state.requests >= MAX_TOTAL_REQUESTS) throw new ExternalWorkError('budget_exceeded', 409);
      state.requests += 1;
      const result = await this.#read(owner, { ...request, hostContext: { ...(signal ? { signal } : {}), ...(assertCurrent ? { assertCurrent } : {}) } });
      if (result.outcome === 'rejected') throw mapRejection(result.code, signal);
      return unwrapToolResult(result.value);
    };

    // 失败/取消/成功落账：仅当仍是活动轮次时才写；被接管（迟到）轮次静默丢弃、不写台账。
    // 失败或取消只更新 lastAttempt，绝不覆盖旧 lastSuccess；只有 succeeded 带 snapshot 才替换 lastSuccess。
    const finish = async (attempt: CloudPullAttempt, snapshot?: CloudPullSnapshot): Promise<CloudPullOutcome> => {
      if (!isCurrentRound()) {
        return attempt.status === 'cancelled'
          ? { status: 'cancelled', requests: state.requests }
          : { status: 'failed', reason: attempt.reason ?? 'connector_failed', requests: state.requests };
      }
      const persistedAsAudit = await checkAuditOnly();
      if (persistedAsAudit && snapshot) snapshot = auditSnapshot(snapshot);
      let record = await store.recordCloudPull({ workId, attempt, ...(snapshot ? { snapshot } : {}) });
      // The original Store write is asynchronous too. A withdrawal during it must not escape
      // through either the response or the persisted projection. Never overwrite a newer round.
      if (await checkAuditOnly()) {
        if (snapshot) {
          snapshot = auditSnapshot(snapshot);
          if (!persistedAsAudit && isCurrentRound()) record = await store.recordCloudPull({ workId, attempt, snapshot });
        }
        record = { ...record, ...(record.lastSuccess ? { lastSuccess: auditSnapshot(record.lastSuccess) } : {}) };
        delete record.preserve;
      }
      if (attempt.status === 'succeeded' && snapshot) return { status: 'succeeded', snapshot, record };
      if (attempt.status === 'cancelled') return { status: 'cancelled', record, requests: state.requests };
      return { status: 'failed', reason: attempt.reason ?? 'connector_failed', record, requests: state.requests };
    };
    const cancelledAttempt = (): CloudPullAttempt => ({ roundId, status: 'cancelled', reason: 'cancelled', startedAt, finishedAt: new Date(this.#now()).toISOString(), requests: state.requests });
    const fail = (reason: CloudPullFailureReason): Promise<CloudPullOutcome> =>
      finish({ roundId, status: 'failed', reason, startedAt, finishedAt: new Date(this.#now()).toISOString(), requests: state.requests });
    // await 之后的统一检查点：被接管 → 静默丢弃；已取消但仍是本轮 → 写 lastAttempt=cancelled（item 7）；否则继续。
    const checkpoint = async (): Promise<CloudPullOutcome | null> => {
      if (!isCurrentRound()) return { status: 'cancelled', requests: state.requests };
      if (signal?.aborted) return await finish(cancelledAttempt());
      return null;
    };

    try {
      // —— 前置核对（任一不符即拒绝，零读取；item 5/10）——
      const work = await store.getWork(workId);
      if (!work || work.projectId !== owner.projectId || work.taskId !== owner.taskId) throw new ExternalWorkError('external_work_not_found', 404);
      if (work.status !== 'authorized' && work.status !== 'cancelled') return await fail('work-not-pullable');
      const grant = await store.getGrant(work.grantId);
      if (!grant || grant.grantVersion !== work.grantVersion) return await fail('work-not-pullable');
      if (grant.protocol !== 'optracall-work/v2') return await fail('work-not-pullable'); // legacy 工作不可拉取
      // The external execution window does not expire this Task's permission
      // to read its own historical receipts and on-time preserved delivery.

      const publications = await store.listPublications(workId);
      for (const item of publications) if (item.control?.kind === 'cancel') publicationsForAudit.add(item.control.requestId);
      let anchor = publications.find(item => item.status === 'succeeded' && item.action === 'issue-create' && /^\d+$/.test(item.issueId ?? ''));
      const repositoryId = grant.repository.stableId;

      const binding = await this.#resolveBinding(owner.projectId, owner.taskId);
      if (!binding) return await fail('account_changed');
      const boundRepos = new Set(binding.repositories.map(item => item.toLowerCase()));
      if (!boundRepos.has(repositoryId.toLowerCase())) return await fail('account_changed');
      if (grant.connection && binding.accountId !== grant.connection.accountId) return await fail('account_changed');

      { const cp = await checkpoint(); if (cp) return cp; }

      await checkAuditOnly();

      // A lost create response has no Issue anchor yet. This explicit pull may
      // recover it through bounded, repo-scoped reads; it never retries create.
      if (!anchor && this.#reconcilePublication) {
        const uncertain = publications.filter(item => item.action === 'issue-create' && (item.status === 'unknown' || item.status === 'submitted'));
        if (uncertain.length) {
          const found: { repositoryId: string; bodyHash: string; author: string; issueId: string }[] = [];
          const seen = new Set<number>();
          for (let page = 1; page <= MAX_COMMENT_PAGES; page += 1) {
            const search = await doRead({ repositoryId, tool: 'search_issues', searchText: workId, page, perPage: 20 });
            const items = Array.isArray(search) ? search : isRecord(search) && Array.isArray(search.items) ? search.items : isRecord(search) && Array.isArray(search.issues) ? search.issues : null;
            if (!items) return await fail('cloud_read_shape_invalid');
            if (items.length > 20) return await fail('budget_exceeded');
            for (const item of items) {
              if (!isRecord(item) || !Number.isSafeInteger(item.number) || Number(item.number) < 1) continue;
              const number = Number(item.number);
              if (seen.has(number)) continue;
              seen.add(number);
              const candidate = mapIssue(await doRead({ repositoryId, tool: 'issue_read', issueNumber: number, method: 'get' }));
              if (candidate.isPullRequest || String(candidate.user.id) !== grant.connection?.accountId) continue;
              found.push({ repositoryId, bodyHash: sha256(candidate.body), author: String(candidate.user.id), issueId: String(number) });
              { const cp = await checkpoint(); if (cp) return cp; }
            }
            if (items.length < 20) break;
            // Reaching the bound cannot prove uniqueness: do not settle UNKNOWN.
            if (page === MAX_COMMENT_PAGES) return await fail('budget_exceeded');
          }
          const fresh = await this.#resolveBinding(owner.projectId, owner.taskId);
          if (!fresh || fresh.connectionId !== binding.connectionId || fresh.accountId !== binding.accountId) return await fail('account_changed');
          { const cp = await checkpoint(); if (cp) return cp; }
          for (const attempt of uncertain) await this.#reconcilePublication({ operationId: attempt.operationId, author: grant.connection!.accountId, probe: { search: async () => found } });
          anchor = (await store.listPublications(workId)).find(item => item.status === 'succeeded' && item.action === 'issue-create' && /^\d+$/.test(item.issueId ?? ''));
          isAuditOnly = isAuditOnly || await checkAuditOnly();
          if (anchor && isAuditOnly) {
            try { await this.#onAnchorReconciledWhileAuditOnly?.({ projectId: owner.projectId, taskId: owner.taskId, workId }); } catch { /* Finite cancel failure is recorded in stopRequest; pull continues auditing status. */ }
          }
        }
      }
      if (!anchor?.issueId) return await fail('not-published');
      const issueNumber = Number(anchor.issueId);
      if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) return await fail('not-published');

      // —— Issue 读取（1 次）+ 正文/身份核对（item 5）——
      const issuePayload = await doRead({ repositoryId, tool: 'issue_read', issueNumber, method: 'get' });
      const issue = mapIssue(issuePayload);
      if (issue.isPullRequest || issue.number !== issueNumber) return await fail('work-not-pullable'); // PR 一律拒绝
      if (sha256(issue.body) !== anchor.bodyHash) return await fail('issue_body_changed'); // Issue 被编辑即失败关闭
      let register;
      try { register = parseOptraCallWorkV2Register(issue.body); } catch { return await fail('work-not-pullable'); }
      if (String(issue.user.id) !== register.publisherAccountId) return await fail('account_changed');
      { const cp = await checkpoint(); if (cp) return cp; }

      isAuditOnly = isAuditOnly || await checkAuditOnly();
      const latestPublications = await store.listPublications(workId);
      const unknownCancels = latestPublications.filter(item => item.status === 'unknown' && item.control?.kind === 'cancel');
      for (const item of latestPublications) if (item.control?.kind === 'cancel') publicationsForAudit.add(item.control.requestId);

      // —— 评论读取（≤5 页×100，显式分页，非默认循环）——
      // Issue #176 F4/AC11: in auditOnly mode, NEVER fetch issue comments for new delivery bodies/refs;
      // UNKNOWN cancel does not authorize reading every new delivery comment. Without exact
      // submission evidence it stays UNKNOWN; signed cloud cancel receipts can still settle it.
      const comments: CloudIssueComment[] = [];
      if (!isAuditOnly) {
        for (let page = 1; page <= MAX_COMMENT_PAGES; page += 1) {
          if (await checkAuditOnly()) break;
          const payload = await doRead({ repositoryId, tool: 'issue_read', issueNumber, method: 'get_comments', page, perPage: PER_PAGE });
          if (await checkAuditOnly()) { comments.length = 0; break; }
          const batch = mapComments(payload);
          comments.push(...batch);
          { const cp = await checkpoint(); if (cp) return cp; }
          if (batch.length < PER_PAGE) break; // 末页
        }
      }
      state.comments = isAuditOnly ? 0 : comments.length;

      // —— 云端可信状态读取与证明（item 4）——
      // Full immutable Git and job/signature facts come from the same original
      // connection's narrow Host-only REST capability; ACK authors are not proof.
      const config = await this.#receiverConfig({ ...owner, repositoryId });
      const adapter = createGithubCloudReadAdapter(repositoryId, doRead);
      const base = await readCloudStateBase(adapter, config?.stateRef ?? CLOUD_WORK_STATE_REF, issueNumber);
      { const cp = await checkpoint(); if (cp) return cp; }
      if (!base.state || !base.tipCommit) return await fail('cloud_state_missing');
      let cloudState: CloudWorkState = base.state;
      const cloudTipCommit = base.tipCommit;
      let cloudStateCommit = base.tipCommit;
      // 状态里的 work 身份必须与本地一致；否则不是本工单的可信台账。
      if (cloudState.work.workId !== workId) return await fail('work-not-pullable');

      let proofStatus: CloudPullSnapshot['proofStatus'] = 'unproven';
      let proofReason: string | undefined = 'receiver-config-missing';
      let trustDomain: string | undefined;
      let receiver: CloudWorkReceiver | undefined;
      if (config) {
        receiver = new CloudWorkReceiver(config, adapter);
        const proof = await receiver.verifyStateProof({ issueNumber, commitSha: cloudStateCommit, repository: repositoryId });
        { const cp = await checkpoint(); if (cp) return cp; }
        proofStatus = proof.outcome === 'verified' ? 'verified' : proof.outcome === 'invalid' ? 'invalid' : 'unproven';
        proofReason = proof.reason;
        if (proof.outcome === 'verified' && proof.state && proof.stateCommit) {
          cloudState = proof.state; cloudStateCommit = proof.stateCommit; trustDomain = proof.trustDomain;
        }
      }

      const old = (await store.getCloudPull(workId))?.lastSuccess;
      if (old?.proofStatus === 'verified') {
        if (proofStatus !== 'verified') return await fail('cloud_proof_unproven');
        if (!old.trustDomain || old.trustDomain !== trustDomain) return await fail('cloud_trust_changed');
        if (!await cloudAncestorOrSelf(adapter, cloudTipCommit, old.cloudTipCommit ?? old.cloudStateCommit)) return await fail('cloud_history_changed');
      }
      let sharedHead: string | null = null;
      if (proofStatus === 'verified' && trustDomain) {
        sharedHead = await store.getCloudHead(trustDomain);
        const historicalHeads = new Set<string>(sharedHead ? [sharedHead] : []);
        // Compatibility with already saved v2 snapshots before the shared head
        // existed. These remain private Host facts, not other projects' content.
        for (const pull of await store.listCloudPulls()) if (pull.lastSuccess?.proofStatus === 'verified' && pull.lastSuccess.trustDomain === trustDomain) historicalHeads.add(pull.lastSuccess.cloudTipCommit ?? pull.lastSuccess.cloudStateCommit);
        for (const head of historicalHeads) if (!await cloudAncestorOrSelf(adapter, cloudTipCommit, head)) return await fail('cloud_history_changed');
      }

      // Re-evaluate auditOnly right before projecting deliveries or writing any local state.
      isAuditOnly = isAuditOnly || await checkAuditOnly();
      const deliveries: CloudPullSnapshotDelivery[] = isAuditOnly ? [] : projectDeliveries(cloudState, cloudStateCommit);
      if (!isAuditOnly && proofStatus === 'verified' && receiver) for (const delivery of deliveries) {
        const receipt = cloudState.receipts.find(item => item.action === 'deliver' && item.deliveryId === delivery.deliveryId && item.seq === delivery.seq);
        if (!receipt) return await fail('cloud_proof_unproven');
        const original = await findCommitBySeq(adapter, cloudTipCommit, receipt.seq, { repository: cloudState.repository, issue: issueNumber, workId, requestId: receipt.requestId, requestHash: receipt.requestHash, receipt });
        if (!original) return await fail('cloud_proof_unproven');
        const proof = await receiver.verifyStateProof({ issueNumber, commitSha: original.sha, repository: repositoryId });
        const originalReceipt = proof.state?.receipts.find(item => item.seq === receipt.seq && item.requestId === receipt.requestId && item.requestHash === receipt.requestHash);
        if (proof.outcome !== 'verified' || proof.stateCommit !== original.sha || !originalReceipt || originalReceipt.outcome !== (delivery.late ? 'late' : 'accepted')) return await fail('cloud_proof_unproven');
        delivery.stateCommit = original.sha; delivery.acceptedAt = originalReceipt.acceptedAt;
        { const cp = await checkpoint(); if (cp) return cp; }
      }

      // —— 任何本地写入之前再次解析绑定并比对 accountId/connectionId（item 10）：
      //    换号窗口内不得留下收件事实、UNKNOWN 核定或快照等部分写入。——
      const freshBinding = await this.#resolveBinding(owner.projectId, owner.taskId);
      if (!freshBinding || freshBinding.accountId !== binding.accountId || freshBinding.connectionId !== binding.connectionId) return await fail('account_changed');
      { const cp = await checkpoint(); if (cp) return cp; }

      // Re-check auditOnly once more after all network I/O before local persistence.
      isAuditOnly = isAuditOnly || await checkAuditOnly();
      const finalDeliveries: CloudPullSnapshotDelivery[] = isAuditOnly ? [] : deliveries;

      if (proofStatus === 'verified' && trustDomain) {
        try { await store.advanceCloudHead(trustDomain, cloudTipCommit, sharedHead); }
        catch (error) { if (error instanceof ExternalWorkError && error.code === 'external_cloud_history_changed') return await fail('cloud_history_changed'); throw error; }
        { const cp = await checkpoint(); if (cp) return cp; }
      }

      // —— 去重保存云端事件（item 6）+ UNKNOWN 只读核定（item 11）——
      // In auditOnly mode, do NOT save delivery cloud events into the inbox ledger.
      const eventsSaved = !isAuditOnly && proofStatus === 'verified' ? await this.#saveCloudEvents(owner, workId, roundId, cloudState, checkAuditOnly) : { saved: 0, duplicates: 0 };
      state.events = isAuditOnly ? 0 : cloudState.events.length;
      state.saved = eventsSaved.saved;
      state.duplicates = eventsSaved.duplicates;

      await this.#reconcileUnknowns(workId, repositoryId, issueNumber, isAuditOnly ? unknownCancels : latestPublications, issue, comments);
      { const cp = await checkpoint(); if (cp) return cp; }

      // —— 构造快照投影（item 6/9）——
      const finishedAt = new Date(this.#now()).toISOString();
      const snapshot: CloudPullSnapshot = {
        workId, roundId, startedAt, finishedAt, pulledAt: finishedAt,
        cloudStateCommit, cloudTipCommit, ...(trustDomain ? { trustDomain } : {}), cloudSeq: cloudState.seq,
        cloudAcceptedAt: cloudState.lastWriter?.acceptedAt ?? null,
        phase: cloudState.phase, revision: cloudState.revision,
        claim: isAuditOnly ? null : (cloudState.claim && cloudState.claim.status === 'active'
          ? { claimId: cloudState.claim.claimId, principal: cloudState.claim.principal, epoch: cloudState.claim.epoch, leaseDeadline: cloudState.claim.leaseDeadline, status: cloudState.claim.status }
          : null),
        proofStatus, ...(proofReason === undefined ? {} : { proofReason }),
        deliveries: finalDeliveries,
        controlReceipts: cloudState.receipts.filter(item => (isAuditOnly ? ['cancel'] : ['review', 'cancel', 'supplement']).includes(item.action)).map(item => ({ requestId: item.requestId, requestHash: item.requestHash, principal: item.principal, outcome: item.outcome, ...(item.revision === undefined ? {} : { revision: item.revision }), ...(item.reason === undefined ? {} : { reason: item.reason }) })),
        counts: { requests: state.requests, comments: state.comments, events: state.events, saved: state.saved, duplicates: state.duplicates },
      };

      const attempt: CloudPullAttempt = { roundId, status: 'succeeded', startedAt, finishedAt, requests: state.requests };
      let outcome = await finish(attempt, snapshot);
      const auditedAtFinish = isAuditOnly;

      await checkAuditOnly();

      // v0.5 E06（spec §6.3/§7、AB11/AB12）：仅在快照 finish 成功之后、同一次点击内做本地字节保全，
      // 但状态分离——保全失败绝不影响已保存的快照，快照成功也不代表保全成功。把本轮已读到的可信
      // cloudState 一并交给保全（快照投影不含 CloudDeliveryRecord 的 claimId/requestHash/inputCommentId 等）。
      // AC11: audit-only pull after revocation MUST NOT preserve new delivery bodies or trigger Agent resume.
      if (!await checkAuditOnly() && outcome.status === 'succeeded' && this.#preserve) {
        let preserveReport: PreserveReport;
        try {
          preserveReport = await this.#preserve({ workId, snapshot, comments, cloudState, read: this.#read, context, isCurrentRound,
            canPreserve: async () => !await checkAuditOnly(),
          });
        } catch { preserveReport = { processed: [] }; }
        outcome.report = { preserve: preserveReport };
        // 保全报告是该快照的持久本地事实（"未保全/失败"在页面刷新后仍可见）；被接管/取消的轮次不写。
        if (isCurrentRound() && !signal?.aborted && !await checkAuditOnly()) {
          try { await this.#store.recordCloudPullPreserve({ workId, report: preserveReport }); } catch { /* 报告仍随响应返回；下一轮拉取会重算 */ }
        }
      }

      // v0.5 E08（spec §7 L135）：拉取本身不创建模型会话；对新保全且按时（preserved && !late）的交付
      // 触发 onDeliveryPulled（server 侧登记收件事实，并仅在 autoResumeAllowed=true 时通知原 owner）。
      if (!await checkAuditOnly() && outcome.status === 'succeeded' && proofStatus === 'verified' && this.#onDeliveryPulled) {
        for (const deliveryId of await this.#preservedOnTimeDeliveryIds(workId, finalDeliveries)) {
          if (await checkAuditOnly()) break;
          await this.#onDeliveryPulled({ workId, deliveryId });
        }
      }
      if (await checkAuditOnly() && !auditedAtFinish && outcome.status === 'succeeded') outcome = await finish(attempt, auditSnapshot(snapshot));
      return outcome;
    } catch (error) {
      if (!isCurrentRound()) return { status: 'cancelled', requests: state.requests }; // 迟到/被接管轮次：静默丢弃
      if (signal?.aborted) return await finish(cancelledAttempt());
      if (error instanceof ExternalWorkError) {
        const reason = toFailureReason(error.code, signal);
        if (reason === 'cancelled') return await finish(cancelledAttempt());
        if (error.code === 'external_work_not_found') throw error; // 未知 work：404，不落账
        return await fail(reason);
      }
      return await fail('connector_failed');
    }
  }

  /** 云端事件去重保存 + 同步 recordInboxEvent（eventKey=cloud:<workId>:<commentId>:<seq>，带 workId，不带 deliveryId）。 */
  async #saveCloudEvents(owner: { projectId: string; taskId: string }, workId: string, roundId: string, cloudState: CloudWorkState, auditOnly: () => Promise<boolean>): Promise<{ saved: number; duplicates: number }> {
    let saved = 0, duplicates = 0;
    for (const event of cloudState.events) {
      if (await auditOnly()) break;
      const result = await this.#store.recordCloudEvent({
        workId, commentId: event.commentId, seq: event.seq,
        ...(event.requestHash ? { requestHash: event.requestHash } : {}),
        ...(event.action ? { action: event.action } : {}),
        ...(event.outcome ? { outcome: event.outcome } : {}),
        ...(event.reason ? { reason: event.reason } : {}),
        acceptedAt: event.acceptedAt, roundId,
      });
      if (result.idempotent) { duplicates += 1; continue; }
      saved += 1;
      if (await auditOnly()) break;
      // 同时登记收件事实（E05 交付都是 pending，故不带 deliveryId）。
      await this.#store.recordInboxEvent({
        eventKey: `cloud:${workId}:${event.commentId}:${event.seq}`,
        projectId: owner.projectId, taskId: owner.taskId, workId,
      });
    }
    return { saved, duplicates };
  }

  /**
   * UNKNOWN 发布只读核定（item 11）：用本轮实际读到的 Issue/评论构造只读 probe，对每个
   * status==='unknown' 的发布调用现有 reconcile。probe 只做匹配、绝不写出；找不到准确匹配保持
   * unknown，绝不因没找到就重发。整个核定过程零出站写入。
   */
  async #reconcileUnknowns(workId: string, repositoryId: string, issueNumber: number, publications: PublicationAttempt[], issue: CloudIssueView, comments: CloudIssueComment[]): Promise<void> {
    if (!this.#reconcilePublication) return;
    const unknowns = publications.filter(item => item.status === 'unknown' && item.workId === workId);
    if (!unknowns.length) return;
    // 本轮读到的准确出站证据：Issue 正文与每条评论正文的 sha256（都是已发布内容，不是新写入）。
    const evidence = [
      { repositoryId, bodyHash: sha256(issue.body), author: issue.user.login || String(issue.user.id), issueId: String(issueNumber) },
      ...comments.map(comment => ({ repositoryId, bodyHash: sha256(comment.body), author: comment.user.login || String(comment.user.id), issueId: String(issueNumber) })),
    ];
    const probe: PublicationProbe = {
      search: async (request: { repositoryId: string; bodyHash: string }) =>
        evidence.filter(item => item.repositoryId.toLowerCase() === request.repositoryId.toLowerCase() && item.bodyHash === request.bodyHash),
    };
    const author = issue.user.login || String(issue.user.id);
    for (const publication of unknowns) {
      await this.#reconcilePublication({ operationId: publication.operationId, author, probe });
    }
  }

  /**
   * 只读地筛出"本地已保全且按时"的交付 id：查询本地 deliveries 台账，仅当某云端交付已在本地
   * 以 preservation==='preserved' 且 late!==true 落账时才返回它。v0.5 E06 起云端交付经字节保全
   * 落账，E08 起对这些交付触发 onDeliveryPulled（server 侧登记收件事实并按授权通知原 owner）；
   * 未保全/迟到交付绝不触发——这是结构性事实，不是硬编码短路。
   */
  async #preservedOnTimeDeliveryIds(workId: string, deliveries: CloudPullSnapshotDelivery[]): Promise<string[]> {
    const result: string[] = [];
    for (const projection of deliveries) {
      if (projection.late) continue;
      const local = await this.#store.getDelivery(projection.deliveryId);
      if (local && local.workId === workId && local.preservation === 'preserved' && local.late !== true) result.push(local.deliveryId);
    }
    return result;
  }

  /** 构造只读 CloudWorkReceiverAdapter：读经 connector，全部写方法失败关闭。 */

}

/** 拒绝码 → 固定失败原因枚举。 */
export function mapRejection(code: string, signal?: AbortSignal): ExternalWorkError {
  if (code === 'service_evidence_missing') return new ExternalWorkError('cloud_evidence_missing', 404);
  if (code === 'service_binding_changed') return new ExternalWorkError('binding_changed', 409);
  if (code === 'service_dispatch_context_invalid') return new ExternalWorkError(signal?.aborted ? 'cancelled' : 'host_closing', signal?.aborted ? 409 : 503);
  if (code === 'service_host_closing') return new ExternalWorkError('host_closing', 503);
  if (/rate|secondary|abuse/i.test(code)) return new ExternalWorkError('rate_limited', 429);
  return new ExternalWorkError('connector_failed', 502);
}
function toFailureReason(code: string, signal?: AbortSignal): CloudPullFailureReason {
  if (code === 'external_cloud_snapshot_unproven') return 'cloud_proof_unproven';
  if (code === 'external_cloud_trust_changed') return 'cloud_trust_changed';
  if (code === 'external_cloud_history_changed') return 'cloud_history_changed';
  const known: CloudPullFailureReason[] = ['account_changed', 'binding_changed', 'connector_failed', 'rate_limited', 'cloud_state_missing', 'cloud_read_shape_invalid', 'issue_body_changed', 'not-published', 'work-not-pullable', 'sync_in_progress', 'cancelled', 'host_closing', 'grant_expired', 'work_cancelled', 'budget_exceeded', 'cloud_proof_unproven', 'cloud_history_changed', 'cloud_trust_changed'];
  if ((known as string[]).includes(code)) return code as CloudPullFailureReason;
  // E12a 核心的状态损坏/非法 Issue：读到的云端状态形状不可信 → 失败关闭为 shape invalid。
  if (code === 'cloud_receiver_state_corrupt' || code === 'cloud_receiver_invalid_issue' || code === 'cloud_receiver_rest_payload_invalid') return 'cloud_read_shape_invalid';
  if (signal?.aborted) return 'cancelled';
  return 'connector_failed';
}

// —— 合成/真实形状的映射（真实 GitHub MCP 输出形状 NOT_RUN；映射按官方 REST/MCP 语义，形状不符失败关闭）——

function mapIssue(payload: unknown): CloudIssueView {
  const view = mapIssueOrNull(payload);
  if (!view) throw new ExternalWorkError('cloud_read_shape_invalid', 502);
  return view;
}
function mapIssueOrNull(payload: unknown): CloudIssueView | null {
  if (!isRecord(payload)) return null;
  if (payload.method === 'get' && isRecord(payload.issue)) payload = payload.issue;
  if (!isRecord(payload)) return null;
  const number = asNumber(payload.number);
  const user = isRecord(payload.user) ? payload.user : null;
  const userId = user ? asNumber(user.id) : null;
  if (number === null || !user || userId === null) return null;
  const body = asText(payload.body) ?? '';
  return {
    number, body,
    user: { id: userId, login: asText(user.login) ?? '' },
    state: payload.state === 'closed' ? 'closed' : 'open',
    isPullRequest: payload.pull_request !== undefined && payload.pull_request !== null || typeof payload.html_url === 'string' && /\/pull\/[1-9]\d*(?:$|[#?])/.test(payload.html_url),
    assigneeIds: Array.isArray(payload.assignees) ? payload.assignees.map(item => isRecord(item) ? asNumber(item.id) : null).filter((id): id is number => id !== null) : [],
  };
}
function mapComments(payload: unknown): CloudIssueComment[] {
  const array = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.comments) ? payload.comments : null;
  if (!array) throw new ExternalWorkError('cloud_read_shape_invalid', 502);
  return array.map((item): CloudIssueComment => {
    if (!isRecord(item)) throw new ExternalWorkError('cloud_read_shape_invalid', 502);
    const id = asNumber(item.id);
    const user = isRecord(item.user) ? item.user : null;
    const userId = user ? asNumber(user.id) : null;
    const createdAt = asText(item.created_at) ?? asText(item.createdAt);
    const updatedAt = asText(item.updated_at) ?? asText(item.updatedAt) ?? createdAt;
    if (id === null || !user || userId === null || !createdAt) throw new ExternalWorkError('cloud_read_shape_invalid', 502);
    return {
      id, body: asText(item.body) ?? '',
      user: { id: userId, login: asText(user.login) ?? '' },
      createdAt, updatedAt: updatedAt!,
      status: (updatedAt! > createdAt) ? 'edited' : 'created',
    };
  }).sort((a, b) => a.id - b.id);
}

function projectDeliveries(cloudState: CloudWorkState, stateCommit: string): CloudPullSnapshotDelivery[] {
  const result: CloudPullSnapshotDelivery[] = [];
  const receiptSeq = (deliveryId: string): number => {
    const receipt = cloudState.receipts.find(item => item.action === 'deliver' && item.deliveryId === deliveryId);
    return receipt ? receipt.seq : cloudState.seq;
  };
  for (const delivery of cloudState.deliveries) {
    result.push({
      deliveryId: delivery.deliveryId, stateCommit, seq: receiptSeq(delivery.deliveryId),
      acceptedAt: delivery.acceptedAt, commentCreatedAt: delivery.commentCreatedAt, late: false,
      files: (delivery.files ?? []).map(file => ({ logicalPath: file.path, commit: file.commit, sha256: file.sha256, bytes: file.bytes })),
    });
  }
  for (const entry of cloudState.history) {
    if (entry.kind !== 'late-delivery') continue;
    const detail = entry.detail as Record<string, unknown>;
    const deliveryId = asText(detail.deliveryId);
    if (!deliveryId) continue;
    const files = Array.isArray(detail.files) ? detail.files : [];
    result.push({
      deliveryId, stateCommit, seq: entry.seq,
      acceptedAt: entry.acceptedAt, commentCreatedAt: asText(detail.commentCreatedAt) ?? entry.acceptedAt, late: true,
      files: files.filter(isRecord).map(file => ({
        logicalPath: asText(file.path) ?? '', commit: asText(file.commit) ?? '', sha256: asText(file.sha256) ?? '', bytes: asNumber(file.bytes) ?? 0,
      })).filter(file => file.logicalPath && /^[a-f0-9]{64}$/.test(file.sha256)),
    });
  }
  return result;
}
