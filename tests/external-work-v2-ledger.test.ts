import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { DEFAULT_EXTERNAL_RESOURCE_POLICY, ExternalWorkError, type ExternalWork, type WorkGrant } from '../src/host/external-work-types.ts';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();
const now = () => T0;
const asset = { authority: 'enterprise', id: 'material-1', version: 'revision-1', hash: sha256('source-version') };
const disclosureText = '只允许这段合成摘录。\n第二行同样获准。';

function grant(overrides: Partial<WorkGrant> = {}): WorkGrant {
  return {
    grantId: 'grant-1', grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成目标', scope: '仅指定片段', forbidden: '不得扩大范围',
    allowedExecutors: ['123'], repository: { stableId: 'openai/synthetic', visibility: 'private' }, assetRefs: [],
    enterprise: '合成企业', validFrom: iso(T0), validUntil: iso(T0 + 3_600_000), resourcePolicy: { ...DEFAULT_EXTERNAL_RESOURCE_POLICY }, autoResumeAllowed: false,
    protocol: 'optracall-work/v2', enterpriseId: 'enterprise-1', connection: { stableId: 'connection-1', accountId: '123' }, allowedGitHubAccounts: ['123'],
    disclosures: [{ source: asset, text: disclosureText, sha256: sha256(disclosureText), mediaType: 'text/plain' }], createdAt: iso(T0),
    ...overrides,
  };
}
function work(input: WorkGrant): ExternalWork {
  return { workId: 'work-1', projectId: input.projectId, taskId: input.taskId, revision: 1, summary: '合成外派', deliveryCriteria: '真实正文和固定文件', inputs: [], grantId: input.grantId, grantVersion: 1, status: 'authorized', createdAt: iso(T0), updatedAt: iso(T0) };
}
async function fixture(t: { after(fn: () => Promise<void>): void }) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-v2-ledger-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  return { root, store };
}
const expectCode = (code: string) => (error: unknown) => { assert.ok(error instanceof ExternalWorkError, String(error)); assert.equal((error as ExternalWorkError).code, code); return true; };

test('schema 1 stays legacy until the first v2 grant, then schema 2 preserves every old fact', async t => {
  const { store } = await fixture(t);
  const legacy = grant({ protocol: undefined, enterpriseId: undefined, connection: undefined, allowedGitHubAccounts: undefined, disclosures: undefined, allowedExecutors: ['legacy-agent'] });
  await store.createGrantWithWork(legacy, work(legacy));
  assert.equal(JSON.parse(await readFile(store.file, 'utf8')).schema, 1);
  const current = grant({ grantId: 'grant-v2' });
  await store.createGrantWithWork(current, { ...work(current), workId: 'work-v2', grantId: current.grantId });
  const raw = JSON.parse(await readFile(store.file, 'utf8'));
  assert.equal(raw.schema, 2);
  assert.equal(raw.works.length, 2);
  assert.equal(raw.grants[0].allowedExecutors[0], 'legacy-agent');
  const restarted = new ExternalWorkStore({ dataRoot: store.root.replace(/\/external-work$/, ''), now });
  await restarted.init();
  assert.equal((await restarted.getGrant('grant-v2'))?.disclosures?.[0]?.text, disclosureText);
  assert.equal((await restarted.getGrant('grant-v2'))?.autoResumeAllowed, false);
  assert.equal((await restarted.getGrant('grant-1'))?.protocol, undefined);
});

test('schema 2 reader accepts v2 grants and rejects disclosure or principal inconsistencies', async t => {
  const { store } = await fixture(t);
  const base = { schema: 2, version: 0, grants: [grant()], works: [], claims: [], publications: [], deliveries: [], reviews: [], inboxEvents: [], resumeReceipts: [], internalChoices: [], resumePauses: [], stopRequests: [], workbuddyConfigs: [], executorAttempts: [] };
  await writeFile(store.file, JSON.stringify(base));
  const valid = new ExternalWorkStore({ dataRoot: store.root.replace(/\/external-work$/, ''), now });
  await valid.init();
  assert.equal((await valid.getGrant('grant-1'))?.allowedGitHubAccounts?.[0], '123');
  for (const mutate of [
    (raw: any) => { raw.grants[0].disclosures[0].sha256 = sha256('other'); },
    (raw: any) => { raw.grants[0].allowedGitHubAccounts = ['999']; },
    (raw: any) => { raw.grants[0].disclosures = undefined; },
    (raw: any) => { raw.grants[0].connection = { stableId: 'connection-1', accountId: '999' }; },
    (raw: any) => { raw.grants[0].forbidden = ''; },
  ]) {
    const raw = structuredClone(base);
    mutate(raw);
    await writeFile(store.file, JSON.stringify(raw));
    const invalid = new ExternalWorkStore({ dataRoot: store.root.replace(/\/external-work$/, ''), now });
    await assert.rejects(invalid.init(), expectCode('external_store_corrupt'));
  }
});

test('unversioned grant extensions are rejected instead of silently changing legacy meaning', async t => {
  const { store } = await fixture(t);
  const invalid = grant({ protocol: undefined });
  await assert.rejects(store.createGrantWithWork(invalid, work(invalid)), expectCode('external_grant_invalid'));
});
