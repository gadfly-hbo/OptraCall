import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { fetch as undiciFetch, Agent } from 'undici';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createHost } from '../src/host/server.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { resumeRequestId } from '../src/host/external-resume.ts';
import { startToolProvider, providerMessageText } from './fixtures/tool-provider.ts';
import type { ExternalMcpClientRegistration } from '../src/host/external-mcp/types.ts';
import type { InboxReadTransport } from '../src/host/external-inbox.ts';

// R-W3（Issue #155 返工）：收件器、交付事件、实时续接与生命周期装配进产品。
// 真实产品入口：createHost（与 scripts/host-entry 同一装配函数）＋真实 Pi＋合成
// Provider＋真实受保护 MCP 客户端（R-W2 bootstrap）。合成账号/仓库/交付内容，
// 不访问真实公网或 GitHub。覆盖 spec §5 收件、§9 自动续接/停止/恢复与 AB12/AB13/AB14。

const execFileAsync = promisify(execFile);
const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const UI_PORT = 4183;
const MANAGEMENT_TOKEN = 'synthetic-rw3-management-token';
const SIGNING_KEY = 'synthetic-rw3-signing-key';
const VERIFIER = 'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr3';
const EXECUTOR = 'rw3-executor-a';
const PROVIDER_KEY = 'synthetic-rw3-provider-key';
const clients: ExternalMcpClientRegistration[] = [{ clientId: EXECUTOR, redirectUris: ['https://exec-rw3.example.invalid/cb'], scopes: ['mcp'] }];
const insecureDispatcher = new Agent({ connect: { rejectUnauthorized: false } });
const insecureFetch = ((url: string | URL, init?: RequestInit) => undiciFetch(url, { ...init, dispatcher: insecureDispatcher } as never)) as unknown as typeof fetch;

let tlsMaterial: { key: string; cert: string };
test.before(async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'optracall-rw3-tls-'));
  await execFileAsync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-keyout', path.join(directory, 'key.pem'), '-out', path.join(directory, 'cert.pem'),
    '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost']);
  tlsMaterial = { key: await readFile(path.join(directory, 'key.pem'), 'utf8'), cert: await readFile(path.join(directory, 'cert.pem'), 'utf8') };
  await rm(directory, { recursive: true, force: true }).catch(() => {});
});

async function mintToken(origin: string, clientId: string): Promise<string> {
  const challenge = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(VERIFIER))).toString('base64url');
  const client = clients.find(item => item.clientId === clientId)!;
  const url = new URL(`${origin}/authorize`);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', client.redirectUris[0]!);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  const pending = await (await undiciFetch(url, { dispatcher: insecureDispatcher })).json() as { pending_id: string };
  const approve = await undiciFetch(`${origin}/approve`, { method: 'POST', dispatcher: insecureDispatcher, headers: { 'content-type': 'application/json', 'x-optracall-management-token': MANAGEMENT_TOKEN }, body: JSON.stringify({ pendingId: pending.pending_id, operatorId: 'synthetic-operator' }) });
  assert.equal(approve.status, 200);
  const { code } = await approve.json() as { code: string };
  const tokenResponse = await undiciFetch(`${origin}/token`, { method: 'POST', dispatcher: insecureDispatcher, headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: VERIFIER, redirect_uri: client.redirectUris[0]!, resource: `${origin}/mcp` }).toString() });
  assert.equal(tokenResponse.status, 200);
  const { access_token } = await tokenResponse.json() as { access_token: string };
  return access_token;
}
async function connectMcp(origin: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { requestInit: { headers: { authorization: `Bearer ${await mintToken(origin, EXECUTOR)}` } }, fetch: insecureFetch });
  const client = new Client({ name: 'synthetic-rw3-client', version: '1.0.0' });
  await client.connect(transport);
  return client;
}
async function expectOk(client: Client, tool: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const call = await client.callTool({ name: tool, arguments: args });
  assert.equal(call.isError, undefined, `${tool} must succeed, got: ${JSON.stringify(call.structuredContent ?? call.content)}`);
  return call.structuredContent as Record<string, unknown>;
}

