import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ProjectAgent, type ProjectAgentOptions } from '../src/agent/project-runtime.ts';
import type { SemanticContextToolResult } from '../src/agent/semantic-context.ts';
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
});
