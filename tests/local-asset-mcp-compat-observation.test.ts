import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createLocalAssetMcpBridge } from '../src/agent/local-asset-mcp.ts';
import { semanticContextProviderPayload } from '../src/agent/semantic-context-wire.ts';
import { legacyReadSemanticContextParameters, readSemanticContextParameters, semanticGraphParameters } from '../src/agent/semantic-context.ts';
import { startToolProvider, type SyntheticToolCall } from './fixtures/tool-provider.ts';
import { startTestHost } from './fixtures/host-process.ts';
import { readJson } from './fixtures/joint-context.ts';
import { sessionEvents } from './fixtures/session-events.ts';
import { approvedTaskSkills } from '../src/host/task-assignment.ts';

// Issue #168: deterministic synthetic proof (using only public Host/bridge/wire seams,
// zero ProjectAgent direct imports in compliance with IN07) covering:
// 1. OpenAI-compatible wire schema projection for read_semantic_context (openai-completions &
//    openai-responses) without mutating registered TypeBox schemas or strict tools.
// 2. Separation of failedCalls, cancelledCalls, validationFailures, directCalls, and codemodeCalls.
// 3. Reliable local-asset MCP observation across live session, session close, Host restart
//    (read-only native JSONL reconstruction), zero-call sessions, cross-task isolation,
//    and sensitive-data hygiene.
// Note: Real GLM-5.3-Flash[zai] live verification requires explicit authorization and remains NOT_RUN.

test('#168 T1 wire unit: semanticContextProviderPayload projects openai-completions & openai-responses without mutating TypeBox schemas or strict tools', () => {
  for (const parameters of [legacyReadSemanticContextParameters, readSemanticContextParameters, semanticGraphParameters]) {
    const before = JSON.stringify(parameters);
    const completionsPayload = { tools: [{ type: 'function', function: { name: 'read_semantic_context', strict: false, parameters: { anyOf: [{ type: 'object' }] } } }] };
    const projectedComp = semanticContextProviderPayload('openai-completions', completionsPayload, parameters) as typeof completionsPayload;
    assert.ok(projectedComp);
    const pComp = projectedComp.tools[0]!.function.parameters as Record<string, unknown>;
    assert.equal(pComp.type, 'object');
    assert.ok(Array.isArray(pComp.anyOf) && pComp.anyOf.length > 0, 'F1: wire schema must preserve anyOf branch constraints');
    assert.equal(pComp.additionalProperties, false);
    const propsComp = pComp.properties as Record<string, Record<string, unknown>>;
    assert.equal('target' in propsComp, parameters !== semanticGraphParameters, 'graph-only gains no legacy target');
    assert.equal('operation' in propsComp, parameters !== legacyReadSemanticContextParameters, 'legacy gains no graph operation');
    if (parameters === legacyReadSemanticContextParameters) assert.deepEqual(propsComp.action, { type: 'string', enum: ['find', 'read', 'trace'] });
    if (parameters === readSemanticContextParameters) assert.deepEqual(propsComp.action, { type: 'string', enum: ['find', 'read', 'trace', 'graph'] });
    if (parameters === semanticGraphParameters) assert.deepEqual(propsComp.action, { type: 'string', const: 'graph' });

    const responsesPayload = { tools: [{ type: 'function', name: 'read_semantic_context', strict: false, parameters: { anyOf: [{ type: 'object' }] } }] };
    const projectedResp = semanticContextProviderPayload('openai-responses', responsesPayload, parameters) as typeof responsesPayload;
    assert.ok(projectedResp);
    assert.equal((projectedResp.tools[0]!.parameters as Record<string, unknown>).type, 'object');
    assert.equal(JSON.stringify(parameters), before, 'registered TypeBox schema must remain completely immutable');
  }

  // Strict tools and unrelated tools stay untouched.
  assert.equal(semanticContextProviderPayload('openai-completions', { tools: [{ type: 'function', function: { name: 'read_semantic_context', strict: true, parameters: {} } }] }, readSemanticContextParameters), undefined);
  assert.equal(semanticContextProviderPayload('openai-responses', { tools: [{ type: 'function', name: 'read_semantic_context', strict: true, parameters: {} }] }, readSemanticContextParameters), undefined);
  assert.equal(semanticContextProviderPayload('openai-completions', { tools: [{ type: 'function', function: { name: 'studio_assets', parameters: {} } }] }, readSemanticContextParameters), undefined);
});

