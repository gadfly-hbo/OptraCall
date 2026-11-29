import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { ProjectAgent, type ProjectAgentOptions } from '../src/agent/project-runtime.ts';
import { startTestHost } from './fixtures/host-process.ts';
import { startToolProvider, providerMessageText } from './fixtures/tool-provider.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const HOUR = 3_600_000;
const EXTERNAL_TOOLS = ['external_work_read', 'external_work_publish', 'external_delivery_read', 'external_delivery_review'];

function portFor(dataRoot: string, owner: { projectId: string; taskId: string }) {
  const store = new ExternalWorkStore({ dataRoot });
  const dispatch = new ExternalDispatch({
    store, publisher: new ExternalPublisher({ store, transport: { dispatch: async () => ({ outcome: 'succeeded', repositoryId: 'owner/repo', issueNumber: 101 }) } }),
    profiles: () => ({ externalDispatchAllowed: true }),
    qualifyAssets: () => new Set<string>(),
  });
  return { store, port: createExternalAgentPort({ projectId: owner.projectId, taskId: owner.taskId, store, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {} }) };
}

async function runtimeFixture(t: TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-agent-port-runtime-'));
  const projectDirectory = path.join(root, 'project'), resourceRoot = path.join(root, 'resources'), dataRoot = path.join(root, 'host');
  for (const dir of ['010_draw', '020_clean', '060_reports']) await mkdir(path.join(projectDirectory, dir), { recursive: true });
  await mkdir(resourceRoot, { recursive: true }); await writeFile(path.join(resourceRoot, 'settings.json'), JSON.stringify({ retry: { enabled: false } }));
  const provider = await startToolProvider();
  const agents: ProjectAgent[] = [];
  const owner = { projectId: `port-project-${randomUUID()}`, taskId: 'port-task' };
  const { store, port } = portFor(dataRoot, owner);
  await store.init();
  const options: ProjectAgentOptions = { projectId: owner.projectId, taskId: owner.taskId, projectDirectory, resourceRoot, sessionDirectory: path.join(root, 'sessions'), codeRoot: process.cwd(), managementPorts: [], configuration: {
    id: 'port-synthetic', revision: 1, name: 'Port fixture', provider: 'openai-compatible', api: 'openai-completions', baseUrl: provider.baseUrl, model: 'port-synthetic', apiKey: 'synthetic-port-key',
  } };
  const create = (overrides: Partial<ProjectAgentOptions> & Record<string, unknown> = {}) => { const agent = new ProjectAgent({ ...options, ...overrides }); agents.push(agent); return agent; };
  t.after(async () => { for (const agent of agents) await agent.close(); await provider.close(); await rm(root, { recursive: true, force: true }); });
  return { root, dataRoot, create, provider, owner, store, port, projectDirectory };
}

