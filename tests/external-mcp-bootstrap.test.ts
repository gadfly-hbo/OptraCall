import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fetch as undiciFetch, Agent } from 'undici';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createHost } from '../src/host/server.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { createMetricLibrary } from '../extensions/business-plugins/metric-factory/library/store.ts';
import { preparePublication } from '../extensions/business-plugins/metric-factory/sap/validate.ts';
import { EnterpriseScopeStore } from '../src/host/enterprise-scope-store.ts';
import { EnterpriseMaterialsStore } from '../src/host/enterprise-materials-store.ts';
import { ProjectStore } from '../src/host/project-store.ts';
import { createStudioFeature } from '../src/host/studio-host.ts';
import { createOriginalAssetReader, externalMcpCallScope } from '../src/host/external-mcp/original-asset-reader.ts';
import { createResumeTimerRegistry } from '../src/host/external-mcp/bootstrap.ts';
import type { ExternalMcpClientRegistration } from '../src/host/external-mcp/types.ts';
import type { OriginalAssetReaderHost } from '../src/host/external-mcp/original-asset-reader.ts';
import type { SemanticContextService } from '../src/host/semantic-context-service.ts';
import type { ExternalAssetRef, ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';

// R-W2（Issue #155 返工）：受保护远端 MCP/OAuth 与原资产 reader 装配进产品启动。
// 真实 Host（createHost in-process，与 scripts/host-entry 同一产品入口函数）＋真实台账
// ExternalWorkStore＋真实原资产接缝（metric library / EnterpriseMaterialsStore / Studio
// analysisOnly port）＋通用 MCP 客户端经真实 TLS/OAuth/Bearer 完成
// claim→asset.read→delivery 分块保全闭环。合成证书/客户端/企业/资产内容，
// 不访问真实公网、账号或 WorkBuddy。spec §7 / AB07/AB08/AB09/AB10。

const execFileAsync = promisify(execFile);
const UI_PORT = 4183;
const MANAGEMENT_TOKEN = 'synthetic-rw2-management-token';
const SIGNING_KEY = 'synthetic-rw2-signing-key';
const VERIFIER = 'rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr2';
const EXEC_A = 'rw2-executor-a';
const EXEC_B = 'rw2-executor-b';
const clients: ExternalMcpClientRegistration[] = [
  { clientId: EXEC_A, redirectUris: ['https://exec-a.example.invalid/cb'], scopes: ['mcp'] },
  { clientId: EXEC_B, redirectUris: ['https://exec-b.example.invalid/cb'], scopes: ['mcp'] },
];
const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const iso = (ms: number) => new Date(ms).toISOString();
const insecureDispatcher = new Agent({ connect: { rejectUnauthorized: false } });
const insecureFetch = ((url: string | URL, init?: RequestInit) => undiciFetch(url, { ...init, dispatcher: insecureDispatcher } as never)) as unknown as typeof fetch;

let tlsMaterial: { key: string; cert: string };
test.before(async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'optracall-rw2-tls-'));
  await execFileAsync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-keyout', path.join(directory, 'key.pem'), '-out', path.join(directory, 'cert.pem'),
    '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost']);
  tlsMaterial = { key: readFileSync(path.join(directory, 'key.pem'), 'utf8'), cert: readFileSync(path.join(directory, 'cert.pem'), 'utf8') };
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

