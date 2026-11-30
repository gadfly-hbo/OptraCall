/**
 * v0.5 E05 真实 Host 集成：一键有界手动拉取经真实 createHost + 真实 ServiceConnectionManager +
 * 真实 RemoteServiceBackend + 合成 GitHub MCP 上游（fetch 映射到本地，绝不访问真实公网/GitHub）。
 *
 * 覆盖 AB08/AB10/AB15/AB16 与实现简报第 1–10 条的 Host 接线因果证据：
 * (a) ready 后零连接器读取（旧轮询的反面因果证据）；(b) POST 拉取成功并持久化快照；
 * (c) 同步中第二次 409；(d) 账号变化拒绝且零读取；(e) 取消保旧快照；(f) 迟到响应不覆盖新一轮。
 */
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../src/host/server.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { serializeExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import type { ExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import { platformFromState, platformConfig, PLATFORM_WRITER } from './fixtures/cloud-platform.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import type { CloudWorkState } from '../src/host/cloud-work-receiver/types.ts';
import { startToolProvider } from './fixtures/tool-provider.ts';

const sha = (v: string) => createHash('sha256').update(v, 'utf8').digest('hex');
const iso = (ms: number) => new Date(ms).toISOString();
const HOUR = 3_600_000;
const OWNER = 'synthetic-team', REPO_NAME = 'cloud-fixture', REPO = 'synthetic-team/cloud-fixture';
const ISSUE = 4242;
const TIP = 'a'.repeat(40), TREE = 'b'.repeat(40), BLOB = 'c'.repeat(40), RUN_SHA = 'd'.repeat(40);
const PUBLISHER_ID = 9001, PUBLISHER_LOGIN = 'synthetic-publisher';
const UI_PORT = 4183;
const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };

// 五个只读工具的官方参数形状 schema（dispatchHostRead 构造的 args 必须通过 typebox Check）。
const toolDefs = [
  { name: 'issue_read', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, issue_number: { type: 'integer' }, method: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo', 'issue_number', 'method'], additionalProperties: false } },
  { name: 'get_file_contents', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, path: { type: 'string' }, ref: { type: 'string' } }, required: ['owner', 'repo', 'path', 'ref'], additionalProperties: false } },
  { name: 'list_branches', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo'], additionalProperties: false } },
  { name: 'get_commit', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, sha: { type: 'string' } }, required: ['owner', 'repo', 'sha'], additionalProperties: false } },
  { name: 'get_workflow_run', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, run_id: { type: 'integer' } }, required: ['owner', 'repo', 'run_id'], additionalProperties: false } },
];

type CloudState = {
  issueBody: string; stateJson: string; comments: unknown[]; tip: string; tree: string; blob: string; runSha: string;
  reads: number; hold: boolean; holdGate: { promise: Promise<void>; resolve: () => void } | null; holdEntered: { resolve: () => void; promise: Promise<void> } | null;
};

