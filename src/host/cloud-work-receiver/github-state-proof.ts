import type { GithubHostRead } from '../github-host-read.ts';
import { cloudReceiverTrustDomain, finalizationMatches, finalizationsFromLog, type CloudFinalization } from './finalization.ts';
import { githubProtectionEvidence } from './protection.ts';
import type { CloudCommitValue, CloudWorkReceiverConfig, CloudWorkState } from './types.ts';

export type GithubEvidenceRead = (request: GithubHostRead) => Promise<unknown>;
const record = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value);
const numeric = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;
const date = (value: unknown): number => typeof value === 'string' ? Date.parse(value) : Number.NaN;
const sha = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
function fileBytes(value: unknown): Buffer | null {
  if (!record(value) || value.encoding !== 'base64' || typeof value.content !== 'string') return null;
  const bytes = Buffer.from(value.content, 'base64');
  return bytes.length > 0 && bytes.length <= 256 * 1024 ? bytes : null;
}

/** GitHub platform facts, not self-reported JSON fields, bind the exact signed
 * commit to one reviewed receiver job/attempt and its post-CAS marker. A failed
 * job can prove an earlier durable transaction; missing logs never prove it. */
export async function readGithubStateFinalization(input: {
  config: CloudWorkReceiverConfig; commit: CloudCommitValue; state: CloudWorkState; stateBytes: string; read: GithubEvidenceRead;
}): Promise<CloudFinalization | null> {
  const { config, commit, state, stateBytes, read } = input, writer = state.lastWriter;
  if (!writer || state.repository !== config.repository || writer.workflowPath !== config.workflowPath || writer.reviewedCodeSha !== config.reviewedCodeSha || !config.trustedWriterIds.includes(writer.writerId)) return null;
  const runId = Number(writer.runId), event = writer.eventId.match(/^(issue_comment|workflow_dispatch):(\d+)$/), attempt = event ? Number(event[2]) : NaN;
  if (!numeric(runId) || !numeric(attempt) || !sha(commit.sha)) return null;
  const request = (value: Omit<GithubHostRead, 'repositoryId'>) => read({ repositoryId: config.repository, ...value });
  try {
    const actual = await request({ method: 'commit', sha: commit.sha });
    if (!record(actual) || actual.sha !== commit.sha || !record(actual.commit) || !record(actual.commit.verification) || actual.commit.verification.verified !== true
      || actual.commit.verification.reason !== 'valid' || !record(actual.committer) || !numeric(actual.committer.id) || String(actual.committer.id) !== writer.writerId
      || !record(actual.commit.tree) || actual.commit.tree.sha !== commit.treeSha || actual.commit.message !== commit.message
      || !Array.isArray(actual.parents) || actual.parents.length !== commit.parents.length || actual.parents.length !== (writer.parentCommit ? 1 : 0)
      || actual.parents.some((parent: unknown, index: number) => !record(parent) || parent.sha !== commit.parents[index])
      || (commit.parents[0] ?? null) !== writer.parentCommit) return null;

    const protection = githubProtectionEvidence(await request({ method: 'protection', ref: config.stateRef }), config.trustedWriterIds, config.trustedAppIds);
    if (!protection.enforced || protection.allowsForcePushes || !protection.restrictsPushToTrustedWriters) return null;
    const run = await request({ method: 'run', runId, attempt });
    if (!record(run) || run.id !== runId || run.run_attempt !== attempt || run.event !== event![1] || run.path !== config.workflowPath
      || !record(run.repository) || typeof run.repository.full_name !== 'string' || run.repository.full_name.toLowerCase() !== config.repository.toLowerCase() || !numeric(run.repository.id) || String(run.repository.id) !== config.repositoryId || !sha(run.head_sha)) return null;

    // The workflow source W may advance with main. Its complete bytes must
    // still equal the reviewed workflow at C, which checks out exactly C.
    const reviewed = fileBytes(await request({ method: 'file', sha: config.reviewedCodeSha, path: config.workflowPath }));
    const source = fileBytes(await request({ method: 'file', sha: run.head_sha, path: config.workflowPath }));
    if (!reviewed || !source || !reviewed.equals(source)) return null;

    const jobs: Record<string, any>[] = [];
    let seen = 0, complete = false;
    for (let page = 1; page <= 5; page++) {
      const response = await request({ method: 'jobs', runId, attempt, page });
      if (!record(response) || !Array.isArray(response.jobs) || response.jobs.length > 100 || !Number.isSafeInteger(response.total_count) || response.total_count < 0 || response.total_count > 500) return null;
      for (const job of response.jobs) if (record(job)) jobs.push(job);
      seen += response.jobs.length;
      if (seen === response.total_count) { complete = true; break; }
      if (response.jobs.length < 100 || seen > response.total_count) return null;
    }
    if (!complete) return null;
    const candidates = jobs.filter(job => job.name === 'Receive work protocol comments' && job.run_id === runId && job.run_attempt === attempt && job.head_sha === run.head_sha);
    if (candidates.length !== 1) return null;
    const job = candidates[0]!;
    if (!numeric(job.id) || job.status !== 'completed' || !Number.isFinite(date(job.started_at)) || !Number.isFinite(date(job.completed_at))) return null;
    const logs = await request({ method: 'job-logs', jobId: job.id });
    if (!record(logs) || typeof logs.text !== 'string') return null;
    const markers = finalizationsFromLog(logs.text).filter(marker => marker.stateCommit === commit.sha);
    if (markers.length !== 1) return null;
    const marker = markers[0]!;
    if (!finalizationMatches(marker, commit.sha, stateBytes, state) || marker.attempt !== attempt || marker.stateRef !== (config.stateRef ?? 'refs/heads/optracall-work-state') || marker.genesisCommit !== config.genesisCommit || marker.repositoryId !== config.repositoryId || marker.configSha256 !== cloudReceiverTrustDomain(config)
      || date(marker.finalizedAt) < date(job.started_at) || date(marker.finalizedAt) > date(job.completed_at)) return null;
    return marker;
  } catch { return null; }
}
