// Synthetic newline-delimited MCP peer. No network, model, credentials or SDK modification.
import readline from 'node:readline';
import { appendFileSync } from 'node:fs';

const record = process.argv.find(arg => arg.startsWith('--record='))?.slice('--record='.length);
const note = value => { if (record) appendFileSync(record, JSON.stringify(value) + '\n'); };
note({ event: 'started', pid: process.pid, args: process.argv.slice(2) });
const input = readline.createInterface({ input: process.stdin });
input.on('line', line => {
  const request = JSON.parse(line);
  if (request.id === undefined) return;
  note({ event: request.method, pid: process.pid });
  let result;
  if (request.method === 'initialize') result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'dependency-stdio-synthetic', version: '1' } };
  else if (request.method === 'tools/list') result = { tools: [{ name: 'echo', description: 'Synthetic literal echo', inputSchema: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'] } }] };
  else if (request.method === 'tools/call') result = { content: [{ type: 'text', text: `SDK_NETWORK_ECHO:${request.params.arguments.value}` }] };
  else if (request.method === 'ping') result = {};
  else { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'Synthetic method missing' } }) + '\n'); return; }
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n');
});
input.on('close', () => { note({ event: 'stdin-closed', pid: process.pid }); process.exit(0); });
