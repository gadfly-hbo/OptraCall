import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ProjectAgent, type ProjectAgentOptions } from '../src/agent/project-runtime.ts';
import type { SemanticContextToolResult } from '../src/agent/semantic-context.ts';
import type { StudioToolResult } from '../src/agent/studio.ts';
import type { SapMethodSourceToolResult } from '../src/agent/sap-method-extraction.ts';
import { approvedTaskSkills } from '../src/host/task-assignment.ts';
import { startToolProvider, type SyntheticToolCall } from './fixtures/tool-provider.ts';

// Issue #155 v0.5 · E01 production-entry proof: an ordinary unmanaged original
// project-task routes the compatible read_semantic_context find/read/trace/graph
// through the worker-local internal asset MCP (real tools/call), then through the
// original Host IPC. These tests drive the actual ProjectAgent seam with a synthetic
// Provider; the Host capability port is the injected seam, not a hand-built fake Host.

const target = { kind: 'sap' as const, packageId: 'synthetic-rule', version: '1.2', metricName: 'amount', publishedHash: 'a'.repeat(64) };
const queryResult = (action: string, text = 'SYNTHETIC_EXACT_RULE'): SemanticContextToolResult => ({
  content: [{ type: 'text', text }],
  details: { schemaVersion: 1, type: 'optracall.semantic-context-result', action, state: 'available', items: [{ state: 'available', target }], unknownTime: [], indexRevision: 3, coverage: { complete: true, continuation: null, gaps: [] } } as never,
});
const graphResult = (text = 'SYNTHETIC_GRAPH_BODY'): SemanticContextToolResult => ({
  content: [{ type: 'text', text }],
  details: { schemaVersion: 1, type: 'optracall.semantic-graph-result', action: 'graph', operation: 'find', state: 'available', snapshot: null, nodes: [], edges: [], paths: [], sources: [], coverage: { complete: true, continuation: null, gaps: [] } } as never,
});

