/**
 * Issue #155 v0.5 E04：ServiceConnectionManager 的 Host-only 有界读取 `dispatchHostRead`
 * （authorization-publish-design §5，官方工具参数证据 §7）。
 *
 * 覆盖：
 * - 只允许 issue_read(method=get/get_comments) 与 get_file_contents(ref=完整40位hex commit)。
 * - 核原 tool read scope、repository、工具 schema、connection epoch、AbortSignal 与返回前 current。
 * - 不伪造前台 sessionId/toolCallId：读取不进操作日志、无 journal 行。
 * - 页码/每页/结果字节有硬上限；显式 cursor（page 透传），一次请求一次调用，无默认循环。
 * - 取消、账号变化、迟到响应正反例；结果按凭据脱敏。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ServiceConnectionManager } from '../src/host/service-connection-manager.ts';
import type { ServiceTool } from '../src/host/service-connection-types.ts';
import type { RemoteServiceInvoke } from '../src/host/service-connection-mcp.ts';

const COMMIT = 'a'.repeat(40);
const issueWriteSchema = { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' } }, required: ['owner', 'repo', 'title', 'body'], additionalProperties: false };
const commentSchema = { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, issueNumber: { type: 'number' }, body: { type: 'string' } }, required: ['owner', 'repo', 'issueNumber', 'body'], additionalProperties: false };
// official GitHub MCP shapes: issue_read uses owner/repo/issue_number/method/page/perPage; get_file_contents uses owner/repo/path/ref
const issueReadSchema = { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, issue_number: { type: 'integer' }, method: { type: 'string', enum: ['get', 'get_comments', 'get_sub_issues', 'get_parent', 'get_labels'] }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo', 'issue_number', 'method'], additionalProperties: false };
const fileReadSchema = { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, path: { type: 'string' }, ref: { type: 'string' } }, required: ['owner', 'repo'], additionalProperties: false };
const issueWrite: ServiceTool = { name: 'issue_write', semanticName: 'issue_write', scope: 'collaborate', action: 'collaborate', write: true, requiresConfirmation: false, inputSchema: issueWriteSchema };
const addIssueComment: ServiceTool = { ...issueWrite, name: 'add_issue_comment', inputSchema: commentSchema };
const issueRead: ServiceTool = { name: 'issue_read', semanticName: 'issue_read', scope: 'read', action: 'read', write: false, requiresConfirmation: false, inputSchema: issueReadSchema };
const getFileContents: ServiceTool = { name: 'get_file_contents', semanticName: 'get_file_contents', scope: 'read', action: 'read', write: false, requiresConfirmation: false, inputSchema: fileReadSchema };
// v0.5 E05 manual-pull additions: official GitHub MCP read tools list_branches(owner/repo/page/perPage),
// get_commit(owner/repo/sha) and get_workflow_run(owner/repo/run_id).
const listBranchesSchema = { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['owner', 'repo'], additionalProperties: false };
const getCommitSchema = { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, sha: { type: 'string' } }, required: ['owner', 'repo', 'sha'], additionalProperties: false };
const getWorkflowRunSchema = { type: 'object', properties: { owner: { type: 'string' }, repo: { type: 'string' }, run_id: { type: 'integer' } }, required: ['owner', 'repo', 'run_id'], additionalProperties: false };
const listBranches: ServiceTool = { name: 'list_branches', semanticName: 'list_branches', scope: 'read', action: 'read', write: false, requiresConfirmation: false, inputSchema: listBranchesSchema };
const getCommit: ServiceTool = { name: 'get_commit', semanticName: 'get_commit', scope: 'read', action: 'read', write: false, requiresConfirmation: false, inputSchema: getCommitSchema };
const getWorkflowRun: ServiceTool = { name: 'get_workflow_run', semanticName: 'get_workflow_run', scope: 'read', action: 'read', write: false, requiresConfirmation: false, inputSchema: getWorkflowRunSchema };
const searchIssues: ServiceTool = { ...issueRead, name: 'search_issues', semanticName: 'search_issues', inputSchema: { type: 'object', properties: { query: { type: 'string' }, page: { type: 'integer' }, perPage: { type: 'integer' } }, required: ['query'], additionalProperties: false } };
const ALL_TOOLS = [issueWrite, addIssueComment, issueRead, getFileContents, listBranches, getCommit, getWorkflowRun, searchIssues];

async function fixture(t: { after(fn: () => Promise<void>): void }, options: { scopes?: string[]; githubRead?: import('../src/host/service-connection-mcp.ts').RemoteServiceBackend['githubRead'] } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'optracall-host-read-'));
  const calls: RemoteServiceInvoke[] = [];
  let reply: (input: RemoteServiceInvoke) => Promise<unknown> = async () => ({ structuredContent: { number: 101 }, content: [{ type: 'text', text: 'synthetic issue body' }] });
  const backend = {
    ...(options.githubRead ? { githubRead: options.githubRead } : {}),
    verify: async (connection: import('../src/host/service-connection-types.ts').ServiceConnection) => ({ accountId: '42', accountLabel: 'fixture-account', scopes: connection.scopes, tools: ALL_TOOLS.filter(tool => connection.scopes.includes(tool.scope)), repositories: connection.repositories }),
    invoke: async (input: RemoteServiceInvoke) => { calls.push(input); return reply(input); },
    close: async () => {},
  };
  const manager = new ServiceConnectionManager({ dataRoot: root, invalidate: async () => {}, assertOwner: async () => {}, backend });
  await manager.init();
  t.after(async () => { await manager.close().catch(() => {}); await fs.rm(root, { recursive: true, force: true }); });
  const scopes = options.scopes ?? ['read', 'collaborate'];
  const saved = await manager.save('github', { expectedRevision: 0, config: { scopes, repositories: ['owner/one', 'owner/two'] }, credentials: { accessToken: 'synthetic-secret-123' } });
  const verified = await manager.verify('github', saved.connection.revision);
  const binding = await manager.binding('github', { expectedConnectionRevision: verified.connection.revision, scopes, repositories: ['owner/one'] });
  return { manager, binding, calls, setReply(fn: typeof reply) { reply = fn; } };
}

test('PM: scoped UNKNOWN search fixes the repository query and rejects caller search syntax', async t => {
  const { manager, binding, calls } = await fixture(t);
  const result = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'search_issues', searchText: 'work-1', page: 1, perPage: 20 });
  assert.equal(result.outcome, 'succeeded');
  assert.deepEqual(calls[0]!.arguments, { query: 'repo:owner/one is:issue in:body "work-1"', page: 1, perPage: 20 });
  assert.equal((await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'search_issues', searchText: 'work-1 repo:other/private' })).outcome, 'rejected');
  assert.equal(calls.length, 1);
});

test('PM: full evidence reads retain the original scope, epoch, cancel and zero-journal boundary', async t => {
  const requests: import('../src/host/github-host-read.ts').GithubHostRead[] = [];
  let current = true;
  const f = await fixture(t, { githubRead: async input => { requests.push(input.request); input.signal?.throwIfAborted(); if (!current) await f.manager.disconnect('github', f.binding.revision); return { structuredContent: { sha: COMMIT } }; } });
  const read = (extra = {}) => f.manager.dispatchHostRead(f.binding, { repositoryId: 'owner/one', tool: 'github_evidence', method: 'commit', sha: COMMIT, ...extra });
  assert.equal((await read()).outcome, 'succeeded');
  assert.equal((await read({ repositoryId: 'owner/two' })).code, 'service_repository_outside_scope');
  assert.equal((await read({ sha: 'main' })).code, 'invalid_service_operation');
  const abort = new AbortController(); abort.abort();
  assert.equal((await read({ hostContext: { signal: abort.signal } })).outcome, 'rejected');
  assert.equal(requests.length, 1);
  current = false;
  assert.equal((await read()).code, 'service_binding_changed');
  assert.equal((await f.manager.store.listOperations({ projectId: 'p', taskId: 't' })).total, 0);
});

test('E04: issue_read get/get_comments reach the connector with the official arguments and never journal a foreground call', async t => {
  const { manager, binding, calls } = await fixture(t);
  const got = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 101, method: 'get', hostContext: {} });
  assert.equal(got.outcome, 'succeeded');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.toolName, 'issue_read');
  assert.deepEqual(calls[0]!.arguments, { owner: 'owner', repo: 'one', issue_number: 101, method: 'get' });
  const paged = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 101, method: 'get_comments', page: 2, perPage: 100, hostContext: {} });
  assert.equal(paged.outcome, 'succeeded');
  assert.equal(calls.length, 2, 'one request performs exactly one call — no default pagination loop');
  assert.deepEqual(calls[1]!.arguments, { owner: 'owner', repo: 'one', issue_number: 101, method: 'get_comments', page: 2, perPage: 100 });
  // reads are not user operations: zero journal rows for any owner, no invented sessionId/toolCallId
  assert.equal((await manager.store.listOperations({ projectId: 'project-1', taskId: 'task-1' })).total, 0);
  assert.equal((await manager.store.listOperations({ projectId: 'owner', taskId: 'one' })).total, 0);
});

test('E04: page/perPage hard bounds are enforced before any call', async t => {
  const { manager, binding, calls } = await fixture(t);
  for (const bad of [
    { repositoryId: 'owner/one', tool: 'issue_read' as const, issueNumber: 1, method: 'get_comments' as const, perPage: 101 },
    { repositoryId: 'owner/one', tool: 'issue_read' as const, issueNumber: 1, method: 'get_comments' as const, perPage: 0 },
    { repositoryId: 'owner/one', tool: 'issue_read' as const, issueNumber: 1, method: 'get_comments' as const, page: 0 },
    { repositoryId: 'owner/one', tool: 'issue_read' as const, issueNumber: 1, method: 'get_comments' as const, page: 101 },
    { repositoryId: 'owner/one', tool: 'issue_read' as const, issueNumber: 0, method: 'get' as const },
    { repositoryId: 'owner/one', tool: 'issue_read' as const, issueNumber: 1, method: 'get_labels' as const },
  ]) {
    const refused = await manager.dispatchHostRead(binding, { ...bad, hostContext: {} });
    assert.equal(refused.outcome, 'rejected');
    assert.equal(refused.code, 'invalid_service_operation');
  }
  assert.equal(calls.length, 0);
});

test('E04: get_file_contents only accepts a full 40-hex commit ref and a safe bounded path', async t => {
  const { manager, binding, calls } = await fixture(t);
  const ok = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_file_contents', path: 'reports/result.md', ref: COMMIT, hostContext: {} });
  assert.equal(ok.outcome, 'succeeded');
  assert.deepEqual(calls[0]!.arguments, { owner: 'owner', repo: 'one', path: 'reports/result.md', ref: COMMIT });
  const upper = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_file_contents', path: 'a.md', ref: 'A'.repeat(40), hostContext: {} });
  assert.equal(upper.outcome, 'succeeded');
  assert.equal((calls[1]!.arguments as { ref: string }).ref, COMMIT, 'the ref is normalized to lowercase hex');
  for (const ref of ['main', 'v1.0', 'heads/main', 'https://github.com/owner/one/commit/' + COMMIT, 'a'.repeat(39), 'g'.repeat(40), COMMIT + '0']) {
    const refused = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_file_contents', path: 'a.md', ref, hostContext: {} });
    assert.equal(refused.outcome, 'rejected');
    assert.equal(refused.code, 'service_ref_not_pinned_commit', `ref ${ref} is not a pinned commit`);
  }
  for (const badPath of ['../secret.md', '/etc/passwd', 'a\\b.md', 'a:b.md', '', 'dir//file.md', './rel.md']) {
    const refused = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_file_contents', path: badPath, ref: COMMIT, hostContext: {} });
    assert.equal(refused.outcome, 'rejected');
    assert.equal(refused.code, 'invalid_service_operation', `path ${badPath} must be refused`);
  }
  assert.equal(calls.length, 2, 'every refusal happens before the connector');
});

test('E04: repository scope, service, tool kind and read permission are checked against the binding', async t => {
  const { manager, binding, calls } = await fixture(t);
  const outside = await manager.dispatchHostRead(binding, { repositoryId: 'owner/two', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(outside.outcome, 'rejected');
  assert.equal(outside.code, 'service_repository_outside_scope');
  const foreign = await manager.dispatchHostRead(binding, { repositoryId: 'someone/else', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(foreign.code, 'service_repository_outside_scope');
  const otherService = await manager.dispatchHostRead({ ...binding, service: 'gmail' } as typeof binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(otherService.outcome, 'rejected');
  assert.equal(otherService.code, 'invalid_service');
  const writeTool = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_write' as 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(writeTool.outcome, 'rejected');
  assert.equal(writeTool.code, 'invalid_service_operation');
  assert.equal(calls.length, 0);
  // a collaborate-only binding exposes no read tool → permission missing
  const writeOnly = await fixture(t, { scopes: ['collaborate'] });
  const refused = await writeOnly.manager.dispatchHostRead(writeOnly.binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(refused.outcome, 'rejected');
  assert.equal(refused.code, 'service_permission_missing');
  assert.equal(writeOnly.calls.length, 0);
});

test('E04: cancellation fails closed before and during the call', async t => {
  const { manager, binding, calls, setReply } = await fixture(t);
  const preAborted = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: { signal: AbortSignal.abort() } });
  assert.equal(preAborted.outcome, 'rejected');
  assert.equal(preAborted.code, 'service_dispatch_context_invalid');
  const stale = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: { assertCurrent() { throw new Error('stale host context'); } } });
  assert.equal(stale.outcome, 'rejected');
  assert.equal(stale.code, 'service_dispatch_context_invalid');
  assert.equal(calls.length, 0, 'a cancelled or stale context never reaches the connector');
  // an in-flight cancellation is refused, never surfaced as a late success
  const controller = new AbortController();
  setReply(async () => { controller.abort(); const error = new Error('Aborted'); error.name = 'AbortError'; throw error; });
  const inflight = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: { signal: controller.signal } });
  assert.equal(inflight.outcome, 'rejected');
  assert.equal(calls.length, 1);
  assert.ok(!('value' in inflight) || (inflight as { value?: unknown }).value === undefined, 'an aborted read returns no value');
});

test('E04: a disconnected or mid-call changed account refuses the read and discards the late value', async t => {
  const { manager, binding, calls, setReply } = await fixture(t);
  // late positive control first: a normal read succeeds
  const ok = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(ok.outcome, 'succeeded');
  // account change during the call: the returned value is discarded, never surfaced
  setReply(async () => {
    await manager.disconnect('github', binding.revision);
    return { structuredContent: { number: 101 }, content: [{ type: 'text', text: 'late value after account change' }] };
  });
  const late = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(late.outcome, 'rejected');
  assert.ok(!JSON.stringify(late).includes('late value after account change'), 'the stale-account value never crosses the boundary');
  assert.equal(calls.length, 2);
  // after the disconnect, further reads are refused before any call
  const after = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(after.outcome, 'rejected');
  assert.equal(calls.length, 2);
});

test('E04: read results are scrubbed of credential material', async t => {
  const { manager, binding, setReply } = await fixture(t);
  setReply(async () => ({ content: [{ type: 'text', text: 'leaked synthetic-secret-123 inside a synthetic issue body' }] }));
  const result = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'issue_read', issueNumber: 1, method: 'get', hostContext: {} });
  assert.equal(result.outcome, 'succeeded');
  const serialized = JSON.stringify(result);
  assert.ok(!serialized.includes('synthetic-secret-123'), 'credentials never ride back through the read result');
  assert.ok(serialized.includes('leaked'), 'ordinary content is preserved');
});

// —— v0.5 E05：一键有界拉取新增的三个只读工具（list_branches / get_commit / get_workflow_run）——
// 正例走官方参数形状到达连接器；反例在任何连接器调用之前失败关闭（invalid_service_operation）。

test('E05: list_branches reaches the connector with official bounded pagination arguments', async t => {
  const { manager, binding, calls } = await fixture(t);
  const ok = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'list_branches', page: 2, perPage: 100, hostContext: {} });
  assert.equal(ok.outcome, 'succeeded');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.toolName, 'list_branches');
  assert.deepEqual(calls[0]!.arguments, { owner: 'owner', repo: 'one', page: 2, perPage: 100 });
  const bare = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'list_branches', hostContext: {} });
  assert.equal(bare.outcome, 'succeeded');
  assert.deepEqual(calls[1]!.arguments, { owner: 'owner', repo: 'one' }, 'omitted page/perPage stay omitted — one request is one call');
  for (const bad of [
    { repositoryId: 'owner/one', tool: 'list_branches' as const, page: 0 },
    { repositoryId: 'owner/one', tool: 'list_branches' as const, page: 101 },
    { repositoryId: 'owner/one', tool: 'list_branches' as const, perPage: 101 },
    { repositoryId: 'owner/one', tool: 'list_branches' as const, perPage: 0 },
    { repositoryId: 'owner/two', tool: 'list_branches' as const },
  ]) {
    const refused = await manager.dispatchHostRead(binding, { ...bad, hostContext: {} });
    assert.equal(refused.outcome, 'rejected');
    assert.ok(['invalid_service_operation', 'service_repository_outside_scope'].includes(refused.code), `unexpected code ${refused.code}`);
  }
  assert.equal(calls.length, 2, 'every refusal happens before the connector');
});

test('E05: get_commit only accepts a full 40-hex sha and normalizes it to lowercase', async t => {
  const { manager, binding, calls } = await fixture(t);
  const ok = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_commit', sha: 'B'.repeat(40), hostContext: {} });
  assert.equal(ok.outcome, 'succeeded');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.toolName, 'get_commit');
  assert.deepEqual(calls[0]!.arguments, { owner: 'owner', repo: 'one', sha: 'b'.repeat(40) });
  for (const sha of [undefined, '', 'main', 'b'.repeat(39), 'g'.repeat(40), 'b'.repeat(41), 'heads/optracall-work-state']) {
    const refused = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_commit', sha, hostContext: {} });
    assert.equal(refused.outcome, 'rejected');
    assert.equal(refused.code, 'invalid_service_operation', `sha ${String(sha)} must be refused`);
  }
  assert.equal(calls.length, 1);
});

test('E05: get_workflow_run only accepts a positive integer run id', async t => {
  const { manager, binding, calls } = await fixture(t);
  const ok = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_workflow_run', runId: 42, hostContext: {} });
  assert.equal(ok.outcome, 'succeeded');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.toolName, 'get_workflow_run');
  assert.deepEqual(calls[0]!.arguments, { owner: 'owner', repo: 'one', run_id: 42 });
  for (const runId of [undefined, 0, -3, 1.5, Number.MAX_SAFE_INTEGER + 10, '7' as unknown as number]) {
    const refused = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_workflow_run', runId, hostContext: {} });
    assert.equal(refused.outcome, 'rejected');
    assert.equal(refused.code, 'invalid_service_operation', `runId ${String(runId)} must be refused`);
  }
  assert.equal(calls.length, 1);
});

test('E05: the new read tools keep the original permission, cancellation and epoch gates', async t => {
  const { manager, binding, calls } = await fixture(t);
  // a read-scope-less binding exposes none of the new tools → permission missing, zero calls
  const writeOnly = await fixture(t, { scopes: ['collaborate'] });
  for (const request of [
    { repositoryId: 'owner/one', tool: 'list_branches' as const },
    { repositoryId: 'owner/one', tool: 'get_commit' as const, sha: COMMIT },
    { repositoryId: 'owner/one', tool: 'get_workflow_run' as const, runId: 7 },
  ]) {
    const refused = await writeOnly.manager.dispatchHostRead(writeOnly.binding, { ...request, hostContext: {} });
    assert.equal(refused.outcome, 'rejected');
    assert.equal(refused.code, 'service_permission_missing');
  }
  assert.equal(writeOnly.calls.length, 0);
  // pre-aborted signal fails closed before the connector for the new tools too
  const aborted = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'list_branches', hostContext: { signal: AbortSignal.abort() } });
  assert.equal(aborted.outcome, 'rejected');
  assert.equal(aborted.code, 'service_dispatch_context_invalid');
  const stale = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'get_commit', sha: COMMIT, hostContext: { assertCurrent() { throw new Error('stale'); } } });
  assert.equal(stale.outcome, 'rejected');
  assert.equal(stale.code, 'service_dispatch_context_invalid');
  assert.equal(calls.length, 0);
});

test('E05: a mid-call account change on a new tool refuses the read and discards the late value', async t => {
  const { manager, binding, calls, setReply } = await fixture(t);
  setReply(async () => {
    await manager.disconnect('github', binding.revision);
    return { structuredContent: { branches: [{ name: 'optracall-work-state' }] } };
  });
  const late = await manager.dispatchHostRead(binding, { repositoryId: 'owner/one', tool: 'list_branches', hostContext: {} });
  assert.equal(late.outcome, 'rejected');
  assert.ok(!JSON.stringify(late).includes('optracall-work-state'), 'the stale-account value never crosses the boundary');
  assert.equal(calls.length, 1);
});

