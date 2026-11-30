import { createHash } from 'node:crypto';
import { cloudStatePath } from '../../src/host/cloud-work-receiver/state-path.ts';
import { FINALIZATION_PREFIX, makeFinalization } from '../../src/host/cloud-work-receiver/finalization.ts';
import type { CloudWorkReceiverConfig, CloudWorkState } from '../../src/host/cloud-work-receiver/types.ts';
import { githubHostReadRoute, type GithubHostRead } from '../../src/host/github-host-read.ts';

/** Synthetic platform facts for reader/Host tests, not an installation or an
 * independent receiver test. Receiver transitions are tested separately. */
export const PLATFORM_WRITER = '9088';
export const PLATFORM_GENESIS = '1'.repeat(40);
export function platformConfig(repository: string, reviewedCodeSha = 'd'.repeat(40)): CloudWorkReceiverConfig {
  return { repository, repositoryId: '123', workflowPath: '.github/workflows/optracall-work-receiver.yml', reviewedCodeSha, trustedWriterIds: [PLATFORM_WRITER], genesisCommit: PLATFORM_GENESIS };
}
const hash = (value: string) => createHash('sha1').update(value).digest('hex');
const raw = (bytes: Buffer) => ({ encoding: 'base64', content: bytes.toString('base64'), size: bytes.length });
export function platformFromState(input: { stateJson: string; tip?: string; config?: CloudWorkReceiverConfig; files?: Record<string, Buffer>; omitSeal?: boolean; runOverride?: Record<string, unknown> }) {
  const current = JSON.parse(input.stateJson) as CloudWorkState;
  const config = input.config ?? platformConfig(current.repository), tip = input.tip ?? 'a'.repeat(40);
  const facts = new Map<string, unknown>(), files = input.files ?? {};
  const put = (request: Omit<GithubHostRead, 'repositoryId'>, payload: unknown) => facts.set(githubHostReadRoute({ repositoryId: config.repository, ...request }).path, payload);
  const emptyTree = hash('empty-tree');
  put({ method: 'commit', sha: PLATFORM_GENESIS }, { sha: PLATFORM_GENESIS, commit: { message: 'installed empty root', tree: { sha: emptyTree } }, parents: [] });
  put({ method: 'tree', sha: emptyTree }, { tree: [], truncated: false });
  let parent = PLATFORM_GENESIS;
  const markers: string[] = [];
  for (let seq = 0; seq <= current.seq; seq++) {
    const state = structuredClone(current);
    state.seq = seq;
    state.events = state.events.filter(item => item.seq <= seq);
    state.receipts = state.receipts.filter(item => item.seq <= seq);
    state.history = state.history.filter(item => item.seq <= seq);
    state.deliveries = state.deliveries.filter(item => state.receipts.some(receipt => receipt.deliveryId === item.deliveryId));
    const receipt = state.receipts.find(item => item.seq === seq);
    const acceptedAt = receipt?.acceptedAt ?? current.lastWriter?.acceptedAt ?? '2026-12-01T08:00:00.000Z';
    const run = { repository: config.repository, runId: '55', eventId: 'issue_comment:1', workflowPath: config.workflowPath, reviewedCodeSha: config.reviewedCodeSha, writerId: current.lastWriter?.writerId ?? PLATFORM_WRITER };
    state.lastWriter = { ...run, parentCommit: parent, acceptedAt };
    const bytes = JSON.stringify(state), blob = hash(`blob:${bytes}`), tree = hash(`tree:${blob}`);
    const commitSha = seq === current.seq ? tip : hash(`commit:${seq}:${bytes}`);
    const message = `optracall-work ${state.work.workId} seq=${seq} request=${receipt?.requestId ?? 'register'}`;
    const commit = { sha: commitSha, treeSha: tree, parents: [parent], message };
    put({ method: 'commit', sha: commitSha }, { sha: commitSha, commit: { message, tree: { sha: tree }, verification: { verified: true, reason: 'valid' } }, parents: [{ sha: parent }], author: { id: Number(PLATFORM_WRITER) }, committer: { id: Number(PLATFORM_WRITER) } });
    put({ method: 'tree', sha: tree }, { tree: [{ path: cloudStatePath(state.issue), type: 'blob', mode: '100644', sha: blob }], truncated: false });
    put({ method: 'blob', sha: blob }, raw(Buffer.from(bytes)));
    markers.push(`${FINALIZATION_PREFIX}${JSON.stringify(makeFinalization({ state, stateBytes: bytes, stateCommit: commit.sha, config, run, finalizedAt: acceptedAt }))}`);
    parent = commitSha;
  }
  put({ method: 'state-ref' }, { ref: 'refs/heads/optracall-work-state', object: { type: 'commit', sha: tip } });
  put({ method: 'branch-rules' }, []);
  put({ method: 'protection' }, { enforce_admins: { enabled: true }, allow_deletions: { enabled: false }, allow_force_pushes: { enabled: false }, restrictions: { users: [{ id: Number(PLATFORM_WRITER) }], apps: [], teams: [] } });
  put({ method: 'run', runId: 55, attempt: 1 }, { id: 55, run_attempt: 1, event: 'issue_comment', path: config.workflowPath, head_sha: 'e'.repeat(40), repository: { id: 123, full_name: config.repository }, actor: { id: 4242 }, ...input.runOverride });
  put({ method: 'jobs', runId: 55, attempt: 1 }, { total_count: 1, jobs: [{ id: 56, run_id: 55, run_attempt: 1, name: 'Receive work protocol comments', head_sha: 'e'.repeat(40), status: 'completed', conclusion: 'failure', started_at: '2020-01-01T00:00:00.000Z', completed_at: '2030-01-01T00:00:00.000Z' }] });
  put({ method: 'job-logs', jobId: 56 }, { text: input.omitSeal ? '' : markers.join('\n') });
  const workflow = Buffer.from('synthetic reviewed workflow bytes');
  put({ method: 'file', sha: config.reviewedCodeSha, path: config.workflowPath }, raw(workflow));
  put({ method: 'file', sha: 'e'.repeat(40), path: config.workflowPath }, raw(workflow));
  return {
    config, facts,
    read(request: GithubHostRead): unknown {
      const route = githubHostReadRoute(request).path;
      if (facts.has(route)) return facts.get(route);
      if (request.method === 'file' && files[request.path!]) return raw(files[request.path!]!);
      throw new Error(`unknown synthetic platform read: ${route}`);
    },
    response(url: string): { value: unknown; format: 'json' | 'text' | 'file' } | null {
      const parsed = new URL(url), route = parsed.pathname + parsed.search;
      if (facts.has(route)) {
        const value = facts.get(route);
        return { value: route.endsWith('/logs') ? (value as { text: string }).text : route.includes('/contents/') ? Buffer.from((value as { content: string }).content, 'base64') : value, format: route.endsWith('/logs') ? 'text' : route.includes('/contents/') ? 'file' : 'json' };
      }
      const prefix = `/repos/${config.repository}/contents/`;
      const file = route.startsWith(prefix) ? files[decodeURIComponent(parsed.pathname.slice(prefix.length))] : undefined;
      return file ? { value: file, format: 'file' } : null;
    },
  };
}
