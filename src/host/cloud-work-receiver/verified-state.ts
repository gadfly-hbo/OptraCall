import { cloudStatePath } from './state-path.ts';
import { assertCloudStateCapacity } from './state.ts';
import { cloudReceiverTrustDomain, finalizationMatches, finalizedState, type CloudFinalization } from './finalization.ts';
import type { CloudCommitValue, CloudTreeEntry, CloudWorkReceiverAdapter, CloudWorkReceiverConfig, CloudWorkState } from './types.ts';

export const MAX_CLOUD_PROOF_HISTORY = 1000;
export type VerifiedCloudCommit = {
  commit: CloudCommitValue;
  tree: CloudTreeEntry[];
  /** null only for the pinned, empty installation root. */
  rawState: CloudWorkState | null;
  state: CloudWorkState | null;
  stateBytes: string | null;
  marker: CloudFinalization | null;
};

function parseState(bytes: string | null): CloudWorkState | null {
  if (bytes === null || Buffer.byteLength(bytes, 'utf8') > 4 * 1024 * 1024) return null;
  try {
    const state = JSON.parse(bytes) as CloudWorkState;
    if (state.schema !== 'optracall-cloud-work/v1' || !Number.isSafeInteger(state.issue) || state.issue < 1 || !Number.isSafeInteger(state.seq) || state.seq < 0
      || !state.work || typeof state.work.workId !== 'string' || !state.grant || !state.lastWriter
      || !Array.isArray(state.events) || !Array.isArray(state.receipts) || !Array.isArray(state.deliveries) || !Array.isArray(state.controls) || !Array.isArray(state.history)) return null;
    assertCloudStateCapacity(state);
    return state;
  } catch { return null; }
}
function validTree(tree: CloudTreeEntry[]): boolean {
  return tree.length <= 10_000 && new Set(tree.map(entry => entry.path)).size === tree.length
    && tree.every(entry => /^optracall-cloud-work\/issue-[1-9]\d*\.json$/.test(entry.path) && /^[a-f0-9]{40}$/.test(entry.blobSha));
}

/** Inductive authority: C only emits a seal after validating its exact global
 * parent (or the pinned genesis), changing one declared Issue and checking the
 * post-CAS window. Platform authentication of C's seal therefore proves this
 * tree without downloading every ancestor's logs again. Ref rollback remains
 * an explicit administrator/protection trust assumption; local watermarks add
 * rollback/fork detection wherever this instance has previously seen the ref. */