async function startCloudHost(t: TestContext, label: string) {
  const root = await mkdtemp(path.join(os.tmpdir(), `optracall-e05-host-${label}-`));
  const dataRoot = path.join(root, 'host'), projectsRoot = path.join(root, 'projects');
  const pat = `synthetic-e05-${randomUUID()}`;
  const originalFetch = globalThis.fetch;
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });

  const register0 = makeRegister('placeholder');
  const state: CloudState = {
    issueBody: serializeExternalWorkV2Register(register0),
    stateJson: JSON.stringify(initialCloudWorkState(register0, ISSUE, REPO, sha('reg'))),
    comments: [], tip: TIP, tree: TREE, blob: BLOB, runSha: RUN_SHA,
    reads: 0, hold: false, holdGate: null, holdEntered: null,
  };

  type Rpc = { id?: string | number; method?: string; params?: Record<string, any> };
  const server = createServer(async (request, response) => {
    try {
      const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const text = Buffer.concat(chunks).toString('utf8'); const rpc: Rpc = text ? JSON.parse(text) : {};
      const endpoint = String(request.headers['x-original-url']);
      const json = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
      const result = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'synthetic-e05-session' }).end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: value }));
      if (endpoint.startsWith(`https://api.github.com/repos/${REPO}/`)) {
        state.reads++;
        const platform = platformFromState({ stateJson: state.stateJson, tip: state.tip, files: {} });
        const fact = platform.response(endpoint);
        if (fact) { if (fact.format === 'json') json(fact.value); else response.writeHead(200, { 'content-type': 'text/plain' }).end(fact.value); return; }
        response.writeHead(404).end('synthetic evidence missing'); return;
      }
      if (endpoint === 'https://api.github.com/user') { json({ id: PUBLISHER_ID, login: PUBLISHER_LOGIN }); return; }
      if (endpoint === `https://api.github.com/repos/${OWNER}/${REPO_NAME}`) { json({ full_name: REPO }); return; }
      if (request.method === 'DELETE') { response.writeHead(204).end(); return; }
      if (rpc.method === 'initialize') { result({ protocolVersion: '2025-11-25', serverInfo: { name: 'synthetic-e05-github', version: '1' }, capabilities: { tools: {} } }); return; }
      if (rpc.method === 'server/discover') { result({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'synthetic-e05-github', version: '1' } } }); return; }
      if (rpc.method?.startsWith('notifications/')) { response.writeHead(202).end(); return; }
      if (rpc.method === 'tools/list') { result({ tools: toolDefs }); return; }
      if (rpc.method === 'tools/call') {
        state.reads += 1;
        const params = rpc.params!; const name = params.name as string; const args = params.arguments as Record<string, unknown>;
        const ok = (payload: unknown) => { if (response.writableEnded || response.destroyed) return; result({ content: [{ type: 'text', text: 'synthetic' }], structuredContent: payload }); };
        if (name === 'issue_read' && args.method === 'get') {
          // 可选门控：让这一轮拉取停在连接器读取中，用于并发/取消/迟到测试。
          if (state.hold && state.holdGate) { const entered = state.holdEntered; state.holdEntered = null; entered?.resolve(); await state.holdGate.promise; }
          ok({ number: ISSUE, body: state.issueBody, user: { id: PUBLISHER_ID, login: PUBLISHER_LOGIN }, state: 'open' }); return;
        }
        if (name === 'issue_read' && args.method === 'get_comments') { ok(Number(args.page) > 1 ? [] : state.comments); return; }
        if (name === 'list_branches') { ok({ branches: [{ name: 'optracall-work-state', commit: { sha: state.tip } }] }); return; }
        if (name === 'get_commit') { ok({ sha: args.sha, commit: { message: 'optracall-work seq=0 request=register', tree: { sha: state.tree } }, parents: [] }); return; }
        if (name === 'get_file_contents') { ok({ sha: state.blob, encoding: 'base64', content: Buffer.from(state.stateJson, 'utf8').toString('base64') }); return; }
        if (name === 'get_workflow_run') { ok({ id: Number(args.run_id), event: 'issue_comment', run_attempt: 1, path: '.github/workflows/optracall-work-receiver.yml', head_sha: state.runSha, actor: { id: PUBLISHER_ID } }); return; }
        response.writeHead(400).end('unexpected tool'); return;
      }
      response.writeHead(400).end('unexpected request');
    } catch { if (!response.headersSent) response.writeHead(500); response.end('synthetic upstream error'); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const upstream = server.address(); assert(upstream && typeof upstream === 'object');
  const allowed = new Set(['https://api.githubcopilot.com/mcp/', 'https://api.github.com/user', `https://api.github.com/repos/${OWNER}/${REPO_NAME}`]);
  const mapper = t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return originalFetch(input, init);
    if (allowed.has(url.href) || url.origin === 'https://api.github.com' && url.pathname.startsWith(`/repos/${REPO}/`)) {
      const headers = new Headers(init?.headers); headers.set('x-original-url', url.href);
      return originalFetch(`http://127.0.0.1:${upstream.port}/upstream`, { ...init, headers });
    }
    throw new Error(`unexpected external request: ${url.href}`);
  });
  const logger = t.mock.method(console, 'error', () => {});

  const host = createHost({ cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-e05', dataRoot, projectsRoot });
  t.after(async () => {
    state.holdGate?.resolve();
    try { await host.close(); } finally {
      server.closeAllConnections(); await new Promise<void>(res => server.close(() => res()));
      mapper.mock.restore(); logger.mock.restore(); await rm(root, { recursive: true, force: true });
    }
  });
  await host.ready;
  await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(0, '127.0.0.1', resolve); });
  const port = (host.server.address() as { port: number }).port;
  const request = async (route: string, method = 'GET', body?: unknown, expectStatus: number | null = 200, signal?: AbortSignal) => {
    const response = await originalFetch(`http://127.0.0.1:${port}${route}`, { method, headers: { 'content-type': 'application/json', 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), ...(signal ? { signal } : {}) });
    const text = await response.clone().text();
    if (expectStatus !== null && response.status !== expectStatus) throw new Error(`${method} ${route} expected ${expectStatus}, got ${response.status}: ${text}`);
    return { status: response.status, json: async () => JSON.parse(text) as any, text: async () => text };
  };

  // 连接 GitHub（PAT，无 OAuth 流程）并绑定到一个新任务。
  await request('/api/configuration', 'PUT', { name: '合成 E05 模型', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-e05', apiKey: 'synthetic-e05-key' });
  const saved = await request('/api/service-connections/github', 'PUT', { expectedRevision: 0, config: { scopes: ['read'], repositories: [REPO] }, credentials: { accessToken: pat } });
  const verified = await request('/api/service-connections/github/verify', 'POST', { expectedRevision: (await saved.json()).connection.revision });
  const { project } = await (await request('/api/projects', 'POST', { name: `E05 ${label}` }, 201)).json();
  const { task } = await (await request(`/api/projects/${project.id}/tasks`, 'POST', { name: '原任务' }, 201)).json();
  await request(`/api/projects/${project.id}/tasks/${task.id}/service-connections/github`, 'PUT', { enabled: true, scopes: ['read'], expectedConnectionRevision: (await verified.json()).connection.revision });

  const ledger = new ExternalWorkStore({ dataRoot });
  await ledger.init();
  const route = `/api/projects/${project.id}/tasks/${task.id}`;
  return { host, request, ledger, state, projectId: project.id as string, taskId: task.id as string, route, dataRoot };
}

function makeRegister(workId: string): ExternalWorkV2Register {
  const now = Date.now();
  return {
    protocol: 'optracall-work/v2', action: 'register', workId, revision: 1, projectId: 'p', taskId: 't', repository: REPO,
    publisherAccountId: String(PUBLISHER_ID), allowedGitHubAccounts: [String(PUBLISHER_ID)],
    goal: '合成目标', scope: '仅合成范围', forbidden: '不得改生产', criteria: '合成验收',
    disclosures: [], validFrom: iso(now - HOUR), validUntil: iso(now + 100 * HOUR), resourcePolicy: { maxWorks: 1, windowHours: 24 },
  };
}

/** Seed a v2 grant+work+anchor whose bodyHash matches state.issueBody, and point the upstream at this work's register/state. */
async function seedWork(f: Awaited<ReturnType<typeof startCloudHost>>, workId: string, options: { accountId?: string | number; mutateState?: (s: CloudWorkState) => void; comments?: unknown[] } = {}): Promise<string> {
  const register = makeRegister(workId);
  const body = serializeExternalWorkV2Register(register);
  const cloudState = initialCloudWorkState(register, ISSUE, REPO, sha(JSON.stringify(register)));
  options.mutateState?.(cloudState);
  f.state.issueBody = body;
  f.state.stateJson = JSON.stringify(cloudState);
  f.state.comments = options.comments ?? [];
  const accountId = String(options.accountId ?? PUBLISHER_ID);
  const now = Date.now();
  const disclosureText = '仅这段合成摘录获准外发。';
  await f.ledger.createGrantWithWork({
    grantId: `grant-${workId}`, grantVersion: 1, projectId: f.projectId, taskId: f.taskId,
    goal: '合成目标', scope: '仅合成范围', forbidden: '不得改生产', allowedExecutors: [accountId],
    repository: { stableId: REPO, visibility: 'private' }, assetRefs: [], enterprise: '合成企业',
    validFrom: iso(now - HOUR), validUntil: iso(now + 100 * HOUR), resourcePolicy: { maxWorks: 4, windowHours: 24 }, autoResumeAllowed: false,
    protocol: 'optracall-work/v2', enterpriseId: 'enterprise-1', connection: { stableId: 'connection-1', accountId },
    allowedGitHubAccounts: [accountId], disclosures: [{ source: { authority: 'enterprise', id: 'm1', version: 'v1', hash: sha('src') }, text: disclosureText, sha256: sha(disclosureText) }],
    createdAt: iso(now),
  }, { workId, projectId: f.projectId, taskId: f.taskId, revision: 1, summary: '合成外派', deliveryCriteria: '合成验收', inputs: [], grantId: `grant-${workId}`, grantVersion: 1, status: 'authorized', createdAt: iso(now), updatedAt: iso(now) });
  const anchor = await f.ledger.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha(body) });
  await f.ledger.transitionPublication(anchor.operationId, 'submitted');
  await f.ledger.transitionPublication(anchor.operationId, 'succeeded', { resultRef: { repositoryId: REPO, issueId: String(ISSUE) } });
  return body;
}

