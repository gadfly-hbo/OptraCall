import { createHash } from 'node:crypto';
import { ExternalWorkError } from './external-work-types.ts';
import type { ExternalControl, ExternalWork, ReviewDecision, WorkGrant } from './external-work-types.ts';
import { externalWorkV2RequestHash, parseOptraCallWorkV2Comment } from './external-work-v2.ts';

/** Only already approved material crosses this boundary. A local review reason
 * can contain freshly read private sources; recording it is not disclosure consent.
 * New requirements outside these criteria require a new explicit scope decision. */
export function renderExternalWorkControl(grant: WorkGrant, work: ExternalWork, review?: ReviewDecision, retryOf?: string): { body: string; control: ExternalControl } {
  if (grant.protocol !== 'optracall-work/v2' || !grant.connection) throw new ExternalWorkError('external_control_invalid', 400);
  const kind = review ? review.decision === 'needs-supplement' ? 'supplement' : 'review' : 'cancel';
  const intentId = `pm-${createHash('sha256').update(JSON.stringify([work.workId, work.revision, kind, review?.reviewId ?? 'cancel'])).digest('hex')}`;
  const requestId = retryOf === undefined ? intentId : `pm-${createHash('sha256').update(JSON.stringify([intentId, retryOf])).digest('hex')}`;
  const request = {
    protocol: 'optracall-work/v2', action: kind, workId: work.workId, revision: work.revision,
    requestId, principal: grant.connection.accountId,
    ...(kind === 'review' ? { deliveryId: review!.deliveryId, decision: review!.decision } : {}),
    ...(kind === 'supplement' ? { deliveryId: review!.deliveryId } : {}),
  };
  const label = kind === 'cancel' ? '发布者请求取消外派。'
    : kind === 'review' ? `原任务 Agent 核验结果：${review!.decision === 'accepted' ? '接受' : '不接受'}。`
      : `请按原授权验收标准补充：\n${work.deliveryCriteria}\n目标、范围、执行者和披露权限沿用原工单，不增加资料披露。`;
  const body = `${label}\n\n\`\`\`optracall-work/v2\n${JSON.stringify(request)}\n\`\`\``;
  const parsed = parseOptraCallWorkV2Comment({ envelope: 'created', authorId: grant.connection.accountId, body });
  return { body, control: { kind, intentId, requestId, requestHash: externalWorkV2RequestHash(parsed), ...(retryOf === undefined ? {} : { retryOf }) } };
}
