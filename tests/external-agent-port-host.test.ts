import { readExternalProposalState } from '../src/host/ui/external-proposal-state.ts';
import type { NativeMessage } from '../src/host/ui/project-types.ts';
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
import type { GithubDispatchRequest, GithubDispatchResult } from '../src/host/external-publish.ts';
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';
import { ServiceConnectionManager } from '../src/host/service-connection-manager.ts';
import type { ServiceTool, ServiceConnection } from '../src/host/service-connection-types.ts';
import type { RemoteServiceInvoke } from '../src/host/service-connection-mcp.ts';
import { renderExternalWorkIssue } from '../src/host/external-work-issue.ts';
import { parseOptraCallWorkV2Comment } from '../src/host/external-work-v2.ts';
import type { ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const HOUR = 3_600_000;
const EXTERNAL_TOOLS = ['external_work_propose', 'external_work_read', 'external_work_publish', 'external_delivery_read', 'external_delivery_review'];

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
  const recordingPort = async (action: 'propose' | 'work-read' | 'publish' | 'delivery-read' | 'review', input: Record<string, unknown>, context: { requestId: string; sessionId: string; toolCallId: string; assertCurrent: () => void; signal: AbortSignal }) => {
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
  for (const name of EXTERNAL_TOOLS) assert.ok(!memberSnapshot.tools.includes(name), `member-pack ordinary scope must not expose ${name}`);
  const protectedScope = { id: 'pe-1', profile: 'protected' as const, cwd: f.projectDirectory, writableRoot: f.projectDirectory, readRoots: [] };
  const protectedAgent = f.create({ externalWork: f.port, protectedExecution: protectedScope });
  for (const [label, restricted] of [['protected execution', protectedAgent]] as const) {
    if (process.platform === 'darwin') {
      const snapshot = await restricted.open();
      for (const name of EXTERNAL_TOOLS) assert.ok(!snapshot.tools.includes(name), `${label} must not expose ${name}`);
    } else {
      // Linux has no approved sandbox-exec implementation. Exercise its actual
      // fail-closed path instead of bypassing protection or skipping the guard.
      await assert.rejects(restricted.open(), (error: unknown) => error instanceof Error && error.message === 'sdk_operation_failed' && (error.cause as { message?: string } | undefined)?.message === 'unsupported_protection');
      assert.equal((await f.store.listWorks(f.owner)).length, 0);
    }
  }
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

// ---------------------------------------------------------------------------
// Issue #155 v0.5 E04 端到端：真实 Pi 原 Agent ＋ 原 connector 传输夹具
// （ServiceConnectionManager.dispatchHostOperation）＋合成 Provider ＋合成 GitHub 后端，
// 证明 v2 冻结发布合同贯穿真实运行链：读模板 → 唯一发布 → 修订沿同 Issue → 夹带零出站。
// 不经 HTTP host 的 v2 授权门禁（那由 external-dispatch-v2.test.ts 覆盖），而是把已冻结的
// v2 grant/work 直接入账，专注真实 Pi＋真实 connector 链路。
// ---------------------------------------------------------------------------
const e2eSha = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const e2eIso = (ms: number) => new Date(ms).toISOString();
const E2E_REPO = 'owner/one';
const E2E_DISCLOSURE = '会员定义：连续 90 天内有购买行为的会员。';
// The e2e uses the real store clock (no injected now), so the grant window is anchored to Date.now().
const E2E_NOW = Date.now();
const E2E_VALID_FROM = e2eIso(E2E_NOW - HOUR);
const E2E_VALID_UNTIL = e2eIso(E2E_NOW + 48 * HOUR);
import { issueWriteSchema as e2eIssueWriteSchema, commentSchema as e2eCommentSchema } from './fixtures/github-issue-tools.ts';
const e2eIssueWrite: ServiceTool = { name: 'issue_write', semanticName: 'issue_write', scope: 'collaborate', action: 'collaborate', write: true, requiresConfirmation: false, inputSchema: e2eIssueWriteSchema };
const e2eAddComment: ServiceTool = { ...e2eIssueWrite, name: 'add_issue_comment', inputSchema: e2eCommentSchema };
type E2EConnectorCall = { toolName: string; arguments: Record<string, unknown> };

async function e2eConnectorFixture(t: TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-e2e-conn-'));
  const calls: E2EConnectorCall[] = [];
  const issues = new Map<number, { title: string; body: string; comments: string[] }>();
  let nextIssue = 101;
  const backend = {
    verify: async (connection: ServiceConnection) => ({ accountId: '90210', accountLabel: 'fixture-account', scopes: connection.scopes, tools: [e2eIssueWrite, e2eAddComment].filter(tool => connection.scopes.includes(tool.scope)), repositories: connection.repositories }),
    invoke: async (input: RemoteServiceInvoke) => {
      // record only the clone-safe subset; the live input carries functions/AbortSignal
      calls.push({ toolName: input.toolName, arguments: input.arguments as Record<string, unknown> });
      const args = input.arguments as Record<string, unknown>;
      if (input.toolName === 'issue_write') {
        const number = nextIssue++;
        issues.set(number, { title: String(args.title ?? ''), body: String(args.body ?? ''), comments: [] });
        return { structuredContent: { number, html_url: `https://github.com/${E2E_REPO}/issues/${number}` }, content: [{ type: 'text', text: `created issue ${number}` }] };
      }
      const number = Number(args.issue_number);
      const issue = issues.get(number);
      if (!issue) return { content: [{ type: 'text', text: 'no such issue' }], isError: true };
      issue.comments.push(String(args.body ?? ''));
      return { structuredContent: { id: String(5000 + issue.comments.length), html_url: `https://github.com/${E2E_REPO}/issues/${number}#issuecomment-${5000 + issue.comments.length}` } };
    },
    close: async () => {},
  };
  const manager = new ServiceConnectionManager({ dataRoot: path.join(root, 'conn'), invalidate: async () => {}, assertOwner: async () => {}, backend });
  await manager.init();
  const saved = await manager.save('github', { expectedRevision: 0, config: { scopes: ['read', 'collaborate'], repositories: [E2E_REPO] }, credentials: { accessToken: 'synthetic-secret-123' } });
  const verified = await manager.verify('github', saved.connection.revision);
  const binding = await manager.binding('github', { expectedConnectionRevision: verified.connection.revision, scopes: ['read', 'collaborate'], repositories: [E2E_REPO] });
  t.after(async () => { await manager.close().catch(() => {}); await rm(root, { recursive: true, force: true }); });
  return { root, manager, binding, calls, issues };
}

function e2eV2Grant(projectId: string, taskId: string): WorkGrant {
  return {
    grantId: randomUUID(), grantVersion: 1, projectId, taskId,
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: ['90210'],
    repository: { stableId: E2E_REPO, visibility: 'private' },
    assetRefs: [], enterprise: '合成企业甲',
    validFrom: E2E_VALID_FROM, validUntil: E2E_VALID_UNTIL,
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
    autoResumeAllowed: true, createdAt: E2E_VALID_FROM,
    protocol: 'optracall-work/v2', enterpriseId: 'ent-uuid-1',
    connection: { stableId: 'conn-uuid-1', accountId: '90210' },
    allowedGitHubAccounts: ['90210'],
    disclosures: [{ source: { authority: 'studio-source', id: 'metric-1', version: 'published-v1', hash: e2eSha('asset:metric-1') }, text: E2E_DISCLOSURE, sha256: e2eSha(E2E_DISCLOSURE) }],
  } as WorkGrant;
}

async function e2eAgentFixture(t: TestContext, grant: WorkGrant, work: ExternalWork) {
  const conn = await e2eConnectorFixture(t);
  const projectDirectory = path.join(conn.root, 'project'), resourceRoot = path.join(conn.root, 'resources'), dataRoot = path.join(conn.root, 'host');
  for (const dir of ['010_draw', '020_clean', '060_reports']) await mkdir(path.join(projectDirectory, dir), { recursive: true });
  await mkdir(resourceRoot, { recursive: true });
  await writeFile(path.join(resourceRoot, 'settings.json'), JSON.stringify({ retry: { enabled: false } }));
  const provider = await startToolProvider();
  const store = new ExternalWorkStore({ dataRoot });
  await store.init();
  await store.createGrantWithWork(grant, work);
  const transport = {
    dispatch: async (request: GithubDispatchRequest): Promise<GithubDispatchResult> => {
      const stored = await store.getWork(request.workId);
      if (!stored) return { outcome: 'rejected' };
      const result = await conn.manager.dispatchHostOperation(conn.binding, {
        projectId: stored.projectId, taskId: stored.taskId, workId: request.workId, revision: request.revision,
        action: request.action, repositoryId: request.repositoryId,
        ...(request.title !== undefined ? { title: request.title } : {}),
        ...(request.issueNumber !== undefined ? { issueNumber: request.issueNumber } : {}),
        body: request.body, bodyHash: request.bodyHash,
      });
      return { outcome: result.outcome, ...(result.repositoryId !== undefined ? { repositoryId: result.repositoryId } : {}), ...(result.issueNumber !== undefined ? { issueNumber: result.issueNumber } : {}), ...(result.resultId !== undefined ? { serviceRef: result.resultId } : {}) };
    },
  };
  const dispatch = new ExternalDispatch({ store, publisher: new ExternalPublisher({ store, transport }), profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>(), repositoryFact: async () => ({ visibility: 'private' }) });
  const port = createExternalAgentPort({ projectId: grant.projectId, taskId: grant.taskId, store, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {} });
  const agents: ProjectAgent[] = [];
  const baseOptions: ProjectAgentOptions = {
    projectId: grant.projectId, taskId: grant.taskId, projectDirectory, resourceRoot,
    sessionDirectory: path.join(conn.root, 'sessions'), codeRoot: process.cwd(), managementPorts: [],
    configuration: { id: 'e2e-synthetic', revision: 1, name: 'E2E fixture', provider: 'openai-compatible', api: 'openai-completions', baseUrl: provider.baseUrl, model: 'e2e-synthetic', apiKey: 'synthetic-e2e-key' },
  };
  t.after(async () => { for (const agent of agents) await agent.close(); await provider.close(); });
  return { ...conn, store, dispatch, port, provider, create: (overrides: Partial<ProjectAgentOptions> = {}) => { const agent = new ProjectAgent({ ...baseOptions, externalWork: port, ...overrides }); agents.push(agent); return agent; } };
}

test('E04 e2e: the real Pi original Agent reads the frozen template and publishes exactly one Issue through the original connector', { timeout: 90_000 }, async t => {
  const projectId = `e2e-project-${randomUUID()}`, taskId = 'e2e-task';
  const grant = e2eV2Grant(projectId, taskId);
  const work: ExternalWork = { workId: randomUUID(), projectId, taskId, revision: 1, summary: '合成外派工单标题', deliveryCriteria: '按验收条件核对并列出未核', inputs: [], grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: E2E_VALID_FROM, updatedAt: E2E_VALID_FROM };
  const f = await e2eAgentFixture(t, grant, work);
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const smuggled = `${template}\n## 额外来源（未确认）\nUNCONFIRMED_EXTRA 门店经营明细\n本地 MCP 入口：http://localhost:3000/mcp\n原库地址：/Users/someone/OptraCall/data/010_draw`;

  f.provider.setResponder(({ recentToolResults }) => {
    if (recentToolResults.length === 0) return { calls: [{ name: 'external_work_read', arguments: {} }] };
    if (recentToolResults.length === 1) {
      const payload = JSON.parse(providerMessageText(recentToolResults[0]!.content));
      const entry = payload.works.find((item: { workId: string }) => item.workId === work.workId);
      assert.equal(entry.publicationTemplate.body, template, 'the tool hands the Agent the exact frozen template');
      return { calls: [{ name: 'external_work_publish', arguments: { workId: work.workId, revision: 1, action: 'issue-create', body: smuggled } }] };
    }
    if (recentToolResults.length === 2) {
      assert.ok(providerMessageText(recentToolResults[1]!.content).includes('external_publication_disclosure_conflict'), 'the smuggled body is refused');
      return { calls: [{ name: 'external_work_publish', arguments: { workId: work.workId, revision: 1, action: 'issue-create', body: template } }] };
    }
    return { text: 'DONE' };
  });

  const agent = f.create();
  await agent.open();
  const result = await agent.start('请读取模板并发布外派工单。', 'e2e-publish-1').completion;
  assert.equal(result.outcome, 'completed');

  const writes = f.calls.filter(call => call.toolName === 'issue_write');
  assert.equal(writes.length, 1, 'exactly one Issue is created — the smuggled body never reached the connector');
  assert.equal((writes[0]!.arguments as { body: string }).body, template, 'the connector receives the byte-exact frozen template');
  assert.equal(f.issues.size, 1);
  assert.equal(f.issues.get(101)!.body, template);
  assert.ok(!JSON.stringify([...f.issues.values()]).includes('localhost'), 'no localhost MCP entry ever leaves the Host');
  assert.ok(!JSON.stringify([...f.issues.values()]).includes('UNCONFIRMED_EXTRA'), 'no unconfirmed source ever leaves the Host');
  const publications = await f.store.listPublications(work.workId);
  assert.equal(publications.length, 1, 'the refused body reserved no publication identity');
  assert.equal(publications[0]!.status, 'succeeded');
  assert.equal(publications[0]!.action, 'issue-create');
});

test('E04 e2e: a needs-supplement review sends a safe consumable control through the same Issue connector and waits for cloud confirmation', { timeout: 90_000 }, async t => {
  const projectId = `e2e-project-${randomUUID()}`, taskId = 'e2e-task';
  const grant = e2eV2Grant(projectId, taskId);
  const work: ExternalWork = { workId: randomUUID(), projectId, taskId, revision: 1, summary: '合成外派工单标题', deliveryCriteria: '按验收条件核对并列出未核', inputs: [], grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: E2E_VALID_FROM, updatedAt: E2E_VALID_FROM };
  const f = await e2eAgentFixture(t, grant, work);
  const template = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const manifestHash = e2eSha('report-bytes');
  let deliveryId = '';
  // the claim + preserved delivery the review acts on can only be seeded AFTER the Issue is published
  // (recordClaim requires a succeeded publication for the revision), so seed them inside the responder.
  f.provider.setResponder(async ({ recentToolResults }) => {
    if (recentToolResults.length === 0) return { calls: [{ name: 'external_work_publish', arguments: { workId: work.workId, revision: 1, action: 'issue-create', body: template } }] };
    if (recentToolResults.length === 1) {
      const { claim } = await f.store.recordClaim({ workId: work.workId, revision: 1, principal: '90210', leaseDeadline: e2eIso(E2E_NOW + HOUR) });
      const { delivery } = await f.store.recordPreservedDelivery({ workId: work.workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: `k-${randomUUID()}`, manifestHash, preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: e2eSha('x'), bytes: 1 }], facts: { done: ['整理完成'], notDone: [], failed: [], unknown: ['华南未核'] } });
      deliveryId = delivery.deliveryId;
      return { calls: [{ name: 'external_delivery_review', arguments: { workId: work.workId, deliveryId, decision: 'needs-supplement', reason: '华南区口径未核，需要补充。', deliveryHash: manifestHash } }] };
    }
    return { text: 'DONE' };
  });

  const agent = f.create();
  await agent.open();
  const result = await agent.start('请发布并按需补充。', 'e2e-revise-1').completion;
  assert.equal(result.outcome, 'completed');

  const writes = f.calls.filter(call => call.toolName === 'issue_write');
  const comments = f.calls.filter(call => call.toolName === 'add_issue_comment');
  assert.equal(writes.length, 1);
  assert.equal(comments.length, 1, 'the revision is one comment, not a second Issue');
  assert.equal(f.issues.size, 1, 'still exactly one Issue for the work');
  const work2 = (await f.store.getWork(work.workId))!;
  assert.equal(work2.revision, 1, 'posting intent cannot advance the revision before the cloud accepts it');
  const actualBody = (comments[0]!.arguments as { body: string }).body;
  const control = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: '90210', body: actualBody });
  assert.equal(control.action, 'supplement');
  assert.equal(control.revision, 1);
  assert.equal(control.deliveryId, deliveryId);
  assert.ok(!actualBody.includes('华南区口径未核，需要补充。'), 'a local reason is not disclosure consent');
  assert.ok(actualBody.includes(work.deliveryCriteria));
  assert.equal((comments[0]!.arguments as { issue_number: number }).issue_number, 101, 'the revision follows the same Issue');
  assert.equal(f.issues.get(101)!.body, template, 'the original Issue body is untouched');
  assert.deepEqual(f.issues.get(101)!.comments, [actualBody]);
  // old facts stay readable
  assert.equal((await f.store.listDeliveries(work.workId)).length, 1);
  assert.equal((await f.store.listReviews(work.workId)).length, 1);
});

