import { externalKeys, externalText, parseExternalAssetRefs, ExternalWorkError } from './external-work-types.ts';
import type { ExternalAssetRef } from './external-work-types.ts';

/** Local suggestion persisted by the original Pi native tool result. It is
 * neither authorization nor an external work/claim/publication. */
export type ExternalWorkProposal = { goal: string; scope: string; forbidden: string; summary: string; deliveryCriteria: string; disclosureRefs?: ExternalAssetRef[] };

/**
 * Issue #167 R2/R5: a failed proposal is a structured, self-correctable tool error.
 * `field` names the exact argument, so the original Agent can fix it and retry through
 * the same tool; the Host never invents business content (goal/scope/forbidden/criteria)
 * and never derives `summary` from another section.
 */
export type ExternalWorkProposalErrorCode = 'external_proposal_missing_summary' | 'external_proposal_invalid';
export class ExternalProposalError extends ExternalWorkError {
  readonly field?: string;
  constructor(code: ExternalWorkProposalErrorCode, field: string | undefined, message: string, status = 400) {
    super(code, status);
    this.name = 'ExternalProposalError';
    this.message = message;
    if (field !== undefined) this.field = field;
  }
}

const FIELD_MAX: Record<'goal' | 'scope' | 'forbidden' | 'summary' | 'deliveryCriteria', number> = {
  goal: 4000, scope: 4000, forbidden: 4000, summary: 500, deliveryCriteria: 4000,
};
const FIELD_LABEL: Record<'goal' | 'scope' | 'forbidden' | 'summary' | 'deliveryCriteria', string> = {
  goal: '业务目标 goal', scope: '工作片段 scope', forbidden: '禁做事项 forbidden', summary: '工作摘要 summary', deliveryCriteria: '验收标准 deliveryCriteria',
};

function fieldError(field: 'goal' | 'scope' | 'forbidden' | 'summary' | 'deliveryCriteria', reason: string): ExternalProposalError {
  const missingSummary = field === 'summary' && reason === 'missing';
  const message = missingSummary
    ? '缺少必填字段 summary：它是本工作片段对被外派内容的摘要（也是 Issue 标题来源）。请按原任务真实目标自行补齐后重试；Host 不从 scope 或其他字段推断补造。'
    : `${FIELD_LABEL[field]}不合法（${reason === 'missing' ? '缺失' : `必须是非空、无首尾空白且不超过 ${FIELD_MAX[field]} 字符的字符串`}）。请按原任务真实内容修正该字段后重试；Host 不代为推断或补造业务内容。`;
  return new ExternalProposalError(missingSummary ? 'external_proposal_missing_summary' : 'external_proposal_invalid', field, message);
}

export function parseExternalWorkProposal(input: Record<string, unknown>): ExternalWorkProposal {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new ExternalProposalError('external_proposal_invalid', undefined, '外派建议必须是对象；请按工具参数说明重新提交。');
  try { externalKeys(input, ['goal', 'scope', 'forbidden', 'summary', 'deliveryCriteria', 'disclosureRefs']); }
  catch { throw new ExternalProposalError('external_proposal_invalid', undefined, '外派建议包含未定义的字段；只能提交 goal/scope/forbidden/summary/deliveryCriteria/disclosureRefs，请移除其它字段后重试。'); }
  for (const field of ['goal', 'scope', 'forbidden', 'summary', 'deliveryCriteria'] as const) {
    const value = input[field];
    if (value === undefined) throw fieldError(field, 'missing');
    try { externalText(value, FIELD_MAX[field]); }
    catch { throw fieldError(field, 'invalid'); }
  }
  let refs: ExternalAssetRef[] | undefined;
  if (input.disclosureRefs !== undefined) {
    try { refs = parseExternalAssetRefs(input.disclosureRefs); }
    catch { throw new ExternalProposalError('external_proposal_invalid', 'disclosureRefs', 'disclosureRefs 必须是准确的来源引用数组（authority/id/version/hash），请按工具说明修正后重试。'); }
    if (refs.length > 20) throw new ExternalProposalError('external_proposal_invalid', 'disclosureRefs', 'disclosureRefs 最多 20 项；请缩小到必要的准确来源后重试。');
  }
  return {
    goal: externalText(input.goal, FIELD_MAX.goal),
    scope: externalText(input.scope, FIELD_MAX.scope),
    forbidden: externalText(input.forbidden, FIELD_MAX.forbidden),
    summary: externalText(input.summary, FIELD_MAX.summary),
    deliveryCriteria: externalText(input.deliveryCriteria, FIELD_MAX.deliveryCriteria),
    ...(refs === undefined ? {} : { disclosureRefs: refs }),
  };
}