type HostFixture = {
  host: ReturnType<typeof createHost>; dataRoot: string; projectsRoot: string; projectId: string; taskId: string;
  request: (route: string, method?: string, body?: unknown, expectStatus?: number | null) => Promise<{ status: number; json: () => Promise<any>; text: () => Promise<string> }>;
  mcpOrigin: string | undefined; ledger: ExternalWorkStore;
  close: () => Promise<void>;
};
type FixtureOptions = { mcp?: boolean; inboxTransport?: InboxReadTransport; inboxPollMs?: number; probe?: { search(request: { repositoryId: string; bodyHash: string }): Promise<unknown[]> }; stagingCleanupIntervalMs?: number; providerBaseUrl: string };

async function startRw3Host(t: TestContext, options: FixtureOptions, label: string): Promise<HostFixture> {
  const root = await mkdtemp(path.join(os.tmpdir(), `optracall-rw3-${label}-`));
  const dataRoot = path.join(root, 'host'), projectsRoot = path.join(root, 'projects');
  await mkdir(path.join(dataRoot, 'pi'), { recursive: true });
  await writeFile(path.join(dataRoot, 'pi/settings.json'), JSON.stringify({ retry: { enabled: false } }));
  const host = createHost({
    cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-rw3-wiring', dataRoot, projectsRoot,
    ...(options.mcp === false ? {} : { externalMcp: { tls: tlsMaterial, signingKey: SIGNING_KEY, managementApprovalToken: MANAGEMENT_TOKEN, clients, port: 0 } }),
    ...(options.inboxTransport ? { externalInbox: { transport: options.inboxTransport, pollIntervalMs: options.inboxPollMs ?? 1_000 } } : {}),
    ...(options.probe ? { externalPublicationProbe: options.probe as never } : {}),
    ...(options.stagingCleanupIntervalMs !== undefined ? { externalMaintenance: { stagingCleanupIntervalMs: options.stagingCleanupIntervalMs } } : {}),
  });
  let closed = false;
  const close = async () => { if (!closed) { closed = true; await host.close(); } };
  t.after(async () => { await close().catch(() => {}); await rm(root, { recursive: true, force: true }).catch(() => {}); });
  await host.ready;
  await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(0, '127.0.0.1', resolve); });
  const port = (host.server.address() as { port: number }).port;
  const request = async (route: string, method = 'GET', body?: unknown, expectStatus: number | null = 200) => {
    const response = await fetch(`http://127.0.0.1:${port}${route}`, { method, headers: { 'content-type': 'application/json', 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const text = await response.clone().text();
    if (expectStatus !== null && response.status !== expectStatus) throw new Error(`${method} ${route} expected ${expectStatus}, got ${response.status}: ${text}`);
    void text;
    return { status: response.status, json: async () => JSON.parse(text), text: async () => text };
  };
  const ledger = new ExternalWorkStore({ dataRoot });
  await ledger.init();
  let mcpOrigin: string | undefined;
  if (host.externalMcp) mcpOrigin = (await host.externalMcp.ready).origin;
  return { host, dataRoot, projectsRoot, projectId: '', taskId: '', request, mcpOrigin, ledger, close };
}

async function createTask(f: HostFixture, providerBaseUrl: string, projectName: string): Promise<void> {
  await f.request('/api/configuration', 'PUT', { name: '合成续接模型', provider: 'openai-compatible', baseUrl: providerBaseUrl, model: 'synthetic-rw3', apiKey: PROVIDER_KEY });
  const projectBody = await (await f.request('/api/projects', 'POST', { name: projectName }, 201)).json();
  const taskBody = await (await f.request(`/api/projects/${projectBody.project.id}/tasks`, 'POST', { name: '原任务' }, 201)).json();
  f.projectId = projectBody.project.id; f.taskId = taskBody.task.id;
}

async function seedGrantWork(ledger: ExternalWorkStore, owner: { projectId: string; taskId: string }, options: { repositoryId: string; issueId?: string; autoResume?: boolean }): Promise<{ grantId: string; workId: string }> {
  const grantId = randomUUID(), workId = randomUUID();
  const now = Date.now();
  await ledger.createGrantWithWork({
    grantId, grantVersion: 1, projectId: owner.projectId, taskId: owner.taskId,
    goal: '核对已保全外部交付', scope: '按原验收条件核验', forbidden: '', allowedExecutors: [EXECUTOR],
    repository: { stableId: options.repositoryId, visibility: 'private' }, assetRefs: [], enterprise: 'ent-rw3',
    validFrom: iso(now - HOUR), validUntil: iso(now + 24 * HOUR),
    resourcePolicy: { maxWorks: 4, windowHours: 24 }, autoResumeAllowed: options.autoResume !== false, createdAt: iso(now),
  }, { workId, projectId: owner.projectId, taskId: owner.taskId, revision: 1, summary: '整理季度差异表', deliveryCriteria: '覆盖全部范围并列出未核事项', inputs: [], grantId, grantVersion: 1, status: 'authorized', createdAt: iso(now), updatedAt: iso(now) });
  if (options.issueId) {
    const attempt = await ledger.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha(`issue-${workId}`) });
    await ledger.transitionPublication(attempt.operationId, 'submitted');
    await ledger.transitionPublication(attempt.operationId, 'succeeded', { resultRef: { repositoryId: options.repositoryId, issueId: options.issueId } });
  }
  return { grantId, workId };
}

