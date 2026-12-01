import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readNativeSessionSnapshot } from '../src/host/native-session-snapshot.ts';

// This standard Node test child mocks only the filesystem used by a fresh
// product-reader instance. Its SDK dependencies are preloaded with real fs;
// official SDK objects and actual file handles remain unchanged. A child-local
// platform value is a controlled branch test, not real macOS validation.
const execFile = promisify(execFileCallback);
const fixturePath = new URL('./fixtures/native-system-alias-reader.mjs', import.meta.url);
type Probe = { status: 'ok' | 'rejected'; error?: string; sessionMatches?: boolean; entries?: number; hasReply?: boolean; originalError?: string; realpathCalls: string[]; opens: number; unchanged: boolean };
async function probe(platform: string, alias: string, resolved: string, budget?: number): Promise<Probe> {
  const { stdout } = await execFile(process.execPath, ['--experimental-test-module-mocks', fileURLToPath(fixturePath), JSON.stringify({ platform, alias, resolved, budget })], { maxBuffer: 1024 * 1024 });
  const value = JSON.parse(stdout.trim()) as Probe;
  assert.equal(value.originalError, 'ENOENT', 'the preloaded production reader must retain real filesystem bindings');
  assert.equal(value.unchanged, true);
  return value;
}

for (const alias of ['/tmp', '/var']) test('actual readonly reader accepts exact controlled darwin alias ' + alias, async () => {
  const value = await probe('darwin', alias, '/private' + alias);
  assert.equal(value.status, 'ok');
  assert.equal(value.sessionMatches, true);
  assert.equal(value.entries, 1);
  assert.equal(value.hasReply, true);
  assert.deepEqual(value.realpathCalls, [alias]);
  assert.equal(value.opens, 1);
});

test('actual reader refuses non-darwin aliases before resolving their targets', async () => {
  for (const platform of ['linux', 'win32']) {
    const value = await probe(platform, '/tmp', '/private/tmp');
    assert.equal(value.error, 'session_history_unavailable');
    assert.deepEqual(value.realpathCalls, [], 'a refused platform must not traverse a symlink target');
    assert.equal(value.opens, 0);
  }
});

test('actual reader refuses user-controlled ancestors before resolving their targets', async () => {
  const value = await probe('darwin', '/user-controlled-alias', '/private/tmp');
  assert.equal(value.error, 'session_history_unavailable');
  assert.deepEqual(value.realpathCalls, [], 'an untrusted path must not traverse its target');
  assert.equal(value.opens, 0);
});

test('actual reader refuses an exact system path with a different resolved target', async () => {
  const value = await probe('darwin', '/tmp', '/private/var');
  assert.equal(value.error, 'session_history_unavailable');
  assert.deepEqual(value.realpathCalls, ['/tmp']);
  assert.equal(value.opens, 0);
});

test('actual reader preserves its byte budget after accepting a system alias', async () => {
  const value = await probe('darwin', '/tmp', '/private/tmp', 1);
  assert.equal(value.error, 'native_snapshot_too_large');
  assert.equal(value.opens, 0);
});

for (const alias of ['/tmp', '/var']) test('real macOS native history remains readable through ' + alias + ' after reopening', {
  skip: process.platform !== 'darwin' ? 'NOT_RUN: requires the actual macOS system alias' : false,
}, async () => {
  assert.equal((await fs.lstat(alias)).isSymbolicLink(), true);
  assert.equal(await fs.realpath(alias), '/private' + alias);
  // /var itself is not writable by an ordinary macOS user. /var/tmp still
  // traverses the same /var alias while keeping all fixture writes in temp.
  const temporaryParent = alias === '/var' ? '/var/tmp' : '/tmp';
  const directory = await fs.mkdtemp(temporaryParent + '/optracall-native-169-');
  const file = path.join(directory, 'session.jsonl'), sessionId = randomUUID();
  const bytes = Buffer.from(JSON.stringify({ type: 'session', version: 3, id: sessionId, timestamp: new Date().toISOString(), cwd: directory }) + '\n');
  await fs.writeFile(file, bytes);
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await readNativeSessionSnapshot(file, directory, directory)).manager.getSessionId(), sessionId);
    assert.deepEqual(await fs.readFile(file), bytes);
  }
});
