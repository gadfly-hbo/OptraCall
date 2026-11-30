import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { startS4GraphHost } from './fixtures/s4-host-graph.ts';
import { readJson } from './fixtures/joint-context.ts';
import { providerMessageText } from './fixtures/tool-provider.ts';
import type { SemanticGraphResult } from '../extensions/business-plugins/semantic-context/graph.ts';

// Issue #155 v0.5 · E02/AB04 real SemanticGraphService proof: the Host-created service
// (createHost wiring with the real binding, the real Store-backed authority, the real
// runToken owner checks and the original snapshot/pagination contracts) is queried by an
// actual ProjectAgent worker through the worker-local asset MCP (`read_semantic_context
// action=graph` → real MCP tools/call → original Host read port → SemanticGraphService →
// pinned Semantica Python worker). The graph data is the isolated synthetic S3 fixture;
// this is engineering transport evidence, NOT Semantica adoption, real-model quality or
// business adoption (AB21/L04). No hand-written graphReader callback is involved.

const fixtureRoot = process.env.OPTRACALL_S4_FIXTURE, python = process.env.OPTRACALL_S4_PYTHON;
const skip = !fixtureRoot || !python ? 'NOT_RUN: explicit isolated S3 fixture and pinned S2 Python required' : false;

const graphResult = (content: unknown): SemanticGraphResult | undefined => {
  try { const value = JSON.parse(providerMessageText(content)); return value?.type === 'optracall.semantic-graph-result' ? value as SemanticGraphResult : undefined; } catch { return undefined; }
};
const nativeEntries = async (sessionFile: string) => (await readFile(sessionFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
const within24KiB = (result: SemanticGraphResult) => Buffer.byteLength(JSON.stringify(result), 'utf8') <= 24 * 1024;

test('#155 E02/AB04: an ordinary Host task queries the real SemanticGraphService through the local asset MCP with the original snapshot, pagination and owner contracts', { skip, timeout: 180_000 }, async t => {
  const f = await startS4GraphHost({ fixtureRoot: fixtureRoot!, python: python! }); t.after(() => f.close());
  const results: SemanticGraphResult[] = [];
  let sourceHandle = '';

  // Run 1: definition → paginated find (pageSize 1 + the exact continuation) → source by handle.
  f.provider.setResponder(({ recentToolResults }) => {
    const index = recentToolResults.length;
    if (index === 0) return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'definition', nodeId: f.build.keys.C04 } }] };
    if (index === 1) {
      results[0] = graphResult(recentToolResults[0].content)!;
      sourceHandle = results[0].nodes[0]!.metadata.sourceRefs[0]!.sourceHandle!;
      assert.ok(sourceHandle, 'the real service decorates source refs with run-scoped handles');
      return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'find', query: '退款', pageSize: 1 } }] };
    }
    if (index === 2) {
      results[1] = graphResult(recentToolResults[1].content)!;
      assert.ok(results[1].coverage.continuation, 'pageSize 1 on the real multi-node snapshot must paginate');
      return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'find', query: '退款', pageSize: 1, continuation: results[1].coverage.continuation } }] };
    }
    if (index === 3) { results[2] = graphResult(recentToolResults[2].content)!; return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'source', sourceHandle } }] }; }
    if (index === 4) { results[3] = graphResult(recentToolResults[3].content)!; return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'impact', nodeId: f.build.keys['field-orders.gross_amount_yuan'], depth: 4 } }] }; }
    results[4] = graphResult(recentToolResults[4].content)!;
    return { text: 'E02 real graph service evidence complete.' };
  });
  const state = await f.settled(await f.send('Synthetic graph query through the worker-local asset MCP against the real service.'));
  assert.equal(state.task.lastRun.status, 'completed');
  const [definition, page1, page2, source, impact] = results;
  assert.ok(definition && page1 && page2 && source && impact, 'all five graph reads returned real semantic-graph results');

  // Every graph read ran through one real MCP tools/call on the Host-created service.
  const caps = state.snapshot.capabilities.localAssetMcp as { tools: string[]; clientCalls: number; serverHandlerCalls: number } | undefined;
  assert.ok(caps, 'the task snapshot must expose the worker-local asset MCP state');
  assert.ok(caps.tools.includes('semantic_context'), `registered tools: ${JSON.stringify(caps.tools)}`);
  assert.equal(caps.clientCalls, 5, 'every graph read ran through one client-side MCP tools/call');
  assert.equal(caps.serverHandlerCalls, 5, 'every graph read ran through one server-side MCP tools/call');

  // Snapshot identity, nodes, relations and the original source body survive the MCP round-trip.
  for (const result of results) {
    assert.equal(result.snapshot?.id, f.build.snapshotId, 'the exact snapshot identity reaches the model tool result');
    assert.ok(within24KiB(result), 'the original 24KiB graph budget holds through MCP');
  }
  assert.equal(definition.nodes.length, 1);
  assert.equal(definition.nodes[0]!.id, f.build.keys.C04);
  assert.match(definition.nodes[0]!.content, /net_retail_sales|净/);
  assert.equal(page1.nodes.length, 1, 'the original pagination contract pages one unit at a time through MCP');
  assert.equal(page2.nodes.length, 1);
  assert.notEqual(page2.nodes[0]!.id, page1.nodes[0]!.id, 'the sealed continuation advanced to the next real unit');
  assert.ok(source.sources[0]?.body, 'the run-scoped source handle reads the real qualified source body');
  assert.match(source.sources[0]!.body!, /net_retail_sales|净/);
  assert.ok(impact.paths.length > 0 && impact.edges.length > 0, 'the real impact query returns relation paths through MCP');
  assert.ok(impact.nodes.some(node => node.id === f.build.keys.method), 'the impact path reaches the real method node');
  for (const path of impact.paths) for (const [index, step] of path.steps.entries()) {
    const edge = impact.edges.find(candidate => candidate.id === step.edgeId);
    assert.ok(edge, 'every path step references an edge delivered in the same MCP tool result');
    assert.deepEqual(step.direction === 'forward' ? [edge.source, edge.target] : [edge.target, edge.source], path.nodeIds.slice(index, index + 2), 'the original edge endpoints and operand direction survive the MCP round-trip');
    assert.ok(edge.metadata.sourceRefs.length + edge.metadata.buildSources.length > 0, 'every relation keeps its original provenance');
  }
  const transcript = JSON.stringify(f.provider.requests.map(request => request.body.messages));
  assert.ok(transcript.includes('optracall.semantic-graph-result') && transcript.includes(f.build.snapshotId), 'the graph results and snapshot id reach the model transcript');
  assert.ok(transcript.includes(sourceHandle), 'the run-scoped source handle travels inside the MCP tool result');

  // The native session keeps the original tool-result receipts and source deliveries.
  const entries = await nativeEntries(state.task.sessionFile);
  const toolResults = entries.filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'read_semantic_context').map(entry => entry.message);
  assert.equal(toolResults.length, 5);
  assert.ok(toolResults.every(message => message.isError === false && message.details?.type === 'optracall.semantic-graph-result'), 'each MCP-routed graph read keeps its original native receipt shape');
  assert.ok(toolResults.every(message => message.details.snapshot?.id === f.build.snapshotId), 'the snapshot identity reaches the native receipt');
  assert.ok(toolResults[3].details.sources?.[0]?.body, 'the real source body reaches the native receipt');
  assert.ok(toolResults[4].details.edges?.length > 0 && toolResults[4].details.paths?.length > 0, 'the real relations and paths reach the native receipt');
  const deliveries = entries.filter(entry => entry.customType === 'optracall.task-source-delivery' && entry.data?.name === 'read_semantic_context');
  assert.equal(deliveries.length, 5, 'each MCP-routed graph read records its original native source-delivery receipt');

  // Run 2 (old run): a source handle from a settled run cannot be replayed in a new run — through MCP.
  let replayText = '';
  f.provider.setResponder(({ recentToolResults }) => {
    if (recentToolResults.length === 0) return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'source', sourceHandle } }] };
    replayText = providerMessageText(recentToolResults[0].content);
    return { text: 'Synthetic old-run handle refused.' };
  });
  const replayState = await f.settled(await f.send('Synthetic explicit new run attempts the old source handle through MCP.'));
  assert.equal(replayState.task.lastRun.status, 'completed');
  assert.match(replayText, /semantic_graph_invalid_continuation/, 'the real service rejects the stale-run handle');
  assert.equal(replayText.includes('net_retail_sales'), false, 'the refused replay never leaks the source body');
  const replayCaps = replayState.snapshot.capabilities.localAssetMcp as { clientCalls: number; serverHandlerCalls: number };
  assert.equal(replayCaps.clientCalls, 6, 'the refused replay still ran through a real MCP tools/call, not a direct fallback');
  assert.equal(replayCaps.serverHandlerCalls, 6);
  const replayEntries = await nativeEntries(replayState.task.sessionFile);
  const replayResults = replayEntries.filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'read_semantic_context').map(entry => entry.message);
  assert.equal(replayResults.length, 6);
  assert.equal(replayResults[5].isError, true, 'the stale-run refusal stays an observable explicit tool error');

  // Run 3 (cross owner): another task in the same project cannot use the first run's handle.
  const other = await readJson(await f.request(`/api/projects/${f.projectId}/tasks`, 'POST', { name: 'E02 cross-owner graph task', configurationId: f.task.configuration.id }), 201);
  const otherRoute = `/api/projects/${f.projectId}/tasks/${other.task.id}`;
  let crossOwnerText = '';
  f.provider.setResponder(({ recentToolResults }) => {
    if (recentToolResults.length === 0) return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'source', sourceHandle } }] };
    crossOwnerText = providerMessageText(recentToolResults[0].content);
    return { text: 'Synthetic cross-owner handle refused.' };
  });
  const crossRequestId = randomUUID();
  await readJson(await f.request(otherRoute + '/messages', 'POST', { text: 'Synthetic other owner attempts the old source handle through MCP.', requestId: crossRequestId }), 202);
  // settled() is bound to the fixture task route; poll the other task explicitly.
  const crossDeadline = Date.now() + 60_000;
  let crossState: any;
  for (;;) {
    const response = await f.request(otherRoute);
    if (response.status === 409 && (await response.clone().json()).code === 'native_snapshot_incomplete') { await new Promise(resolve => setTimeout(resolve, 25)); continue; }
    crossState = await readJson(response);
    if (crossState.task.lastRun?.id === crossRequestId && crossState.task.lastRun.status !== 'running' && crossState.snapshot.status === 'idle') break;
    assert.ok(Date.now() < crossDeadline, 'the cross-owner task did not settle');
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(crossState.task.lastRun.status, 'completed');
  assert.match(crossOwnerText, /semantic_graph_invalid_continuation|semantic_graph_source_handle_unavailable/, 'the real run-scoped sealing rejects a cross-owner handle');
  assert.equal(crossOwnerText.includes('net_retail_sales'), false);
  const crossCaps = crossState.snapshot.capabilities.localAssetMcp as { tools: string[]; clientCalls: number };
  assert.ok(crossCaps.tools.includes('semantic_context'), 'the other task also creates its own worker-local MCP');
  assert.equal(crossCaps.clientCalls, 1, 'the cross-owner refusal ran through that worker\'s own MCP tools/call');
});