async function fixture(t: TestContext) {
  const root = path.resolve('.local/issue-155-local-mcp-runtime', randomUUID());
  const projectDirectory = path.join(root, 'project');
  for (const name of ['010_draw', '020_clean', '060_reports']) await mkdir(path.join(projectDirectory, name), { recursive: true });
  const provider = await startToolProvider();
  const options = {
    projectId: randomUUID(), taskId: randomUUID(), projectDirectory, codeRoot: process.cwd(),
    sessionDirectory: path.join(root, 'native'), resourceRoot: path.join(root, 'resources'), managementPorts: [],
    configuration: { id: 'oc155-synthetic', name: 'OC155 synthetic only', revision: 1, provider: 'synthetic', api: 'openai-completions' as const, baseUrl: provider.baseUrl, model: 'oc155-synthetic', apiKey: 'synthetic-oc155-key' },
  };
  const agents: ProjectAgent[] = [];
  const create = (overrides: Partial<ProjectAgentOptions> = {}) => { const agent = new ProjectAgent({ ...options, ...overrides }); agents.push(agent); return agent; };
  t.after(async () => { for (const agent of agents) await agent.close(); await provider.close(); });
  const drive = (calls: SyntheticToolCall[]) => provider.setResponder(({ requestNumber }) => {
    const call = calls[requestNumber - 1];
    return call ? { calls: [call] } : { text: 'Synthetic semantic work complete.' };
  });
  return { root, options, provider, create, drive };
}
const transcript = (f: { provider: { requests: { body: { messages?: unknown } }[] } }) => JSON.stringify(f.provider.requests.map(request => request.body.messages));
async function nativeEntries(agent: ProjectAgent) {
  const state = await agent.snapshot();
  assert.ok(state.sessionFile);
  return (await readFile(state.sessionFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
}

test('#155 E01: an ordinary unmanaged task routes read_semantic_context find/read/trace through the local MCP and returns exact Host body/version/hash', async t => {
  const f = await fixture(t);
  f.drive([
    { name: 'read_semantic_context', arguments: { action: 'find', query: 'synthetic rule' } },
    { name: 'read_semantic_context', arguments: { action: 'read', target } },
    { name: 'read_semantic_context', arguments: { action: 'trace', target } },
  ]);
  const calls: { action: string; input: Record<string, unknown>; requestId: string; sessionId: string; toolCallId: string }[] = [];
  const agent = f.create({
    semanticContext: async (action, input, context) => {
      context.assertCurrent();
      assert.equal(context.signal.aborted, false, 'the Host call must run under a live cancellation signal');
      calls.push({ action, input, requestId: context.requestId, sessionId: context.sessionId, toolCallId: context.toolCallId });
      return queryResult(action, `SYNTHETIC_${action.toUpperCase()}_BODY`);
    },
  });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('read_semantic_context'), 'the compatible tool name is preserved');
  const requestId = randomUUID();
  const run = agent.start('Synthetic exact rule trace through the internal asset MCP.', requestId);
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  // Observable Host-side count: each compatible tool call reached the original Host path exactly once
  // (through the MCP handler's requestHostTool forward), with the real run identity.
  assert.deepEqual(calls.map(({ action, input }) => ({ action, input })), [
    { action: 'find', input: { query: 'synthetic rule' } },
    { action: 'read', input: { target } },
    { action: 'trace', input: { target } },
  ]);
  assert.ok(calls.every(call => call.requestId === requestId && call.sessionId === opened.sessionId && call.toolCallId.trim()), 'the Host recheck binds the real run/session/tool identity carried in _meta');
  const seen = transcript(f);
  assert.ok(seen.includes('SYNTHETIC_READ_BODY'), 'the exact Host body reaches the model through the MCP result');
  // The exact version/hash travel in the result details and are recorded to the native
  // session by recordSourceDelivery (they are not model-visible content).
  const deliveries = (await nativeEntries(agent)).filter(entry => entry.customType === 'optracall.task-source-delivery' && entry.data?.name === 'read_semantic_context');
  assert.equal(deliveries.length, 3, 'each MCP-routed read records its original native source-delivery receipt');
  const recorded = JSON.stringify(deliveries.map(entry => entry.data.details));
  assert.ok(recorded.includes('"1.2"') && recorded.includes('a'.repeat(64)), 'the exact version and hash from the Host reach the native source-delivery receipt');
});

test('#155 E01: graph action routes through the local MCP only when the original graphReader capability is present', async t => {
  const f = await fixture(t);
  f.drive([{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'find', query: 'synthetic node' } }]);
  const calls: { action: string; input: Record<string, unknown> }[] = [];
  const agent = f.create({
    semanticContextRead: async (action, input, context) => {
      context.assertCurrent();
      calls.push({ action, input });
      return graphResult();
    },
  });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('read_semantic_context'));
  const run = agent.start('Synthetic graph query through the internal asset MCP.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  assert.deepEqual(calls, [{ action: 'graph', input: { operation: 'find', query: 'synthetic node' } }], 'graph reaches the original read port through a real MCP tools/call');
  assert.ok(transcript(f).includes('SYNTHETIC_GRAPH_BODY'), 'the graph body reaches the model');
});

