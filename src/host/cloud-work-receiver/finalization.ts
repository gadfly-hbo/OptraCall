import { createHash } from 'node:crypto';
import { ExternalWorkError } from '../external-work-types.ts';
import type { CloudRunIdentity, CloudWorkState, CloudWorkReceiverConfig } from './types.ts';

export const FINALIZATION_PREFIX = 'OPTRACALL_STATE_FINAL ';
export type CloudFinalization = {
  protocol: 'optracall-state-final/v1';
  repository: string;
  repositoryId: string;
  stateRef: string;
  genesisCommit: string;
  configSha256: string;
  issue: number;
  workId: string;
  seq: number;
  stateCommit: string;
  parentCommit: string | null;
  stateSha256: string;
  runId: string;
  attempt: number;
  eventId: string;
  workflowPath: string;
  reviewedCodeSha: string;
  writerId: string;
  /** Post-CAS conservative upper bound, never a claimed GitHub server CAS time. */
  finalizedAt: string;
};
const hash = (value: string): string => createHash('sha256').update(value, 'utf8').digest('hex');
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const keys = ['protocol', 'repository', 'repositoryId', 'stateRef', 'genesisCommit', 'configSha256', 'issue', 'workId', 'seq', 'stateCommit', 'parentCommit', 'stateSha256', 'runId', 'attempt', 'eventId', 'workflowPath', 'reviewedCodeSha', 'writerId', 'finalizedAt'];

export function cloudReceiverTrustDomain(config: CloudWorkReceiverConfig): string {
  return hash(JSON.stringify({ repository: config.repository.toLowerCase(), repositoryId: config.repositoryId,
    stateRef: config.stateRef ?? 'refs/heads/optracall-work-state', genesisCommit: config.genesisCommit,
    workflowPath: config.workflowPath, reviewedCodeSha: config.reviewedCodeSha,
    trustedWriterIds: [...config.trustedWriterIds].sort(), trustedAppIds: [...config.trustedAppIds ?? []].sort(),
    leaseMinutes: config.leaseMinutes ?? 30, maxCasAttempts: config.maxCasAttempts ?? 8 }));
}

export function parseFinalization(value: unknown): CloudFinalization | null {
  if (!isRecord(value) || Object.keys(value).length !== keys.length || Object.keys(value).some(key => !keys.includes(key))) return null;
  const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max && v === v.trim() && !/[\u0000-\u001f\u007f]/.test(v);
  const sha = (v: unknown): boolean => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v);
  if (value.protocol !== 'optracall-state-final/v1' || !text(value.repository, 300) || !/^[a-z0-9][a-z0-9_.-]*\/[a-z0-9_.-]+$/i.test(value.repository)
    || !text(value.repositoryId, 100) || !/^\d+$/.test(value.repositoryId)
    || !text(value.stateRef, 220) || !/^refs\/heads\/[a-z0-9_.\/-]+$/i.test(value.stateRef) || value.stateRef.split('/').some(part => !part || part === '.' || part === '..') || !sha(value.genesisCommit)
    || typeof value.configSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.configSha256)
    || !Number.isSafeInteger(value.issue) || Number(value.issue) < 1 || !text(value.workId, 100)
    || !Number.isSafeInteger(value.seq) || Number(value.seq) < 0 || !sha(value.stateCommit) || value.parentCommit !== null && !sha(value.parentCommit)
    || typeof value.stateSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.stateSha256) || !text(value.runId, 100)
    || !Number.isSafeInteger(value.attempt) || Number(value.attempt) < 1 || !text(value.eventId, 100)
    || !['issue_comment', 'workflow_dispatch'].some(event => value.eventId === `${event}:${value.attempt}`)
    || !text(value.workflowPath, 300) || !/^\.github\/workflows\/[a-z0-9_.-]+\.ya?ml$/i.test(value.workflowPath)
    || !sha(value.reviewedCodeSha) || !text(value.writerId, 100) || !/^\d+$/.test(value.writerId)
    || !text(value.finalizedAt, 40) || !Number.isFinite(Date.parse(value.finalizedAt)) || new Date(value.finalizedAt).toISOString() !== value.finalizedAt) return null;
  return value as CloudFinalization;
}

