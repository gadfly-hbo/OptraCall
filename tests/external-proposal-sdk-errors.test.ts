import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { ProjectAgent } from '../src/agent/project-runtime.ts';
import { startToolProvider } from './fixtures/tool-provider.ts';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';
import { readExternalProposalState } from '../src/host/ui/external-proposal-state.ts';
import type { NativeMessage } from '../src/host/ui/project-types.ts';

test('actual Pi schema failures remain current failures after a success and after native history reopens', { timeout: 65000 }, async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-proposal-sdk-'));
  for (const name of ['010_draw', '020_clean', '060_reports', 'resources']) await mkdir(path.join(root, name));
  await writeFile(path.join(root, 'resources/settings.json'), JSON.stringify({ retry: { enabled: false } }));
  const provider = await startToolProvider();
  const store = new ExternalWorkStore({ dataRoot: path.join(root, 'data') });
  await store.init();
  const dispatch = new ExternalDispatch({ store, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>() });
  const port = createExternalAgentPort({ projectId: 'p', taskId: 't', store, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {} });
  let portCalls = 0;
  const options: ConstructorParameters<typeof ProjectAgent>[0] = {
    projectId: 'p', taskId: 't', projectDirectory: root, resourceRoot: path.join(root, 'resources'), sessionDirectory: path.join(root, 'sessions'), codeRoot: process.cwd(), managementPorts: [],
    configuration: { id: 'synthetic', revision: 1, name: 'synthetic', provider: 'openai-compatible', api: 'openai-completions', baseUrl: provider.baseUrl, model: 'synthetic', apiKey: 'synthetic-only' },
    externalWork: async (...input) => { portCalls++; return port(...input); },
  };
  let agent = new ProjectAgent(options);
  t.after(async () => { await agent.close(); await provider.close(); await rm(root, { recursive: true, force: true }); });
  const valid = { goal: '合成目标', scope: '合成片段', forbidden: '不外发', summary: '合成建议', deliveryCriteria: '合成验收' };
  const { summary: _summary, ...missing } = valid;
  let mode: 'missing' | 'success-then-missing' | 'corrected' | 'none' = 'missing';
  provider.setResponder(c => {
    if (mode === 'none') return { text: '合成普通回复，未准备外派建议。' };
    if (!c.recentToolResults.length) return { calls: [{ name: 'external_work_propose', arguments: mode === 'missing' ? missing : valid }] };
    if (mode === 'success-then-missing' && c.recentToolResults.length === 1) return { calls: [{ name: 'external_work_propose', arguments: missing }] };
    return { text: '合成工具调用已结束；不授权、不发布。' };
  });
  await agent.open();
  await agent.start('合成：准备建议', 'sdk-missing').completion;
  let snapshot = await agent.snapshot();
  const view = () => readExternalProposalState({ messages: snapshot.messages as NativeMessage[], projectId: 'p', taskId: 't', lastRunRequestId: snapshot.lastRun?.requestId });
  let current = view();
  assert.equal(portCalls, 0, 'the official SDK rejects missing required arguments before the Host port');
  assert.equal(current.state, 'failed');
  if (current.state !== 'failed') throw new Error('expected current failure');
  assert.equal(current.error.code, 'external_proposal_missing_summary');
  assert.equal(current.error.field, 'summary');
  const nativeFile = snapshot.sessionFile!;
  const original = await readFile(nativeFile);
  const requests = provider.requests.length;
  await agent.close();
  agent = new ProjectAgent({ ...options, sessionFile: nativeFile });
  await agent.open();
  snapshot = await agent.snapshot();
  assert.equal(view().state, 'failed', 'the same original native history retains the failure after reopening');
  assert.deepEqual(await readFile(nativeFile), original, 'reading/reopening never rewrites the original SDK error');
  assert.equal(provider.requests.length, requests, 'reopening and projecting do not dispatch another model request');
  mode = 'success-then-missing';
  await agent.start('合成：先成功后缺字段', 'sdk-success-then-missing').completion;
  snapshot = await agent.snapshot();
  assert.equal(portCalls, 1);
  assert.equal(view().state, 'failed', 'the latest SDK failure must defeat the earlier success in the same run');
  mode = 'corrected';
  await agent.start('合成：修正后成功', 'sdk-corrected').completion;
  snapshot = await agent.snapshot();
  assert.equal(view().state, 'current');
  mode = 'none';
  await agent.start('合成：本轮未准备', 'sdk-no-proposal').completion;
  snapshot = await agent.snapshot();
  assert.equal(view().state, 'stale', 'the previous success stays historical and previous failures are not this round');
  assert.deepEqual(await store.listWorks({ projectId: 'p', taskId: 't' }), []);
  assert.deepEqual(await store.listGrants({ projectId: 'p' }), []);
});
