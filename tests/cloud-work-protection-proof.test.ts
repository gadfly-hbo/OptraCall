import test from 'node:test';
import assert from 'node:assert/strict';
import { readGithubReceiverProtection } from '../src/host/cloud-work-receiver/github-protection-proof.ts';
import { receiverConfig } from './cloud-work-receiver-helpers.ts';

function fixture() {
  const config = receiverConfig({ trustedAppIds: ['77'] });
  const rules = ['update', 'non_fast_forward', 'deletion'].map((type, index) => ({ type, ruleset_id: index ? 2 : 1, ruleset_source_type: 'Repository', ruleset_source: config.repository }));
  const sets: Record<number, any> = {
    1: { id: 1, target: 'branch', source_type: 'Repository', source: config.repository, enforcement: 'active', bypass_actors: [{ actor_id: 77, actor_type: 'Integration', bypass_mode: 'always' }], rules: [{ type: 'update' }] },
    2: { id: 2, target: 'branch', source_type: 'Repository', source: config.repository, enforcement: 'active', bypass_actors: [], rules: [{ type: 'deletion' }, { type: 'non_fast_forward' }] },
  };
  let classic: unknown = null, forbidden = false;
  const calls: string[] = [];
  return { config, rules, sets, calls, setClassic: (value: unknown) => { classic = value; }, forbid: () => { forbidden = true; },
    verify: () => readGithubReceiverProtection(config, async request => {
      calls.push(request.method!);
      if (request.method === 'protection') {
        if (classic) return classic;
        throw Object.assign(new Error(), { code: forbidden ? 'service_scope_missing' : 'cloud_evidence_missing' });
      }
      if (request.method === 'branch-rules') return rules;
      if (request.method === 'ruleset') return sets[request.rulesetId!];
      assert.fail('unexpected route');
    }),
  };
}

test('personal repository: an App-only update gate plus independent no-bypass force/deletion rules prove the narrow policy', async () => {
  const f = fixture(); assert.equal(await f.verify(), true); assert.deepEqual(f.calls, ['protection', 'branch-rules', 'ruleset', 'ruleset']);
});
for (const problem of ['redacted-actors', 'admin-bypass', 'wrong-app', 'force-bypass', 'inactive', 'extra-restriction', 'fetch-merge', 'missing-delete', 'permission-denied', 'classic-lock'] as const) test(`ruleset proof refuses ${problem}`, async () => {
  const f = fixture();
  switch (problem) {
    case 'redacted-actors': delete f.sets[2].bypass_actors; break;
    case 'admin-bypass': f.sets[1].bypass_actors.push({ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }); break;
    case 'wrong-app': f.sets[1].bypass_actors[0].actor_id = 99; break;
    case 'force-bypass': f.sets[2].bypass_actors = f.sets[1].bypass_actors; break;
    case 'inactive': f.sets[1].enforcement = 'evaluate'; break;
    case 'extra-restriction': f.rules.push({ ...f.rules[0]!, type: 'pull_request' }); break;
    case 'fetch-merge': f.sets[1].rules[0].parameters = { update_allows_fetch_and_merge: true }; break;
    case 'missing-delete': f.rules.splice(2, 1); break;
    case 'permission-denied': f.forbid(); break;
    case 'classic-lock': f.setClassic({ lock_branch: { enabled: true } }); break;
  }
  assert.equal(await f.verify(), false);
});
