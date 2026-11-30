/**
 * v0.5 E08 Host 级（Issue #155，spec §5 L78、§7 L135/L149，AB12/AB14/AB15/AB17/AB20）：
 * 手动拉取新交付后接原 owner/native 通知；拉取与独立模型运行分开；autoResumeAllowed true/false
 * 与手动单次核验；busy/暂停；providedContext 非用户事实；原 Agent 读正文后接受/补充/不接受并用
 * 原工具保存；Case/目标/资产权威不串改。
 *
 * 真实入口：真实 createHost（与 scripts/host-entry 同一装配函数）＋真实 ProjectAgent worker＋
 * 合成 Provider；拉取路径经真实 ServiceConnectionManager＋合成 GitHub MCP 上游（fetch 映射到
 * 本地回环，绝不访问真实公网/GitHub/真实模型）。
 *
 * 覆盖（对应实现简报行为合同编号）：
 * (1) autoResume=false：拉取登记收件事实、零模型运行、零后台定时器；手动单次核验成功启动一次，
 *     再次点击 skipped 不双跑，grant.autoResumeAllowed 不被改变；续接身份/providedContext 携带
 *     云端 commit/seq 与 GitHub 锚点，userQuoteEligible=false，真实正文进入原 Agent 工具结果。
 *     正文首块 → bodyOffset 续块 → logicalPath 文件块全部经**注册工具** external_delivery_read 读取：
 *     该工具 schema 曾只放行 deliveryId（E06 遗留缺口，续读被 SDK 校验拒绝），由主会话在 E08 修复。
 * (2) 暂停＋autoResume=true：拉取后通知被 paused 拦截（零模型运行）；resume-resume 恢复后可核验。
 * (3) busy＋autoResume=true：拉取后通知被 busy 拦截；空闲后也没有任何自发的模型运行（无等待空闲
 *     的定时器、无后台重新拉取）；手动核验成功启动一次。
 * (4) needs-supplement / rejected 两种决定经原工具真实保存；外派授权已到期时手动核验期间 publish
 *     仍被 external_grant_not_valid 拒绝（不复活新外派动作）；核验不创建新 work/grant/claim；
 *     Case/目标/资产 Store 前后快照一致（权威不串改）。
 */
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createHost } from '../src/host/server.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { resumeRequestId } from '../src/host/external-resume.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment, serializeExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import type { ExternalWorkV2File, ExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import { platformFromState, platformConfig, PLATFORM_WRITER } from './fixtures/cloud-platform.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import { cloudStatePath } from '../src/host/cloud-work-receiver/cas.ts';
import { startToolProvider, providerMessageText } from './fixtures/tool-provider.ts';

const sha = (v: string | Buffer) => createHash('sha256').update(v).digest('hex');
const iso = (ms: number) => new Date(ms).toISOString();
const HOUR = 3_600_000;
const OWNER = 'synthetic-team', REPO_NAME = 'cloud-fixture', REPO = 'synthetic-team/cloud-fixture';
const ISSUE = 4242;
const TIP = 'a'.repeat(40), TREE = 'b'.repeat(40), BLOB = 'c'.repeat(40), RUN_SHA = 'd'.repeat(40), FILE_COMMIT = 'e'.repeat(40);
/** The register commit (seq 0) the delivered tip (seq 1) descends from: a delivery can never sit at seq 0. */
const INIT_COMMIT = '9'.repeat(40);
const PUBLISHER_ID = 9001, PUBLISHER_LOGIN = 'synthetic-publisher', EXECUTOR_ID = 4242;
const WF_PATH = '.github/workflows/optracall-work-receiver.yml';
const UI_PORT = 4193;

async function waitFor(predicate: () => Promise<boolean> | boolean, timeoutMs: number, message: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await predicate()) return;
    if (Date.now() > deadline) throw new Error(`timed out: ${message}`);
    await delay(50);
  }
}

// ---------------------------------------------------------------------------
// 夹具 A：真实 createHost ＋ 合成 GitHub MCP 上游（与 E06 host 夹具同构），走真实一键拉取路径。
// ---------------------------------------------------------------------------

const toolDefs = [
  { name: 'issue_read', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, issue_number: { type: 'integer' }, method: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo', 'issue_number', 'method'], additionalProperties: false } },
  { name: 'get_file_contents', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, path: { type: 'string' }, ref: { type: 'string' } }, required: ['owner', 'repo', 'path', 'ref'], additionalProperties: false } },
  { name: 'list_branches', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo'], additionalProperties: false } },
  { name: 'get_commit', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, sha: { type: 'string' } }, required: ['owner', 'repo', 'sha'], additionalProperties: false } },
  { name: 'get_workflow_run', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, run_id: { type: 'integer' } }, required: ['owner', 'repo', 'run_id'], additionalProperties: false } },
];

type CloudState = {
  issueBody: string; stateJson: string; comments: unknown[]; deliveryFiles: Record<string, Buffer>;
  tip: string; tree: string; blob: string; runSha: string; reads: number;
};

type CloudHostFixture = {
  host: ReturnType<typeof createHost>; request: (route: string, method?: string, body?: unknown, expectStatus?: number | null) => Promise<{ status: number; json: () => Promise<any>; text: () => Promise<string> }>;
  ledger: ExternalWorkStore; state: CloudState; dataRoot: string; projectId: string; taskId: string; route: string;
  provider: Awaited<ReturnType<typeof startToolProvider>>;
};