test('E05 host (a): zero connector reads after ready/page-open/timer — the old default polling is gone', { timeout: 90_000 }, async t => {
  const f = await startCloudHost(t, 'zero-poll');
  const workId = randomUUID();
  await seedWork(f, workId);
  const readsAfterSeed = f.state.reads;
  // 打开页面（GET 摘要）+ 等待一个远超旧轮询间隔的窗口：绝不发起任何连接器读取。
  await f.request(`${f.route}/external-dispatch`);
  await new Promise(r => setTimeout(r, 2_500));
  await f.request(`${f.route}/external-dispatch`);
  await new Promise(r => setTimeout(r, 1_000));
  assert.equal(f.state.reads, readsAfterSeed, 'no background polling reads the connector after ready/page-open/timer');
  // 一次显式点击才真正读取（因果正例）。
  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded', JSON.stringify(out.pull));
  assert.ok(f.state.reads > readsAfterSeed, 'the explicit one-click pull really reads the connector');
  assert.equal(out.pull.snapshot.proofStatus, 'unproven', 'product default receiver config is null → unproven');
  const record = await f.ledger.getCloudPull(workId);
  assert.ok(record?.lastSuccess, 'the snapshot is persisted');
  assert.equal(record!.lastSuccess!.cloudStateCommit, TIP);
});