test('#155 E01: a task without the semantic capability registers no compatible tool and performs zero semantic IO', async t => {
  const f = await fixture(t);
  f.drive([{ name: 'bash', arguments: { command: 'echo synthetic-ok' } }]);
  const agent = f.create({ semanticContext: undefined, semanticContextRead: undefined });
  const opened = await agent.open();
  assert.ok(!opened.tools.includes('read_semantic_context'), 'without a semantic port the compatible tool is not registered');
  const run = agent.start('Synthetic ordinary question with no semantic lookup.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
});

test('#155 E01: a source-reader workspace keeps its original scoped contract and is not widened to graph', async t => {
  const f = await fixture(t);
  const workspace = { cwd: path.join(f.options.projectDirectory, '020_clean'), systemPrompt: ['Synthetic source-reader workspace.'], capabilityPolicy: 'source-reader' as const };
  // First a legal scoped find, then an illegal graph that must be refused before any Host call.
  f.drive([
    { name: 'read_semantic_context', arguments: { action: 'find', query: 'synthetic scoped' } },
    { name: 'read_semantic_context', arguments: { action: 'graph', operation: 'find', query: 'synthetic node' } },
  ]);
  const calls: string[] = [];
  const agent = f.create({
    workspace, sessionDirectory: path.join(f.root, 'sr-native'),
    semanticContextRead: async action => { calls.push(action); return queryResult(action, 'SYNTHETIC_SCOPED_BODY'); },
  });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('read_semantic_context'), 'the source-reader keeps its original scoped read tool');
  const run = agent.start('Synthetic scoped source-reader query.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  assert.deepEqual(calls, ['find'], 'only the scoped find reaches the Host; graph is refused for the source-reader profile and never widens');
  const caps = await localMcp(agent);
  assert.ok(caps && 'tools' in caps && caps.tools.includes('semantic_context'), 'the scoped source-reader find still runs through the worker-local MCP');
  assert.ok(caps && 'tools' in caps && !caps.tools.includes('studio_assets') && !caps.tools.includes('task_skill') && !caps.tools.includes('sap_method_source'), 'the source-reader bridge registers no studio/skill/sap surface');
  assert.ok(transcript(f).includes('SYNTHETIC_SCOPED_BODY'), 'the scoped body reaches the model through the MCP result');
});

// ---------------------------------------------------------------------------
// Issue #155 v0.5 · E02: the extended worker-local read surface. Studio
// catalog/read/read-source, SAP method-source read-only actions and the fixed
// Skill package all route through real MCP tools/call; write actions, reason
// and non-listed profiles keep their original direct contracts.
// ---------------------------------------------------------------------------

type LocalMcpCaps = { tools: string[]; clientCalls: number; serverHandlerCalls: number } | { failure: string } | undefined;
async function localMcp(agent: ProjectAgent): Promise<LocalMcpCaps> {
  return (await agent.snapshot()).capabilities.localAssetMcp as LocalMcpCaps;
}
const studioResult = (action: string, text: string): StudioToolResult => ({ content: [{ type: 'text', text }], details: { schemaVersion: 1, type: 'optracall.studio-result', action } });
const sapResult = (action: string, text: string): SapMethodSourceToolResult => ({ content: [{ type: 'text', text }], details: { schemaVersion: 1, action, coverage: { complete: true, continuation: null } } });

test('#155 E02: an analysisOnly studio reader routes catalog/read/read-source through the local MCP; reason stays direct and writes are refused', async t => {
  const f = await fixture(t);
  f.drive([
    { name: 'studio_assets', arguments: { action: 'catalog' } },
    { name: 'studio_assets', arguments: { action: 'read', payload: { ref: 'studio://synthetic/asset' } } },
    { name: 'studio_assets', arguments: { action: 'reason', payload: { ref: 'studio://synthetic/rule', factsRef: 'studio://synthetic/facts' } } },
    { name: 'studio_assets', arguments: { action: 'save-asset', payload: { ref: 'studio://synthetic/asset' } } },
  ]);
  const calls: { action: string; input: Record<string, unknown> }[] = [];
  const agent = f.create({
    studioRead: async (action, input, context) => {
      context.assertCurrent();
      calls.push({ action, input });
      return studioResult(action, `SYNTHETIC_STUDIO_${action}_BODY`);
    },
  });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('studio_assets'), 'the compatible studio tool name is preserved');
  const run = agent.start('Synthetic studio read through the internal asset MCP.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  assert.deepEqual(calls.map(call => call.action), ['catalog', 'read', 'reason'],
    'catalog/read reach the analysisOnly port through MCP, reason keeps its original direct path, and the write action never reaches the Host');
  assert.deepEqual(calls[1]!.input, { payload: { ref: 'studio://synthetic/asset' } }, 'the action key is a binding, not forwarded as Host input');
  const seen = transcript(f);
  assert.ok(seen.includes('SYNTHETIC_STUDIO_catalog_BODY') && seen.includes('SYNTHETIC_STUDIO_read_BODY'), 'the studio bodies reach the model through the real tools/call results');
  const caps = await localMcp(agent);
  assert.ok(caps && 'tools' in caps, 'the bridge capability is observable');
  assert.deepEqual(caps.tools, ['studio_assets'], 'a studio-only ordinary task registers exactly the studio read surface');
  assert.equal(caps.clientCalls, 2, 'exactly catalog and read ran through MCP tools/call');
  assert.equal(caps.serverHandlerCalls, 2);
});

