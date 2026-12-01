import type { HostReadRequest } from '../service-connection-manager.ts';
import type { GithubHostRead } from '../github-host-read.ts';
import { ExternalWorkError } from '../external-work-types.ts';
import type { CloudCommitValue, CloudWorkReceiverAdapter } from './types.ts';
import { CANONICAL_EMPTY_TREE_SHA } from './types.ts';
import { readGithubStateFinalization } from './github-state-proof.ts';
import { readGithubReceiverProtection } from './github-protection-proof.ts';
const isRecord = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value);
const asText = (value: unknown): string | null => typeof value === 'string' ? value : null;
const asCommitSha = (value: unknown): string | null => typeof value === 'string' && /^[a-f0-9]{40}$/i.test(value) ? value.toLowerCase() : null;

/** Narrow read facade shared by explicit installation checks and manual pulls.
 * All authority stays in the original connection/epoch/read-scope callback.
 * It cannot manufacture active writer context or dispatch protocol inputs. */
export function createGithubCloudReadAdapter(repositoryId: string, doRead: (request: Omit<HostReadRequest, 'hostContext'>) => Promise<unknown>): CloudWorkReceiverAdapter {
  const forbidden = (): never => { throw new ExternalWorkError('cloud_receiver_write_forbidden', 403); };
  const cached = new Map<string, Promise<unknown>>();
  const evidence = (request: Omit<GithubHostRead, 'repositoryId'>): Promise<unknown> => {
    const exact = { ...request, repositoryId };
    const immutable = ['commit', 'tree', 'blob', 'file', 'job-logs'].includes(request.method ?? '');
    const key = JSON.stringify(exact);
    if (immutable && cached.has(key)) return cached.get(key)!;
    const value = doRead({ ...exact, tool: 'github_evidence' });
    if (immutable && cached.size < 1000) cached.set(key, value);
    return value;
  };
  return {
    async readRef(ref) {
      let payload: unknown;
      try { payload = await evidence({ method: 'state-ref', ref }); }
      catch (error) { if (error instanceof ExternalWorkError && error.code === 'cloud_evidence_missing') return null; throw error; }
      if (!isRecord(payload) || !isRecord(payload.object) || payload.object.type !== 'commit' || !asCommitSha(payload.object.sha)) throw new ExternalWorkError('cloud_read_shape_invalid', 502);
      return { commitSha: asCommitSha(payload.object.sha)! };
    },
    async readCommit(sha) {
      try { return mapCommit(await evidence({ method: 'commit', sha })); }
      catch (error) { if (error instanceof ExternalWorkError && error.code === 'cloud_evidence_missing') return null; throw error; }
    },
    async readTree(sha) {
      let payload: unknown;
      try { payload = await evidence({ method: 'tree', sha }); }
      catch (error) {
        if (sha === CANONICAL_EMPTY_TREE_SHA && error instanceof ExternalWorkError && error.code === 'cloud_evidence_missing') return [];
        throw error;
      }
      if (!isRecord(payload) || !Array.isArray(payload.tree) || payload.truncated === true) throw new ExternalWorkError('cloud_read_shape_invalid', 502);
      return payload.tree.filter(item => isRecord(item) && item.type === 'blob' && typeof item.path === 'string' && asCommitSha(item.sha)).map(item => ({ path: item.path as string, blobSha: asCommitSha(item.sha)! }));
    },
    async readBlob(sha) {
      let payload: unknown;
      try { payload = await evidence({ method: 'blob', sha }); }
      catch (error) { if (error instanceof ExternalWorkError && error.code === 'cloud_evidence_missing') return null; throw error; }
      if (!isRecord(payload) || payload.encoding !== 'base64' || typeof payload.content !== 'string') throw new ExternalWorkError('cloud_read_shape_invalid', 502);
      return Buffer.from(payload.content, 'base64').toString('utf8');
    },
    checkProtection: config => readGithubReceiverProtection(config, request => evidence(request)),
    readFinalization: input => readGithubStateFinalization({ ...input, read: request => evidence(request) }),
    // readRun cannot infer an active writer from an actor or ACK. This
    // consumer authenticates complete signed job evidence in readFinalization.
    readRun: async () => null,
    createBlob: forbidden, createTree: forbidden, createCommit: forbidden, updateRef: forbidden, createComment: forbidden,
    readIssue: forbidden, readComments: forbidden,
  };
}

function mapCommit(payload: unknown): CloudCommitValue | null {
  if (!isRecord(payload)) return null;
  const sha = asCommitSha(payload.sha);
  if (!sha) return null;
  // get_commit 形状：{ sha, commit:{ message, tree:{ sha } }, parents:[{ sha }] }（官方 REST 语义）。
  const inner = isRecord(payload.commit) ? payload.commit : payload;
  const tree = isRecord(inner.tree) ? inner.tree : isRecord(payload.tree) ? payload.tree : null;
  const treeSha = tree ? asCommitSha(tree.sha) : null;
  const message = asText(inner.message) ?? asText(payload.message) ?? '';
  if (!treeSha) return null;
  if (!Array.isArray(payload.parents)) return null;
  const rawParents = payload.parents;
  const parsed = rawParents.map((item): string | null => typeof item === 'string' ? asCommitSha(item) : isRecord(item) ? asCommitSha(item.sha) : null);
  if (parsed.some(parent => parent === null)) return null;
  const parents = parsed as string[];
  return { sha, treeSha, parents, message };
}
