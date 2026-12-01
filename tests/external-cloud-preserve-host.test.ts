/**
 * v0.5 E06 真实 Host 集成：一键拉取后的本地字节保全经真实 createHost + 真实 ServiceConnectionManager +
 * 合成 GitHub MCP 上游（fetch 映射到本地，绝不访问真实公网/GitHub）。
 *
 * 覆盖 AB11/AB12/AB20 与实现简报第 1–6 条的 Host 接线因果证据：
 * (a) 一次 POST 拉取（verified 证明）后台账出现 preserved 交付、磁盘字节 sha256 与清单一致、
 *     原 Agent 经 delivery-read 读到真实正文首块与保全文件块；
 * (b) 错 hash 的交付 → failed 且磁盘无该交付目录（零半成品）；
 * (c) 产品默认 receiver config 缺失 → 快照 unproven → 保全 skipped:'unproven'（零字节、零台账）。
 */
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../src/host/server.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';
import type { ExternalAgentToolContext } from '../src/host/external-agent-port.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment, serializeExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import type { ExternalWorkV2File, ExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import { platformFromState, platformConfig, PLATFORM_WRITER } from './fixtures/cloud-platform.ts';
import { initialCloudWorkState } from '../src/host/cloud-work-receiver/state.ts';
import { cloudStatePath } from '../src/host/cloud-work-receiver/cas.ts';
import type { CloudWorkState } from '../src/host/cloud-work-receiver/types.ts';
import { startToolProvider } from './fixtures/tool-provider.ts';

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
const UI_PORT = 4199;

const toolDefs = [
  { name: 'issue_read', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, issue_number: { type: 'integer' }, method: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo', 'issue_number', 'method'], additionalProperties: false } },
  { name: 'get_file_contents', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, path: { type: 'string' }, ref: { type: 'string' } }, required: ['owner', 'repo', 'path', 'ref'], additionalProperties: false } },
  { name: 'list_branches', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo'], additionalProperties: false } },
  { name: 'get_commit', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, sha: { type: 'string' } }, required: ['owner', 'repo', 'sha'], additionalProperties: false } },
  { name: 'get_workflow_run', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, run_id: { type: 'integer' } }, required: ['owner', 'repo', 'run_id'], additionalProperties: false } },
];

type CloudState = {
  issueBody: string; stateJson: string; comments: unknown[]; deliveryFiles: Record<string, Buffer>;
  tip: string; tree: string; blob: string; runSha: string; reads: number; evidencePaths: string[];
};

