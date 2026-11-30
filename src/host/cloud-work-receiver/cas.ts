/**
 * E12a 持久 CAS：读旧 tip（404=初始化）→ 基于旧 tip 构造单父提交（初始化 0 parent）→
 * force=false 条件更新专用状态 ref；冲突重读重算，绝不 force。
 * 依据 spec §6.1、cloud-receiver-design §4、cloud-receiver-research（Git references：
 * 非 force 更新要求快进，冲突明确拒绝）。同 Issue 串行只是辅助排队，不能代替本持久原子条件。
 */
import { ExternalWorkError } from '../external-work-types.ts';
import type { CloudCommitValue, CloudRunIdentity, CloudTreeEntry, CloudWorkReceiverAdapter, CloudWorkState, CloudWorkReceiverConfig, CloudReceipt } from './types.ts';
import { CLOUD_WORK_STATE_SCHEMA, CloudRefConflictError } from './types.ts';
import { assertCloudStateCapacity } from './state.ts';
import { cloudStatePath } from './state-path.ts';
export { cloudStatePath, CLOUD_STATE_PATH_PREFIX } from './state-path.ts';
import { findLatestIssueState, readVerifiedCloudCommit } from './verified-state.ts';
import { makeFinalization, finalizedState, type CloudFinalization } from './finalization.ts';

const DEFAULT_MAX_CAS_ATTEMPTS = 8;
const MAX_HISTORY_WALK = 1000;

export type CloudStateBase = {
  state: CloudWorkState | null;
  tipCommit: string | null;
  tree: CloudTreeEntry[];
};

/** 提交消息合同：workId/seq/requestId；proof 与丢 ACK 恢复按它定位历史提交。 */
export function cloudStateCommitMessage(workId: string, seq: number, requestId: string): string {
  return `optracall-work ${workId} seq=${seq} request=${requestId}`;
}

export async function readCloudStateBase(adapter: CloudWorkReceiverAdapter, stateRef: string, issueNumber: number): Promise<CloudStateBase> {
  const ref = await adapter.readRef(stateRef);
  if (!ref) return { state: null, tipCommit: null, tree: [] };
  const commit = await adapter.readCommit(ref.commitSha);
  if (!commit) throw new ExternalWorkError('cloud_receiver_state_corrupt', 503);
  const tree = await adapter.readTree(commit.treeSha);
  const path = cloudStatePath(issueNumber);
  const entry = tree.find(item => item.path === path);
  if (!entry) return { state: null, tipCommit: ref.commitSha, tree };
  const content = await adapter.readBlob(entry.blobSha);
  if (content === null) throw new ExternalWorkError('cloud_receiver_state_corrupt', 503);
  let parsed: unknown;
  try { parsed = JSON.parse(content); } catch { throw new ExternalWorkError('cloud_receiver_state_corrupt', 503); }
  if (typeof parsed !== 'object' || parsed === null || (parsed as CloudWorkState).schema !== CLOUD_WORK_STATE_SCHEMA) {
    throw new ExternalWorkError('cloud_receiver_state_corrupt', 503);
  }
  return { state: parsed as CloudWorkState, tipCommit: ref.commitSha, tree };
}

/** One source for every read/derive/ACK path: raw candidates cannot become an
 * authoritative base, including recovery with no new comments to process. */
export async function readVerifiedCloudStateBase(adapter: CloudWorkReceiverAdapter, config: CloudWorkReceiverConfig, issueNumber: number): Promise<CloudStateBase> {
  const stateRef = config.stateRef ?? 'refs/heads/optracall-work-state';
  const base = await readCloudStateBase(adapter, stateRef, issueNumber);
  if (!base.tipCommit) throw new ExternalWorkError('cloud_receiver_state_ref_missing', 503);
  const global = await readVerifiedCloudCommit(adapter, config, base.tipCommit);
  if (!global) throw new ExternalWorkError('cloud_receiver_parent_unproven', 503);
  if (base.state) {
    const source = global.rawState?.issue === issueNumber ? global : await (async () => {
      const latest = await findLatestIssueState(adapter, base.tipCommit!, issueNumber);
      return latest ? readVerifiedCloudCommit(adapter, config, latest.commit.sha) : null;
    })();
    if (!source?.state || JSON.stringify(base.state) !== source.stateBytes) throw new ExternalWorkError('cloud_receiver_parent_unproven', 503);
    base.state = source.state;
  }
  base.tree = global.tree;
  return base;
}

export type CloudPersistResult = { stateCommit: string; state: CloudWorkState; finalization: CloudFinalization };

/**
 * 原子持久化：build 基于每次重读的最新 base 重新计算（CAS 冲突后绝不复用旧计算结果）。
 * build 返回 null 表示无需写入。提交成功前不产生任何对外确认；force 恒为 false。
 */