async function startCloudHost(t: TestContext, label: string): Promise<CloudHostFixture> {
  const root = await mkdtemp(path.join(os.tmpdir(), `optracall-e08-host-${label}-`));
  const dataRoot = path.join(root, 'host'), projectsRoot = path.join(root, 'projects');
  const pat = `synthetic-e08-${randomUUID()}`;
  const originalFetch = globalThis.fetch;
  const provider = await startToolProvider();

  const register0 = makeRegister('placeholder');
  const state: CloudState = {
    issueBody: serializeExternalWorkV2Register(register0),
    stateJson: JSON.stringify(initialCloudWorkState(register0, ISSUE, REPO, sha('reg'))),
    comments: [], deliveryFiles: {}, tip: TIP, tree: TREE, blob: BLOB, runSha: RUN_SHA, reads: 0,
  };
  const statePath = cloudStatePath(ISSUE);

  type Rpc = { id?: string | number; method?: string; params?: Record<string, any> };
  const server = createServer(async (request, response) => {
    try {
      const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const text = Buffer.concat(chunks).toString('utf8'); const rpc: Rpc = text ? JSON.parse(text) : {};
      const endpoint = String(request.headers['x-original-url']);
      const json = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
      const result = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'synthetic-e08-session' }).end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: value }));
      if (endpoint.startsWith(`https://api.github.com/repos/${REPO}/`)) {
        state.reads++;
        const platform = platformFromState({ stateJson: state.stateJson, tip: state.tip, files: 'deliveryFiles' in state ? state.deliveryFiles : {} });
        const fact = platform.response(endpoint);
        if (fact) { if (fact.format === 'json') json(fact.value); else response.writeHead(200, { 'content-type': 'text/plain' }).end(fact.value); return; }
        response.writeHead(404).end('synthetic evidence missing'); return;
      }
      if (endpoint === 'https://api.github.com/user') { json({ id: PUBLISHER_ID, login: PUBLISHER_LOGIN }); return; }
      if (endpoint === `https://api.github.com/repos/${OWNER}/${REPO_NAME}`) { json({ full_name: REPO }); return; }
      if (request.method === 'DELETE') { response.writeHead(204).end(); return; }
      if (rpc.method === 'initialize') { result({ protocolVersion: '2025-11-25', serverInfo: { name: 'synthetic-e08-github', version: '1' }, capabilities: { tools: {} } }); return; }
      if (rpc.method === 'server/discover') { result({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'synthetic-e08-github', version: '1' } } }); return; }
      if (rpc.method?.startsWith('notifications/')) { response.writeHead(202).end(); return; }
      if (rpc.method === 'tools/list') { result({ tools: toolDefs }); return; }
      if (rpc.method === 'tools/call') {
        state.reads += 1;
        const params = rpc.params!; const name = params.name as string; const args = params.arguments as Record<string, unknown>;
        const ok = (payload: unknown) => { if (response.writableEnded || response.destroyed) return; result({ content: [{ type: 'text', text: 'synthetic' }], structuredContent: payload }); };
        if (name === 'issue_read' && args.method === 'get') { ok({ number: ISSUE, body: state.issueBody, user: { id: PUBLISHER_ID, login: PUBLISHER_LOGIN }, state: 'open' }); return; }
        if (name === 'issue_read' && args.method === 'get_comments') { ok(Number(args.page) > 1 ? [] : state.comments); return; }
        if (name === 'list_branches') { ok({ branches: [{ name: 'optracall-work-state', commit: { sha: state.tip } }] }); return; }
        if (name === 'get_commit') {
          if (args.sha === state.tip) { ok({ sha: state.tip, commit: { message: 'optracall-work seq=1 request=rq-dl-1', tree: { sha: state.tree } }, parents: [{ sha: INIT_COMMIT }] }); return; }
          if (args.sha === INIT_COMMIT) { ok({ sha: INIT_COMMIT, commit: { message: 'optracall-work seq=0 request=register', tree: { sha: state.tree } }, parents: [] }); return; }
          response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, error: { code: -32000, message: 'not found' } })); return;
        }
        if (name === 'get_file_contents') {
          const p = String(args.path);
          if (p === statePath) { ok({ sha: state.blob, encoding: 'base64', content: Buffer.from(state.stateJson, 'utf8').toString('base64') }); return; }
          const file = state.deliveryFiles[p];
          if (file) { ok({ sha: 'f'.repeat(40), encoding: 'base64', content: file.toString('base64') }); return; }
          response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, error: { code: -32000, message: 'not found' } })); return;
        }
        if (name === 'get_workflow_run') { ok({ id: Number(args.run_id), event: 'issue_comment', run_attempt: 1, path: WF_PATH, head_sha: state.runSha, actor: { id: PUBLISHER_ID } }); return; }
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

  const host = createHost({
    cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-e08', dataRoot, projectsRoot,
    externalCloudReceiverConfig: async () => platformConfig(REPO),
  });
  t.after(async () => {
    try { await host.close(); } finally {
      server.closeAllConnections(); await new Promise<void>(res => server.close(() => res()));
      mapper.mock.restore(); logger.mock.restore();
      await provider.close().catch(() => {});
      await rm(root, { recursive: true, force: true });
    }
  });
  await host.ready;
  await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(0, '127.0.0.1', resolve); });
  const port = (host.server.address() as { port: number }).port;
  const request = async (route: string, method = 'GET', body?: unknown, expectStatus: number | null = 200) => {
    const response = await originalFetch(`http://127.0.0.1:${port}${route}`, { method, headers: { 'content-type': 'application/json', 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const text = await response.clone().text();
    if (expectStatus !== null && response.status !== expectStatus) throw new Error(`${method} ${route} expected ${expectStatus}, got ${response.status}: ${text}`);
    return { status: response.status, json: async () => JSON.parse(text) as any, text: async () => text };
  };

  await request('/api/configuration', 'PUT', { name: '合成 E08 模型', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-e08', apiKey: 'synthetic-e08-key' });
  const saved = await request('/api/service-connections/github', 'PUT', { expectedRevision: 0, config: { scopes: ['read'], repositories: [REPO] }, credentials: { accessToken: pat } });
  const verified = await request('/api/service-connections/github/verify', 'POST', { expectedRevision: (await saved.json()).connection.revision });
  const { project } = await (await request('/api/projects', 'POST', { name: `E08 ${label}` }, 201)).json();
  const { task } = await (await request(`/api/projects/${project.id}/tasks`, 'POST', { name: '原任务' }, 201)).json();
  await request(`/api/projects/${project.id}/tasks/${task.id}/service-connections/github`, 'PUT', { enabled: true, scopes: ['read'], expectedConnectionRevision: (await verified.json()).connection.revision });

  const ledger = new ExternalWorkStore({ dataRoot });
  await ledger.init();
  const route = `/api/projects/${project.id}/tasks/${task.id}`;
  return { host, request, ledger, state, dataRoot, projectId: project.id as string, taskId: task.id as string, route, provider };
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

function ackComment(id: number): Record<string, unknown> {
  const payload = { protocol: 'optracall-work/v2-ack', requestId: 'rq-dl-1', seq: 1, stateCommit: TIP, outcome: 'accepted', workId: 'w', revision: 1, deliveryId: 'dl-1' };
  return { id, body: `OptraCall 云端接单器回执：\n\n\`\`\`optracall-work/v2-ack\n${JSON.stringify(payload)}\n\`\`\`\n`, user: { id: PUBLISHER_ID, login: `writer-${PUBLISHER_ID}` }, created_at: iso(Date.now()), updated_at: iso(Date.now()) };
}

function makeDeliverComment(opts: { workId: string; deliveryId: string; commentId: number; commentText: string; files: ExternalWorkV2File[]; acceptedAt: string }) {
  const block: Record<string, unknown> = { protocol: 'optracall-work/v2', action: 'deliver', workId: opts.workId, revision: 1, requestId: `rq-${opts.deliveryId}`, claimId: 'cl-1', epoch: 1, deliveryId: opts.deliveryId, facts: { done: ['整理完成'], notDone: [], failed: [], unknown: [] } };
  if (opts.files.length) block.files = opts.files;
  const body = `${opts.commentText}\n\n\`\`\`optracall-work/v2\n${JSON.stringify(block)}\n\`\`\``;
  const parsed = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: EXECUTOR_ID, body });
  const comment = { id: opts.commentId, body, user: { id: EXECUTOR_ID, login: 'synthetic-executor' }, created_at: opts.acceptedAt, updated_at: opts.acceptedAt };
  return { comment, requestHash: externalWorkV2RequestHash(parsed), commentTextSha256: parsed.commentTextSha256 };
}

/** Seed a v2 grant+work+anchor publication, plus a verified cloud state carrying one delivery of `report.md`. */
async function seedDeliveredWork(f: CloudHostFixture, opts: { workId: string; fileContent: Buffer; commentText: string; autoResume?: boolean }) {
  const workId = opts.workId;
  const register = makeRegister(workId);
  const body = serializeExternalWorkV2Register(register);
  const acceptedAt = iso(Date.now());
  const file: ExternalWorkV2File = { repo: REPO, commit: FILE_COMMIT, path: 'report.md', bytes: opts.fileContent.length, sha256: sha(opts.fileContent), mediaType: 'text/markdown' };
  const deliver = makeDeliverComment({ workId, deliveryId: 'dl-1', commentId: 300, commentText: opts.commentText, files: [file], acceptedAt });
  const cloudState = initialCloudWorkState(register, ISSUE, REPO, sha(JSON.stringify(register)));
  cloudState.seq = 1; cloudState.phase = 'delivered';
  cloudState.lastWriter = { runId: '55', eventId: 'issue_comment:1', workflowPath: WF_PATH, reviewedCodeSha: RUN_SHA, writerId: PLATFORM_WRITER, parentCommit: INIT_COMMIT, acceptedAt };
  cloudState.deliveries.push({ deliveryId: 'dl-1', revision: 1, claimId: 'cl-1', epoch: 1, principal: String(EXECUTOR_ID), requestId: 'rq-dl-1', requestHash: deliver.requestHash, facts: { done: ['整理完成'], notDone: [], failed: [], unknown: [] }, files: [file], commentTextSha256: deliver.commentTextSha256, acceptedAt, commentCreatedAt: acceptedAt, inputCommentId: 300 });
  cloudState.receipts.push({ requestId: 'rq-dl-1', requestHash: deliver.requestHash, action: 'deliver', principal: String(EXECUTOR_ID), outcome: 'accepted', seq: 1, deliveryId: 'dl-1', acceptedAt, commentCreatedAt: acceptedAt, inputCommentId: 300 });
  f.state.issueBody = body;
  f.state.stateJson = JSON.stringify(cloudState);
  f.state.comments = [ackComment(7001), deliver.comment];
  f.state.deliveryFiles['report.md'] = opts.fileContent;
  const now = Date.now();
  await f.ledger.createGrantWithWork({
    grantId: `grant-${workId}`, grantVersion: 1, projectId: f.projectId, taskId: f.taskId,
    goal: '合成目标', scope: '仅合成范围', forbidden: '不得改生产', allowedExecutors: [String(PUBLISHER_ID)],
    repository: { stableId: REPO, visibility: 'private' }, assetRefs: [], enterprise: '合成企业',
    validFrom: iso(now - HOUR), validUntil: iso(now + 100 * HOUR), resourcePolicy: { maxWorks: 4, windowHours: 24 }, autoResumeAllowed: opts.autoResume === true,
    protocol: 'optracall-work/v2', enterpriseId: 'enterprise-1', connection: { stableId: 'connection-1', accountId: String(PUBLISHER_ID) },
    allowedGitHubAccounts: [String(PUBLISHER_ID)], disclosures: [], createdAt: iso(now),
  }, { workId, projectId: f.projectId, taskId: f.taskId, revision: 1, summary: '合成外派', deliveryCriteria: '合成验收', inputs: [], grantId: `grant-${workId}`, grantVersion: 1, status: 'authorized', createdAt: iso(now), updatedAt: iso(now) });
  const anchor = await f.ledger.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha(body) });
  await f.ledger.transitionPublication(anchor.operationId, 'submitted');
  await f.ledger.transitionPublication(anchor.operationId, 'succeeded', { resultRef: { repositoryId: REPO, issueId: String(ISSUE) } });
}

/** Wait until the run with this requestId settles; assert it completed. Returns the final task state. */
async function waitForRun(f: CloudHostFixture | ResumeHostFixture, requestId: string, timeoutMs = 60_000): Promise<any> {
  await waitFor(async () => {
    const state = await (await f.request(f.route)).json();
    const run = state.task?.lastRun;
    return run?.id === requestId && run.status !== 'running';
  }, timeoutMs, `run ${requestId} settles`);
  const state = await (await f.request(f.route)).json();
  assert.equal(state.task.lastRun?.status, 'completed', `the resume run must complete, got: ${JSON.stringify(state.task.lastRun)}; provider errors: ${JSON.stringify(f.provider.errors.slice(0, 3))}`);
  return state;
}

/** The optracall.run 'started' session entry carrying providedContext for one requestId. */
async function runProvidedContext(f: CloudHostFixture | ResumeHostFixture, sessionFile: string, requestId: string): Promise<Record<string, any>> {
  const lines = (await readFile(sessionFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const started = lines.find(entry => entry.customType === 'optracall.run' && entry.data?.requestId === requestId && (entry.data.phase === 'started' || entry.data.phase === undefined));
  assert.ok(started, `the native session keeps the optracall.run started entry for ${requestId}`);
  return started.data.providedContext as Record<string, any>;
}

// ---------------------------------------------------------------------------
// 夹具 B：轻量真实 createHost（无云端上游），直接以台账事实预置已保全云端交付＋收件事件。
// ---------------------------------------------------------------------------

type ResumeHostFixture = {
  host: ReturnType<typeof createHost>; request: (route: string, method?: string, body?: unknown, expectStatus?: number | null) => Promise<{ status: number; json: () => Promise<any>; text: () => Promise<string> }>;
  ledger: ExternalWorkStore; dataRoot: string; projectId: string; taskId: string; route: string;
  provider: Awaited<ReturnType<typeof startToolProvider>>;
};

async function startResumeHost(t: TestContext, label: string): Promise<ResumeHostFixture> {
  const root = await mkdtemp(path.join(os.tmpdir(), `optracall-e08-${label}-`));
  const dataRoot = path.join(root, 'host'), projectsRoot = path.join(root, 'projects');
  await mkdir(path.join(dataRoot, 'pi'), { recursive: true });
  await writeFile(path.join(dataRoot, 'pi/settings.json'), JSON.stringify({ retry: { enabled: false } }));
  const provider = await startToolProvider();
  const host = createHost({ cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-e08-verdicts', dataRoot, projectsRoot });
  t.after(async () => { await host.close().catch(() => {}); await provider.close().catch(() => {}); await rm(root, { recursive: true, force: true }).catch(() => {}); });
  await host.ready;
  await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(0, '127.0.0.1', resolve); });
  const port = (host.server.address() as { port: number }).port;
  const request = async (route: string, method = 'GET', body?: unknown, expectStatus: number | null = 200) => {
    const response = await fetch(`http://127.0.0.1:${port}${route}`, { method, headers: { 'content-type': 'application/json', 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const text = await response.clone().text();
    if (expectStatus !== null && response.status !== expectStatus) throw new Error(`${method} ${route} expected ${expectStatus}, got ${response.status}: ${text}`);
    return { status: response.status, json: async () => JSON.parse(text) as any, text: async () => text };
  };
  await request('/api/configuration', 'PUT', { name: '合成 E08 核验模型', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-e08', apiKey: 'synthetic-e08-key' });
  const { project } = await (await request('/api/projects', 'POST', { name: `E08 ${label}` }, 201)).json();
  const { task } = await (await request(`/api/projects/${project.id}/tasks`, 'POST', { name: '原任务' }, 201)).json();
  const ledger = new ExternalWorkStore({ dataRoot });
  await ledger.init();
  return { host, request, ledger, dataRoot, projectId: project.id as string, taskId: task.id as string, route: `/api/projects/${project.id}/tasks/${task.id}`, provider };
}

/** Seed grant+work+anchor plus a preserved cloud delivery (real bytes on the Host path) and its inbox event. */
async function seedReviewable(f: ResumeHostFixture, opts: { validUntil?: number } = {}) {
  const workId = randomUUID();
  const deliveryId = `dl-${workId.slice(0, 8)}`;
  const grantId = randomUUID();
  const now = Date.now();
  const validUntil = opts.validUntil ?? now + 24 * HOUR;
  await f.ledger.createGrantWithWork({
    grantId, grantVersion: 1, projectId: f.projectId, taskId: f.taskId,
    goal: '核对已保全交付', scope: '按原验收条件核验', forbidden: '不改生产', allowedExecutors: [String(PUBLISHER_ID)],
    repository: { stableId: REPO, visibility: 'private' }, assetRefs: [], enterprise: '合成企业',
    validFrom: iso(now - 3 * HOUR), validUntil: iso(validUntil),
    resourcePolicy: { maxWorks: 4, windowHours: 24 }, autoResumeAllowed: false, createdAt: iso(now - 3 * HOUR),
    protocol: 'optracall-work/v2', enterpriseId: 'enterprise-1', connection: { stableId: 'connection-1', accountId: String(PUBLISHER_ID) },
    allowedGitHubAccounts: [String(PUBLISHER_ID)], disclosures: [],
  }, { workId, projectId: f.projectId, taskId: f.taskId, revision: 1, summary: '整理季度差异表', deliveryCriteria: '覆盖四区并列出未核', inputs: [], grantId, grantVersion: 1, status: 'authorized', createdAt: iso(now - 3 * HOUR), updatedAt: iso(now - 3 * HOUR) });
  const anchor = await f.ledger.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha(`issue-${workId}`) });
  await f.ledger.transitionPublication(anchor.operationId, 'submitted');
  await f.ledger.transitionPublication(anchor.operationId, 'succeeded', { resultRef: { repositoryId: REPO, issueId: String(ISSUE) } });
  const bodyText = '交付说明：差异表已列出，华南区口径未核。';
  const fileContent = Buffer.from('member,store_a,store_b\nalice,1001,1002\n', 'utf8');
  const manifestHash = sha(`manifest-${workId}`);
  const acceptedAt = iso(now - 2 * HOUR);
  const { delivery } = await f.ledger.recordDelivery({
    deliveryId, workId, revision: 1, claimId: `cl-${workId.slice(0, 8)}`, idempotencyKey: `rq-${deliveryId}`,
    manifestHash, preservation: 'preserved',
    storage: [{ logicalPath: 'diff-table.csv', relativePath: `${workId}/${deliveryId}/diff-table.csv`, sha256: sha(fileContent), bytes: fileContent.length, mediaType: 'text/csv' }],
    facts: { done: ['差异表已列出'], notDone: [], failed: [], unknown: ['华南未核'] },
    late: false, createdAt: acceptedAt, pulledAt: iso(now),
    body: { commentId: 300, text: bodyText, sha256: sha(bodyText) },
    cloud: { stateCommit: FILE_COMMIT, seq: 5, acceptedAt, commentCreatedAt: acceptedAt, inputCommentId: 300 },
  });
  await mkdir(path.join(f.dataRoot, 'external-delivery', workId, deliveryId), { recursive: true });
  await writeFile(path.join(f.dataRoot, 'external-delivery', workId, deliveryId, 'diff-table.csv'), fileContent);
  await f.ledger.recordInboxEvent({ eventKey: `cloud-delivery:${workId}:${deliveryId}`, projectId: f.projectId, taskId: f.taskId, workId, deliveryId });
  return { workId, deliveryId, manifestHash, bodyText, fileContent, validUntil, cloud: delivery.cloud! };
}

/** Case/目标/资产权威快照：核验运行前后必须逐字节一致（外部接受/不接受绝不改写内部权威）。 */
async function authoritySnapshot(f: ResumeHostFixture) {
  const files: Record<string, string> = {};
  const walk = async (dir: string, prefix: string) => {
    const entries: Dirent[] = await readdir(dir, { withFileTypes: true }).catch(() => [] as Dirent[]);
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, `${prefix}${entry.name}/`);
      else files[`${prefix}${entry.name}`] = sha(await readFile(full));
    }
  };
  await walk(path.join(f.dataRoot, 'strategy-goals'), 'strategy-goals/');
  await walk(path.join(f.dataRoot, 'metric-assets'), 'metric-assets/');
  for (const name of ['decision-cases.sqlite3', 'decision-cases-store.json']) {
    files[name] = sha(await readFile(path.join(f.dataRoot, name)).catch(() => Buffer.from('absent')));
  }
  const state = await (await f.request(f.route)).json();
  const works = await f.ledger.listWorks({});
  const grants = await f.ledger.listGrants({});
  const claims = (await Promise.all(works.map(work => f.ledger.listClaims(work.workId)))).flat();
  return {
    files,
    task: { name: state.task.name, assignment: state.task.assignment ?? null, archivedAt: state.task.archivedAt ?? null, configurationId: state.task.configuration?.id ?? null },
    project: { name: state.project?.name ?? null, goalOrigin: state.project?.goalOrigin ?? null },
    works: works.map(work => ({ workId: work.workId, summary: work.summary, deliveryCriteria: work.deliveryCriteria, status: work.status })).sort((a, b) => a.workId.localeCompare(b.workId)),
    grants: grants.sort((a, b) => a.grantId.localeCompare(b.grantId)),
    claimCount: claims.length,
  };
}

// ---------------------------------------------------------------------------
// (1) autoResumeAllowed=false：拉取只登记收件事实，零模型运行；手动单次核验读真实正文后接受。
// ---------------------------------------------------------------------------

test('E08 host (1): pull with autoResumeAllowed=false records the inbox fact with zero model runs; the manual single-shot verification reads the real body through the original tool, reviews accepted and never flips the grant', { timeout: 150_000 }, async t => {
  const f = await startCloudHost(t, 'manual');
  const workId = randomUUID();
  const content = Buffer.from('# 季度销售汇总\n覆盖四区数据。\n', 'utf8');
  // >8000 字符：强制正文分块（首块＋bodyOffset 续块）。
  const bodyText = `原 Agent 交付说明：已完成季度汇总并列出未核事项。${'差异核对行记录。'.repeat(1200)}`;
  await seedDeliveredWork(f, { workId, fileContent: content, commentText: bodyText, autoResume: false });
  const requestsBefore = f.provider.requests.length;

  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded', JSON.stringify(out.pull));
  assert.equal(out.pull.report.preserve.processed[0].preservation, 'preserved', JSON.stringify(out.pull.report));

  // 收件事实：本轮新保全登记了绑定 workId/deliveryId 的 InboxEvent（cloud-delivery 幂等键）。
  const events = await f.ledger.listInboxEvents(f.projectId, f.taskId);
  assert.equal(events.length, 1, 'the pull records exactly one delivery-bound inbox event');
  assert.equal(events[0]!.eventKey, `cloud-delivery:${workId}:dl-1`);
  assert.equal(events[0]!.workId, workId);
  assert.equal(events[0]!.deliveryId, 'dl-1');

  // 拉取 HTTP 请求内不调用模型：autoResume=false → 不通知、无收据、零 provider 请求。
  assert.equal(f.provider.requests.length, requestsBefore, 'the pull request itself never runs the model');
  assert.equal((await f.ledger.listResumeReceipts(f.projectId, f.taskId)).length, 0);

  // 推进定时器：零后台重新拉取（连接器读取不增）、零模型运行。
  const readsAfterPull = f.state.reads;
  await delay(2_500);
  assert.equal(f.state.reads, readsAfterPull, 'no background re-pull ever waits for idle');
  assert.equal(f.provider.requests.length, requestsBefore, 'no timer ever starts a model run');

  const delivery = (await f.ledger.listDeliveries(workId))[0]!;
  assert.equal(delivery.preservation, 'preserved');

  // 手动单次核验（"请原 Agent 核验此交付"的产品入口）：真实 worker 经**注册工具**读真实正文首块 →
  // bodyOffset 续块 → logicalPath 文件块，再用原 review 工具保存接受。分块参数必须被 worker 的
  // external_delivery_read 工具 schema 放行（E06 遗留缺口：schema 曾只允许 deliveryId，续读被 SDK 拒绝）。
  f.provider.setResponder(({ messages, recentToolResults }) => {
    const toolPayload = (index: number) => {
      const raw = providerMessageText(recentToolResults[index]!.content);
      try { return JSON.parse(raw) as Record<string, any>; }
      catch { assert.fail(`tool result #${index} is not JSON (tool call rejected?): ${raw.slice(0, 300)}`); }
    };
    if (recentToolResults.length === 0) {
      const lastUser = [...messages].reverse().find(message => message.role === 'user');
      const text = providerMessageText(lastUser?.content);
      const line = text.split('\n').find(entry => entry.startsWith('{') && entry.includes('external-delivery-ref'));
      assert.ok(line, 'the resume turn text carries the delivery reference');
      const ref = JSON.parse(line!) as Record<string, any>;
      assert.equal(ref.deliveryId, 'dl-1');
      assert.equal(ref.cloud.repository, REPO, 'the resume text carries the GitHub anchor repository');
      assert.equal(ref.cloud.issueNumber, ISSUE, 'the resume text carries the GitHub anchor issue number');
      assert.equal(ref.cloud.stateCommit, delivery.cloud!.stateCommit);
      assert.equal(ref.readVia, 'delivery-read bodyOffset/fileOffset');
      assert.equal(ref.bodyChars, bodyText.length, 'the reference reports the real body length');
      return { calls: [{ name: 'external_delivery_read', arguments: { deliveryId: 'dl-1' } }] };
    }
    if (recentToolResults.length === 1) {
      const payload = toolPayload(0);
      assert.equal(payload.body.textChars, bodyText.length, 'the Agent sees the real body length');
      assert.equal(payload.body.text, bodyText.slice(0, 8000), 'the real preserved body text enters the tool result');
      assert.equal(payload.body.nextBodyOffset, 8000, 'the tool result reports the continuation offset');
      assert.equal(payload.storage[0].relativePath, undefined, 'the Host-private relativePath never crosses the port');
      assert.equal(payload.storage[0].sha256, sha(content), 'the file manifest carries the exact sha256');
      assert.equal(payload.cloud.seq, delivery.cloud!.seq);
      // continuation chunk through the registered tool schema (bodyOffset)
      return { calls: [{ name: 'external_delivery_read', arguments: { deliveryId: 'dl-1', bodyOffset: payload.body.nextBodyOffset } }] };
    }
    if (recentToolResults.length === 2) {
      const payload = toolPayload(1);
      assert.equal(payload.body.text, bodyText.slice(8000), 'the continuation chunk is the exact remaining body text');
      assert.equal(payload.body.nextBodyOffset, null, 'the last chunk reports no further offset');
      // preserved file chunk through the registered tool schema (logicalPath)
      return { calls: [{ name: 'external_delivery_read', arguments: { deliveryId: 'dl-1', logicalPath: 'report.md' } }] };
    }
    if (recentToolResults.length === 3) {
      const payload = toolPayload(2);
      assert.equal(payload.file.text, content.toString('utf8'), 'the preserved file bytes enter the Agent as text through the registered tool');
      assert.equal(payload.file.sha256, sha(content));
      assert.equal(payload.file.nextFileOffset, null);
      return { calls: [{ name: 'external_delivery_review', arguments: { workId, deliveryId: 'dl-1', decision: 'accepted', reason: '已读取保全正文与文件清单，满足验收条件；未核事项如实保留。', deliveryHash: payload.manifestHash } }] };
    }
    return { text: '交付已按原标准核验接受，结论已用原工具保存。' };
  });

  const manual = await (await f.request(`${f.route}/external-dispatch/resume-resume`, 'POST', {})).json();
  assert.equal(manual.resume.dispatched, 1, `the manual single-shot verification must start exactly one run, got: ${JSON.stringify(manual)}`);
  const expectedRequestId = resumeRequestId(workId, 1, 'dl-1');
  const state = await waitForRun(f, expectedRequestId);

  // 原工具保存：台账 ReviewDecision 与准确 deliveryHash；收据走到 settled。
  const reviews = await f.ledger.listReviews(workId);
  assert.equal(reviews.length, 1, 'the original Agent recorded exactly one review decision');
  assert.equal(reviews[0]!.decision, 'accepted');
  assert.equal(reviews[0]!.deliveryId, 'dl-1');
  assert.equal(reviews[0]!.deliveryHash, delivery.manifestHash, 'the decision binds the exact delivery hash');
  const receipts = await f.ledger.listResumeReceipts(f.projectId, f.taskId);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0]!.requestId, expectedRequestId);
  assert.equal(receipts[0]!.status, 'settled');

  // providedContext：external.cloud 准确携带云端 commit/seq 与 GitHub 锚点；非用户事实。
  const providedContext = await runProvidedContext(f, state.task.sessionFile, expectedRequestId);
  assert.equal(providedContext.userQuoteEligible, false, 'the external delivery turn never gains user-quote eligibility');
  assert.equal(providedContext.external.kind, 'external-delivery');
  assert.equal(providedContext.external.workId, workId);
  assert.equal(providedContext.external.deliveryId, 'dl-1');
  assert.equal(providedContext.external.deliveryHash, delivery.manifestHash);
  assert.deepEqual(providedContext.external.cloud, {
    stateCommit: delivery.cloud!.stateCommit, seq: delivery.cloud!.seq, acceptedAt: delivery.cloud!.acceptedAt,
    repository: REPO, issueNumber: ISSUE,
  }, 'providedContext carries the exact cloud coordinates and the GitHub anchor');
  // 模型可见文本绝无 Host 私有路径。
  const seenByModel = JSON.stringify(f.provider.requests.map(request => request.body.messages));
  assert.ok(!seenByModel.includes('relativePath') && !seenByModel.includes('external-delivery/'), 'no Host-private path ever reaches the model');
  // GitHub 锚点作为台账事实进入模型上下文（JSON.stringify 会转义引号，故按无引号 token 核对）。
  assert.ok(seenByModel.includes(REPO) && seenByModel.includes('issueNumber'), 'the GitHub anchor (repository + issue number) reaches the model context as a ledger fact');

  // 手动核验绝不改变授权选项。
  const grant = await f.ledger.getGrant(`grant-${workId}`);
  assert.equal(grant!.autoResumeAllowed, false, 'a manual single-shot verification never flips autoResumeAllowed');

  // 再次点击：该交付已核验 → skipped，不双跑。
  const requestsAfterRun = f.provider.requests.length;
  const second = await (await f.request(`${f.route}/external-dispatch/resume-resume`, 'POST', {})).json();
  assert.equal(second.resume.dispatched, 0);
  assert.equal(second.resume.skipped, 1, 'the settled receipt is skipped, never re-run');
  await delay(1_000);
  assert.equal(f.provider.requests.length, requestsAfterRun, 'the same delivery is never verified twice');
});

// ---------------------------------------------------------------------------
// (2) 暂停＋autoResume=true：拉取通知被 paused 拦截；恢复后手动核验可用。
// ---------------------------------------------------------------------------

test('E08 host (2): a paused task keeps the pulled delivery pending with zero model runs; resume-resume lifts the pause and the verification runs once', { timeout: 150_000 }, async t => {
  const f = await startCloudHost(t, 'paused');
  const workId = randomUUID();
  await seedDeliveredWork(f, { workId, fileContent: Buffer.from('report', 'utf8'), commentText: '交付说明：已完成。', autoResume: true });
  await f.request(`${f.route}/external-dispatch/pause-resume`, 'POST', { reason: 'manual-pause' });

  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded', JSON.stringify(out.pull));
  assert.equal(out.pull.report.preserve.processed[0].preservation, 'preserved');

  // 收件事实已登记（交付保留待处理），但暂停期间零模型运行、零收据。
  const events = await f.ledger.listInboxEvents(f.projectId, f.taskId);
  assert.equal(events.length, 1);
  assert.equal(events[0]!.eventKey, `cloud-delivery:${workId}:dl-1`);
  assert.equal(f.provider.requests.length, 0, 'a paused task never auto-resumes during the pull');
  assert.equal((await f.ledger.listResumeReceipts(f.projectId, f.taskId)).length, 0);
  const readsAfterPull = f.state.reads;
  await delay(2_500);
  assert.equal(f.state.reads, readsAfterPull, 'no background re-pull while paused');
  assert.equal(f.provider.requests.length, 0, 'no timer waits for the pause to end');

  f.provider.setResponder(() => ({ text: '已按原任务核验，未发现新缺口。' }));
  const resumed = await (await f.request(`${f.route}/external-dispatch/resume-resume`, 'POST', {})).json();
  assert.equal(resumed.pause, null, 'the explicit resume clears the pause');
  assert.equal(resumed.resume.dispatched, 1, `after the pause is lifted the verification runs once, got: ${JSON.stringify(resumed)}`);
  await waitForRun(f, resumeRequestId(workId, 1, 'dl-1'));
  const receipts = await f.ledger.listResumeReceipts(f.projectId, f.taskId);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0]!.status, 'settled');
});

