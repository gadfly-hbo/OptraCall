/**
 * v0.5 E06 交付工具真实正文/分段读取测试（spec §7、AB11/AB12、R2-02）。
 *
 * 覆盖实现简报第 6、7、9 条：
 * - delivery-read 不传 logicalPath → 元数据 + body 首块（commentId/sha256/textChars/text/bodyOffset/nextBodyOffset）；
 * - 传 bodyOffset → 下一块；分块拼接后与保全正文逐字一致；
 * - 传 logicalPath（+fileOffset）→ 该保全文件文本块；二进制文件只回 { binary:true, bytes, sha256 }，不出内容；
 * - 响应文本与续接文本绝不出现 relativePath/dataRoot/external-delivery/（Host 私有路径不跨越 port）；
 * - 另一 Task 的原 Agent 用同一 deliveryId 读取 → external_delivery_not_found（跨主体收据隔离）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';
import type { ExternalAgentToolContext, ExternalAgentToolResult } from '../src/host/external-agent-port.ts';
import { composeExternalResumeText } from '../src/host/external-resume.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import type { ExternalDeliveryRef, ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';

const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const T0 = Date.parse('2026-12-01T08:00:00.000Z');
const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const clock = T0;
const now = () => clock;
const PRIVATE_TOKENS = ['relativePath', 'dataRoot', 'external-delivery/'];

function v2Grant(overrides: Partial<WorkGrant> = {}): WorkGrant {
  return {
    grantId: randomUUID(), grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: ['90210'], repository: { stableId: 'example-org/private-work', visibility: 'private' },
    assetRefs: [], enterprise: '合成企业甲', validFrom: iso(T0), validUntil: iso(T0 + 48 * HOUR),
    resourcePolicy: { maxWorks: 1, windowHours: 24 }, autoResumeAllowed: false, createdAt: iso(T0),
    protocol: 'optracall-work/v2', enterpriseId: 'ent-uuid-1',
    connection: { stableId: 'conn-uuid-1', accountId: '90210' }, allowedGitHubAccounts: ['90210'], disclosures: [],
    ...overrides,
  } as WorkGrant;
}
function v2Work(grant: WorkGrant, overrides: Partial<ExternalWork> = {}): ExternalWork {
  return {
    workId: randomUUID(), projectId: 'project-1', taskId: 'task-1', revision: 1,
    summary: '合成工作摘要', deliveryCriteria: '合成验收标准', inputs: [],
    grantId: grant.grantId, grantVersion: 1, status: 'authorized', createdAt: iso(T0), updatedAt: iso(T0), ...overrides,
  };
}

async function fixture(t: { after(fn: () => Promise<void>): void }) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-delivery-read-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root, now });
  await store.init();
  const files = new Map<string, Buffer>(); // relativePath → bytes (the Host-private blob store)
  const readPreservedFile = async (input: { relativePath: string }): Promise<Buffer | null> => files.get(input.relativePath) ?? null;
  const dispatch = new ExternalDispatch({ store, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>(), now });
  const port = createExternalAgentPort({ projectId: 'project-1', taskId: 'task-1', store, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {}, now, readPreservedFile });
  const foreignPort = createExternalAgentPort({ projectId: 'project-2', taskId: 'task-2', store, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {}, now, readPreservedFile });
  const context = (): ExternalAgentToolContext => ({ signal: new AbortController().signal, requestId: 'req-1', sessionId: 'sess-1', toolCallId: 'call-1', assertCurrent: () => {} });
  const payload = (result: ExternalAgentToolResult) => JSON.parse(result.content[0]!.text) as Record<string, any>;
  return { store, port, foreignPort, context, payload, files };
}

/** Seed a cloud-preserved delivery carrying a real body, a text file and a binary file. */
async function seedDelivery(f: Awaited<ReturnType<typeof fixture>>, opts: { bodyText: string; textFile: { logicalPath: string; content: string }; binaryFile?: { logicalPath: string; bytes: Buffer }; facts?: ExternalDeliveryRef['facts'] } ) {
  const grant = v2Grant(); const work = v2Work(grant);
  await f.store.createGrantWithWork(grant, work);
  const bodySha = sha256(opts.bodyText);
  const textBytes = Buffer.from(opts.textFile.content, 'utf8');
  const storage: ExternalDeliveryRef['storage'] = [
    { logicalPath: opts.textFile.logicalPath, relativePath: `${work.workId}/dl-1/${opts.textFile.logicalPath}`, sha256: sha256(textBytes), bytes: textBytes.length, mediaType: 'text/markdown' },
  ];
  f.files.set(`${work.workId}/dl-1/${opts.textFile.logicalPath}`, textBytes);
  if (opts.binaryFile) {
    storage!.push({ logicalPath: opts.binaryFile.logicalPath, relativePath: `${work.workId}/dl-1/${opts.binaryFile.logicalPath}`, sha256: sha256(opts.binaryFile.bytes), bytes: opts.binaryFile.bytes.length, mediaType: 'image/png' });
    f.files.set(`${work.workId}/dl-1/${opts.binaryFile.logicalPath}`, opts.binaryFile.bytes);
  }
  const { delivery } = await f.store.recordDelivery({
    workId: work.workId, revision: 1, claimId: 'cloud-claim-1', idempotencyKey: `rq-${randomUUID()}`, manifestHash: sha256('manifest'),
    preservation: 'preserved', storage, facts: opts.facts ?? { done: ['整理完成'], notDone: [], failed: [], unknown: [] }, assetsUsed: [], late: false,
    createdAt: iso(T0), body: { commentId: 200, text: opts.bodyText, sha256: bodySha },
    cloud: { stateCommit: 'a'.repeat(40), seq: 3, acceptedAt: iso(T0), commentCreatedAt: iso(T0), inputCommentId: 200 },
  });
  return { grant, work, delivery };
}

