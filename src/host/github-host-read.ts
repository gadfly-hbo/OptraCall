import { ServiceConnectionError } from './service-connection-types.ts';

/** Official GitHub MCP MinimalCommit omits tree/parents/signature. These narrow,
 * Host-only REST reads reuse the original connection's credentials and epoch.
 * No caller can supply a URL, headers, token, write method or search language. */
export type GithubHostRead = {
  repositoryId: string;
  method?: string;
  sha?: string;
  ref?: string;
  path?: string;
  runId?: number;
  attempt?: number;
  jobId?: number;
  rulesetId?: number;
  page?: number;
};
export function githubHostReadRoute(request: GithubHostRead): { path: string; format: 'json' | 'text' | 'file' } {
  const invalid = (): never => { throw new ServiceConnectionError('invalid_service_operation'); };
  if (!/^[a-z0-9][a-z0-9_.-]*\/[a-z0-9_.-]+$/i.test(request.repositoryId)) return invalid();
  const repo = `/repos/${request.repositoryId.toLowerCase()}`;
  const sha = (): string => typeof request.sha === 'string' && /^[a-f0-9]{40}$/i.test(request.sha) ? request.sha.toLowerCase() : invalid();
  const positive = (value: unknown): number => Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : invalid();
  const ref = request.ref ?? 'refs/heads/optracall-work-state';
  if (!/^refs\/heads\/[a-z0-9_.\/-]{1,200}$/i.test(ref) || ref.split('/').some(part => !part || part === '.' || part === '..')) return invalid();
  const stateBranch = ref.slice('refs/heads/'.length).split('/').map(encodeURIComponent).join('/');
  const page = request.page === undefined ? 1 : positive(request.page);
  if (page > 100) return invalid();
  switch (request.method) {
    case 'commit': return { path: `${repo}/commits/${sha()}`, format: 'json' };
    case 'tree': return { path: `${repo}/git/trees/${sha()}?recursive=1`, format: 'json' };
    case 'blob': return { path: `${repo}/git/blobs/${sha()}`, format: 'json' };
    case 'state-ref': return { path: `${repo}/git/ref/heads/${stateBranch}`, format: 'json' };
    case 'protection': return { path: `${repo}/branches/${encodeURIComponent(ref.slice('refs/heads/'.length))}/protection`, format: 'json' };
    case 'branch-rules': return { path: `${repo}/rules/branches/${encodeURIComponent(ref.slice('refs/heads/'.length))}`, format: 'json' };
    case 'ruleset': return { path: `${repo}/rulesets/${positive(request.rulesetId)}`, format: 'json' };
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

/** Shared bounded transport, used by the existing connector and by the trusted
 * Actions entry. It owns no credentials, connection registry or Agent runtime. */
export async function readGithubHostEvidence(options: {
  token: string; request: GithubHostRead; signal?: AbortSignal;
  fetchImpl?: typeof fetch; maxResponseBytes?: number; assertCurrent?(): void;
}): Promise<unknown> {
  const route = githubHostReadRoute(options.request), token = options.token;
  const signal = AbortSignal.any([...(options.signal ? [options.signal] : []), AbortSignal.timeout(30_000)]);
  options.assertCurrent?.(); signal.throwIfAborted();
  try {
    const response = await (options.fetchImpl ?? fetch)(`https://api.github.com${route.path}`, { method: 'GET', headers: { Authorization: `Bearer ${token}`, Accept: route.format === 'file' ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'OptraCall' }, redirect: 'manual', signal });
    let body = response;
    if (route.format === 'text' && response.status === 302) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) throw new ServiceConnectionError('service_request_failed');
      const url = new URL(location);
      if (url.protocol !== 'https:' || url.username || url.password || url.port || !(url.hostname.endsWith('.blob.core.windows.net') || url.hostname.endsWith('.actions.githubusercontent.com') || url.hostname === 'github.com')) throw new ServiceConnectionError('service_request_failed');
      options.assertCurrent?.();
      // The short-lived GitHub URL carries its own read authority. Never forward OAuth.
      body = await (options.fetchImpl ?? fetch)(url, { method: 'GET', redirect: 'error', signal });
    }
    if (!body.ok) { await body.body?.cancel(); throw new ServiceConnectionError(body.status === 403 ? 'service_scope_missing' : body.status === 401 ? 'service_oauth_expired' : body.status === 404 ? 'service_evidence_missing' : 'service_request_failed'); }
    const reader = body.body?.getReader(), chunks: Uint8Array[] = [];
    let bytes = 0;
    const limit = route.format === 'file' ? 20 * 1024 * 1024 : options.maxResponseBytes ?? 4 * 1024 * 1024;
    try {
      while (reader) {
        options.assertCurrent?.(); const part = await reader.read(); if (part.done) break;
        bytes += part.value.byteLength;
        if (bytes > limit) throw new ServiceConnectionError('service_response_too_large');
        chunks.push(part.value);
      }
    } catch (error) { await reader?.cancel().catch(() => {}); throw error; }
    options.assertCurrent?.();
    const content = Buffer.concat(chunks);
    if (route.format === 'file') return { encoding: 'base64', content: content.toString('base64'), size: content.length };
    if (route.format === 'text') return { text: content.toString('utf8') };
    try { return JSON.parse(content.toString('utf8')); } catch { throw new ServiceConnectionError('service_evidence_invalid'); }
  } catch (error) {
    if (error instanceof ServiceConnectionError) throw error;
    throw new ServiceConnectionError('service_request_failed');
  }
}