test('#168 T3: LocalAssetMcpBridge separates failedCalls and cancelledCalls from successful round-trips', async t => {
  let mode: 'ok' | 'fail' | 'hang' = 'ok';
  const bridge = await createLocalAssetMcpBridge({
    semanticContext: true,
    invoke: async (_inv, signal) => {
      if (mode === 'fail') {
        const err = new Error('semantic_denied') as Error & { code: string };
        err.code = 'semantic_denied';
        throw err;
      }
      if (mode === 'hang') {
        await new Promise<void>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
        });
      }
      return { content: [{ type: 'text', text: 'ok' }], details: {} };
    },
  });
  t.after(() => bridge.close());

  const meta = { feature: 'semantic-context', action: 'find', toolCallId: 'tc-1', requestId: 'req-1', sessionId: 'sess-1' };
  await bridge.callTool('semantic_context', { action: 'find', query: 'a' }, meta, new AbortController().signal, 'semantic_context_run_unavailable');

  mode = 'fail';
  await assert.rejects(
    bridge.callTool('semantic_context', { action: 'find', query: 'b' }, { ...meta, toolCallId: 'tc-2' }, new AbortController().signal, 'semantic_context_run_unavailable'),
    /semantic_denied/,
  );

  mode = 'hang';
  const controller = new AbortController();
  const pending = bridge.callTool('semantic_context', { action: 'find', query: 'c' }, { ...meta, toolCallId: 'tc-3' }, controller.signal, 'semantic_context_run_unavailable');
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(pending, /semantic_context_run_unavailable/);

  assert.equal(bridge.stats.clientCalls, 2, 'completed MCP round-trips (1 ok + 1 error reply)');
  assert.equal(bridge.stats.serverHandlerCalls, 3, 'server handler ran for ok, fail, and in-flight cancelled call');
  assert.equal(bridge.stats.failedCalls, 1, 'failed MCP call must be counted separately');
  assert.equal(bridge.stats.cancelledCalls, 1, 'cancelled MCP call must be counted separately');
});

