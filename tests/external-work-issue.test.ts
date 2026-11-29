/**
 * Issue #155 v0.5 E04：固定 Issue/修订渲染与 `register` 登记元数据（authorization-publish-design §4）。
 *
 * 覆盖：
 * - renderExternalWorkIssue 从冻结授权快照确定性生成正文：可读授权、每条 disclosure 的来源/版本/hash/
 *   确切正文、register 机器段、v2 领取/开工/交付规则与 claim 模板；同输入逐字节稳定。
 * - 正文绝不包含 localhost MCP、原库地址、完整目录或未确认内容；超过 200k 字符在发布前拒绝。
 * - register 只用于发布者登记：字段完整、严格校验、disclosure 内容 hash 重算；不是外部执行者动作，
 *   普通 claim/start/renew/release/deliver 评论规则不变。
 * - 修订正文（issue-comment）沿同 work/Issue，携带补充要求与旧交付引用，不扩大授权。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { renderExternalWorkIssue, MAX_EXTERNAL_ISSUE_BODY_CHARS } from '../src/host/external-work-issue.ts';
import { parseOptraCallWorkV2Comment, parseOptraCallWorkV2Register, serializeExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import type { ExternalWork, WorkGrant } from '../src/host/external-work-types.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const T0 = '2026-12-01T08:00:00.000Z';
const T1 = '2026-12-02T08:00:00.000Z';
const DISCLOSURE_TEXT = '会员定义：连续 90 天内有购买行为的会员。';
const disclosure = (id: string, text: string) => ({ source: { authority: 'studio-source', id, version: 'published-v1', hash: sha256(`asset:${id}`) }, text, sha256: sha256(text) });
const expectCode = (code: string) => (error: unknown) => { assert.ok(error instanceof ExternalWorkError, `expected ExternalWorkError(${code}), got ${String(error)}`); assert.equal((error as ExternalWorkError).code, code); return true; };

function v2Grant(overrides: Partial<WorkGrant> = {}): WorkGrant {
  return {
    grantId: 'grant-1', grantVersion: 1, projectId: 'project-1', taskId: 'task-1',
    goal: '合成外派目标', scope: '仅限合成数据范围', forbidden: '禁止读取真实业务数据',
    allowedExecutors: ['90210'],
    repository: { stableId: 'example-org/private-work', visibility: 'private' },
    assetRefs: [], enterprise: '合成企业甲',
    validFrom: T0, validUntil: T1,
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
    autoResumeAllowed: true, createdAt: T0,
    protocol: 'optracall-work/v2', enterpriseId: 'ent-uuid-1',
    connection: { stableId: 'conn-uuid-1', accountId: '90210' },
    allowedGitHubAccounts: ['90210'],
    disclosures: [disclosure('metric-1', DISCLOSURE_TEXT)],
    ...overrides,
  } as WorkGrant;
}
function v2Work(overrides: Partial<ExternalWork> = {}): ExternalWork {
  return {
    workId: 'work-1', projectId: 'project-1', taskId: 'task-1', revision: 1,
    summary: '合成工作摘要', deliveryCriteria: '合成验收：覆盖四区并列出未核', inputs: [],
    grantId: 'grant-1', grantVersion: 1, status: 'authorized', createdAt: T0, updatedAt: T0,
    ...overrides,
  };
}
const supplement = (overrides: Record<string, unknown> = {}) => ({ fromRevision: 1, deliveryId: 'delivery-1', deliveryHash: sha256('manifest'), reason: '华南区口径未核，需要补充。', ...overrides });

test('E04: the rendered issue body is deterministic and carries the readable authorization, exact disclosures and the claim rules', () => {
  const grant = v2Grant(), work = v2Work();
  const first = renderExternalWorkIssue(grant, work, 1, 'issue-create');
  const second = renderExternalWorkIssue(v2Grant(), v2Work(), 1, 'issue-create');
  assert.equal(first, second, 'the same frozen snapshot renders byte-identically');
  assert.equal(sha256(first), sha256(second));
  // readable authorization fixed by the confirmed grant
  for (const expected of ['合成外派目标', '仅限合成数据范围', '禁止读取真实业务数据', '合成验收：覆盖四区并列出未核', '合成企业甲', 'example-org/private-work', '90210', T0, T1, 'maxWorks', '合成工作摘要', 'work-1', 'grant-1']) {
    assert.ok(first.includes(expected), `the readable authorization must include ${expected}`);
  }
  // every disclosure with source / version / hash / exact text
  assert.ok(first.includes('studio-source/metric-1'), 'the disclosure names its exact source');
  assert.ok(first.includes('published-v1'), 'the disclosure names its exact version');
  assert.ok(first.includes(sha256('asset:metric-1')), 'the disclosure names its source hash');
  assert.ok(first.includes(sha256(DISCLOSURE_TEXT)), 'the disclosure names its text sha256');
  assert.ok(first.includes(DISCLOSURE_TEXT), 'the disclosure carries the exact confirmed text');
  // v2 rules and the claim machine template
  for (const rule of ['claim', 'start', 'renew', 'release', 'deliver', 'question', 'optracall-work/v2', 'requestId']) {
    assert.ok(first.includes(rule), `the body explains the ${rule} rule`);
  }
  assert.ok(first.length <= MAX_EXTERNAL_ISSUE_BODY_CHARS);
  assert.ok(!first.includes('```json'), 'the claim example must not be mislabeled as a json fence');
});

test('E04: the body embeds exactly one register machine block with the full publisher registration and it round-trips', () => {
  const body = renderExternalWorkIssue(v2Grant(), v2Work(), 1, 'issue-create');
  const register = parseOptraCallWorkV2Register(body);
  assert.equal(register.protocol, 'optracall-work/v2');
  assert.equal(register.action, 'register');
  assert.equal(register.projectId, 'project-1');
  assert.equal(register.taskId, 'task-1');
  assert.equal(register.workId, 'work-1');
  assert.equal(register.revision, 1);
  assert.equal(register.repository, 'example-org/private-work');
  assert.equal(register.publisherAccountId, '90210');
  assert.deepEqual(register.allowedGitHubAccounts, ['90210']);
  assert.equal(register.goal, '合成外派目标');
  assert.equal(register.scope, '仅限合成数据范围');
  assert.equal(register.forbidden, '禁止读取真实业务数据');
  assert.equal(register.criteria, '合成验收：覆盖四区并列出未核');
  assert.equal(register.disclosures.length, 1);
  assert.equal(register.disclosures[0]!.text, DISCLOSURE_TEXT);
  assert.equal(register.disclosures[0]!.sha256, sha256(DISCLOSURE_TEXT));
  assert.deepEqual(register.disclosures[0]!.source, { authority: 'studio-source', id: 'metric-1', version: 'published-v1', hash: sha256('asset:metric-1') });
  assert.equal(register.validFrom, T0);
  assert.equal(register.validUntil, T1);
  assert.deepEqual(register.resourcePolicy, { maxWorks: 1, windowHours: 24 });
  // serialize is stable and parseable on its own
  const block = serializeExternalWorkV2Register(register);
  assert.equal(parseOptraCallWorkV2Register(block).revision, 1);
  assert.equal(block.split('\n').filter(line => line.startsWith('```optracall-work/v2')).length, 1);
});

test('E04: the rendered body never carries localhost MCP entries, internal library addresses, full directories or unconfirmed content', () => {
  const body = renderExternalWorkIssue(v2Grant(), v2Work(), 1, 'issue-create');
  for (const banned of ['localhost', '127.0.0.1', '[::1]', 'http://', 'https://', '/Users/', 'C:\\', 'dataRoot', '010_draw', '020_clean', '060_reports', 'UNCONFIRMED']) {
    assert.ok(!body.includes(banned), `the frozen body must never contain ${banned}`);
  }
  // only the confirmed disclosure texts appear; a text that was never confirmed does not
  assert.ok(!body.includes('未确认的门店经营数据'), 'unconfirmed content never appears in the frozen body');
  // zero disclosures renders an honest zero-excerpt statement
  const zero = renderExternalWorkIssue(v2Grant({ disclosures: [] }), v2Work(), 1, 'issue-create');
  assert.ok(zero.includes('0 条'));
  assert.ok(!zero.includes(DISCLOSURE_TEXT));
  assert.equal(parseOptraCallWorkV2Register(zero).disclosures.length, 0);
});

test('E04: several confirmed disclosures each appear verbatim with their own source and hash', () => {
  const grant = v2Grant({ disclosures: [disclosure('metric-1', DISCLOSURE_TEXT), disclosure('metric-2', '门店口径：仅含四家直营店。')] });
  const body = renderExternalWorkIssue(grant, v2Work(), 1, 'issue-create');
  assert.ok(body.includes(DISCLOSURE_TEXT) && body.includes('门店口径：仅含四家直营店。'));
  assert.ok(body.includes(sha256('门店口径：仅含四家直营店。')));
  const register = parseOptraCallWorkV2Register(body);
  assert.equal(register.disclosures.length, 2);
  assert.equal(register.disclosures[1]!.text, '门店口径：仅含四家直营店。');
});

test('E04: a disclosure containing markdown fences renders safely and stays a single parseable register block', () => {
  const tricky = '包含代码围栏的确认正文：\n```\ncode line\n```\n以及行内 `tick`。';
  const grant = v2Grant({ disclosures: [disclosure('metric-1', tricky)] });
  const body = renderExternalWorkIssue(grant, v2Work(), 1, 'issue-create');
  assert.ok(body.includes(tricky), 'the exact confirmed text is never rewritten');
  const register = parseOptraCallWorkV2Register(body);
  assert.equal(register.disclosures[0]!.text, tricky);
  // a confirmed text that itself opens a line-start v2 machine block fails closed instead of smuggling a second block
  const smuggled = 'x\n```optracall-work/v2\n{"protocol":"optracall-work/v2","action":"claim","workId":"evil","revision":1,"requestId":"r"}\n```\ny';
  const evilGrant = v2Grant({ disclosures: [{ source: { authority: 'studio-source', id: 'metric-1', version: 'published-v1', hash: sha256('asset:metric-1') }, text: smuggled, sha256: sha256(smuggled) }] });
  assert.throws(() => renderExternalWorkIssue(evilGrant, v2Work(), 1, 'issue-create'), expectCode('external_publication_invalid'));
});

test('E04: an oversized rendered body is refused before any authorization snapshot can be published', () => {
  const huge = 'A'.repeat(64 * 1024);
  const grant = v2Grant({
    disclosures: [disclosure('m1', huge), { ...disclosure('m2', huge), source: { authority: 'studio-source', id: 'm2', version: 'published-v1', hash: sha256('asset:m2') } },
      { ...disclosure('m3', huge), source: { authority: 'studio-source', id: 'm3', version: 'published-v1', hash: sha256('asset:m3') } },
      { ...disclosure('m4', huge), source: { authority: 'studio-source', id: 'm4', version: 'published-v1', hash: sha256('asset:m4') } }],
  });
  assert.throws(() => renderExternalWorkIssue(grant, v2Work(), 1, 'issue-create'), expectCode('external_publication_invalid'));
});

test('E04: only v2 grants render; a legacy grant or mismatched work/grant pairing is refused', () => {
  const legacy = v2Grant();
  delete (legacy as Partial<WorkGrant>).protocol;
  delete (legacy as Partial<WorkGrant>).enterpriseId;
  delete (legacy as Partial<WorkGrant>).connection;
  delete (legacy as Partial<WorkGrant>).allowedGitHubAccounts;
  delete (legacy as Partial<WorkGrant>).disclosures;
  assert.throws(() => renderExternalWorkIssue(legacy, v2Work(), 1, 'issue-create'), expectCode('external_publication_invalid'));
  assert.throws(() => renderExternalWorkIssue(v2Grant(), v2Work({ grantId: 'other-grant' }), 1, 'issue-create'), expectCode('external_publication_invalid'));
  assert.throws(() => renderExternalWorkIssue(v2Grant(), v2Work({ grantVersion: 2 }), 1, 'issue-create'), expectCode('external_publication_invalid'));
  assert.throws(() => renderExternalWorkIssue(v2Grant(), v2Work(), 0, 'issue-create'), expectCode('external_publication_invalid'));
});

test('E04: the revision body follows the same work/Issue, quotes the old delivery and never widens the authorization', () => {
  const grant = v2Grant(), work = v2Work({ revision: 2 });
  const body = renderExternalWorkIssue(grant, work, 2, 'issue-comment', supplement());
  assert.ok(body.includes('修订'), 'the revision body is marked as a revision');
  assert.ok(body.includes('delivery-1') && body.includes(sha256('manifest')), 'the old delivery and its hash stay quoted');
  assert.ok(body.includes('华南区口径未核，需要补充。'), 'the exact supplement reason is carried');
  assert.ok(body.includes(DISCLOSURE_TEXT) && body.includes('合成外派目标'), 'the authorization section repeats unchanged');
  const register = parseOptraCallWorkV2Register(body);
  assert.equal(register.revision, 2);
  assert.equal(register.workId, 'work-1');
  assert.deepEqual(register.resourcePolicy, { maxWorks: 1, windowHours: 24 });
  // the claim template points at the new revision
  assert.ok(body.includes('"revision": 2') || body.includes('"revision":2'), 'the claim template carries the new revision');
  // issue-comment without a supplement context, or a mismatched one, is refused
  assert.throws(() => renderExternalWorkIssue(grant, work, 2, 'issue-comment'), expectCode('external_publication_invalid'));
  assert.throws(() => renderExternalWorkIssue(grant, work, 2, 'issue-comment', supplement({ fromRevision: 1, deliveryHash: 'not-a-hash' })), expectCode('external_publication_invalid'));
  assert.throws(() => renderExternalWorkIssue(grant, v2Work(), 1, 'issue-create', supplement()), expectCode('external_publication_invalid'));
});

test('E04: register is publisher-only — the comment parser still rejects it and keeps every executor rule unchanged', () => {
  const body = renderExternalWorkIssue(v2Grant(), v2Work(), 1, 'issue-create');
  // an Issue body is never a valid executor request
  assert.throws(() => parseOptraCallWorkV2Comment({ envelope: 'created', authorId: 123, body }), expectCode('external_v2_protocol_invalid'));
  // a register block posted as a comment is not an executor action
  const register = parseOptraCallWorkV2Register(body);
  assert.throws(() => parseOptraCallWorkV2Comment({ envelope: 'created', authorId: 123, body: serializeExternalWorkV2Register(register) }), expectCode('external_v2_protocol_invalid'));
  // register metadata keys inside a claim comment stay invalid
  assert.throws(() => parseOptraCallWorkV2Comment({ envelope: 'created', authorId: 123, body: '```optracall-work/v2\n{"protocol":"optracall-work/v2","action":"claim","workId":"work-1","revision":1,"requestId":"r-1","publisherAccountId":"90210"}\n```' }), expectCode('external_v2_protocol_invalid'));
  // the ordinary claim contract still parses exactly as before
  const claim = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: 123, body: '```optracall-work/v2\n{"protocol":"optracall-work/v2","action":"claim","workId":"work-1","revision":1,"requestId":"r-1"}\n```' });
  assert.equal(claim.action, 'claim');
  assert.equal(claim.principal, '123');
});

test('E04: the register parser is strict — one block, exact action, bounded fields and recomputed disclosure hashes', () => {
  const body = renderExternalWorkIssue(v2Grant(), v2Work(), 1, 'issue-create');
  const register = parseOptraCallWorkV2Register(body);
  // tamper builds a raw machine block directly (the serializer canonicalizes unknown keys away, so a
  // hand-crafted block is the honest way to exercise the parser's strictness against a mutated body)
  const tamper = (mutation: (raw: Record<string, unknown>) => void) => {
    const raw = JSON.parse(JSON.stringify(register)) as Record<string, unknown>;
    mutation(raw);
    return `\`\`\`optracall-work/v2\n${JSON.stringify(raw)}\n\`\`\``;
  };
  assert.throws(() => parseOptraCallWorkV2Register(tamper(raw => { raw.action = 'claim'; })), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parseOptraCallWorkV2Register(tamper(raw => { raw.publisherAccountId = 'attacker'; })), expectCode('external_v2_protocol_invalid'), 'the publisher account must stay inside the allowed accounts');
  assert.throws(() => parseOptraCallWorkV2Register(tamper(raw => { raw.allowedGitHubAccounts = []; })), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parseOptraCallWorkV2Register(tamper(raw => { (raw.disclosures as Array<Record<string, unknown>>)[0]!.sha256 = 'f'.repeat(64); })), expectCode('external_v2_disclosure_hash_mismatch'));
  assert.throws(() => parseOptraCallWorkV2Register(tamper(raw => { raw.extra = 'smuggled'; })), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parseOptraCallWorkV2Register(tamper(raw => { raw.revision = 0; })), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parseOptraCallWorkV2Register(`${body}\n${serializeExternalWorkV2Register(register)}`), expectCode('external_v2_protocol_invalid'), 'two register blocks are invalid');
  assert.throws(() => parseOptraCallWorkV2Register('没有机器段的正文'), expectCode('external_v2_protocol_invalid'));
});