test('#155 E02: a studio construction owner keeps write actions on the original direct path while reads still route through MCP', async t => {
  const f = await fixture(t);
  f.drive([
    { name: 'studio_assets', arguments: { action: 'catalog' } },
    { name: 'studio_assets', arguments: { action: 'save-asset', payload: { kind: 'metric', name: 'synthetic' } } },
  ]);
  const calls: string[] = [];
  const agent = f.create({
    studio: async (action, input, context) => {
      context.assertCurrent();
      calls.push(action);
      return studioResult(action, `SYNTHETIC_STUDIO_WRITE_${action}`);
    },
  });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('studio_assets'));
  const run = agent.start('Synthetic studio construction turn.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  assert.deepEqual(calls, ['catalog', 'save-asset'], 'both actions reach the original construction port');
  const caps = await localMcp(agent);
  assert.ok(caps && 'tools' in caps && caps.clientCalls === 1, 'only the read action passes through the read-only MCP surface; the write stays on the original path');
});

test('#155 E02: a source-reader SAP extraction workspace routes the read-only method-source actions through the local MCP', async t => {
  const f = await fixture(t);
  const workspace = { cwd: path.join(f.options.projectDirectory, '010_draw'), systemPrompt: ['Synthetic SAP method extraction workspace.'], capabilityPolicy: 'source-reader' as const, defaultTools: [] as string[] };
  f.drive([
    { name: 'read_sap_method_source', arguments: { action: 'catalog' } },
    { name: 'read_sap_method_source', arguments: { action: 'read-session', start: 0, length: 1500 } },
    { name: 'read_sap_method_source', arguments: { action: 'publish' } },
  ]);
  const calls: { action: string; input: Record<string, unknown> }[] = [];
  const agent = f.create({
    workspace, sessionDirectory: path.join(f.root, 'sap-native'),
    sapMethodSources: async (action, input, context) => {
      context.assertCurrent();
      calls.push({ action, input });
      return sapResult(action, `SYNTHETIC_SAP_${action}_BODY`);
    },
  });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('read_sap_method_source'), 'the compatible SAP method-source tool name is preserved');
  assert.ok(!opened.tools.includes('read_semantic_context') && !opened.tools.includes('studio_assets'), 'the SAP source-reader surface never widens to semantic/studio tools');
  const run = agent.start('Synthetic SAP method extraction read.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  assert.deepEqual(calls, [
    { action: 'catalog', input: {} },
    { action: 'read-session', input: { start: 0, length: 1500 } },
  ], 'the read-only actions reach the original Host port through MCP; an invalid action is refused before any Host IO');
  const seen = transcript(f);
  assert.ok(seen.includes('SYNTHETIC_SAP_catalog_BODY') && seen.includes('SYNTHETIC_SAP_read-session_BODY'), 'the exact source bodies reach the model through the real tools/call results');
  const sapResults = (await nativeEntries(agent))
    .filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'read_sap_method_source')
    .map(entry => entry.message);
  assert.equal(sapResults.length, 3);
  assert.equal(sapResults[2].isError, true, 'the refused action stays an observable explicit error, never a silent success');
  const caps = await localMcp(agent);
  assert.ok(caps && 'tools' in caps);
  assert.deepEqual(caps.tools, ['sap_method_source'], 'the source-reader bridge registers exactly the SAP read surface');
  assert.equal(caps.clientCalls, 2);
});