test('#168 T4/T5: Host settings localMcp survives session close and Host restart via read-only native JSONL without marking history as live or leaking secrets', { timeout: 180_000 }, async t => {
  const scratch = await mkdtemp(path.join(os.tmpdir(), 'optracall-168-host-'));
  const dataRoot = path.join(scratch, 'host');
  const projectsRoot = path.join(scratch, 'projects');
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); await rm(scratch, { recursive: true, force: true }); });

  const secretKey = 'synthetic-168-never-persist-secret';
  const secretBody = 'UNIQUE_ENTERPRISE_BODY_NEVER_IN_OBSERVATION_168';

  const host1 = await startTestHost({ dataRoot, projectsRoot });
  let projectId = '';
  let taskAId = '';
  let taskBId = '';
  let sessionFileA = '';
  try {
    await readJson(await host1.request('/api/configuration', 'PUT', {
      name: '168 Host persistence test', provider: 'openai-compatible',
      baseUrl: provider.baseUrl, model: 'synthetic-168-host', apiKey: secretKey,
    }));
    const { project } = await readJson(await host1.request('/api/projects', 'POST', { name: '168 观测持久化项目' }), 201);
    projectId = project.id;

    // Publish one enterprise material so task A reads real content through MCP.
    const createdMat = await readJson(await host1.request('/api/enterprise-materials', 'POST', { title: '168 合成材料', body: secretBody, scope: '' }), 201);
    const enabledMat = await readJson(await host1.request(`/api/enterprise-materials/${createdMat.material.id}/enable`, 'POST', { expectedVersion: createdMat.material.version }));
    const entTarget = { kind: 'enterprise', storeId: enabledMat.storeId, materialId: createdMat.material.id, revisionId: enabledMat.material.activeRevisionId };

    const { task: taskA } = await readJson(await host1.request(`/api/projects/${projectId}/tasks`, 'POST', {
      name: '168 任务A', assignment: { type: 'analysis', skill: { ...approvedTaskSkills.analysis! } },
    }), 201);
    const { task: taskB } = await readJson(await host1.request(`/api/projects/${projectId}/tasks`, 'POST', { name: '168 任务B' }), 201);
    taskAId = taskA.id;
    taskBId = taskB.id;

    const plan: SyntheticToolCall[] = [
      { name: 'read_semantic_context', arguments: {} },
      { name: 'read_semantic_context', arguments: { action: 'read', target: entTarget } },
    ];
    provider.setResponder(({ requestNumber }) => {
      const call = plan[requestNumber - 1];
      return call ? { calls: [call] } : { text: '168 任务A 已完成读取。' };
    });

    const routeA = `/api/projects/${projectId}/tasks/${taskAId}`;
    const stream = await sessionEvents(host1, projectId, taskAId);
    try {
      await readJson(await host1.request(routeA + '/messages', 'POST', { requestId: randomUUID(), text: '请读取 168 合成材料。' }), 202);
      const terminal = await stream.terminal;
      assert.equal(terminal.type, 'run.settled');
      if (terminal.type === 'run.settled') assert.equal(terminal.outcome, 'completed', JSON.stringify(terminal));
    } finally { await stream.close(); }

    const stateA = await readJson(await host1.request(routeA));
    sessionFileA = stateA.task.sessionFile;

    // 1. Live session: settings.localMcp must report lifecycle='live' with separated counts.
    const liveSettings = await readJson(await host1.request('/api/external-dispatch/settings'));
    assert.ok(liveSettings.localMcp, 'live session must populate settings.localMcp');
    assert.equal(liveSettings.localMcp.lifecycle, 'live');
    assert.equal(liveSettings.localMcp.projectId, projectId);
    assert.equal(liveSettings.localMcp.taskId, taskAId);
    assert.equal(liveSettings.localMcp.clientCalls, 1);
    assert.equal(liveSettings.localMcp.serverHandlerCalls, 1);
    assert.equal(liveSettings.localMcp.validationFailures, 1);
    assert.equal(liveSettings.localMcp.directCalls, 1);

    // Cross-task: Task B snapshot must NOT inherit Task A's live localAssetMcp observation.
    const stateB = await readJson(await host1.request(`/api/projects/${projectId}/tasks/${taskBId}`));
    assert.equal(stateB.snapshot.capabilities.localAssetMcp, undefined, 'unopened Task B must not inherit Task A localAssetMcp');

    // 2. Close Task A session (toggling a task capability closes the live worker):
    // settings.localMcp must stay present with lifecycle='closed' (not live, not null).
    await readJson(await host1.request(routeA + '/simulation-tools', 'PUT', { enabled: true }));
    const closedSettings = await readJson(await host1.request('/api/external-dispatch/settings'));
    assert.ok(closedSettings.localMcp, 'closed session observation must not vanish');
    assert.equal(closedSettings.localMcp.lifecycle, 'closed', 'closed session must not claim to be live');
    assert.equal(closedSettings.localMcp.clientCalls, 1);
    assert.equal(closedSettings.localMcp.validationFailures, 1);
  } finally {
    await host1.close();
  }

  // Verify native JSONL persisted optracall.local-asset-mcp without leaking secrets or asset body.
  const rawNative = await readFile(sessionFileA, 'utf8');
  const mcpEntries = rawNative.trim().split('\n').map(line => JSON.parse(line)).filter(e => e.type === 'custom' && e.customType === 'optracall.local-asset-mcp');
  assert.ok(mcpEntries.length >= 1, 'native JSONL must persist optracall.local-asset-mcp observation');
  const mcpJson = JSON.stringify(mcpEntries);
  assert.ok(!mcpJson.includes(secretKey), 'observation entry must never contain API key');
  assert.ok(!mcpJson.includes(secretBody), 'observation entry must never contain asset body text');

  // 3. Restart Host on the same dataRoot/projectsRoot: settings.localMcp must reconstruct read-only from native JSONL.
  const host2 = await startTestHost({ dataRoot, projectsRoot });
  try {
    const restartedSettings = await readJson(await host2.request('/api/external-dispatch/settings'));
    assert.ok(restartedSettings.localMcp, 'Host restart must reconstruct latest proven observation from native JSONL');
    assert.equal(restartedSettings.localMcp.lifecycle, 'historical', 'restarted Host must mark reconstructed observation as historical, never live');
    assert.equal(restartedSettings.localMcp.source, 'native-history');
    assert.equal(restartedSettings.localMcp.projectId, projectId);
    assert.equal(restartedSettings.localMcp.taskId, taskAId);
    assert.equal(restartedSettings.localMcp.clientCalls, 1);
    assert.equal(restartedSettings.localMcp.serverHandlerCalls, 1);
    assert.equal(restartedSettings.localMcp.validationFailures, 1);
    const settingsJson = JSON.stringify(restartedSettings.localMcp);
    assert.ok(!settingsJson.includes(secretKey) && !settingsJson.includes(secretBody), 'settings response must never leak secret or body');

    // 4. Zero-call run on Task B updates latest observation with clientCalls=0 (distinguishable from null/never-observed).
    provider.setResponder(() => ({ text: '168 任务B 零工具调用直接完成。' }));
    const routeB = `/api/projects/${projectId}/tasks/${taskBId}`;
    const streamB = await sessionEvents(host2, projectId, taskBId);
    try {
      await readJson(await host2.request(routeB + '/messages', 'POST', { requestId: randomUUID(), text: '无需调用工具，直接回答。' }), 202);
      const terminalB = await streamB.terminal;
      assert.equal(terminalB.type, 'run.settled');
      if (terminalB.type === 'run.settled') assert.equal(terminalB.outcome, 'completed', JSON.stringify(terminalB));
    } finally { await streamB.close(); }

    const zeroCallSettings = await readJson(await host2.request('/api/external-dispatch/settings'));
    assert.ok(zeroCallSettings.localMcp);
    assert.equal(zeroCallSettings.localMcp.lifecycle, 'live');
    assert.equal(zeroCallSettings.localMcp.taskId, taskBId);
    assert.equal(zeroCallSettings.localMcp.clientCalls, 0);
    assert.equal(zeroCallSettings.localMcp.serverHandlerCalls, 0);
    assert.equal(zeroCallSettings.localMcp.validationFailures, 0);
  } finally {
    await host2.close();
  }
});