async function connect(origin: string, token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}` } }, fetch: insecureFetch });
  const client = new Client({ name: 'synthetic-rw2-client', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

async function expectOk(client: Client, tool: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const call = await client.callTool({ name: tool, arguments: args });
  assert.equal(call.isError, undefined, `${tool} must succeed, got: ${JSON.stringify(call.structuredContent ?? call.content)}`);
  return call.structuredContent as Record<string, unknown>;
}

async function denialText(client: Client, tool: string, args: Record<string, unknown>): Promise<string> {
  const call = await client.callTool({ name: tool, arguments: args });
  assert.equal(call.isError, true, `${tool} must be denied, got: ${JSON.stringify(call.structuredContent ?? call.content)}`);
  return JSON.stringify(call.content ?? call.structuredContent);
}

const HOST_CONFIGURATION = { id: 'synthetic', revision: 1, name: 'Synthetic', provider: 'synthetic', model: 'synthetic', baseUrl: 'http://127.0.0.1:1' };
const ENTERPRISE_BODY = '会员＝已注册且存在有效门店关系的账号。RW2_ENTERPRISE_SENTINEL';

interface ProductFixture { host: ReturnType<typeof createHost>; dataRoot: string; origin: string; projectId: string; taskId: string;
  metricRef: ExternalAssetRef; enterpriseRef: ExternalAssetRef; metricBody: string; published: { id: string; version: string; bytesSha256: string; metricNames: readonly string[] };
  scopes: EnterpriseScopeStore; enterpriseId: string; foreignEnterpriseId: string; store: ExternalWorkStore;
  clientA: Client; clientB: Client; workIds: Record<string, string>; claims: Record<string, { claimId: string; epoch: number }> }

async function seedWork(store: ExternalWorkStore, seed: { grant: WorkGrant; work: ExternalWork }): Promise<void> {
  await store.createGrantWithWork(seed.grant, seed.work);
  const attempt = await store.recordPublication({ workId: seed.work.workId, revision: seed.work.revision, action: 'issue-create', bodyHash: sha(`issue-${seed.work.workId}`) });
  await store.transitionPublication(attempt.operationId, 'submitted', { expectedStatus: 'prepared' });
  await store.transitionPublication(attempt.operationId, 'succeeded', { expectedStatus: 'submitted', resultRef: { repositoryId: 'synthetic-repo/private-audit', issueId: '77' } });
}

async function productFixture(t: { after(fn: () => Promise<void>): void }): Promise<ProductFixture> {
  const scratch = await mkdtemp(path.join(tmpdir(), 'optracall-rw2-host-'));
  const dataRoot = path.join(scratch, 'host'), projectsRoot = path.join(scratch, 'projects');
  let closed = false;
  t.after(async () => { if (!closed) await host.close().catch(() => {}); await rm(scratch, { recursive: true, force: true }).catch(() => {}); });
  // 产品启动入口：createHost（与 scripts/host-entry / main.ts 相同装配函数）挂载受保护 MCP。
  const host = createHost({ cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-rw2-bootstrap', dataRoot, projectsRoot,
    externalMcp: { tls: tlsMaterial, signingKey: SIGNING_KEY, managementApprovalToken: MANAGEMENT_TOKEN, clients, port: 0 } });
  await host.ready;
  await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(0, '127.0.0.1', resolve); });
  const mcpEntry = host.externalMcp;
  assert.ok(mcpEntry, 'createHost must assemble the protected MCP entry when options.externalMcp is given');
  const mcp = await mcpEntry.ready;
  assert.ok(mcp.origin.startsWith('https://'), 'the protected MCP entry must serve HTTPS');
  const project = await host.projects.create({ name: '合成外派闭环项目', configuration: HOST_CONFIGURATION });
  const task = await host.projects.createTask(project.id, { name: '会员口径核对' });
  // 真实原资产：发布到 Host 资产库的 SAP 指标与企业资料（原 Store，非 reader 私有副本）。
  const library = createMetricLibrary(path.join(dataRoot, 'metric-assets'));
  const draft = readFileSync(new URL('../extensions/business-plugins/metric-factory/fixtures/membership-repurchase@1.0.0.draft.yaml', import.meta.url));
  const published = library.publish(preparePublication(draft), 'synthetic-rw2');
  const scopes = new EnterpriseScopeStore(dataRoot);
  const enterprise = scopes.create({ name: '合成企业甲' });
  const foreign = scopes.create({ name: '合成企业乙' });
  scopes.associateProject(project.id, enterprise.id);
  scopes.associateAsset('sap-metric', published.id, enterprise.id);
  const materials = new EnterpriseMaterialsStore(dataRoot);
  const material = await materials.create({ title: '合成会员定义', body: ENTERPRISE_BODY });
  await materials.enable(material.material.id, material.material.version);
  scopes.associateAsset('enterprise', material.material.id, enterprise.id);
  const metadata = await materials.referenceIndex({ readOnly: true });
  const materialRow = metadata.materials.find(item => item.materialId === material.material.id)!;
  const revisionRow = materialRow.revisions.find(item => item.revisionId === materialRow.activeRevisionId)!;
  const metricRef: ExternalAssetRef = { authority: 'sap-metric', id: published.id, version: published.version, hash: published.bytesSha256 };
  const enterpriseRef: ExternalAssetRef = { authority: 'enterprise', id: materialRow.materialId, version: revisionRow.revisionId, hash: revisionRow.bodySha256 };
  const skillRef: ExternalAssetRef = { authority: 'skill-script', id: 'synthetic-skill', version: 'v1', hash: sha('skill-payload') };
  const store = new ExternalWorkStore({ dataRoot });
  await store.init();
  const validFrom = Date.now();
  const grantFor = (grantId: string, assetRefs: ExternalAssetRef[], ent: string): WorkGrant => ({
    grantId, grantVersion: 1, projectId: project.id, taskId: task.id,
    goal: '核对四店会员口径并交回差异表', scope: '读取获准资产核对定义', forbidden: '不改生产、不外发数据',
    allowedExecutors: [EXEC_A, EXEC_B], repository: { stableId: 'synthetic-repo/private-audit', visibility: 'private' },
    assetRefs, enterprise: ent, validFrom: iso(validFrom), validUntil: iso(validFrom + 48 * 3_600_000),
    resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: true, createdAt: iso(validFrom),
  });
  const workFor = (workId: string, grantId: string, assetRefs: ExternalAssetRef[]): ExternalWork => ({
    workId, projectId: project.id, taskId: task.id, revision: 1, summary: '会员口径差异表', deliveryCriteria: '差异表＋准确资产引用＋未完成项',
    inputs: assetRefs, grantId, grantVersion: 1, status: 'authorized', createdAt: iso(validFrom), updatedAt: iso(validFrom),
  });
  const workIds = { main: randomUUID(), foreign: randomUUID(), skill: randomUUID() };
  const grants: Record<string, WorkGrant> = {
    main: grantFor(randomUUID(), [metricRef, enterpriseRef], enterprise.id),
    foreign: grantFor(randomUUID(), [metricRef], foreign.id),
    skill: grantFor(randomUUID(), [metricRef, skillRef], enterprise.id),
  };
  for (const key of ['main', 'foreign', 'skill'] as const) {
    await seedWork(store, { grant: grants[key], work: workFor(workIds[key], grants[key].grantId, grants[key].assetRefs) });
  }
  const claims: Record<string, { claimId: string; epoch: number }> = {};
  const clientA = await connect(mcp.origin, await mintToken(mcp.origin, EXEC_A));
  const clientB = await connect(mcp.origin, await mintToken(mcp.origin, EXEC_B));
  const claimMain = await expectOk(clientA, 'work.claim', { workId: workIds.main });
  claims.main = { claimId: String(claimMain.claimId), epoch: Number(claimMain.epoch) };
  return { host, dataRoot, origin: mcp.origin, projectId: project.id, taskId: task.id, metricRef, enterpriseRef,
    metricBody: library.read(published.id, published.version).canonicalYaml, published, scopes, enterpriseId: enterprise.id, foreignEnterpriseId: foreign.id, store,
    clientA, clientB, workIds, claims };
}

test('R-W2 产品装配：/mcp 与 OAuth 发现端点在真实 Host 启动后可用且不再 404（AB09）', async t => {
  const f = await productFixture(t);
  const resource = await undiciFetch(`${f.origin}/.well-known/oauth-protected-resource`, { dispatcher: insecureDispatcher });
  assert.equal(resource.status, 200, 'protected-resource discovery must be served after product bootstrap');
  const resourceBody = await resource.json() as Record<string, unknown>;
  assert.equal(resourceBody.resource, `${f.origin}/mcp`);
  const asMeta = await (await undiciFetch(`${f.origin}/.well-known/oauth-authorization-server`, { dispatcher: insecureDispatcher })).json() as Record<string, unknown>;
  assert.equal(asMeta.issuer, f.origin);
  const notFound = await undiciFetch(`${f.origin}/api/projects`, { dispatcher: insecureDispatcher });
  assert.equal(notFound.status, 404, 'the Host API must never be reachable through the protected MCP entry');
  const bearerless = await undiciFetch(`${f.origin}/mcp`, { method: 'POST', dispatcher: insecureDispatcher, headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(bearerless.status, 401, '/mcp requires a server-verified Bearer');
  assert.match(String(bearerless.headers.get('www-authenticate') ?? ''), /resource_metadata=/);
  const approveUnauthorized = await undiciFetch(`${f.origin}/approve`, { method: 'POST', dispatcher: insecureDispatcher, headers: { 'content-type': 'application/json', 'x-optracall-management-token': 'wrong-token' }, body: JSON.stringify({ pendingId: 'x' }) });
  assert.equal(approveUnauthorized.status, 403, 'the management-plane guard must reject a non-trusted approval');
  // 主 Host 设置路由报告真实装配状态
  const settings = await (await fetch(`${'http://127.0.0.1:'}${(f.host.server.address() as { port: number }).port}/api/external-dispatch/settings`, { headers: { 'x-optracall-client': '1', origin: `http://127.0.0.1:${UI_PORT}` } })).json() as { core: { protectedMcp: { available: boolean; endpoint?: string; reason?: string } } };
  assert.equal(settings.core.protectedMcp.available, true, 'settings must report the mounted protected entry, not a hardcoded false');
  assert.equal(settings.core.protectedMcp.endpoint, f.origin);
});

