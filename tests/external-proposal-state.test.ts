/**
 * Issue #167 R2/R5：外派建议的失败事实与 UI 状态。
 *
 * 覆盖：
 * - `external_work_propose` 失败返回 isError 的结构化错误（type/code/field/message），不产生成功 suggestion 状态，
 *   不写 work/grant/额度；原 Agent 可据 code/field 自行修正后重试。
 * - 缺 summary → external_proposal_missing_summary（summary 仍必填，Host 不从 scope 猜）；
 *   其它必填/格式 → external_proposal_invalid 且 field 可定位。
 * - UI 状态由原 native toolResult 与 snapshot.lastRun.requestId 判定：none/failed/current/stale；
 *   成功后再失败不得冒充新成功，旧建议如实标 stale。
 * - R6.2：失败结果携带原 requestId；只有 requestId === lastRun.requestId 的失败才是本轮 failed，
 *   旧失败不冒充本轮（继续向后查找，本轮未准备即 none），成功/失败按同一 requestId 归属。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ExternalDispatch } from '../src/host/external-dispatch.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';
import type { ExternalAgentToolContext } from '../src/host/external-agent-port.ts';
import { readExternalProposalState, externalProposalContextCurrent } from '../src/host/ui/external-proposal-state.ts';
import type { NativeMessage } from '../src/host/ui/project-types.ts';

const OWNER = { projectId: 'project-a', taskId: 'task-a' };
const HOUR = 3_600_000;
const PROPOSAL = { goal: '核对四店会员口径', scope: '只核对字段映射', forbidden: '不修改生产', summary: '字段映射核查', deliveryCriteria: '交回准确差异和未知' };

test('proposal provenance uses the original native timestamp, and an unknown or retired context never qualifies', () => {
  const native: NativeMessage = { role: 'toolResult', toolName: 'external_work_propose', nativeRequestId: 'run-1', timestamp: 1000,
    content: JSON.stringify({ type: 'optracall.external-work-proposal', ...OWNER, requestId: 'run-1', preparedAt: 999999, proposal: PROPOSAL }) };
  const view = readExternalProposalState({ messages: [native], ...OWNER, lastRunRequestId: 'run-1' });
  assert.equal(view.state, 'current');
  if (view.state !== 'current') return;
  assert.equal(view.preparedAt, 1000);
  assert.equal(externalProposalContextCurrent(view.preparedAt, 1001), false);
  assert.equal(externalProposalContextCurrent(view.preparedAt, 1000), true);
  assert.equal(externalProposalContextCurrent(undefined, 1000), false);
  assert.equal(externalProposalContextCurrent(1000, undefined), false);
  assert.equal(externalProposalContextCurrent(1000, null), false);
});

const context = (requestId = 'run-1'): ExternalAgentToolContext => ({
  signal: new AbortController().signal, requestId, sessionId: 'session-1', toolCallId: 'call-1', assertCurrent: () => {},
});

async function portFixture(t: { after(fn: () => Promise<void>): void }) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-proposal-state-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new ExternalWorkStore({ dataRoot: root });
  await store.init();
  const dispatch = new ExternalDispatch({ store, profiles: () => ({ externalDispatchAllowed: true }), qualifyAssets: () => new Set<string>() });
  const port = createExternalAgentPort({ projectId: OWNER.projectId, taskId: OWNER.taskId, store, dispatch, publicationBindingAvailable: async () => true, assertOwner: async () => {} });
  return { store, port };
}

function payloadOf(result: { content: { text: string }[] }): Record<string, unknown> {
  return JSON.parse(result.content.map(part => part.text).join('')) as Record<string, unknown>;
}

// —— 结构化错误 ——

test('R2: a proposal without summary returns an isError structured result and records no suggestion, work or grant', async t => {
  const { store, port } = await portFixture(t);
  const { summary, ...withoutSummary } = PROPOSAL;
  void summary;
  const result = await port('propose', { ...withoutSummary }, context());
  assert.equal(result.isError, true, 'a failed proposal is a real tool error');
  const payload = payloadOf(result);
  assert.equal(payload.type, 'optracall.external-work-proposal-error');
  assert.equal(payload.code, 'external_proposal_missing_summary');
  assert.equal(payload.field, 'summary');
  assert.equal(typeof payload.message, 'string');
  assert.ok((payload.message as string).includes('summary'), 'the message names the missing field so the Agent can self-correct');
  assert.equal(payload.requestId, 'run-1', 'the failure carries the original request identity so the UI can attribute it');
  assert.equal(payload.proposal, undefined, 'no success proposal state is produced');
  assert.deepEqual(await store.listWorks(OWNER), [], 'a failed proposal creates no work');
  assert.deepEqual(await store.listGrants({ projectId: OWNER.projectId }), [], 'a failed proposal creates no grant or quota usage');
  assert.equal(result.details.type, 'optracall.external-work-proposal-error');
});

test('R2: other required fields and formats fail as external_proposal_invalid with a locatable field', async t => {
  const { store, port } = await portFixture(t);
  const cases: Array<[string, Record<string, unknown>]> = [
    ['goal', { ...PROPOSAL, goal: '' }],
    ['scope', { ...PROPOSAL, scope: '  ' }],
    ['forbidden', { ...PROPOSAL, forbidden: undefined as unknown as string }],
    ['deliveryCriteria', { ...PROPOSAL, deliveryCriteria: 42 }],
    ['summary', { ...PROPOSAL, summary: 'x'.repeat(501) }],
  ];
  for (const [field, input] of cases) {
    const result = await port('propose', input, context());
    assert.equal(result.isError, true, `${field} failure is an error result`);
    const payload = payloadOf(result);
    assert.equal(payload.type, 'optracall.external-work-proposal-error');
    assert.equal(payload.code, 'external_proposal_invalid', `${field} uses the generic invalid code`);
    assert.ok(typeof payload.message === 'string' && payload.message.length > 0);
    assert.equal(payload.field, field, `${field} is locatable`);
  }
  // an unknown key stays a hard refusal, never a silently widened proposal
  const extra = await port('propose', { ...PROPOSAL, estimatedBudget: '999' }, context());
  assert.equal(extra.isError, true);
  assert.equal(payloadOf(extra).code, 'external_proposal_invalid');
  assert.deepEqual(await store.listWorks(OWNER), []);
});

test('R2: a valid proposal keeps the exact success payload (owner, requestId, session, toolCall) and stays zero-outbound', async t => {
  const { store, port } = await portFixture(t);
  const result = await port('propose', { ...PROPOSAL }, context('run-7'));
  assert.notEqual(result.isError, true);
  const payload = payloadOf(result);
  assert.equal(payload.type, 'optracall.external-work-proposal');
  assert.deepEqual(payload.proposal, PROPOSAL);
  assert.equal(payload.projectId, OWNER.projectId);
  assert.equal(payload.taskId, OWNER.taskId);
  assert.equal(payload.requestId, 'run-7');
  assert.equal(payload.sessionId, 'session-1');
  assert.equal(payload.toolCallId, 'call-1');
  assert.deepEqual(await store.listWorks(OWNER), []);
  // a later failure never rewrites the earlier history: both results are separate native facts
  const failed = await port('propose', { ...PROPOSAL, summary: '' }, context('run-8'));
  assert.equal(failed.isError, true);
  assert.deepEqual(await store.listWorks(OWNER), []);
});

// —— UI 状态判定（原 native toolResult + snapshot.lastRun.requestId）——

const resultMessage = (payload: Record<string, unknown>, options: { isError?: boolean } = {}): NativeMessage => ({
  role: 'toolResult', toolName: 'external_work_propose',
  content: [{ type: 'text', text: JSON.stringify(payload) }],
  ...(options.isError ? { isError: true } : {}),
});
const successMessage = (requestId: string, projectId = OWNER.projectId, taskId = OWNER.taskId): NativeMessage =>
  resultMessage({ type: 'optracall.external-work-proposal', projectId, taskId, proposal: PROPOSAL, requestId, sessionId: 'session-1', toolCallId: 'call-1' });
const failureMessage = (requestId: string, code = 'external_proposal_missing_summary', field: string | undefined = 'summary'): NativeMessage =>
  resultMessage({ type: 'optracall.external-work-proposal-error', requestId, code, ...(field ? { field } : {}), message: '缺少必填字段 summary。' }, { isError: true });

test('R5: proposal state is none/failed/current/stale from the native tool result and the current run identity', () => {
  assert.deepEqual(readExternalProposalState({ messages: [], projectId: OWNER.projectId, taskId: OWNER.taskId }), { state: 'none' });
  assert.deepEqual(
    readExternalProposalState({ messages: [successMessage('run-1')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-1' }),
    { state: 'current', proposal: PROPOSAL, requestId: 'run-1' },
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [successMessage('run-1')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'stale', proposal: PROPOSAL, requestId: 'run-1' },
    'a success from an earlier run is not this round',
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [successMessage('run-1')], projectId: OWNER.projectId, taskId: OWNER.taskId }),
    { state: 'stale', proposal: PROPOSAL, requestId: 'run-1' },
    'without a current run identity the suggestion cannot claim to be this round',
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [failureMessage('run-2')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'failed', error: { code: 'external_proposal_missing_summary', field: 'summary', message: '缺少必填字段 summary。' } },
  );
});

test('R2/R5: a failure after an earlier success is failed, never the old success dressed as this round', () => {
  const view = readExternalProposalState({
    messages: [successMessage('run-1'), failureMessage('run-2', 'external_proposal_invalid', 'goal')],
    projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2',
  });
  assert.deepEqual(view, { state: 'failed', error: { code: 'external_proposal_invalid', field: 'goal', message: '缺少必填字段 summary。' } });
  // the history itself is untouched and a newer success becomes current again
  const recovered = readExternalProposalState({
    messages: [successMessage('run-1'), failureMessage('run-2'), successMessage('run-3')],
    projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-3',
  });
  assert.deepEqual(recovered, { state: 'current', proposal: PROPOSAL, requestId: 'run-3' });
});

test('R6.2: an old failure never masquerades as this round\'s failure when this round prepared nothing', () => {
  assert.deepEqual(
    readExternalProposalState({ messages: [failureMessage('run-1')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'none' },
    'the previous run failed; this run has not prepared a suggestion yet',
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [successMessage('run-0'), failureMessage('run-1')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'stale', proposal: PROPOSAL, requestId: 'run-0' },
    'the old failure is skipped and the older success is honestly reported as not this round',
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [failureMessage('run-1')], projectId: OWNER.projectId, taskId: OWNER.taskId }),
    { state: 'none' },
    'without a current run identity no failure can claim to be this round',
  );
});

test('R6.2: failure and success are attributed by the same requestId, including a later correction', () => {
  assert.deepEqual(
    readExternalProposalState({ messages: [successMessage('run-2'), failureMessage('run-2', 'external_proposal_invalid', 'scope')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'failed', error: { code: 'external_proposal_invalid', field: 'scope', message: '缺少必填字段 summary。' } },
    'the failure of this run wins over its earlier success',
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [failureMessage('run-2'), successMessage('run-2')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'current', proposal: PROPOSAL, requestId: 'run-2' },
    'a corrected success inside the same run becomes current',
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [failureMessage('run-2', 'external_proposal_invalid', 'goal')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'failed', error: { code: 'external_proposal_invalid', field: 'goal', message: '缺少必填字段 summary。' } },
    'this run\'s own failure stays locatable and retryable',
  );
});

test('R6.2: a late or foreign-run payload never overwrites this round\'s result', () => {
  assert.deepEqual(
    readExternalProposalState({ messages: [successMessage('run-2'), failureMessage('run-9')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'current', proposal: PROPOSAL, requestId: 'run-2' },
    'a failure carrying another run\'s identity is not this round',
  );
  assert.deepEqual(
    readExternalProposalState({ messages: [successMessage('run-1', 'project-other', 'task-other'), failureMessage('run-1')], projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-2' }),
    { state: 'none' },
    'another task\'s payload and an old failure both stay out of this task',
  );
});

test('R3/R5: other tasks, other tools and unreadable results never become this task\'s suggestion', () => {
  const messages: NativeMessage[] = [
    successMessage('run-1', 'project-other', 'task-other'),
    { role: 'toolResult', toolName: 'external_work_read', content: [{ type: 'text', text: JSON.stringify({ type: 'optracall.external-work-proposal', proposal: PROPOSAL }) }] },
    { role: 'assistant', content: [{ type: 'text', text: JSON.stringify({ type: 'optracall.external-work-proposal', proposal: PROPOSAL }) }] },
  ];
  assert.deepEqual(readExternalProposalState({ messages, projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-1' }), { state: 'none' },
    'a proposal payload belonging to another task never overwrites the current task');
  // an identity-less unreadable result cannot claim to belong to the current run; it never hides a real one
  const unreadable = readExternalProposalState({
    messages: [successMessage('run-1'), { role: 'toolResult', toolName: 'external_work_propose', content: [{ type: 'text', text: 'not json' }] }],
    projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-1',
  });
  assert.deepEqual(unreadable, { state: 'current', proposal: PROPOSAL, requestId: 'run-1' },
    'without an identity the unreadable result cannot overwrite the attributable current result');
  const currentUnreadable = readExternalProposalState({
    messages: [resultMessage({ type: 'optracall.external-work-proposal-error', requestId: 'run-1' }, { isError: true })],
    projectId: OWNER.projectId, taskId: OWNER.taskId, lastRunRequestId: 'run-1',
  });
  assert.equal(currentUnreadable.state, 'failed', 'this run\'s identifiable failure stays a failure');
  assert.equal((currentUnreadable as { error: { code: string } }).error.code, 'external_proposal_unreadable');
});