test('#168 R1 F3: 20 newer empty opened tasks do not hide older proven MCP history on Host restart, and budget exhaustion reports incomplete/unknown honestly', { timeout: 180_000 }, async t => {
  const { findLatestLocalAssetMcpObservation } = await import('../src/host/local-asset-mcp-observation.ts');
  const { mkdir, writeFile } = await import('node:fs/promises');

  // 1. Unit check: 22 tasks that ALL have lastRun (MCP record on the oldest 22nd task) ->
  // bounded 20-file scan must NOT return null; must return lifecycle='unknown' with scanCoverage.
  const unitRoot = await mkdtemp(path.join(os.tmpdir(), 'optracall-168-f3-unit-'));
  t.after(() => rm(unitRoot, { recursive: true, force: true }));
  const projRoot = path.join(unitRoot, 'proj');
  await mkdir(path.join(projRoot, '020_clean'), { recursive: true });
  const tasks: any[] = [];
  const baseMs = Date.parse('2026-12-01T00:00:00.000Z');
  for (let i = 0; i < 22; i++) {
    const taskId = `task-${String(i).padStart(2, '0')}`;
    const sessDir = path.join(unitRoot, 'sessions', taskId);
    await mkdir(sessDir, { recursive: true });
    const sessFile = path.join(sessDir, 'session.jsonl');
    const ts = new Date(baseMs + i * 60_000).toISOString();
    const lines = [JSON.stringify({ type: 'session', version: 3, id: `sess-${i}`, timestamp: ts, cwd: path.join(projRoot, '020_clean') })];
    if (i === 0) {
      lines.push(JSON.stringify({
        type: 'custom', id: 'e-mcp', parentId: null, timestamp: ts,
        customType: 'optracall.local-asset-mcp',
        data: { schemaVersion: 1, type: 'optracall.local-asset-mcp', observedAt: ts, projectId: 'proj-f3', taskId, sessionId: `sess-${i}`, tools: ['semantic_context'], clientCalls: 1, serverHandlerCalls: 1 },
      }));
    }
    await writeFile(sessFile, lines.join('\n') + '\n');
    tasks.push({
      id: taskId, name: taskId, sessionDirectory: sessDir, sessionFile: sessFile,
      createdAt: ts, updatedAt: ts,
      lastRun: { id: `run-${i}`, status: 'completed', startedAt: ts, settledAt: ts },
    });
  }
  const truncatedByFiles = await findLatestLocalAssetMcpObservation([{ id: 'proj-f3', name: 'F3', rootPath: projRoot, tasks } as any]);
  assert.ok(truncatedByFiles, 'F3: incomplete file-budget scan must not return null as if globally empty');
  assert.equal(truncatedByFiles.lifecycle, 'unknown');
  assert.equal((truncatedByFiles as any).scanCoverage?.complete, false);
  assert.equal((truncatedByFiles as any).scanCoverage?.truncatedReason, 'file_budget_exhausted');
  assert.equal((truncatedByFiles as any).scanCoverage?.scannedSessions, 20);
  assert.equal((truncatedByFiles as any).scanCoverage?.totalSessions, 22);
  assert.equal((truncatedByFiles as any).scanCoverage?.unscannedSessions, 2);

  // 2. Unit check: tight byte budget -> must return lifecycle='unknown' with truncatedReason='byte_budget_exhausted'.
  const truncatedByBytes = await findLatestLocalAssetMcpObservation(
    [{ id: 'proj-f3', name: 'F3', rootPath: projRoot, tasks: [tasks[0]] } as any],
    { budget: { files: 20, bytes: 32 } } as any,
  );
  assert.ok(truncatedByBytes, 'F3: byte-budget exhaustion must not return null');
  assert.equal(truncatedByBytes.lifecycle, 'unknown');
  assert.equal((truncatedByBytes as any).scanCoverage?.complete, false);
  assert.equal((truncatedByBytes as any).scanCoverage?.truncatedReason, 'byte_budget_exhausted');

  // 3. Real Host restart: 1 older proven MCP task + 20 newer empty opened tasks ->
  // Host restart MUST still recover the older proven MCP observation (not null!) and report scanCoverage.complete=false.
  const scratch = await mkdtemp(path.join(os.tmpdir(), 'optracall-168-f3-host-'));
  const dataRoot = path.join(scratch, 'host');
  const projectsRoot = path.join(scratch, 'projects');
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); await rm(scratch, { recursive: true, force: true }); });

  const host1 = await startTestHost({ dataRoot, projectsRoot });
  let projectId = '';
  let olderTaskId = '';
  try {
    await readJson(await host1.request('/api/configuration', 'PUT', {
      name: '168 F3 Host', provider: 'openai-compatible',
      baseUrl: provider.baseUrl, model: 'synthetic-168-f3', apiKey: 'synthetic-168-f3-key',
    }));
    const { project } = await readJson(await host1.request('/api/projects', 'POST', { name: '168 F3 项目' }), 201);
    projectId = project.id;
    const { task: olderTask } = await readJson(await host1.request(`/api/projects/${projectId}/tasks`, 'POST', {
      name: '168 F3 旧任务', assignment: { type: 'analysis', skill: { ...approvedTaskSkills.analysis! } },
    }), 201);
    olderTaskId = olderTask.id;

    provider.setResponder(({ requestNumber }) => requestNumber === 1
      ? { calls: [{ name: 'read_semantic_context', arguments: { action: 'find', query: 'f3' } }] }
      : { text: 'F3 旧任务完成。' });
    const stream = await sessionEvents(host1, projectId, olderTaskId);
    try {
      await readJson(await host1.request(`/api/projects/${projectId}/tasks/${olderTaskId}/messages`, 'POST', { requestId: randomUUID(), text: 'F3 查询' }), 202);
      const terminal = await stream.terminal;
      assert.equal(terminal.type, 'run.settled');
      if (terminal.type === 'run.settled') assert.equal(terminal.outcome, 'completed', JSON.stringify(terminal));
    } finally { await stream.close(); }

    // Create and open 20 newer empty tasks (matching PM's exact 21/20 reproduction!).
    for (let i = 0; i < 20; i++) {
      const { task: emptyTask } = await readJson(await host1.request(`/api/projects/${projectId}/tasks`, 'POST', { name: `空任务-${i}` }), 201);
      const opened = await readJson(await host1.request(`/api/projects/${projectId}/tasks/${emptyTask.id}/open`, 'POST', {}));
      assert.ok(opened.task.sessionFile, 'opened empty task must persist its native sessionFile');
    }
  } finally {
    await host1.close();
  }

  const host2 = await startTestHost({ dataRoot, projectsRoot });
  try {
    const settings = await readJson(await host2.request('/api/external-dispatch/settings'));
    assert.ok(settings.localMcp, 'F3: 20 newer empty opened tasks must not hide the older proven MCP observation after restart');
    assert.equal(settings.localMcp.lifecycle, 'historical');
    assert.equal(settings.localMcp.taskId, olderTaskId);
    assert.equal(settings.localMcp.clientCalls, 1);
    assert.equal(settings.localMcp.serverHandlerCalls, 1);
    assert.equal(settings.localMcp.scanCoverage?.complete, false, 'partial scan must honestly report incomplete coverage');
    assert.equal(settings.localMcp.scanCoverage?.totalSessions, 21);
    assert.equal(settings.localMcp.scanCoverage?.unscannedSessions, 1);
  } finally {
    await host2.close();
  }
});

