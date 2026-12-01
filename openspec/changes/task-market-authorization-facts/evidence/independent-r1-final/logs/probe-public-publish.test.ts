// Independent probe (reviewer-only, isolated copy): public-fact publish positive + reverse negative.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ExternalDispatch } from './src/host/external-dispatch.ts';
import { ExternalPublisher } from './src/host/external-publish.ts';
import { ExternalWorkStore } from './src/host/external-work-store.ts';
import { ExternalWorkError } from './src/host/external-work-types.ts';
import type { WorkGrant, ExternalWork } from './src/host/external-work-types.ts';
import { renderExternalWorkIssue } from './src/host/external-work-issue.ts';

const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();
const REPO = 'example-org/work';

async function seeded(t: any, grantVisibility: 'private' | 'public', factVisibility: 'private' | 'public') {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-public-probe-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now: () => T0 });
  await store.init();
  const calls: unknown[] = [];
  const transport = { dispatch: async (r: any) => { calls.push(r); return { outcome: 'succeeded', repositoryId: r.repositoryId, issueNumber: 101 }; } };
  const dispatch = new ExternalDispatch({
    store, now: () => T0,
    profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>(),
    publisher: new ExternalPublisher({ store, transport, now: () => T0 }),
    repositoryFact: async () => ({ visibility: factVisibility, checkedAt: iso(T0) }),
  });
  const grant = {
    grantId: randomUUID(), grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: ['90210'], repository: { stableId: REPO, visibility: grantVisibility },
    assetRefs: [], enterprise: '合成企业甲', validFrom: iso(T0), validUntil: iso(T0 + 48 * 3600000),
    resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: true, createdAt: iso(T0),
    protocol: 'optracall-work/v2', enterpriseId: 'ent-uuid-1',
    connection: { stableId: 'conn-uuid-1', accountId: '90210' },
    allowedGitHubAccounts: ['90210'], disclosures: [],
  } as WorkGrant;
  const work = { workId: randomUUID(), projectId: 'project-1', taskId: 'task-1', revision: 1, summary: '合成工作摘要', deliveryCriteria: '合成交付标准', inputs: [], grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: iso(T0), updatedAt: iso(T0) } as ExternalWork;
  await store.createGrantWithWork(grant, work);
  return { store, dispatch, calls, grant, work };
}

test('probe: a public grant with a matching public fact publishes exactly once', async t => {
  const s = await seeded(t, 'public', 'public');
  const result = await s.dispatch.publish('project-1', 'task-1', { workId: s.work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(s.grant, s.work, 1, 'issue-create') });
  assert.equal(result.attempt.status, 'succeeded');
  assert.equal(s.calls.length, 1);
});

test('probe: a public grant meeting a private fact is refused with zero outbound', async t => {
  const s = await seeded(t, 'public', 'private');
  await assert.rejects(
    s.dispatch.publish('project-1', 'task-1', { workId: s.work.workId, revision: 1, action: 'issue-create', body: renderExternalWorkIssue(s.grant, s.work, 1, 'issue-create') }),
    (e: unknown) => e instanceof ExternalWorkError && e.code === 'external_repository_visibility_changed',
  );
  assert.equal(s.calls.length, 0);
  assert.deepEqual(await s.store.listPublications(s.work.workId), []);
});
