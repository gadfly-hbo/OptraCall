import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('R2-06: external MCP bootstrap never overwrites the official McpServer instance or prototype', async () => {
  const source = await readFile(new URL('../src/host/external-mcp/bootstrap.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /wrapMcpServerWithCallScope/);
  assert.doesNotMatch(source, /\.\s*registerTool\s*=/);
  assert.doesNotMatch(source, /registerTool\s*:/);
  assert.doesNotMatch(source, /prototype\s*\.\s*registerTool/);
  assert.match(source, /server\.registerTool(?:<[^>]+>)?\(/, 'the product wrapper must call the original public registrar');
  assert.match(source, /externalMcpCallScope\.run/, 'the original reader scope must be supplied by the product-owned handler wrapper');
});