// ---------------------------------------------------------------------------
// (3) busy＋autoResume=true：拉取通知被 busy 拦截；空闲后也没有自发运行；手动核验成功启动一次。
// ---------------------------------------------------------------------------

test('E08 host (3): a busy task keeps the pulled delivery pending; nothing dispatches spontaneously once idle; the manual verification runs once', { timeout: 150_000 }, async t => {
  const f = await startCloudHost(t, 'busy');
  const workId = randomUUID();
  await seedDeliveredWork(f, { workId, fileContent: Buffer.from('report', 'utf8'), commentText: '交付说明：已完成。', autoResume: true });

  // 让原任务真实 busy：一个被门控挂起的用户轮次。
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let held = false;
  f.provider.setResponder(async () => { if (!held) { held = true; await gate; } return { text: '长任务完成。' }; });
  const busyRequestId = randomUUID();
  await f.request(`${f.route}/messages`, 'POST', { requestId: busyRequestId, text: '请执行一个长任务。' }, 202);
  await f.provider.waitForRequests(1);
  const busyState = await (await f.request(f.route)).json();
  assert.equal(busyState.snapshot?.status ?? busyState.task?.lastRun?.status, 'running', 'the fixture turn really keeps the task busy');

  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded', JSON.stringify(out.pull));
  assert.equal(out.pull.report.preserve.processed[0].preservation, 'preserved');

  // 收件事实登记，但 busy 期间零新模型运行、零收据。
  const events = await f.ledger.listInboxEvents(f.projectId, f.taskId);
  assert.equal(events.length, 1);
  assert.equal(events[0]!.eventKey, `cloud-delivery:${workId}:dl-1`);
  assert.equal(f.provider.requests.length, 1, 'the busy task never starts a second model run during the pull');
  assert.equal((await f.ledger.listResumeReceipts(f.projectId, f.taskId)).length, 0, 'a busy pending delivery reserves nothing');
  const readsAfterPull = f.state.reads;
  await delay(2_000);
  assert.equal(f.state.reads, readsAfterPull, 'no background re-pull while busy');
  assert.equal(f.provider.requests.length, 1);

  // 释放长任务 → 任务空闲：依然没有任何自发的核验运行（没有等待空闲的定时器）。
  release();
  await waitForRun(f, busyRequestId);
  await delay(1_500);
  assert.equal(f.provider.requests.length, 1, 'going idle never spontaneously starts the verification run');
  assert.equal((await f.ledger.listResumeReceipts(f.projectId, f.taskId)).length, 0, 'the delivery stayed pending for the next explicit trigger');

  // 手动单次核验：成功启动一次。
  f.provider.setResponder(() => ({ text: '已按原任务核验并保存结论。' }));
  const manual = await (await f.request(`${f.route}/external-dispatch/resume-resume`, 'POST', {})).json();
  assert.equal(manual.resume.dispatched, 1, `the manual verification runs once on the idle task, got: ${JSON.stringify(manual)}`);
  await waitForRun(f, resumeRequestId(workId, 1, 'dl-1'));
});

