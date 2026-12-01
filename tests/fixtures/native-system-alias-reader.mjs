import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mock } from 'node:test';

// Preload the approved native reader and its SDK dependencies with the real fs
// and platform. Their cached bindings remain unchanged when the subsequent
// product-reader module instance imports the child-local filesystem mock.
const original = await import('../../src/host/native-session-snapshot.ts');
const input = JSON.parse(process.argv[2]);
const parent = path.resolve('.local/native-system-alias-readonly');
await fs.mkdir(parent, { recursive: true });
const directory = await fs.mkdtemp(path.join(parent, 'reader-'));
const logicalDirectory = input.alias + '/optracall-native-' + randomUUID();
const file = path.join(directory, 'native.jsonl');
const logicalFile = logicalDirectory + '/native.jsonl';
const sessionId = randomUUID(), timestamp = new Date().toISOString();
const bytes = Buffer.from([
  { type: 'session', version: 3, id: sessionId, timestamp, cwd: logicalDirectory },
  { type: 'message', id: 'reply', parentId: null, timestamp, message: { role: 'assistant', content: [{ type: 'text', text: 'synthetic alias reply' }] } },
].map(value => JSON.stringify(value)).join('\n') + '\n');
await fs.writeFile(file, bytes);
const realpathCalls = [], opened = [];
const physical = value => value === logicalDirectory || value.startsWith(logicalDirectory + '/')
  ? path.join(directory, path.relative(logicalDirectory, value)) : value;
const overrides = {
  async lstat(value) {
    if (value === input.alias) return { isSymbolicLink: () => true, isDirectory: () => false };
    return fs.lstat(physical(value));
  },
  async realpath(value) {
    realpathCalls.push(value);
    return value === input.alias ? input.resolved : fs.realpath(physical(value));
  },
  async open(value, flags) {
    opened.push(value);
    return fs.open(physical(value), flags);
  },
};
const { default: _default, ...named } = fs;
mock.module('node:fs/promises', { defaultExport: { ...fs, ...overrides }, namedExports: { ...named, ...overrides } });
const controlled = await import('../../src/host/native-session-snapshot.ts?optracall-system-alias-test');
const descriptor = Object.getOwnPropertyDescriptor(process, 'platform');
let result, originalError;
try {
  // Only this dedicated child sees a simulated platform. No shared process,
  // system alias, SDK object, package source or real file handle is modified.
  Object.defineProperty(process, 'platform', { ...descriptor, value: input.platform });
  try { await original.readNativeSessionSnapshot(logicalFile, logicalDirectory, logicalDirectory); }
  catch (error) { originalError = error.code; }
  try {
    const value = await controlled.readNativeSessionSnapshot(logicalFile, logicalDirectory, logicalDirectory, input.budget);
    result = { status: 'ok', sessionMatches: value.manager.getSessionId() === sessionId, entries: value.entries.length, hasReply: value.branchIds.has('reply') };
  } catch (error) { result = { status: 'rejected', error: error.code ?? error.message }; }
} finally {
  Object.defineProperty(process, 'platform', descriptor);
  mock.restoreAll();
}
console.log(JSON.stringify({ ...result, originalError, realpathCalls, opens: opened.length, unchanged: (await fs.readFile(file)).equals(bytes) }));
