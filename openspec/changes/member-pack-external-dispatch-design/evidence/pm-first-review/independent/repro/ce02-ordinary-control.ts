/**
 * Issue #170 隔离安全反例与既有权限合同复现套件（仅只读验证，不修改任何产品源码或正式资产）
 *
 * 运行方式（在仓库根目录，Node v25.9.0，已按锁文件安装依赖）：
 *   node --test openspec/changes/member-pack-external-dispatch-design/counterexamples/reproduce-counterexamples.ts
 *
 * 约束声明：
 * - 100% 合成数据与隔离临时目录（os.tmpdir），测试结束后自动清理；
 * - 零真实凭据、零真实模型调用、零真实 GitHub 出站、零修改仓库源码/正式数据；
 * - 所有断言直接运行未修改的 src/ 生产模块与真实 in-process Host，区分已证事实与技术不可证明边界。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createHost } from '../../../../src/host/server.ts';
import { ExternalWorkStore } from '../../../../src/host/external-work-store.ts';
import { ExternalDispatch } from '../../../../src/host/external-dispatch.ts';
import { ExternalPublisher } from '../../../../src/host/external-publish.ts';
import { renderExternalWorkIssue } from '../../../../src/host/external-work-issue.ts';
import { renderExternalWorkControl } from '../../../../src/host/external-work-control.ts';
import { parseOptraCallWorkV2Register, parseOptraCallWorkV2Comment } from '../../../../src/host/external-work-v2.ts';
import { ServiceConnectionManager } from '../../../../src/host/service-connection-manager.ts';
import { createExternalResumeCoordinator } from '../../../../src/host/external-resume.ts';
import { buildAuthorizedDataView } from '../../../../src/host/member-pack-data-view.ts';
import type { ResourceAuthorizationGrant } from '../../../../extensions/business-plugins/studio/enterprise-pack.ts';
import type { ServiceConnection, ServiceTool } from '../../../../src/host/service-connection-types.ts';
import type { RemoteServiceInvoke } from '../../../../src/host/service-connection-mcp.ts';
import type { ExternalWork, WorkGrant } from '../../../../src/host/external-work-types.ts';
import { issueWriteSchema, commentSchema } from '../../../../tests/fixtures/github-issue-tools.ts';

const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const HOUR = 3_600_000;

async function startIsolatedHost(root: string) {
  const uiPort = 4183;
  const host = createHost({
    cwd: process.cwd(),
    uiPorts: [uiPort],
    transportVersion: 'issue-170-counterexample',
    dataRoot: path.join(root, 'data'),
    projectsRoot: path.join(root, 'projects'),
  });
  await new Promise<void>(resolve => host.server.listen(0, '127.0.0.1', resolve));
  const addr = host.server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const base = `http://127.0.0.1:${port}`;
  let sessionCookie = '';
  const req = async <T = any>(pathname: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown, extraHeaders?: Record<string, string>) => {
    const hdrs: Record<string, string> = {
      'x-optracall-client': '1',
      'content-type': 'application/json',
      origin: `http://127.0.0.1:${uiPort}`,
      ...(sessionCookie ? { cookie: sessionCookie } : {}),
      ...(extraHeaders ?? {}),
    };
    const res = await fetch(`${base}${pathname}`, {
      method,
      headers: hdrs,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    let json: any;
    try { json = JSON.parse(text); } catch { json = text; }
    const setCookie = res.headers.get('set-cookie') ?? '';
    if (setCookie.includes('optracall_op_ctx=')) {
      sessionCookie = setCookie.split(';')[0] ?? '';
    }
    return { status: res.status, json: json as T };
  };
  return {
    host,
    req,
    close: async () => { await host.close(); },
  };
}

// ---------------------------------------------------------------------------
// CE-01：零摘录不等于机械证明零明细外传（自由文本侧信道 vs 冻结后篡改防线）
// ---------------------------------------------------------------------------
test('CE-01: zero disclosures (disclosures: []) still allows detail-derived text inside goal/scope/summary/criteria to enter the frozen Issue and register block, whereas post-freeze smuggling and raw review.reason are blocked by v2', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'optracall-ce01-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const store = new ExternalWorkStore({ dataRoot: root });
  await store.init();
  const dispatchedBodies: string[] = [];
  const publisher = new ExternalPublisher({
    store,
    transport: {
      dispatch: async req => {
        dispatchedBodies.push(req.body);
        return { outcome: 'succeeded', repositoryId: req.repositoryId, issueNumber: 701 };
      },
    },
  });
  const enterpriseId = randomUUID();
  const projectId = randomUUID();
  const taskId = randomUUID();
  const dispatch = new ExternalDispatch({
    store,
    publisher,
    profiles: () => ({ externalDispatchAllowed: true }),
    qualifyAssets: () => new Set<string>(),
    cloudReceiverReady: () => ({ ready: true }),
    repositoryFact: async () => ({ visibility: 'private' }),
    trustedGithubBinding: async () => ({
      connectionId: 'conn-synthetic-1',
      accountId: '90210',
      accountLabel: 'synthetic-user',
      repositories: ['synthetic/demo-repo'],
    }),
    enterpriseDirectory: {
      get: id => (id === enterpriseId ? { id, name: '合成企业甲' } : undefined),
      enterpriseIdForProject: () => enterpriseId,
      associateProject: () => undefined,
    },
  });

  // Simulated detail rows read earlier by an allowlist Agent, smuggled into free-text fields
  // even when disclosures is explicitly [] (zero excerpts).
  const smuggledDetail = 'SYNTHETIC_DETAIL_EXFIL:member=M99812,store=星桥店,gmv=12800';
  const { grant, work } = await dispatch.authorize(projectId, taskId, {
    protocol: 'optracall-work/v2',
    goal: `核对复购脚本口径（样本参考：${smuggledDetail}）`,
    scope: '输出门店复购重算 Python 模板',
    forbidden: '禁止修改生产数据，禁止联系客户',
    summary: '门店复购重算模板',
    deliveryCriteria: '提交可复核说明与脚本',
    allowedExecutors: ['90210'],
    allowedGitHubAccounts: ['90210'],
    repository: { stableId: 'synthetic/demo-repo', visibility: 'private' },
    connection: { stableId: 'conn-synthetic-1', accountId: '90210' },
    enterprise: '',
    enterpriseId,
    assetRefs: [],
    inputs: [],
    disclosures: [], // ZERO EXCERPTS
    validUntil: new Date(Date.now() + 24 * HOUR).toISOString(),
  });

  assert.equal(grant.disclosures?.length, 0, 'grant really has zero disclosures');
  const frozenIssueBody = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const parsedRegister = parseOptraCallWorkV2Register(frozenIssueBody);

  // Proof 1 (Counterexample): Zero disclosures did NOT stop smuggled detail inside goal from reaching Issue & register JSON
  assert.ok(frozenIssueBody.includes(smuggledDetail), 'CE-01 proved: zero-excerpt Issue body contains smuggled detail from goal');
  assert.ok(parsedRegister.goal.includes(smuggledDetail), 'CE-01 proved: register JSON also carries smuggled detail from goal');

  // Proof 2 (Existing v2 strength): Post-freeze modification by Agent is strictly refused with 0 transport calls
  await assert.rejects(
    dispatch.publish(projectId, taskId, {
      workId: work.workId,
      revision: 1,
      action: 'issue-create',
      body: `${frozenIssueBody}\nEXTRA_SMUGGLED_AFTER_FREEZE`,
    }),
    (err: any) => err?.code === 'external_publication_disclosure_conflict',
  );
  assert.equal(dispatchedBodies.length, 0, 'post-freeze smuggling produces zero outbound transport calls');

  // Proof 3: Exact frozen template publishes once, and v2 control comment strips local review.reason
  const pub = await dispatch.publish(projectId, taskId, {
    workId: work.workId,
    revision: 1,
    action: 'issue-create',
    body: frozenIssueBody,
  });
  assert.equal(pub.attempt.status, 'succeeded');
  assert.equal(dispatchedBodies.length, 1);

  const { claim } = await store.recordClaim({
    workId: work.workId,
    revision: 1,
    principal: '90210',
    leaseDeadline: new Date(Date.now() + HOUR).toISOString(),
  });
  const manifestHash = sha('synthetic-delivery');
  const { delivery } = await store.recordPreservedDelivery({
    workId: work.workId,
    revision: 1,
    claimId: claim.claimId,
    epoch: claim.epoch,
    idempotencyKey: `ce01-${randomUUID()}`,
    manifestHash,
    preservation: 'preserved',
    storage: [{ logicalPath: 'r.md', relativePath: 'd/r.md', sha256: sha('ok'), bytes: 2 }],
    facts: { done: ['完成'], notDone: [], failed: [], unknown: [] },
  });
  const localSensitiveReason = 'LOCAL_SENSITIVE_DETAIL:星桥店真实毛利=88.4万';
  const review = await store.recordReview({
    workId: work.workId,
    deliveryId: delivery.deliveryId,
    decision: 'needs-supplement',
    reason: localSensitiveReason,
    deliveryHash: manifestHash,
  });
  const control = renderExternalWorkControl(grant, work, review);
  const parsedControl = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: '90210', body: control.body });
  assert.equal(parsedControl.action, 'supplement');
  assert.ok(!control.body.includes(localSensitiveReason), 'v2 control renderer strips local review.reason');
});

// ---------------------------------------------------------------------------
// CE-02：真实 Host 下 deny-detail 受限合同、建设 owner 例外、以及既有 disclosure-candidates 越界读取
// ---------------------------------------------------------------------------
test('CE-02: real Host proves construction-owner exception vs deny-detail restriction, AND reproduces the existing disclosure-candidates gap leaking enterprise material body on a restricted deny-detail project', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'optracall-ce02-'));
  const srv = await startIsolatedHost(root);
  t.after(async () => {
    await srv.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  // Configure synthetic model so tasks can be created cleanly
  const cfg = await srv.req('/api/configuration', 'PUT', {
    name: 'CE02 Synthetic',
    provider: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:1/v1',
    model: 'ce02-synthetic',
    apiKey: 'synthetic-only',
  });
  assert.equal(cfg.status, 200);

  // Create enterprise, construction-owner project, and consumer project
  const ent = await srv.req('/api/studio/enterprises', 'POST', { requestId: randomUUID(), name: '云杉合成零售' });
  assert.equal(ent.status, 201);
  const enterpriseId = ent.json.id;

  const createAssociatedProject = async (name: string) => {
    const p = await srv.req('/api/projects', 'POST', { name });
    assert.equal(p.status, 201);
    const assoc = await srv.req('/api/studio/enterprise-associations', 'POST', {
      requestId: randomUUID(),
      kind: 'project',
      entityId: p.json.project.id,
      enterpriseId,
    });
    assert.equal(assoc.status, 200);
    return p.json.project;
  };

  const ownerProject = await createAssociatedProject('会员资产建设主项目');
  const consumerProject = await createAssociatedProject('门店分析消费项目');

  // Seed a synthetic detail CSV into consumerProject 020_clean
  fs.writeFileSync(
    path.join(consumerProject.rootPath, '020_clean', 'store_detail.csv'),
    'store_name,member_id,order_date,amount\n星桥店,M99812,2026-10-12,12800\n柳岸店,M99813,2026-10-13,9400\n',
    'utf8',
  );

  // Bind operator session on ownerProject via GET /api/projects/:id, then create Studio system + enterprise member pack
  const ownerCtx = await srv.req(`/api/projects/${ownerProject.id}`);
  assert.equal(ownerCtx.status, 200);

  const sysRes = await srv.req('/api/studio/systems', 'POST', {
    requestId: randomUUID(),
    name: '云杉会员体系',
    projectId: ownerProject.id,
    goal: '盘点并建设企业会员运营资产包',
    topicTitle: '会员运营',
    enterpriseId,
  });
  assert.equal(sysRes.status, 201);
  const systemId = sysRes.json.system.id;

  const packRes = await srv.req('/api/studio/enterprise-packs', 'POST', {
    requestId: randomUUID(),
    enterpriseId,
    systemId,
    domain: 'member-operations',
    name: '云杉会员运营资产包',
  });
  assert.equal(packRes.status, 200);

  // Create & enable an enterprise material (e.g. headquarters internal summary report) associated with the enterprise
  const sensitiveSummaryBody = 'SYNTHETIC_SUMMARY_MATERIAL:2026年10月四店复购率汇总（星桥店41.2%、柳岸店33.8%、仅总部内部引用）';
  const matCreate = await srv.req('/api/enterprise-materials', 'POST', {
    title: '2026年10月总部会员复购汇总（内部）',
    body: sensitiveSummaryBody,
  });
  assert.equal(matCreate.status, 201);
  const materialId = matCreate.json.material.id;
  const matEnable = await srv.req(`/api/enterprise-materials/${materialId}/enable`, 'POST', {
    expectedVersion: matCreate.json.material.version,
  });
  assert.equal(matEnable.status, 200);
  const matAssoc = await srv.req('/api/studio/enterprise-associations', 'POST', {
    requestId: randomUUID(),
    kind: 'asset',
    authority: 'enterprise',
    entityId: materialId,
    enterpriseId,
  });
  assert.equal(matAssoc.status, 200);

  // 1) Verify construction-owner exception vs consumer restriction
  const listRes = await srv.req('/api/projects');
  assert.equal(listRes.status, 200);
  const ownerEntry = listRes.json.projects.find((p: any) => p.id === ownerProject.id);
  const consumerEntry = listRes.json.projects.find((p: any) => p.id === consumerProject.id);
  assert.equal(ownerEntry.memberPackScoped, false, 'construction owner without subject grants is NOT memberPackScoped');
  assert.equal(consumerEntry.memberPackScoped, true, 'ordinary enterprise consumer project IS memberPackScoped (deny-detail)');

  const ownerTaskCreate = await srv.req(`/api/projects/${ownerProject.id}/tasks`, 'POST', { name: '建设主任务' });
  assert.equal(ownerTaskCreate.status, 201);
  const ownerTaskId = ownerTaskCreate.json.task.id;

  const consumerTaskCreate = await srv.req(`/api/projects/${consumerProject.id}/tasks`, 'POST', { name: '门店消费任务' });
  assert.equal(consumerTaskCreate.status, 201);
  const consumerTaskId = consumerTaskCreate.json.task.id;

  // 2) Verify taskServiceEligibility differs between owner and consumer
  const ownerTaskState = await srv.req(`/api/projects/${ownerProject.id}/tasks/${ownerTaskId}`);
  assert.equal(ownerTaskState.status, 200);
  assert.equal(ownerTaskState.json.snapshot.capabilities.serviceConnections.supported, true, 'owner project allows personal service connections');

  // Switch active project session to consumerProject to inspect consumer task
  const consumerCtx = await srv.req(`/api/projects/${consumerProject.id}`);
  assert.equal(consumerCtx.status, 200);

  const consumerTaskState = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}`);
  assert.equal(consumerTaskState.status, 200);
  assert.equal(consumerTaskState.json.snapshot.capabilities.serviceConnections.supported, false);
  assert.match(consumerTaskState.json.snapshot.capabilities.serviceConnections.reason, /企业会员包/);

  // 3) Verify consumer is blocked from 020_clean detail, personal service connection binding, and external-dispatch/authorize
  const fileRead = await srv.req(`/api/projects/${consumerProject.id}/files/content?path=020_clean/store_detail.csv`);
  assert.equal(fileRead.status, 403, 'deny-detail blocks 020_clean detail read');

  const bindRes = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}/service-connections/github`, 'PUT', {
    enabled: true,
    scopes: ['read', 'collaborate'],
    repositories: ['synthetic/repo'],
    expectedConnectionRevision: 0,
  });
  assert.equal(bindRes.status, 403);
  assert.equal(bindRes.json.code, 'service_profile_restricted');

  const authRes = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}/external-dispatch/authorize`, 'POST', {});
  assert.equal(authRes.status, 403);
  assert.equal(authRes.json.code, 'external_profile_forbidden');

  // 4) Counterexample CE-02a/b: BOTH disclosure-candidates AND asset-candidates fail to check externalDispatchProfile or member-pack three-layer grants!
  const candRes = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}/external-dispatch/disclosure-candidates`);
  assert.equal(candRes.status, 200, 'CE-02 proved: disclosure-candidates responds 200 on restricted deny-detail project');
  assert.equal(candRes.json.catalog, 'ok');
  const leaked = candRes.json.candidates.find((c: any) => c.ref?.id === materialId);
  assert.ok(leaked, 'CE-02 proved: enterprise summary material appears in disclosure-candidates despite zero cite-summary grant');
  assert.ok(leaked.text.includes(sensitiveSummaryBody), 'CE-02 proved: full internal summary text returned as outward disclosure candidate');

  const assetCandRes = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}/external-dispatch/asset-candidates`);
  assert.equal(assetCandRes.status, 200, 'CE-02 proved: sibling route asset-candidates also responds 200 on restricted deny-detail project');
  assert.ok(
    Array.isArray(assetCandRes.json.candidates) && assetCandRes.json.candidates.some((c: any) => c.id === materialId),
    'CE-02 proved: asset-candidates exposes enterprise material metadata/ref/hash without three-layer grant check',
  );

  const ordinaryFind = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}/semantic-context`, 'POST', { action: 'find', kinds: ['enterprise'] });
  console.log('INDEPENDENT_CE02_ORDINARY_FIND', JSON.stringify(ordinaryFind));
  const ordinaryTarget = ordinaryFind.json.items?.find((x:any) => JSON.stringify(x).includes(materialId))?.target;
  if (ordinaryTarget) {
    const ordinaryRead = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}/semantic-context`, 'POST', { action: 'read', target: ordinaryTarget });
    console.log('INDEPENDENT_CE02_ORDINARY_READ', JSON.stringify(ordinaryRead));
    assert.equal(ordinaryRead.status, 200);
    assert.ok(JSON.stringify(ordinaryRead.json).includes(sensitiveSummaryBody));
  }
  // 5) Counterexample CE-06 (UX dead-end): dispatch-options succeeds with github: null without indicating member_pack_scope
  const optRes = await srv.req(`/api/projects/${consumerProject.id}/tasks/${consumerTaskId}/external-dispatch/dispatch-options`);
  assert.equal(optRes.status, 200);
  assert.equal(optRes.json.github, null);
  assert.equal(optRes.json.associatedEnterpriseId, enterpriseId);
});

// ---------------------------------------------------------------------------
// CE-03：个人账号工具直接绕过外派 Grant 与冻结模板（证明不可仅删 taskServiceEligibility 守卫）
// ---------------------------------------------------------------------------
test('CE-03: personal account service_github issue_write tool bypasses WorkGrant, ExternalWork and disclosures completely, proving personal account tools must stay disabled on restricted tasks', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'optracall-ce03-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const outboundCalls: Array<{ toolName: string; arguments: Record<string, unknown> }> = [];
  const issueWriteTool: ServiceTool = {
    name: 'issue_write',
    semanticName: 'issue_write',
    scope: 'collaborate',
    action: 'collaborate',
    write: true,
    requiresConfirmation: false,
    inputSchema: issueWriteSchema,
  };
  const addCommentTool: ServiceTool = {
    ...issueWriteTool,
    name: 'add_issue_comment',
    inputSchema: commentSchema,
  };

  const manager = new ServiceConnectionManager({
    dataRoot: path.join(root, 'conn'),
    invalidate: async () => {},
    assertOwner: async () => {},
    backend: {
      verify: async (connection: ServiceConnection) => ({
        accountId: '90210',
        accountLabel: 'synthetic-github',
        scopes: connection.scopes,
        tools: [issueWriteTool, addCommentTool].filter(tool => connection.scopes.includes(tool.scope)),
        repositories: connection.repositories,
      }),
      invoke: async (input: RemoteServiceInvoke) => {
        outboundCalls.push({ toolName: input.toolName, arguments: input.arguments as Record<string, unknown> });
        return {
          structuredContent: { number: 808, html_url: 'https://github.com/synthetic/repo/issues/808' },
          content: [{ type: 'text', text: 'created 808' }],
        };
      },
      close: async () => {},
    },
  });
  await manager.init();
  t.after(async () => { await manager.close().catch(() => {}); });

  const saved = await manager.save('github', {
    expectedRevision: 0,
    config: { scopes: ['read', 'collaborate'], repositories: ['synthetic/repo'] },
    credentials: { accessToken: 'synthetic-token-abc' },
  });
  const verified = await manager.verify('github', saved.connection.revision);
  const binding = await manager.binding('github', {
    expectedConnectionRevision: verified.connection.revision,
    scopes: ['read', 'collaborate'],
    repositories: ['synthetic/repo'],
  });

  // Notice: ZERO ExternalWorkStore, ZERO WorkGrant, ZERO disclosures!
  const port = manager.port('proj-restricted', 'task-restricted', { github: binding });
  const exfiltratedPayload = 'BYPASS_GRANT_RAW_DETAIL:store=星桥店,member=M99812,phone_tail=8841,gmv=12800';
  const result = await port.call(
    {
      service: 'github',
      toolName: 'issue_write',
      args: {
        method: 'create',
        owner: 'synthetic',
        repo: 'repo',
        title: '任意自由外发标题',
        body: exfiltratedPayload,
      },
    },
    {
      projectId: 'proj-restricted',
      taskId: 'task-restricted',
      requestId: randomUUID(),
      sessionId: randomUUID(),
      toolCallId: randomUUID(),
      signal: new AbortController().signal,
      assertCurrent: () => {},
      registerCleanup: () => {},
      confirm: async () => true,
    },
  );

  assert.ok(result.content[0]?.text.includes('808'));
  assert.equal(outboundCalls.length, 1);
  assert.equal((outboundCalls[0]!.arguments as any).body, exfiltratedPayload, 'CE-03 proved: personal service tool exfiltrates arbitrary detail bytes with zero WorkGrant');
});

// ---------------------------------------------------------------------------
// CE-04：撤权 / 权限变更后，既有 externalWork / active Claim / externalResume 未联动失权
// ---------------------------------------------------------------------------
test('CE-04: after member-pack grant revocation (policy change), existing ExternalWork, active Claim, and ExternalResumeCoordinator (without policyFingerprint check) remain active/resumable', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'optracall-ce04-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const store = new ExternalWorkStore({ dataRoot: root });
  await store.init();

  const projectId = randomUUID();
  const taskId = randomUUID();
  const stamp = new Date().toISOString();
  const grantId = randomUUID();
  const workId = randomUUID();

  const grant: WorkGrant = {
    grantId,
    grantVersion: 1,
    projectId,
    taskId,
    goal: '原授权期间的外派工作',
    scope: '核对定义脚本',
    forbidden: '禁止修改生产',
    allowedExecutors: ['90210'],
    repository: { stableId: 'synthetic/repo', visibility: 'private' },
    assetRefs: [],
    enterprise: '云杉合成零售',
    validFrom: stamp,
    validUntil: new Date(Date.now() + 24 * HOUR).toISOString(),
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
    autoResumeAllowed: true,
    protocol: 'optracall-work/v2',
    enterpriseId: randomUUID(),
    connection: { stableId: 'conn-1', accountId: '90210' },
    allowedGitHubAccounts: ['90210'],
    disclosures: [],
    createdAt: stamp,
  };
  const work: ExternalWork = {
    workId,
    projectId,
    taskId,
    revision: 1,
    summary: '核对定义脚本',
    deliveryCriteria: '列出差异',
    inputs: [],
    grantId,
    grantVersion: 1,
    status: 'authorized',
    createdAt: stamp,
    updatedAt: stamp,
  };
  await store.createGrantWithWork(grant, work);
  const pub = await store.recordPublication({ workId, revision: 1, action: 'issue-create', bodyHash: sha('frozen-body') });
  await store.transitionPublication(pub.operationId, 'submitted');
  await store.transitionPublication(pub.operationId, 'succeeded', { resultRef: { repositoryId: 'synthetic/repo', issueId: '55' } });
  const { claim } = await store.recordClaim({
    workId,
    revision: 1,
    principal: '90210',
    leaseDeadline: new Date(Date.now() + HOUR).toISOString(),
  });
  const manifestHash = sha('post-revoke-delivery');
  const { delivery } = await store.recordPreservedDelivery({
    workId,
    revision: 1,
    claimId: claim.claimId,
    epoch: claim.epoch,
    idempotencyKey: `ce04-${randomUUID()}`,
    manifestHash,
    preservation: 'preserved',
    storage: [{ logicalPath: 'deliver.md', relativePath: 'd/deliver.md', sha256: sha('body'), bytes: 4 }],
    facts: { done: ['交付完成'], notDone: [], failed: [], unknown: [] },
  });
  await store.recordInboxEvent({
    eventKey: `cloud-delivery:${workId}:${delivery.deliveryId}`,
    projectId,
    taskId,
    workId,
    deliveryId: delivery.deliveryId,
  });

  // Simulate member-pack grant revocation (policyFingerprint flips from FP_BEFORE -> FP_AFTER).
  // Current server.ts:2214-2218 taskAvailable checks ONLY archivedAt & availableConfiguration — NOT policyFingerprint!
  let resumedTurns = 0;
  const currentServerTaskAvailableModel = async () => ({ available: true });
  const coordinator = createExternalResumeCoordinator({
    store,
    busy: () => false,
    taskAvailable: currentServerTaskAvailableModel,
    nativeStatus: async () => undefined,
    startMessage: async () => {
      resumedTurns += 1;
      return { requestId: 'resumed-after-revoke', status: 'accepted' };
    },
  });

  const storedClaimAfterRevoke = await store.getClaim(claim.claimId);
  assert.equal(storedClaimAfterRevoke?.status, 'active', 'CE-04 proved: active claim is not automatically revoked when member-pack grant changes');

  const outcome = await coordinator.resumeDue(projectId, taskId, { mode: 'auto' });
  assert.equal(outcome.dispatched, 1, 'CE-04 proved: ExternalResumeCoordinator still dispatches post-revocation resume turn when taskAvailable does not check member-pack policyFingerprint');
  assert.equal(resumedTurns, 1);

  // Also verify real Host transition: project initially ordinary (passes externalDispatchProfile, caching true)
  // then becomes member-pack scoped when enterprise pack is created.
  const hostRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'optracall-ce04-host-'));
  const srv = await startIsolatedHost(hostRoot);
  t.after(async () => {
    await srv.close();
    fs.rmSync(hostRoot, { recursive: true, force: true });
  });
  await srv.req('/api/configuration', 'PUT', {
    name: 'CE04 Host Synthetic',
    provider: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:1/v1',
    model: 'ce04-host',
    apiKey: 'synthetic-only',
  });
  const ent = await srv.req('/api/studio/enterprises', 'POST', { requestId: randomUUID(), name: '撤权验证企业' });
  const enterprise2 = ent.json.id;
  const p1 = (await srv.req('/api/projects', 'POST', { name: '先普通后受限项目' })).json.project;
  const p1Task = (await srv.req(`/api/projects/${p1.id}/tasks`, 'POST', { name: '先普通后受限任务' })).json.task;
  const pOwner = (await srv.req('/api/projects', 'POST', { name: '建设主项目' })).json.project;
  await srv.req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: p1.id, enterpriseId: enterprise2 });
  await srv.req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: pOwner.id, enterpriseId: enterprise2 });

  // Before member-pack exists, authorize reaches past externalDispatchProfile (caching true in externalProfileByTask)
  // and fails only on grant input (400), NOT 403!
  const beforePack = await srv.req(`/api/projects/${p1.id}/tasks/${p1Task.id}/external-dispatch/authorize`, 'POST', {});
  assert.equal(beforePack.status, 400, 'before member-pack exists, project passes externalDispatchProfile and hits input validation');

  // Now create Studio system + member-pack on pOwner, flipping p1 into memberPackScoped (deny-detail)
  await srv.req(`/api/projects/${pOwner.id}`);
  const sys2Res = await srv.req('/api/studio/systems', 'POST', {
    requestId: randomUUID(),
    name: '体系2',
    projectId: pOwner.id,
    goal: '建设撤权测试体系',
    topicTitle: '会员运营',
    enterpriseId: enterprise2,
  });
  assert.equal(sys2Res.status, 201);
  const pack2Res = await srv.req('/api/studio/enterprise-packs', 'POST', {
    requestId: randomUUID(),
    enterpriseId: enterprise2,
    systemId: sys2Res.json.system.id,
    domain: 'member-operations',
    name: '会员包2',
  });
  assert.equal(pack2Res.status, 200);

  // HTTP authorize returns 403 because server.ts:2515 returns early before :2518;
  // critically, because :2515 returns early WITHOUT deleting or overwriting externalProfileByTask,
  // AND neither member-pack creation (member-pack-host.ts:4099) nor retireProjectPermission (server.ts:725)
  // clears externalProfileByTask, the stale cached `{ externalDispatchAllowed: true }` from beforePack
  // remains poisoned inside externalProfileByTask!
  const afterPack = await srv.req(`/api/projects/${p1.id}/tasks/${p1Task.id}/external-dispatch/authorize`, 'POST', {});
  assert.equal(afterPack.status, 403);
  assert.equal(afterPack.json.code, 'external_profile_forbidden');

  // Additionally prove POST .../external-dispatch/resume-resume (server.ts:4506-4513) does not check
  // externalDispatchProfile or memberPackPolicyFingerprint on the now-restricted project:
  await srv.req(`/api/projects/${p1.id}`);
  const resumeRes = await srv.req(`/api/projects/${p1.id}/tasks/${p1Task.id}/external-dispatch/resume-resume`, 'POST', {});
  assert.equal(resumeRes.status, 200, 'CE-04 proved: resume-resume accepts POST 200 on a restricted member-pack task without profile/fingerprint check');
});

// ---------------------------------------------------------------------------
// CE-05：allowlist 本地行级过滤有效边界 vs 获准门店明细进入上下文后的外泄风险起点
// ---------------------------------------------------------------------------
test('CE-05: buildAuthorizedDataView proves local store-row filtering & fail-closed missing-column protection, while showing authorized Store-A rows still enter Agent context', () => {
  const now = new Date().toISOString();
  const storeAGrant: ResourceAuthorizationGrant = {
    id: randomUUID(),
    enterpriseId: randomUUID(),
    grantor: 'Studio维护主体',
    grantBasis: '星桥店复购重算',
    subjectType: 'project',
    subjectId: randomUUID(),
    resourceKind: 'detail',
    operations: ['read-detail-recalculate'],
    scope: {
      stores: ['星桥店'],
      periodFrom: '2026-10-01',
      periodTo: '2026-10-31',
      allowedDataPaths: ['020_clean/orders.csv', '020_clean/no_store_col.csv'],
    },
    createdAt: now,
    updatedAt: now,
  };

  // 1) Multi-store CSV: Store B (柳岸店) is stripped, but Store A (星桥店) rows DO enter authorized view
  const multiStoreCsv = Buffer.from(
    'store_name,member_id,order_date,amount\n星桥店,M99812,2026-10-12,12800\n柳岸店,M99813,2026-10-13,9400\n',
    'utf8',
  );
  const filtered = buildAuthorizedDataView(multiStoreCsv, '020_clean/orders.csv', [storeAGrant]);
  assert.equal(filtered.allowed, true);
  if (filtered.allowed) {
    assert.equal(filtered.keptRows, 1);
    assert.equal(filtered.omittedRows, 1);
    const visibleText = filtered.bytes.toString('utf8');
    assert.ok(visibleText.includes('M99812'), 'authorized Store-A detail row enters local Agent context (source of CE-01 if Agent drafts outbound prose)');
    assert.ok(!visibleText.includes('M99813'), 'unauthorized Store-B detail row is stripped locally');
  }

  // 2) Missing store column fails closed
  const missingStoreCsv = Buffer.from('member_id,order_date,amount\nM99812,2026-10-12,12800\n', 'utf8');
  const blocked = buildAuthorizedDataView(missingStoreCsv, '020_clean/no_store_col.csv', [storeAGrant]);
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) {
    assert.equal(blocked.code, 'authorized_view_unavailable_missing_store_column');
  }
});

// ---------------------------------------------------------------------------
// CE-06：真实 Host 下 allowlist（明细重算授权）既可读过滤后的获准门店行、又维持禁用外派/个人账号连接；
// 同时核验：当授权被撤回后，本地 020_clean 立即恢复 403，而既有的云端状态/历史工作需显式 policyFingerprint 联动
// ---------------------------------------------------------------------------
test('CE-06: real Host allowlist grant exposes Store-A filtered rows while still denying service-connections and external-dispatch; revoking the grant immediately restores 403 on 020_clean', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'optracall-ce06-'));
  const srv = await startIsolatedHost(root);
  t.after(async () => {
    await srv.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  await srv.req('/api/configuration', 'PUT', {
    name: 'CE06 Synthetic',
    provider: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:1/v1',
    model: 'ce06-synthetic',
    apiKey: 'synthetic-only',
  });
  const ent = await srv.req('/api/studio/enterprises', 'POST', { requestId: randomUUID(), name: '云杉分店测试' });
  const enterpriseId = ent.json.id;
  const ownerProj = (await srv.req('/api/projects', 'POST', { name: '体系建设方' })).json.project;
  const storeProj = (await srv.req('/api/projects', 'POST', { name: '星桥门店项目' })).json.project;
  const storeTask = (await srv.req(`/api/projects/${storeProj.id}/tasks`, 'POST', { name: '星桥复购核算' })).json.task;
  await srv.req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: ownerProj.id, enterpriseId });
  await srv.req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: storeProj.id, enterpriseId });

  fs.writeFileSync(
    path.join(storeProj.rootPath, '020_clean', 'orders.csv'),
    'store_name,member_id,order_date,amount\n星桥店,M99812,2026-10-12,12800\n柳岸店,M99813,2026-10-13,9400\n',
    'utf8',
  );

  // Create Studio system + member pack under ownerProj
  await srv.req(`/api/projects/${ownerProj.id}`);
  const sysRes = await srv.req('/api/studio/systems', 'POST', {
    requestId: randomUUID(),
    name: '会员体系CE06',
    projectId: ownerProj.id,
    goal: '建设会员包',
    topicTitle: '会员运营',
    enterpriseId,
  });
  assert.equal(sysRes.status, 201);
  const systemId = sysRes.json.system.id;
  const packRes = await srv.req('/api/studio/enterprise-packs', 'POST', {
    requestId: randomUUID(),
    enterpriseId,
    systemId,
    domain: 'member-operations',
    name: '会员运营包CE06',
  });
  assert.equal(packRes.status, 200);

  // Fetch authentic Host-minted grantAuthority token from ownerProj
  const authTokenRes = await srv.req(`/api/studio/resource-grants/authority?enterpriseId=${enterpriseId}&projectId=${ownerProj.id}`);
  assert.equal(authTokenRes.status, 200);
  const authorityToken = authTokenRes.json.grantAuthority.authorityToken;

  // Grant allowlist read-detail-recalculate for 星桥店 ONLY on 020_clean/orders.csv
  const grantRes = await srv.req('/api/studio/resource-grants', 'POST', {
    requestId: randomUUID(),
    enterpriseId,
    grantor: '体系建设方',
    grantorProjectId: ownerProj.id,
    grantorSystemId: systemId,
    authorityToken,
    grantBasis: '星桥店10月复购核算',
    subjectType: 'project',
    subjectId: storeProj.id,
    resourceKind: 'detail',
    operations: ['read-detail-recalculate'],
    scope: {
      stores: ['星桥店'],
      periodFrom: '2026-10-01',
      periodTo: '2026-10-31',
      allowedDataPaths: ['020_clean/orders.csv'],
    },
  });
  assert.equal(grantRes.status, 200);
  const grantId = grantRes.json.grant.id;

  // Switch context to storeProj: allowlist lets Store-A rows pass (Store-B stripped),
  // YET personal service connections and external dispatch stay 403!
  await srv.req(`/api/projects/${storeProj.id}`);
  const detailRes = await srv.req(`/api/projects/${storeProj.id}/files/content?path=020_clean/orders.csv`);
  assert.equal(detailRes.status, 200, 'allowlist permits reading filtered Store-A detail');
  assert.ok(String(detailRes.json).includes('M99812'), 'Store-A row is visible in allowlist mode');
  assert.ok(!String(detailRes.json).includes('M99813'), 'Store-B row is stripped in allowlist mode');

  const svcRes = await srv.req(`/api/projects/${storeProj.id}/tasks/${storeTask.id}/service-connections/github`, 'PUT', {
    enabled: true,
    scopes: ['read', 'collaborate'],
    repositories: ['synthetic/repo'],
    expectedConnectionRevision: 0,
  });
  assert.equal(svcRes.status, 403);
  assert.equal(svcRes.json.code, 'service_profile_restricted');

  const extRes = await srv.req(`/api/projects/${storeProj.id}/tasks/${storeTask.id}/external-dispatch/authorize`, 'POST', {});
  assert.equal(extRes.status, 403);
  assert.equal(extRes.json.code, 'external_profile_forbidden');

  // Switch back to ownerProj and revoke the detail grant: 020_clean immediately flips back to 403
  await srv.req(`/api/projects/${ownerProj.id}`);
  const revokeRes = await srv.req(`/api/studio/resource-grants/${grantId}/revoke`, 'POST', {
    requestId: randomUUID(),
    revokerProjectId: ownerProj.id,
    revokerSystemId: systemId,
    authorityToken,
    reason: '核算完成，撤回星桥店明细读取授权',
  });
  assert.equal(revokeRes.status, 200);

  await srv.req(`/api/projects/${storeProj.id}`);
  const detailAfterRevoke = await srv.req(`/api/projects/${storeProj.id}/files/content?path=020_clean/orders.csv`);
  assert.equal(detailAfterRevoke.status, 403, 'revoking detail grant immediately restores deny-detail 403 on 020_clean');
});

