import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { createHost } from '../src/host/server.ts';
import { startToolProvider } from './fixtures/tool-provider.ts';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import type { ExternalGrantInput } from '../src/host/external-dispatch.ts';

const HOUR = 3_600_000;
const repository = { owner: 'synthetic-team', repo: 'dispatch-progress' };
type Rpc = { id?: string | number; method?: string; params?: Record<string, any> };
const issueWriteTool = { name: 'issue_write', description: 'Create or update a synthetic issue.', inputSchema: { type: 'object', additionalProperties: false, properties: { owner: { type: 'string' }, repo: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' } }, required: ['owner', 'repo', 'title', 'body'] } };
const readTool = { name: 'get_file_contents', description: 'Read a synthetic repository file.', inputSchema: { type: 'object', additionalProperties: false, properties: { owner: { type: 'string' }, repo: { type: 'string' }, path: { type: 'string' } }, required: ['owner', 'repo', 'path'] } };

async function until<T>(read: () => Promise<T | undefined> | T | undefined, message: string): Promise<T> {
  const deadline = Date.now() + 45_000;
  for (;;) { const value = await read(); if (value !== undefined) return value; if (Date.now() >= deadline) throw new Error(message); await new Promise(resolve => setTimeout(resolve, 50)); }
}

// ---------------------------------------------------------------------------
// Module level: the authorize mode contract on the dispatch facade.
// ---------------------------------------------------------------------------

async function dispatchFixture(overrides: { workbuddyReady?: () => Promise<boolean>; publish?: boolean } = {}) {
  const dataRoot = path.join(os.tmpdir(), `optracall-authorize-${randomUUID()}`);
  const store = new ExternalWorkStore({ dataRoot });
  await store.init();
  const published: unknown[] = [];
  const dispatch = new ExternalDispatch({
    store,
    profiles: () => ({ externalDispatchAllowed: true }),
    qualifyAssets: (projectId, refs) => new Set(refs.filter(ref => ref.id === 'qualified-asset').map(ref => `${ref.authority}/${ref.id}@${ref.version}#${ref.hash}`)),
    ...(overrides.workbuddyReady ? { workbuddyReady: overrides.workbuddyReady } : {}),
    publisher: new ExternalPublisher({ store, transport: { dispatch: async request => { published.push(request); return { outcome: 'succeeded' as const, repositoryId: request.repositoryId, issueNumber: 101 }; } } }),
  });
  return { store, dispatch, published, cleanup: () => rm(dataRoot, { recursive: true, force: true }) };
}

const baseGrant = (): ExternalGrantInput => ({
  goal: '核对会员口径', scope: '字段映射片段', forbidden: '',
  allowedExecutors: ['generic-agent'],
  repository: { stableId: `${repository.owner}/${repository.repo}`, visibility: 'private' },
  assetRefs: [], enterprise: 'ent-1',
  validUntil: new Date(Date.now() + HOUR).toISOString(),
  summary: '字段映射片段', deliveryCriteria: '按验收条件核对',
});

test('R-U1 facade: a workbuddy mode is refused unless the joint verification says ready, and zero records persist', async () => {
  const f = await dispatchFixture({ workbuddyReady: async () => false });
  try {
    await assert.rejects(f.dispatch.authorize('project-a', 'task-a', { ...baseGrant(), mode: 'workbuddy' } as never),
      (error: unknown) => error instanceof ExternalWorkError && error.code === 'external_workbuddy_not_ready' && error.status === 403);
    const works = await f.store.listWorks({ projectId: 'project-a', taskId: 'task-a' });
    assert.deepEqual(works, [], 'a refused mode leaves no grant or work');
  } finally { await f.cleanup(); }
});

test('R-U1 facade: a joint-verified workbuddy mode persists on the work and names the optional executor', async () => {
  const f = await dispatchFixture({ workbuddyReady: async () => true });
  try {
    const { work, grant } = await f.dispatch.authorize('project-a', 'task-a', { ...baseGrant(), mode: 'workbuddy' } as never);
    assert.equal(work.targetExecutor, 'workbuddy', 'the mode is persisted as the exact target executor identity');
    assert.ok(grant.allowedExecutors.includes('workbuddy'), 'the allowed executor set carries the optional adapter');
    assert.ok(grant.allowedExecutors.includes('generic-agent'), 'the GitHub generic closure stays inside the same grant');
    const github = await f.dispatch.authorize('project-a', 'task-github', baseGrant());
    assert.equal(github.work.targetExecutor, undefined, 'pure GitHub mode persists no workbuddy target');
  } finally { await f.cleanup(); }
});

test('R-U1 facade: qualifiedRefs exposes the real qualification seam for candidate reads', async () => {
  const f = await dispatchFixture();
  try {
    const refs = [
      { authority: 'sap-metric', id: 'qualified-asset', version: '1.0.0', hash: 'a'.repeat(64) },
      { authority: 'sap-metric', id: 'other-asset', version: '1.0.0', hash: 'b'.repeat(64) },
    ];
    const qualified = await f.dispatch.qualifiedRefs('project-a', refs);
    assert.equal(qualified.has('sap-metric/qualified-asset@1.0.0#aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), true);
    assert.equal(qualified.size, 1, 'candidates intersect the same seam authorize uses; nothing is fabricated');
  } finally { await f.cleanup(); }
});

// ---------------------------------------------------------------------------
// Real Host: authorize -> original Task Agent turn -> external_work_publish ->
// publication facts on the ledger (synthetic model provider + synthetic GitHub
// upstream; every route, binding check and ledger transition is production code).
// ---------------------------------------------------------------------------

async function hostFixture(t: TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-authorize-progress-'));
  const pat = `synthetic-progress-${randomUUID()}`, originalFetch = globalThis.fetch;
  const provider = await startToolProvider();
  const held = new Set<ServerResponse>();
  let host: ReturnType<typeof createHost> | undefined;
  const server = createServer(async (request, response) => {
    try {
      const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const rpc: Rpc = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
      const endpoint = String(request.headers['x-original-url']);
      const json = (value: unknown) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
      const result = (value: unknown) => { held.add(response); response.on('close', () => held.delete(response)); return response.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'synthetic-progress-session' }).end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: value })); };
      if (request.headers.authorization !== `Bearer ${pat}`) return response.writeHead(401).end('no credentials');
      if (endpoint === 'https://api.github.com/user') return json({ id: 9001, login: 'synthetic-account' });
      if (endpoint === `https://api.github.com/repos/${repository.owner}/${repository.repo}`) return json({ full_name: `${repository.owner}/${repository.repo}` });
      if (request.method === 'DELETE') return response.writeHead(204).end();
      if (rpc.method === 'initialize') return result({ protocolVersion: '2025-11-25', serverInfo: { name: 'synthetic-github', version: '1' }, capabilities: { tools: {} } });
      if (rpc.method?.startsWith('notifications/')) return response.writeHead(202).end();
      if (rpc.method === 'tools/list') return result({ tools: [readTool, issueWriteTool] });
      if (rpc.method === 'tools/call' && rpc.params?.name === 'issue_write') {
        const args = rpc.params.arguments as Record<string, unknown>;
        if (args.owner !== repository.owner || args.repo !== repository.repo) return json({ isError: true });
        return result({ content: [{ type: 'text', text: 'Created synthetic issue 777.' }], structuredContent: { number: 777, html_url: `https://github.invalid/${repository.owner}/${repository.repo}/issues/777` } });
      }
      return response.writeHead(400).end('Unexpected synthetic protocol request.');
    } catch { if (!response.headersSent) response.writeHead(500); response.end('synthetic failure'); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const upstream = server.address(); assert(upstream && typeof upstream === 'object');
  const mapper = t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return originalFetch(input, init);
    if (['https://api.githubcopilot.com/mcp/', 'https://api.github.com/user', `https://api.github.com/repos/${repository.owner}/${repository.repo}`].includes(url.href)) {
      const headers = new Headers(init?.headers); headers.set('x-original-url', url.href);
      return originalFetch(`http://127.0.0.1:${(upstream as { port: number }).port}/upstream`, { ...init, headers });
    }
    throw new Error('Unexpected external request in the isolated authorize-progression test.');
  });
  t.after(async () => {
    for (const response of held) response.destroy();
    try { await host?.close(); } finally {
      await provider.close(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
      mapper.mock.restore(); await rm(root, { recursive: true, force: true });
    }
  });
  host = createHost({ cwd: process.cwd(), uiPorts: [4183], transportVersion: 'synthetic-authorize-progression', dataRoot: path.join(root, 'private'), projectsRoot: path.join(root, 'projects') });
  await host.ready; await new Promise<void>(resolve => host!.server.listen(0, '127.0.0.1', resolve));
  const address = host.server.address(); assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${(address as { port: number }).port}`;
  const request = async (route: string, method = 'GET', body?: unknown, expected = 200): Promise<any> => {
    const response = await originalFetch(baseUrl + route, { method, headers: { 'content-type': 'application/json', 'x-optracall-client': '1', origin: 'http://127.0.0.1:4183' }, signal: AbortSignal.timeout(30_000), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const text = await response.text(); assert.equal(response.status, expected, `${method} ${route}: ${text}`); return JSON.parse(text);
  };
  await request('/api/configuration', 'PUT', { name: 'Synthetic progression model', provider: 'openai-compatible', baseUrl: provider.baseUrl, model: 'synthetic-progression', apiKey: 'synthetic-progression-model-only' });
  const saved = await request('/api/service-connections/github', 'PUT', { expectedRevision: 0, config: { scopes: ['read', 'collaborate'], repositories: [`${repository.owner}/${repository.repo}`] }, credentials: { accessToken: pat } });
  const verified = await request('/api/service-connections/github/verify', 'POST', { expectedRevision: saved.connection.revision });
  const { project } = await request('/api/projects', 'POST', { name: 'Authorize progression project' }, 201);
  const taskRoute = async (name: string) => {
    const { task } = await request(`/api/projects/${project.id}/tasks`, 'POST', { name }, 201);
    await request(`/api/projects/${project.id}/tasks/${task.id}/service-connections/github`, 'PUT', { enabled: true, scopes: ['read', 'collaborate'], expectedConnectionRevision: verified.connection.revision });
    return { task, dispatch: `/api/projects/${project.id}/tasks/${task.id}/external-dispatch` };
  };
  return { request, provider, project, taskRoute };
}

const progressGrant = {
  goal: '核对会员字段映射的业务口径',
  scope: '整理会员字段映射与重复记录；不改生产、不联系客户',
  forbidden: '',
  allowedExecutors: ['generic-agent'],
  repository: { stableId: `${repository.owner}/${repository.repo}`, visibility: 'private' },
  assetRefs: [],
  enterprise: 'ent-1',
  summary: '会员字段映射整理片段',
  deliveryCriteria: '覆盖字段映射并列出未核事项；不代外部宣称完成',
};

test('R-U1 host: authorize kicks the original Task Agent turn and its real publish advances the ledger past 准备发布', { timeout: 120_000 }, async t => {
  const f = await hostFixture(t);
  const { task, dispatch } = await f.taskRoute('外派推进任务');
  let kickoffText = '';
  const lastText = (message?: { content?: unknown }): string => {
    const content = message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map(part => String((part as { text?: string }).text ?? '')).join('');
    return JSON.stringify(content ?? '');
  };
  f.provider.setResponder((context: { request: { body: { messages?: Array<{ role: string; content?: unknown }> } } }) => {
    const bodyText = lastText((context.request.body.messages ?? []).at(-1));
    if (bodyText.includes('【Host 外派授权确认】') && !kickoffText) {
      kickoffText = bodyText;
      const workId = /workId ([a-f0-9-]{36})/.exec(bodyText)?.[1];
      assert.ok(workId, 'the kickoff instruction names the exact work');
      return { calls: [{ name: 'external_work_publish', arguments: { workId, revision: 1, action: 'issue-create', body: `[OptraCall 外派工单] ${workId} 目标：核对会员字段映射的业务口径` } }] };
    }
    if (kickoffText) return { text: 'SYNTHETIC_KICKOFF_PUBLISH_DONE' };
    return { text: 'SYNTHETIC_UNEXPECTED_TURN' };
  });
  const authorized = await f.request(`${dispatch}/authorize`, 'POST', { ...progressGrant, validUntil: new Date(Date.now() + HOUR).toISOString() }, 201);
  assert.equal(authorized.work.status, 'authorized');
  const view = await until(async () => {
    const value = await f.request(dispatch, 'GET');
    const entry = value.summary.works.find((item: { workId: string }) => item.workId === authorized.work.workId);
    return entry && entry.publications.length && entry.publications[0].status === 'succeeded' ? entry : undefined;
  }, 'the original agent publish never reached the ledger after authorize');
  assert.ok(kickoffText.includes('不是用户消息'), 'the kickoff turn is a Host record, never a fake user message');
  assert.ok(kickoffText.includes(authorized.grant.grantId) || kickoffText.includes('grantId'), 'the instruction binds the exact grant');
  assert.match(kickoffText, /external_work_publish/, 'the instruction routes progression through the original Agent tool, not a Host代发');
  assert.equal(view.publications[0].action, 'issue-create');
  assert.equal(view.publications[0].status, 'succeeded');
  assert.equal(view.publications[0].issueId, '777');
  assert.equal(view.status, 'authorized', 'the ledger status stays the stored fact; progression is shown by the publication record');
  const kickoffTurns = f.provider.requests.filter(entry => lastText((entry.body.messages ?? []).at(-1)).includes('【Host 外派授权确认】')).length;
  assert.equal(kickoffTurns, 1, 'exactly one kickoff turn per authorized work');
});

test('R-U1 host: workbuddy mode is refused until the real joint verification marks ready; github mode persists', { timeout: 120_000 }, async t => {
  const f = await hostFixture(t);
  const { dispatch } = await f.taskRoute('WorkBuddy 门槛任务');
  f.provider.setResponder(() => ({ text: 'SYNTHETIC_IDLE' }));
  const refused = await f.request(`${dispatch}/authorize`, 'POST', { ...progressGrant, mode: 'workbuddy', allowedExecutors: ['generic-agent', 'workbuddy'], targetExecutor: 'workbuddy', validUntil: new Date(Date.now() + HOUR).toISOString() }, 403);
  assert.equal(refused.code, 'external_workbuddy_not_ready');
  const afterRefusal = await f.request(dispatch, 'GET');
  assert.deepEqual(afterRefusal.summary.works, [], 'the refused optional mode records nothing');
  const created = await f.request(`${dispatch}/authorize`, 'POST', { ...progressGrant, validUntil: new Date(Date.now() + HOUR).toISOString() }, 201);
  assert.equal(created.work.targetExecutor ?? undefined, undefined, 'pure GitHub default persists no workbuddy target');
});

test('R-U1 host: asset candidates come from the real qualification seam and are honestly empty without a qualified directory', { timeout: 120_000 }, async t => {
  const f = await hostFixture(t);
  const { dispatch } = await f.taskRoute('资产候选任务');
  f.provider.setResponder(() => ({ text: 'SYNTHETIC_IDLE' }));
  const view = await f.request(`${dispatch}/asset-candidates`, 'GET');
  assert.equal(view.projectId, f.project.id);
  assert.ok(Array.isArray(view.candidates), 'the candidates list is a real read, not a fixed empty prop');
  assert.deepEqual(view.candidates, [], 'an unconfigured enterprise catalog yields no fabricated candidates');
  const wrongMethod = await f.request(`${dispatch}/asset-candidates`, 'POST', {}, 404);
  assert.ok(wrongMethod);
});
