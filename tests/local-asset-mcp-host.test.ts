import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { startTestHost } from './fixtures/host-process.ts';
import { readJson } from './fixtures/joint-context.ts';
import { startToolProvider, providerMessageText, type SyntheticToolCall, type ToolProviderContext, type ToolProviderReply } from './fixtures/tool-provider.ts';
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

test('#155 E02/AB03: an ordinary analysis task reads the real published formal Studio body through the local asset MCP', { timeout: 240_000 }, async t => {
  // Real Host entry, real Studio system/source Stores: a construction task saves a
  // candidate over a real uploaded original source, a human publication confirms the
  // exact formal revision, and an ordinary analysis task in another project then reads
  // catalog/read/read-source through the worker-local asset MCP. The unique formal body,
  // the exact ref/version/sha256 and the original continuation contract must reach the
  // model tool results and the native session; write/reason/pack-read must gain no MCP
  // routing. Synthetic data only; engineering evidence, not professional adoption.
  const provider = await startToolProvider(); t.after(() => provider.close());
  const host = await startTestHost({ timeoutMs: 10_000 }); t.after(() => host.close());
  await readJson(await host.request('/api/configuration', 'PUT', { name: 'E02 studio body proof', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-e02-studio', apiKey: 'synthetic-e02-only' }));

  const settled = async (route: string, requestId: string) => {
    const deadline = Date.now() + 90_000;
    for (;;) {
      const response = await host.request(route);
      // The running SDK can be between native appends; only this exact GET observation is temporarily unreadable.
      if (response.status === 409 && (await response.clone().json()).code === 'native_snapshot_incomplete') { await new Promise(resolve => setTimeout(resolve, 25)); continue; }
      const state = await readJson(response);
      if (state.task.lastRun?.id === requestId && state.task.lastRun.status !== 'running' && state.snapshot.status === 'idle') return state;
      assert.ok(Date.now() < deadline, `studio turn did not settle: ${JSON.stringify(state.task.lastRun)}`);
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  const runTurn = async (projectId: string, taskId: string, systemId: string, purpose: 'construction' | 'analysis', responder: (context: ToolProviderContext) => ToolProviderReply, text: string) => {
    provider.setResponder(responder);
    const route = `/api/projects/${projectId}/tasks/${taskId}`;
    const requestId = randomUUID();
    await readJson(await host.request(route + '/messages', 'POST', { requestId, text, studioContext: { systemId, purpose } }), 202);
    const state = await settled(route, requestId);
    assert.equal(state.task.lastRun.status, 'completed', JSON.stringify({ lastRun: state.task.lastRun, providerErrors: provider.errors, toolMessages: state.snapshot.messages.filter((message: any) => message.role === 'toolResult').map((message: any) => ({ toolName: message.toolName, isError: message.isError, text: providerMessageText(message.content).slice(0, 400) })) }));
    assert.deepEqual(provider.errors, []);
    return state;
  };

  // 1. A real uploaded original source and a real Studio system through the original Store.
  const { project } = await readJson(await host.request('/api/projects', 'POST', { name: 'E02 体系建设' }), 201);
  const policyLine = 'E02_POLICY_UNIQUE_成功退款归原销售门店，按退款成功发生期间统计。';
  await readJson(await host.request(`/api/projects/${project.id}/files/upload`, 'POST', { directory: '020_clean', name: 'refund-policy.md', content: Buffer.from(`# 合成退款制度\n${policyLine}\n`).toString('base64') }), 201);
  const { materials } = await readJson(await host.request(`/api/studio/materials?projectId=${project.id}`));
  const policyMaterial = materials.find((item: any) => item.ref.title === 'refund-policy.md');
  assert.ok(policyMaterial, 'the uploaded original source must appear in the real Studio material inventory');
  const policyRef = policyMaterial.ref;
  const { system } = await readJson(await host.request('/api/studio/systems', 'POST', { requestId: randomUUID(), name: 'E02 合成退款体系', projectId: project.id, goal: '合成退款归属规则', topicTitle: '销售与退款', materials: [policyMaterial] }), 201);

  // 2. The construction task reads the real original source through MCP and saves a candidate.
  const formalBody = 'E02_FORMAL_UNIQUE_正式规则正文：成功退款归原销售门店并按退款成功期间计入。';
  const constructionRoute = `/api/projects/${project.id}/tasks/${system.taskId}`;
  await runTurn(project.id, system.taskId, system.id, 'construction', ({ recentToolResults }) => {
    const index = recentToolResults.length;
    if (index === 0) return { calls: [{ name: 'studio_assets', arguments: { action: 'read-source', systemId: system.id, payload: { ref: policyRef } } }] };
    if (index === 1) {
      const first = JSON.parse(providerMessageText(recentToolResults[0].content));
      assert.match(first.text, /E02_POLICY_UNIQUE_/, 'the real original source body must reach the construction Agent through the read-only MCP surface');
      assert.ok(first.ref, 'read-source keeps the original source ref');
      return { calls: [{ name: 'studio_assets', arguments: { action: 'save-asset', systemId: system.id, payload: { kind: 'rule', title: '退款归属规则', body: formalBody, scope: '合成企业本期发生口径', sources: [policyRef], checks: [{ name: 'Synthetic fixture check', status: 'pass', detail: 'Protocol fixture only, not business truth' }], readyForPublication: true } } }] };
    }
    return { text: 'E02_CONSTRUCTION_SAVED' };
  }, '请读取来源并保存候选规则。');
  const constructionState = await readJson(await host.request(constructionRoute));
  const constructionCaps = constructionState.snapshot.capabilities.localAssetMcp as { tools: string[]; clientCalls: number; serverHandlerCalls: number } | undefined;
  assert.ok(constructionCaps?.tools.includes('studio_assets'), 'the construction worker also creates the studio read surface');
  assert.equal(constructionCaps!.clientCalls, 1, 'only read-source routes through MCP; save-asset stays on the original direct write path');

  // 3. prepare-publication through the Agent, then the human publication decision through the original HTTP authority.
  const candidateAsset = (await readJson(await host.request(`/api/studio/systems/${system.id}`))).system.assets[0];
  await runTurn(project.id, system.taskId, system.id, 'construction', ({ recentToolResults }) => recentToolResults.length === 0
    ? { calls: [{ name: 'studio_assets', arguments: { action: 'prepare-publication', systemId: system.id, payload: { assetIds: [candidateAsset.id], refs: [], summary: '合成退款归属规则发布', scope: '合成企业本期口径', checks: [{ name: 'Synthetic readiness', status: 'pass', detail: 'Engineering fixture only' }], limitations: ['专业质量未评估'] } } }] }
    : { text: 'E02_PREVIEW_PREPARED' }, '准备集中发布。');
  const preview = (await readJson(await host.request(`/api/studio/systems/${system.id}`))).system.publications.at(-1);
  assert.ok(preview?.preview.fingerprint);
  const published = await readJson(await host.request(`/api/studio/systems/${system.id}/publications`, 'POST', { requestId: randomUUID(), previewId: preview.preview.id, fingerprint: preview.preview.fingerprint }));
  const publishedAsset = published.system.assets.find((asset: any) => asset.id === candidateAsset.id);
  assert.equal(publishedAsset.formalRevision, 1, 'the human publication created the exact formal revision in the real Store');
  const publishedSha = publishedAsset.revisions.find((revision: any) => revision.revision === publishedAsset.formalRevision).sha256;
  const formalRef = { authority: 'studio-source', id: candidateAsset.id, version: String(publishedAsset.formalRevision), sha256: publishedSha, projectId: project.id, locator: system.id };

  // 4. An ordinary analysis task in another project reads the formal body through the local MCP.
  const { project: using } = await readJson(await host.request('/api/projects', 'POST', { name: 'E02 普通分析' }), 201);
  const useTask = await readJson(await host.request(`/api/studio/systems/${system.id}/use`, 'POST', { requestId: randomUUID(), projectId: using.id }));
  const analysisRoute = `/api/projects/${using.id}/tasks/${useTask.task.id}`;
  const total = Array.from(formalBody).length;
  let readFormal: any, fullPage: any, partialPage: any, followPage: any, packReply: any;
  await runTurn(using.id, useTask.task.id, system.id, 'analysis', ({ recentToolResults }) => {
    const index = recentToolResults.length;
    const parse = (position: number) => JSON.parse(providerMessageText(recentToolResults[position].content));
    if (index === 0) return { calls: [{ name: 'studio_assets', arguments: { action: 'catalog', systemId: system.id, payload: {} } }] };
    if (index === 1) return { calls: [{ name: 'studio_assets', arguments: { action: 'read', systemId: system.id, payload: { assetId: candidateAsset.id } } }] };
    if (index === 2) { readFormal = parse(1); return { calls: [{ name: 'studio_assets', arguments: { action: 'read-source', systemId: system.id, payload: { ref: formalRef } } }] }; }
    if (index === 3) { fullPage = parse(2); return { calls: [{ name: 'studio_assets', arguments: { action: 'read-source', systemId: system.id, payload: { ref: formalRef, start: 0, length: total - 5 } } }] }; }
    if (index === 4) { partialPage = parse(3); return { calls: [{ name: 'studio_assets', arguments: { action: 'read-source', systemId: system.id, payload: partialPage.continuation } }] }; }
    if (index === 5) { followPage = parse(4); return { calls: [{ name: 'studio_assets', arguments: { action: 'reason', systemId: system.id, payload: { ref: formalRef, itemId: 'synthetic-item', purpose: 'rule-execution', factsRef: formalRef } } }] }; }
    if (index === 6) return { calls: [{ name: 'studio_assets', arguments: { action: 'save-asset', systemId: system.id, payload: { kind: 'rule', title: 'E02 越权写入', body: 'E02_MUST_NEVER_BE_SAVED', scope: '合成', sources: [formalRef], checks: [] } } }] };
    if (index === 7) return { calls: [{ name: 'studio_assets', arguments: { action: 'pack-read', systemId: system.id, payload: {} } }] };
    packReply = parse(7);
    return { text: 'E02_ANALYSIS_DONE' };
  }, '请核对正式规则、分页读取来源，并尝试越权动作。');

  // 5. Exactly the five read actions ran through real MCP tools/call; reason/save-asset/pack-read did not.
  const analysisState = await readJson(await host.request(analysisRoute));
  const caps = analysisState.snapshot.capabilities.localAssetMcp as { tools: string[]; clientCalls: number; serverHandlerCalls: number } | undefined;
  assert.ok(caps, 'the analysis task snapshot must expose the worker-local asset MCP state');
  assert.ok(caps.tools.includes('studio_assets'), `registered tools: ${JSON.stringify(caps.tools)}`);
  assert.equal(caps.clientCalls, 5, 'catalog + read + three read-source pages ran through MCP; reason/save-asset/pack-read gained no MCP routing');
  assert.equal(caps.serverHandlerCalls, 5);

  // 6. The unique formal body and exact identity reached the model through MCP tool results.
  assert.equal(readFormal.ref.version, String(publishedAsset.formalRevision), 'read returns the exact formal version');
  assert.equal(readFormal.ref.sha256, publishedSha, 'read returns the exact published hash');
  assert.equal(fullPage.ref.sha256, publishedSha, 'read-source keeps the exact original ref identity');
  assert.equal(fullPage.text, formalBody, 'the unique formal body from the real Store reaches the model in one complete page');
  assert.equal(fullPage.range.total, total);
  const seen = JSON.stringify(provider.requests.map(request => request.body.messages));
  assert.ok(seen.includes(formalBody), 'the unique formal body reaches the model transcript');
  assert.ok(seen.includes('E02_POLICY_UNIQUE_'), 'the real original source body reached the construction model transcript');

  // 7. The original continuation contract survives the MCP round-trip exactly.
  assert.deepEqual(partialPage.range, { start: 0, end: total - 5, total, unit: 'unicode-codepoints' });
  assert.equal(partialPage.continuation.start, total - 5, 'the continuation carries the exact original selector');
  assert.deepEqual(partialPage.continuation.ref, fullPage.ref);
  assert.equal(followPage.text, formalBody.slice(total - 5), 'following the exact continuation recovers the remaining body');
  assert.equal(partialPage.text + followPage.text, formalBody);
  assert.equal(followPage.range.end, total);
  assert.equal(followPage.continuation, null, 'the final page ends the original continuation chain');

  // 8. The native session keeps the original receipts and typed refusals.
  const entries = await nativeEntries(analysisState.task.sessionFile);
  const studioResults = entries.filter(entry => entry.message?.role === 'toolResult' && entry.message.toolName === 'studio_assets').map(entry => entry.message);
  assert.equal(studioResults.length, 8);
  for (const message of studioResults.slice(0, 5)) {
    assert.equal(message.isError, false);
    assert.equal(message.details.type, 'optracall.studio', 'each MCP-routed read keeps its original native receipt shape');
  }
  assert.equal(studioResults[2].details.action, 'read-source');
  assert.equal(studioResults[2].details.result.ref.sha256, publishedSha, 'the exact published hash reaches the native receipt');
  assert.equal(studioResults[5].isError, true, 'reason without a rule-execution publication stays a typed refusal on its original direct path');
  assert.match(providerMessageText(studioResults[5].content), /studio_rule_execution_not_published/);
  assert.equal(studioResults[6].isError, true, 'a write action from an analysis task never reaches the Store');
  assert.equal(studioResults[7].isError, false, 'pack-read keeps its original direct contract');
  assert.equal(packReply.enterpriseId, null);

  // 9. The refused write created nothing in the real Store.
  const afterAnalysis = (await readJson(await host.request(`/api/studio/systems/${system.id}`))).system;
  assert.equal(afterAnalysis.assets.length, 1);
  assert.equal(afterAnalysis.assets[0].revisions.length, 1);
  assert.equal(JSON.stringify(afterAnalysis).includes('E02_MUST_NEVER_BE_SAVED'), false, 'the refused write left no trace in the real Studio Store');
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