test('E06 §6: delivery-read without logicalPath returns metadata plus the real body first chunk', async t => {
  const f = await fixture(t);
  const bodyText = '原 Agent 交付说明：已完成季度汇总。';
  const { delivery } = await seedDelivery(f, { bodyText, textFile: { logicalPath: 'report.md', content: '# 报告\n内容' } });
  const result = await f.port('delivery-read', { deliveryId: delivery.deliveryId }, f.context());
  const view = f.payload(result);
  assert.equal(view.deliveryId, delivery.deliveryId);
  assert.equal(view.manifestHash, delivery.manifestHash);
  assert.equal(view.body.commentId, 200);
  assert.equal(view.body.sha256, sha256(bodyText));
  assert.equal(view.body.textChars, bodyText.length);
  assert.equal(view.body.text, bodyText, 'a short body is returned in one chunk');
  assert.equal(view.body.bodyOffset, 0);
  assert.equal(view.body.nextBodyOffset, null);
  // storage entries expose only the logical path, never the Host-private relativePath
  assert.equal(view.storage[0].logicalPath, 'report.md');
  assert.equal(view.storage[0].relativePath, undefined);
});

test('E06 §6: delivery-read reassembles a long body exactly through bodyOffset chunks', async t => {
  const f = await fixture(t);
  const bodyText = 'A'.repeat(8000) + 'B'.repeat(2000); // 10000 chars > one 8000-char chunk
  const { delivery } = await seedDelivery(f, { bodyText, textFile: { logicalPath: 'report.md', content: 'x' } });
  const first = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId }, f.context()));
  assert.equal(first.body.text.length, 8000);
  assert.equal(first.body.bodyOffset, 0);
  assert.equal(first.body.nextBodyOffset, 8000);
  const second = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId, bodyOffset: 8000 }, f.context()));
  assert.equal(second.body.text, 'B'.repeat(2000));
  assert.equal(second.body.bodyOffset, 8000);
  assert.equal(second.body.nextBodyOffset, null, 'the last chunk reports no further offset');
  assert.equal(first.body.text + second.body.text, bodyText, 'chunks reassemble the exact preserved body');
  assert.equal(sha256(first.body.text + second.body.text), sha256(bodyText));
});

test('E06 §6: delivery-read returns a preserved text file chunk by logicalPath (+fileOffset)', async t => {
  const f = await fixture(t);
  const content = '第一行\n第二行\n第三行';
  const { delivery } = await seedDelivery(f, { bodyText: '正文', textFile: { logicalPath: 'notes/report.md', content } });
  const view = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'notes/report.md' }, f.context()));
  assert.equal(view.file.logicalPath, 'notes/report.md');
  assert.equal(view.file.sha256, sha256(Buffer.from(content, 'utf8')));
  assert.equal(view.file.bytes, Buffer.byteLength(content, 'utf8'));
  assert.equal(view.file.text, content, 'a small text file is returned in one chunk');
  assert.equal(view.file.fileOffset, 0);
  assert.equal(view.file.nextFileOffset, null);
  assert.equal(view.file.binary, undefined);
});

test('E06 §6: a binary preserved file returns { binary:true, bytes, sha256 } and never its content', async t => {
  const f = await fixture(t);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01, 0x02]);
  const { delivery } = await seedDelivery(f, { bodyText: '正文', textFile: { logicalPath: 'report.md', content: 'x' }, binaryFile: { logicalPath: 'chart.png', bytes: png } });
  const view = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'chart.png' }, f.context()));
  assert.equal(view.file.binary, true);
  assert.equal(view.file.bytes, png.length);
  assert.equal(view.file.sha256, sha256(png));
  assert.equal(view.file.text, undefined, 'binary content is never handed to the Agent as text');
});

