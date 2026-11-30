import { externalKeys, externalText, parseExternalAssetRefs, ExternalWorkError } from './external-work-types.ts';
import type { ExternalAssetRef } from './external-work-types.ts';

/** Local suggestion persisted by the original Pi native tool result. It is
 * neither authorization nor an external work/claim/publication. */
export type ExternalWorkProposal = { goal: string; scope: string; forbidden: string; summary: string; deliveryCriteria: string; disclosureRefs?: ExternalAssetRef[] };
export function parseExternalWorkProposal(input: Record<string, unknown>): ExternalWorkProposal {
  externalKeys(input, ['goal', 'scope', 'forbidden', 'summary', 'deliveryCriteria', 'disclosureRefs']);
  const refs = input.disclosureRefs === undefined ? undefined : parseExternalAssetRefs(input.disclosureRefs);
  if (refs && refs.length > 20) throw new ExternalWorkError('external_proposal_too_large', 400);
  return { goal: externalText(input.goal, 4000), scope: externalText(input.scope, 4000), forbidden: externalText(input.forbidden, 4000), summary: externalText(input.summary, 500), deliveryCriteria: externalText(input.deliveryCriteria, 4000), ...(refs === undefined ? {} : { disclosureRefs: refs }) };
}
