import { ExternalWorkError } from '../external-work-types.ts';
export const CLOUD_STATE_PATH_PREFIX = 'optracall-cloud-work';
export function cloudStatePath(issueNumber: number): string {
  if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) throw new ExternalWorkError('cloud_receiver_invalid_issue', 400);
  return `${CLOUD_STATE_PATH_PREFIX}/issue-${issueNumber}.json`;
}
