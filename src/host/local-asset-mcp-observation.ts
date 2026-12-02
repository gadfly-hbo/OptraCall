import path from 'node:path';
import type { ProjectRecord, TaskRecord } from './project-store.ts';
import { createNativeSnapshotReadBudget, NativeSnapshotError, readNativeSessionSnapshot, type NativeSnapshotReadBudget } from './native-session-snapshot.ts';

export type LocalAssetMcpLifecycle = 'live' | 'closed' | 'historical' | 'unknown';
export type LocalAssetMcpObservationSource = 'live-session' | 'native-history';
export type LocalAssetMcpScanTruncatedReason = 'file_budget_exhausted' | 'byte_budget_exhausted';

export type LocalAssetMcpScanCoverage = {
  complete: boolean;
  scannedSessions: number;
  totalSessions: number;
  unscannedSessions: number;
  /** Included in unscannedSessions: attempted, but not safely verified. */
  unreadableSessions?: number;
  truncatedReason?: LocalAssetMcpScanTruncatedReason;
};

export type LocalAssetMcpObservation = {
  observedAt: string;
  projectId?: string;
  taskId?: string;
  sessionId?: string;
  requestId?: string;
  lifecycle: LocalAssetMcpLifecycle;
  source: LocalAssetMcpObservationSource;
  scanCoverage?: LocalAssetMcpScanCoverage;
  tools?: string[];
  clientCalls?: number;
  serverHandlerCalls?: number;
  failedCalls?: number;
  cancelledCalls?: number;
  validationFailures?: number;
  directCalls?: number;
  codemodeCalls?: number;
  failure?: string;
};

type RawSnapshotCaps = {
  tools?: unknown;
  clientCalls?: unknown;
  serverHandlerCalls?: unknown;
  failedCalls?: unknown;
  cancelledCalls?: unknown;
  validationFailures?: unknown;
  directCalls?: unknown;
  codemodeCalls?: unknown;
  failure?: unknown;
};

const nonNegInt = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;

const toolNames = (value: unknown): string[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const filtered = value.filter((item): item is string => typeof item === 'string' && /^[a-z0-9_:-]{1,64}$/i.test(item));
  return filtered.length === value.length ? filtered : undefined;
};

const safeCode = (value: unknown): string | undefined =>
  typeof value === 'string' && /^[a-z0-9_:-]{1,120}$/i.test(value) ? value : undefined;

/** Build a strictly non-sensitive observation from a live task snapshot's capabilities.localAssetMcp. */
export function observationFromSnapshotCapabilities(
  raw: unknown,
  context: { projectId: string; taskId: string; sessionId?: string; requestId?: string; observedAt?: string; live: boolean },
): LocalAssetMcpObservation | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const caps = raw as RawSnapshotCaps;
  const tools = toolNames(caps.tools);
  const clientCalls = nonNegInt(caps.clientCalls);
  const serverHandlerCalls = nonNegInt(caps.serverHandlerCalls);
  const failedCalls = nonNegInt(caps.failedCalls);
  const cancelledCalls = nonNegInt(caps.cancelledCalls);
  const validationFailures = nonNegInt(caps.validationFailures);
  const directCalls = nonNegInt(caps.directCalls);
  const codemodeCalls = nonNegInt(caps.codemodeCalls);
  const failure = safeCode(caps.failure);
  if (!tools && !failure && clientCalls === undefined && validationFailures === undefined) return null;
  return {
    observedAt: context.observedAt && Number.isFinite(Date.parse(context.observedAt)) ? context.observedAt : new Date().toISOString(),
    projectId: context.projectId,
    taskId: context.taskId,
    ...(typeof context.sessionId === 'string' && context.sessionId.trim() ? { sessionId: context.sessionId } : {}),
    ...(typeof context.requestId === 'string' && context.requestId.trim() ? { requestId: context.requestId } : {}),
    lifecycle: context.live ? 'live' : 'closed',
    source: 'live-session',
    ...(tools ? { tools } : {}),
    ...(clientCalls !== undefined ? { clientCalls } : {}),
    ...(serverHandlerCalls !== undefined ? { serverHandlerCalls } : {}),
    ...(failedCalls !== undefined ? { failedCalls } : {}),
    ...(cancelledCalls !== undefined ? { cancelledCalls } : {}),
    ...(validationFailures !== undefined ? { validationFailures } : {}),
    ...(directCalls !== undefined ? { directCalls } : {}),
    ...(codemodeCalls !== undefined ? { codemodeCalls } : {}),
    ...(failure ? { failure } : {}),
  };
}

/**
 * Extract the latest proven `optracall.local-asset-mcp` observation from already-verified
 * native JSONL entries. Strictly read-only; never reads credentials, file paths, or bodies.
 */
export function extractLocalAssetMcpObservation(
  entries: ReadonlyArray<{ type?: string; customType?: string; timestamp?: string; data?: unknown }>,
  projectId: string,
  taskId: string,
): LocalAssetMcpObservation | null {
  let latest: LocalAssetMcpObservation | null = null;
  let latestTime = -Infinity;
  for (const entry of entries) {
    if (entry.type !== 'custom' || entry.customType !== 'optracall.local-asset-mcp') continue;
    if (!entry.data || typeof entry.data !== 'object' || Array.isArray(entry.data)) continue;
    const data = entry.data as Record<string, unknown>;
    if (data.projectId !== projectId || data.taskId !== taskId) continue;
    const observedAt = typeof data.observedAt === 'string' && Number.isFinite(Date.parse(data.observedAt))
      ? data.observedAt
      : typeof entry.timestamp === 'string' && Number.isFinite(Date.parse(entry.timestamp))
        ? entry.timestamp
        : null;
    if (!observedAt) continue;
    const time = Date.parse(observedAt);
    if (time < latestTime) continue;
    const parsed = observationFromSnapshotCapabilities(data, {
      projectId,
      taskId,
      sessionId: typeof data.sessionId === 'string' ? data.sessionId : undefined,
      requestId: typeof data.requestId === 'string' ? data.requestId : undefined,
      observedAt,
      live: false,
    });
    if (!parsed) continue;
    latest = { ...parsed, lifecycle: 'historical', source: 'native-history' };
    latestTime = time;
  }
  return latest;
}

