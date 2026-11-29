import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createLocalAssetMcpBridge, createPiTransportBridge, type SemanticContextResult } from '../src/agent/local-asset-mcp.ts';

const ERROR_CODE = 'semantic_context_run_unavailable';
const meta = (over: Partial<{ feature: string; action: string; toolCallId: string; requestId: string; sessionId: string }> = {}) => ({
  feature: 'semantic-context', action: 'read', toolCallId: 'tc-1', requestId: 'run-1', sessionId: 'sess-1', ...over,
});
const ok = (text = 'EXACT_BODY', details: unknown = {}): SemanticContextResult => ({ content: [{ type: 'text', text }], details });

// ---------------------------------------------------------------------------
// 1. Transport adapter: interface adaptation only (listener bookkeeping,
//    message forwarding, idempotent close, no dispatch after Pi signal abort).
// ---------------------------------------------------------------------------

test('adapter forwards SDK transport messages to Pi listeners and unsubscribes', async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const pi = createPiTransportBridge(clientSide);
  await pi.start();
  const received: unknown[] = [];
  const off = pi.onMessage(message => received.push(message));
  // A message sent from the linked SDK end arrives through the adapter.
  await serverSide.send({ jsonrpc: '2.0', method: 'notifications/initialized' } as never);
  assert.equal(received.length, 1, 'the adapter must forward the SDK message to the Pi listener');
  off();
  await serverSide.send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: {} } as never);
  assert.equal(received.length, 1, 'after unsubscribe the listener must not receive further messages');
  await pi.close();
});

test('adapter send dispatches to the linked SDK end and fans out errors/close', async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const pi = createPiTransportBridge(clientSide);
  const serverReceived: unknown[] = [];
  serverSide.onmessage = message => serverReceived.push(message);
  await pi.start();
  await pi.send({ jsonrpc: '2.0', id: 1, method: 'tools/list' } as never);
  assert.equal(serverReceived.length, 1, 'send must forward the Pi message to the SDK transport');
  let closed = 0;
  pi.onClose(() => { closed += 1; });
  await pi.close();
  await pi.close();
  assert.equal(closed, 1, 'close must be idempotent and emit the close listener at most once');
});

test('adapter does not dispatch a send after the Pi signal is already aborted', async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const pi = createPiTransportBridge(clientSide);
  const serverReceived: unknown[] = [];
  serverSide.onmessage = message => serverReceived.push(message);
  await pi.start();
  const controller = new AbortController();
  controller.abort();
  await pi.send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: {} } as never, { signal: controller.signal });
  assert.equal(serverReceived.length, 0, 'an aborted Pi send signal must not dispatch the message');
  await pi.close();
});

// ---------------------------------------------------------------------------
// 2. Bridge: real MCP protocol round-trip through the official Pi McpClient.
// ---------------------------------------------------------------------------

test('bridge performs a real initialize + tools/list and exposes semantic_context', async () => {
  const bridge = await createLocalAssetMcpBridge({ invoke: async () => ok() });
  const tools = await bridge.listTools();
  assert.ok(tools.some(tool => tool.name === 'semantic_context'), 'tools/list must return the registered semantic_context tool over the real protocol');
  assert.equal(bridge.closed, false);
  await bridge.close();
  assert.equal(bridge.closed, true);
});

test('bridge callSemanticContext passes action/input/_meta binding and returns Host body/version/hash', async () => {
  const seen: { input: unknown; signal: AbortSignal }[] = [];
  const bridge = await createLocalAssetMcpBridge({
    invoke: async (input, signal) => {
      seen.push({ input, signal });
      return ok('SYNTHETIC_EXACT_RULE', { schemaVersion: 1, action: input.action, version: '1.2', publishedHash: 'a'.repeat(64) });
    },
  });
  const result = await bridge.callSemanticContext(
    { action: 'read', target: { kind: 'sap', packageId: 'synthetic-rule', version: '1.2' } },
    meta({ action: 'read', toolCallId: 'tc-read', requestId: 'run-read', sessionId: 'sess-read' }),
    new AbortController().signal,
    ERROR_CODE,
  );
  assert.deepEqual(result.content, [{ type: 'text', text: 'SYNTHETIC_EXACT_RULE' }], 'Host body must reach the caller through the real tools/call result');
  assert.equal((result.details as { version: string }).version, '1.2', 'exact version must survive the round-trip');
  assert.equal((result.details as { publishedHash: string }).publishedHash, 'a'.repeat(64), 'exact hash must survive the round-trip');
  assert.equal(seen.length, 1, 'the MCP handler must invoke the original Host path exactly once');
  const forwarded = seen[0]!.input as { feature: string; action: string; toolCallId: string; requestId: string; sessionId: string; input: Record<string, unknown> };
  assert.equal(forwarded.feature, 'semantic-context', 'feature must come from extra._meta');
  assert.equal(forwarded.action, 'read', 'action must come from extra._meta');
  assert.equal(forwarded.toolCallId, 'tc-read', 'toolCallId must come from extra._meta');
  assert.equal(forwarded.requestId, 'run-read', 'requestId must come from extra._meta');
  assert.equal(forwarded.sessionId, 'sess-read', 'sessionId must come from extra._meta');
  assert.deepEqual(forwarded.input, { target: { kind: 'sap', packageId: 'synthetic-rule', version: '1.2' } }, 'the action key is a binding, not forwarded as Host input');
  assert.ok(seen[0]!.signal instanceof AbortSignal, 'the handler must pass an AbortSignal from extra.signal');
  await bridge.close();
});

