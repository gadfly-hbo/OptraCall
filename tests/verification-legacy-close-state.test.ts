import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createAgentSessionDomain, type SessionRuntime } from '../src/host/agent-sessions.ts';
import { createAnalysisReviewTransition } from '../src/host/analysis-review-transition.ts';
import { readVerificationLegacyState } from '../src/host/verification-sessions.ts';
import type { VerificationRecord } from '../src/host/verification-store.ts';
import type { RuntimeModelConfiguration } from '../src/host/config-store.ts';
import type { ProjectEvent, ProjectSnapshot } from '../src/agent/project-runtime.ts';

function deferred() { let resolve!: () => void; const promise = new Promise<void>(yes => { resolve = yes; }); return { promise, resolve }; }
const model: RuntimeModelConfiguration = { id: 'synthetic-close', name: 'synthetic', revision: 1, provider: 'synthetic', model: 'synthetic', api: 'openai-completions', apiKey: 'synthetic-only', baseUrl: 'http://127.0.0.1:1' };
class ClosingRuntime implements SessionRuntime {
  alive = false; busy = false; pendingUI: Extract<ProjectEvent, { type: 'ui.request' }>[] = [];
  entered = deferred(); release = deferred(); modelCalls = 0;
  state(): ProjectSnapshot { return { sessionId: 'synthetic-close', messages: [], tools: [], status: 'idle', sdkVersion: 'synthetic', capabilities: {} }; }
  async open() { this.alive = true; return this.state(); }
  async snapshot() { return this.state(); }
  subscribe(_listener: (event: ProjectEvent) => void) { return () => {}; }
  start(): never { this.modelCalls++; throw new Error('readiness must not run a model'); }
  startCommand(): never { this.modelCalls++; throw new Error('readiness must not run a command'); }
  async stop() {}
  async close() { this.entered.resolve(); await this.release.promise; this.alive = false; }
  async respondUI() { return {}; }
  async setEditorState() {}
}
function fixture(t: TestContext, records: VerificationRecord[]) {
  const runtimes: ClosingRuntime[] = [];
  const domain = createAgentSessionDomain<VerificationRecord>({ name: 'legacy-close-state-test',
    profile: { key: owner => `${owner.projectId}/${owner.taskId}/${owner.verificationId}`, projectId: owner => owner.projectId, configuration: () => model,
      agentOptions: async owner => ({ projectId: owner.projectId, workspace: { cwd: process.cwd(), systemPrompt: [] }, sessionDirectory: process.cwd(), codeRoot: process.cwd(), resourceRoot: process.cwd(), managementPorts: [] }) },
    configurationSnapshot: () => model, mutate: async fn => await fn(), isClosing: () => false,
    createAgent: () => { const runtime = new ClosingRuntime(); runtimes.push(runtime); return runtime; },
  });
  const store = { listForManagement: async (projectId: string, taskId?: string) => records.filter(record => record.projectId === projectId && (!taskId || record.taskId === taskId)) };
  t.after(async () => { for (const runtime of runtimes) runtime.release.resolve(); await domain.closeAll(); });
  return { domain, runtimes, state: (projectId: string, taskId: string) => readVerificationLegacyState(store, domain, projectId, taskId) };
}
const record = (projectId: string, taskId: string, verificationId: string, extra: Partial<VerificationRecord> = {}) => ({ projectId, taskId, verificationId, configuration: model, state: 'completed', ...extra }) as VerificationRecord;

test('legacy transition waits for live idle resources and their original public close promise', async t => {
  const old = record('project-a', 'task-a', 'old');
  const f = fixture(t, [old]), ref = f.domain.ref(old);
  await f.domain.open(ref);
  await f.domain.withSession(ref, async () => {});
  assert.equal(f.domain.live(ref), true);
  assert.equal(f.domain.busy(ref), false);
  assert.equal((await f.state(old.projectId, old.taskId)).busy, true, 'the pre-close idle live resource is still legacy ownership');
  const closing = f.domain.close(ref); await f.runtimes[0].entered.promise;
  assert.equal(f.domain.busy(ref), false, 'idle close deliberately does not block this ref as an operation');
  assert.equal(f.domain.busyInScope({ projectId: old.projectId }, value => value.taskId === old.taskId), true, 'the public domain still owns the closing resource');
  const transition = createAnalysisReviewTransition({ initial: 'conclusion', legacyState: async owner => f.state(owner.projectId, owner.taskId) });
  const during = await transition.status(old);
  assert.equal(during.state, 'waiting', 'ready must not precede actual legacy resource cleanup');
  assert.equal(during.reason, 'legacy_running');
  assert.equal(f.runtimes[0].modelCalls, 0);
  f.runtimes[0].release.resolve(); await closing;
  assert.equal((await transition.status(old)).state, 'ready');
});

test('closing resources in another owner or the new review contract do not become legacy occupancy', async t => {
  const otherTask = record('project-a', 'task-b', 'other-task'), otherProject = record('project-b', 'task-a', 'other-project');
  const currentReview = record('project-a', 'task-a', 'new-review', { mode: 'conclusion-review' });
  const f = fixture(t, [otherTask, otherProject, currentReview]);
  const closings: Promise<void>[] = [];
  for (const owner of [otherTask, otherProject, currentReview]) {
    const ref = f.domain.ref(owner); await f.domain.open(ref);
    closings.push(f.domain.close(ref)); await f.runtimes.at(-1)!.entered.promise;
  }
  assert.equal(f.domain.busyInScope({ projectId: 'project-a' }, owner => owner.taskId === 'task-a'), true);
  assert.deepEqual(await f.state('project-a', 'task-a'), { busy: false, unknown: false }, 'new review closing is not reclassified as old work');
  assert.equal((await f.state('project-a', 'task-b')).busy, true, 'the actual old task still owns its close');
  assert.equal((await f.state('project-b', 'task-a')).busy, true, 'the other project keeps independent ownership');
  assert.deepEqual(await f.state('project-empty', 'task-a'), { busy: false, unknown: false });
  for (const runtime of f.runtimes) runtime.release.resolve(); await Promise.all(closings);
  assert.deepEqual(await f.state('project-a', 'task-b'), { busy: false, unknown: false });
  assert.equal(f.runtimes.reduce((sum, runtime) => sum + runtime.modelCalls, 0), 0);
});
