import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ProjectStore } from '../src/host/project-store.ts';
import { readSavedTaskReply } from '../src/host/project-history.ts';
import { readNativeSessionSnapshot, isMacOSSystemAlias } from '../src/host/native-session-snapshot.ts';

async function fixture(t: { after(fn: () => Promise<void>): void }) {
  const roots = path.resolve('.local/fourbase-modules/m31/implementation/native/test-roots');
  await fs.mkdir(roots, { recursive: true });
  const root = await fs.mkdtemp(path.join(roots, 'readonly-'));
  const projects = new ProjectStore({ dataRoot: path.join(root, 'data'), projectsRoot: path.join(root, 'projects') });
  await projects.init(); t.after(() => projects.close());
  const project = await projects.create({ name: '只读合成项目', configuration: { id: 'synthetic', revision: 1, name: '合成', provider: 'synthetic', model: 'synthetic', baseUrl: 'http://127.0.0.1:1' } });
  const task = await projects.createTask(project.id, { name: '只读任务' });
  return { project, task };
}

test('native reply read refuses an old native version without migrating or rewriting its bytes', async t => {
  const { project, task } = await fixture(t), sessionId = randomUUID(), file = path.join(task.sessionDirectory, 'old.jsonl');
  const timestamp = new Date().toISOString();
  const bytes = Buffer.from(JSON.stringify({ type: 'session', version: 2, id: sessionId, timestamp, cwd: project.rootPath }) + '\n' + JSON.stringify({ type: 'message', id: 'reply', parentId: null, timestamp, message: { role: 'assistant', content: [{ type: 'text', text: '旧版本仍应保持' }] } }) + '\n');
  await fs.writeFile(file, bytes);
  await assert.rejects(readSavedTaskReply(project, task, { sessionId, messageId: 'reply' }), /session_history_unavailable/);
  assert.deepEqual(await fs.readFile(file), bytes);
});

test('readonly native adapter refuses duplicate IDs, cycles, missing parents and malformed bytes without altering the source', { timeout: 30_000 }, async t => {
  const { project, task } = await fixture(t), sessionId = randomUUID(), timestamp = '2026-11-03T08:00:00.000Z';
  const header = { type: 'session', version: 3, id: sessionId, timestamp, cwd: path.join(project.rootPath, '020_clean') };
  const message = { type: 'message', id: 'reply', parentId: null as string | null, timestamp, message: { role: 'assistant', content: [{ type: 'text', text: '不可变合成历史' }] } };
  const encode = (values: unknown[]) => Buffer.from(values.map(value => JSON.stringify(value)).join('\n') + '\n');
  const valid = encode([header, message]);
  const cases = [
    { name: 'duplicate IDs', bytes: encode([header, message, { ...message, parentId: 'reply' }]) },
    { name: 'self cycle', bytes: encode([header, { ...message, parentId: 'reply' }]) },
    { name: 'two-entry cycle', bytes: encode([header, { ...message, parentId: 'second' }, { ...message, id: 'second', parentId: 'reply' }]) },
    { name: 'missing parent', bytes: encode([header, { ...message, parentId: 'missing' }]) },
    { name: 'unsupported old version', bytes: encode([{ ...header, version: 2 }, message]) },
    { name: 'unknown version', bytes: encode([{ ...header, version: 4 }, message]) },
    { name: 'missing header', bytes: encode([message]) },
    { name: 'empty file', bytes: Buffer.alloc(0) },
    { name: 'trailing partial line', bytes: valid.subarray(0, valid.length - 1) },
    { name: 'blank line', bytes: Buffer.concat([valid, Buffer.from('\n')]) },
    { name: 'bad JSON', bytes: Buffer.concat([valid, Buffer.from('{broken}\n')]) },
    { name: 'bad UTF8', bytes: Buffer.concat([valid, Buffer.from([0xff, 0x0a])]) },
    { name: 'second header', bytes: encode([header, message, header]) },
  ];
  const file = path.join(task.sessionDirectory, 'guard.jsonl');
  for (const item of cases) {
    await fs.writeFile(file, item.bytes);
    const before = await fs.stat(file), names = await fs.readdir(task.sessionDirectory);
    await assert.rejects(readNativeSessionSnapshot(file, task.sessionDirectory, header.cwd), item.name);
    await assert.rejects(readSavedTaskReply(project, task, { sessionId, messageId: 'reply' }), /session_history_unavailable/, item.name);
    const after = await fs.stat(file);
    assert.deepEqual(await fs.readFile(file), item.bytes, item.name);
    assert.equal(after.mtimeMs, before.mtimeMs, item.name + ' must not migrate/rewrite');
    assert.deepEqual(await fs.readdir(task.sessionDirectory), names, item.name + ' must not initialize another native file');
  }
  await fs.writeFile(file, valid);
  const read = await readNativeSessionSnapshot(file, task.sessionDirectory, header.cwd);
  assert.equal(read.manager.getSessionId(), sessionId); assert.equal(read.entries.length, 1); assert.equal(read.branchIds.has('reply'), true);
  assert.deepEqual(await fs.readFile(file), valid);
});