test('R-W2 真实闭环：通用 MCP 客户端经 TLS/OAuth 完成 claim→真实原资产读取→分块交付保全（AB07/AB08/AB11）', async t => {
  const f = await productFixture(t);
  const tools = (await f.clientA.listTools()).tools.map(tool => tool.name);
  for (const required of ['work.claim', 'work.read', 'asset.catalog', 'asset.read', 'asset.read-source', 'asset.trace', 'delivery.begin', 'delivery.commit']) {
    assert.ok(tools.includes(required), `production bootstrap must register ${required}; got ${tools.join(',')}`);
  }
  const listed = await expectOk(f.clientA, 'work.read', {});
  const works = listed.works as Array<Record<string, unknown>>;
  assert.ok(works.some(work => work.workId === f.workIds.main));
  const catalog = await expectOk(f.clientA, 'asset.catalog', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch });
  const entries = catalog.entries as Array<Record<string, unknown>>;
  assert.equal(entries.length, 2, 'catalog returns exactly the allowlist entries qualified from the original stores');
  assert.ok(entries.every(entry => entry.state === 'available'));
  assert.ok(entries.every(entry => typeof entry.source === 'string' && (entry.source as string).length > 0 && entry.source !== 'unknown'));
  const readMetric = await expectOk(f.clientA, 'asset.read', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, ref: f.metricRef });
  assert.equal(readMetric.sha256, f.metricRef.hash, 'the reader must observe the exact published hash from the original metric library');
  assert.equal(readMetric.text, f.metricBody, 'the read body must come from the original Store content, byte-exact');
  const readEnterprise = await expectOk(f.clientA, 'asset.read', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, ref: f.enterpriseRef });
  assert.match(String(readEnterprise.text), /RW2_ENTERPRISE_SENTINEL/, 'enterprise material body is served from the original enterprise store');
  assert.equal(readEnterprise.sha256, f.enterpriseRef.hash);
  const sourcePage = await expectOk(f.clientA, 'asset.read-source', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, ref: f.enterpriseRef, location: { start: 0, end: 12 } });
  assert.equal(sourcePage.fragment, ENTERPRISE_BODY.slice(0, 12));
  assert.equal(sourcePage.sha256, f.enterpriseRef.hash);
  assert.ok(String(sourcePage.locator).length > 0, 'the source fragment carries an explicit locator');
  // 交付分块保全：真实 ExternalDeliveryPreservation 在 dataRoot/external-delivery 下原子保存。
  const bytes = Buffer.from('a'.repeat(524288) + 'b'.repeat(75712), 'utf8');
  const fileName = 'member-diff.csv';
  const began = await expectOk(f.clientA, 'delivery.begin', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, fileName, totalBytes: bytes.length, sha256: sha(bytes) });
  assert.equal(began.totalChunks, 2);
  const uploadId = String(began.uploadId), chunkBytes = Number(began.chunkBytes);
  const first = bytes.subarray(0, chunkBytes), second = bytes.subarray(chunkBytes);
  await expectOk(f.clientA, 'delivery.upload-chunk', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, uploadId, offset: 0, sha256: sha(first), bytesBase64: first.toString('base64') });
  await expectOk(f.clientA, 'delivery.upload-chunk', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, uploadId, offset: chunkBytes, sha256: sha(second), bytesBase64: second.toString('base64') });
  const committed = await expectOk(f.clientA, 'delivery.commit', { workId: f.workIds.main, revision: 1, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, idempotencyKey: randomUUID(),
    manifest: { files: [{ path: fileName, sha256: sha(bytes), bytes: bytes.length, uploadId }] },
    facts: { done: ['四店会员字段差异已列出'], notDone: ['业务系统写入（不在范围）'], failed: [], unknown: [] }, assetsUsed: [f.metricRef] });
  assert.equal(committed.preservation, 'preserved');
  const preserved = await f.store.getDelivery(String(committed.deliveryId));
  assert.ok(preserved && preserved.preservation === 'preserved');
  const storage = (preserved.storage ?? []) as Array<{ relativePath: string; sha256: string; bytes: number }>;
  assert.ok(storage.length >= 1, 'the Host assigned storage entries for the preserved bytes');
  for (const entry of storage) {
    const saved = await readFile(path.join(f.dataRoot, 'external-delivery', entry.relativePath));
    assert.equal(saved.length, bytes.length);
    assert.equal(sha(saved), sha(bytes), 'the bytes under dataRoot/external-delivery must equal the uploaded content');
  }
});

