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
import {mock, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm, writeFile, appendFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../../src/host/server.ts';
import { ExternalWorkStore } from '../../src/host/external-work-store.ts';
import { ExternalDispatch } from '../../src/host/external-dispatch.ts';
import { createExternalAgentPort } from '../../src/host/external-agent-port.ts';
import type { ExternalAgentToolContext } from '../../src/host/external-agent-port.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment, serializeExternalWorkV2Register } from '../../src/host/external-work-v2.ts';
import type { ExternalWorkV2File, ExternalWorkV2Register } from '../../src/host/external-work-v2.ts';
import { platformFromState, platformConfig, PLATFORM_WRITER } from '../../tests/fixtures/cloud-platform.ts';
import { initialCloudWorkState } from '../../src/host/cloud-work-receiver/state.ts';
import { cloudStatePath } from '../../src/host/cloud-work-receiver/cas.ts';
import type { CloudWorkState } from '../../src/host/cloud-work-receiver/types.ts';
import { startToolProvider } from '../../tests/fixtures/tool-provider.ts';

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
const UI_PORT = 4300;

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
        const mode = (await readFile('.local/independent-final/platform-mode.txt','utf8')).trim();
        await appendFile('.local/independent-final/platform-evidence.jsonl',JSON.stringify({at:new Date().toISOString(),mode,method:request.method,path:route})+'\n');
        if(mode==='protection403' && route.endsWith('/protection')) {response.writeHead(403).end('{}');return;}
        opts.rootMode = (mode.startsWith('canonical')?mode:'canonical404') as any;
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
        if(mode==='missing-seal' && route.endsWith('/logs')) {response.writeHead(200,{'content-type':'text/plain'}).end('');return;}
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
      mapper.mock.restore(); logger.mock.restore();
    }
  });
  await host.ready;
  await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(4301, '127.0.0.1', resolve); });
  const port = (host.server.address() as { port: number }).port;
  const request = async (route: string, method = 'GET', body?: unknown, expectStatus: number | null = 200) => {
    const response = await originalFetch(`http://127.0.0.1:${port}${route}`, { method, headers: { 'content-type': 'application/json', 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const text = await response.clone().text();
    if (expectStatus !== null && response.status !== expectStatus) throw new Error(`${method} ${route} expected ${expectStatus}, got ${response.status}: ${text}`);
    return { status: response.status, json: async () => JSON.parse(text) as any, text: async () => text };
  };

  const saved = await request('/api/service-connections/github', 'PUT', { expectedRevision: 0, config: { scopes: ['read'], repositories: [REPO] }, credentials: { accessToken: pat } });
  const verified = await request('/api/service-connections/github/verify', 'POST', { expectedRevision: (await saved.json()).connection.revision });

  const ledger = new ExternalWorkStore({ dataRoot });
  await ledger.init();
  return {host,request,ledger,state,dataRoot};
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
const cleanup: Array<()=>Promise<void>>=[];
const t={mock,after:(fn:()=>Promise<void>)=>cleanup.push(fn)} as unknown as TestContext;
const f=await startCloudHost(t,'independent-ui-real-connector',{rootMode:'canonical404'});
console.log(JSON.stringify({kind:'real-connector-ui-host-ready',port:4301,dataRoot:f.dataRoot,seq:JSON.parse(f.state.stateJson).seq}));
for(const sig of ['SIGTERM','SIGINT'])process.on(sig,async()=>{for(const fn of cleanup.reverse())await fn();process.exit(0)});