test('#155 E02: an ordinary task with the pinned analysis Skill reads SKILL.md and same-package references through the local MCP without executing scripts', async t => {
  const f = await fixture(t);
  const distinctive = async (file: string) => {
    const text = await readFile(path.join('extensions/analysis-assets/data-analysis', file), 'utf8');
    const line = text.split('\n').map(part => part.trim()).find(part => part.length > 40 && !part.startsWith('---') && !part.startsWith('name:') && !part.startsWith('description:'));
    assert.ok(line, `the real bundled ${file} must contain a distinctive line`);
    return line.slice(0, 40);
  };
  const [skillLine, guideLine, scriptLine] = await Promise.all([distinctive('SKILL.md'), distinctive('references/method.md'), distinctive('scripts/calc.py')]);
  f.drive([
    { name: 'read_task_skill', arguments: {} },
    { name: 'read_task_skill', arguments: { file: 'references/method.md' } },
    { name: 'read_task_skill', arguments: { file: 'scripts/calc.py' } },
    { name: 'read_task_skill', arguments: { file: '../data-analysis/SKILL.md' } },
    { name: 'read_task_skill', arguments: { file: 'references/missing.md' } },
  ]);
  const agent = f.create({ assignment: { type: 'analysis' as const, skill: { ...approvedTaskSkills.analysis! } } });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('read_task_skill'), 'the pinned-Skill reader keeps its original tool name for an ordinary task');
  const run = agent.start('Synthetic pinned Skill reference read.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  const seen = transcript(f);
  assert.ok(seen.includes(skillLine), 'the real SKILL.md body reaches the model through the MCP result');
  assert.ok(seen.includes(guideLine), 'a same-package reference is readable');
  assert.ok(seen.includes(scriptLine), 'a same-package script is readable as literal text');
  assert.ok(!seen.includes('SYNTHETIC_SCRIPT_EXECUTED'), 'reading a script never executes it');
  assert.ok(seen.includes('task_skill_path_invalid'), 'package escape stays a typed refusal');
  assert.ok(seen.includes('task_skill_file_unavailable'), 'a missing in-package file is distinguishable from an escape');
  const caps = await localMcp(agent);
  assert.ok(caps && 'tools' in caps);
  assert.deepEqual(caps.tools, ['task_skill'], 'the bridge registers exactly the injected fixed-Skill capability');
  assert.equal(caps.clientCalls, 5, 'every pinned-Skill read (including typed refusals) ran through real MCP tools/call');
  assert.equal(caps.serverHandlerCalls, 5);
});

test('#155 E02: a failed semantic read stays a typed failure and the same bridge retries without crossing states', async t => {
  const f = await fixture(t);
  f.drive([
    { name: 'read_semantic_context', arguments: { action: 'find', query: 'first attempt' } },
    { name: 'read_semantic_context', arguments: { action: 'find', query: 'second attempt' } },
  ]);
  let attempts = 0;
  const agent = f.create({
    semanticContext: async action => {
      attempts += 1;
      if (attempts === 1) {
        const error = new Error('semantic_context_directory_unavailable：synthetic catalog failure') as Error & { code: string };
        error.code = 'semantic_context_directory_unavailable';
        throw error;
      }
      return queryResult(action, 'SYNTHETIC_RETRY_BODY');
    },
  });
  const opened = await agent.open();
  const run = agent.start('Synthetic failure then retry through the same bridge.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  const results = (await nativeEntries(agent))
    .filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'read_semantic_context')
    .map(entry => entry.message);
  assert.equal(results.length, 2);
  assert.equal(results[0].isError, true, 'the catalog failure surfaces as an explicit tool error, not silence or an empty success');
  assert.ok(JSON.stringify(results[0].content).includes('semantic_context_directory_unavailable'), 'the typed failure code stays observable');
  assert.equal(results[1].isError, false, 'the retry on the same bridge succeeds');
  assert.ok(transcript(f).includes('SYNTHETIC_RETRY_BODY'), 'the retried body reaches the model');
  const caps = await localMcp(agent);
  assert.ok(caps && 'tools' in caps);
  assert.equal(caps.clientCalls, 2, 'the failed and the successful call both ran through real MCP tools/call');
  assert.equal(caps.serverHandlerCalls, 2);
});

test('#155 E02: a managed ordinary execution routes only its original graph read through the internal MCP', { skip: process.platform !== 'darwin' }, async t => {
  const f = await fixture(t);
  const managedCwd = path.join(f.root, 'managed');
  await mkdir(managedCwd, { recursive: true });
  f.drive([{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'find', query: 'synthetic managed node' } }]);
  const calls: string[] = [];
  const agent = f.create({
    protectedExecution: { id: randomUUID(), profile: 'ordinary', cwd: managedCwd, writableRoot: managedCwd, readRoots: [] },
    sessionDirectory: path.join(f.root, 'managed-native'),
    semanticContextRead: async (action, input, context) => { context.assertCurrent(); calls.push(action); return graphResult('SYNTHETIC_MANAGED_GRAPH_BODY'); },
  });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('read_semantic_context'), 'managed ordinary keeps its original graph-only Host read');
  const run = agent.start('Synthetic managed ordinary graph query.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  assert.deepEqual(calls, ['graph'], 'only the narrowed graph action reaches the Host');
  assert.ok(transcript(f).includes('SYNTHETIC_MANAGED_GRAPH_BODY'));
  const caps = await localMcp(agent);
  assert.ok(caps && 'tools' in caps && caps.tools.includes('semantic_context'), 'managed ordinary creates only the graph-capable internal MCP');
  assert.equal(caps.clientCalls, 1, 'the graph read uses a real MCP tools/call rather than the direct Host fallback');
  assert.equal(caps.serverHandlerCalls, 1);
});