test('PM: original Pi native persists a local proposal without authorization, publication or quota records', { timeout: 60000 }, async t => {
  const f = await runtimeFixture(t);
  const proposal = { goal: '核对当前资料', scope: '只核对字段映射', forbidden: '不修改生产', summary: '字段映射核查', deliveryCriteria: '交回准确差异和未知' };
  f.provider.setResponder(({ recentToolResults }) => recentToolResults.length ? { text: '已准备建议供用户确认，可以内部完成。' } : { calls: [{ name: 'external_work_propose', arguments: proposal }] });
  const agent = f.create({ externalWork: f.port });
  const opened = await agent.open();
  assert.ok(opened.tools.includes('external_work_propose'));
  assert.equal((await agent.start('准备外派建议，尚不授权。', 'proposal-original-turn').completion).outcome, 'completed');
  const snapshot = await agent.snapshot();
  const result = snapshot.messages.find((message: any) => message.role === 'toolResult' && message.toolName === 'external_work_propose');
  assert.ok(result);
  assert.notEqual((result as any).isError, true, JSON.stringify(result));
  const text = providerMessageText(result.content);
  const value = JSON.parse(text);
  assert.deepEqual(value.proposal, proposal);
  assert.equal(value.projectId, f.owner.projectId);
  assert.equal(value.taskId, f.owner.taskId);
  assert.equal(value.sessionId, opened.sessionId);
  assert.equal(value.requestId, 'proposal-original-turn');
  assert.deepEqual(await f.store.listWorks(), []);
  assert.deepEqual(await f.store.listGrants({ projectId: f.owner.projectId }), []);
  await agent.close();
  const native = await readFile(snapshot.sessionFile!, 'utf8');
  assert.ok(native.includes('optracall.external-work-proposal') && native.includes('proposal-original-turn'));
});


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
