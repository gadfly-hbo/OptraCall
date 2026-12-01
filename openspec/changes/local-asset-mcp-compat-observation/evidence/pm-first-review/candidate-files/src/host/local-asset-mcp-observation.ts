import path from 'node:path';
import type { ProjectRecord, TaskRecord } from './project-store.ts';
import { createNativeSnapshotReadBudget, readNativeSessionSnapshot } from './native-session-snapshot.ts';

export type LocalAssetMcpLifecycle = 'live' | 'closed' | 'historical';
export type LocalAssetMcpObservationSource = 'live-session' | 'native-history';

export type LocalAssetMcpObservation = {
  observedAt: string;
  projectId: string;
  taskId: string;
  sessionId?: string;
  requestId?: string;
  lifecycle: LocalAssetMcpLifecycle;
  source: LocalAssetMcpObservationSource;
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
 */
export async function findLatestLocalAssetMcpObservation(
  projects: readonly ProjectRecord[],
  options: { signal?: AbortSignal } = {},
): Promise<LocalAssetMcpObservation | null> {
  const candidates: Array<{ project: ProjectRecord; task: TaskRecord; sortTime: number }> = [];
  for (const project of projects) {
    for (const task of project.tasks) {
      if (!task.sessionFile) continue;
      candidates.push({ project, task, sortTime: taskSortTime(task) });
    }
  }
  candidates.sort((a, b) => b.sortTime - a.sortTime);
  const budget = createNativeSnapshotReadBudget();
  let latest: LocalAssetMcpObservation | null = null;
  let latestTime = -Infinity;
  for (const { project, task } of candidates) {
    options.signal?.throwIfAborted();
    if (budget.files < 1) break;
    let snapshot;
    try {
      snapshot = await readNativeSessionSnapshot(
        task.sessionFile!,
        task.sessionDirectory,
        path.join(project.rootPath, '020_clean'),
        budget.bytes,
        { signal: options.signal, budget },
      );
    } catch {
      continue;
    }
    const found = extractLocalAssetMcpObservation(snapshot.entries, project.id, task.id);
    if (!found) continue;
    const ms = Date.parse(found.observedAt);
    if (ms > latestTime) {
      latest = found;
      latestTime = ms;
    }
  }
  return latest;
}
