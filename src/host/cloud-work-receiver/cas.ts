/**
 * E12a 持久 CAS：读旧 tip（404=初始化）→ 基于旧 tip 构造单父提交（初始化 0 parent）→
 * force=false 条件更新专用状态 ref；冲突重读重算，绝不 force。
 * 依据 spec §6.1、cloud-receiver-design §4、cloud-receiver-research（Git references：
 * 非 force 更新要求快进，冲突明确拒绝）。同 Issue 串行只是辅助排队，不能代替本持久原子条件。
 */
import { ExternalWorkError } from '../external-work-types.ts';
import type { CloudCommitValue, CloudRunIdentity, CloudTreeEntry, CloudWorkReceiverAdapter, CloudWorkState } from './types.ts';
import { CLOUD_WORK_STATE_SCHEMA, CloudRefConflictError } from './types.ts';
import { assertCloudStateCapacity } from './state.ts';

export const CLOUD_STATE_PATH_PREFIX = 'optracall-cloud-work';
const DEFAULT_MAX_CAS_ATTEMPTS = 8;
const MAX_HISTORY_WALK = 1000;

export type CloudStateBase = {
  state: CloudWorkState | null;
  tipCommit: string | null;
  tree: CloudTreeEntry[];
};

export function cloudStatePath(issueNumber: number): string {
  if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) throw new ExternalWorkError('cloud_receiver_invalid_issue', 400);
  return `${CLOUD_STATE_PATH_PREFIX}/issue-${issueNumber}.json`;
}

/** 提交消息合同：workId/seq/requestId；proof 与丢 ACK 恢复按它定位历史提交。 */
export function cloudStateCommitMessage(workId: string, seq: number, requestId: string): string {
  return `optracall-work ${workId} seq=${seq} request=${requestId}`;
}

export function parseCommitSeq(message: string): number | null {
  const match = message.match(/\bseq=(\d+)\b/);
  return match ? Number(match[1]) : null;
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

export type CloudPersistResult = { stateCommit: string; state: CloudWorkState };

/**
 * 原子持久化：build 基于每次重读的最新 base 重新计算（CAS 冲突后绝不复用旧计算结果）。
 * build 返回 null 表示无需写入。提交成功前不产生任何对外确认；force 恒为 false。
 */
export async function persistCloudState(
  adapter: CloudWorkReceiverAdapter,
  options: { stateRef: string; issueNumber: number; maxCasAttempts?: number },
  build: (base: CloudStateBase) => { state: CloudWorkState; requestId: string; workId: string; acceptedAt: string } | null,
  writer: { run: CloudRunIdentity },
): Promise<CloudPersistResult | null> {
  const maxAttempts = options.maxCasAttempts ?? DEFAULT_MAX_CAS_ATTEMPTS;
  const path = cloudStatePath(options.issueNumber);
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const base = await readCloudStateBase(adapter, options.stateRef, options.issueNumber);
    const built = build(base);
    if (!built) return null;
    const nextState = built.state;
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
    const blobSha = await adapter.createBlob(JSON.stringify(nextState));
    const entries = [...base.tree.filter(entry => entry.path !== path), { path, blobSha }];
    const treeSha = await adapter.createTree(entries);
    const commitSha = await adapter.createCommit({
      message: cloudStateCommitMessage(built.workId, nextState.seq, built.requestId),
      treeSha,
      parents: base.tipCommit ? [base.tipCommit] : [],
    });
    try {
      await adapter.updateRef(options.stateRef, commitSha, false);
      return { stateCommit: commitSha, state: nextState };
    } catch (error) {
      if (error instanceof CloudRefConflictError) continue; // 重读重算，绝不 force
      throw error;
    }
  }
  throw new ExternalWorkError('cloud_receiver_cas_exhausted', 409);
}

/** 从 tip 沿单父历史找 message 含 `seq=<n>` 的提交；找不到返回 null（待核，不猜测）。 */
export async function findCommitBySeq(adapter: CloudWorkReceiverAdapter, tipCommit: string, seq: number): Promise<CloudCommitValue | null> {
  let current: string | undefined = tipCommit;
  for (let step = 0; step < MAX_HISTORY_WALK && current; step += 1) {
    const commit = await adapter.readCommit(current);
    if (!commit) return null;
    if (parseCommitSeq(commit.message) === seq) return commit;
    current = commit.parents[0];
  }
  return null;
}
