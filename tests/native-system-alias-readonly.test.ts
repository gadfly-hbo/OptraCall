import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { transform } from 'esbuild';
import { parseSessionEntries, SessionManager } from '../src/agent/sdk.ts';
import { readNativeSessionSnapshot } from '../src/host/native-session-snapshot.ts';

// Exercise the actual reader, not just its predicate. Only this product module's
// filesystem and platform imports are controlled; the SDK public functions and
// file handles are real and unchanged. This is not macOS installation evidence.
const sourcePath = new URL('../src/host/native-session-snapshot.ts', import.meta.url);
const nativeRequire = createRequire(import.meta.url);
let compiled: Promise<string> | undefined;
async function controlledReader(platform: string, alias: string, resolved: string) {
  const parent = path.resolve('.local/native-system-alias-readonly');
  await fs.mkdir(parent, { recursive: true });
  const directory = await fs.mkdtemp(path.join(parent, 'reader-'));
  const logicalDirectory = alias + '/optracall-native-' + randomUUID();
  const file = path.join(directory, 'native.jsonl');
  const logicalFile = logicalDirectory + '/native.jsonl';
  const sessionId = randomUUID(), timestamp = new Date().toISOString();
  const bytes = Buffer.from([
    { type: 'session', version: 3, id: sessionId, timestamp, cwd: logicalDirectory },
    { type: 'message', id: 'reply', parentId: null, timestamp, message: { role: 'assistant', content: [{ type: 'text', text: 'synthetic alias reply' }] } },
  ].map(value => JSON.stringify(value)).join('\n') + '\n');
  await fs.writeFile(file, bytes);
  const realpathCalls: string[] = [], opened: string[] = [];
  const physical = (value: string) => value === logicalDirectory || value.startsWith(logicalDirectory + '/')
    ? path.join(directory, path.relative(logicalDirectory, value)) : value;
  const filesystem = {
    ...fs,
    async lstat(value: string) {
      if (value === alias) return { isSymbolicLink: () => true, isDirectory: () => false };
      return fs.lstat(physical(value));
    },
    async realpath(value: string) {
      realpathCalls.push(value);
      return value === alias ? resolved : fs.realpath(physical(value));
    },
    async open(value: string, flags: number) {
      opened.push(value);
      return fs.open(physical(value), flags);
    },
  };
  compiled ??= fs.readFile(sourcePath, 'utf8').then(source => transform(source, { loader: 'ts', format: 'cjs', target: 'node25' })).then(result => result.code);
  const module = { exports: {} as Record<string, unknown> };
  runInNewContext(await compiled, {
    module, exports: module.exports, Buffer, TextDecoder, process: { platform },
    require(specifier: string) {
      if (specifier === 'node:fs/promises') return filesystem;
      if (specifier === '../agent/sdk.ts') return { parseSessionEntries, SessionManager };
      return nativeRequire(specifier);
    },
  });
  const read = module.exports.readNativeSessionSnapshot as typeof readNativeSessionSnapshot;
  return { file, bytes, sessionId, logicalFile, logicalDirectory, realpathCalls, opened,
    read: (budget?: number) => read(logicalFile, logicalDirectory, logicalDirectory, budget),
  };
}

for (const alias of ['/tmp', '/var']) test('actual readonly reader accepts exact controlled darwin alias ' + alias, async () => {
  const f = await controlledReader('darwin', alias, '/private' + alias);
  const value = await f.read();
  assert.equal(value.manager.getSessionId(), f.sessionId);
  assert.equal(value.entries.length, 1);
  assert.equal(value.branchIds.has('reply'), true);
  assert.deepEqual(f.realpathCalls, [alias]);
  assert.equal(f.opened.length, 1);
  assert.deepEqual(await fs.readFile(f.file), f.bytes);
});

test('actual reader refuses non-darwin aliases before resolving their targets', async () => {
  for (const platform of ['linux', 'win32']) {
    const f = await controlledReader(platform, '/tmp', '/private/tmp');
    await assert.rejects(f.read(), /session_history_unavailable/);
    assert.deepEqual(f.realpathCalls, [], 'a refused platform must not traverse a symlink target');
    assert.deepEqual(f.opened, []);
    assert.deepEqual(await fs.readFile(f.file), f.bytes);
  }
});

test('actual reader refuses user-controlled ancestors before resolving their targets', async () => {
  const f = await controlledReader('darwin', '/user-controlled-alias', '/private/tmp');
  await assert.rejects(f.read(), /session_history_unavailable/);
  assert.deepEqual(f.realpathCalls, [], 'an untrusted path must not traverse its target');
  assert.deepEqual(f.opened, []);
  assert.deepEqual(await fs.readFile(f.file), f.bytes);
});

test('actual reader refuses an exact system path with a different resolved target', async () => {
  const f = await controlledReader('darwin', '/tmp', '/private/var');
  await assert.rejects(f.read(), /session_history_unavailable/);
  assert.deepEqual(f.realpathCalls, ['/tmp']);
  assert.deepEqual(f.opened, []);
  assert.deepEqual(await fs.readFile(f.file), f.bytes);
});

test('actual reader preserves its byte budget after accepting a system alias', async () => {
  const f = await controlledReader('darwin', '/tmp', '/private/tmp');
  await assert.rejects(f.read(1), /native_snapshot_too_large/);
  assert.deepEqual(f.opened, []);
  assert.deepEqual(await fs.readFile(f.file), f.bytes);
});

for (const alias of ['/tmp', '/var']) test('real macOS native history remains readable through ' + alias + ' after reopening', {
  skip: process.platform !== 'darwin' ? 'NOT_RUN: requires the actual macOS system alias' : false,
}, async () => {
  assert.equal((await fs.lstat(alias)).isSymbolicLink(), true);
  assert.equal(await fs.realpath(alias), '/private' + alias);
  const directory = await fs.mkdtemp(alias + '/optracall-native-169-');
  const file = path.join(directory, 'session.jsonl'), sessionId = randomUUID();
  const bytes = Buffer.from(JSON.stringify({ type: 'session', version: 3, id: sessionId, timestamp: new Date().toISOString(), cwd: directory }) + '\n');
  await fs.writeFile(file, bytes);
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await readNativeSessionSnapshot(file, directory, directory)).manager.getSessionId(), sessionId);
    assert.deepEqual(await fs.readFile(file), bytes);
  }
});