test('E05 host (b): a successful POST pull persists the cloud snapshot projection', { timeout: 90_000 }, async t => {
  const f = await startCloudHost(t, 'success');
  const workId = randomUUID();
  await seedWork(f, workId, {
    mutateState: s => {
      s.seq = 1; s.phase = 'delivered';
      s.deliveries.push({ deliveryId: 'dl-1', revision: 1, claimId: 'cl-1', epoch: 1, principal: String(PUBLISHER_ID), requestId: 'rq-1', requestHash: 'f'.repeat(64), commentTextSha256: '1'.repeat(64), acceptedAt: iso(Date.now()), commentCreatedAt: iso(Date.now()), inputCommentId: 200, files: [{ repo: REPO, commit: TIP, path: 'report.md', bytes: 10, sha256: '2'.repeat(64), mediaType: 'text/markdown' }] });
      s.receipts.push({ requestId: 'rq-1', requestHash: 'f'.repeat(64), action: 'deliver', principal: String(PUBLISHER_ID), outcome: 'accepted', seq: 1, deliveryId: 'dl-1', acceptedAt: iso(Date.now()), commentCreatedAt: iso(Date.now()), inputCommentId: 200 });
    },
  });
  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded');
  const snap = out.pull.snapshot;
  assert.equal(snap.workId, workId);
  assert.equal(snap.deliveries.length, 1);
  assert.equal(snap.deliveries[0].late, false);
  assert.equal(snap.deliveries[0].files[0].logicalPath, 'report.md');
  // the cloud delivery is projected into the snapshot only; the local preserved-delivery ledger stays empty (E06 owns byte preservation)
  assert.equal((await f.ledger.listDeliveries(workId)).length, 0);
  // GET read-only view reflects the persisted snapshot
  const view = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`)).json();
  assert.equal(view.pull.lastSuccess.cloudStateCommit, TIP);
  assert.equal(view.pull.lastAttempt.status, 'succeeded');
});

test('E05 host (c): a second pull while one is in flight is refused 409 sync_in_progress', { timeout: 90_000 }, async t => {
  const f = await startCloudHost(t, 'overlap');
  const workId = randomUUID();
  await seedWork(f, workId);
  f.state.hold = true; f.state.holdGate = deferred<void>(); f.state.holdEntered = deferred<void>();
  const first = f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {}, null);
  await f.state.holdEntered.promise; // first pull is now held inside the connector read
  const second = await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {}, 409);
  assert.equal((await second.json()).code, 'sync_in_progress');
  // release the held read; the first round completes normally
  f.state.holdGate.resolve(); f.state.hold = false;
  const firstBody = await (await first).json();
  assert.ok(['succeeded', 'failed', 'cancelled'].includes(firstBody.pull.status));
});

test('E05 host (d): an account change (grant account ≠ binding account) is refused with zero connector reads', { timeout: 90_000 }, async t => {
  const f = await startCloudHost(t, 'account');
  const workId = randomUUID();
  await seedWork(f, workId, { accountId: 777 }); // grant frozen to a different account than the bound 9001
  const readsBefore = f.state.reads;
  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'failed');
  assert.equal(out.pull.reason, 'account_changed');
  assert.equal(f.state.reads, readsBefore, 'an account mismatch is refused before any connector read');
  assert.equal((await f.ledger.getCloudPull(workId))?.lastSuccess, undefined);
});

test('E05 host (e): cancelling an in-flight pull keeps the previous lastSuccess and records lastAttempt=cancelled', { timeout: 90_000 }, async t => {
  const f = await startCloudHost(t, 'cancel');
  const workId = randomUUID();
  await seedWork(f, workId);
  // first a successful pull to establish lastSuccess
  const first = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(first.pull.status, 'succeeded');
  const savedRound = first.pull.snapshot.roundId;
  // second pull held at the connector, then the client disconnects (abort)
  f.state.hold = true; f.state.holdGate = deferred<void>(); f.state.holdEntered = deferred<void>();
  const ac = new AbortController();
  const second = f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {}, null, ac.signal);
  await f.state.holdEntered.promise;
  ac.abort();
  await second.catch(() => {}); // the client-side fetch rejects/aborts
  await new Promise(r => setTimeout(r, 600)); // let the round observe the abort and record the cancelled attempt
  f.state.holdGate.resolve(); f.state.hold = false;
  const record = await f.ledger.getCloudPull(workId);
  assert.equal(record!.lastSuccess!.roundId, savedRound, 'the cancelled round never overwrites the previous success snapshot');
  assert.equal(record!.lastAttempt.status, 'cancelled', 'the cancelled round records lastAttempt=cancelled');
});

test('E05 host (f): a superseded (late) round never overwrites the newer round snapshot', { timeout: 90_000 }, async t => {
  const f = await startCloudHost(t, 'late');
  const workId = randomUUID();
  await seedWork(f, workId);
  // round A held at the connector
  f.state.hold = true; f.state.holdGate = deferred<void>(); f.state.holdEntered = deferred<void>();
  const acA = new AbortController();
  // The client-side fetch rejects the moment the signal aborts: attach the catch in the same
  // tick (as in (e)) so the intentional abort is never an unhandled rejection of the test run.
  const roundA = f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {}, null, acA.signal).catch(() => null);
  await f.state.holdEntered.promise;
  // cancel A so a new round may take over, release A's stuck connector read, then run round B to completion
  acA.abort();
  await new Promise(r => setTimeout(r, 200));
  f.state.holdGate.resolve(); f.state.hold = false;
  await roundA;
  const roundB = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(roundB.pull.status, 'succeeded');
  const bRound = roundB.pull.snapshot.roundId;
  // even after B, no stale A write may appear; the persisted snapshot is exactly B's
  const record = await f.ledger.getCloudPull(workId);
  assert.equal(record!.lastSuccess!.roundId, bRound, 'the late round-A response never overwrites round-B');
});