test('R-W2 交集拒绝：未领取、错版/错 hash、越权 principal、跨企业与不支持 authority 均明确拒绝且不泄露正文（AB07/AB08/AB10）', async t => {
  const f = await productFixture(t);
  // 未领取者（EXEC_B 无领取）读取主工作资产 → 无领取拒绝，不给元信息。
  const foreignRead = await denialText(f.clientB, 'asset.read', { workId: f.workIds.main, claimId: '00000000-0000-4000-8000-000000000000', epoch: 1, ref: f.metricRef });
  assert.match(foreignRead, /external_asset_no_claim/);
  const foreignClaim = await denialText(f.clientB, 'work.claim', { workId: f.workIds.main });
  assert.match(foreignClaim, /external_claim_conflict|external_work_claim/, 'a second executor cannot claim an already-claimed work');
  // 错版不落 latest、错 hash 明确冲突。
  const wrongVersion = await denialText(f.clientA, 'asset.read', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, ref: { ...f.metricRef, version: '9.9.9' } });
  assert.match(wrongVersion, /external_asset_version_missing/);
  const wrongHash = await denialText(f.clientA, 'asset.read', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, ref: { ...f.metricRef, hash: sha('other') } });
  assert.match(wrongHash, /external_asset_hash_mismatch|external_asset_hash_required/);
  const outOfAllowlist = await denialText(f.clientA, 'asset.read', { workId: f.workIds.main, claimId: f.claims.main.claimId, epoch: f.claims.main.epoch, ref: { authority: 'sap-metric', id: 'not-granted', version: '1.0.0', hash: sha('x') } });
  assert.match(outOfAllowlist, /external_asset_not_allowlisted/);
  // 跨企业：grant 绑定到另一企业 → 每次读取复核企业归属。
  const foreignClaim2 = await expectOk(f.clientA, 'work.claim', { workId: f.workIds.foreign });
  const mismatch = await denialText(f.clientA, 'asset.read', { workId: f.workIds.foreign, claimId: String(foreignClaim2.claimId), epoch: Number(foreignClaim2.epoch), ref: f.metricRef });
  assert.match(mismatch, /external_asset_enterprise_mismatch/);
  // 不支持的 authority 不进目录、读取明确拒绝（Skill/脚本分发不因本服务开放）。
  const skillClaim = await expectOk(f.clientA, 'work.claim', { workId: f.workIds.skill });
  const skillCatalog = await expectOk(f.clientA, 'asset.catalog', { workId: f.workIds.skill, claimId: String(skillClaim.claimId), epoch: Number(skillClaim.epoch) });
  const skillEntries = skillCatalog.entries as Array<Record<string, unknown>>;
  assert.equal(skillEntries.length, 1, 'non-shared authorities are filtered before the directory is returned');
  assert.equal((skillEntries[0]!.ref as ExternalAssetRef).authority, 'sap-metric');
  const skillRead = await denialText(f.clientA, 'asset.read', { workId: f.workIds.skill, claimId: String(skillClaim.claimId), epoch: Number(skillClaim.epoch), ref: { authority: 'skill-script', id: 'synthetic-skill', version: 'v1', hash: sha('skill-payload') } });
  assert.match(skillRead, /external_asset_authority_unsupported/);
  // 只读面：不存在 reason/pack-read/写图/修订/发布类工具（AB10）。
  const tools = (await f.clientA.listTools()).tools.map(tool => tool.name);
  assert.deepEqual(tools.filter(name => ['reason', 'pack-read', 'studio.write', 'save-asset', 'prepare-publication', 'contribute', 'write-report'].includes(name)), []);
  assert.ok(!tools.some(name => /^(studio|metric|graph)\./.test(name)), 'no write-capable namespaces are exposed by the bootstrap tool face');
});