test('bridge exposes an observable tools/call count proving the compatible tool is actually invoked', async () => {
  const bridge = await createLocalAssetMcpBridge({ invoke: async () => ok() });
  assert.equal(bridge.stats.serverHandlerCalls, 0, 'registration alone must not count as a call');
  await bridge.callSemanticContext({ action: 'find', q: 'x' }, meta({ action: 'find' }), new AbortController().signal, ERROR_CODE);
  await bridge.callSemanticContext({ action: 'find', q: 'y' }, meta({ action: 'find' }), new AbortController().signal, ERROR_CODE);
  assert.equal(bridge.stats.serverHandlerCalls, 2, 'each compatible call must produce one observable server-side tools/call');
  assert.equal(bridge.stats.clientCalls, 2, 'each compatible call must produce one client-side tools/call');
  await bridge.close();
});

test('bridge propagates a Host denial code without letting _meta bypass it', async () => {
  const bridge = await createLocalAssetMcpBridge({
    invoke: async () => { throw Object.assign(new Error('semantic_context_run_unavailable：cross-owner'), { code: 'semantic_context_run_unavailable' }); },
  });
  await assert.rejects(
    () => bridge.callSemanticContext({ action: 'read' }, meta({ requestId: 'forged-run', sessionId: 'forged-session' }), new AbortController().signal, ERROR_CODE),
    (error: Error & { code?: string }) => error.code === 'semantic_context_run_unavailable',
    'a Host denial must surface with its exact code even when _meta is forged',
  );
  await bridge.close();
});

test('bridge maps a mid-call cancellation to the semantic error code', async () => {
  const controller = new AbortController();
  const bridge = await createLocalAssetMcpBridge({
    invoke: async (_input, signal) => new Promise<SemanticContextResult>((resolve, reject) => {
      const timer = setTimeout(() => resolve(ok('late')), 5000);
      signal.addEventListener('abort', () => { clearTimeout(timer); reject(Object.assign(new Error(ERROR_CODE), { code: ERROR_CODE })); }, { once: true });
    }),
  });
  const pending = bridge.callSemanticContext({ action: 'read' }, meta(), controller.signal, ERROR_CODE);
  setTimeout(() => controller.abort(), 30);
  await assert.rejects(() => pending, (error: Error) => error.message === ERROR_CODE || error.name === 'AbortError', 'cancellation must reject, never resolve with late content');
  await bridge.close();
});

test('bridge rejects new and in-flight calls after close, refusing late content', async () => {
  let release: (() => void) | undefined;
  const bridge = await createLocalAssetMcpBridge({
    invoke: () => new Promise<SemanticContextResult>(resolve => { release = () => resolve(ok('late-after-close')); }),
  });
  const inFlight = bridge.callSemanticContext({ action: 'read' }, meta(), new AbortController().signal, ERROR_CODE);
  await bridge.close();
  release?.();
  await assert.rejects(() => inFlight, (error: Error) => error.message === ERROR_CODE, 'an in-flight call must reject on close, not resolve with late content');
  await assert.rejects(
    () => bridge.callSemanticContext({ action: 'read' }, meta(), new AbortController().signal, ERROR_CODE),
    (error: Error) => error.message === ERROR_CODE,
    'a new call after close must be refused',
  );
});

test('an eligible worker never silently bypasses MCP after bridge construction fails', async () => {
  const source = await readFile(new URL('../src/agent/project-session.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /catch\s*\{\s*localAssetMcp\s*=\s*undefined;\s*\}/, 'a failed bridge must not disappear into the direct Host path');
  assert.match(source, /localAssetMcpFailure\s*=\s*['"]local_asset_mcp_unavailable['"]/, 'the failure must remain observable');
  assert.match(source, /if\s*\(viaLocalMcp\s*&&\s*!localAssetMcp\)\s*throw new Error\(localAssetMcpFailure/, 'eligible semantic reads must fail explicitly when the bridge is unavailable');
});

// ---------------------------------------------------------------------------
// 3. Static guard: the bridge never overwrites official Pi/MCP instances.
// ---------------------------------------------------------------------------

test('bridge source uses only public registration and never overwrites official instances/prototypes', async () => {
  const source = await readFile(new URL('../src/agent/local-asset-mcp.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\.registerTool\s*=/, 'must not overwrite the official registerTool method');
  assert.doesNotMatch(source, /\.connect\s*=/, 'must not overwrite the official connect method');
  assert.doesNotMatch(source, /\.request\s*=/, 'must not overwrite the official request method');
  assert.doesNotMatch(source, /prototype\s*\./, 'must not touch any official prototype');
  assert.doesNotMatch(source, /Object\.(?:assign|defineProperty|defineProperties)\s*\(/, 'must not mutate official objects through reflection');
  assert.doesNotMatch(source, /createMcpExtension/, 'must not touch the global MCP extension factory');
  assert.match(source, /\.registerTool\(/, 'must register through the public registrar');
  assert.match(source, /new McpClient\(/, 'must use the official standalone Pi McpClient');
  assert.match(source, /request\(\s*['"]tools\/call['"]/, 'must issue a real tools/call through the public client request');
});
