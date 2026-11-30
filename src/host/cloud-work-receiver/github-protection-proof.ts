import type { GithubHostRead } from '../github-host-read.ts';
import type { CloudWorkReceiverConfig } from './types.ts';
import { githubProtectionEvidence } from './protection.ts';

const record = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const empty = (value: unknown) => Array.isArray(value) && value.length === 0;

/** Classic restrictions apply to organization repositories. Personal repos
 * use an exact App-only update ruleset plus separate no-bypass force/deletion
 * rules. Missing/redacted bypass_actors never means an empty bypass list. */
export async function readGithubReceiverProtection(config: CloudWorkReceiverConfig, read: (input: GithubHostRead) => Promise<unknown>): Promise<boolean> {
  const get = (input: Omit<GithubHostRead, 'repositoryId'>) => read({ repositoryId: config.repository, ...input });
  try {
    let classic: unknown = null;
    try { classic = await get({ method: 'protection', ref: config.stateRef }); }
    catch (error) {
      // A permission failure cannot hide an unknown classic write restriction.
      const code = (error as { code?: string })?.code;
      if (code !== 'service_evidence_missing' && code !== 'cloud_evidence_missing') return false;
    }
    if (record(classic) && (classic.lock_branch?.enabled === true || classic.required_pull_request_reviews != null || classic.required_status_checks != null)) return false;
    if (record(classic) && classic.restrictions != null) {
      const policy = githubProtectionEvidence(classic, config.trustedWriterIds, config.trustedAppIds);
      if (!policy.enforced || policy.allowsForcePushes || !policy.restrictsPushToTrustedWriters) return false;
    }
    const rules = await get({ method: 'branch-rules', ref: config.stateRef });
    if (!Array.isArray(rules) || rules.length > 100) return false;
    if (!rules.length) {
      const policy = githubProtectionEvidence(classic, config.trustedWriterIds, config.trustedAppIds);
      return policy.enforced && !policy.allowsForcePushes && policy.restrictsPushToTrustedWriters;
    }
    const allowedTypes = ['update', 'deletion', 'non_fast_forward'];
    if (rules.some(rule => !record(rule) || !allowedTypes.includes(rule.type) || !Number.isSafeInteger(rule.ruleset_id) || rule.ruleset_id <= 0 || rule.ruleset_source_type !== 'Repository' || String(rule.ruleset_source).toLowerCase() !== config.repository.toLowerCase())) return false;
    const sets = new Map<number, Record<string, any>>();
    for (const rule of rules) if (!sets.has(rule.ruleset_id)) {
      const set = await get({ method: 'ruleset', rulesetId: rule.ruleset_id });
      if (!record(set) || set.id !== rule.ruleset_id || set.target !== 'branch' || set.enforcement !== 'active' || set.source_type !== 'Repository' || String(set.source).toLowerCase() !== config.repository.toLowerCase() || !Array.isArray(set.rules) || !Array.isArray(set.bypass_actors)) return false;
      sets.set(set.id, set);
    }
    const has = (type: string, accepts: (set: Record<string, any>) => boolean) => rules.some(rule => {
      const set = sets.get(rule.ruleset_id)!;
      return rule.type === type && set.rules.some((item: unknown) => record(item) && item.type === type && (type !== 'update' || item.parameters?.update_allows_fetch_and_merge !== true)) && accepts(set);
    });
    const appOnly = (set: Record<string, any>) => set.bypass_actors.length > 0 && set.bypass_actors.every((actor: unknown) => record(actor) && actor.actor_type === 'Integration' && actor.bypass_mode === 'always' && Number.isSafeInteger(actor.actor_id) && config.trustedAppIds?.includes(String(actor.actor_id)));
    const noBypass = (set: Record<string, any>) => empty(set.bypass_actors);
    // Extra effective sets can only restrict further. Require every update
    // gate to admit exactly the configured Apps; other rule types were refused.
    if (rules.some(rule => rule.type === 'update' && !appOnly(sets.get(rule.ruleset_id)!))) return false;
    return has('update', appOnly) && has('deletion', noBypass) && has('non_fast_forward', noBypass);
  } catch { return false; }
}
