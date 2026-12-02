import type { ExternalWorkProposal } from '../external-work-proposal.ts';
import { ExternalProposalError, parseExternalWorkProposal } from '../external-work-proposal.ts';
import type { NativeMessage } from './project-types.ts';

/**
 * Issue #167 R2/R5/R6.2：外派建议状态由原 native toolResult 与本次运行身份共同判定。
 *
 * - `none`：本轮尚未准备；
 * - `failed`：本轮（requestId === snapshot.lastRun.requestId）最近一次准备失败（含结构化错误），
 *   可定位、可由原 Agent 修正重试；
 * - `current`：本轮成功的建议（toolResult.requestId === snapshot.lastRun.requestId）；
 * - `stale`：更早一轮的成功建议，如实标注，绝不当成本轮成功。
 *
 * R6.2：只有 requestId 与本轮一致的失败才是本轮失败。旧失败或身份不可读的失败不冒充本轮，
 * 继续向后查找本轮结果；本轮未准备即 `none`，历史失败保留在原 native 记录里。
 * 只读 native 消息：不产生调用、不改台账；其它任务/其它工具的载荷一律忽略。
 */
export type ExternalProposalStateKind = 'none' | 'failed' | 'current' | 'stale';
export type ExternalProposalErrorView = { code: string; field?: string; message: string };
export type ExternalProposalView =
  | { state: 'none' }
  | { state: 'failed'; error: ExternalProposalErrorView }
  | { state: 'current'; proposal: ExternalWorkProposal; requestId: string; preparedAt?: number }
  | { state: 'stale'; proposal: ExternalWorkProposal; requestId: string; preparedAt?: number };

export function externalProposalContextCurrent(preparedAt: number | undefined, contextStartAt: number | null | undefined): boolean {
  return typeof preparedAt === 'number' && Number.isFinite(preparedAt)
    && typeof contextStartAt === 'number' && Number.isFinite(contextStartAt) && contextStartAt > 0 && preparedAt >= contextStartAt;
}

export type ExternalProposalStateInput = {
  messages: NativeMessage[] | undefined;
  projectId: string | undefined;
  taskId: string | undefined;
  /** `snapshot.lastRun.requestId`：本轮运行的稳定身份；缺失时任何建议都不能自称本轮。 */
  lastRunRequestId?: string;
};

const PROPOSAL_FIELDS = ['goal', 'scope', 'forbidden', 'summary', 'deliveryCriteria'] as const;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const messageText = (message: NativeMessage): string =>
  typeof message.content === 'string' ? message.content
    : Array.isArray(message.content) ? message.content.filter(part => part.type === 'text').map(part => part.text ?? '').join('')
      : message.output ?? '';

function asProposal(value: unknown): ExternalWorkProposal | undefined {
  if (!isRecord(value)) return undefined;
  if (!PROPOSAL_FIELDS.every(field => typeof value[field] === 'string' && (value[field] as string).trim().length > 0)) return undefined;
  return value as unknown as ExternalWorkProposal;
}

/** Locate a schema failure from the matching native call, never by echoing SDK error text. */
function nativeProposalError(messages: NativeMessage[], resultIndex: number, requestId: string): ExternalProposalErrorView {
  const result = messages[resultIndex]!;
  for (let index = resultIndex - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role !== 'assistant' || message.nativeRequestId !== requestId || !Array.isArray(message.content)) continue;
    const call = message.content.find(part => part.type === 'toolCall' && part.id === result.toolCallId && part.name === 'external_work_propose');
    if (!call) continue;
    try { parseExternalWorkProposal(call.arguments as Record<string, unknown>); }
    catch (error) {
      if (error instanceof ExternalProposalError) return { code: error.code, ...(error.field ? { field: error.field } : {}), message: error.message };
    }
    break;
  }
  return { code: 'external_proposal_tool_error', message: '本轮外派建议未准备成功；请查看对话中的原工具错误，让原 Agent 修正参数后重试。' };
}

export function readExternalProposalState(input: ExternalProposalStateInput): ExternalProposalView {
  const messages = Array.isArray(input.messages) ? input.messages : [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (message.role !== 'toolResult' || message.toolName !== 'external_work_propose') continue;
    let payload: unknown;
    try { payload = JSON.parse(messageText(message)); } catch { payload = undefined; }
    const record = isRecord(payload) ? payload : undefined;
    // R6.2: only a result carrying this run's identity may speak for this round. An older failure
    // (previous run) or an identity-less/unreadable payload is skipped, so the search continues to
    // this round's own result; history stays in the original native record.
    const payloadRequestId = typeof record?.requestId === 'string' ? record.requestId : '';
    const requestId = message.nativeRequestId || payloadRequestId;
    if (message.nativeRequestId && payloadRequestId && message.nativeRequestId !== payloadRequestId) continue;
    const currentRun = requestId !== '' && requestId === input.lastRunRequestId;
    if (message.isError === true) {
      // Another task's error payload is never this task's failure.
      if ((typeof record?.projectId === 'string' && record.projectId !== input.projectId)
        || (typeof record?.taskId === 'string' && record.taskId !== input.taskId)) continue;
      if (!currentRun) continue;
      const structured = record && record.type === 'optracall.external-work-proposal-error' ? record : undefined;
      if (!structured && message.nativeRequestId) return { state: 'failed', error: nativeProposalError(messages, index, requestId) };
      return {
        state: 'failed',
        error: {
          code: typeof structured?.code === 'string' ? structured.code : 'external_proposal_unreadable',
          ...(typeof structured?.field === 'string' ? { field: structured.field } : {}),
          message: typeof structured?.message === 'string' && structured.message.trim()
            ? structured.message
            : '本轮外派建议未准备成功；请按原任务真实目标修正参数后重试，Host 不代为推断。',
        },
      };
    }
    if (!record || record.type !== 'optracall.external-work-proposal') {
      if (!currentRun) continue;
      return { state: 'failed', error: { code: 'external_proposal_unreadable', message: '本轮外派建议回执无法读取；请让原 Agent 重新准备，Host 不猜测其内容。' } };
    }
    // Another task's payload never overwrites this task's suggestion; keep looking further back.
    if ((typeof record.projectId === 'string' && record.projectId !== input.projectId)
      || (typeof record.taskId === 'string' && record.taskId !== input.taskId)) continue;
    if (!requestId) continue;
    const proposal = asProposal(record.proposal);
    if (!proposal) {
      if (!currentRun) continue;
      return { state: 'failed', error: { code: 'external_proposal_unreadable', message: '本轮外派建议内容不完整；请让原 Agent 重新准备，Host 不补造缺少的字段。' } };
    }
    const time = message.timestamp;
    const prepared = typeof time === 'number' && Number.isFinite(time) ? { preparedAt: time } : {};
    return currentRun ? { state: 'current', proposal, requestId, ...prepared } : { state: 'stale', proposal, requestId, ...prepared };
  }
  return { state: 'none' };
}
