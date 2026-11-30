import test from 'node:test';
import assert from 'node:assert/strict';
import { githubWorkReceipt } from '../src/host/github-work-receipt.ts';

const repo = 'owner/one', issueUrl = 'https://github.com/owner/one/issues/42', commentUrl = issueUrl + '#issuecomment-71001';
test('official consolidated and legacy minimal Issue results, JSON text and embedded resources resolve the same scoped Issue', () => {
  for (const value of [
    { structuredContent: { method: 'create', issue: { id: '900001', url: issueUrl } } },
    { content: [{ type: 'text', text: JSON.stringify({ id: '900001', url: issueUrl }) }] },
    { content: [{ type: 'resource', resource: { uri: 'github://result', text: JSON.stringify({ id: '900001', url: issueUrl }) } }] },
    { structuredContent: { number: 42, html_url: issueUrl, url: 'https://api.github.com/repos/owner/one/issues/42' } },
  ]) assert.deepEqual(githubWorkReceipt(value, repo, 'issue-create'), { outcome: 'succeeded', issueNumber: 42, url: issueUrl });
});
test('an explicit MCP App form is known not performed; missing or conflicting receipts stay UNKNOWN', () => {
  assert.deepEqual(githubWorkReceipt({ structuredContent: { status: 'awaiting_user_submission', reason: 'not performed' } }, repo, 'issue-create'), { outcome: 'rejected' });
  for (const value of [
    { structuredContent: { id: '900001' } }, { structuredContent: { number: 42 } },
    { content: [{ type: 'text', text: 'created issue #42' }] },
    { isError: true, structuredContent: { method: 'create', issue: { id: '1', url: issueUrl } } },
    { structuredContent: { method: 'create', issue: { id: '1', url: issueUrl } }, content: [{ type: 'text', text: JSON.stringify({ id: '2', url: issueUrl.replace('/42', '/43') }) }] },
    { structuredContent: { method: 'create', issue: { id: '1', url: 'https://github.com/another/repo/issues/42' } } },
    { structuredContent: { method: 'create', issue: { id: '1', url: issueUrl.replace('/issues/', '/pull/') } } },
  ]) assert.equal(githubWorkReceipt(value, repo, 'issue-create'), null);
});
test('comment receipts bind the exact repository, Issue, numeric comment id and URL; a reaction is not a posted comment', () => {
  assert.deepEqual(githubWorkReceipt({ structuredContent: { id: '71001', html_url: commentUrl } }, repo, 'issue-comment', 42), { outcome: 'succeeded', issueNumber: 42, url: commentUrl });
  for (const value of [{ id: '71001' }, { id: '71002', html_url: commentUrl }, { id: '71001', html_url: issueUrl }, { id: '71001', html_url: commentUrl.replace('/42#', '/43#') }]) assert.equal(githubWorkReceipt({ structuredContent: value }, repo, 'issue-comment', 42), null);
});