test('#155 E02: sealed fixed-input profiles create no internal MCP and perform zero asset IO', async t => {
  const f = await fixture(t);
  f.drive([]);
  const agent = f.create({
    workspace: { cwd: path.join(f.options.projectDirectory, '060_reports'), systemPrompt: ['Synthetic text-only workspace.'], capabilityPolicy: 'text-only' as const },
    sessionDirectory: path.join(f.root, 'text-native'),
    semanticContextRead: async () => { throw new Error('a sealed profile must never reach the semantic port'); },
    studioRead: async () => { throw new Error('a sealed profile must never reach the studio port'); },
  });
  const opened = await agent.open();
  assert.ok(!opened.tools.includes('read_semantic_context') && !opened.tools.includes('studio_assets') && !opened.tools.includes('read_task_skill'));
  const run = agent.start('Synthetic sealed text-only turn.', randomUUID());
  await run.accepted;
  assert.equal((await run.completion).outcome, 'completed');
  assert.equal(await localMcp(agent), undefined, 'fixed-draft/text-only profiles never create the internal asset MCP');
});

test('#168 T1/T2/T3: openai-completions advertises object properties for read_semantic_context; empty {} fails at Pi validation with zero MCP calls; direct & codemode both succeed via MCP', async t => {
  const f = await fixture(t);
  const bodyToken = 'SYNTHETIC_168_EXACT_SAP_BODY_V1';
  const hostCalls: Array<{ action: string; input: Record<string, unknown> }> = [];
  f.drive([
    { name: 'read_semantic_context', arguments: {} },
    { name: 'read_semantic_context', arguments: { action: 'find', query: 'repurchase_rate' } },
    { name: 'codemode', arguments: { code: `return await tools.read_semantic_context(${JSON.stringify({ action: 'read', target })});` } },
  ]);
  const agent = f.create({
    semanticContext: async (action, input, context) => {
      context.assertCurrent();
      hostCalls.push({ action, input });
      return queryResult(action, action === 'find' ? JSON.stringify({ items: [{ target, title: '复购率口径' }] }) : bodyToken);
    },
  });
  await agent.open();
  const settled = await agent.start('请核对复购率口径', 'req-168-compat').completion;
  assert.equal(settled.outcome, 'completed', JSON.stringify(settled.diagnostic));

  type WireTool = { type?: string; function?: { name?: string; parameters?: Record<string, unknown> } };
  const firstBody = f.provider.requests[0]?.body as { tools?: WireTool[] } | undefined;
  const advertised = firstBody?.tools?.find(item => item.type === 'function' && item.function?.name === 'read_semantic_context');
  assert.ok(advertised?.function?.parameters, 'read_semantic_context must be advertised on openai-completions');
  const wireParams = advertised!.function!.parameters!;
  assert.equal(wireParams.type, 'object', 'wire schema must declare root type=object for openai-completions');
  assert.ok(Array.isArray(wireParams.anyOf) && wireParams.anyOf.length > 0, 'F1: wire schema must preserve anyOf branch constraints');
  const wireProps = wireParams.properties as Record<string, unknown> | undefined;
  assert.ok(wireProps && 'action' in wireProps && 'query' in wireProps && 'target' in wireProps, 'wire schema must expose explicit properties');
  assert.deepEqual(wireParams.required, ['action']);
  assert.equal(wireParams.additionalProperties, false);

  assert.equal(hostCalls.length, 2, 'only valid direct find and valid codemode read should reach Host');
  assert.equal(hostCalls[0]!.action, 'find');
  assert.equal(hostCalls[1]!.action, 'read');
  assert.ok(transcript(f).includes('Validation failed for tool'), 'empty {} must fail at Pi validation');
  assert.ok(transcript(f).includes(bodyToken), 'codemode read must return exact published body');

  const caps = await localMcp(agent) as {
    tools: string[]; clientCalls: number; serverHandlerCalls: number;
    failedCalls?: number; cancelledCalls?: number; validationFailures?: number;
    directCalls?: number; codemodeCalls?: number;
  };
  assert.equal(caps.clientCalls, 2);
  assert.equal(caps.serverHandlerCalls, 2);
  assert.equal(caps.failedCalls, 0);
  assert.equal(caps.cancelledCalls, 0);
  assert.equal(caps.validationFailures, 1);
  assert.equal(caps.directCalls, 1);
  assert.equal(caps.codemodeCalls, 1);
});