test('R-W2 生命周期：host.close 关闭受保护 MCP 入口与续接 retry timer，不泄漏句柄', async t => {
  const scratch = await mkdtemp(path.join(tmpdir(), 'optracall-rw2-life-'));
  const dataRoot = path.join(scratch, 'host'), projectsRoot = path.join(scratch, 'projects');
  const host = createHost({ cwd: process.cwd(), uiPorts: [UI_PORT], transportVersion: 'synthetic-rw2-lifecycle', dataRoot, projectsRoot,
    externalMcp: { tls: tlsMaterial, signingKey: SIGNING_KEY, managementApprovalToken: MANAGEMENT_TOKEN, clients, port: 0 } });
  let hostClosed = false;
  t.after(async () => { if (!hostClosed) await host.close().catch(() => {}); await rm(scratch, { recursive: true, force: true }).catch(() => {}); });
  await host.ready;
  await new Promise<void>((resolve, reject) => { host.server.once('error', reject); host.server.listen(0, '127.0.0.1', resolve); });
  const mcpEntry = host.externalMcp;
  assert.ok(mcpEntry, 'createHost must assemble the protected MCP entry when options.externalMcp is given');
  const mcp = await mcpEntry.ready;
  assert.equal(mcpEntry.listening, true);
  const before = await undiciFetch(`${mcp.origin}/.well-known/oauth-authorization-server`, { dispatcher: insecureDispatcher });
  assert.equal(before.status, 200);
  await host.close();
  hostClosed = true;
  await assert.rejects(() => undiciFetch(`${mcp.origin}/.well-known/oauth-authorization-server`, { dispatcher: insecureDispatcher, signal: AbortSignal.timeout(3000) }),
    'the protected MCP port must stop accepting connections after host.close()');
  assert.equal(mcpEntry.listening, false);
  // coordinator retry timer 关闭入口：注册表是 server.ts 产品装配使用的同一实现。
  const registry = createResumeTimerRegistry();
  let fired = 0;
  const cancel = registry.schedule(10_000, () => { fired += 1; });
  assert.equal(registry.active(), 1);
  registry.cancelAll();
  assert.equal(registry.active(), 0);
  assert.equal(fired, 0, 'cancelAll must prevent a queued retry turn after host close');
  cancel();
  const delayed = registry.schedule(5, () => { fired += 1; });
  assert.equal(typeof delayed, 'function');
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(fired, 1, 'a scheduled retry that fired must self-remove from the registry');
  assert.equal(registry.active(), 0);
});

