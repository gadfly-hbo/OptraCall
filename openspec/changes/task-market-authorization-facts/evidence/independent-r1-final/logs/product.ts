// Independent R1-final product harness. Synthetic loopback-only upstream; no real GitHub/model/credentials.
// MODE=drift: first metadata read private, later reads public (confirm-time drift).
// MODE=capability: verified connection tool set lacks search_repositories (old connection).
// MODE=stable: always private (positive confirmation).
import { createServer } from 'node:http';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../../src/host/server.ts';

const MODE = process.env.MODE ?? 'drift';
const UI_PORT = Number(process.env.UI_PORT ?? 4299);
const REPO = 'synthetic-team/r1-final';
const OWNER = 'synthetic-team', REPO_NAME = 'r1-final';

const searchTool = { name: 'search_repositories', inputSchema: { type: 'object', properties: { query: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' }, minimal_output: { type: 'boolean' } }, required: ['query'], additionalProperties: false } };
const otherTools = [
  { name: 'issue_read', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, issue_number: { type: 'integer' }, method: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo', 'issue_number', 'method'], additionalProperties: false } },
  { name: 'get_file_contents', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, path: { type: 'string' }, ref: { type: 'string' } }, required: ['owner', 'repo', 'path', 'ref'], additionalProperties: false } },
  { name: 'list_branches', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo'], additionalProperties: false } },
  { name: 'get_commit', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, sha: { type: 'string' } }, required: ['owner', 'repo', 'sha'], additionalProperties: false } },
  { name: 'get_workflow_run', inputSchema: { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, run_id: { type: 'integer' } }, required: ['owner', 'repo', 'run_id'], additionalProperties: false } },
];
const toolDefs = MODE === 'capability' ? otherTools : [searchTool, ...otherTools];

const originalFetch = globalThis.fetch;
let visibilityReads = 0;

const upstream = createServer(async (request, response) => {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const text = Buffer.concat(chunks).toString('utf8');
    const rpc: { id?: string | number; method?: string; params?: Record<string, any> } = text ? JSON.parse(text) : {};
    const endpoint = String(request.headers['x-original-url'] ?? '');
    const json = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
    const result = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'synthetic-r1-final-session' }).end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: value }));
    if (endpoint === 'https://api.github.com/user') { json({ id: 90210, login: 'synthetic-bot' }); return; }
    if (endpoint === `https://api.github.com/repos/${OWNER}/${REPO_NAME}`) { json({ full_name: REPO }); return; }
    if (request.method === 'DELETE') { response.writeHead(204).end(); return; }
    if (rpc.method === 'initialize') { result({ protocolVersion: '2025-11-25', serverInfo: { name: 'synthetic-r1-final-github', version: '1' }, capabilities: { tools: {} } }); return; }
    if (rpc.method === 'server/discover') { result({ resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'synthetic-r1-final-github', version: '1' } } }); return; }
    if (rpc.method?.startsWith('notifications/')) { response.writeHead(202).end(); return; }
    if (rpc.method === 'tools/list') { result({ tools: toolDefs }); return; }
    if (rpc.method === 'tools/call') {
      const params = rpc.params!; const name = params.name as string;
      const ok = (payload: unknown) => result({ content: [{ type: 'text', text: 'synthetic' }], structuredContent: payload });
      if (name === 'search_repositories') {
        visibilityReads += 1;
        const visibility = MODE === 'drift' ? (visibilityReads <= 1 ? 'private' : 'public') : 'private';
        console.log(`METADATA_READ ${visibilityReads} -> ${visibility}`);
        ok({ items: [{ full_name: REPO, visibility }] });
        return;
      }
      if (name === 'issue_read') { ok({ number: 1, body: 'synthetic', user: { id: 90210, login: 'synthetic-bot' }, state: 'open' }); return; }
      response.writeHead(400).end('unexpected tool');
      return;
    }
    response.writeHead(400).end('unexpected request');
  } catch { if (!response.headersSent) response.writeHead(500); response.end('synthetic upstream error'); }
});
await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve));
const upstreamPort = (upstream.address() as { port: number }).port;

globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return originalFetch(input, init);
  const allowed = url.href === 'https://api.github.com/user'
    || url.href === `https://api.github.com/repos/${OWNER}/${REPO_NAME}`
    || url.href === 'https://api.githubcopilot.com/mcp/'
    || url.href === 'https://api.githubcopilot.com/mcp';
  if (!allowed) throw new Error(`unexpected external request: ${url.href}`);
  const headers = new Headers(init?.headers);
  headers.set('x-original-url', url.href);
  return originalFetch(`http://127.0.0.1:${upstreamPort}/upstream`, { ...init, headers });
}) as typeof fetch;

const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-r1-final-'));
const host = createHost({ cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-r1-final', dataRoot: path.join(root, 'host'), projectsRoot: path.join(root, 'projects'), staticUiRoot: path.join(process.cwd(), 'dist'), externalCloudReceiverReady: async () => ({ ready: true, configured: true, checkedAt: new Date().toISOString() }) });
await host.ready;
await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(0, '127.0.0.1', resolve); });
const hostPort = (host.server.address() as { port: number }).port;
const base = `http://127.0.0.1:${hostPort}`;
const headers = { 'content-type': 'application/json', 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` };
const request = async (route: string, method = 'GET', body?: unknown) => {
  const response = await originalFetch(base + route, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const text = await response.clone().text();
  if (!response.ok) throw new Error(`${method} ${route} -> ${response.status}: ${text}`);
  return JSON.parse(text);
};

const saved = await request('/api/service-connections/github', 'PUT', { expectedRevision: 0, config: { scopes: ['read'], repositories: [REPO] }, credentials: { accessToken: 'synthetic-r1-final-pat' } });
const verified = await request('/api/service-connections/github/verify', 'POST', { expectedRevision: saved.connection.revision });
await request('/api/configuration', 'PUT', { name: '合成复核模型', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:9/v1', model: 'synthetic-r1-final', apiKey: 'synthetic-r1-final-key' });
const enterprise = await request('/api/studio/enterprises', 'POST', { name: '独立复核企业' });
const createdProject = await request('/api/projects', 'POST', { name: '独立复核项目', enterpriseId: enterprise.id });
const createdTask = await request(`/api/projects/${createdProject.project.id}/tasks`, 'POST', { name: '四店资料一致性核查' });
await request(`/api/projects/${createdProject.project.id}/tasks/${createdTask.task.id}/service-connections/github`, 'PUT', { enabled: true, scopes: ['read'], expectedConnectionRevision: verified.connection.revision });

console.log(`PRODUCT_URL=${base}`);
console.log(`PROJECT_ID=${createdProject.project.id}`);
console.log(`TASK_ID=${createdTask.task.id}`);
console.log(`MODE=${MODE}`);
console.log('READY');

process.on('SIGTERM', async () => {
  try { await host.close(); } finally { upstream.closeAllConnections(); upstream.close(); process.exit(0); }
});
await new Promise(() => {});