export async function persistCloudState(
  adapter: CloudWorkReceiverAdapter,
  options: { config: CloudWorkReceiverConfig; issueNumber: number },
  build: (base: CloudStateBase) => { state: CloudWorkState; requestId: string; workId: string; acceptedAt: string; finalizeBy?: number } | null,
  writer: { run: CloudRunIdentity },
): Promise<CloudPersistResult | null> {
  const config = options.config, now = config.now ?? (() => Date.now());
  const stateRef = config.stateRef ?? 'refs/heads/optracall-work-state';
  const maxAttempts = config.maxCasAttempts ?? DEFAULT_MAX_CAS_ATTEMPTS;
  if (!adapter.publishFinalization || !adapter.readFinalization || !config.genesisCommit || !config.repositoryId) throw new ExternalWorkError('cloud_receiver_proof_unconfigured', 503);
  if (writer.run.repository.toLowerCase() !== config.repository.toLowerCase() || writer.run.workflowPath !== config.workflowPath || writer.run.reviewedCodeSha !== config.reviewedCodeSha || !config.trustedWriterIds.includes(writer.run.writerId)) throw new ExternalWorkError('cloud_receiver_writer_untrusted', 503);
  const path = cloudStatePath(options.issueNumber);
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const base = await readVerifiedCloudStateBase(adapter, config, options.issueNumber);
    const built = build(base);
    if (!built) return null;
    const nextState = built.state;
    if (nextState.issue !== options.issueNumber || nextState.repository !== config.repository || nextState.seq !== (base.state ? base.state.seq + 1 : 0)
      || base.state && (JSON.stringify(base.state.work) !== JSON.stringify(nextState.work) || JSON.stringify(base.state.grant) !== JSON.stringify(nextState.grant))) throw new ExternalWorkError('cloud_receiver_state_corrupt', 503);
    if (built.finalizeBy !== undefined && !Number.isFinite(built.finalizeBy)) throw new ExternalWorkError('cloud_receiver_finalization_invalid', 503);
    assertCloudStateCapacity(nextState);
    nextState.lastWriter = {
      runId: writer.run.runId,
      eventId: writer.run.eventId,
      workflowPath: writer.run.workflowPath,
      reviewedCodeSha: writer.run.reviewedCodeSha,
      writerId: writer.run.writerId,
      parentCommit: base.tipCommit,
      acceptedAt: built.acceptedAt,
    };
    const stateBytes = JSON.stringify(nextState);
    const blobSha = await adapter.createBlob(stateBytes);
    const entries = [...base.tree.filter(entry => entry.path !== path), { path, blobSha }];
    const treeSha = await adapter.createTree(entries);
    const commitSha = await adapter.createCommit({
      message: cloudStateCommitMessage(built.workId, nextState.seq, built.requestId),
      treeSha,
      parents: base.tipCommit ? [base.tipCommit] : [],
    });
    try {
      // Before PATCH, rebuilding is safe: no qualification has been committed.
      const beforeUpdate = now();
      if (!Number.isFinite(beforeUpdate) || beforeUpdate < Date.parse(built.acceptedAt)) throw new ExternalWorkError('cloud_receiver_clock_unproven', 503);
      if (built.finalizeBy !== undefined && beforeUpdate > built.finalizeBy) continue;
      await adapter.updateRef(stateRef, commitSha, false);
      const finalMillis = now();
      if (!Number.isFinite(finalMillis) || finalMillis < Date.parse(built.acceptedAt) || built.finalizeBy !== undefined && finalMillis > built.finalizeBy) throw new ExternalWorkError('cloud_receiver_finalization_unproven', 503);
      const marker = makeFinalization({ stateCommit: commitSha, stateBytes, state: nextState, run: writer.run, config, finalizedAt: new Date(finalMillis).toISOString() });
      const output = adapter.publishFinalization(marker) as unknown;
      if (output && typeof output === 'object' && 'then' in output) throw new ExternalWorkError('cloud_receiver_finalization_not_synchronous', 503);
      return { stateCommit: commitSha, state: finalizedState(nextState, marker), finalization: marker };
    } catch (error) {
      if (error instanceof CloudRefConflictError) continue; // 重读重算，绝不 force
      throw error;
    }
  }
  throw new ExternalWorkError('cloud_receiver_cas_exhausted', 409);
}

/** 从 tip 沿单父历史找 message 含 `seq=<n>` 的提交；找不到返回 null（待核，不猜测）。 */
export async function findCommitBySeq(adapter: CloudWorkReceiverAdapter, tipCommit: string, seq: number, context: { repository: string; issue: number; workId: string; requestId: string; requestHash: string; receipt?: CloudReceipt }): Promise<CloudCommitValue | null> {
  if (context.receipt && (context.receipt.seq !== seq || context.receipt.requestId !== context.requestId || context.receipt.requestHash !== context.requestHash)) return null;
  let current: string | undefined = tipCommit;
  for (let step = 0; step < MAX_HISTORY_WALK && current; step += 1) {
    const commit = await adapter.readCommit(current);
    if (!commit) return null;
    if (commit.parents.length > 1) return null;
    if (commit.message === cloudStateCommitMessage(context.workId, seq, context.requestId)) {
      const path = cloudStatePath(context.issue), entry = (await adapter.readTree(commit.treeSha)).find(item => item.path === path);
      if (entry) {
        const parent = commit.parents[0] ? await adapter.readCommit(commit.parents[0]) : null;
        const prior = parent ? (await adapter.readTree(parent.treeSha)).find(item => item.path === path) : undefined;
        const bytes = await adapter.readBlob(entry.blobSha);
        try {
          const state = bytes === null ? null : JSON.parse(bytes) as CloudWorkState;
          if (entry.blobSha !== prior?.blobSha && state?.repository === context.repository && state.issue === context.issue && state.work.workId === context.workId && state.seq === seq) {
            const match = context.receipt
              ? Array.isArray(state.receipts) && state.receipts.some(receipt => ['requestId', 'requestHash', 'action', 'principal', 'outcome', 'seq', 'claimId', 'epoch', 'leaseDeadline', 'deliveryId', 'revision', 'reason', 'inputCommentId'].every(key => (receipt as unknown as Record<string, unknown>)[key] === (context.receipt as unknown as Record<string, unknown>)[key]))
              : Array.isArray(state.events) && state.events.some(event => event.seq === seq && event.outcome === 'conflict' && event.requestId === context.requestId && event.requestHash === context.requestHash);
            if (match) return commit;
          }
        } catch { return null; }
      }
    }
    current = commit.parents[0];
  }
  return null;
}