test('R-W2 原 reader：studio-source 沿 studio.port({analysisOnly:true}) 真实读取，资格撤回后不再返回正文', async t => {
  const scratch = await mkdtemp(path.join(tmpdir(), 'optracall-rw2-studio-'));
  const dataRoot = path.join(scratch, 'host'), projectsRoot = path.join(scratch, 'projects');
  const projects = new ProjectStore({ dataRoot, projectsRoot });
  await projects.init();
  t.after(async () => { await projects.close().catch(() => {}); await rm(scratch, { recursive: true, force: true }).catch(() => {}); });
  const project = await projects.create({ name: 'Synthetic studio reader', configuration: HOST_CONFIGURATION });
  const task = await projects.createTask(project.id, { name: 'Publish one formal source' });
  const enterpriseMaterials = new EnterpriseMaterialsStore(dataRoot);
  const studio = createStudioFeature({ dataRoot, projects, enterpriseMaterials, readBody: async () => ({}), mutate: async operation => operation(), running: () => false, closing: () => false, readTaskReply: async () => ({ text: 'SYNTHETIC_NATIVE_REPORT' }) });
  const enterprise = studio.enterpriseScopes.create({ name: 'Synthetic reader enterprise' });
  studio.enterpriseScopes.associateProject(project.id, enterprise.id);
  const context = { requestId: randomUUID(), sessionId: randomUUID(), toolCallId: randomUUID(), signal: new AbortController().signal, assertCurrent() {} };
  const port = studio.port(project.id, task.id);
  const created = await enterpriseMaterials.create({ title: 'Synthetic policy', body: 'One membership is a program-specific relationship.' });
  await enterpriseMaterials.enable(created.material.id, created.material.version);
  studio.enterpriseScopes.associateAsset('enterprise', created.material.id, enterprise.id);
  const catalog = (await port('catalog', {}, context)).details.result as { items: Array<{ id: string; ref?: { authority: string; locator?: string } }> };
  const sourceRef = catalog.items.find(item => item.id === created.material.id)!.ref!;
  const system = studio.store.create({ name: 'Reader foundation', projectId: project.id, taskId: task.id, enterpriseId: enterprise.id, goal: 'Reader fixture', topicTitle: 'Membership' });
  const body = JSON.stringify({ contentProfile: 'studio-foundation/1', items: [{ itemId: 'md.membership', kind: 'entity', definition: 'A program-specific qualification relationship.', sourceRef }] });
  const saved = (await port('save-asset', { systemId: system.id, payload: { kind: 'concept', title: 'Membership master model', body, scope: 'Reader enterprise scope', sources: [sourceRef], checks: [], readyForPublication: true } }, context)).details.result as { asset: { id: string } };
  const asset = studio.store.get(system.id).assets.find(item => item.id === saved.asset.id)!;
  const revision = asset.revisions.find(item => item.revision === asset.candidateRevision)!;
  const preview = (await port('prepare-publication', { systemId: system.id, payload: { assetIds: [saved.asset.id], summary: 'Reader formal publication', scope: 'Definition reference only' } }, context)).details.result as { preview: { id: string; fingerprint: string } };
  studio.store.confirmPublication(system.id, preview.preview.id, preview.preview.fingerprint);
  // 真实台账：该 reader 每次调用必须经当前 active claim 的 principal 解析工作上下文。
  const store = new ExternalWorkStore({ dataRoot });
  await store.init();
  const ref: ExternalAssetRef = { authority: 'studio-source', id: saved.asset.id, version: String(revision.revision), hash: revision.sha256 };
  const now = Date.now();
  const grantId = randomUUID(), workId = randomUUID();
  await seedWork(store, {
    grant: { grantId, grantVersion: 1, projectId: project.id, taskId: task.id, goal: '读取正式资产', scope: 'reader fixture', forbidden: 'none',
      allowedExecutors: [EXEC_A], repository: { stableId: 'synthetic-repo/private-audit', visibility: 'private' }, assetRefs: [ref], enterprise: enterprise.id,
      validFrom: iso(now), validUntil: iso(now + 3_600_000), resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: false, createdAt: iso(now) },
    work: { workId, projectId: project.id, taskId: task.id, revision: 1, summary: 'reader fixture', deliveryCriteria: 'fixture', inputs: [ref], grantId, grantVersion: 1, status: 'authorized', createdAt: iso(now), updatedAt: iso(now) },
  });
  await store.recordClaim({ workId, revision: 1, principal: EXEC_A, leaseDeadline: iso(now + 900_000) });
  const hostDeps: OriginalAssetReaderHost = {
    store,
    semantic: { query: async () => { throw new Error('semantic authority is not used by the studio-source path'); } } as unknown as SemanticContextService,
    studioPort: (projectId, taskId) => studio.port(projectId, taskId, { analysisOnly: true }),
    enterpriseCatalog: { catalog: (enterpriseId, projectId) => studio.enterpriseCatalog.catalog(enterpriseId, projectId) },
    enterpriseScope: studio.enterpriseScope, enterpriseScopes: studio.enterpriseScopes,
  };
  const { reader } = createOriginalAssetReader(hostDeps);
  const catalogResult = await externalMcpCallScope.run({ principal: EXEC_A, scopes: ['mcp'] }, () => reader.catalog([ref]));
  assert.equal(catalogResult.length, 1);
  assert.equal(catalogResult[0].sha256, revision.sha256, 'the reader observes the exact published revision hash from the original Studio store');
  assert.match(catalogResult[0].source, /Studio/);
  const read = await externalMcpCallScope.run({ principal: EXEC_A, scopes: ['mcp'] }, () => reader.read(ref));
  assert.equal(read.sha256, revision.sha256);
  assert.match(read.body, /md\.membership/, 'the body comes from the original published Studio source, not a shadow copy');
  assert.ok(read.limitations.length >= 0);
  const fragment = await externalMcpCallScope.run({ principal: EXEC_A, scopes: ['mcp'] }, () => reader.readSource(ref, { start: 0, end: 16 }));
  assert.equal(fragment.fragment, Array.from(read.body).slice(0, 16).join(''), 'read-source location slices the exact original body without substitution');
  assert.ok(fragment.locator.length > 0 && fragment.sha256 === revision.sha256);
  // 撤回正式资格（markAssetIssue → restricted）后：目录剔除、读取拒绝，不返回迟到正文。
  studio.store.markAssetIssue(system.id, saved.asset.id, 'synthetic withdrawal');
  const afterIssueCatalog = await externalMcpCallScope.run({ principal: EXEC_A, scopes: ['mcp'] }, () => reader.catalog([ref]));
  assert.deepEqual(afterIssueCatalog, [], 'a withdrawn formal source is filtered before the directory returns');
  await assert.rejects(() => externalMcpCallScope.run({ principal: EXEC_A, scopes: ['mcp'] }, () => reader.read(ref)), (error: unknown) => (error as { code?: string }).code === 'external_asset_qualification_revoked');
  // 无认证 principal 的调用一律拒绝（reader 只认服务端核验主体）。
  await assert.rejects(() => reader.read(ref), (error: unknown) => ['external_asset_principal_unbound', 'external_asset_no_claim'].includes(String((error as { code?: string }).code)));
});