/** Full lines only: quoted, embedded, colored or truncated markers are not evidence. */
export function finalizationsFromLog(text: string): CloudFinalization[] {
  if (Buffer.byteLength(text, 'utf8') > 4 * 1024 * 1024) return [];
  const markers: CloudFinalization[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^(?:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z )?OPTRACALL_STATE_FINAL (\{[^\r\n]*\})$/);
    if (!match) continue;
    try { const marker = parseFinalization(JSON.parse(match[1]!)); if (marker) markers.push(marker); } catch { /* incomplete or noncanonical evidence */ }
  }
  return markers;
}

export function makeFinalization(input: { stateCommit: string; stateBytes: string; state: CloudWorkState; run: CloudRunIdentity; finalizedAt: string; config: CloudWorkReceiverConfig }): CloudFinalization {
  const { state, run } = input;
  const attempt = Number(run.eventId.split(':').at(-1));
  const marker = parseFinalization({ protocol: 'optracall-state-final/v1', repository: state.repository, issue: state.issue,
    stateRef: input.config.stateRef ?? 'refs/heads/optracall-work-state', genesisCommit: input.config.genesisCommit,
    repositoryId: input.config.repositoryId, configSha256: cloudReceiverTrustDomain(input.config),
    workId: state.work.workId, seq: state.seq, stateCommit: input.stateCommit, parentCommit: state.lastWriter?.parentCommit ?? null,
    stateSha256: hash(input.stateBytes), runId: run.runId, attempt, eventId: run.eventId,
    workflowPath: run.workflowPath, reviewedCodeSha: run.reviewedCodeSha, writerId: run.writerId, finalizedAt: input.finalizedAt });
  if (!marker || !finalizationMatches(marker, input.stateCommit, input.stateBytes, state)) throw new ExternalWorkError('cloud_receiver_finalization_invalid', 503);
  return marker;
}

export function finalizationMatches(marker: CloudFinalization, commitSha: string, stateBytes: string, state: CloudWorkState): boolean {
  const writer = state.lastWriter;
  return !!writer && JSON.stringify(state) === stateBytes && marker.repository === state.repository && marker.issue === state.issue && marker.workId === state.work.workId && marker.seq === state.seq
    && marker.stateCommit === commitSha && marker.stateSha256 === hash(stateBytes) && marker.parentCommit === writer.parentCommit
    && marker.runId === writer.runId && marker.eventId === writer.eventId && marker.workflowPath === writer.workflowPath
    && marker.reviewedCodeSha === writer.reviewedCodeSha && marker.writerId === writer.writerId
    && Date.parse(marker.finalizedAt) >= Date.parse(writer.acceptedAt);
}

/** Only the new transaction has candidate timestamps. Prior transactions were
 * already normalized when the trusted receiver derived this state. The bytes
 * used for proof remain unchanged; this is an in-memory authority projection. */
export function finalizedState(raw: CloudWorkState, marker: CloudFinalization): CloudWorkState {
  const state = structuredClone(raw), seq = state.seq;
  const previousTime = state.lastWriter!.acceptedAt;
  state.lastWriter!.acceptedAt = marker.finalizedAt;
  for (const event of state.events) if (event.seq === seq) event.acceptedAt = marker.finalizedAt;
  for (const receipt of state.receipts) if (receipt.seq === seq) {
    receipt.acceptedAt = marker.finalizedAt;
    if (receipt.deliveryId) for (const delivery of state.deliveries) if (delivery.deliveryId === receipt.deliveryId && delivery.requestId === receipt.requestId) delivery.acceptedAt = marker.finalizedAt;
    for (const control of state.controls) if (control.requestId === receipt.requestId) control.acceptedAt = marker.finalizedAt;
    if (receipt.outcome === 'accepted' && state.claim?.claimId === receipt.claimId) {
      if (receipt.action === 'claim') state.claim!.createdAt = marker.finalizedAt;
      if (receipt.action === 'start') state.claim!.startedAt = marker.finalizedAt;
    }
  }
  for (const entry of state.history) if (entry.seq === seq) {
    entry.acceptedAt = marker.finalizedAt;
    if (isRecord(entry.detail.claim) && entry.detail.claim.endedAt === previousTime) entry.detail.claim.endedAt = marker.finalizedAt;
  }
  return state;
}
