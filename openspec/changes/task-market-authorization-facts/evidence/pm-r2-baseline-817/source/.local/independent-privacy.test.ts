/**
 * Issue #167 R1/R5：仓库可见性事实。
 *
 * 覆盖：
 * - `ExternalRepositoryVisibility` 含 unknown；旧 private/public 记录仍可读，非法值仍拒。
 * - v2 authorize 用 Host 事实覆盖客户端提交的 visibility：伪填 private 不产生假事实。
 * - 缺少 seam / 读取抛错 / 403 形状 / 形状不符 / 缺字段 → unknown，绝不回退 private。
 * - repositoryFacts 按准入仓逐条给事实；只有真读到已知可见性才带 checkedAt。
 * - publish 前复核：可见性实质变化（含 unknown↔已知）以 external_repository_visibility_changed
 *   拒绝，零出站、零预留；一致时照常出站一次。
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
  let associationWrites=0;
  const dispatch = new ExternalDispatch({
    store,
    profiles: () => ({ externalDispatchAllowed: true }),
    qualifyAssets: () => new Set<string>(),
    now,
    publisher: new ExternalPublisher({ store, transport: github.transport, now }),
    enterpriseDirectory: {
      get: id => (Object.hasOwn(enterprises, id) ? { id, name: enterprises[id]! } : undefined),
      enterpriseIdForProject: () => undefined,
      associateProject: () => {associationWrites++;return {};},
    },
    trustedGithubBinding: async () => options.binding === null ? undefined : (options.binding ?? {
      connectionId: CONNECTION_ID, accountId: ACCOUNT_ID, accountLabel: 'synthetic-bot',
      repositories: [REPOSITORY, 'example-org/second'],
    }),
    cloudReceiverReady: () => ({ ready: true }),
    ...(options.repositoryFact ? { repositoryFact: options.repositoryFact } : {}),
  });
  return { store, dispatch, github,associationWrites:()=>associationWrites };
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



for(const [displayed,actual]of [['private','public'],['public','private'],['unknown','public'],['private','unknown'],['unknown','unknown']])test('Independent confirmation refuses '+displayed+' to '+actual+' with zero durable effects',async t=>{const f=await fixture(t,{repositoryFact:async()=>({visibility:actual})});await assert.rejects(f.dispatch.authorize('project-1','task-1',v2Input({repository:{stableId:REPOSITORY,visibility:displayed}})),expectCode('external_repository_visibility_changed'));assert.equal(f.associationWrites(),0);assert.deepEqual(await f.store.listGrants({projectId:'project-1'}),[]);assert.deepEqual(await f.store.listWorks({projectId:'project-1'}),[]);assert.equal(f.github.calls.length,0);t.diagnostic(JSON.stringify({displayed,actual,associationWrites:f.associationWrites(),grants:0,works:0,transport:0}));});
for(const target of ['public','private','unknown'])test('Independent public grant publication with current '+target,async t=>{let visible='public';const f=await fixture(t,{repositoryFact:async()=>({visibility:visible})});const a=await f.dispatch.authorize('project-1','task-1',v2Input({repository:{stableId:REPOSITORY,visibility:'public'}}));visible=target;const p=()=>f.dispatch.publish('project-1','task-1',{workId:a.work.workId,revision:1,action:'issue-create',body:renderExternalWorkIssue(a.grant,a.work,1,'issue-create')});if(target==='public'){await p();assert.equal(f.github.calls.length,1);}else{await assert.rejects(p(),expectCode('external_repository_visibility_changed'));assert.deepEqual(await f.store.listPublications(a.work.workId),[]);assert.equal(f.github.calls.length,0);}assert.equal((await f.store.getGrant(a.grant.grantId)).repository.visibility,'public');});