test('R-W1: a real Pi task registers the four external tools and their calls publish and review through runtime-provided tool context', { timeout: 60_000 }, async t => {
  const f = await runtimeFixture(t);
  const stamp = new Date().toISOString();
  const grantId = randomUUID(), workId = randomUUID(), publishGrantId = randomUUID(), publishWorkId = randomUUID();
  await f.store.createGrantWithWork({
    grantId, grantVersion: 1, projectId: f.owner.projectId, taskId: f.owner.taskId,
    goal: '核对合成外派交付', scope: '按验收条件核验', forbidden: '', allowedExecutors: ['executor-a'],
    repository: { stableId: 'owner/repo', visibility: 'private' }, assetRefs: [], enterprise: 'ent-1',
    validFrom: stamp, validUntil: new Date(Date.now() + 24 * HOUR).toISOString(),
    resourcePolicy: { maxWorks: 2, windowHours: 24 }, autoResumeAllowed: true, createdAt: stamp,
  }, { workId, projectId: f.owner.projectId, taskId: f.owner.taskId, revision: 1, summary: '合成工作', deliveryCriteria: '完整并列出未核', inputs: [], grantId, grantVersion: 1, status: 'authorized', createdAt: stamp, updatedAt: stamp });
  await f.store.createGrantWithWork({
    grantId: publishGrantId, grantVersion: 1, projectId: f.owner.projectId, taskId: f.owner.taskId,
    goal: '由原Agent发布的第二份工作', scope: '发布验证', forbidden: '', allowedExecutors: ['executor-a'],
    repository: { stableId: 'owner/repo', visibility: 'private' }, assetRefs: [], enterprise: 'ent-1',
    validFrom: stamp, validUntil: new Date(Date.now() + 24 * HOUR).toISOString(),
    resourcePolicy: { maxWorks: 2, windowHours: 24 }, autoResumeAllowed: true, createdAt: stamp,
  }, { workId: publishWorkId, projectId: f.owner.projectId, taskId: f.owner.taskId, revision: 1, summary: '待发布工作', deliveryCriteria: '按正文验收', inputs: [], grantId: publishGrantId, grantVersion: 1, status: 'authorized', createdAt: stamp, updatedAt: stamp });
  const attempt = await f.store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha('body') });
  await f.store.transitionPublication(attempt.operationId, 'submitted');
  await f.store.transitionPublication(attempt.operationId, 'succeeded', { resultRef: { repositoryId: 'owner/repo', issueId: '9' } });
  const { claim } = await f.store.recordClaim({ workId, revision: 1, principal: 'executor-a', leaseDeadline: new Date(Date.now() + HOUR).toISOString() });
  const manifestHash = sha('manifest');
  const { delivery } = await f.store.recordPreservedDelivery({ workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: `k-${randomUUID()}`, manifestHash, preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: sha('x'), bytes: 1 }], facts: { done: ['完成'], notDone: [], failed: [], unknown: [] } });

  let observedContext: { requestId?: string; sessionId?: string; toolCallId?: string; hasAssert?: boolean } = {};
  const recordingPort = async (action: 'work-read' | 'publish' | 'delivery-read' | 'review', input: Record<string, unknown>, context: { requestId: string; sessionId: string; toolCallId: string; assertCurrent: () => void; signal: AbortSignal }) => {
    observedContext = { requestId: context.requestId, sessionId: context.sessionId, toolCallId: context.toolCallId, hasAssert: typeof context.assertCurrent === 'function' };
    return f.port(action, input, context);
  };
  const agent = f.create({ externalWork: recordingPort });
  f.provider.setResponder(({ recentToolResults, availableTools }) => {
    if (!recentToolResults.length) {
      assert.ok(availableTools.includes('external_work_read') && availableTools.includes('external_delivery_review'), 'the real Pi turn exposes the external tools to the Provider');
      return { calls: [{ name: 'external_work_read', arguments: {} }] };
    }
    if (recentToolResults.length === 1) return { calls: [{ name: 'external_work_publish', arguments: { workId: publishWorkId, revision: 1, action: 'issue-create', body: '外派工单：目标、范围与验收条件。' } }] };
    if (recentToolResults.length === 2) {
      assert.ok(JSON.stringify(recentToolResults[1]).includes('succeeded'), 'the Agent receives the real publication receipt');
      return { calls: [{ name: 'external_delivery_review', arguments: { workId, deliveryId: delivery.deliveryId, decision: 'accepted', reason: '按验收条件核对完成。', deliveryHash: manifestHash } }] };
    }
    return { text: '交付已按原标准核验接受。' };
  });
  const opened = await agent.open();
  for (const name of EXTERNAL_TOOLS) assert.ok(opened.tools.includes(name), `snapshot tools must include ${name}`);
  const requestId = 'port-turn-1';
  const result = await agent.start('请发布待发布工作并核验外派交付。', requestId).completion;
  assert.equal(result.outcome, 'completed');
  assert.equal(observedContext.requestId, requestId, 'the tool context carries the real Host run id');
  assert.equal(observedContext.sessionId, opened.sessionId);
  assert.ok(observedContext.toolCallId && observedContext.hasAssert);
  const publications = await f.store.listPublications(publishWorkId);
  assert.equal(publications.length, 1, 'the original Agent really publishes instead of stopping at authorized');
  assert.equal(publications[0]!.status, 'succeeded');
  const reviews = await f.store.listReviews(workId);
  assert.equal(reviews.length, 1, 'the Agent review persisted as a ReviewDecision fact');
  assert.equal(reviews[0]!.decision, 'accepted');
  const snapshot = await agent.snapshot();
  assert.match(JSON.stringify(snapshot.messages), /按验收条件核对完成/, 'the review receipt stays inside the same native conversation for later review');
  await agent.close();
  const native = await readFile(snapshot.sessionFile!, 'utf8');
  assert.ok(native.includes('external_delivery_review') && native.includes(reviews[0]!.reviewId), 'the native session durably keeps the tool call and the review fact');
});