async function startCloudHost(t: TestContext, label: string, opts: { receiverConfig?: boolean; personalProtection?: 403 | 404; rootMode?: 'canonical200' | 'canonical404' | 'other404' | 'canonical401' | 'canonical403' } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), `optracall-e06-host-${label}-`));
  const dataRoot = path.join(root, 'host'), projectsRoot = path.join(root, 'projects');
  const pat = `synthetic-e06-${randomUUID()}`;
  const originalFetch = globalThis.fetch;
  const provider = await startToolProvider();
  t.after(async () => { await provider.close(); });

  const register0 = makeRegister('placeholder');
  const state: CloudState = {
    issueBody: serializeExternalWorkV2Register(register0),
    stateJson: JSON.stringify(initialCloudWorkState(register0, ISSUE, REPO, sha('reg'))),
    comments: [], deliveryFiles: {}, tip: TIP, tree: TREE, blob: BLOB, runSha: RUN_SHA, reads: 0, evidencePaths: [],
  };
  const receiverConfig = { ...platformConfig(REPO), ...(opts.personalProtection ? { trustedAppIds: ['77'] } : {}) };
  const statePath = cloudStatePath(ISSUE);

  type Rpc = { id?: string | number; method?: string; params?: Record<string, any> };
  const server = createServer(async (request, response) => {
    try {
      const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const text = Buffer.concat(chunks).toString('utf8'); const rpc: Rpc = text ? JSON.parse(text) : {};
      const endpoint = String(request.headers['x-original-url']);
      const json = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
      const result = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'synthetic-e06-session' }).end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: value }));
      if (endpoint.startsWith(`https://api.github.com/repos/${REPO}/`)) {
        state.reads++;
        state.evidencePaths.push(new URL(endpoint).pathname);
        const route = new URL(endpoint).pathname;
        if (opts.personalProtection && route.endsWith('/protection')) { response.writeHead(opts.personalProtection).end('{}'); return; }
        if (opts.personalProtection && route.includes('/rules/branches/')) { json(['update', 'deletion', 'non_fast_forward'].map((type, index) => ({ type, ruleset_id: index ? 2 : 1, ruleset_source_type: 'Repository', ruleset_source: REPO }))); return; }
        if (opts.personalProtection && /\/rulesets\/[12]$/.test(route)) {
          const id = Number(route.split('/').at(-1));
          json({ id, target: 'branch', source_type: 'Repository', source: REPO, enforcement: 'active', rules: id === 1 ? [{ type: 'update' }] : [{ type: 'deletion' }, { type: 'non_fast_forward' }], bypass_actors: id === 1 ? [{ actor_id: 77, actor_type: 'Integration', bypass_mode: 'always' }] : [] }); return;
        }
        const rootSha = opts.rootMode === 'other404' ? '2'.repeat(40) : '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
        if (opts.rootMode && route.endsWith(`/commits/${'1'.repeat(40)}`)) { json({ sha: '1'.repeat(40), commit: { message: 'installed empty root', tree: { sha: rootSha } }, parents: [] }); return; }
        if (opts.rootMode && route.endsWith(`/git/trees/${rootSha}`)) {
          if (opts.rootMode === 'canonical200') { json({ tree: [], truncated: false }); return; }
          response.writeHead(opts.rootMode === 'canonical403' ? 403 : opts.rootMode === 'canonical401' ? 401 : 404).end('{}'); return;
        }
        const platform = platformFromState({ stateJson: state.stateJson, tip: state.tip, config: receiverConfig, files: 'deliveryFiles' in state ? state.deliveryFiles : {} });
        const fact = platform.response(endpoint);
        if (fact) { if (fact.format === 'json') json(fact.value); else response.writeHead(200, { 'content-type': 'text/plain' }).end(fact.value); return; }
        response.writeHead(404).end('synthetic evidence missing'); return;
      }
      if (endpoint === 'https://api.github.com/user') { json({ id: PUBLISHER_ID, login: PUBLISHER_LOGIN }); return; }
      if (endpoint === `https://api.github.com/repos/${OWNER}/${REPO_NAME}`) { json({ full_name: REPO }); return; }
      if (request.method === 'DELETE') { response.writeHead(204).end(); return; }
      if (rpc.method === 'initialize') { result({ protocolVersion: '2025-11-25', serverInfo: { name: 'synthetic-e06-github', version: '1' }, capabilities: { tools: {} } }); return; }
      if (rpc.method === 'server/discover') { result({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'synthetic-e06-github', version: '1' } } }); return; }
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
          // Real single-parent chain: tip (seq 1, the accepted deliver) ← register (seq 0, no parent).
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
    cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-e06', dataRoot, projectsRoot,
    externalCloudReceiverConfig: opts.receiverConfig === false ? undefined : async () => receiverConfig,
  });
  t.after(async () => {
    try { await host.close(); } finally {
      server.closeAllConnections(); await new Promise<void>(res => server.close(() => res()));
      mapper.mock.restore(); logger.mock.restore(); await rm(root, { recursive: true, force: true });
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

  await request('/api/configuration', 'PUT', { name: '合成 E06 模型', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-e06', apiKey: 'synthetic-e06-key' });
  const saved = await request('/api/service-connections/github', 'PUT', { expectedRevision: 0, config: { scopes: ['read'], repositories: [REPO] }, credentials: { accessToken: pat } });
  const verified = await request('/api/service-connections/github/verify', 'POST', { expectedRevision: (await saved.json()).connection.revision });
  const { project } = await (await request('/api/projects', 'POST', { name: `E06 ${label}` }, 201)).json();
  const { task } = await (await request(`/api/projects/${project.id}/tasks`, 'POST', { name: '原任务' }, 201)).json();
  await request(`/api/projects/${project.id}/tasks/${task.id}/service-connections/github`, 'PUT', { enabled: true, scopes: ['read'], expectedConnectionRevision: (await verified.json()).connection.revision });

  const ledger = new ExternalWorkStore({ dataRoot });
  await ledger.init();
  const route = `/api/projects/${project.id}/tasks/${task.id}`;
  return { host, request, ledger, state, dataRoot, projectId: project.id as string, taskId: task.id as string, route };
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
  // The receiver's ACK for the accepted deliver (seq 1), authored by the trusted writer.
  const payload = { protocol: 'optracall-work/v2-ack', requestId: 'rq-dl-1', seq: 1, stateCommit: TIP, outcome: 'accepted', workId: 'w', revision: 1, deliveryId: 'dl-1' };
  return { id, body: `OptraCall 云端接单器回执：\n\n\`\`\`optracall-work/v2-ack\n${JSON.stringify(payload)}\n\`\`\`\n`, user: { id: PUBLISHER_ID, login: `writer-${PUBLISHER_ID}` }, created_at: iso(Date.now()), updated_at: iso(Date.now()) };
}

/** Build a deliver comment whose parsed requestHash matches the seeded cloud delivery record. */
function makeDeliverComment(opts: { workId: string; deliveryId: string; commentId: number; commentText: string; files: ExternalWorkV2File[]; acceptedAt: string }) {
  const block: Record<string, unknown> = { protocol: 'optracall-work/v2', action: 'deliver', workId: opts.workId, revision: 1, requestId: `rq-${opts.deliveryId}`, claimId: 'cl-1', epoch: 1, deliveryId: opts.deliveryId, facts: { done: ['整理完成'], notDone: [], failed: [], unknown: [] } };
  if (opts.files.length) block.files = opts.files;
  const body = `${opts.commentText}\n\n\`\`\`optracall-work/v2\n${JSON.stringify(block)}\n\`\`\``;
  const parsed = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: EXECUTOR_ID, body });
  const comment = { id: opts.commentId, body, user: { id: EXECUTOR_ID, login: 'synthetic-executor' }, created_at: opts.acceptedAt, updated_at: opts.acceptedAt };
  return { comment, requestHash: externalWorkV2RequestHash(parsed), commentTextSha256: parsed.commentTextSha256 };
}

/** Seed a v2 grant+work+anchor, plus a verified cloud state carrying one delivery of `report.md`. */
async function seedDeliveredWork(f: Awaited<ReturnType<typeof startCloudHost>>, opts: { workId: string; fileContent: Buffer; declaredSha256?: string; commentText: string }) {
  const workId = opts.workId;
  const register = makeRegister(workId);
  const body = serializeExternalWorkV2Register(register);
  const acceptedAt = iso(Date.now());
  const file: ExternalWorkV2File = { repo: REPO, commit: FILE_COMMIT, path: 'report.md', bytes: opts.fileContent.length, sha256: opts.declaredSha256 ?? sha(opts.fileContent), mediaType: 'text/markdown' };
  const deliver = makeDeliverComment({ workId, deliveryId: 'dl-1', commentId: 300, commentText: opts.commentText, files: [file], acceptedAt });
  const cloudState = initialCloudWorkState(register, ISSUE, REPO, sha(JSON.stringify(register)));
  cloudState.seq = 1; cloudState.phase = 'delivered';
  cloudState.lastWriter = { runId: '55', eventId: 'issue_comment:1', workflowPath: WF_PATH, reviewedCodeSha: RUN_SHA, writerId: PLATFORM_WRITER, parentCommit: INIT_COMMIT, acceptedAt };
  cloudState.deliveries.push({ deliveryId: 'dl-1', revision: 1, claimId: 'cl-1', epoch: 1, principal: String(EXECUTOR_ID), requestId: `rq-dl-1`, requestHash: deliver.requestHash, facts: { done: ['整理完成'], notDone: [], failed: [], unknown: [] }, files: [file], commentTextSha256: deliver.commentTextSha256, acceptedAt, commentCreatedAt: acceptedAt, inputCommentId: 300 });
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
    validFrom: iso(now - HOUR), validUntil: iso(now + 100 * HOUR), resourcePolicy: { maxWorks: 4, windowHours: 24 }, autoResumeAllowed: false,
    protocol: 'optracall-work/v2', enterpriseId: 'enterprise-1', connection: { stableId: 'connection-1', accountId: String(PUBLISHER_ID) },
    allowedGitHubAccounts: [String(PUBLISHER_ID)], disclosures: [], createdAt: iso(now),
  }, { workId, projectId: f.projectId, taskId: f.taskId, revision: 1, summary: '合成外派', deliveryCriteria: '合成验收', inputs: [], grantId: `grant-${workId}`, grantVersion: 1, status: 'authorized', createdAt: iso(now), updatedAt: iso(now) });
  const anchor = await f.ledger.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha(body) });
  await f.ledger.transitionPublication(anchor.operationId, 'submitted');
  await f.ledger.transitionPublication(anchor.operationId, 'succeeded', { resultRef: { repositoryId: REPO, issueId: String(ISSUE) } });
  return { acceptedAt };
}

