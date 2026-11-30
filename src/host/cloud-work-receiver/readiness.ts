/** Explicit, bounded installation check. No startup/page polling, installation,
 * permission mutation, model call or writer qualification is performed here. */
import type { CloudWorkReceiverAdapter, CloudWorkReceiverConfig } from './types.ts';
import { parseCloudReceiverConfiguration } from './config.ts';
import { readVerifiedCloudCommit, MAX_CLOUD_PROOF_HISTORY } from './verified-state.ts';

export type CloudReceiverProtectionEvidence = {
  enforced: boolean;
  allowsForcePushes: boolean;
  restrictsPushToTrustedWriters: boolean;
};

export type CloudReceiverReadinessReason =
  | 'not-configured'
  | 'config-invalid'
  | 'workflow-missing'
  | 'reviewed-code-unproven'
  | 'state-ref-missing'
  | 'state-ref-unproven'
  | 'protection-unproven'
  | 'protection-revoked'
  | 'run-unproven';

export type CloudReceiverCheckState = 'pass' | 'fail' | 'unproven';

export type CloudReceiverReadiness = {
  ready: boolean;
  reason?: CloudReceiverReadinessReason;
  checks: {
    config: CloudReceiverCheckState;
    workflowFile: CloudReceiverCheckState;
    stateRef: CloudReceiverCheckState;
    protection: CloudReceiverCheckState;
    runRelationship: CloudReceiverCheckState;
  };
};

export function isCloudReceiverConfigValid(config: CloudWorkReceiverConfig): boolean {
  try { const { now: _clock, ...data } = config; parseCloudReceiverConfiguration(data); return true; } catch { return false; }
}

/** Maintainer setup includes a synthetic Issue and a real issue_comment trigger.
 * Empty genesis alone is not a completed installation. A later dispatch recovery
 * is allowed, provided its current proven ancestry also proves that normal path. */
export async function assessCloudReceiverReadiness(config: CloudWorkReceiverConfig | null, adapter: CloudWorkReceiverAdapter): Promise<CloudReceiverReadiness> {
  const checks: CloudReceiverReadiness['checks'] = { config: 'unproven', workflowFile: 'unproven', stateRef: 'unproven', protection: 'unproven', runRelationship: 'unproven' };
  const pending = (reason: CloudReceiverReadinessReason): CloudReceiverReadiness => ({ ready: false, reason, checks });
  if (!config) return pending('not-configured');
  if (!isCloudReceiverConfigValid(config)) { checks.config = 'fail'; return pending('config-invalid'); }
  const { now: _clock, ...data } = config;
  const domain = parseCloudReceiverConfiguration(data);
  checks.config = 'pass';
  let ref;
  try { ref = await adapter.readRef(domain.stateRef!); } catch { return pending('state-ref-unproven'); }
  if (!ref) { checks.stateRef = 'fail'; return pending('state-ref-missing'); }
  checks.stateRef = 'pass';
  try { if (!adapter.checkProtection || !await adapter.checkProtection(domain)) return pending('protection-unproven'); }
  catch { return pending('protection-unproven'); }
  checks.protection = 'pass';
  const tip = await readVerifiedCloudCommit(adapter, domain, ref.commitSha);
  if (!tip?.marker) return pending('run-unproven');
  checks.workflowFile = 'pass';
  let current: string | undefined = ref.commitSha;
  for (let step = 0; step < MAX_CLOUD_PROOF_HISTORY && current && current !== domain.genesisCommit; step++) {
    const proof: Awaited<ReturnType<typeof readVerifiedCloudCommit>> = current === tip.commit.sha ? tip : await readVerifiedCloudCommit(adapter, domain, current);
    if (!proof?.marker) return pending('run-unproven');
    if (proof.marker.eventId.startsWith('issue_comment:')) {
      checks.runRelationship = 'pass'; return { ready: true, checks };
    }
    current = proof.commit.parents[0];
  }
  return pending('run-unproven');
}
