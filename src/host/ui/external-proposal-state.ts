import type { ExternalWorkProposal } from '../external-work-proposal.ts';
import type { NativeMessage } from './project-types.ts';

/**
 * Issue #167 R2/R5：外派建议状态由原 native toolResult 与本次运行身份共同判定。
 *
 * - `none`：本轮尚未准备；
 * - `failed`：最近一次准备失败（含结构化错误），可定位、可由原 Agent 修正重试；
 * - `current`：本轮成功的建议（toolResult.requestId === snapshot.lastRun.requestId）；
 * - `stale`：更早一轮的成功建议，如实标注，绝不当成本轮成功。
 *
 * 只读 native 消息：不产生调用、不改台账；其它任务/其它工具的载荷一律忽略。
 */
export type ExternalProposalStateKind = 'none' | 'failed' | 'current' | 'stale';
export type ExternalProposalErrorView = { code: string; field?: string; message: string };
export type ExternalProposalView =
  | { state: 'none' }
  | { state: 'failed'; error: ExternalProposalErrorView }
  | { state: 'current'; proposal: ExternalWorkProposal; requestId: string }
  | { state: 'stale'; proposal: ExternalWorkProposal; requestId: string };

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

export function readExternalProposalState(input: ExternalProposalStateInput): ExternalProposalView {
  const messages = Array.isArray(input.messages) ? input.messages : [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (message.role !== 'toolResult' || message.toolName !== 'external_work_propose') continue;
    let payload: unknown;
    try { payload = JSON.parse(messageText(message)); } catch { payload = undefined; }
    const record = isRecord(payload) ? payload : undefined;
    if (message.isError === true) {
      const structured = record && record.type === 'optracall.external-work-proposal-error' ? record : undefined;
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
      return { state: 'failed', error: { code: 'external_proposal_unreadable', message: '本轮外派建议回执无法读取；请让原 Agent 重新准备，Host 不猜测其内容。' } };
    }
    // Another task's payload never overwrites this task's suggestion; keep looking further back.
    if ((typeof record.projectId === 'string' && record.projectId !== input.projectId)
      || (typeof record.taskId === 'string' && record.taskId !== input.taskId)) continue;
    const proposal = asProposal(record.proposal);
    const requestId = typeof record.requestId === 'string' ? record.requestId : '';
    if (!proposal || !requestId) {
      return { state: 'failed', error: { code: 'external_proposal_unreadable', message: '本轮外派建议内容不完整；请让原 Agent 重新准备，Host 不补造缺少的字段。' } };
    }
    return requestId === input.lastRunRequestId ? { state: 'current', proposal, requestId } : { state: 'stale', proposal, requestId };
  }
  return { state: 'none' };
}
