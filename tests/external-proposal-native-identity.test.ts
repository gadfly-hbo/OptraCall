import test from 'node:test';
import assert from 'node:assert/strict';
import { presentContextMessages } from '../src/agent/context-presentation.ts';
import { readExternalProposalState } from '../src/host/ui/external-proposal-state.ts';
import type { NativeMessage } from '../src/host/ui/project-types.ts';

const args = { goal: '合成目标', scope: '合成片段', forbidden: '不外发', deliveryCriteria: '合成验收' };
const assistant: NativeMessage = { role: 'assistant', content: [{ type: 'toolCall', name: 'external_work_propose', id: 'call-a', arguments: args }] };
const failure: NativeMessage = { role: 'toolResult', toolName: 'external_work_propose', toolCallId: 'call-a', isError: true, content: [{ type: 'text', text: 'SDK validation error with synthetic-secret-input' }] };
const start = (requestId = 'current', sessionId = 'session-a') => ({ type: 'custom', customType: 'optracall.run', data: { phase: 'started', requestId, sessionId } });
const settle = (requestId = 'current') => ({ type: 'custom', customType: 'optracall.run', data: { phase: 'settled', requestId, sessionId: 'session-a' } });
const entry = (message: NativeMessage, id: string) => ({ type: 'message', id, message });

test('SDK errors inherit only an exact native run and tool-call association in the read projection', () => {
  const messages = [assistant, failure], original = structuredClone(messages);
  const entries = [start(), entry(assistant, 'a'), entry(failure, 'b'), settle()];
  const oldEntries = structuredClone(entries);
  const projected = presentContextMessages(messages, entries, 'session-a');
  assert.equal(projected[0]!.nativeRequestId, 'current');
  assert.equal(projected[1]!.nativeRequestId, 'current');
  const view = readExternalProposalState({ messages: projected, projectId: 'p', taskId: 't', lastRunRequestId: 'current' });
  assert.equal(view.state, 'failed');
  if (view.state !== 'failed') throw new Error('expected SDK failure');
  assert.equal(view.error.code, 'external_proposal_missing_summary');
  assert.equal(view.error.field, 'summary');
  assert.doesNotMatch(view.error.message, /synthetic-secret-input/);
  assert.deepEqual(messages, original, 'SDK messages are never edited');
  assert.deepEqual(entries, oldEntries, 'persisted native entries are never edited');
});

test('missing boundaries, foreign sessions, unmatched calls and settled late results never gain a current identity', () => {
  const cases = [
    [entry(assistant, 'a'), entry(failure, 'b')],
    [start('current', 'another-session'), entry(assistant, 'a'), entry(failure, 'b')],
    [start(), entry(failure, 'b')],
    [start(), entry({ ...assistant, content: [{ type: 'toolCall', name: 'another_tool', id: 'call-a', arguments: args }] }, 'a'), entry(failure, 'b')],
    [start(), entry(assistant, 'a'), settle(), entry(failure, 'b')],
    [start(), entry(assistant, 'a'), entry({ ...failure, toolCallId: 'other-call' }, 'b')],
    [start(), entry({ ...failure, toolName: undefined }, 'b')],
    [start(), entry({ ...assistant, content: [
      { type: 'toolCall', name: 'external_work_propose', id: 'call-a', arguments: args },
      { type: 'toolCall', name: 'external_work_propose', id: 'call-a', arguments: args },
    ] }, 'a'), entry(failure, 'b')],
  ];
  for (const entries of cases) {
    const result = entries.find(e => e.type === 'message' && 'message' in e && e.message.role === 'toolResult');
    const message = result && 'message' in result ? result.message : failure;
    const projected = presentContextMessages([message], entries, 'session-a');
    assert.equal(projected[0]!.nativeRequestId, undefined);
    assert.equal(readExternalProposalState({ messages: projected, projectId: 'p', taskId: 't', lastRunRequestId: 'current' }).state, 'none');
  }
});

test('native identity keeps a previous SDK failure out of a later run without a proposal', () => {
  const projected = presentContextMessages([assistant, failure], [start('previous'), entry(assistant, 'a'), entry(failure, 'b'), settle('previous')], 'session-a');
  assert.equal(projected[1]!.nativeRequestId, 'previous');
  assert.equal(readExternalProposalState({ messages: projected, projectId: 'p', taskId: 't', lastRunRequestId: 'current' }).state, 'none');
});

test('ambiguous duplicate native messages never acquire a guessed request identity', () => {
  const entries = [start('previous'), entry(assistant, 'a'), entry(failure, 'b'), settle('previous'), start(), entry(assistant, 'c'), entry(failure, 'd'), settle()];
  const projected = presentContextMessages([assistant, failure], entries, 'session-a');
  assert.equal(projected[1]!.nativeRequestId, undefined);
  const outside = [start(), entry(assistant, 'a'), entry(failure, 'b'), settle(), entry(failure, 'c')];
  assert.equal(presentContextMessages([failure], outside, 'session-a')[0]!.nativeRequestId, undefined,
    'a duplicate outside the run cannot borrow the earlier occurrence identity');
});
