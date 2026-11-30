import { createAnalysisReviewTransition } from '../src/host/analysis-review-transition.ts';
import { readVerificationLegacyState } from '../src/host/verification-sessions.ts';
import type { VerificationRecord } from '../src/host/verification-store.ts';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { createAgentSessionDomain, type SessionContext, type SessionLease, type SessionRuntime, type SessionResult } from '../src/host/agent-sessions.ts';
import { ProjectRuntimeError, type ProjectAgentOptions, type ProjectEvent, type ProjectSnapshot } from '../src/agent/project-runtime.ts';
import type { RuntimeModelConfiguration } from '../src/host/config-store.ts';

function deferred<T>() { let resolve!: (value: T) => void, reject!: (error: unknown) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const configuration = (id: string): RuntimeModelConfiguration => ({ id, name: id, revision: 1, provider: id, model: 'synthetic', api: 'openai-completions', apiKey: 'synthetic-only', baseUrl: 'http://127.0.0.1:1' });
class Transport implements SessionRuntime {
  alive = false; busy = false; pendingUI: Extract<ProjectEvent, { type: 'ui.request' }>[] = [];
  options: ProjectAgentOptions; calls: { text: string; id: string; kind: string }[] = [];
  openWait?: ReturnType<typeof deferred<void>>; closeWait?: ReturnType<typeof deferred<void>>; stopWait?: ReturnType<typeof deferred<void>>;
  closeError?: Error; closeCalls = 0; stopCalls = 0; editor?: string;
  recordAutomaticAction?: (data: Record<string, unknown>) => Promise<void>;
  closed = deferred<void>(); closeTask?: Promise<void>;
  listeners = new Set<(event: ProjectEvent) => void>();
  active?: ReturnType<typeof deferred<SessionResult>>;
  constructor(options: ProjectAgentOptions) { this.options = options; }
  state(): ProjectSnapshot { return { sessionId: `${this.options.projectId}-native`, messages: [], tools: [], status: this.busy ? 'running' : 'idle', sdkVersion: 'synthetic', capabilities: {} }; }
  async open() { if (this.openWait) await Promise.race([this.openWait.promise, this.closed.promise.then(() => { throw new ProjectRuntimeError('runtime_closed'); })]); this.alive = true; this.emit({ type: 'snapshot', snapshot: this.state() }); return this.state(); }
  async snapshot() { return this.state(); }
  subscribe(listener: (event: ProjectEvent) => void) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  emit(event: ProjectEvent) { for (const listener of this.listeners) listener(event); }
  execute(text: string, id: string, kind: string) {
    this.calls.push({ text, id, kind }); this.busy = true; const active = deferred<SessionResult>(); this.active = active;
    const completion = active.promise.finally(() => { this.busy = false; if (this.active === active) this.active = undefined; });
    this.emit({ type: 'run.accepted', requestId: id });
    return { requestId: id, accepted: Promise.resolve(), completion };
  }
  start(text: string, id: string) { return this.execute(text, id, 'prompt'); }
  startCommand(text: string, id: string) { return this.execute(text, id, 'command'); }
  settle(text = 'done') { this.active?.resolve({ outcome: 'completed', text }); }
  async stop() { this.stopCalls++; if (this.stopWait) await this.stopWait.promise; this.active?.resolve({ outcome: 'cancelled', text: '' }); }
  close() {
    if (!this.closeTask) this.closeTask = (async () => { this.closeCalls++; this.alive = false; this.closed.resolve(); this.active?.resolve({ outcome: 'cancelled', text: '' }); if (this.closeWait) await this.closeWait.promise; if (this.closeError) throw this.closeError; })();
    return this.closeTask;
  }
  async respondUI(input: { id: string }) { this.pendingUI = this.pendingUI.filter(item => item.request.id !== input.id); return {}; }
  async setEditorState(text: string) { this.editor = text; }
}
function harness(name = 'synthetic', settings: { mutate?: <T>(operation: () => T | Promise<T>) => Promise<T>; setup?: (agent: Transport) => void; capabilities?: { commands?: boolean; ui?: boolean; editor?: boolean }; admit?: (owner: string) => void | Promise<void> } = {}) {
  const configurations = new Map(['a', 'b'].map(id => [id, configuration(id)]));
  let selected = configurations.get('a')!;
  const agents: Transport[] = [], events: { owner: string; event: ProjectEvent; context: SessionContext<string> }[] = [];
  const domain = createAgentSessionDomain<string>({ name,
    profile: { key: owner => owner, projectId: owner => owner.split('/')[0], configuration: () => selected,
      agentOptions: owner => ({ projectId: owner, workspace: { cwd: '/synthetic', systemPrompt: [] }, sessionDirectory: '/synthetic/sessions', codeRoot: '/synthetic', resourceRoot: '/synthetic/pi', managementPorts: [] }), capabilities: settings.capabilities, admit: settings.admit },
    configurationSnapshot: id => configurations.get(id), mutate: settings.mutate ?? (async operation => operation()), isClosing: () => false,
    publish: (owner, event, context) => { events.push({ owner, event, context }); },
    createAgent: options => { const agent = new Transport(options); settings.setup?.(agent); agents.push(agent); return agent; },
  });
  return { domain, agents, events, configurations, select(id: string) { selected = configurations.get(id)!; } };
}
async function until(check: () => boolean) { for (let n = 0; n < 100; n++) { if (check()) return; await tick(); } assert.fail('Expected transport observation did not arrive'); }

test('read and subscribe do not construct resources; refs are restricted to their domain', async () => {
  const a = harness('projects'), b = harness('requirements'), c = harness('third-feature');
  const ref = a.domain.ref('p/t'), unsubscribe = a.domain.subscribe(ref, () => {});
  assert.deepEqual(await a.domain.read(ref), { live: false, busy: false, opening: false, pendingUI: [] });
  assert.equal(a.agents.length + b.agents.length + c.agents.length, 0);
  assert.throws(() => b.domain.busy(ref), { code: 'invalid_session_reference' });
  await assert.rejects(c.domain.read(ref), { code: 'invalid_session_reference' }); unsubscribe();
});

test('Host scope busy reads the existing operation through preparation and finalization without opening or blocking other scopes', async () => {
  const h = harness('scope-read'), third = harness('third-feature'), prepared = deferred<void>(), finish = deferred<void>();
  assert.equal(h.domain.busyInScope({ projectId: 'project-a' }), false);
  assert.equal(h.agents.length, 0);
  const pending = h.domain.withSession(h.domain.ref('project-a/deck-a'), async () => { prepared.resolve(); await finish.promise; });
  await prepared.promise;
  assert.equal(h.domain.busyInScope({ projectId: 'project-a' }), true);
  assert.equal(h.domain.busyInScope({ projectId: 'project-b' }), false);
  assert.equal(h.domain.busyInScope({ provider: 'a' }), true);
  assert.equal(h.domain.busyInScope({ provider: 'b' }), false);
  assert.equal(third.domain.busyInScope({ projectId: 'project-a' }), false, 'the third consumer has independent authoritative state');
  assert.equal(h.agents.length, 0, 'a scope query cannot create an SDK resource');
  await h.domain.closeAll({ projectId: 'project-a' });
  assert.equal(h.domain.busyInScope({ projectId: 'project-a' }), true, 'cancelled finalization still owns the operation');
  finish.resolve(); await pending;
  assert.equal(h.domain.busyInScope({ projectId: 'project-a' }), false);
  await h.domain.closeAll();
});

test('Host scope busy includes matching resource retirement until actual close completion', async () => {
  const closed = deferred<void>();
  const h = harness('scope-retirement', { setup: agent => { agent.closeWait = closed; } });
  const ref = h.domain.ref('project-a/deck-a');
  await h.domain.open(ref);
  assert.equal(h.domain.busyInScope({ projectId: 'project-a' }), false);
  const closing = h.domain.closeAll({ projectId: 'project-a' });
  await until(() => h.agents[0]!.closeCalls === 1);
  assert.equal(h.domain.busyInScope({ projectId: 'project-a' }), true);
  assert.equal(h.domain.busyInScope({ projectId: 'project-b' }), false);
  assert.equal(h.domain.busyInScope({ provider: 'b' }), false);
  closed.resolve(); await closing;
  assert.equal(h.domain.busyInScope({ projectId: 'project-a' }), false);
});

test('accepted preserves busy until completion; newer operation invalidates captured callbacks', async () => {
  const h = harness(), ref = h.domain.ref('p/t');
  const run = h.domain.start(ref, { text: 'first', requestId: 'first' });
  assert.equal(h.domain.busy(ref), true); await run.accepted;
  assert.throws(() => h.domain.start(ref, { text: 'competing', requestId: 'duplicate' }), { code: 'session_busy' });
  const firstEvent = h.events.find(item => item.event.type === 'run.accepted')!;
  assert.equal(firstEvent.context.isCurrent(), true);
  h.agents[0]!.settle(); await run.completion; assert.equal(h.domain.busy(ref), false); assert.equal(run.context.isCurrent(), true);
  const second = h.domain.start(ref, { text: 'second', requestId: 'second' }); await second.accepted;
  assert.equal(firstEvent.context.isCurrent(), false); assert.equal(run.context.isCurrent(), false);
  const count = h.events.length; h.agents[0]!.emit({ type: 'text.delta', text: 'late', requestId: 'first' }); assert.equal(h.events.length, count);
  h.agents[0]!.settle(); await second.completion; await h.domain.closeAll();
});

test('three profiles use one implementation with separate owners, events and cancellation', async () => {
  const scopes = ['projects', 'requirements', 'third-feature'].map(name => harness(name));
  const refs = scopes.map(h => h.domain.ref('same-id'));
  const runs = scopes.map((h, i) => h.domain.start(refs[i]!, { text: 'hello', requestId: 'same-request' }));
  await Promise.all(runs.map(run => run.accepted));
  await scopes[0]!.domain.stop(refs[0]!); assert.equal((await runs[0]!.completion).outcome, 'cancelled');
  for (const i of [1, 2]) { assert.equal(scopes[i]!.domain.busy(refs[i]!), true); assert.equal(scopes[i]!.agents[0]!.stopCalls, 0); scopes[i]!.agents[0]!.settle(); await runs[i]!.completion; }
  assert.equal(scopes[1]!.events.some(item => item.event.type === 'run.settled'), false);
  await Promise.all(scopes.map(h => h.domain.closeAll()));
});

test('a domain waiting for startup UI does not block unrelated domains', async () => {
  const opening = deferred<void>();
  const blocked = harness('projects', { setup: agent => { agent.openWait = opening; agent.pendingUI = [{ type: 'ui.request', request: { id: 'q', method: 'input', title: 'startup' } }]; } });
  const other = harness('third-feature'), blockedRef = blocked.domain.ref('same'), otherRef = other.domain.ref('same');
  const blockedRun = blocked.domain.start(blockedRef, { text: 'waiting', requestId: 'waiting' });
  const rejected = assert.rejects(blockedRun.completion, { code: 'runtime_closed' }); await until(() => blocked.agents.length === 1);
  const otherRun = other.domain.start(otherRef, { text: 'independent', requestId: 'independent' }); await otherRun.accepted;
  assert.equal((await blocked.domain.read(blockedRef)).pendingUI.length, 1); await blocked.domain.stop(blockedRef); await rejected;
  assert.equal(other.domain.busy(otherRef), true); assert.equal(other.agents[0]!.stopCalls, 0); other.agents[0]!.settle(); await otherRun.completion; await other.domain.closeAll();
});

test('concurrent explicit opens share transport and startup cancellation prevents a prompt', async () => {
  const opened = deferred<void>();
  const h = harness('project', { setup: agent => { agent.openWait = opened; } }), ref = h.domain.ref('p/t');
  const one = h.domain.open(ref), two = h.domain.open(ref);
  await until(() => h.agents.length === 1); assert.equal(h.domain.busy(ref), true);
  const stopped = h.domain.stop(ref); opened.resolve(); await stopped;
  await assert.rejects(one, { code: 'runtime_closed' }); await assert.rejects(two, { code: 'runtime_closed' });
  assert.equal(h.agents[0]!.calls.length, 0);
});

test('provider close can cancel ownership waiting behind the Host mutation gate', async () => {
  const gate = deferred<void>(); let queued = false;
  const h = harness('requirements', { mutate: async operation => { queued = true; await gate.promise; return operation(); } }), ref = h.domain.ref('r');
  const run = h.domain.start(ref, { text: 'must never send', requestId: 'blocked' });
  await until(() => queued); await h.domain.closeAll({ provider: 'a' });
  assert.equal(h.agents.length, 0); gate.resolve(); await assert.rejects(run.completion, { code: 'runtime_closed' });
  assert.equal(h.domain.busy(ref), false);
});

test('lease fixes configuration across turns, owns the gap and cannot escape its callback', async () => {
  const h = harness(), ref = h.domain.ref('r'), gap = deferred<void>(); let lease!: SessionLease<string>;
  const work = h.domain.withSession(ref, async current => { lease = current; const first = current.run({ text: 'one', requestId: 'one' }); await until(() => h.agents[0]?.busy === true); h.agents[0]!.settle(); await first; await gap.promise; return current.run({ text: 'two', requestId: 'two' }); });
  await until(() => Boolean(lease) && h.agents[0]?.calls.length === 1 && !h.agents[0]?.busy);
  h.select('b'); assert.equal(h.domain.busy(ref), true); gap.resolve(); await until(() => h.agents[0]?.calls.length === 2);
  assert.equal(h.agents.length, 1); assert.equal(h.agents[0]!.options.configuration.provider, 'a'); h.agents[0]!.settle(); await work;
  assert.throws(() => lease.start({ text: 'escaped', requestId: 'three' }), { code: 'generation_cancelled' }); await h.domain.closeAll();
});

test('one lease rejects concurrent turns and preserves its first run identity', async () => {
  const h = harness(), ref = h.domain.ref('r');
  await h.domain.withSession(ref, async lease => {
    const first = lease.start({ text: 'first', requestId: 'first' }); await first.accepted;
    assert.throws(() => lease.start({ text: 'second', requestId: 'second' }), { code: 'session_busy' });
    assert.equal(first.context.isCurrent(), true); h.agents[0]!.settle(); await first.completion;
  });
  assert.equal(h.agents[0]!.calls.length, 1); await h.domain.closeAll();
});

test('gap cancellation prevents a second turn without releasing somebody else’s operation', async () => {
  const h = harness(), ref = h.domain.ref('r'), gap = deferred<void>();
  const work = h.domain.withSession(ref, async lease => { const first = lease.run({ text: 'one', requestId: 'one' }); await until(() => h.agents[0]?.busy === true); h.agents[0]!.settle(); await first; await gap.promise; return lease.run({ text: 'two', requestId: 'two' }); });
  await until(() => h.agents[0]?.calls.length === 1 && !h.agents[0]?.busy); await h.domain.stop(ref); assert.equal(h.domain.busy(ref), true);
  gap.resolve(); await assert.rejects(work, { code: 'generation_cancelled' }); assert.equal(h.agents[0]!.calls.length, 1); await h.domain.closeAll();
});

test('abandoned in-flight lease drains before becoming idle and preserves callback failure', async () => {
  for (const shouldThrow of [false, true]) {
    const h = harness(), ref = h.domain.ref('r'), proceed = deferred<void>(), stopping = deferred<void>(), original = new Error('business callback failed');
    const work = h.domain.withSession(ref, async lease => { void lease.run({ text: 'one', requestId: 'one' }); await proceed.promise; if (shouldThrow) throw original; return 'premature success'; });
    const rejected = assert.rejects(work, shouldThrow ? error => error === original : { code: 'generation_cancelled' });
    await until(() => h.agents[0]?.busy === true); h.agents[0]!.stopWait = stopping; proceed.resolve(); await until(() => h.agents[0]!.stopCalls > 0);
    assert.equal(h.domain.busy(ref), true); stopping.resolve(); await rejected; assert.equal(h.domain.busy(ref), false); await h.domain.closeAll();
  }
});

test('return during native opening closes the opening and never dispatches the abandoned run', async () => {
  const opening = deferred<void>(), proceed = deferred<void>();
  const h = harness('requirements', { setup: agent => { agent.openWait = opening; } }), ref = h.domain.ref('r');
  const work = h.domain.withSession(ref, async lease => { void lease.run({ text: 'one', requestId: 'one' }); await proceed.promise; });
  const rejected = assert.rejects(work, { code: 'generation_cancelled' });
  await until(() => h.agents.length === 1); proceed.resolve(); await rejected;
  assert.equal(h.agents[0]!.closeCalls, 1); assert.equal(h.agents[0]!.calls.length, 0); assert.equal(h.domain.busy(ref), false);
});

test('closing old provider A keeps replacement B opening and late A callbacks isolated', async () => {
  const h = harness(), ref = h.domain.ref('r'); await h.domain.open(ref);
  const old = h.agents[0]!, wait = deferred<void>(); old.closeWait = wait; h.select('b');
  const replacement = h.domain.open(ref); await until(() => h.agents.length === 2 && old.closeCalls === 1);
  const count = h.events.length, clearing = h.domain.closeAll({ provider: 'a' });
  old.emit({ type: 'ui.editor', text: 'old draft' }); assert.equal(h.events.length, count);
  assert.equal(h.domain.busy(ref), true); wait.resolve(); await clearing; await replacement;
  assert.equal(h.domain.live(ref), true); assert.equal(h.agents[1]!.closeCalls, 0); assert.equal((await h.domain.read(ref)).context?.isCurrent(), true); await h.domain.closeAll();
});

test('explicit close permits replacement while its old generation is still draining', async () => {
  const h = harness(), ref = h.domain.ref('r'); await h.domain.open(ref);
  const old = h.agents[0]!, wait = deferred<void>(); old.closeWait = wait;
  const closing = h.domain.close(ref); await h.domain.open(ref); assert.equal(h.agents.length, 2);
  wait.resolve(); await closing; assert.equal(h.domain.live(ref), true); assert.equal(h.agents[1]!.closeCalls, 0); await h.domain.closeAll();
});

test('closing an accepted run retains busy until its resource has safely closed', async () => {
  const h = harness(), ref = h.domain.ref('r');
  const run = h.domain.start(ref, { text: 'accepted', requestId: 'accepted' }); await run.accepted;
  const wait = deferred<void>(); h.agents[0]!.closeWait = wait;
  const closing = h.domain.close(ref);
  try {
    assert.equal(h.domain.busy(ref), true, 'close must not release an admitted operation before resource drain');
    assert.throws(() => h.domain.start(ref, { text: 'competing', requestId: 'competing' }), { code: 'session_busy' });
    assert.equal(run.context.isCurrent(), false, 'closing revokes late business writes immediately');
    await run.completion;
    assert.equal(h.domain.busy(ref), true, 'settled model completion alone does not prove the held resource close finished');
  } finally { wait.resolve(); await closing; await run.completion; }
  assert.equal(h.domain.busy(ref), false);
});

test('failed resource close remains busy and is available to a later explicit close', async () => {
  const h = harness(), ref = h.domain.ref('r'); await h.domain.open(ref);
  h.agents[0]!.closeError = new Error('close did not establish termination');
  await assert.rejects(h.domain.close(ref), { message: 'session_close_failed' });
  assert.equal(h.domain.busy(ref), true, 'a failed close must not be advertised as idle');
  assert.throws(() => h.domain.start(ref, { text: 'unsafe replacement', requestId: 'unsafe' }), { code: 'session_busy' });
  await assert.rejects(h.domain.open(ref), { code: 'session_busy' });
  await assert.rejects(h.domain.close(ref), { message: 'session_close_failed' });
  h.agents[0]!.closeTask = undefined; h.agents[0]!.closeError = undefined;
  await h.domain.close(ref); assert.equal(h.domain.busy(ref), false);
});

test('R2: an MCP loader opening failure releases its owner only after actual cleanup succeeds', async () => {
  const cleaned = deferred<void>();
  const h = harness('r2-clean-open', { setup: agent => {
    if (agent.options.projectId !== 'p/failing') return;
    agent.open = async () => { throw new Error('mcp_config_sdk_loader_unavailable'); };
    agent.closeWait = cleaned;
  } });
  const ref = h.domain.ref('p/failing');
  const rejected = assert.rejects(h.domain.open(ref), { message: 'mcp_config_sdk_loader_unavailable' });
  await until(() => h.agents[0]?.closeCalls === 1);
  assert.equal(h.domain.busy(ref), true, 'cleanup in progress still owns the opening');
  assert.equal((await h.domain.read(ref)).opening, true);
  assert.throws(() => h.domain.start(ref, { text: 'must not dispatch', requestId: 'blocked-open' }), { code: 'session_busy' });
  const other = h.domain.start(h.domain.ref('p/healthy'), { text: 'independent owner', requestId: 'healthy-open' });
  await other.accepted;
  h.agents[1]!.settle(); await other.completion;
  cleaned.resolve(); await rejected;
  assert.equal(h.domain.busy(ref), false);
  assert.deepEqual(await h.domain.read(ref), { live: false, busy: false, opening: false, pendingUI: [] });
  assert.equal(h.agents[0]!.calls.length, 0);
  assert.equal(h.agents[0]!.closeCalls, 1);
  assert.equal(h.agents.length, 2, 'failure cleanup never reopens or replays the failed owner');
  await h.domain.closeAll();
});

test('R2: failed or unknown cleanup after an MCP loader opening failure quarantines only the original owner', async t => {
  for (const cleanupError of ['synthetic_cleanup_failed', 'protected_cleanup_unknown']) await t.test(cleanupError, async () => {
    const h = harness('r2-failed-open', { setup: agent => {
      if (agent.options.projectId !== 'p/failing') return;
      agent.open = async () => { throw new Error('mcp_config_sdk_loader_unavailable'); };
      agent.closeError = new Error(cleanupError);
    } });
    const ref = h.domain.ref('p/failing');
    await assert.rejects(h.domain.open(ref), { message: 'mcp_config_sdk_loader_unavailable' });
    assert.equal(h.domain.busy(ref), true);
    assert.equal(h.domain.executionState(ref).mode, 'unknown');
    assert.equal((await h.domain.read(ref)).opening, false);
    await assert.rejects(h.domain.open(ref), { code: 'session_busy' });
    assert.throws(() => h.domain.start(ref, { text: 'must not dispatch', requestId: 'blocked-open' }), { code: 'session_busy' });
    const count = h.events.length;
    h.agents[0]!.emit({ type: 'snapshot', snapshot: h.agents[0]!.state() });
    assert.equal(h.events.length, count, 'failed opening callbacks cannot become current');
    const other = h.domain.start(h.domain.ref('p/healthy'), { text: 'independent owner', requestId: 'healthy-open' });
    await other.accepted; h.agents[1]!.settle(); await other.completion;
    assert.equal(h.domain.busy(ref), true);
    assert.equal(h.agents[0]!.closeCalls, 1, 'neither reads nor another owner automatically retries failed cleanup');
    await assert.rejects(h.domain.close(ref), { message: 'session_close_failed' });
    h.agents[0]!.closeTask = undefined; h.agents[0]!.closeError = undefined;
    await h.domain.close(ref);
    assert.equal(h.domain.busy(ref), false);
    assert.equal(h.domain.executionState(ref).mode, 'none');
    assert.equal(h.agents[0]!.calls.length, 0);
    assert.equal(h.agents.length, 2, 'an explicit close retries cleanup alone');
    await h.domain.closeAll();
  });
});

test('failed close of idle A preserves an already admitted replacement B and retries only A', async () => {
  const h = harness(), ref = h.domain.ref('r'); await h.domain.open(ref);
  const old = h.agents[0]!, wait = deferred<void>(); old.closeWait = wait; old.closeError = new Error('old A termination unknown');
  const closeA = h.domain.closeAll({ provider: 'a' }); const rejected = assert.rejects(closeA, { message: 'session_close_failed' });
  h.select('b'); const runB = h.domain.start(ref, { text: 'already admitted B', requestId: 'b' }); await runB.accepted;
  wait.resolve(); await rejected;
  assert.equal(runB.context.isCurrent(), true); assert.equal(h.agents[1]!.closeCalls, 0); assert.equal(h.agents[1]!.alive, true);
  await assert.rejects(h.domain.closeAll({ provider: 'a' }), { message: 'session_close_failed' }); assert.equal(h.agents[1]!.closeCalls, 0);
  h.agents[1]!.settle(); assert.equal((await runB.completion).outcome, 'completed'); assert.equal(h.domain.busy(ref), true);
  old.closeTask = undefined; old.closeError = undefined; await h.domain.closeAll({ provider: 'a' });
  assert.equal(h.domain.busy(ref), false); assert.equal(h.domain.live(ref), true); await h.domain.closeAll();
});

test('UI works during opening, expired answers reject, and commands need declared capabilities', async () => {
  const opening = deferred<void>();
  const h = harness('projects', { capabilities: { ui: true, commands: true, editor: true }, setup: agent => { agent.openWait = opening; agent.pendingUI = [{ type: 'ui.request', request: { id: 'question', method: 'input', title: 'startup' } }]; } }), ref = h.domain.ref('p/t');
  const work = h.domain.open(ref); await until(() => h.agents.length === 1);
  const read = await h.domain.read(ref); assert.equal(read.opening, true); assert.equal(read.context?.isCurrent(), true); assert.equal(read.pendingUI[0]?.request.id, 'question');
  await h.domain.respondUI(ref, { id: 'question', value: 'answer' }); await assert.rejects(h.domain.respondUI(ref, { id: 'question' }), { code: 'ui_request_expired' });
  opening.resolve(); await work; await h.domain.setEditorState(ref, 'draft'); assert.equal(h.agents[0]!.editor, 'draft');
  const run = h.domain.start(ref, { kind: 'command', text: '/new', requestId: 'cmd' }); await run.accepted; assert.equal(h.agents[0]!.calls[0]?.kind, 'command'); h.agents[0]!.settle(); await run.completion; await h.domain.closeAll();
  const noUI = harness('requirements'); await assert.rejects(noUI.domain.respondUI(noUI.domain.ref('r'), { id: 'any' }), { code: 'unsupported_session_capability' });
});

test('configuration identity includes model and thinking settings even with unchanged credentials', async () => {
  const h = harness(), ref = h.domain.ref('r');
  h.configurations.get('a')!.thinkingLevel = 'high';
  const gap = deferred<void>(); const work = h.domain.withSession(ref, async lease => { await gap.promise; return lease.run({ text: 'never send', requestId: 'one' }); });
  h.configurations.get('a')!.thinkingLevel = 'low'; gap.resolve(); await assert.rejects(work, { code: 'configuration_changed' }); assert.equal(h.agents.length, 0);
});

test('business-only lease preflight can return without creating a worker', async () => {
  const h = harness(), ref = h.domain.ref('r');
  assert.equal(await h.domain.withSession(ref, lease => { assert.equal(lease.context.isCurrent(), true); assert.equal(h.domain.busy(ref), true); return 'existing receipt'; }), 'existing receipt');
  assert.equal(h.agents.length, 0); assert.equal(h.domain.busy(ref), false);
});

test('explicit open rechecks business admission even when reusing an idle transport', async () => {
  let archived = false;
  const h = harness('projects', { admit: () => { if (archived) throw new ProjectRuntimeError('project_archived'); } }), ref = h.domain.ref('p/t');
  await h.domain.open(ref); archived = true;
  await assert.rejects(h.domain.open(ref), { code: 'project_archived' });
  assert.equal(h.agents.length, 1); await h.domain.closeAll();
});

test('one close failure does not skip other resources and is not reported as success', async () => {
  const h = harness(); await h.domain.open(h.domain.ref('one')); await h.domain.open(h.domain.ref('two'));
  h.agents[0]!.closeError = new Error('synthetic close failure');
  await assert.rejects(h.domain.closeAll(), { message: 'session_close_failed' }); assert.equal(h.agents[1]!.closeCalls, 1);
  await assert.rejects(h.domain.closeAll(), { message: 'session_close_failed' });
});

test('ER01: owner cancellation overrides stale failure diagnostics while preserving native retry count', async () => {
  for (const kind of ['prompt', 'command'] as const) {
    const h = harness('diagnostic-cancellation', { capabilities: { commands: true } }), ref = h.domain.ref('p/t');
    const run = h.domain.start(ref, { text: 'synthetic cancellation race', requestId: 'diagnostic-cancel-race', kind });
    await run.accepted;
    const agent = h.agents[0]!;
    agent.stop = async () => { agent.stopCalls++; agent.active?.resolve({ outcome: 'failed', text: '', diagnostic: { code: 'request_terminated', stage: 'native_request', message: '原生模型请求意外终止，底层原因尚未确定。', retryCount: 2 } }); };
    await h.domain.stop(ref);
    const result = await run.completion;
    assert.equal(result.outcome, 'cancelled');
    assert.deepEqual(result.diagnostic, { code: 'cancelled', stage: kind === 'command' ? 'native_command' : 'native_request', message: '本次操作已取消。', retryCount: 2 });
    assert.equal(agent.calls.length, 1); assert.equal(agent.stopCalls, 1);
    await h.domain.closeAll();
  }
});

test('V020 exact stop observes the original request atomically; a stale preparation id cannot cancel a newer owned run', async t => {
  const h = harness('exact-preparation-stop'), ref = h.domain.ref('p/preparation'); t.after(() => h.domain.closeAll());
  const run = h.domain.start(ref, { text: 'new preparation', requestId: 'current-request' });
  await run.accepted;
  assert.equal(await h.domain.stop(ref, { expectedRequestId: 'earlier-request' }), false);
  assert.equal(h.agents[0]!.stopCalls, 0);
  assert.equal(h.domain.currentRequestId(ref), 'current-request');
  assert.equal(await h.domain.stop(ref, { expectedRequestId: 'current-request' }), true);
  assert.equal((await run.completion).outcome, 'cancelled');
});

test('V020 automatic receipt uses the original idle lease and cannot append after cancellation', async t => {
  const h = harness('automatic-receipt'), ref = h.domain.ref('p/t'); t.after(() => h.domain.closeAll());
  const appended: Record<string, unknown>[] = [];
  await h.domain.withSession(ref, async lease => {
    const run = lease.start({ text: 'original analysis', requestId: 'analysis-request' }); await run.accepted;
    h.agents[0]!.recordAutomaticAction = async data => { appended.push(data); };
    await assert.rejects(lease.recordAutomaticAction({ requestId: 'analysis-request', node: 'review', phase: 'started' }), { code: 'session_busy' });
    h.agents[0]!.settle(); await run.completion;
    await lease.recordAutomaticAction({ requestId: 'analysis-request', node: 'review', phase: 'started' });
    assert.equal(appended.length, 1);
    await h.domain.stop(ref);
    await assert.rejects(lease.recordAutomaticAction({ requestId: 'analysis-request', node: 'ir', phase: 'started' }), { code: 'generation_cancelled' });
    assert.equal(appended.length, 1);
  });
});

test('memberPackExecutionScope drains and retires Turn 1 resource so Turn 2 spawns a fresh executor without protected_executor_draining', async t => {
  const created: Array<{ drainCalls: number; closeCalls: number; turns: string[]; draining: boolean }> = [];
  let seq = 0;
  class ManagedMemberPackTransport extends Transport {
    draining = false;
    drainCalls = 0;
    turns: string[] = [];
    constructor(options: ProjectAgentOptions) {
      super(options);
      created.push(this);
    }
    override execute(text: string, id: string, kind: string) {
      this.turns.push(text);
      if (this.draining) {
        const err = Object.assign(new Error('protected_executor_draining'), { code: 'protected_executor_draining' });
        return { requestId: id, accepted: Promise.reject(err), completion: Promise.reject(err) };
      }
      const run = super.execute(text, id, kind);
      this.settle(`ok:${text}`);
      return run;
    }
    async drain() {
      this.drainCalls += 1;
      this.draining = true;
    }
  }
  const cfg = configuration('member-pack');
  const domain = createAgentSessionDomain<string>({
    name: 'member-pack-continuation',
    profile: {
      key: owner => owner,
      projectId: owner => owner.split('/')[0]!,
      configuration: () => cfg,
      executionMode: () => 'ordinary',
      agentOptions: owner => ({
        projectId: owner.split('/')[0]!,
        taskId: owner.split('/')[1]!,
        projectDirectory: '/synthetic/project',
        memberPackWorkspaceRoot: '/synthetic/mp-ws',
        memberPackExecutionScope: {
          id: `mp-scope-${++seq}`,
          profile: 'ordinary',
          cwd: '/synthetic/mp-ws/020_clean',
          readRoots: ['/synthetic/mp-ws/020_clean'],
          writableRoot: '/synthetic/mp-ws/060_reports',
          writeRoots: ['/synthetic/mp-ws/060_reports'],
          pythonRuntimes: [],
        },
        sessionDirectory: '/synthetic/sessions',
        codeRoot: '/synthetic',
        resourceRoot: '/synthetic/pi',
        managementPorts: [],
      }),
    },
    configurationSnapshot: id => (id === cfg.id ? cfg : undefined),
    mutate: async operation => operation(),
    isClosing: () => false,
    publish: () => {},
    createAgent: opts => new ManagedMemberPackTransport(opts),
  });
  t.after(() => domain.closeAll());

  const ref = domain.ref('p/t');
  const turn1 = await domain.withSession(ref, lease => lease.run({ text: 'turn-1-write', requestId: 'req-1' }));
  assert.equal(turn1.outcome, 'completed');
  assert.equal(created.length, 1);
  assert.equal(created[0]!.drainCalls, 1);
  assert.equal(created[0]!.closeCalls, 1);

  const turn2 = await domain.withSession(ref, lease => lease.run({ text: 'turn-2-write', requestId: 'req-2' }));
  assert.equal(turn2.outcome, 'completed');
  assert.equal(created.length, 2, 'Turn 2 MUST open a fresh executor after Turn 1 retired its drained memberPackExecutionScope');
  assert.deepEqual(created[0]!.turns, ['turn-1-write']);
  assert.deepEqual(created[1]!.turns, ['turn-2-write']);
  assert.equal(created[1]!.drainCalls, 1);
  assert.equal(created[1]!.closeCalls, 1);
});

test('policyFingerprint change retires cached idle session and spawns a fresh session with updated permissions (R2 Round-6)', async t => {
  const cfg = configuration('pol');
  let currentPolicy = 'grant-set-v1';
  let openCount = 0;
  let closeCount = 0;
  const domain = createAgentSessionDomain<string>({
    name: 'policy-regear-test',
    profile: {
      key: id => id,
      projectId: () => 'proj-1',
      configuration: () => cfg,
      policyFingerprint: () => currentPolicy,
      agentOptions: owner => ({
        projectId: owner.split('/')[0]!,
        taskId: owner.split('/')[1]!,
        sessionDirectory: '/synthetic',
        draft: '',
        codeRoot: '/synthetic',
        resourceRoot: '/synthetic/pi',
        managementPorts: [],
      }),
    },
    configurationSnapshot: id => (id === cfg.id ? cfg : undefined),
    mutate: async op => op(),
    isClosing: () => false,
    publish: () => {},
    createAgent: opts => {
      openCount += 1;
      const agent = new Transport(opts);
      const origClose = agent.close.bind(agent);
      agent.close = async () => { closeCount += 1; return origClose(); };
      return agent;
    },
  });
  t.after(() => domain.closeAll());

  const ref = domain.ref('p/t');
  await domain.open(ref);
  assert.equal(openCount, 1);
  // Same fingerprint reuses open session
  await domain.open(ref);
  assert.equal(openCount, 1);
  assert.equal(closeCount, 0);

  // Grant or pack permission change alters policyFingerprint -> MUST close stale session and open fresh session!
  currentPolicy = 'grant-set-v2-revoked';
  await domain.open(ref);
  assert.equal(openCount, 2, 'Changed policyFingerprint MUST retire stale session and spawn a fresh session');
  assert.equal(closeCount, 1);
});

// CNR legacy lifecycle regression uses this original reviewed public-domain test owner.
{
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

}