/** Real MCP claim → chunked upload → commit for one small preserved delivery. Returns the facts. */
async function claimAndCommitDelivery(client: Client, workId: string): Promise<{ claimId: string; epoch: number; deliveryId: string; manifestHash: string; committed: Record<string, unknown> }> {
  const claim = await expectOk(client, 'work.claim', { workId });
  const claimId = String(claim.claimId), epoch = Number(claim.epoch);
  const bytes = Buffer.from('rw3-preserved-delivery-bytes', 'utf8');
  const fileName = 'diff-table.csv';
  const began = await expectOk(client, 'delivery.begin', { workId, claimId, epoch, fileName, totalBytes: bytes.length, sha256: sha(bytes) });
  const uploadId = String(began.uploadId);
  await expectOk(client, 'delivery.upload-chunk', { workId, claimId, epoch, uploadId, offset: 0, sha256: sha(bytes), bytesBase64: bytes.toString('base64') });
  const committed = await expectOk(client, 'delivery.commit', { workId, revision: 1, claimId, epoch, idempotencyKey: randomUUID(),
    manifest: { files: [{ path: fileName, sha256: sha(bytes), bytes: bytes.length, uploadId }] },
    facts: { done: ['差异表已列出'], notDone: [], failed: [], unknown: [] } });
  assert.equal(committed.preservation, 'preserved');
  return { claimId, epoch, deliveryId: String(committed.deliveryId), manifestHash: String(committed.manifestHash), committed };
}

/** A synthetic Provider that makes the original Agent review the resume turn's exact delivery. */
function reviewResponder(provider: Awaited<ReturnType<typeof startToolProvider>>) {
  provider.setResponder(({ messages, recentToolResults }) => {
    const lastUser = [...messages].reverse().find(message => message.role === 'user');
    const text = providerMessageText(lastUser?.content);
    if (recentToolResults.length) return { text: '交付已按原标准核验。' };
    const line = text.split('\n').find(entry => entry.startsWith('{') && entry.includes('external-delivery-ref'));
    if (line) {
      try {
        const ref = JSON.parse(line) as Record<string, string | number>;
        if (ref.kind === 'external-delivery-ref') {
          return { calls: [{ name: 'external_delivery_review', arguments: { workId: String(ref.workId), deliveryId: String(ref.deliveryId), decision: 'accepted', reason: '按验收条件核对保全文件，满足；未核事项如实保留。', deliveryHash: String(ref.deliveryHash) } }] };
        }
      } catch { /* not a resume reference */ }
    }
    return { text: '已按原任务继续。' };
  });
}

async function waitFor(predicate: () => Promise<boolean> | boolean, timeoutMs = 20_000, message: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await predicate()) return;
    if (Date.now() > deadline) throw new Error(`timed out: ${message}`);
    await delay(50);
  }
}