const taskSortTime = (task: TaskRecord): number => {
  const candidates = [task.lastRun?.settledAt, task.lastRun?.startedAt, task.updatedAt, task.createdAt];
  for (const value of candidates) {
    if (typeof value === 'string') {
      const ms = Date.parse(value);
      if (Number.isFinite(ms)) return ms;
    }
  }
  return 0;
};

/**
 * Reconstruct the latest proven local-asset MCP observation across projects/tasks
 * strictly from existing native JSONL files via `readNativeSessionSnapshot` (bounded,
 * read-only, zero model/GitHub/worker side effects).
 *
 * Tasks that have actually executed at least one run (`task.lastRun`) are prioritized
 * ahead of empty opened-only sessions so newly opened idle sessions do not crowd out
 * older proven MCP records. Whenever the bounded file/byte budget is exhausted before
 * every candidate session is scanned, `scanCoverage.complete` is reported as `false`:
 * - If no record was found in the scanned slice, returns `lifecycle: 'unknown'` with
 *   exact `scanCoverage` instead of `null` (never falsely claiming globally empty).
 * - If a record was found in the scanned slice, attaches `scanCoverage` so callers know
 *   the record is the latest within the scanned range rather than guaranteed global.
 */
export async function findLatestLocalAssetMcpObservation(
  projects: readonly ProjectRecord[],
  options: { signal?: AbortSignal; budget?: NativeSnapshotReadBudget } = {},
): Promise<LocalAssetMcpObservation | null> {
  const candidates: Array<{ project: ProjectRecord; task: TaskRecord; hasRun: boolean; sortTime: number }> = [];
  for (const project of projects) {
    for (const task of project.tasks) {
      if (!task.sessionFile) continue;
      candidates.push({ project, task, hasRun: Boolean(task.lastRun), sortTime: taskSortTime(task) });
    }
  }
  candidates.sort((a, b) => {
    if (a.hasRun !== b.hasRun) return a.hasRun ? -1 : 1;
    return b.sortTime - a.sortTime;
  });

  const budget: NativeSnapshotReadBudget = options.budget
    ? { files: options.budget.files, bytes: options.budget.bytes }
    : createNativeSnapshotReadBudget();
  let latest: LocalAssetMcpObservation | null = null;
  let latestTime = -Infinity;
  let scannedSessions = 0;
  let unreadableSessions = 0;
  let truncatedReason: LocalAssetMcpScanTruncatedReason | undefined;

  for (const { project, task } of candidates) {
    options.signal?.throwIfAborted();
    if (budget.files < 1) {
      truncatedReason ??= 'file_budget_exhausted';
      break;
    }
    const filesBefore = budget.files;
    let snapshot;
    try {
      snapshot = await readNativeSessionSnapshot(
        task.sessionFile!,
        task.sessionDirectory,
        path.join(project.rootPath, '020_clean'),
        budget.bytes,
        { signal: options.signal, budget },
      );
    } catch (error) {
      options.signal?.throwIfAborted();
      if (error instanceof Error && error.name === 'AbortError') throw error;
      if (error instanceof NativeSnapshotError && (error.code === 'native_snapshot_budget_exhausted' || error.code === 'native_snapshot_too_large')) {
        // readNativeSessionSnapshot decrements budget.files before checking file size against budget.bytes.
        truncatedReason ??= filesBefore < 1 ? 'file_budget_exhausted' : 'byte_budget_exhausted';
        continue;
      }
      // A rejected, changing, damaged or missing native file is not an empty
      // verified session. Keep the reader's safety refusal and expose the gap.
      unreadableSessions += 1;
      continue;
    } finally {
      // Path validation can reject before the reader spends its file slot.
      // Such attempts must remain bounded too, without charging twice.
      budget.files = Math.min(budget.files, filesBefore - 1);
    }
    scannedSessions += 1;
    const found = extractLocalAssetMcpObservation(snapshot.entries, project.id, task.id);
    if (!found) continue;
    const ms = Date.parse(found.observedAt);
    if (ms > latestTime) {
      latest = found;
      latestTime = ms;
    }
  }

  const totalSessions = candidates.length;
  const unscannedSessions = Math.max(0, totalSessions - scannedSessions);
  const complete = unscannedSessions === 0 && !truncatedReason;
  const scanCoverage: LocalAssetMcpScanCoverage = {
    complete,
    scannedSessions,
    totalSessions,
    unscannedSessions,
    ...(unreadableSessions ? { unreadableSessions } : {}),
    ...(truncatedReason ? { truncatedReason } : {}),
  };

  if (latest) {
    return complete ? latest : { ...latest, scanCoverage };
  }
  if (!complete) {
    return {
      observedAt: new Date().toISOString(),
      lifecycle: 'unknown',
      source: 'native-history',
      scanCoverage,
    };
  }
  return null;
}