test('#155 E02/AB04: a same-run enterprise withdrawal discards the prepared graph source through the local asset MCP', { skip, timeout: 180_000 }, async t => {
  const f = await startS4GraphHost({ fixtureRoot: fixtureRoot!, python: python! }); t.after(() => f.close());
  const nodeId = f.build.keys.enterprise;
  let original: SemanticGraphResult | undefined, rejectedSource = '', after: SemanticGraphResult | undefined;

  f.provider.setResponder(async ({ recentToolResults }) => {
    const index = recentToolResults.length;
    if (index === 0) return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'definition', nodeId } }] };
    if (index === 1) {
      original = graphResult(recentToolResults[0].content);
      const handle = original?.nodes[0]?.metadata.sourceRefs.find(ref => ref.kind === 'enterprise')?.sourceHandle;
      assert.ok(handle, 'the enterprise source ref carries a run-scoped handle');
      // The current qualification is withdrawn mid-run through the original Store authority.
      const current = await readJson(await f.request(`/api/enterprise-materials/${f.build.refs.enterprise.materialId}`));
      await readJson(await f.request(`/api/enterprise-materials/${f.build.refs.enterprise.materialId}/disable`, 'POST', { expectedVersion: current.material.version }));
      return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'source', sourceHandle: handle } }] };
    }
    if (index === 2) {
      rejectedSource = providerMessageText(recentToolResults[1].content);
      return { calls: [{ name: 'read_semantic_context', arguments: { action: 'graph', operation: 'definition', nodeId } }] };
    }
    after = graphResult(recentToolResults[2].content);
    return { text: 'Synthetic withdrawn source refused through MCP.' };
  });
  const state = await f.settled(await f.send('Synthetic same-run withdrawal through the worker-local asset MCP.'));
  assert.equal(state.task.lastRun.status, 'completed');
  assert.equal(original?.nodes.length, 1, 'the currently qualified source actually reached the model before the withdrawal');
  assert.equal(rejectedSource, 'semantic_graph_source_handle_unavailable', 'the real authority recheck during the MCP-routed read discards the withdrawn source');
  assert.equal(rejectedSource.includes('net_retail_sales'), false);
  assert.ok(after);
  assert.equal(after.nodes.length, 0, 'the withdrawn source no longer qualifies in a later MCP-routed read');

  const caps = state.snapshot.capabilities.localAssetMcp as { tools: string[]; clientCalls: number; serverHandlerCalls: number };
  assert.ok(caps.tools.includes('semantic_context'));
  assert.equal(caps.clientCalls, 3, 'definition, refused source and re-read all ran through real MCP tools/call');
  assert.equal(caps.serverHandlerCalls, 3);
  const entries = await nativeEntries(state.task.sessionFile);
  const toolResults = entries.filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'read_semantic_context').map(entry => entry.message);
  assert.equal(toolResults.length, 3);
  assert.equal(toolResults[1].isError, true, 'the withdrawal stays an observable explicit error in the native session');
  assert.match(providerMessageText(toolResults[1].content), /semantic_graph_source_handle_unavailable/);
  assert.ok(toolResults.filter(message => message.isError === false).every(message => message.details?.type === 'optracall.semantic-graph-result'), 'the successful MCP-routed graph reads keep their original native receipt shape');
});