test('R-W3 AB13: delivery.commit records a delivery-bound InboxEvent, resumes the live original task without restart, the Agent reviews through the original tool and markSettled settles the receipt (restart never re-resumes)', { timeout: 120_000 }, async t => {
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });
  reviewResponder(provider);
  const f = await startRw3Host(t, { providerBaseUrl: provider.baseUrl }, 'commit-resume');
  await createTask(f, provider.baseUrl, 'R-W3 运行中续接宿主');
  const client = await connectMcp(f.mcpOrigin!);
  const { workId } = await seedGrantWork(f.ledger, { projectId: f.projectId, taskId: f.taskId }, { repositoryId: 'synthetic-repo/rw3-commit', issueId: '55' });
  const beforeRequests = provider.requests.length;

  const { deliveryId, manifestHash } = await claimAndCommitDelivery(client, workId);

  // 收件事实：commit 保全成功后写入的 InboxEvent 必须绑定准确 workId/deliveryId。
  await waitFor(async () => (await f.ledger.listInboxEvents(f.projectId, f.taskId)).some(event => event.deliveryId === deliveryId && event.workId === workId), 10_000,
    'delivery.commit must record an InboxEvent bound to the exact workId and deliveryId');
  const commitEvents = await f.ledger.listInboxEvents(f.projectId, f.taskId);
  const boundEvent = commitEvents.find(event => event.deliveryId === deliveryId)!;
  assert.equal(boundEvent.projectId, f.projectId);
  assert.equal(boundEvent.taskId, f.taskId);
  assert.ok(commitEvents.some(event => event.eventKey.includes(deliveryId)), 'the commit inbox event uses a delivery-scoped dedupe key');

  // 运行中自动续接：不重启、不等扫描，同一原 Task 发起 userText:false 的新 turn。
  const expectedRequestId = resumeRequestId(workId, 1, deliveryId);
  await waitFor(async () => {
    const state = await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}`);
    const body = await state.json();
    const run = body.task?.lastRun;
    return run?.id === expectedRequestId && run.status !== 'running';
  }, 40_000, 'the live host must auto-resume the original task on the preserved delivery without a restart');
  const state = (await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}`)).json;
  const taskState = await state();
  assert.equal(taskState.task.lastRun?.status, 'completed', 'the resume turn completes against the synthetic provider');
  const sessionLines = (await readFile(taskState.task.sessionFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const started = sessionLines.find(entry => entry.customType === 'optracall.run' && entry.data?.requestId === expectedRequestId && (entry.data.phase === 'started' || entry.data.phase === undefined));
  assert.ok(started, 'the resume turn ran on the same original native session');
  assert.equal(started.data.providedContext?.userQuoteEligible, false, 'the resumed delivery turn never gains user-quote eligibility');
  assert.equal(started.data.providedContext?.external?.deliveryId, deliveryId, 'the resume identity carries the exact delivery');
  assert.ok(provider.requests.length > beforeRequests, 'the resume turn really reached the provider');

  // 原 Agent 经 R-W1 工具核验：reviews>0 来自真实 recordReview（工具调用），非直接 store 写入。
  const reviews = await f.ledger.listReviews(workId);
  assert.equal(reviews.length, 1, 'the original Agent recorded exactly one review decision');
  assert.equal(reviews[0]!.deliveryId, deliveryId);
  assert.equal(reviews[0]!.decision, 'accepted');
  assert.equal(reviews[0]!.deliveryHash, manifestHash);

  // markSettled 接线：原 run 终态后 accepted 收据归一 settled。
  const receipts = await f.ledger.listResumeReceipts(f.projectId, f.taskId);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0]!.requestId, expectedRequestId);
  assert.equal(receipts[0]!.status, 'settled', 'the settled run must normalize the accepted resume receipt');

  // 重启恢复：settled 收据不重复续接；不新起 provider 请求、不换 requestId。
  await f.close();
  const requestsAfterRun = provider.requests.length;
  const host2 = createHost({ cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-rw3-wiring', dataRoot: f.dataRoot, projectsRoot: f.projectsRoot, externalMcp: { tls: tlsMaterial, signingKey: SIGNING_KEY, managementApprovalToken: MANAGEMENT_TOKEN, clients, port: 0 } });
  t.after(async () => { await host2.close().catch(() => {}); });
  await host2.ready;
  await new Promise<void>((resolve, reject) => { host2.server.once('error', reject); host2.server.listen(0, '127.0.0.1', resolve); });
  const port2 = (host2.server.address() as { port: number }).port;
  const request2 = async (route: string, method = 'GET', body?: unknown) => {
    const response = await fetch(`http://127.0.0.1:${port2}${route}`, { method, headers: { 'content-type': 'application/json', 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, json: async () => JSON.parse(await response.clone().text()) as any };
  };
  await delay(4_000); // the startup scanAll runs; a settled receipt must not re-dispatch.
  const ledger2 = new ExternalWorkStore({ dataRoot: f.dataRoot });
  await ledger2.init();
  const receiptsAfterRestart = await ledger2.listResumeReceipts(f.projectId, f.taskId);
  assert.equal(receiptsAfterRestart.length, 1, 'restart never creates a second receipt for the settled delivery');
  assert.equal(receiptsAfterRestart[0]!.status, 'settled');
  assert.equal(receiptsAfterRestart[0]!.requestId, expectedRequestId, 'restart never swaps the requestId');
  assert.equal(provider.requests.length, requestsAfterRun, 'restart never re-runs the model for a settled delivery');
  const after = await request2(`/api/projects/${f.projectId}/tasks/${f.taskId}`);
  assert.equal((await after.json()).task.lastRun?.id, expectedRequestId);
  await host2.close();
});

test('R-W3 AB14: a preserved delivery stays pending while paused; the resume-resume route triggers resumeDue and resumes on the idle task', { timeout: 90_000 }, async t => {
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });
  provider.setResponder(() => ({ text: '已按原任务核验，未发现新缺口。' }));
  const f = await startRw3Host(t, { providerBaseUrl: provider.baseUrl }, 'pause-resume');
  await createTask(f, provider.baseUrl, 'R-W3 暂停恢复宿主');
  await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch/pause-resume`, 'POST', { reason: 'manual-pause' });
  const client = await connectMcp(f.mcpOrigin!);
  const { workId } = await seedGrantWork(f.ledger, { projectId: f.projectId, taskId: f.taskId }, { repositoryId: 'synthetic-repo/rw3-pause', issueId: '77' });
  const { deliveryId } = await claimAndCommitDelivery(client, workId);

  // 已保全交付在暂停期保持待处理：无收据、无 turn。
  await delay(2_500);
  assert.equal((await f.ledger.listResumeReceipts(f.projectId, f.taskId)).length, 0, 'a paused task never auto-resumes');
  const pausedState = await (await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}`)).json();
  assert.equal(pausedState.task.lastRun, undefined, 'no model turn was started while paused');

  // 显式恢复路由：不只清暂停 — 必须触发 resumeDue，空闲即续接。
  const resumed = await (await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch/resume-resume`, 'POST', {})).json();
  assert.equal(resumed.pause, null, 'the explicit resume clears the pause');
  assert.ok(resumed.resume && resumed.resume.dispatched === 1, `the resume-resume route must trigger resumeDue and report its outcome, got: ${JSON.stringify(resumed)}`);
  await waitFor(async () => {
    const receipts = await f.ledger.listResumeReceipts(f.projectId, f.taskId);
    return receipts.length === 1 && receipts[0]!.deliveryId === deliveryId;
  }, 20_000, 'the resume-resume route dispatches the pending preserved delivery');
  await waitFor(async () => {
    const receipts = await f.ledger.listResumeReceipts(f.projectId, f.taskId);
    return receipts[0]?.status === 'settled';
  }, 40_000, 'after the resumed run settles, the receipt is settled (markSettled wiring)');
});

test('R-W3 AB12/spec §5: the ExternalInbox is assembled, polls authorized works, binds deliveries through the ledger cross-check, dedupes, stops pulling on cancel and never reads after host.close', { timeout: 90_000 }, async t => {
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });
  provider.setResponder(() => ({ text: '已核对收件续接的交付引用。' }));
  let reads = 0;
  const transport: InboxReadTransport = {
    async read() { reads += 1; return { events: [{ eventKey: 'rw3-inbox-evt-1', issueNumber: 55 }] }; },
  };
  const f = await startRw3Host(t, { providerBaseUrl: provider.baseUrl, inboxTransport: transport, inboxPollMs: 1_000 }, 'inbox-poll');
  await createTask(f, provider.baseUrl, 'R-W3 收件轮询宿主');
  // 获准仓库/Issue 经产品入口 authorize 落入收件集合（授权后即时订阅）。
  const authorize = await (await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch/authorize`, 'POST', {
    goal: '核对四店会员口径并交回差异表', scope: '按原验收条件核验交付', forbidden: '不改生产',
    summary: '核查四店会员字段映射与重复记录', deliveryCriteria: '差异表＋检查说明＋准确资产引用＋未完成项',
    allowedExecutors: [EXECUTOR], repository: { stableId: 'synthetic-repo/rw3-inbox', visibility: 'private' },
    assetRefs: [], enterprise: 'ent-rw3', validFrom: iso(Date.now() - HOUR), validUntil: iso(Date.now() + 24 * HOUR),
    autoResumeAllowed: true,
  }, 201)).json();
  const workId = authorize.work.workId as string;
  // 获准 Issue 事实：发布锚点落在 issue 55（轮询绑定的关联核对依据）。领取须先有 succeeded 发布。
  const publication = await f.ledger.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha('issue-body-rw3-inbox') });
  await f.ledger.transitionPublication(publication.operationId, 'submitted');
  await f.ledger.transitionPublication(publication.operationId, 'succeeded', { resultRef: { repositoryId: 'synthetic-repo/rw3-inbox', issueId: '55' } });
  // 已保全交付经原链路落入台账（无 commit 事件）：受限轮询必须经工作/交付关联核对补上准确绑定。
  const { claim } = await f.ledger.recordClaim({ workId, revision: 1, principal: EXECUTOR, leaseDeadline: iso(Date.now() + HOUR) });
  const { delivery } = await f.ledger.recordPreservedDelivery({ workId, revision: 1, claimId: claim.claimId, epoch: claim.epoch, idempotencyKey: `rw3-${randomUUID()}`, manifestHash: sha('rw3-manifest'), preservation: 'preserved', storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: sha('rw3-bytes'), bytes: 9 }], facts: { done: ['完成'], notDone: [], failed: [], unknown: [] } });

  // 产品装配证明：轮询确有发生，收件事件带准确 deliveryId（非仅 issueNumber）。
  await waitFor(async () => (await f.ledger.listInboxEvents(f.projectId, f.taskId)).some(event => event.deliveryId === delivery.deliveryId), 15_000,
    'the assembled inbox must poll, cross-check the work/delivery association and record the bound event');
  assert.ok(reads >= 1, 'the production host really starts the bounded polling loop');
  // 去重：后续轮次同一 eventKey 不再新增事实。
  const eventsAfterFirst = (await f.ledger.listInboxEvents(f.projectId, f.taskId)).filter(event => event.deliveryId === delivery.deliveryId).length;
  await delay(2_500);
  const eventsLater = (await f.ledger.listInboxEvents(f.projectId, f.taskId)).filter(event => event.deliveryId === delivery.deliveryId).length;
  assert.equal(eventsLater, eventsAfterFirst, 'a repeated transport event is deduped and never duplicated');
  // 收件驱动的自动续接（notifyEvent 生产调用者之一）。
  await waitFor(async () => (await f.ledger.listResumeReceipts(f.projectId, f.taskId)).some(receipt => receipt.deliveryId === delivery.deliveryId), 30_000,
    'the recorded bound inbox event must notify the resume coordinator');

  // 失权停拉：取消该 work 后订阅撤销，不再读取。
  const summaryBefore = await (await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch`)).json();
  assert.ok(summaryBefore.inbox, 'the dispatch summary must report the assembled inbox diagnostics');
  assert.ok(summaryBefore.inbox.active >= 1);
  const readsBeforeCancel = reads;
  await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch/works/${workId}/cancel`, 'POST', { reason: 'owner cancelled' });
  await waitFor(async () => {
    const summary = await (await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch`)).json();
    return summary.inbox.revoked >= 1;
  }, 10_000, 'cancelling the work revokes its inbox subscription');
  const readsAtRevoke = reads;
  await delay(2_500);
  assert.equal(reads, readsAtRevoke, 'a revoked (lost-authorization) subscription is never polled again');
  void readsBeforeCancel;

  // 关闭生命周期：host.close 后不再有读取。
  await f.close();
  const readsAfterClose = reads;
  await delay(2_500);
  assert.equal(reads, readsAfterClose, 'host.close must stop the inbox polling loop');
});

test('R-W3: the 24h staging cleanup runs from the product lifecycle and only removes expired incomplete sessions', { timeout: 90_000 }, async t => {
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });
  const f = await startRw3Host(t, { providerBaseUrl: provider.baseUrl, stagingCleanupIntervalMs: 1_000 }, 'staging-cleanup');
  await createTask(f, provider.baseUrl, 'R-W3 分片清理宿主');
  const client = await connectMcp(f.mcpOrigin!);
  const { workId } = await seedGrantWork(f.ledger, { projectId: f.projectId, taskId: f.taskId }, { repositoryId: 'synthetic-repo/rw3-staging', issueId: '88' });
  const claim = await expectOk(client, 'work.claim', { workId });
  const claimId = String(claim.claimId), epoch = Number(claim.epoch);
  const bytes = Buffer.from('rw3-incomplete-upload', 'utf8');
  const aged = await expectOk(client, 'delivery.begin', { workId, claimId, epoch, fileName: 'aged.csv', totalBytes: bytes.length, sha256: sha(bytes) });
  const fresh = await expectOk(client, 'delivery.begin', { workId, claimId, epoch, fileName: 'fresh.csv', totalBytes: bytes.length, sha256: sha(bytes) });
  const staging = path.join(f.dataRoot, 'external-delivery', 'staging');
  const agedDir = path.join(staging, String(aged.uploadId)), freshDir = path.join(staging, String(fresh.uploadId));
  const metaPath = path.join(agedDir, 'meta.json');
  const meta = JSON.parse(await readFile(metaPath, 'utf8')) as Record<string, unknown>;
  meta.createdAt = iso(Date.now() - 25 * HOUR); // 24h+：过期未完成会话。
  await writeFile(metaPath, JSON.stringify(meta));
  await waitFor(async () => !(await readFile(metaPath).then(() => true, () => false)), 15_000,
    'the periodic product cleanup must delete the expired incomplete staging session');
  await readFile(path.join(freshDir, 'meta.json'), 'utf8'); // 未完成但未过期：不得清理。
  const deliveries = await f.ledger.listDeliveries(workId);
  assert.equal(deliveries.length, 0, 'cleanup never fabricates or removes ledger deliveries');
});

test('R-W3 spec §5: the reconcile product entry settles a submitted publication only through the read-only probe, keeps UNKNOWN otherwise and never crosses the owner', { timeout: 60_000 }, async t => {
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });
  const repositoryId = 'synthetic-repo/rw3-reconcile';
  const bodyHash = sha('rw3-issue-body');
  let probeCalls: { repositoryId: string; bodyHash: string }[] = [];
  const probe = { search: async (request: { repositoryId: string; bodyHash: string }) => { probeCalls.push(request); return [{ repositoryId, bodyHash, author: 'synthetic-owner', issueId: '321' }]; } };
  const f = await startRw3Host(t, { providerBaseUrl: provider.baseUrl, probe, mcp: false }, 'reconcile');
  await createTask(f, provider.baseUrl, 'R-W3 核对入口宿主');
  const { workId } = await seedGrantWork(f.ledger, { projectId: f.projectId, taskId: f.taskId }, { repositoryId });
  const stuck = await f.ledger.recordPublication({ workId, revision: 1, action: 'issue-comment', bodyHash });
  await f.ledger.transitionPublication(stuck.operationId, 'submitted');
  await f.ledger.transitionPublication(stuck.operationId, 'unknown', { expectedStatus: 'submitted' });

  const result = await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch/works/${workId}/reconcile`, 'POST', { operationId: stuck.operationId, author: 'synthetic-owner' });
  assert.equal(result.status, 200, `the reconcile entry must exist: ${await result.text()}`);
  const body = await result.json();
  assert.equal(body.publication.status, 'succeeded', 'an accurate single probe match settles the UNKNOWN attempt');
  assert.equal(body.publication.issueId, '321');
  assert.deepEqual(probeCalls, [{ repositoryId, bodyHash }], 'reconciliation only performs read-only probes');
  const stored = await f.ledger.getPublication(stuck.operationId);
  assert.equal(stored!.status, 'succeeded');

  // 查不到仍待核：第二个 attempt 无匹配证据时不得改动。
  probeCalls = [];
  const second = await f.ledger.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha('rw3-other-body') });
  await f.ledger.transitionPublication(second.operationId, 'submitted');
  await f.ledger.transitionPublication(second.operationId, 'unknown', { expectedStatus: 'submitted' });
  const probeNoMatchHost = f; // probe 固定只返回第一条 bodyHash 的证据 → 无准确匹配。
  const noMatch = await probeNoMatchHost.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch/works/${workId}/reconcile`, 'POST', { operationId: second.operationId, author: 'synthetic-owner' });
  assert.equal(noMatch.status, 200);
  assert.equal((await noMatch.json()).publication.status, 'unknown', 'no accurate match keeps the attempt uncertain, never re-dispatching');

  // 跨 owner：别的 Task URL 不能核对不属于自己的 publication。
  const other = await f.request(`/api/projects/${f.projectId}/tasks/${f.taskId}/external-dispatch/works/${randomUUID()}/reconcile`, 'POST', { operationId: stuck.operationId, author: 'synthetic-owner' }, null);
  assert.equal(other.status, 404, 'an unknown work id never reaches another owner publication');
});
