/**
 * Issue #167 R1/R5：仓库可见性事实。
 *
 * 覆盖：
 * - `ExternalRepositoryVisibility` 含 unknown；旧 private/public 记录仍可读，非法值仍拒。
 * - v2 authorize 只确认与 Host 事实完全一致的可见性：预览 private→事实 public、public→private、
 *   unknown↔已知、事实 unknown/读取失败一律以 external_repository_visibility_changed 拒绝，
 *   零 grant/work/额度，不覆盖、不改记。
 * - 缺少 seam / 读取抛错 / 403 形状 / 形状不符 / 缺字段 → unknown，绝不回退 private。
 * - repositoryFacts 按准入仓逐条给事实；只有真读到已知可见性才带 checkedAt。
 * - publish 前复核：只有事实已知且与冻结 grant 完全一致才放行；unknown/读取失败/不一致一律以
 *   external_repository_visibility_changed 拒绝，零出站、零预留。
 * - Issue 正文与显示映射一致：public/private 保持原字节，unknown 如实写「可见性未知（Host 未能核实）」。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import type { ExternalGrantInput, ExternalRepositoryFact } from '../src/host/external-dispatch.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import type { GithubDispatchRequest, GithubDispatchResult } from '../src/host/external-publish.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { ExternalWorkError, repositoryVisibilityFromMetadata, repositoryVisibilityLabel } from '../src/host/external-work-types.ts';
import type { ExternalAssetRef, ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';
import { renderExternalWorkIssue } from '../src/host/external-work-issue.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
let clock = T0;
const now = () => clock;
const CONNECTION_ID = 'conn-uuid-1';
const ACCOUNT_ID = '90210';
const REPOSITORY = 'example-org/work';
const expectCode = (expected: string) => (error: unknown) => {
  assert.ok(error instanceof ExternalWorkError, `expected ExternalWorkError, got ${String(error)}`);
  assert.equal((error as ExternalWorkError).code, expected);
  return true;
};
const assetRef = (id: string): ExternalAssetRef => ({ authority: 'studio-source', id, version: 'published-v1', hash: sha256(`asset:${id}`) });

function v2Input(overrides: Partial<ExternalGrantInput> = {}): ExternalGrantInput {
  return {
    protocol: 'optracall-work/v2',
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: [ACCOUNT_ID], allowedGitHubAccounts: [ACCOUNT_ID],
    repository: { stableId: REPOSITORY, visibility: 'private' },
    connection: { stableId: CONNECTION_ID, accountId: ACCOUNT_ID },
    enterpriseId: 'ent-uuid-1', assetRefs: [], inputs: [], disclosures: [],
    validUntil: iso(T0 + 24 * HOUR), summary: '合成工作摘要', deliveryCriteria: '合成交付标准',
    ...overrides,
  } as ExternalGrantInput;
}

const enterprises: Record<string, string> = { 'ent-uuid-1': '合成企业甲' };

type FactSeam = (projectId: string, taskId: string, repositoryId: string) => Promise<ExternalRepositoryFact | undefined>;

function githubTransport() {
  const calls: GithubDispatchRequest[] = [];
  return {
    calls,
    transport: {
      dispatch: async (request: GithubDispatchRequest): Promise<GithubDispatchResult> => {
        calls.push(structuredClone(request));
        return { outcome: 'succeeded', repositoryId: request.repositoryId, ...(request.action === 'issue-create' ? { issueNumber: 101 } : {}) };
      },
    },
  };
}

async function fixture(t: { after(fn: () => Promise<void>): void }, options: {
  repositoryFact?: FactSeam;
  binding?: { connectionId: string; accountId: string; accountLabel?: string; repositories: readonly string[] } | null;
} = {}) {
  clock = T0;
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-repository-facts-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  const github = githubTransport();
  const dispatch = new ExternalDispatch({
    store,
    profiles: () => ({ externalDispatchAllowed: true }),
    qualifyAssets: () => new Set<string>(),
    now,
    publisher: new ExternalPublisher({ store, transport: github.transport, now }),
    enterpriseDirectory: {
      get: id => (Object.hasOwn(enterprises, id) ? { id, name: enterprises[id]! } : undefined),
      enterpriseIdForProject: () => 'ent-uuid-1',
      associateProject: () => ({}),
    },
    trustedGithubBinding: async () => options.binding === null ? undefined : (options.binding ?? {
      connectionId: CONNECTION_ID, accountId: ACCOUNT_ID, accountLabel: 'synthetic-bot',
      repositories: [REPOSITORY, 'example-org/second'],
    }),
    cloudReceiverReady: () => ({ ready: true }),
    ...(options.repositoryFact ? { repositoryFact: options.repositoryFact } : {}),
  });
  return { store, dispatch, github };
}

function v2Grant(overrides: Partial<WorkGrant> = {}): WorkGrant {
  return {
    grantId: randomUUID(), grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: [ACCOUNT_ID], repository: { stableId: REPOSITORY, visibility: 'private' },
    assetRefs: [], enterprise: '合成企业甲', validFrom: iso(T0), validUntil: iso(T0 + 48 * HOUR),
    resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: true, createdAt: iso(T0),
    protocol: 'optracall-work/v2', enterpriseId: 'ent-uuid-1',
    connection: { stableId: CONNECTION_ID, accountId: ACCOUNT_ID },
    allowedGitHubAccounts: [ACCOUNT_ID], disclosures: [],
    ...overrides,
  } as WorkGrant;
}
function v2Work(grant: WorkGrant, overrides: Partial<ExternalWork> = {}): ExternalWork {
  return {
    workId: randomUUID(), projectId: 'project-1', taskId: 'task-1', revision: 1,
    summary: '合成工作摘要', deliveryCriteria: '合成交付标准', inputs: [],
    grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: iso(T0), updatedAt: iso(T0),
    ...overrides,
  };
}

// —— 类型、显示映射与记录读取 ——

test('R5: unknown is a first-class visibility, legacy private/public records stay readable, invalid values stay refused', async t => {
  const { store } = await fixture(t);
  const unknownGrant = v2Grant({ repository: { stableId: REPOSITORY, visibility: 'unknown' } });
  const unknownWork = v2Work(unknownGrant);
  await store.createGrantWithWork(unknownGrant, unknownWork);
  assert.equal((await store.getGrant(unknownGrant.grantId))!.repository.visibility, 'unknown', 'an unknown fact round-trips through the strict store schema');
  const privateGrant = v2Grant({ grantId: randomUUID(), repository: { stableId: REPOSITORY, visibility: 'private' } });
  await store.createGrantWithWork(privateGrant, v2Work(privateGrant, { workId: randomUUID() }));
  assert.equal((await store.getGrant(privateGrant.grantId))!.repository.visibility, 'private', 'old records keep their recorded value');
  const bogus = v2Grant({ grantId: randomUUID(), repository: { stableId: REPOSITORY, visibility: 'internal' as 'private' } });
  await assert.rejects(store.createGrantWithWork(bogus, v2Work(bogus, { workId: randomUUID() })), (error: unknown) => {
    assert.ok(error instanceof ExternalWorkError);
    assert.ok(['external_record_invalid', 'external_grant_invalid'].includes((error as ExternalWorkError).code), 'a fourth visibility value stays refused');
    return true;
  });
  assert.equal(repositoryVisibilityLabel('public'), 'public');
  assert.equal(repositoryVisibilityLabel('private'), 'private');
  assert.equal(repositoryVisibilityLabel('unknown'), '可见性未知（Host 未能核实）');
});

test('R1: repository metadata maps only exact facts; item shapes, private flags and internal repositories never guess', () => {
  const repo = REPOSITORY;
  assert.equal(repositoryVisibilityFromMetadata({ structuredContent: { visibility: 'public', full_name: repo } }, repo), 'public');
  assert.equal(repositoryVisibilityFromMetadata({ visibility: 'private', full_name: repo }, repo), 'private');
  // the official search shape: an item list, exact full_name match required
  assert.equal(repositoryVisibilityFromMetadata({ items: [{ full_name: 'example-org/other', visibility: 'public' }, { full_name: repo, visibility: 'public' }] }, repo), 'public');
  assert.equal(repositoryVisibilityFromMetadata({ items: [{ full_name: repo, private: true }] }, repo), 'private');
  assert.equal(repositoryVisibilityFromMetadata({ items: [{ full_name: repo, private: false }] }, repo), 'public');
  for (const [label, value] of [
    ['undefined', undefined], ['string', 'public'], ['missing flags', { items: [{ full_name: repo }] }],
    ['internal repo', { items: [{ full_name: repo, visibility: 'internal', private: true }] }],
    ['non-boolean private', { items: [{ full_name: repo, private: 'false' }] }],
    ['403 body', { message: 'Resource not accessible by integration', status: '403' }],
  ] as Array<[string, unknown]>) {
    assert.equal(repositoryVisibilityFromMetadata(value, repo), 'unknown', `${label} stays unknown`);
  }
  assert.equal(repositoryVisibilityFromMetadata({ items: [{ full_name: 'example-org/other', visibility: 'public' }] }, repo), 'unknown', 'a different repository is never accepted as the fact');
});

// —— authorize：只确认用户所见且 Host 可核实的同一事实 ——

test('R6.1: a private confirmation is refused when the Host reads public — zero grant, work or quota, no rewrite', async t => {
  const { store, dispatch } = await fixture(t, { repositoryFact: async () => ({ visibility: 'public', checkedAt: iso(T0) }) });
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: REPOSITORY, visibility: 'private' } })),
    expectCode('external_repository_visibility_changed'),
    'the confirmed private scope does not cover a public repository',
  );
  assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), [], 'a mismatched confirmation creates no grant');
  assert.deepEqual(await store.listWorks({ projectId: 'project-1' }), [], 'a mismatched confirmation creates no work or quota use');
  // the reverse direction is the same refusal: a public preview meets a private fact
  const reversed = await fixture(t, { repositoryFact: async () => ({ visibility: 'private' }) });
  await assert.rejects(
    reversed.dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: REPOSITORY, visibility: 'public' } })),
    expectCode('external_repository_visibility_changed'),
    'the confirmed public scope does not cover a private repository',
  );
  assert.deepEqual(await reversed.store.listGrants({ projectId: 'project-1' }), []);
});

test('R6.1: a client claim of unknown against a known fact is refused instead of being silently resolved', async t => {
  const { store, dispatch } = await fixture(t, { repositoryFact: async () => ({ visibility: 'private' }) });
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: REPOSITORY, visibility: 'unknown' } })),
    expectCode('external_repository_visibility_changed'),
    'unknown↔known is a material difference the user never confirmed',
  );
  assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), []);
});

test('R6.1: an unverifiable visibility (no seam, 403, offline, empty, malformed, explicit unknown) refuses the confirmation', async t => {
  const cases: Array<[string, FactSeam | undefined]> = [
    ['no seam', undefined],
    ['403 refusal', async () => { throw new ExternalWorkError('service_scope_missing', 403); }],
    ['unavailable connector', async () => { throw new Error('connector offline'); }],
    ['empty answer', async () => undefined],
    ['explicit unknown', async () => ({ visibility: 'unknown' })],
    ['shape mismatch', async () => ({ visibility: 'internal' } as unknown as ExternalRepositoryFact)],
  ];
  for (const [label, seam] of cases) {
    const { store, dispatch } = await fixture(t, seam ? { repositoryFact: seam } : {});
    await assert.rejects(
      dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: REPOSITORY, visibility: 'private' } })),
      expectCode('external_repository_visibility_changed'),
      `${label} cannot be confirmed: the Host never guesses the visibility`,
    );
    assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), [], `${label} leaves zero grant/work/quota`);
  }
});

test('R6.1: an exact known fact still authorizes, and the recorded grant carries the same fact', async t => {
  const { store, dispatch } = await fixture(t, { repositoryFact: async () => ({ visibility: 'private', checkedAt: iso(T0) }) });
  const { grant, work } = await dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: REPOSITORY, visibility: 'private' } }));
  assert.equal(grant.repository.visibility, 'private', 'the confirmation and the fact are the same value');
  assert.equal((await store.getGrant(grant.grantId))!.repository.visibility, 'private');
  assert.equal((await store.listWorks({ projectId: 'project-1' }))[0]!.workId, work.workId);
  assert.deepEqual(await store.listPublications(work.workId), [], 'confirming still performs zero outbound');
});

test('R6.1: unknown↔unknown is still an unverified scope and never authorizes or publishes', async t => {
  const { store, dispatch } = await fixture(t, { repositoryFact: async () => ({ visibility: 'unknown' }) });
  await assert.rejects(
    dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: REPOSITORY, visibility: 'unknown' } })),
    expectCode('external_repository_visibility_changed'),
    'a matching unknown pair is still unverified and cannot be confirmed',
  );
  assert.deepEqual(await store.listGrants({ projectId: 'project-1' }), []);
  const seeded = await seededV2(t, { visibility: 'unknown', repositoryFact: async () => ({ visibility: 'unknown' }) });
  await assert.rejects(
    seeded.dispatch.publish('project-1', 'task-1', { workId: seeded.work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(seeded.grant, seeded.work, 1, 'issue-create') }),
    expectCode('external_repository_visibility_changed'),
    'an unknown grant cannot publish while the fact is still unknown',
  );
  assert.equal(seeded.github.calls.length, 0);
  assert.deepEqual(await seeded.store.listPublications(seeded.work.workId), []);
});

test('R1: repositoryFacts reports each bound repository and only stamps checkedAt on a verified known fact', async t => {
  const { dispatch } = await fixture(t, {
    repositoryFact: async (_projectId, _taskId, repositoryId) => {
      if (repositoryId === REPOSITORY) return { visibility: 'public', checkedAt: iso(T0) };
      throw new ExternalWorkError('service_scope_missing', 403);
    },
  });
  const facts = await dispatch.repositoryFacts('project-1', 'task-1');
  assert.deepEqual(facts, [
    { stableId: REPOSITORY, visibility: 'public', checkedAt: iso(T0) },
    { stableId: 'example-org/second', visibility: 'unknown', reason: 'read_failed' },
  ]);
  const unbound = await fixture(t, { binding: null, repositoryFact: async () => ({ visibility: 'private' }) });
  assert.deepEqual(await unbound.dispatch.repositoryFacts('project-1', 'task-1'), [], 'a task without a trusted binding reports no repository facts');
});

// —— publish 前复核 ——

async function seededV2(t: { after(fn: () => Promise<void>): void }, options: { repositoryFact?: FactSeam; visibility?: 'private' | 'public' | 'unknown'; legacy?: boolean }) {
  const f = await fixture(t, options.repositoryFact ? { repositoryFact: options.repositoryFact } : {});
  const grant = options.legacy
    ? ({ ...v2Grant(), protocol: undefined, enterpriseId: undefined, connection: undefined, allowedGitHubAccounts: undefined, disclosures: undefined, repository: { stableId: REPOSITORY, visibility: options.visibility ?? 'private' } } as WorkGrant)
    : v2Grant({ repository: { stableId: REPOSITORY, visibility: options.visibility ?? 'private' } });
  const work = v2Work(grant);
  await f.store.createGrantWithWork(grant, work);
  return { ...f, grant, work };
}

test('R1: publish re-checks the live visibility and refuses a material change with zero outbound and zero reservation', async t => {
  const { store, dispatch, github, grant, work } = await seededV2(t, { repositoryFact: async () => ({ visibility: 'public' }) });
  const body = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  await assert.rejects(
    dispatch.publish('project-1', 'task-1', { workId: work.workId, revision: 1, action: 'issue-create', body }),
    expectCode('external_repository_visibility_changed'),
  );
  assert.equal(github.calls.length, 0, 'a visibility change never reaches the transport');
  assert.deepEqual(await store.listPublications(work.workId), [], 'no publication identity is reserved');
  assert.equal((await store.getGrant(grant.grantId))!.repository.visibility, 'private', 'the frozen grant is never silently rewritten');
});

test('R1: publish refuses when a previously known visibility can no longer be verified (known↔unknown counts as a change)', async t => {
  const unknownNow = await seededV2(t, { repositoryFact: async () => ({ visibility: 'unknown' }) });
  const body = renderExternalWorkIssue(unknownNow.grant, unknownNow.work, 1, 'issue-create');
  await assert.rejects(
    unknownNow.dispatch.publish('project-1', 'task-1', { workId: unknownNow.work.workId, revision: 1, action: 'issue-create', body }),
    expectCode('external_repository_visibility_changed'),
  );
  assert.equal(unknownNow.github.calls.length, 0);
  const knownNow = await seededV2(t, { visibility: 'unknown', repositoryFact: async () => ({ visibility: 'private' }) });
  const body2 = renderExternalWorkIssue(knownNow.grant, knownNow.work, 1, 'issue-create');
  await assert.rejects(
    knownNow.dispatch.publish('project-1', 'task-1', { workId: knownNow.work.workId, revision: 1, action: 'issue-create', body: body2 }),
    expectCode('external_repository_visibility_changed'),
    'unknown→known is also a material change that needs a fresh confirmation',
  );
  assert.equal(knownNow.github.calls.length, 0);
});

test('R6.1: publish refuses whenever the visibility cannot be verified — zero reservation, zero transport', async t => {
  const cases: Array<[string, FactSeam | undefined]> = [
    ['no seam', undefined],
    ['403 refusal', async () => { throw new ExternalWorkError('service_scope_missing', 403); }],
    ['offline connector', async () => { throw new Error('connector offline'); }],
    ['empty answer', async () => undefined],
    ['explicit unknown', async () => ({ visibility: 'unknown' })],
  ];
  for (const [label, seam] of cases) {
    const seeded = await seededV2(t, seam ? { repositoryFact: seam } : {});
    const body = renderExternalWorkIssue(seeded.grant, seeded.work, 1, 'issue-create');
    await assert.rejects(
      seeded.dispatch.publish('project-1', 'task-1', { workId: seeded.work.workId, revision: 1, action: 'issue-create', body }),
      expectCode('external_repository_visibility_changed'),
      `${label} must not leave the Host`,
    );
    assert.equal(seeded.github.calls.length, 0, `${label} reaches no transport`);
    assert.deepEqual(await seeded.store.listPublications(seeded.work.workId), [], `${label} reserves no publication identity`);
  }
  // a known unusable fact reading is the same refusal, and a known matching fact still publishes once
  const malformed = await seededV2(t, { repositoryFact: async () => ({ visibility: 'internal' } as unknown as ExternalRepositoryFact) });
  await assert.rejects(
    malformed.dispatch.publish('project-1', 'task-1', { workId: malformed.work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(malformed.grant, malformed.work, 1, 'issue-create') }),
    expectCode('external_repository_visibility_changed'),
  );
  assert.equal(malformed.github.calls.length, 0);
});

test('R1: an unchanged visibility publishes exactly once; legacy free-form works keep their original contract', async t => {
  const same = await seededV2(t, { repositoryFact: async () => ({ visibility: 'private' }) });
  const body = renderExternalWorkIssue(same.grant, same.work, 1, 'issue-create');
  const result = await same.dispatch.publish('project-1', 'task-1', { workId: same.work.workId, revision: 1, action: 'issue-create', body });
  assert.equal(result.attempt.status, 'succeeded');
  assert.equal(same.github.calls.length, 1, 'the same fact still publishes exactly once');
  const publicSame = await seededV2(t, { visibility: 'public', repositoryFact: async () => ({ visibility: 'public' }) });
  const publicBody = renderExternalWorkIssue(publicSame.grant, publicSame.work, 1, 'issue-create');
  const publicResult = await publicSame.dispatch.publish('project-1', 'task-1', { workId: publicSame.work.workId, revision: 1, action: 'issue-create', body: publicBody });
  assert.equal(publicResult.attempt.status, 'succeeded', 'a public grant against a public fact publishes');
  assert.equal(publicSame.github.calls.length, 1);
  const publicToPrivate = await seededV2(t, { visibility: 'public', repositoryFact: async () => ({ visibility: 'private' }) });
  await assert.rejects(
    publicToPrivate.dispatch.publish('project-1', 'task-1', { workId: publicToPrivate.work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(publicToPrivate.grant, publicToPrivate.work, 1, 'issue-create') }),
    expectCode('external_repository_visibility_changed'),
    'a public grant cannot publish once the fact reads private',
  );
  assert.equal(publicToPrivate.github.calls.length, 0);
  assert.deepEqual(await publicToPrivate.store.listPublications(publicToPrivate.work.workId), []);
  const legacy = await seededV2(t, { repositoryFact: async () => ({ visibility: 'public' }), legacy: true });
  const legacyResult = await legacy.dispatch.publish('project-1', 'task-1', { workId: legacy.work.workId, revision: 1, action: 'issue-create', body: '旧版自由正文' });
  assert.equal(legacyResult.attempt.status, 'succeeded', 'legacy works keep their pre-v2 free-form contract');
  assert.equal(legacy.github.calls.length, 1);
});

// —— 出站正文与显示一致 ——

test('R1: the Issue body states the recorded visibility; unknown is written as Host-unverified, never as private', async t => {
  const privateGrant = v2Grant({ repository: { stableId: REPOSITORY, visibility: 'private' } });
  const publicGrant = v2Grant({ repository: { stableId: REPOSITORY, visibility: 'public' } });
  const unknownGrant = v2Grant({ repository: { stableId: REPOSITORY, visibility: 'unknown' } });
  assert.ok(renderExternalWorkIssue(privateGrant, v2Work(privateGrant), 1, 'issue-create').includes(`- 仓库：${REPOSITORY}（private）`));
  assert.ok(renderExternalWorkIssue(publicGrant, v2Work(publicGrant), 1, 'issue-create').includes(`- 仓库：${REPOSITORY}（public）`));
  const unknownBody = renderExternalWorkIssue(unknownGrant, v2Work(unknownGrant), 1, 'issue-create');
  assert.ok(unknownBody.includes(`- 仓库：${REPOSITORY}（可见性未知（Host 未能核实））`), 'unknown is disclosed as unverified');
  assert.ok(!unknownBody.includes('（private）'), 'an unverified repository is never labelled private');
});
// —— 最小只读能力扩展：search_repositories 仍受原连接、仓库范围与 read scope 约束 ——

test('R1: the new repository-metadata read stays inside the original binding, exact repository and read scope', async t => {
  const { ServiceConnectionManager } = await import('../src/host/service-connection-manager.ts');
  const { enforceGithubRepository } = await import('../src/host/service-connection-mcp.ts');
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-repo-read-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const calls: Array<{ toolName: string; arguments: Record<string, unknown> }> = [];
  const tools = [
    { name: 'search_repositories', semanticName: 'search_repositories', scope: 'read' as const, action: 'read' as const, write: false, requiresConfirmation: false, inputSchema: { type: 'object', properties: { query: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['query'], additionalProperties: false } },
  ];
  const manager = new ServiceConnectionManager({ dataRoot: root, invalidate: async () => {}, assertOwner: async () => {}, backend: {
    verify: async () => ({ accountId: '42', accountLabel: 'fixture-account', scopes: ['read'], tools, repositories: ['example-org/work'] }),
    invoke: async (input: { connection: { repositories?: string[] }; toolName: string; arguments: Record<string, unknown> }) => {
      // Simulate the production backend's repository gate; the earlier fake backend bypassed it.
      enforceGithubRepository({ repositories: input.connection.repositories }, input.toolName, input.arguments);
      calls.push({ toolName: input.toolName, arguments: input.arguments });
      return { structuredContent: { items: [{ full_name: REPOSITORY, visibility: 'public' }] } };
    },
    close: async () => {},
  } });
  await manager.init();
  t.after(async () => { await manager.close().catch(() => {}); });
  const saved = await manager.save('github', { expectedRevision: 0, config: { scopes: ['read'], repositories: [REPOSITORY] }, credentials: { accessToken: 'synthetic-secret-123' } });
  const verified = await manager.verify('github', saved.connection.revision);
  const binding = await manager.binding('github', { expectedConnectionRevision: verified.connection.revision, scopes: ['read'], repositories: [REPOSITORY] });
  const ok = await manager.dispatchHostRead(binding, { repositoryId: REPOSITORY, tool: 'search_repositories', searchText: REPOSITORY, page: 1, perPage: 10 });
  assert.equal(ok.outcome, 'succeeded');
  assert.deepEqual(calls, [{ toolName: 'search_repositories', arguments: { query: REPOSITORY, page: 1, perPage: 10 } }], 'the Host fixes the query to the exact bound repository');
  assert.equal(repositoryVisibilityFromMetadata((ok as { value: unknown }).value, REPOSITORY), 'public');
  const smuggled = await manager.dispatchHostRead(binding, { repositoryId: REPOSITORY, tool: 'search_repositories', searchText: `${REPOSITORY} org:someone-else`, page: 1, perPage: 10 });
  assert.equal(smuggled.outcome, 'rejected');
  assert.equal(smuggled.code, 'invalid_service_operation');
  const outside = await manager.dispatchHostRead(binding, { repositoryId: 'example-org/second', tool: 'search_repositories', searchText: 'example-org/second', page: 1, perPage: 10 });
  assert.equal(outside.outcome, 'rejected');
  assert.equal(outside.code, 'service_repository_outside_scope');
  assert.equal(calls.length, 1, 'every refusal happens before the connector');
});

test('R1: repository metadata read is an exact bound-repository query, never a search syntax escape', async () => {
  const { enforceGithubRepository } = await import('../src/host/service-connection-mcp.ts');
  const connection = { repositories: [REPOSITORY] };
  enforceGithubRepository(connection, 'search_repositories', { query: REPOSITORY });
  for (const [label, args] of [
    ['different repo', { query: 'example-org/other' }],
    ['search syntax', { query: `${REPOSITORY} org:someone-else` }],
    ['missing query', {}],
  ] as Array<[string, Record<string, unknown>]>) {
    assert.throws(() => enforceGithubRepository(connection, 'search_repositories', args), (error: unknown) => {
      assert.ok(error instanceof Error && 'code' in error);
      assert.ok(['service_repository_outside_scope', 'service_repository_required'].includes((error as { code: string }).code), `${label} is refused`);
      return true;
    });
  }
});

test('R1: the host-route fact chain is positive end-to-end — trusted binding → connector read → exact mapping → authorize fact', async t => {
  const { ServiceConnectionManager } = await import('../src/host/service-connection-manager.ts');
  const { enforceGithubRepository } = await import('../src/host/service-connection-mcp.ts');
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-repo-route-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tools = [
    { name: 'search_repositories', semanticName: 'search_repositories', scope: 'read' as const, action: 'read' as const, write: false, requiresConfirmation: false, inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false } },
  ];
  const manager = new ServiceConnectionManager({ dataRoot: root, invalidate: async () => {}, assertOwner: async () => {}, backend: {
    verify: async () => ({ accountId: '42', accountLabel: 'fixture-account', scopes: ['read'], tools, repositories: [REPOSITORY] }),
    invoke: async (input: { connection: { repositories?: string[] }; toolName: string; arguments: Record<string, unknown> }) => {
      enforceGithubRepository({ repositories: input.connection.repositories }, input.toolName, input.arguments);
      return { structuredContent: { items: [{ full_name: REPOSITORY, visibility: 'public' }] } };
    },
    close: async () => {},
  } });
  await manager.init();
  t.after(async () => { await manager.close().catch(() => {}); });
  const saved = await manager.save('github', { expectedRevision: 0, config: { scopes: ['read'], repositories: [REPOSITORY] }, credentials: { accessToken: 'synthetic-secret-123' } });
  const verified = await manager.verify('github', saved.connection.revision);
  const binding = await manager.binding('github', { expectedConnectionRevision: verified.connection.revision, scopes: ['read'], repositories: [REPOSITORY] });
  // The same composition the host route uses: dispatchHostRead over the real binding, then exact mapping.
  const repositoryFact = async (_projectId: string, _taskId: string, repositoryId: string) => {
    const result = await manager.dispatchHostRead(binding, { repositoryId, tool: 'search_repositories', searchText: repositoryId });
    if (result.outcome !== 'succeeded') return { visibility: 'unknown' as const };
    const visibility = repositoryVisibilityFromMetadata((result as { value: unknown }).value, repositoryId);
    return visibility === 'unknown' ? { visibility } : { visibility, checkedAt: iso(T0) };
  };
  const { dispatch } = await fixture(t, { repositoryFact });
  const { grant } = await dispatch.authorize('project-1', 'task-1', v2Input({ repository: { stableId: REPOSITORY, visibility: 'public' } }));
  assert.equal(grant.repository.visibility, 'public', 'the positive chain confirms the connector fact the drawer showed');
});
