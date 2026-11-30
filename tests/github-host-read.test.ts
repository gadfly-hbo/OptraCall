import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteServiceBackend } from '../src/host/service-connection-mcp.ts';
import { githubHostReadRoute } from '../src/host/github-host-read.ts';
import type { ServiceConnection } from '../src/host/service-connection-types.ts';

const connection: ServiceConnection = { service: 'github', connectionId: 'github-evidence', revision: 1, status: 'verified', scopes: ['read'], repositories: ['acme/test'], tools: [], credentialsConfigured: { accessToken: true, refreshToken: false, clientSecret: false, authorizationCode: false }, updatedAt: new Date().toISOString() };
const credentials = { accessToken: 'synthetic-evidence-token' };
const sha = 'a'.repeat(40);
const request = { repositoryId: 'acme/test', method: 'commit', sha };

test('narrow evidence routes reject URL/ref/path injection and unbounded job identity', () => {
  for (const input of [{ ...request, sha: 'main' }, { ...request, repositoryId: 'https://attacker.test/a/b' }, { ...request, method: 'POST' }, { ...request, method: 'file', path: '../secret' }, { ...request, method: 'file', path: 'https://attacker.test' }, { ...request, method: 'jobs', runId: 1, attempt: 0 }, { ...request, method: 'jobs', runId: 1, attempt: 1, page: 101 }, { ...request, method: 'job-logs', jobId: -1 }]) assert.throws(() => githubHostReadRoute(input));
  assert.equal(githubHostReadRoute({ ...request, method: 'tree' }).path, `/repos/acme/test/git/trees/${sha}?recursive=1`);
});

test('same connector reads the full signed REST commit; no synthetic MCP method or foreground call is used', async () => {
  let calls = 0;
  const fullCommit = { sha, parents: [], commit: { tree: { sha }, verification: { verified: true }, message: 'state' }, committer: { id: 123 } };
  const backend = new RemoteServiceBackend({ fetch: async (url, init) => {
    calls++;
    assert.equal(String(url), `https://api.github.com/repos/acme/test/commits/${sha}`);
    assert.equal(init?.method, 'GET'); assert.equal(new Headers(init?.headers).get('authorization'), `Bearer ${credentials.accessToken}`);
    return new Response(JSON.stringify(fullCommit), { status: 200 });
  } });
  assert.deepEqual(await backend.githubRead({ connection, credentials, request }), { structuredContent: fullCommit });
  assert.equal(calls, 1);
  await assert.rejects(backend.githubRead({ connection, credentials, request: { ...request, repositoryId: 'acme/another' } }));
  assert.equal(calls, 1);
});

test('GitHub job-log redirect never forwards OAuth; untrusted redirects are refused', async () => {
  for (const permitted of [true, false]) {
    const calls: { url: string; headers: Headers }[] = [];
    const backend = new RemoteServiceBackend({ fetch: async (url, init) => {
      calls.push({ url: String(url), headers: new Headers(init?.headers) });
      if (calls.length === 1) return new Response(null, { status: 302, headers: { location: permitted ? 'https://synthetic.blob.core.windows.net/logs?sig=private' : 'https://attacker.test/logs' } });
      return new Response('short marker log', { status: 200 });
    } });
    const call = () => backend.githubRead({ connection, credentials, request: { repositoryId: 'acme/test', method: 'job-logs', jobId: 77 } });
    if (permitted) {
      assert.deepEqual(await call(), { structuredContent: { text: 'short marker log' } });
      assert.equal(calls[1]!.headers.has('authorization'), false);
    } else { await assert.rejects(call()); assert.equal(calls.length, 1); }
  }
});

test('pinned raw bytes work above the MCP Contents encoding limit and remain exact', async () => {
  const bytes = Buffer.alloc(1024 * 1024 + 17, 127);
  const backend = new RemoteServiceBackend({ fetch: async (_url, init) => {
    assert.equal(new Headers(init?.headers).get('accept'), 'application/vnd.github.raw+json');
    return new Response(bytes, { status: 200 });
  } });
  const value = await backend.githubRead({ connection, credentials, request: { ...request, method: 'file', path: 'results/report.bin' } }) as { structuredContent: { content: string; size: number } };
  assert.deepEqual(Buffer.from(value.structuredContent.content, 'base64'), bytes);
  assert.equal(value.structuredContent.size, bytes.length);
});

test('cancellation, original connection close, byte bound and changed epoch fail closed', async () => {
  const aborted = new AbortController(); aborted.abort();
  let calls = 0;
  const backend = new RemoteServiceBackend({ maxResponseBytes: 10, fetch: async () => { calls++; return new Response('x'.repeat(11)); } });
  await assert.rejects(backend.githubRead({ connection, credentials, request, signal: aborted.signal }));
  assert.equal(calls, 0);
  await assert.rejects(backend.githubRead({ connection, credentials, request }));
  let closeNow: () => Promise<void> = async () => {};
  const closing = new RemoteServiceBackend({ fetch: async (_url, init) => {
    await closeNow();
    init?.signal?.throwIfAborted();
    return new Response('{}');
  } });
  closeNow = () => closing.close(connection.connectionId);
  await assert.rejects(closing.githubRead({ connection, credentials, request }));
  let current = true;
  const changed = new RemoteServiceBackend({ fetch: async () => { current = false; return new Response('{}'); } });
  await assert.rejects(changed.githubRead({ connection, credentials, request, isCurrent: () => current }));
});