/** Build an owner-bound agent port over the test ledger, reading preserved bytes from the real Host path. */
function agentPortFor(f: Awaited<ReturnType<typeof startCloudHost>>) {
  const dispatch = new ExternalDispatch({ store: f.ledger, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>(), now: () => Date.now() });
  const readPreservedFile = async (input: { relativePath: string }): Promise<Buffer | null> => {
    const root = path.resolve(f.dataRoot, 'external-delivery');
    const target = path.resolve(root, input.relativePath);
    if (!target.startsWith(root + path.sep)) return null;
    try { return await readFile(target); } catch { return null; }
  };
  return createExternalAgentPort({ projectId: f.projectId, taskId: f.taskId, store: f.ledger, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {}, readPreservedFile });
}
const agentContext = (): ExternalAgentToolContext => ({ signal: new AbortController().signal, requestId: 'r', sessionId: 's', toolCallId: 'c', assertCurrent: () => {} });
const deliveryDir = (dataRoot: string, workId: string, deliveryId: string) => path.join(dataRoot, 'external-delivery', workId, deliveryId);
async function dirExists(dir: string): Promise<boolean> { try { await readdir(dir); return true; } catch { return false; } }

test('E06 host (a): one verified pull preserves exact bytes to the Host path and the Agent reads the real body + file chunk', { timeout: 120_000 }, async t => {
  const f = await startCloudHost(t, 'preserved');
  const workId = randomUUID();
  const content = Buffer.from('# 季度销售汇总\n覆盖四区数据。\n', 'utf8');
  await seedDeliveredWork(f, { workId, fileContent: content, commentText: '原 Agent 交付说明：已完成季度汇总并列出未核事项。' });

  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded', JSON.stringify(out.pull));
  assert.equal(out.pull.snapshot.proofStatus, 'verified', 'the synthetic proof chain verifies');
  assert.equal(out.pull.report.preserve.processed[0].preservation, 'preserved', JSON.stringify(out.pull.report));

  // the ledger carries the preserved delivery with the real body text and cloud coordinates
  const deliveries = await f.ledger.listDeliveries(workId);
  assert.equal(deliveries.length, 1);
  const delivery = deliveries[0]!;
  assert.equal(delivery.preservation, 'preserved');
  assert.equal(delivery.body?.text, '原 Agent 交付说明：已完成季度汇总并列出未核事项。');
  assert.equal(delivery.cloud?.inputCommentId, 300);
  assert.equal(delivery.storage?.[0]!.logicalPath, 'report.md');

  // bytes on disk match the manifest exactly
  const onDisk = await readFile(path.join(deliveryDir(f.dataRoot, workId, delivery.deliveryId), 'report.md'));
  assert.deepEqual(onDisk, content);
  assert.equal(sha(onDisk), sha(content));

  // the original Agent reads the real body first chunk and the preserved file chunk through delivery-read
  const port = agentPortFor(f);
  const meta = JSON.parse((await port('delivery-read', { deliveryId: delivery.deliveryId }, agentContext())).content[0]!.text);
  assert.equal(meta.body.text, delivery.body!.text);
  assert.equal(meta.body.sha256, delivery.body!.sha256);
  assert.equal(meta.storage[0].relativePath, undefined, 'the Host-private relativePath never crosses the port');
  const fileView = JSON.parse((await port('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'report.md' }, agentContext())).content[0]!.text);
  assert.equal(fileView.file.text, content.toString('utf8'));
  assert.equal(fileView.file.sha256, sha(content));
  assert.ok(!(await port('delivery-read', { deliveryId: delivery.deliveryId }, agentContext())).content[0]!.text.includes('external-delivery/'));
  // Human preview uses a genuine owner-bound HTTP read, not a fabricated
  // Agent context, and never serves bytes with only an old stored hash.
  const previewRoute = `${f.route}/external-dispatch/deliveries/${delivery.deliveryId}/file?logicalPath=report.md`;
  const preview = await (await f.request(previewRoute)).json();
  assert.equal(preview.text, content.toString('utf8'));
  assert.equal(preview.sha256, sha(content));
  assert.ok(!JSON.stringify(preview).includes('relativePath'));
  const { task: other } = await (await f.request(`/api/projects/${f.projectId}/tasks`, 'POST', { name: 'other owner' }, 201)).json();
  await f.request(`/api/projects/${f.projectId}/tasks/${other.id}/external-dispatch/deliveries/${delivery.deliveryId}/file?logicalPath=report.md`, 'GET', undefined, 404);
  await writeFile(path.join(f.dataRoot, 'external-delivery', delivery.storage![0]!.relativePath), 'changed after preservation');
  const failed = await (await f.request(previewRoute, 'GET', undefined, 409)).json();
  assert.equal(failed.code, 'external_delivery_preserved_bytes_mismatch');
  assert.equal((await f.ledger.getDelivery(delivery.deliveryId))!.storage![0]!.sha256, sha(content));

});

test('E06 host (b): a delivery whose served bytes do not match the manifest hash fails with no directory on disk', { timeout: 120_000 }, async t => {
  const f = await startCloudHost(t, 'badhash');
  const workId = randomUUID();
  const served = Buffer.from('attacker-substituted-bytes', 'utf8');
  // the manifest (comment + cloud record) declares the sha256 of a DIFFERENT content than what the repo serves
  await seedDeliveredWork(f, { workId, fileContent: served, declaredSha256: sha(Buffer.from('the-honest-content', 'utf8')), commentText: '交付说明' });

  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded', 'a preservation failure never fails the pull snapshot');
  assert.equal(out.pull.report.preserve.processed[0].preservation, 'failed');
  assert.equal(out.pull.report.preserve.processed[0].reason, 'content_hash_mismatch');
  assert.equal((await f.ledger.listDeliveries(workId)).length, 0, 'a failed delivery never fakes a ledger success');
  const summary = await (await f.request(`${f.route}/external-dispatch`)).json();
  const details = await (await f.request(`${f.route}/external-dispatch/deliveries`)).json();
  const local = details.works.find((item: { workId: string }) => item.workId === workId);
  assert.equal(local.grant.protocol, 'optracall-work/v2');
  assert.equal(local.cloudPull.lastSuccess.phase, 'delivered', 'the delivery page retains the actual trusted cloud phase despite having no local delivery');
  assert.deepEqual(local.cloudPull.preserve, summary.summary.works.find((item: { workId: string }) => item.workId === workId).cloudPull.preserve);
  assert.equal(local.cloudPull.preserve.processed[0].reason, 'content_hash_mismatch');
  assert.deepEqual(local.deliveries, [], 'failure reporting does not invent a DeliveryRef');
  // no half-written delivery directory survives
  const dirs = await readdir(path.join(f.dataRoot, 'external-delivery', workId)).catch(() => [] as string[]);
  assert.equal(dirs.length, 0, 'zero partial bytes remain for the failed delivery');
});

test('E06 host (c): product-default missing receiver config keeps the snapshot unproven and preservation skipped', { timeout: 120_000 }, async t => {
  const f = await startCloudHost(t, 'unproven', { receiverConfig: false });
  const workId = randomUUID();
  const content = Buffer.from('report', 'utf8');
  await seedDeliveredWork(f, { workId, fileContent: content, commentText: '交付说明' });
  const out = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
  assert.equal(out.pull.status, 'succeeded');
  assert.equal(out.pull.snapshot.proofStatus, 'unproven');
  assert.equal(out.pull.report.preserve.skipped, 'unproven', 'an unproven snapshot performs zero preservation');
  assert.equal((await f.ledger.listDeliveries(workId)).length, 0);
  assert.equal(await dirExists(path.join(f.dataRoot, 'external-delivery', workId)), false);
});

test('I166: settings exposes the verified repository scope without an implicit GitHub receiver check', async t => {
  const f = await startCloudHost(t, 'settings-repository-candidates');
  const reads = f.state.reads;
  const evidencePaths = [...f.state.evidencePaths];
  const view = await (await f.request('/api/external-dispatch/settings')).json();
  assert.equal(view.core.github.verified, true);
  assert.deepEqual(view.core.github.repositories, [REPO]);
  assert.equal(view.cloudReceiver.ready, false);
  assert.equal(f.state.reads, reads, 'GET settings only uses local connection and cached diagnostic facts');
  assert.deepEqual(f.state.evidencePaths, evidencePaths, 'GET settings performs zero GitHub evidence reads');
});

for (const rootMode of ['normal', 'canonical200', 'canonical404', 'other404', 'canonical401', 'canonical403'] as const) test(`I166 R1 actual Host first sealed seq0 readiness: ${rootMode}`, async t => {
  const f = await startCloudHost(t, `canonical-${rootMode}`, rootMode === 'normal' ? {} : { rootMode });
  assert.equal(JSON.parse(f.state.stateJson).seq, 0, 'this is the first sealed register state, not a later tip that skips genesis');
  const check = await (await f.request('/api/external-dispatch/receiver-check', 'POST', { repositoryId: REPO })).json();
  console.log(JSON.stringify({ rootMode, actual: check.cloudReceiver }));
  assert.equal(check.cloudReceiver.ready, ['normal', 'canonical200', 'canonical404'].includes(rootMode), 'only the exact canonical empty-tree 404 is compatible through the real Host callback');
  if (rootMode !== 'normal') {
    const rootSha = rootMode === 'other404' ? '2'.repeat(40) : '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
    assert.ok(f.state.evidencePaths.includes(`/repos/${REPO}/git/trees/${rootSha}`), 'the real evidence callback reads the exact configured genesis tree');
  }
});

for (const status of [404, 403] as const) test(`normal Host receiver check preserves classic protection ${status} through the original connector`, async t => {
  const f = await startCloudHost(t, `personal-${status}`, { personalProtection: status });
  const workId = randomUUID();
  await seedDeliveredWork(f, { workId, fileContent: Buffer.from('synthetic fixed report'), commentText: '合成交付正文' });
  const check = await (await f.request('/api/external-dispatch/receiver-check', 'POST', { repositoryId: REPO })).json();
  assert.equal(check.cloudReceiver.ready, status === 404, JSON.stringify(check));
  assert.equal(f.state.evidencePaths.some(route => route.includes('/rules/branches/')), status === 404, 'missing classic policy permits ruleset inspection; unreadable policy cannot be bypassed');
  if (status === 404) {
    const pull = await (await f.request(`${f.route}/external-dispatch/works/${workId}/pull`, 'POST', {})).json();
    assert.equal(pull.pull.snapshot.proofStatus, 'verified');
    assert.equal(pull.pull.report.preserve.processed[0].preservation, 'preserved');
  }
});