test('R-W1: restricted profiles never receive the external tools while an ordinary task does', { timeout: 60_000 }, async t => {
  const f = await runtimeFixture(t);
  const ordinary = f.create({ externalWork: f.port });
  const ordinarySnapshot = await ordinary.open();
  assert.ok(ordinarySnapshot.tools.includes('external_work_publish'), 'the ordinary task gets the publish tool');
  const fixedDraft = f.create({ externalWork: f.port, workspace: { cwd: path.join(f.root, 'fixed'), systemPrompt: ['固定草案'], capabilityPolicy: 'fixed-draft' } });
  await mkdir(path.join(f.root, 'fixed'), { recursive: true });
  const fixedSnapshot = await fixedDraft.open();
  for (const name of EXTERNAL_TOOLS) assert.ok(!fixedSnapshot.tools.includes(name), `fixed-draft must not expose ${name}`);
  const memberRoot = path.join(f.root, 'member-pack');
  await mkdir(memberRoot, { recursive: true });
  const memberPack = f.create({ externalWork: f.port, memberPackWorkspaceRoot: memberRoot, memberPackExecutionScope: { id: 'mp-1', cwd: memberRoot, writableRoot: memberRoot, readRoots: [], profile: 'ordinary' } });
  const memberSnapshot = await memberPack.open();
  for (const name of EXTERNAL_TOOLS) assert.ok(!memberSnapshot.tools.includes(name), `member-pack scope must not expose ${name}`);
  const protectedScope = { id: 'pe-1', profile: 'protected' as const, cwd: f.projectDirectory, writableRoot: f.projectDirectory, readRoots: [] };
  const protectedAgent = f.create({ externalWork: f.port, protectedExecution: protectedScope });
  const protectedSnapshot = await protectedAgent.open();
  for (const name of EXTERNAL_TOOLS) assert.ok(!protectedSnapshot.tools.includes(name), `protected execution must not expose ${name}`);
});

