import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment, type ExternalWorkV2Request } from '../src/host/external-work-v2.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const commit = 'a'.repeat(40);
const file = (overrides: Record<string, unknown> = {}) => ({ repo: 'openai/synthetic', commit, path: 'reports/result.md', bytes: 12, sha256: sha256('result'), mediaType: 'text/markdown', ...overrides });
const machine = (value: unknown) => `\`\`\`optracall-work/v2\n${JSON.stringify(value)}\n\`\`\``;
const claim = (overrides: Record<string, unknown> = {}) => ({ protocol: 'optracall-work/v2', action: 'claim', workId: 'work-1', revision: 1, requestId: 'request-1', agentInstance: 'audit-only', ...overrides });
const deliver = (overrides: Record<string, unknown> = {}) => claim({ action: 'deliver', claimId: 'claim-1', epoch: 1, deliveryId: 'delivery-1', facts: { done: ['完成合成报告'], notDone: [], failed: [], unknown: ['身份仍未知'] }, files: [file()], ...overrides });
const parse = (body: string, envelope: 'created' | 'edited' | 'deleted' = 'created', authorId: string | number = '123') => parseOptraCallWorkV2Comment({ envelope, authorId, body });
const expectCode = (code: string) => (error: unknown) => { assert.ok(error instanceof ExternalWorkError, String(error)); assert.equal((error as ExternalWorkError).code, code); return true; };

test('v2 claim trusts the GitHub envelope id and treats instance/principal text as audit only', () => {
  const request = parse(machine(claim({ principal: 'self-asserted-attacker' })), 'created', 123);
  assert.equal(request.principal, '123');
  assert.equal(request.agentInstance, 'audit-only');
  assert.equal(request.protocol, 'optracall-work/v2');
  assert.equal(request.action, 'claim');
});

test('v2 only accepts a new comment with exactly one strict machine block', () => {
  for (const envelope of ['edited', 'deleted'] as const) assert.throws(() => parse(machine(claim()), envelope), expectCode('external_v2_comment_not_new'));
  assert.throws(() => parse(`${machine(claim())}\n${machine(claim({ requestId: 'second' }))}`), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parse(machine(claim({ expression: 'process.exit(1)' }))), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parse(machine(claim({ action: 'claim', workId: 'x'.repeat(101) }))), expectCode('external_v2_protocol_invalid'));
});

test('v2 deliver preserves comment text, facts, fixed files and their hashes', () => {
  const request = parse(`合成报告正文\n唯一内容 DELIVERY_SENTINEL\n${machine(deliver())}`);
  assert.equal(request.commentText.includes('DELIVERY_SENTINEL'), true);
  assert.equal(request.commentTextSha256, sha256(request.commentText));
  assert.deepEqual(request.facts, { done: ['完成合成报告'], notDone: [], failed: [], unknown: ['身份仍未知'] });
  assert.equal(request.files?.length, 1);
  assert.equal(request.files?.[0]?.commit, commit);
  assert.throws(() => parse(machine(deliver({ claimId: undefined }))), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parse(machine(deliver({ facts: { done: [], notDone: [], failed: [] } }))), expectCode('external_v2_protocol_invalid'));
});

test('v2 file manifest rejects mutable sources, traversal, bad hashes and every byte/count overflow', () => {
  const badFiles = [
    file({ commit: 'main' }),
    file({ path: '../secret' }),
    file({ path: '/etc/passwd' }),
    file({ path: 'https://example.invalid/file' }),
    file({ sha256: 'bad' }),
    file({ bytes: 20 * 1024 * 1024 + 1 }),
  ];
  for (const bad of badFiles) assert.throws(() => parse(machine(deliver({ files: [bad] }))), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parse(machine(deliver({ files: Array.from({ length: 21 }, () => file()) }))), expectCode('external_v2_protocol_invalid'));
  assert.throws(() => parse(machine(deliver({ files: [file({ bytes: 20 * 1024 * 1024 }), file({ path: 'other.md', bytes: 20 * 1024 * 1024 }), file({ path: 'third.md', bytes: 10 * 1024 * 1024 + 1 })] }))), expectCode('external_v2_protocol_invalid'));
  const exactTotal = parse(machine(deliver({ files: [file({ bytes: 20 * 1024 * 1024 }), file({ path: 'other.md', bytes: 20 * 1024 * 1024 }), file({ path: 'third.md', bytes: 10 * 1024 * 1024 })] })));
  assert.equal(exactTotal.files?.reduce((sum, entry) => sum + entry.bytes, 0), 50 * 1024 * 1024);
});

test('v2 request hash covers principal and every material field, not only the request id', () => {
  const base = parse(`正文\n${machine(deliver())}`);
  const same = parse(`正文\n${machine(deliver())}`, 'created', 123);
  assert.equal(externalWorkV2RequestHash(base), externalWorkV2RequestHash(same));
  const variants: ExternalWorkV2Request[] = [
    { ...base, principal: '124' },
    { ...base, revision: 2 },
    { ...base, claimId: 'claim-2' },
    { ...base, epoch: 2 },
    { ...base, commentText: '不同正文', commentTextSha256: sha256('不同正文') },
    { ...base, facts: { ...base.facts!, done: ['不同事实'] } },
    { ...base, files: [file({ path: 'different.md', sha256: sha256('different') })] },
  ];
  for (const variant of variants) assert.notEqual(externalWorkV2RequestHash(base), externalWorkV2RequestHash(variant));
});

test('v2 comment limit is measured in UTF-8 bytes', () => {
  assert.throws(() => parse(`正文${'界'.repeat(22_000)}${machine(claim())}`), expectCode('external_v2_protocol_invalid'));
});
