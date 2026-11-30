import { readFileSync } from 'node:fs';
import type { ServiceTool } from '../../src/host/service-connection-types.ts';
/** Unmodified official tool snapshots from github/github-mcp-server commit
 * 1a3b6a7a9151343200f3566ac24ea5db29f7319e, pkg/github/__toolsnaps__.
 * These are test contracts, not replacements for the live discovered schema. */
export const officialIssueWrite = JSON.parse(readFileSync(new URL('./github-mcp-issue-write-1a3b6a7.json', import.meta.url), 'utf8'));
export const officialIssueComment = JSON.parse(readFileSync(new URL('./github-mcp-add-issue-comment-1a3b6a7.json', import.meta.url), 'utf8'));
export const issueWriteSchema = officialIssueWrite.inputSchema;
export const commentSchema = officialIssueComment.inputSchema;
export const officialIssueWriteService: ServiceTool = { name: 'issue_write', semanticName: 'issue_write', scope: 'collaborate', action: 'collaborate', write: true, requiresConfirmation: false, inputSchema: issueWriteSchema };
export const officialIssueCommentService: ServiceTool = { ...officialIssueWriteService, name: 'add_issue_comment', inputSchema: commentSchema };