test('R-W1/AB03+AB12: the real Host task agent reads the ledger and records a supplement review that promotes the revision', { timeout: 90_000 }, async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-agent-port-host-'));
  t.after(async () => { await rm(root, { recursive: true, force: true }); });
  const dataRoot = path.join(root, 'host'), projectsRoot = path.join(root, 'projects');
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });
  await mkdir(path.join(dataRoot, 'pi'), { recursive: true });
  await writeFile(path.join(dataRoot, 'pi/settings.json'), JSON.stringify({ retry: { enabled: false } }));
  const host = await startTestHost({ dataRoot, projectsRoot });
  t.after(async () => { await host.close().catch(() => {}); });
  const request = async (route: string, method = 'GET', body?: unknown, status = 200) => { const response = await host.request(route, method, body); assert.equal(response.status, status, `${method} ${route}: ${await response.clone().text()}`); return response.json(); };
  await request('/api/configuration', 'PUT', { name: '合成外派工具', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-port', apiKey: 'synthetic-port-only' });
  const { project } = await request('/api/projects', 'POST', { name: '外派工具宿主夹具' }, 201);
  const { task } = await request(`/api/projects/${project.id}/tasks`, 'POST', { name: '原任务' }, 201);
  const route = `/api/projects/${project.id}/tasks/${task.id}`;

  const store = new ExternalWorkStore({ dataRoot });
  await store.init();
  const grantId = randomUUID(), workId = randomUUID();
  const stamp = new Date().toISOString();
  await store.createGrantWithWork({
    grantId, grantVersion: 1, projectId: project.id, taskId: task.id,
    goal: '核对已保全交付', scope: '按原验收条件核验', forbidden: '', allowedExecutors: ['executor-a'],
    repository: { stableId: 'owner/repo', visibility: 'private' }, assetRefs: [], enterprise: 'ent-1',
    validFrom: stamp, validUntil: new Date(Date.now() + 24 * HOUR).toISOString(),
    resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: true, createdAt: stamp,
  }, { workId, projectId: project.id, taskId: task.id, revision: 1, summary: '整理季度销售汇总', deliveryCriteria: '覆盖四区并列出未核', inputs: [], grantId, grantVersion: 1, status: 'authorized', createdAt: stamp, updatedAt: stamp });
  const publication = await store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha('issue-body') });
  await store.transitionPublication(publication.operationId, 'submitted');
  await store.transitionPublication(publication.operationId, 'succeeded', { resultRef: { repositoryId: 'owner/repo', issueId: '11' } });
  const { claim } = await store.recordClaim({ workId, revision: 1, principal: 'executor-a', leaseDeadline: new Date(Date.now() + HOUR).toISOString() });
  const manifestHash = sha('report-bytes');
  const { delivery } = await store.recordPreservedDelivery({ workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: `deliver-${randomUUID()}`, manifestHash, preservation: 'preserved', storage: [{ logicalPath: 'report.md', relativePath: 'd/x/report.md', sha256: sha('report-bytes'), bytes: 12 }], facts: { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南未核'] } });

  const { snapshot } = await request(`${route}/open`, 'POST', {});
  for (const name of EXTERNAL_TOOLS) assert.ok(snapshot.tools.includes(name), `the real Host task exposes ${name}`);

  provider.setResponder(({ recentToolResults }) => recentToolResults.length === 0
    ? { calls: [{ name: 'external_work_read', arguments: {} }] }
    : recentToolResults.length === 1
      ? { calls: [{ name: 'external_delivery_review', arguments: { workId, deliveryId: delivery.deliveryId, decision: 'needs-supplement', reason: '华南区口径未核，需要补充。', deliveryHash: manifestHash } }] }
      : { text: '已记录需补充结论，补充要求待连接核定后沿原Issue追加。' });
  const requestId = randomUUID();
  await request(`${route}/messages`, 'POST', { requestId, text: '请核验外派交付并处理补充要求。' }, 202);
  const until = Date.now() + 40_000;
  let state: Record<string, any> = {};
  while (Date.now() < until) {
    state = await request(route);
    if (state.task?.lastRun?.id === requestId && state.task.lastRun.status !== 'running') break;
    await delay(50);
  }
  assert.equal(state.task.lastRun?.status, 'completed', 'the synthetic Provider turn with real tool calls settles');

  const reviews = await store.listReviews(workId);
  assert.equal(reviews.length, 1, 'the original Agent review is the production recordReview caller');
  assert.equal(reviews[0]!.decision, 'needs-supplement');
  const promoted = await store.getWork(workId);
  assert.equal(promoted!.revision, 2, 'the supplement promoted the same work revision');
  const promotedClaim = (await store.listClaims(workId)).find(item => item.claimId === claim.claimId);
  assert.equal(promotedClaim!.status, 'revoked', 'the old claim lost validity with the promotion');
  assert.equal((await store.listPublications(workId, 2)).length, 0, 'without a verified GitHub binding the append defers honestly and reserves nothing');
  const native = await readFile(state.task.sessionFile, 'utf8');
  assert.ok(native.includes('external_work_read') && native.includes('external_delivery_review'), 'the native session durably records the tool path');
  assert.ok(native.includes(reviews[0]!.reviewId), 'the review fact stays reviewable in the original session');
  assert.ok(JSON.stringify(provider.requests.at(-1)?.body.messages ?? []).includes('external_publish_binding_missing'), 'the Agent receives the deferral fact, not a fake append');
  const view = await request(`${route}/external-dispatch`);
  assert.equal(view.summary.works[0]!.latestReview?.decision, 'needs-supplement', 'the business ledger shows the Agent review');
  void providerMessageText;
});