// ---------------------------------------------------------------------------
// (4) needs-supplement / rejected 经原工具保存；到期授权不复活发布；Case/目标/资产权威不串改。
// ---------------------------------------------------------------------------

test('E08 host (4): the original Agent supplements and rejects through the original tools; an expired grant never revives publishing; Case/goal/asset authorities stay untouched', { timeout: 150_000 }, async t => {
  const f = await startResumeHost(t, 'verdicts');
  const first = await seedReviewable(f, {});                                       // 有效授权窗口
  const second = await seedReviewable(f, { validUntil: Date.now() + 1_500 });      // 授权即将到期
  const before = await authoritySnapshot(f);

  // —— needs-supplement：原工具保存本地判断；未收到云端确认前不晋升修订，旧交付保留。
  f.provider.setResponder(({ recentToolResults }) => {
    if (recentToolResults.length === 0) return { calls: [{ name: 'external_delivery_read', arguments: { deliveryId: first.deliveryId } }] };
    if (recentToolResults.length === 1) {
      const payload = JSON.parse(providerMessageText(recentToolResults[0]!.content)) as Record<string, any>;
      assert.equal(payload.body.text, first.bodyText, 'the Agent reads the real preserved body');
      assert.equal(payload.cloud.seq, first.cloud.seq);
      assert.equal(payload.cloud.stateCommit, first.cloud.stateCommit);
      return { calls: [{ name: 'external_delivery_review', arguments: { workId: first.workId, deliveryId: first.deliveryId, decision: 'needs-supplement', reason: '华南区口径未核，需要补充差异明细。', deliveryHash: first.manifestHash } }] };
    }
    return { text: '已记录需补充结论，沿原 work 增修订。' };
  });
  const supplement = await (await f.request(`${f.route}/external-dispatch/resume-resume`, 'POST', {})).json();
  assert.equal(supplement.resume.dispatched, 1, `manual verification dispatches the first pending delivery, got: ${JSON.stringify(supplement)}`);
  const supplementState = await waitForRun(f, resumeRequestId(first.workId, 1, first.deliveryId));
  const supplementContext = await runProvidedContext(f, supplementState.task.sessionFile, resumeRequestId(first.workId, 1, first.deliveryId));
  assert.equal(supplementContext.userQuoteEligible, false);
  assert.deepEqual(supplementContext.external.cloud, { stateCommit: first.cloud.stateCommit, seq: first.cloud.seq, acceptedAt: first.cloud.acceptedAt, repository: REPO, issueNumber: ISSUE });
  const supplementReviews = await f.ledger.listReviews(first.workId);
  assert.equal(supplementReviews.length, 1);
  assert.equal(supplementReviews[0]!.decision, 'needs-supplement');
  assert.equal(supplementReviews[0]!.deliveryHash, first.manifestHash);
  assert.equal((await f.ledger.getWork(first.workId))!.revision, 1, 'a local review alone never promotes the cloud revision');
  assert.equal((await f.ledger.listDeliveries(first.workId)).length, 1, 'the old delivery is preserved');
  assert.equal((await f.ledger.listPublications(first.workId)).length, 1, 'without a GitHub binding the append defers honestly — no new publication attempt');
  assert.equal((await f.ledger.listResumeReceipts(f.projectId, f.taskId)).find(receipt => receipt.deliveryId === first.deliveryId)!.status, 'settled');

  // —— rejected＋到期授权：手动核验可用（只跳过 autoResume/窗口），但期间任何 publish 仍被拒绝。
  // 等到授权窗口真实过期（Host 用真实时钟）：手动核验仍必须可用，publish 仍必须被拒。
  const lapseMs = second.validUntil - Date.now();
  if (lapseMs > 0) await delay(lapseMs + 200);
  let publishResult = '';
  f.provider.setResponder(({ recentToolResults }) => {
    if (recentToolResults.length === 0) {
      // 核验运行中 Agent 尝试新的外派动作：授权已到期 → 必须被拒，不复活出站。
      return { calls: [{ name: 'external_work_publish', arguments: { workId: second.workId, revision: 1, action: 'issue-comment', body: '补充说明：请外部执行者补齐华南区口径。' } }] };
    }
    if (recentToolResults.length === 1) {
      publishResult = providerMessageText(recentToolResults[0]!.content);
      return { calls: [{ name: 'external_delivery_review', arguments: { workId: second.workId, deliveryId: second.deliveryId, decision: 'rejected', reason: '交付未覆盖验收条件，且外派授权已到期；保留理由与证据，不再补充。', deliveryHash: second.manifestHash } }] };
    }
    return { text: '已记录不接受结论。' };
  });
  const rejected = await (await f.request(`${f.route}/external-dispatch/resume-resume`, 'POST', {})).json();
  assert.equal(rejected.resume.dispatched, 1, `manual verification works for an expired grant (window skipped), got: ${JSON.stringify(rejected)}`);
  const rejectedState = await waitForRun(f, resumeRequestId(second.workId, 1, second.deliveryId));
  assert.ok(publishResult.includes('external_grant_not_valid'), `the expired grant refuses the publish attempt, got: ${publishResult}`);
  const rejectedReviews = await f.ledger.listReviews(second.workId);
  assert.equal(rejectedReviews.length, 1);
  assert.equal(rejectedReviews[0]!.decision, 'rejected');
  assert.equal(rejectedReviews[0]!.deliveryHash, second.manifestHash);
  assert.equal((await f.ledger.listPublications(second.workId)).length, 1, 'the refused publish reserved no new publication identity (only the original anchor)');
  const rejectedContext = await runProvidedContext(f, rejectedState.task.sessionFile, resumeRequestId(second.workId, 1, second.deliveryId));
  assert.equal(rejectedContext.userQuoteEligible, false);

  // —— 权威不串改：Case/目标/资产 Store 前后逐字节一致；不创建新 work/grant/claim。
  const after = await authoritySnapshot(f);
  assert.deepEqual(after.files, before.files, 'Case records, strategy goals and the metric asset store stay byte-identical');
  assert.deepEqual(after.task, before.task, 'the task target/assignment is untouched');
  assert.deepEqual(after.project, before.project, 'the project goal origin is untouched');
  assert.deepEqual(after.grants, before.grants, 'grants are immutable facts — verification never rewrites them');
  assert.deepEqual(after.works, before.works, 'work summaries/criteria/status are untouched by verification');
  assert.equal(after.claimCount, 0, 'verification never creates a claim');
  assert.equal((await f.ledger.listWorks({})).length, 2, 'verification never creates a new work');
  assert.equal((await f.ledger.listGrants({})).length, 2, 'verification never creates a new grant');
  const seenByModel = JSON.stringify(f.provider.requests.map(request => request.body.messages));
  assert.ok(!seenByModel.includes('relativePath') && !seenByModel.includes('external-delivery/'), 'no Host-private path ever reaches the model');
});