test('readonly native adapter never follows a native file link, hardlink or session-directory alias', async t => {
  const { project, task } = await fixture(t), sessionId = randomUUID(), timestamp = new Date().toISOString();
  const bytes = Buffer.from(JSON.stringify({ type: 'session', version: 3, id: sessionId, timestamp, cwd: project.rootPath }) + '\n');
  const original = path.join(task.sessionDirectory, 'original.jsonl'), linked = path.join(task.sessionDirectory, 'linked.jsonl');
  await fs.writeFile(original, bytes); await fs.symlink(original, linked);
  await assert.rejects(readNativeSessionSnapshot(linked, task.sessionDirectory, project.rootPath));
  assert.deepEqual(await fs.readFile(original), bytes);
  await fs.unlink(linked); await fs.link(original, linked);
  await assert.rejects(readNativeSessionSnapshot(linked, task.sessionDirectory, project.rootPath));
  assert.deepEqual(await fs.readFile(original), bytes);
  await fs.unlink(linked);
  const alias = task.sessionDirectory + '-alias'; await fs.symlink(task.sessionDirectory, alias);
  await assert.rejects(readNativeSessionSnapshot(path.join(alias, 'original.jsonl'), alias, project.rootPath));
  assert.deepEqual(await fs.readFile(original), bytes);
});

test('readonly native adapter rejects user-controlled symlink ancestors on all platforms', async t => {
  // Verifies that user-controlled symlinks are rejected regardless of platform.
  // The macOS /tmp and /var system aliases are exact exceptions only for darwin.
  // Mac-specific /tmp alias behavior requires real Mac hardware verification (NOT_RUN here).
  const { project, task } = await fixture(t), sessionId = randomUUID(), timestamp = new Date().toISOString();
  const bytes = Buffer.from(JSON.stringify({ type: 'session', version: 3, id: sessionId, timestamp, cwd: project.rootPath }) + '\n');
  const original = path.join(task.sessionDirectory, 'original.jsonl');
  await fs.writeFile(original, bytes);

  // Create a symlink chain: user-controlled dir -> session dir
  // This should be rejected on all platforms (not a system alias)
  const userAlias = path.join(path.dirname(task.sessionDirectory), 'user-controlled-alias');
  await fs.symlink(task.sessionDirectory, userAlias);
  t.after(() => fs.unlink(userAlias).catch(() => {}));

  await assert.rejects(
    readNativeSessionSnapshot(path.join(userAlias, 'original.jsonl'), userAlias, project.rootPath),
    /session_history_unavailable/,
    'user-controlled symlink should be rejected on all platforms'
  );
  assert.deepEqual(await fs.readFile(original), bytes);
});

