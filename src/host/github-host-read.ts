import { ServiceConnectionError } from './service-connection-types.ts';

/** Official GitHub MCP MinimalCommit omits tree/parents/signature. These narrow,
 * Host-only REST reads reuse the original connection's credentials and epoch.
 * No caller can supply a URL, headers, token, write method or search language. */
export type GithubHostRead = {
  repositoryId: string;
  method?: string;
  sha?: string;
  path?: string;
  runId?: number;
  attempt?: number;
  jobId?: number;
  page?: number;
};
export function githubHostReadRoute(request: GithubHostRead): { path: string; format: 'json' | 'text' | 'file' } {
  const invalid = (): never => { throw new ServiceConnectionError('invalid_service_operation'); };
  if (!/^[a-z0-9][a-z0-9_.-]*\/[a-z0-9_.-]+$/i.test(request.repositoryId)) return invalid();
  const repo = `/repos/${request.repositoryId.toLowerCase()}`;
  const sha = (): string => typeof request.sha === 'string' && /^[a-f0-9]{40}$/i.test(request.sha) ? request.sha.toLowerCase() : invalid();
  const positive = (value: unknown): number => Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : invalid();
  const stateBranch = 'optracall-work-state';
  const page = request.page === undefined ? 1 : positive(request.page);
  if (page > 100) return invalid();
  switch (request.method) {
    case 'commit': return { path: `${repo}/commits/${sha()}`, format: 'json' };
    case 'tree': return { path: `${repo}/git/trees/${sha()}?recursive=1`, format: 'json' };
    case 'blob': return { path: `${repo}/git/blobs/${sha()}`, format: 'json' };
    case 'state-ref': return { path: `${repo}/git/ref/heads/${stateBranch}`, format: 'json' };
    case 'protection': return { path: `${repo}/branches/${stateBranch}/protection`, format: 'json' };
    case 'run': return { path: `${repo}/actions/runs/${positive(request.runId)}${request.attempt === undefined ? '' : `/attempts/${positive(request.attempt)}`}`, format: 'json' };
    case 'jobs': return { path: `${repo}/actions/runs/${positive(request.runId)}/attempts/${positive(request.attempt)}/jobs?per_page=100&page=${page}`, format: 'json' };
    case 'job-logs': return { path: `${repo}/actions/jobs/${positive(request.jobId)}/logs`, format: 'text' };
    case 'file': {
      const path = request.path;
      if (typeof path !== 'string' || path.length > 300 || path.startsWith('/') || path.includes('\\') || path.includes(':') || path.split('/').some(part => !part || part === '.' || part === '..')) return invalid();
      return { path: `${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${sha()}`, format: 'file' };
    }
    default: return invalid();
  }
}