export async function readVerifiedCloudCommit(adapter: CloudWorkReceiverAdapter, config: CloudWorkReceiverConfig, commitSha: string): Promise<VerifiedCloudCommit | null> {
  if (!config.genesisCommit || !/^[a-f0-9]{40}$/.test(config.genesisCommit) || !config.repositoryId || !/^\d+$/.test(config.repositoryId)) return null;
  try {
    if (!adapter.checkProtection || !await adapter.checkProtection(config)) return null;
    const commit = await adapter.readCommit(commitSha);
    if (!commit || commit.sha !== commitSha || commit.parents.length > 1) return null;
    const tree = await adapter.readTree(commit.treeSha);
    if (!validTree(tree)) return null;
    if (commitSha === config.genesisCommit) return tree.length === 0 && commit.parents.length === 0 ? { commit, tree, rawState: null, state: null, stateBytes: null, marker: null } : null;
    if (commit.parents.length !== 1 || !adapter.readFinalization) return null;
    const parent = await adapter.readCommit(commit.parents[0]!);
    if (!parent || parent.sha !== commit.parents[0] || parent.parents.length > 1) return null;
    const parentTree = await adapter.readTree(parent.treeSha);
    if (!validTree(parentTree)) return null;
    const previous = new Map(parentTree.map(entry => [entry.path, entry.blobSha]));
    const current = new Map(tree.map(entry => [entry.path, entry.blobSha]));
    const changed = [...new Set([...previous.keys(), ...current.keys()])].filter(path => previous.get(path) !== current.get(path));
    if (changed.length !== 1 || !current.has(changed[0]!)) return null;
    const path = changed[0]!, stateBytes = await adapter.readBlob(current.get(path)!);
    const rawState = parseState(stateBytes);
    if (!rawState || rawState.repository !== config.repository || path !== cloudStatePath(rawState.issue)
      || rawState.lastWriter!.workflowPath !== config.workflowPath || rawState.lastWriter!.reviewedCodeSha !== config.reviewedCodeSha || !config.trustedWriterIds.includes(rawState.lastWriter!.writerId)
      || rawState.lastWriter!.parentCommit !== parent.sha || !commit.message.startsWith(`optracall-work ${rawState.work.workId} seq=${rawState.seq} request=`)) return null;
    if (previous.has(path)) {
      const prior = parseState(await adapter.readBlob(previous.get(path)!));
      if (!prior || prior.repository !== rawState.repository || prior.issue !== rawState.issue || prior.seq + 1 !== rawState.seq
        || JSON.stringify(prior.work) !== JSON.stringify(rawState.work) || JSON.stringify(prior.grant) !== JSON.stringify(rawState.grant)) return null;
    } else if (rawState.seq !== 0) return null;
    const marker = await adapter.readFinalization({ commit, state: rawState, stateBytes: stateBytes!, config });
    if (!marker || marker.configSha256 !== cloudReceiverTrustDomain(config) || !finalizationMatches(marker, commit.sha, stateBytes!, rawState)) return null;
    return { commit, tree, rawState, state: finalizedState(rawState, marker), stateBytes, marker };
  } catch { return null; }
}

/** A bounded completed walk. Exhaustion or a merge is never silently true. */
export async function cloudAncestorOrSelf(adapter: CloudWorkReceiverAdapter, tip: string, target: string): Promise<boolean> {
  let current: string | undefined = tip;
  for (let step = 0; step < MAX_CLOUD_PROOF_HISTORY && current; step++) {
    if (current === target) return true;
    const commit = await adapter.readCommit(current);
    if (!commit || commit.parents.length !== 1) return false;
    current = commit.parents[0];
  }
  return false;
}

/** Latest own-state source LA may precede global tip T by other Issues' writes.
 * This equality applies to LA→T, not to an old receipt R before lawful updates. */
export async function findLatestIssueState(adapter: CloudWorkReceiverAdapter, tip: string, issue: number): Promise<{ commit: CloudCommitValue; state: CloudWorkState; stateBytes: string } | null> {
  const path = cloudStatePath(issue);
  const tipCommit = await adapter.readCommit(tip);
  if (!tipCommit) return null;
  const entry = (await adapter.readTree(tipCommit.treeSha)).find(item => item.path === path);
  if (!entry) return null;
  const stateBytes = await adapter.readBlob(entry.blobSha), state = parseState(stateBytes);
  if (!state || state.issue !== issue) return null;
  let current: string | undefined = tip;
  for (let step = 0; step < MAX_CLOUD_PROOF_HISTORY && current; step++) {
    const commit = await adapter.readCommit(current);
    if (!commit || commit.parents.length > 1) return null;
    if (commit.message.startsWith(`optracall-work ${state.work.workId} seq=${state.seq} request=`)) {
      const ownEntry = (await adapter.readTree(commit.treeSha)).find(item => item.path === path);
      const parent = commit.parents[0] ? await adapter.readCommit(commit.parents[0]) : null;
      const prior = parent ? (await adapter.readTree(parent.treeSha)).find(item => item.path === path) : undefined;
      if (ownEntry?.blobSha === entry.blobSha && prior?.blobSha !== entry.blobSha) return { commit, state, stateBytes: stateBytes! };
    }
    current = commit.parents[0];
  }
  return null;
}
