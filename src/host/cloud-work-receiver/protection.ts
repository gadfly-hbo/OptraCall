import type { CloudReceiverProtectionEvidence } from './readiness.ts';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Real REST fields contain {enabled}; object truthiness is not a protection proof.
 * Team expansion and App installation→bot identity mapping need separate evidence:
 * without it, only exact numeric user restrictions can prove this narrow policy. */
export function githubProtectionEvidence(payload: unknown, trustedWriterIds: readonly string[], trustedAppIds: readonly string[] = []): CloudReceiverProtectionEvidence {
  if (!isRecord(payload)) return { enforced: false, allowsForcePushes: true, restrictsPushToTrustedWriters: false };
  const enabled = (value: unknown): boolean | null => typeof value === 'boolean' ? value : isRecord(value) && typeof value.enabled === 'boolean' ? value.enabled : null;
  const restrictions = isRecord(payload.restrictions) ? payload.restrictions : null;
  const users = restrictions && Array.isArray(restrictions.users) ? restrictions.users : null;
  const empty = (value: unknown): boolean => Array.isArray(value) && value.length === 0;
  const apps = restrictions && Array.isArray(restrictions.apps) ? restrictions.apps : null;
  const exactUsers = !!users && users.every(user => isRecord(user) && Number.isSafeInteger(user.id) && trustedWriterIds.includes(String(user.id)));
  const exactApps = !!apps && apps.every(app => isRecord(app) && Number.isSafeInteger(app.id) && trustedAppIds.includes(String(app.id)));
  return {
    enforced: enabled(payload.enforce_admins) === true && enabled(payload.allow_deletions) === false && enabled(payload.lock_branch) !== true,
    allowsForcePushes: enabled(payload.allow_force_pushes) !== false,
    restrictsPushToTrustedWriters: exactUsers && exactApps && !!((users?.length ?? 0) + (apps?.length ?? 0)) && empty(restrictions?.teams),
  };
}

