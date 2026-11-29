import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { startTestHost } from './fixtures/host-process.ts';
import { readJson } from './fixtures/joint-context.ts';
import { startToolProvider, providerMessageText, type SyntheticToolCall } from './fixtures/tool-provider.ts';
import { sessionEvents } from './fixtures/session-events.ts';
import { approvedTaskSkills } from '../src/host/task-assignment.ts';

// Issue #155 v0.5 · E02 production-asset proof: the real Host entry (startTestHost),
// the real published asset Stores (metric-factory SAP package, SAP method library,
// enterprise materials, the shipped fixed Skill package) and the real ProjectAgent
// worker with a synthetic Provider. The compatible tools must read the unique
// published bodies through the worker-local asset MCP; the exact version/hash reach
// the model tool results and the native source-delivery receipts. Synthetic data
// only; this is engineering evidence, not real-model or business adoption (AB21/L04).

const until = async <T,>(probe: () => Promise<T>, predicate: (value: T) => boolean, timeoutMs = 60_000): Promise<T> => {
  const started = Date.now();
  for (;;) {
    const value = await probe();
    if (predicate(value)) return value;
    if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for: ' + JSON.stringify(value).slice(0, 400));
    await new Promise(resolve => setTimeout(resolve, 100));
  }
};
const distinctiveLine = (text: string) => {
  const line = text.split('\n').map(part => part.trim()).find(part => part.length > 40 && !part.startsWith('---') && !part.startsWith('name:') && !part.startsWith('description:'));
  assert.ok(line, 'the real bundled file must contain a distinctive line');
  return line.slice(0, 40);
};
async function nativeEntries(file: string) {
  return (await readFile(file, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
}

test('#155 E02/AB02/AB03: an ordinary Host task reads the real published SAP metric, SAP method, enterprise material and the fixed Skill package through the local asset MCP', { timeout: 180_000 }, async t => {
  const provider = await startToolProvider(); t.after(() => provider.close());
  const host = await startTestHost(); t.after(() => host.close());
  await readJson(await host.request('/api/configuration', 'PUT', { name: 'E02 synthetic production proof', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-e02', apiKey: 'synthetic-e02-only' }));
  const { project } = await readJson(await host.request('/api/projects', 'POST', { name: 'E02 本地资产 MCP 生产证据' }), 201);

  // 1. Real SAP metric package published through the original metric-factory Store.
  const yaml = await readFile('extensions/business-plugins/metric-factory/fixtures/membership-repurchase@1.0.0.draft.yaml', 'utf8');
  const grain = 'E02唯一口径标记';
  await mkdir(path.join(project.rootPath, '020_clean'), { recursive: true });
  await writeFile(path.join(project.rootPath, '020_clean/e02.yaml'), yaml.replace('version: 1.0.0', 'version: 1.0.0').replace('指定时间窗口内', grain + '统计，指定时间窗口内'));
  const { entry } = await readJson(await host.request('/api/metric-factory/publish', 'POST', { projectId: project.id, path: '020_clean/e02.yaml', publishedBy: 'E02' }), 201);
  await readJson(await host.request(`/api/metric-factory/projects/${project.id}/enable`, 'POST', { packageId: entry.id, version: '1.0.0' }));
  const sapTarget = { kind: 'sap', packageId: entry.id, version: '1.0.0', metricName: 'repurchase_rate', publishedHash: entry.bytesSha256 };

  // 2. Real published SAP method through the original method library.
  const savedMethod = await readJson(await host.request('/api/sap/methods', 'POST', { requestId: randomUUID(), title: 'E02 窗口比较', content: { conditions: 'E02统计对象和观察窗可比', logic: '分开窗口后再比较', judgment: '先核对分母', limits: '粒度改变须复核' }, sources: [] }), 201);
  await readJson(await host.request(`/api/sap/methods/${savedMethod.method.id}/publish`, 'POST', { requestId: randomUUID(), version: 1, expectedSha256: savedMethod.version.contentSha256 }));
  const methodTarget = { kind: 'sap-method', methodId: savedMethod.method.id, version: 1, publishedHash: savedMethod.version.contentSha256 };

  // 3. Real enabled enterprise material revision through the original enterprise Store.
  const enterpriseBody = 'E02_ENTERPRISE_UNIQUE_条款正文：会员复购口径以自然月为准。';
  const createdMaterial = await readJson(await host.request('/api/enterprise-materials', 'POST', { title: 'E02 合成企业条款', body: enterpriseBody, scope: '' }), 201);
  const enabledMaterial = await readJson(await host.request(`/api/enterprise-materials/${createdMaterial.material.id}/enable`, 'POST', { expectedVersion: createdMaterial.material.version }));
  const enterpriseTarget = { kind: 'enterprise', storeId: enabledMaterial.storeId, materialId: createdMaterial.material.id, revisionId: enabledMaterial.material.activeRevisionId };

  // 4. An ordinary task with the real pinned analysis Skill (exact approved version/sha256).
  const { task } = await readJson(await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: 'E02 口径核对', assignment: { type: 'analysis', skill: { ...approvedTaskSkills.analysis! } } }), 201);
  const route = `/api/projects/${project.id}/tasks/${task.id}`;
  const [skillLine, guideLine] = [
    distinctiveLine(await readFile('extensions/analysis-assets/data-analysis/SKILL.md', 'utf8')),
    distinctiveLine(await readFile('extensions/analysis-assets/data-analysis/references/method.md', 'utf8')),
  ];
  const plan: SyntheticToolCall[] = [
    { name: 'read_semantic_context', arguments: { action: 'find', query: 'repurchase_rate' } },
    { name: 'read_semantic_context', arguments: { action: 'read', target: sapTarget } },
    { name: 'read_semantic_context', arguments: { action: 'read', target: methodTarget } },
    { name: 'read_semantic_context', arguments: { action: 'read', target: enterpriseTarget } },
    { name: 'read_semantic_context', arguments: { action: 'read', target: { ...sapTarget, version: '9.9.9' } } },
    { name: 'read_task_skill', arguments: {} },
    { name: 'read_task_skill', arguments: { file: 'references/method.md' } },
    { name: 'read_task_skill', arguments: { file: '../escape.md' } },
    { name: 'studio_assets', arguments: { action: 'catalog' } },
  ];
  provider.setResponder(({ requestNumber }) => {
    const call = plan[requestNumber - 1];
    return call ? { calls: [call] } : { text: 'E02 已核对准确口径、方法、条款与固定 Skill 参考；专业正确性仍待独立核验。' };
  });
  const stream = await sessionEvents(host, project.id, task.id);
  try {
    await readJson(await host.request(route + '/messages', 'POST', { requestId: randomUUID(), text: '请核对当前口径、已发布方法、企业条款与固定 Skill 参考。' }), 202);
    const terminal = await stream.terminal;
    assert.equal(terminal.type, 'run.settled');
    if (terminal.type === 'run.settled') assert.equal(terminal.outcome, 'completed', JSON.stringify(terminal));
  } finally { await stream.close(); }

  // Observable MCP counters: every compatible read above ran through real tools/call.
  const current = await readJson(await host.request(route));
  const caps = current.snapshot.capabilities.localAssetMcp as { tools: string[]; clientCalls: number; serverHandlerCalls: number } | undefined;
  assert.ok(caps, 'the task snapshot must expose the worker-local asset MCP state');
  assert.ok(caps.tools.includes('semantic_context') && caps.tools.includes('studio_assets') && caps.tools.includes('task_skill'), `registered tools: ${JSON.stringify(caps.tools)}`);
  assert.equal(caps.clientCalls, plan.length, 'every compatible read ran through one client-side MCP tools/call');
  assert.equal(caps.serverHandlerCalls, plan.length, 'every compatible read ran through one server-side MCP tools/call');

  // The unique published bodies reached the model through the MCP tool results.
  const transcript = JSON.stringify(provider.requests.map(request => request.body.messages));
  assert.ok(transcript.includes(grain), 'the exact published SAP metric body reaches the model');
  assert.ok(transcript.includes('E02统计对象和观察窗可比'), 'the published SAP method body reaches the model');
  assert.ok(transcript.includes('E02_ENTERPRISE_UNIQUE_条款正文'), 'the enabled enterprise material revision body reaches the model');
  assert.ok(transcript.includes(skillLine) && transcript.includes(guideLine), 'the fixed Skill SKILL.md and its same-package reference reach the model');
  assert.ok(transcript.includes('task_skill_path_invalid'), 'a package escape stays a typed refusal through MCP');

  // The native session keeps the original receipts with the exact identity.
  const state = await readJson(await host.request(route));
  const entries = await nativeEntries(state.task.sessionFile);
  const semanticResults = entries.filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'read_semantic_context').map(entry => entry.message);
  assert.equal(semanticResults.length, 5, 'find + four exact reads all produced native tool results');
  assert.ok(semanticResults.every(message => message.isError === false), 'exact reads succeed at the tool level; item states carry the business gaps');
  const missingVersion = JSON.parse(providerMessageText(semanticResults[4].content));
  assert.notEqual(missingVersion.items[0].state, 'available', 'an exact version that was never published must not silently fall back to latest');
  assert.ok(!providerMessageText(semanticResults[4].content).includes(grain), 'the missing-version read never substitutes the 1.0.0 body');
  const skillResults = entries.filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'read_task_skill').map(entry => entry.message);
  assert.equal(skillResults.length, 3);
  assert.equal(skillResults[0].details.sha256, approvedTaskSkills.analysis!.sha256, 'the fixed-Skill read keeps the exact package identity');
  assert.equal(skillResults[0].details.version, approvedTaskSkills.analysis!.version);
  assert.equal(skillResults[2].isError, true, 'the escape attempt stays an explicit error');
  const deliveries = entries.filter(entry => entry.customType === 'optracall.task-source-delivery');
  assert.ok(deliveries.length >= 5, 'each MCP-routed semantic read records its original native source-delivery receipt');
  const recorded = JSON.stringify(deliveries.map(entry => entry.data.details));
  assert.ok(recorded.includes('"1.0.0"') && recorded.includes(entry.bytesSha256), 'the exact published version and hash reach the native receipt');
});

test('#155 E02/AB03: the real SAP method-extraction source-reader session reads the bound session record through the local asset MCP', { timeout: 180_000 }, async t => {
  const provider = await startToolProvider(); t.after(() => provider.close());
  const host = await startTestHost(); t.after(() => host.close());
  await readJson(await host.request('/api/configuration', 'PUT', { name: 'E02 extraction proof', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-e02-extraction', apiKey: 'synthetic-e02-only' }));
  const { project } = await readJson(await host.request('/api/projects', 'POST', { name: 'E02 提炼来源' }), 201);
  const { task } = await readJson(await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: '方法原分析', assignment: { type: 'analysis', skill: null } }), 201);
  const authorRoute = `/api/projects/${project.id}/tasks/${task.id}`;
  const marker = 'E02观察窗口标记：先核对分母再比较。';
  provider.setResponder(context => {
    if (!context.availableTools.includes('read_sap_method_source')) return { text: marker };
    if (!context.recentToolResults.length) return { calls: [{ name: 'read_sap_method_source', arguments: { action: 'catalog' } }] };
    if (context.recentToolResults.length === 1) return { calls: [{ name: 'read_sap_method_source', arguments: { action: 'read-session', start: 0, length: 1500 } }] };
    assert.match(providerMessageText(context.recentToolResults[1].content), /E02观察窗口标记/, 'the bound session record must reach the extraction Agent through the read-only MCP surface');
    return { text: JSON.stringify({ kind: 'method', title: 'E02 窗口比较', content: { conditions: 'E02统计对象和观察窗可比', logic: '分开窗口后再比较', judgment: '先核对分母', limits: '粒度改变须复核' } }) };
  });
  await readJson(await host.request(authorRoute + '/messages', 'POST', { requestId: randomUUID(), text: '如何比较复购变化？' }), 202);
  await until(() => host.request(authorRoute).then(response => readJson(response)), value => value.task.lastRun?.status === 'completed' && value.snapshot.status === 'idle');
  const requestId = randomUUID(), extractionRoute = authorRoute + '/sap-method-extractions';
  await readJson(await host.request(extractionRoute, 'POST', { requestId, incomplete: false }), 202);
  const fixed = await until(() => host.request(extractionRoute + '/' + requestId).then(response => readJson(response)), value => ['saved', 'failed', 'cancelled'].includes(value.extraction.status));
  assert.equal(fixed.extraction.status, 'saved', JSON.stringify(fixed.extraction));
  const { method } = await readJson(await host.request('/api/sap/methods/' + fixed.extraction.methodId + '/versions/1'));
  assert.equal(method.origin, 'ir', 'the extraction session produced a real saved method through the original Store');
  assert.ok(method.versions[0].sources.some((source: { type: string }) => source.type === 'session'), 'the saved method cites the real bound session source it read through MCP');
});
