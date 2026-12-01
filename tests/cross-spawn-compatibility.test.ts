import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const execute = promisify(execFile);
// A separate ordinary Node process uses the dependency's public CJS API. No SDK loader or object is replaced.
const probe = `
const spawn = require('cross-spawn');
const mode = process.argv[1];
const args = JSON.parse(process.argv[2]);
const options = { encoding: 'utf8', shell: false };
if (mode === 'sync') {
  const result = spawn.sync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(process.argv.slice(1)))', '--', ...args], options);
  console.log(JSON.stringify({ status: result.status, error: result.error?.code, stdout: result.stdout }));
} else if (mode === 'failures') {
  const missing = spawn.sync('optracall-no-such-command-issue171', [], options);
  const failed = spawn.sync(process.execPath, ['-e', 'process.exit(23)'], options);
  console.log(JSON.stringify({ missing: missing.error?.code, status: failed.status }));
} else {
  const controller = new AbortController();
  const child = spawn(process.execPath, mode === 'abort' ? ['-e', 'process.stdout.write("ready");setInterval(()=>{},1000)'] : ['-e', 'process.stdout.write(JSON.stringify(process.argv.slice(1)))', '--', ...args], { shell: false, signal: controller.signal });
  let stdout = '', error;
  child.stdout.on('data', data => { stdout += data; if (mode === 'abort') controller.abort(); });
  child.on('error', value => { error = value.name; });
  child.on('close', (status, signal) => console.log(JSON.stringify({ status, signal, error, stdout })));
}
`;
const literalArgs = ['', 'two words', '中文🙂', 'a"b', 'C:\\dir\\', '%PATH%', '!PATH!', 'a & b | c', 'line\nbreak'];
async function run(mode: string, args: string[] = []) {
  const { stdout } = await execute(process.execPath, ['--input-type=commonjs', '-e', probe, mode, JSON.stringify(args)], { timeout: 10_000 });
  return JSON.parse(stdout.trim());
}
for (const mode of ['sync', 'async']) test(`D171 public cross-spawn ${mode} preserves literal arguments without a shell`, async () => {
  const value = await run(mode, literalArgs);
  assert.equal(value.status, 0); assert.equal(value.error, undefined);
  assert.deepEqual(JSON.parse(value.stdout), literalArgs);
});
test('D171 public cross-spawn preserves ENOENT and a nonzero child exit', async () => {
  assert.deepEqual(await run('failures'), { missing: 'ENOENT', status: 23 });
});
test('D171 public cross-spawn forwards abort and waits for the child to close', async () => {
  const value = await run('abort');
  assert.equal(value.error, 'AbortError'); assert.equal(value.stdout, 'ready');
  if (process.platform !== 'win32') assert.equal(value.signal, 'SIGTERM');
});
test('D171 MCP SDK public stdio transport starts, exchanges tools and closes with the new dependency', async t => {
  const parent = path.resolve('.local/issue171/stdio'); await mkdir(parent, { recursive: true });
  const root = await mkdtemp(path.join(parent, 'client-')), record = path.join(root, 'peer.jsonl');
  const arg = '中文 space "quote" %PATH% & |';
  const transport = new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('./fixtures/dependency-stdio-server.mjs', import.meta.url)), `--record=${record}`, arg], stderr: 'pipe' });
  const client = new Client({ name: 'dependency-compatibility', version: '1' });
  t.after(() => client.close());
  await client.connect(transport);
  assert.ok((await client.listTools()).tools.some(tool => tool.name === 'echo'));
  const value = await client.callTool({ name: 'echo', arguments: { value: arg } });
  assert.deepEqual(value.content, [{ type: 'text', text: `SDK_NETWORK_ECHO:${arg}` }]);
  await client.close();
  const observations = (await readFile(record, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(observations[0].args, [`--record=${record}`, arg]);
  assert.ok(observations.some(item => item.event === 'tools/call'));
  assert.equal(transport.pid, null, 'the public transport releases its child after close');
});
