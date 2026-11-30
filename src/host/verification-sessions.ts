import { analysisPythonFor } from '../agent/analysis-python.ts';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createAgentSessionDomain, type SessionResult, type SessionLease, type SessionExecutionPlan, type SessionCleanupRequest } from './agent-sessions.ts';
import type { RuntimeModelConfiguration } from './config-store.ts';
import { runtimeDiagnostic } from '../agent/run-diagnostics.ts';
import type { RunDiagnostic } from '../agent/run-diagnostics.ts';
import type { ProjectEvent } from '../agent/project-runtime.ts';
import { OUTPUT_EVIDENCE_GUIDANCE } from '../agent/output-evidence.ts';
import { authorContext, authorPreview, contextEvidence } from './verification-context.ts';
import type { CreateVerificationInput, VerificationOwner, VerificationRecord, VerificationStore, VerificationAuthorRevision } from './verification-store.ts';
import { VerificationStoreError } from './verification-store.ts';
import { conclusionReviewContextEvidence } from './conclusion-review-context.ts';
import { CONCLUSION_REVIEW_INSTRUCTIONS, type ConclusionReviewSelection, type ConclusionReviewRecord } from './conclusion-review-contract.ts';

export type VerificationSelection = {
  verificationId: string; question: string; dataFiles: string[]; authorFiles: string[];
  businessContext?: string; requirementContext?: { instanceId: string; version?: string };
  caseId?: string; caseRevision?: number; caseBackgroundIsPrior?: boolean; useCurrentSap?: boolean;
  configurationId?: string; retryOf?: string;
};
/** Host-only qualification for one attached operation; never accepted from HTTP. */
export type VerificationReviewParent = {
  context: unknown;
  assertCurrent(): void | Promise<void>;
  onCancel: SessionLease<unknown>['onCancel'];
};
/** Technical legacy occupancy, read through the original Store and public domain. */
export async function readVerificationLegacyState(
  store: Pick<VerificationStore, 'listForManagement'>,
  domain: Pick<ReturnType<typeof createAgentSessionDomain<VerificationRecord>>, 'ref' | 'live' | 'busy' | 'busyInScope'>,
  projectId: string, taskId: string,
) {
  const records = (await store.listForManagement(projectId, taskId)).filter(record => record.mode !== 'conclusion-review');
  return {
    // An idle ref may stop being an operation before its actual close completes.
    // Use the public domain's complete occupancy for this legacy owner only;
    // current-contract reviews and unrelated Tasks must not become old work.
    busy: domain.busyInScope({ projectId }, owner => owner.taskId === taskId && owner.mode !== 'conclusion-review')
      || records.some(record => {
        const ref = domain.ref(record);
        return domain.live(ref) || domain.busy(ref) || ['preparing','ready','running'].includes(record.state) || record.authorRevision?.status === 'running';
      }),
    unknown: records.some(record => ['unknown','interrupted'].includes(record.state) || record.authorRevision?.status === 'unknown'),
  };
}
export function createVerificationSessions(options: {
  conclusionReview?: {
    prepare(projectId: string, taskId: string, selection: ConclusionReviewSelection, ifMatch?: string): Promise<CreateVerificationInput>;
    assertAuthorized(record: VerificationRecord): void | Promise<void>;
    admit(owner: VerificationOwner, parentContext?: unknown): void | Promise<void>;
  };
  store: VerificationStore; codeRoot: string; resourceRoot: string; managementPorts(): number[];
  configuration(id: string, revision: number): Readonly<RuntimeModelConfiguration> | null | undefined;
  mutate<T>(operation: () => T | Promise<T>): Promise<T>; isClosing(): boolean;
  admit(owner: VerificationOwner): void | Promise<void>;
  admitRevision(owner: VerificationOwner): void | Promise<void>;
  admitRecheck(owner: VerificationOwner): void | Promise<void>;
  assertInputs(owner: VerificationOwner): void | Promise<void>;
  stopAuthor(record: VerificationRecord): Promise<void>;
  prepareRevision(record: VerificationRecord, instructions: string): Promise<Pick<VerificationAuthorRevision, 'mode' | 'configuration'>>;
  projectIds(): Promise<string[]>;
  prepare(projectId: string, taskId: string, selection: VerificationSelection, ifMatch?: string, parentContext?: unknown): Promise<CreateVerificationInput>;
  revise(record: VerificationRecord, requestId: string, instructions: string): Promise<{ outcome: string; text: string; sessionFile?: string; files?: string[]; diagnostic?: RunDiagnostic }>;
  export(record: VerificationRecord, text: string): Promise<string>;
}) {
  const store = options.store;
  const domain = createAgentSessionDomain<VerificationRecord>({ name: 'independent-verification',
    profile: {
      key: owner => `${owner.projectId}/${owner.taskId}/${owner.verificationId}`,
      projectId: owner => owner.projectId,
      configuration: owner => options.configuration(owner.configuration.id, owner.configuration.revision),
      admit: async owner => { if (owner.mode === 'conclusion-review') { await reviewOptions().assertAuthorized(await store.read(owner)); } else await options.admit(owner); },
      agentOptions: async owner => {
        const record = await store.read(owner);
        if (record.mode === 'conclusion-review') {
          await reviewOptions().assertAuthorized(record);
          return { projectId: record.projectId, workspace: { cwd: record.workspace, capabilityPolicy: 'text-only' as const, systemPrompt: CONCLUSION_REVIEW_INSTRUCTIONS }, sessionDirectory: record.sessionDirectory, codeRoot: options.codeRoot, resourceRoot: options.resourceRoot, managementPorts: options.managementPorts() };
        }
        return { projectId: record.projectId, analysisPython: analysisPythonFor(options.codeRoot), workspace: { cwd: record.workspace, systemPrompt: [
          'You are an independent verification analyst in OptraCall. Choose methods yourself and actually execute code when needed. Use only the copied inputs and provided business facts. Keep assumptions, unconfirmed meanings and differences visible. Do not infer causality from a numerical match.',
          'Work and write only inside this verification workspace. inputs/ contains fixed copies: do not edit these files; save transformations to new files. Do not search parent directories, other projects, native session history, Host metadata or the original author files. This is a soft instruction, not a sandbox. Shared tools and resources do not grant additional data or business-action authority.',
          'In the independent first turn do not seek the author answer. Later the Host may explicitly provide fixed author files for comparison. A repeated author script is reproducibility evidence, not an independent calculation. Do not publish assets, change source files or execute business actions.',
          OUTPUT_EVIDENCE_GUIDANCE,
          'Apply the same evidence standard to your own new claims; finding an author error does not prove your additions correct. State which author values were checked, which claims are your own new calculation or inference, and which business judgments remain unknown.',
        ] }, sessionDirectory: record.sessionDirectory, ...(record.native?.sessionFile ? { sessionFile: record.native.sessionFile } : {}), codeRoot: options.codeRoot, resourceRoot: options.resourceRoot, managementPorts: options.managementPorts() };
      }, capabilities: { ui: true },
    }, configurationSnapshot: options.configuration, mutate: options.mutate, isClosing: options.isClosing,
  });

  const reviewOptions = () => options.conclusionReview ?? (() => { throw new VerificationStoreError('conclusion_review_unavailable'); })();
  const asLegacy = (record: VerificationRecord): VerificationRecord => { if (record.mode === 'conclusion-review') throw new VerificationStoreError('verification_mode_mismatch', 404); return record; };
  const legacyRecord = async (owner: VerificationOwner) => asLegacy(await store.read(owner));
  const asReview = (record: VerificationRecord): ConclusionReviewRecord => { if (record.mode !== 'conclusion-review' || !record.review) throw new VerificationStoreError('conclusion_review_not_found', 404); return record as ConclusionReviewRecord; };
  const ordered = (value: unknown): unknown => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered((value as Record<string, unknown>)[key])])) : value;
  async function cancelReview(record: VerificationRecord, cleanup?: SessionCleanupRequest) {
    const ref = domain.ref(record);
    if (cleanup?.retryFailed === true) await domain.close(ref, cleanup);
    else await domain.stop(ref);
    return options.mutate(async () => {
      const current = asReview(await store.read(record));
      return ['preparing','ready','running'].includes(current.state) ? store.update(record, { state: 'cancelled' }) : current;
    });
  }
  async function readReview(owner: VerificationOwner): Promise<ConclusionReviewRecord> {
    const record = asReview(await store.read(owner));
    await reviewOptions().assertAuthorized(record);
    const contextEvidence = conclusionReviewContextEvidence(record, await store.readRuntimeEvidence(record));
    await reviewOptions().assertAuthorized(record);
    return { ...record, contextEvidence };
  }
  async function initialReview(record: VerificationRecord, parent?: VerificationReviewParent) {
    const ref = domain.ref(record);
    const eventFile = await open(path.join(store.recordDirectory(record), 'events.jsonl'), 'wx', 0o600);
    let writes = Promise.resolve();
    const unsubscribe = domain.subscribe(ref, event => { writes = writes.then(() => eventFile.writeFile(JSON.stringify(event) + '\n')).then(() => {}); });
    try {
      await domain.withSession(ref, async lease => {
        const current = () => domain.owns(ref, lease.context);
        const admitted = await options.mutate(async () => {
          if (!current()) return false;
          await parent?.assertCurrent();
          if (!['preparing', 'ready'].includes((await store.read(record)).state)) return false;
          await reviewOptions().assertAuthorized(await store.read(record));
          await parent?.assertCurrent();
          if (!current()) return false;
          await store.update(record, { state: 'running' });
          return true;
        });
        if (!admitted || !current()) return;
        const requestId = record.verificationId;
        const result = await lease.run({ requestId, text: record.review!.providedText,
          verifyBeforeDispatch: async () => { await parent?.assertCurrent(); await reviewOptions().assertAuthorized(await store.read(record)); await parent?.assertCurrent(); } });
        await writes;
        if (!current()) return;
        await options.mutate(async () => {
          if (!current() || (await store.read(record)).state !== 'running') return;
          await parent?.assertCurrent();
          if (!current()) return;
          await store.update(record, { native: nativeInput(result, requestId) });
        });
        if (!current()) return;
        if (result.outcome !== 'completed') { await terminal(record, result); return; }
        await options.mutate(async () => {
          if (!current()) return;
          await parent?.assertCurrent();
          const savedRecord = await store.read(record);
          if (savedRecord.state !== 'running') return;
          await reviewOptions().assertAuthorized(savedRecord);
          await store.verifyWorkspaceInputs(record);
          await store.readAuthorFiles(record);
          await parent?.assertCurrent();
          if (!domain.owns(ref, lease.context)) return;
          await store.saveReviewResult(record, resultInput(result, requestId));
          await parent?.assertCurrent();
          if (!domain.owns(ref, lease.context)) return;
          await store.update(record, { state: 'completed', native: nativeInput(result, requestId) });
        });
      });
    } catch (error) {
      await options.mutate(async () => { const current = await store.read(record); if (['preparing','ready','running'].includes(current.state)) await store.update(record, { state: (error as { code?: string })?.code === 'conclusion_review_result_invalid' ? 'failed' : 'unknown', diagnostic: runtimeDiagnostic(error), error: /^[A-Za-z0-9_-]{1,100}$/.test(String((error as { code?: unknown })?.code)) ? String((error as { code: unknown }).code) : 'conclusion_review_failed' }); }).catch(() => {});
    } finally {
      unsubscribe(); await writes.catch(() => {}); await eventFile.close();
      try { await domain.close(ref, { retryFailed: false }); }
      catch (error) { await options.mutate(() => store.update(record, { state: 'unknown', diagnostic: runtimeDiagnostic(error) })).catch(() => {}); }
    }
  }
  async function prepareReview(projectId: string, taskId: string, selection: ConclusionReviewSelection, ifMatch?: string, parent?: VerificationReviewParent) {
    reviewOptions();
    const owner = { projectId, taskId, verificationId: selection.verificationId };
    const prepared = await options.mutate(async () => {
      await parent?.assertCurrent();
      try {
        const previous = asReview(await store.read(owner));
        if (JSON.stringify(ordered(previous.selection)) !== JSON.stringify(ordered(selection))) throw new VerificationStoreError('verification_selection_conflict');
        await reviewOptions().assertAuthorized(previous);
        return { record: previous, created: false };
      } catch (error) { if (!(error instanceof VerificationStoreError) || error.code !== 'verification_not_found') throw error; }
      if (options.isClosing()) throw new VerificationStoreError('host_closing', 503);
      // The frozen business contract denies new work before resource admission.
      // UNKNOWN legacy handoff remains pending while its public lease closes.
      await reviewOptions().admit(owner, parent?.context);
      if (domain.busyInScope({ projectId }, record => record.taskId === taskId) || (await store.listForManagement(projectId, taskId)).some(record => ['preparing','ready','running'].includes(record.state) || record.authorRevision?.status === 'running')) throw new VerificationStoreError('session_busy');
      const input = await reviewOptions().prepare(projectId, taskId, selection, ifMatch);
      await parent?.assertCurrent();
      if (input.mode !== 'conclusion-review') throw new VerificationStoreError('conclusion_review_required');
      return store.create(input);
    });
    return prepared;
  }
  async function startReview(projectId: string, taskId: string, selection: ConclusionReviewSelection, ifMatch?: string) {
    const prepared = await prepareReview(projectId, taskId, selection, ifMatch);
    const owner = { projectId, taskId, verificationId: selection.verificationId };
    if (prepared.created) void initialReview(prepared.record).catch(async error => { await options.mutate(async () => { const current = await store.read(owner); if (['preparing','ready','running'].includes(current.state)) await store.update(owner, { state: 'unknown', diagnostic: runtimeDiagnostic(error) }); }).catch(() => {}); });
    return { review: asReview(prepared.record), created: prepared.created };
  }
  async function runReviewForParent(projectId: string, taskId: string, selection: ConclusionReviewSelection, parent: VerificationReviewParent, ifMatch?: string) {
    await parent.assertCurrent();
    let attached: VerificationRecord | undefined;
    let cancellation: Promise<void> | undefined;
    let cancellationFailed = false;
    const cancelAttached = (cleanup?: SessionCleanupRequest) => {
      if (!attached) return;
      // In-flight and successful cleanup keep their original Promise. Only the
      // trusted public parent retry may replace a failed cleanup attempt.
      if (!cancellation || cleanup?.retryFailed === true && cancellationFailed) {
        cancellationFailed = false;
        cancellation = cancelReview(attached, cleanup).then(() => {}, error => { cancellationFailed = true; throw error; });
      }
      return cancellation;
    };
    const unsubscribe = parent.onCancel(cancelAttached);
    try {
      const prepared = await prepareReview(projectId, taskId, selection, ifMatch, parent);
      if (prepared.created) {
        attached = prepared.record;
        try { await parent.assertCurrent(); }
        catch (error) { await cancelAttached(); throw error; }
        await initialReview(attached, parent);
        // Stopping the original domain can finish the child before cancelReview
        // reaches its durable state update. Read only after that same cleanup;
        // otherwise this return captures a stale running snapshot.
        await cancellation;
      }
      return { review: asReview(await store.read(prepared.record)), created: prepared.created };
    } finally { unsubscribe(); }
  }
  async function stopForTask(projectId: string, taskId: string) {
    // Revoke the common resources before waiting for the business mutation gate.
    await domain.closeAll({ projectId }, record => record.taskId === taskId);
    await options.mutate(async () => {
      for (const record of await store.listForManagement(projectId, taskId)) {
        const patch = {
          ...(['preparing', 'ready', 'running'].includes(record.state) ? { state: 'cancelled' as const } : {}),
          ...(record.authorRevision?.status === 'running' ? { authorRevision: { ...record.authorRevision, status: 'cancelled' as const } } : {}),
        };
        if (Object.keys(patch).length) await store.update(record, patch);
      }
    });
  }
  async function stopReview(owner: VerificationOwner) {
    const record = asReview(await store.read(owner));
    await options.admit(owner);
    if (['preparing','ready','running'].includes(record.state)) await cancelReview(record);
    const current = asReview(await store.read(owner));
    return { projectId: current.projectId, taskId: current.taskId, verificationId: current.verificationId, mode: current.mode, state: current.state };
  }
  async function listReviews(projectId: string, taskId?: string) {
    const records = (await store.listForManagement(projectId, taskId)).filter(record => record.mode === 'conclusion-review');
    const readable: ConclusionReviewRecord[] = [];
    for (const record of records) try { readable.push(await readReview(record)); } catch (error) { if (error instanceof VerificationStoreError && ['verification_record_corrupt','verification_snapshot_changed'].includes(error.code)) throw error; }
    return readable;
  }
  async function revalidateReviews() {
    for (const projectId of await options.projectIds()) for (const record of await store.listForManagement(projectId)) {
      if (record.mode !== 'conclusion-review' || !['preparing','ready','running'].includes(record.state)) continue;
      try { await reviewOptions().assertAuthorized(record); } catch { await cancelReview(record); }
    }
  }

  const resultInput = (result: SessionResult, requestId: string) => ({ text: result.text, requestId, ...(typeof result.sessionFile === 'string' ? { sessionFile: result.sessionFile } : (result.snapshot as { sessionFile?: string } | undefined)?.sessionFile ? { sessionFile: (result.snapshot as { sessionFile: string }).sessionFile } : {}) });
  const nativeInput = (result: SessionResult, requestId: string) => { const { text: _text, ...native } = resultInput(result, requestId); return native; };
  async function terminal(owner: VerificationOwner, result: SessionResult) {
    return options.mutate(() => store.update(owner, { state: result.outcome === 'cancelled' ? 'cancelled' : 'failed', ...(result.diagnostic ? { diagnostic: result.diagnostic } : {}) }));
  }
  async function initial(record: VerificationRecord) {
    const ref = domain.ref(record);
    const eventFile = await open(path.join(store.recordDirectory(record), 'events.jsonl'), 'wx', 0o600);
    let writes = Promise.resolve(), cold = true, coldTools = 0, exposed = record.independence.status === 'informed';
    const unsubscribe = domain.subscribe(ref, event => {
      writes = writes.then(() => eventFile.writeFile(JSON.stringify(event) + '\n')).then(() => {});
      if (cold && event.type === 'native' && event.event.type === 'tool_execution_start') {
        coldTools++;
        const args = JSON.stringify(event.event.args ?? event.event.input ?? {});
        if (record.authorFiles.some(file => args.includes(file.relativePath) || file.sourcePath && args.includes(file.sourcePath)) || args.includes(store.recordDirectory(record))) exposed = true;
      }
    });
    try {
      await domain.withSession(ref, async lease => {
        await options.mutate(() => store.update(record, { state: 'running', phase: 'cold' }));
        const firstId = randomUUID();
        const first = await lease.run({ requestId: firstId, text: `独立核算任务：${record.question}\n\n本轮提供 inputs/ 中的获准数据和 inputs/business-context.md，尚未提供作者答案。请自主决定计算、查证和呈现方式；条件不足、无法计算或保留未知也可以作为本轮回复。工具调用、自主迭代和自修复由你安排，不要求固定步骤、方法、工具或检查数量。` });
        await writes;
        if (!lease.context.isCurrent()) return;
        if (first.outcome !== 'completed') { await terminal(record, first); return; }
        await options.mutate(async () => {
          if (!lease.context.isCurrent()) return;
          await options.assertInputs(record);
          await store.saveColdResult(record, resultInput(first, firstId));
          await store.verifyWorkspaceInputs(record);
          await store.update(record, { native: resultInput(first, firstId), independence: { status: exposed ? 'informed' : coldTools ? 'observed' : 'unknown', note: exposed ? '捕获到冷读阶段可能接触作者产物；本次按知情复核记录。' : coldTools ? '仅在捕获工具活动范围内未观察到直接提前读取目标产物；不是安全隔离或完整访问证明。' : '已使用独立会话，但未捕获工具复算；不能确认独立计算已完成。' } });
          await store.revealAuthor(record);
        });
        if (!lease.context.isCurrent()) return;
        cold = false;
        const fixed = await store.read(record);
        const secondId = randomUUID();
        const second = await lease.run({ requestId: secondId, text: authorContext(await store.readAuthorFiles(fixed), fixed.workspace) });
        await writes;
        if (!lease.context.isCurrent()) return;
        if (second.outcome !== 'completed') { await terminal(record, second); return; }
        await options.mutate(async () => {
          if (!lease.context.isCurrent()) return;
          await options.assertInputs(record);
          await store.verifyWorkspaceInputs(record);
          await store.readAuthorFiles(record);
          await store.saveComparisonResult(record, resultInput(second, secondId));
          await store.update(record, { state: 'completed', native: resultInput(second, secondId) });
        });
      });
    } catch (error) {
      const current = await store.read(record);
      if (!['cancelled','interrupted'].includes(current.state)) await options.mutate(() => store.update(record, { state: 'unknown', diagnostic: runtimeDiagnostic(error) })).catch(() => {});
    } finally { unsubscribe(); await writes.catch(() => {}); await eventFile.close(); await domain.close(ref).catch(() => {}); }
  }
  async function start(projectId: string, taskId: string, selection: VerificationSelection, ifMatch?: string) {
    const owner = { projectId, taskId, verificationId: selection.verificationId };
    // An existing accepted intent never re-reads changed sources or dispatches again.
    try {
      const previous = await legacyRecord(owner);
      const ordered = (value: unknown): unknown => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered((value as Record<string, unknown>)[key])])) : value;
      if (JSON.stringify(ordered(previous.selection)) !== JSON.stringify(ordered(selection))) throw new VerificationStoreError('verification_selection_conflict');
      return { verification: previous, created: false };
    } catch (error) { if (!(error instanceof VerificationStoreError) || error.code !== 'verification_not_found') throw error; }
    const prepared = await options.mutate(async () => { await options.admit(owner); return store.create(await options.prepare(projectId, taskId, selection, ifMatch)); });
    if (prepared.created) void initial(prepared.record).catch(async error => { await options.mutate(() => store.update(owner, { state: 'unknown', diagnostic: runtimeDiagnostic(error) })).catch(() => {}); });
    return { verification: prepared.record, created: prepared.created };
  }
  async function read(owner: VerificationOwner) {
    const record = await legacyRecord(owner), current = await domain.read(domain.ref(record));
    const authorReports = (await store.readAuthorFiles(record)).map(file => authorPreview(file, record.workspace));
    const evidence = contextEvidence(record, await store.readRuntimeEvidence(record));
    return { ...record, id: record.verificationId, status: record.state, phase: record.phase === 'compare' ? 'comparison' : record.phase, model: record.configuration, independence: { ...record.independence, details: record.independence.note }, revision: record.authorRevision ? { ...record.authorRevision, text: record.authorRevision.reportText } : undefined, uiRequests: current.pendingUI.map(event => event.request), authorReports, contextEvidence: evidence };
  }
  async function stop(owner: VerificationOwner) {
    const record = await legacyRecord(owner);
    if (record.authorRevision?.status === 'running') {
      await options.mutate(() => store.update(owner, { authorRevision: { ...record.authorRevision!, status: 'cancelled' } }));
      await options.stopAuthor(record); return read(owner);
    }
    if (!['preparing','ready','running'].includes(record.state)) return read(owner);
    await domain.stop(domain.ref(record));
    await options.mutate(() => store.update(owner, { state: 'cancelled' }));
    return read(owner);
  }
  async function revise(owner: VerificationOwner, instructions = '') {
    const record = await options.mutate(async () => {
      await options.admit(owner); const record = await legacyRecord(owner); await options.admitRevision(owner);
      if (record.state !== 'completed' || !record.comparisonResult || record.revisionCount) throw new VerificationStoreError('verification_revision_unavailable');
      const metadata = await options.prepareRevision(record, instructions);
      return store.update(owner, { revisionCount: 1, authorRevision: { requestId: randomUUID(), status: 'running', ...metadata } });
    });
    void (async () => {
      try {
        const result = await options.revise(record, record.authorRevision!.requestId, instructions);
        await options.mutate(async () => {
          const latest = await store.read(owner);
          if (latest.authorRevision?.status !== 'running') return;
          await store.update(owner, { ...(result.diagnostic ? { diagnostic: result.diagnostic } : {}), authorRevision: { ...latest.authorRevision, status: result.outcome === 'completed' && result.text.trim() && result.files?.length ? 'completed' : result.outcome === 'cancelled' ? 'cancelled' : 'failed', ...(result.outcome === 'completed' && result.files?.length ? { reportText: result.text } : {}), ...(result.sessionFile ? { sessionFile: result.sessionFile } : {}), ...(result.files ? { files: result.files } : {}) } });
        });
      } catch (error) { await options.mutate(async () => {
        const latest = await store.read(owner);
        if (latest.authorRevision?.status !== 'running') return;
        const diagnostic = runtimeDiagnostic(error);
        const provenSourceFailure = diagnostic.code === 'verification_source_changed' || diagnostic.code === 'verification_source_missing';
        await store.update(owner, { authorRevision: { ...latest.authorRevision, status: provenSourceFailure ? 'failed' : 'unknown' }, diagnostic });
      }); }
    })();
    return read(owner);
  }
  async function recheck(owner: VerificationOwner) {
    const record = await options.mutate(async () => {
      await options.admit(owner); const current = await legacyRecord(owner); await options.admitRecheck(owner);
      if (current.recheckCount || current.authorRevision?.status !== 'completed' || !current.authorRevision.reportText) throw new VerificationStoreError('verification_recheck_unavailable');
      if (!options.configuration(current.configuration.id, current.configuration.revision)) throw new VerificationStoreError('configuration_required');
      await store.verifyWorkspaceInputs(owner);
      await store.stageRevision(owner, current.authorRevision.reportText);
      return store.update(owner, { phase: 'recheck', state: 'running', recheckCount: 1 });
    });
    void domain.withSession(domain.ref(record), async lease => {
      const report = record.authorRevision!.reportText!;
      let end = Math.min(8000, report.length);
      if (end > 0 && end < report.length && /[\uD800-\uDBFF]/.test(report[end - 1]!) && /[\uDC00-\uDFFF]/.test(report[end]!)) end--;
      const requestId = randomUUID(), result = await lease.run({ requestId, text: `这是对已见作者产物的修订复查，不是新的冷读独立核算。原数据与业务口径已核对固定副本；若发现新变化请明确无法沿用。本记录唯一新稿requestId=${record.authorRevision!.requestId}，SHA256=${createHash('sha256').update(report).digest('hex')}。完整固定稿可按需自主读取，位置 author-revision/revision.md。以下仅主动提供[0,${end})/${report.length} UTF-16摘要，不表示已读全文：\n${report.slice(0, end)}\n请自主复查前次差异及新稿中与本次问题相关的重要内容和新增主张，保留实际核查范围、证据与未知。可以一致或无需新增错误；不要求固定工具、步骤或检查数量，不自动要求下一轮修改。` });
      if (!lease.context.isCurrent()) return;
      if (result.outcome !== 'completed') { await terminal(owner, result); return; }
      await options.mutate(async () => { if (!lease.context.isCurrent()) return; await options.assertInputs(owner); await store.verifyWorkspaceInputs(owner, { revision: true }); await store.readAuthorFiles(owner); await store.saveRecheckResult(owner, resultInput(result, requestId)); await store.update(owner, { state: 'completed', native: resultInput(result, requestId) }); });
    }).catch(async error => { await options.mutate(() => store.update(owner, { state: 'unknown', diagnostic: runtimeDiagnostic(error) })).catch(() => {}); }).finally(() => domain.close(domain.ref(record)).catch(() => {}));
    return read(owner);
  }
  async function exportReport(owner: VerificationOwner) {
    return options.mutate(async () => {
    const record = await legacyRecord(owner);
    if (!record.comparisonResult) throw new VerificationStoreError('verification_result_required');
    const text = `# 独立核算记录\n\n问题：${record.question}\n\n模型：${record.configuration.provider}/${record.configuration.model}\n\n独立性：${record.independence.status}；${record.independence.note ?? ''}\n\n## 首次独立结果\n\n${record.coldResult?.text ?? '未取得'}\n\n## 对照与分歧\n\n${record.comparisonResult.text}\n\n${record.recheckResult ? `## 修订复查\n\n${record.recheckResult.text}\n\n` : ''}本记录仅覆盖所列范围和固定输入，不表示业务采用、实际执行或效果验证。\n`;
    const exportedFile = await options.export(record, text);
    await store.update(owner, { exportedFile });
    return exportedFile;
    });
  }
  async function closeAll(filter: { projectId?: string; provider?: string } = {}) {
    await domain.closeAll(filter);
    for (const projectId of filter.projectId ? [filter.projectId] : await options.projectIds()) {
      for (const record of await store.listForManagement(projectId)) {
        const verifierMatches = !filter.provider || record.configuration.provider === filter.provider;
        const revisionMatches = !filter.provider || record.authorRevision?.mode === 'fixed-draft' && record.authorRevision.configuration?.provider === filter.provider;
        if (!verifierMatches && !revisionMatches) continue;
        if (!['preparing','ready','running'].includes(record.state) && record.authorRevision?.status !== 'running') continue;
        await options.mutate(async () => {
          const current = await store.read(record);
          if (verifierMatches && ['preparing','ready','running'].includes(current.state)) await store.update(record, { state: 'interrupted', diagnostic: runtimeDiagnostic({ code: 'runtime_closed' }) });
          if (revisionMatches && current.authorRevision?.status === 'running') await store.update(record, { authorRevision: { ...current.authorRevision, status: 'unknown' }, diagnostic: runtimeDiagnostic({ code: 'runtime_closed' }) });
        });
      }
    }
  }
  return { start, read, stop, revise, recheck, exportReport, list: async (projectId: string, taskId?: string) => (await store.listForManagement(projectId, taskId)).filter(record => record.mode !== 'conclusion-review'), closeAll, stopForTask,
    readFixedAuthor: async (owner: VerificationOwner, relativePath: string) => { const record = await legacyRecord(owner); return store.readFixedAuthor(record, relativePath); },
    startReview, runReviewForParent, readReview, stopReview, listReviews, revalidateReviews,
    readFixedReviewReport: async (owner: VerificationOwner) => { const record = await readReview(owner); const report = await store.readFixedAuthor(record, record.review.report.relativePath); await reviewOptions().assertAuthorized(await store.read(owner)); return report; },
    legacyState: (projectId: string, taskId: string) => readVerificationLegacyState(store, domain, projectId, taskId),
    /** Host-only automatic consumer of this same domain, never another runtime.
     * Its caller owns material/version records; the common lease owns resources. */
    withAutomaticSession: async <T>(record: VerificationRecord, use: (session: {
      lease: SessionLease<VerificationRecord>;
      reopen(plan: SessionExecutionPlan): Promise<unknown>;
      read(): ReturnType<typeof domain.read>;
      subscribe(listener: (event: ProjectEvent) => void): () => void;
    }) => Promise<T>): Promise<T> => {
      const current = await legacyRecord(record);
      const ref = domain.ref(current);
      return domain.withSession(ref, lease => use({ lease,
        reopen: plan => lease.reopen(domain.execution(ref, plan)),
        read: () => domain.read(ref),
        subscribe: listener => domain.subscribe(ref, event => listener(event)),
      }));
    },
    stopAutomatic: async (owner: VerificationOwner) => domain.stop(domain.ref(await legacyRecord(owner))),
    closeAutomatic: async (owner: VerificationOwner, cleanup?: Partial<SessionCleanupRequest>) => domain.close(domain.ref(await store.read(owner)), cleanup),
    registerAutomaticOrigin: (record: VerificationRecord) => domain.registerFresh(domain.ref(asLegacy(record))),
    hasUnprovenProjectWriter: async (projectId: string) => (await store.listForManagement(projectId)).some(record => {
      if (record.mode === 'conclusion-review') return false;
      const state = domain.executionState(domain.ref(record));
      return state.unmanagedSeen || state.mode === 'unmanaged' || state.mode === 'unknown'
        || Boolean(record.native?.sessionFile && !state.freshRegistered);
    }),
    automaticUI: async (owner: VerificationOwner) => (await domain.read(domain.ref(await legacyRecord(owner)))).pendingUI.map(event => event.request),
    busyForTask: (projectId: string, taskId: string) => domain.busyInScope({ projectId }, record => record.taskId === taskId),
    busy: async (projectId: string, taskId?: string) => (await store.listForManagement(projectId, taskId)).some(record => domain.busy(domain.ref(record)) || ['preparing','ready','running'].includes(record.state) || record.authorRevision?.status === 'running'),
    respondUI: async (owner: VerificationOwner, input: { id: string; value?: string | boolean; cancelled?: boolean }) => domain.respondUI(domain.ref(await legacyRecord(owner)), input),
  };
}