test('E06 §6/§7: neither the delivery-read response nor the resume text leaks a Host-private path', async t => {
  const f = await fixture(t);
  const { delivery, work, grant } = await seedDelivery(f, { bodyText: '正文说明', textFile: { logicalPath: 'report.md', content: '内容' } });
  const readText = (await f.port('delivery-read', { deliveryId: delivery.deliveryId }, f.context())).content[0]!.text;
  const fileText = (await f.port('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'report.md' }, f.context())).content[0]!.text;
  const resumeText = composeExternalResumeText(delivery, work, grant);
  for (const text of [readText, fileText, resumeText]) {
    for (const token of PRIVATE_TOKENS) assert.ok(!text.includes(token), `the token ${token} must never cross into Agent-visible text`);
  }
  // the resume text still carries the delivery identity, hash and the chunked-read instruction
  assert.ok(resumeText.includes(delivery.deliveryId));
  assert.ok(resumeText.includes(delivery.manifestHash));
  assert.ok(resumeText.includes('delivery-read'), 'the resume text names the chunked read entry');
  assert.ok(resumeText.includes(String(delivery.body!.text.length)), 'the resume text reports bodyChars');
});

test('E06 §9: another Task original Agent reading the same deliveryId gets external_delivery_not_found', async t => {
  const f = await fixture(t);
  const { delivery } = await seedDelivery(f, { bodyText: '正文', textFile: { logicalPath: 'report.md', content: 'x' } });
  let caught: unknown;
  try { await f.foreignPort('delivery-read', { deliveryId: delivery.deliveryId }, f.context()); }
  catch (error) { caught = error; }
  assert.ok(caught instanceof ExternalWorkError, 'a foreign owner is refused');
  assert.equal((caught as ExternalWorkError).code, 'external_delivery_not_found');
  assert.equal((caught as ExternalWorkError).status, 404);
  // metadata and body both stay hidden — the foreign port never even gets a partial view
  let caughtFile: unknown;
  try { await f.foreignPort('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'report.md' }, f.context()); }
  catch (error) { caughtFile = error; }
  assert.equal((caughtFile as ExternalWorkError).code, 'external_delivery_not_found');
});

test('PM AB11/12: changed preserved bytes are refused before any model-visible file content', async t => {
  const f = await fixture(t);
  const { delivery } = await seedDelivery(f, { bodyText: 'original report', textFile: { logicalPath: 'report.md', content: 'ORIGINAL' } });
  const ref = delivery.storage![0]!;
  f.files.set(ref.relativePath, Buffer.from('DIFFERENT_CONTENT_WITH_OLD_RECEIPT'));
  await assert.rejects(f.port('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'report.md' }, f.context()), error => error instanceof ExternalWorkError && error.code === 'external_delivery_preserved_bytes_mismatch');
});

test('PM AB12: legal large facts never hide the body, files, or metadata continuation', async t => {
  const f = await fixture(t);
  const facts = { done: Array.from({ length: 48 }, (_, index) => `${index}:` + 'a'.repeat(700)), notDone: [], failed: [], unknown: [] };
  const { delivery } = await seedDelivery(f, { bodyText: 'BODY_ONLY_19C4', textFile: { logicalPath: 'report.md', content: 'FILE_ONLY_8A12' }, facts });
  const body = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId }, f.context()));
  assert.equal(body.body?.text, 'BODY_ONLY_19C4');
  const file = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'report.md' }, f.context()));
  assert.equal(file.file?.text, 'FILE_ONLY_8A12');
  let meta = body.metadata?.text ?? '', next = body.metadata?.nextOffset;
  assert.ok(body.metadata, 'oversized metadata has its own bounded, resumable stream');
  for (let reads = 0; next !== null && reads < 20; reads++) {
    assert.ok(Number.isSafeInteger(next));
    const part = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId, metadataOffset: next }, f.context()));
    meta += part.metadata.text;
    next = part.metadata.nextOffset;
  }
  assert.equal(next, null);
  assert.deepEqual(JSON.parse(meta).facts, facts);
});

test('PM AB12: multibyte file chunks reassemble exactly using the returned byte offsets', async t => {
  const f = await fixture(t);
  const text = '甲'.repeat(4000) + '🟣终';
  const { delivery } = await seedDelivery(f, { bodyText: 'utf8', textFile: { logicalPath: 'utf8.md', content: text } });
  let offset = 0, result = '';
  for (let reads = 0; reads < 20; reads++) {
    const view = f.payload(await f.port('delivery-read', { deliveryId: delivery.deliveryId, logicalPath: 'utf8.md', fileOffset: offset }, f.context()));
    result += view.file.text;
    if (view.file.nextFileOffset === null) break;
    assert.ok(view.file.nextFileOffset > offset);
    offset = view.file.nextFileOffset;
  }
  assert.equal(result, text);
});