// ---------------------------------------------------------------------------
// macOS system alias detection tests (Issue #169)
// These tests verify the isMacOSSystemAlias function correctly identifies
// exact macOS system aliases while rejecting user-controlled symlinks.
// Reader-level regressions and the macOS-only real filesystem checks live in
// native-system-alias-readonly.test.ts; these cases cover the pure predicate.
// ---------------------------------------------------------------------------

test('isMacOSSystemAlias accepts exact /tmp system alias on darwin', () => {
  // This is the core fix for Issue #169: /tmp -> /private/tmp on macOS
  // The reader-level test also checks that traversal uses this decision.
  assert.equal(
    isMacOSSystemAlias('/tmp', 'darwin', '/private/tmp'),
    true,
    'macOS /tmp -> /private/tmp system alias must be accepted'
  );
});

test('isMacOSSystemAlias accepts exact /var system alias on darwin', () => {
  // Existing /var support must continue to work
  assert.equal(
    isMacOSSystemAlias('/var', 'darwin', '/private/var'),
    true,
    'macOS /var -> /private/var system alias must be accepted'
  );
});

test('isMacOSSystemAlias rejects /tmp on non-darwin platforms', () => {
  // Linux and other platforms must NOT accept /tmp as a system alias
  assert.equal(
    isMacOSSystemAlias('/tmp', 'linux', '/private/tmp'),
    false,
    '/tmp must not be accepted on Linux'
  );
  assert.equal(
    isMacOSSystemAlias('/tmp', 'win32', '/private/tmp'),
    false,
    '/tmp must not be accepted on Windows'
  );
  assert.equal(
    isMacOSSystemAlias('/var', 'linux', '/private/var'),
    false,
    '/var must not be accepted on Linux'
  );
});

test('isMacOSSystemAlias rejects incorrect realpath targets', () => {
  // Even on darwin, incorrect realpath targets must be rejected
  assert.equal(
    isMacOSSystemAlias('/tmp', 'darwin', '/wrong/path'),
    false,
    '/tmp with wrong realpath must be rejected'
  );
  assert.equal(
    isMacOSSystemAlias('/tmp', 'darwin', '/private/var'),
    false,
    '/tmp pointing to /private/var must be rejected'
  );
  assert.equal(
    isMacOSSystemAlias('/var', 'darwin', '/private/tmp'),
    false,
    '/var pointing to /private/tmp must be rejected'
  );
  assert.equal(
    isMacOSSystemAlias('/var', 'darwin', '/wrong/path'),
    false,
    '/var with wrong realpath must be rejected'
  );
});

test('isMacOSSystemAlias rejects user-controlled paths', () => {
  // User-controlled paths must never be accepted, even with matching realpath
  assert.equal(
    isMacOSSystemAlias('/home/user/tmp', 'darwin', '/private/tmp'),
    false,
    'user-controlled /home/user/tmp must be rejected'
  );
  assert.equal(
    isMacOSSystemAlias('/tmp', 'darwin', '/home/user/malicious'),
    false,
    '/tmp pointing to user directory must be rejected'
  );
  assert.equal(
    isMacOSSystemAlias('/private/tmp', 'darwin', '/private/tmp'),
    false,
    'direct /private/tmp path is not an alias and should not match'
  );
  assert.equal(
    isMacOSSystemAlias('/tmp/subdir', 'darwin', '/private/tmp/subdir'),
    false,
    'subdirectories of /tmp are not system aliases'
  );
});

test('isMacOSSystemAlias rejects empty or malformed inputs', () => {
  assert.equal(isMacOSSystemAlias('', 'darwin', '/private/tmp'), false, 'empty path rejected');
  assert.equal(isMacOSSystemAlias('/tmp', '', '/private/tmp'), false, 'empty platform rejected');
  assert.equal(isMacOSSystemAlias('/tmp', 'darwin', ''), false, 'empty realpath rejected');
  assert.equal(isMacOSSystemAlias('tmp', 'darwin', '/private/tmp'), false, 'relative path rejected');
});