test('#168 R1 F1: final openai-completions wire schema rejects missing target/operation and mixed branches identically to SDK TypeBox validation', async t => {
  const { Check } = await import('typebox/value');
  const { legacyReadSemanticContextParameters } = await import('../src/agent/semantic-context.ts');
  const f = await fixture(t);
  f.drive([
    { name: 'read_semantic_context', arguments: { action: 'read' } },
    { name: 'read_semantic_context', arguments: { action: 'find', query: 'ok' } },
  ]);
  const agent = f.create({
    semanticContext: async (action, _input, context) => {
      context.assertCurrent();
      return queryResult(action, 'SYNTHETIC_F1_OK');
    },
  });
  await agent.open();
  const settled = await agent.start('核对 F1 契约', 'req-168-f1').completion;
  assert.equal(settled.outcome, 'completed', JSON.stringify(settled.diagnostic));

  type WireTool = { type?: string; function?: { name?: string; parameters?: Record<string, unknown> } };
  const firstBody = f.provider.requests[0]?.body as { tools?: WireTool[] } | undefined;
  const wireParams = firstBody?.tools?.find(item => item.type === 'function' && item.function?.name === 'read_semantic_context')?.function?.parameters;
  assert.ok(wireParams, 'wire schema must be present');

  const matrix = [
    { val: {}, expected: false },
    { val: { action: 'read' }, expected: false },
    { val: { action: 'trace' }, expected: false },
    { val: { action: 'find', target }, expected: false },
    { val: { action: 'find', query: 'ok', extra: 1 }, expected: false },
    { val: { action: 'find', query: 'ok' }, expected: true },
    { val: { action: 'read', target }, expected: true },
  ];
  for (const { val, expected } of matrix) {
    const sdkOk: boolean = Check(legacyReadSemanticContextParameters, val);
    const wireOk: boolean = Check(wireParams as Parameters<typeof Check>[0], val);
    assert.equal(sdkOk, expected, `SDK check mismatch for ${JSON.stringify(val)}`);
    assert.equal(wireOk, sdkOk, `F1: wire schema must match SDK validation for ${JSON.stringify(val)}`);
  }
  const caps = await localMcp(agent) as { clientCalls: number; serverHandlerCalls: number; validationFailures?: number };
  assert.equal(caps.clientCalls, 1, 'missing-target read must not reach MCP');
  assert.equal(caps.serverHandlerCalls, 1);
  assert.equal(caps.validationFailures, 1);
});

test('#168 R1 F2: reusing the same toolCallId across two separate runs counts both validation failures with zero MCP calls', async t => {
  const f = await fixture(t);
  // Both runs emit the exact same toolCallId ('call_reused_168') with invalid {}.
  f.provider.setResponder(({ requestNumber }) => {
    if (requestNumber === 1 || requestNumber === 3) {
      return { calls: [{ id: 'call_reused_168', name: 'read_semantic_context', arguments: {} }] };
    }
    return { text: `Run done at request ${requestNumber}` };
  });
  const agent = f.create({
    semanticContext: async () => { throw new Error('invalid {} must never reach Host'); },
  });
  await agent.open();
  const r1 = await agent.start('第一轮', 'req-168-f2-run1').completion;
  assert.equal(r1.outcome, 'completed', JSON.stringify(r1.diagnostic));
  const r2 = await agent.start('第二轮', 'req-168-f2-run2').completion;
  assert.equal(r2.outcome, 'completed', JSON.stringify(r2.diagnostic));

  const caps = await localMcp(agent) as { clientCalls: number; serverHandlerCalls: number; validationFailures?: number };
  assert.equal(caps.clientCalls, 0, 'validation failures must never reach MCP client');
  assert.equal(caps.serverHandlerCalls, 0, 'validation failures must never reach MCP server');
  assert.equal(caps.validationFailures, 2, 'F2: two separate runs reusing the same toolCallId must both be counted');
});


