import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { createReceiverAppToken } from '../src/host/cloud-work-receiver/github-app-token.ts';
import { receiverConfig } from './cloud-work-receiver-helpers.ts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const time = Date.parse('2026-11-30T15:00:00.000Z');
function fixture() {
  const calls: { path: string; auth: string; body: any }[] = [];
  const payloads: Record<string, any> = {
    '/app': { id: 77, slug: 'optracall-synthetic-writer' },
    '/app/installations/88': { app_id: 77, suspended_at: null },
    '/app/installations/88/access_tokens': { token: 'SYNTHETIC_INSTALLATION_ONLY', expires_at: new Date(time + 3600000).toISOString(), permissions: { contents: 'write', issues: 'write', actions: 'read' } },
    '/users/optracall-synthetic-writer%5Bbot%5D': { id: 9001, type: 'Bot' },
  };
  const options = { appId: '77', installationId: '88', privateKey: pem, config: receiverConfig({ trustedAppIds: ['77'] }), now: () => time, fetchImpl: (async (input, init) => {
    const url = new URL(String(input)); assert.equal(url.origin, 'https://api.github.com');
    const auth = new Headers(init?.headers).get('authorization')!;
    calls.push({ path: url.pathname, auth, body: init?.body ? JSON.parse(String(init.body)) : null });
    assert.equal(init?.redirect, 'error');
    return new Response(JSON.stringify(payloads[url.pathname]), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch };
  return { options, calls, payloads };
}
test('dedicated writer mints a short-lived RS256 JWT and repository-scoped installation token, then verifies the real bot identity', async () => {
  const f = fixture(), result = await createReceiverAppToken(f.options);
  assert.deepEqual(result, { token: 'SYNTHETIC_INSTALLATION_ONLY', writerId: '9001' });
  const jwt = f.calls[0]!.auth.slice(7), parts = jwt.split('.');
  assert.equal(verify('RSA-SHA256', Buffer.from(parts.slice(0, 2).join('.')), publicKey, Buffer.from(parts[2]!, 'base64url')), true);
  const claims = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString());
  assert.equal(claims.iss, '77'); assert.equal(claims.iat, time / 1000 - 60); assert.equal(claims.exp, time / 1000 + 540);
  assert.deepEqual(f.calls[2]!.body, { repository_ids: [123], permissions: { contents: 'write', issues: 'write', actions: 'read' } });
  assert.equal(f.calls[3]!.auth, 'Bearer SYNTHETIC_INSTALLATION_ONLY', 'the public REST bot endpoint uses the installation token, not the App JWT');
  assert.ok(f.calls.every(call => !call.path.includes('/git/') && !call.path.includes('/issues')));
});
for (const problem of ['untrusted-app', 'wrong-app', 'wrong-installation', 'suspended', 'wrong-bot', 'expired', 'missing-actions'] as const) test(`App credentials refuse ${problem}`, async () => {
  const f = fixture();
  switch (problem) {
    case 'untrusted-app': f.options.config.trustedAppIds = []; break;
    case 'wrong-app': f.payloads['/app'].id = 99; break;
    case 'wrong-installation': f.payloads['/app/installations/88'].app_id = 99; break;
    case 'suspended': f.payloads['/app/installations/88'].suspended_at = new Date(time).toISOString(); break;
    case 'wrong-bot': f.payloads['/users/optracall-synthetic-writer%5Bbot%5D'].id = 9999; break;
    case 'expired': f.payloads['/app/installations/88/access_tokens'].expires_at = new Date(time).toISOString(); break;
    case 'missing-actions': delete f.payloads['/app/installations/88/access_tokens'].permissions.actions; break;
  }
  await assert.rejects(createReceiverAppToken(f.options));
});
