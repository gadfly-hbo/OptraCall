/**
 * E12b：CloudWorkReceiverAdapter 的 GitHub REST 实现（官方 REST，Accept: application/vnd.github+json，
 * X-GitHub-Api-Version 按官方当前文档 2026-03-10）。
 * 依据 spec §6.1、cloud-receiver-design §1/§4/§7、cloud-receiver-research「Git references／
 * GITHUB_TOKEN／保护分支」。
 *
 * 安全合同：
 * - updateRef 的 force 恒为 false：传入 true 直接拒绝且零请求；运行缺 ref 即失败；
 *   只有显式安装接缝可在 PATCH 404 后初始化，正常入口不会启用；
 *   422/409（非快进/ref 已存在）映射 CloudRefConflictError，由 CAS 核心重读重算，绝不 force。
 * - 每个请求有超时（AbortSignal.timeout）并可叠加外部 AbortSignal；响应读取有字节上限，
 *   超限立即取消并失败关闭；分页有界（readComments 最多 maxCommentPages 页）。
 * - 凭据只进 Authorization 头；错误消息只含端点标签与 HTTP 状态，绝不携带令牌、URL、
 *   查询、响应正文或事件内容。
 * - readRun 映射真实 run：runId/event+attempt/workflow 路径/head_sha，writerId 是安装时登记的
 *   稳定 ID（显式配置，或经 GET /user 以当前令牌解析并缓存）；机器人显示名不是身份，
 *   写者证明不可得时返回 null，由 receiver 失败关闭。
 *
 * 本模块不读取 OptraCall 数据根/资产库/Pi，不执行评论内容。
 */
import { ExternalWorkError } from '../external-work-types.ts';
import { CloudRefConflictError } from './types.ts';
import type {
  CloudCommitValue,
  CloudIssueComment,
  CloudIssueView,
  CloudRefValue,
  CloudRunIdentity,
  CloudTreeEntry,
  CloudWorkReceiverAdapter,
} from './types.ts';
import { githubProtectionEvidence } from './protection.ts';
export { githubProtectionEvidence } from './protection.ts';
import { readGithubHostEvidence, type GithubHostRead } from '../github-host-read.ts';
import { cloudReceiverTrustDomain, FINALIZATION_PREFIX, type CloudFinalization } from './finalization.ts';
import { readGithubStateFinalization } from './github-state-proof.ts';
import type { CloudWorkReceiverConfig } from './types.ts';

export const GITHUB_API_VERSION = '2026-03-10';
export const DEFAULT_REST_TIMEOUT_MILLIS = 15_000;
export const DEFAULT_MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
export const DEFAULT_MAX_COMMENT_PAGES = 50;
const COMMENTS_PER_PAGE = 100;
const DEFAULT_BASE_URL = 'https://api.github.com';
const USER_AGENT = 'optracall-cloud-work-receiver';

/** REST 失败错误：只携带端点标签与 HTTP 状态，绝不携带响应正文、URL 查询或凭据。 */
export class GitHubRestError extends Error {
  readonly endpoint: string;
  readonly status: number;
  constructor(endpoint: string, status: number) {
    super(`GitHub REST ${endpoint} 请求失败（HTTP ${status}）。`);
    this.name = 'GitHubRestError';
    this.endpoint = endpoint;
    this.status = status;
  }
}

export type GitHubRestOptions = {
  /** 只在内存中使用；不得写入日志/评论/错误消息。 */
  token: string;
  repository: string;
  baseUrl?: string;
  fetchImpl?: typeof globalThis.fetch;
  timeoutMillis?: number;
  maxResponseBytes?: number;
  maxCommentPages?: number;
  signal?: AbortSignal;
  /** 安装时登记的受信写者稳定 ID（数值字符串）；缺省经 GET /user 以当前令牌解析并缓存，解析失败 readRun 返回 null。 */
  writerId?: string;
  /** Explicit installation only; the production receiver never recreates a missing protected ref. */
  allowInitializeStateRef?: boolean;
  /** Full trusted production domain, distinct from an unauthenticated API field mapper. */
  receiverConfig?: CloudWorkReceiverConfig;
  /** Must synchronously persist the short proof line; production entry uses writeSync. */
  emitFinalization?: (line: string) => void;
};

type RestResponse = { status: number; payload: any; linkHeader: string | null };

function payloadInvalid(endpoint: string): ExternalWorkError {
  void endpoint;
  return new ExternalWorkError('cloud_receiver_rest_payload_invalid', 502);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function createRestClient(options: GitHubRestOptions) {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMillis = options.timeoutMillis ?? DEFAULT_REST_TIMEOUT_MILLIS;
  const maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;

  async function readBodyCapped(response: Response): Promise<string> {
    const reader = response.body?.getReader();
    if (!reader) return '';
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxResponseBytes) {
          await reader.cancel().catch(() => undefined);
          throw new ExternalWorkError('cloud_receiver_response_too_large', 413);
        }
        chunks.push(value);
      }
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
    return Buffer.from(merged).toString('utf8');
  }

  async function request(
    endpoint: string,
    method: 'GET' | 'POST' | 'PATCH',
    urlPath: string,
    body?: unknown,
  ): Promise<RestResponse> {
    const signal = options.signal
      ? AbortSignal.any([AbortSignal.timeout(timeoutMillis), options.signal])
      : AbortSignal.timeout(timeoutMillis);
    const headers: Record<string, string> = {
      accept: 'application/vnd.github+json',
      'x-github-api-version': GITHUB_API_VERSION,
      authorization: `Bearer ${options.token}`,
      'user-agent': USER_AGENT,
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${urlPath}`, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal,
      });
    } catch (error) {
      // 超时/取消/网络错误：统一失败关闭。不回显原始消息（可能携带 URL/凭据上下文）。
      void error;
      throw new ExternalWorkError('cloud_receiver_request_aborted', 504);
    }
    let text: string;
    try {
      text = await readBodyCapped(response);
    } catch (error) {
      if (error instanceof ExternalWorkError && error.code === 'cloud_receiver_response_too_large') throw error;
      throw new ExternalWorkError('cloud_receiver_request_aborted', 504);
    }
    let payload: unknown = null;
    if (text.length > 0) {
      try { payload = JSON.parse(text); } catch { throw payloadInvalid(endpoint); }
    }
    return { status: response.status, payload, linkHeader: response.headers.get('link') };
  }

  return { request, baseUrl };
}

function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}

/** ref 短路径含 `/`（如 heads/optracall-work-state）：逐段编码，保留路径分隔符。 */
function encodeRefPath(shortRef: string): string {
  return shortRef.split('/').map(encodeURIComponent).join('/');
}

function mapRunPayload(payload: unknown, writerId: string, checkedCodeSha?: string): CloudRunIdentity {
  if (!isRecord(payload)) throw payloadInvalid('actions.run.read');
  const repository = isRecord(payload.repository) && typeof payload.repository.full_name === 'string' ? payload.repository.full_name : null;
  const runId = typeof payload.id === 'number' ? payload.id : null;
  const event = typeof payload.event === 'string' ? payload.event : null;
  const attempt = typeof payload.run_attempt === 'number' ? payload.run_attempt : null;
  const workflowPath = typeof payload.path === 'string' ? payload.path : null;
  const headSha = typeof payload.head_sha === 'string' && /^[a-f0-9]{40}$/.test(payload.head_sha) ? payload.head_sha : null;
  if (repository === null || runId === null || event === null || attempt === null || workflowPath === null || headSha === null) {
    throw payloadInvalid('actions.run.read');
  }
  return {
    repository,
    runId: String(runId),
    eventId: `${event}:${attempt}`,
    workflowPath,
    reviewedCodeSha: checkedCodeSha ?? headSha,
    writerId,
  };
}

export function createGitHubRestAdapter(options: GitHubRestOptions): CloudWorkReceiverAdapter {
  if (!options.token || !options.repository) throw new ExternalWorkError('cloud_receiver_rest_config_invalid', 400);
  const { request } = createRestClient(options);
  const repo = `/repos/${options.repository}`;
  const maxCommentPages = options.maxCommentPages ?? DEFAULT_MAX_COMMENT_PAGES;
  const config = options.receiverConfig;
  if (config && (config.repository !== options.repository || !config.repositoryId || !/^\d+$/.test(config.repositoryId) || !config.genesisCommit || !/^[a-f0-9]{40}$/.test(config.genesisCommit))) throw new ExternalWorkError('cloud_receiver_rest_config_invalid', 400);
  const ownFinalizations = new Map<string, CloudFinalization>();
  const createdWriters = new Map<string, { writerId: string; parentCommit: string | null }>();
  const immutableReads = new Map<string, Promise<unknown>>();
  const readEvidence = async (input: GithubHostRead): Promise<unknown> => {
    const immutable = ['commit', 'tree', 'blob', 'file', 'job-logs'].includes(input.method ?? '');
    const key = JSON.stringify(input);
    if (immutable && immutableReads.has(key)) return immutableReads.get(key)!;
    const value = readGithubHostEvidence({ token: options.token, request: input, signal: options.signal, fetchImpl: options.fetchImpl, maxResponseBytes: options.maxResponseBytes });
    if (immutable && immutableReads.size < 1000) immutableReads.set(key, value);
    return value;
  };
  const checkProtection = async (domain: CloudWorkReceiverConfig): Promise<boolean> => {
    try {
      const evidence = githubProtectionEvidence(await readEvidence({ repositoryId: domain.repository, method: 'protection', ref: domain.stateRef }), domain.trustedWriterIds, domain.trustedAppIds);
      return evidence.enforced && !evidence.allowsForcePushes && evidence.restrictsPushToTrustedWriters;
    } catch { return false; }
  };

  let cachedWriterId: string | null = options.writerId ?? null;
  const writerResolved = options.writerId !== undefined;
  async function resolveWriterId(): Promise<string | null> {
    if (writerResolved) return cachedWriterId;
    if (cachedWriterId !== null) return cachedWriterId;
    const res = await request('user.read', 'GET', '/user');
    if (res.status === 200 && isRecord(res.payload) && typeof res.payload.id === 'number') {
      cachedWriterId = String(res.payload.id);
    }
    return cachedWriterId;
  }

  return {
    checkProtection,
    async readFinalization(input) {
      const own = ownFinalizations.get(input.commit.sha);
      if (own && own.configSha256 === cloudReceiverTrustDomain(input.config)) return structuredClone(own);
      return readGithubStateFinalization({ ...input, read: readEvidence });
    },
    ...(config && options.emitFinalization ? { publishFinalization(marker: CloudFinalization): void {
      const created = createdWriters.get(marker.stateCommit);
      if (!created || created.writerId !== marker.writerId || created.parentCommit !== marker.parentCommit || marker.configSha256 !== cloudReceiverTrustDomain(config)) throw new ExternalWorkError('cloud_receiver_finalization_unproven', 503);
      const output = options.emitFinalization!(`${FINALIZATION_PREFIX}${JSON.stringify(marker)}`) as unknown;
      if (output && typeof output === 'object' && 'then' in output) throw new ExternalWorkError('cloud_receiver_finalization_not_synchronous', 503);
      ownFinalizations.set(marker.stateCommit, structuredClone(marker));
    } } : {}),
    async readRef(ref: string): Promise<CloudRefValue | null> {
      const short = ref.startsWith('refs/') ? ref.slice('refs/'.length) : ref;
      const res = await request('git.ref.read', 'GET', `${repo}/git/ref/${encodeRefPath(short)}`);
      if (res.status === 404) return null; // 缺 ref：运行必须停止，由维护者处理安装/撤销
      if (res.status !== 200) throw new GitHubRestError('git.ref.read', res.status);
      const object = isRecord(res.payload) ? res.payload.object : null;
      if (!isRecord(object) || object.type !== 'commit' || typeof object.sha !== 'string') throw payloadInvalid('git.ref.read');
      return { commitSha: object.sha };
    },

    async readCommit(commitSha: string): Promise<CloudCommitValue | null> {
      const res = await request('git.commit.read', 'GET', `${repo}/git/commits/${encodeSegment(commitSha)}`);
      if (res.status === 404) return null;
      if (res.status !== 200) throw new GitHubRestError('git.commit.read', res.status);
      const payload = res.payload;
      if (!isRecord(payload) || typeof payload.sha !== 'string' || typeof payload.message !== 'string'
        || !isRecord(payload.tree) || typeof payload.tree.sha !== 'string' || !Array.isArray(payload.parents)) {
        throw payloadInvalid('git.commit.read');
      }
      const parents = payload.parents
        .map((parent: unknown) => (isRecord(parent) && typeof parent.sha === 'string' ? parent.sha : null))
        .filter((sha: string | null): sha is string => sha !== null);
      return { sha: payload.sha, treeSha: payload.tree.sha, parents, message: payload.message };
    },

    async readTree(treeSha: string): Promise<CloudTreeEntry[]> {
      const res = await request('git.tree.read', 'GET', `${repo}/git/trees/${encodeSegment(treeSha)}?recursive=1`);
      // 刚读到的提交其 tree 必须存在；404 视为状态损坏，失败关闭而不是当作空树。
      if (res.status !== 200) throw res.status === 404 ? payloadInvalid('git.tree.read') : new GitHubRestError('git.tree.read', res.status);
      const payload = res.payload;
      if (!isRecord(payload) || !Array.isArray(payload.tree)) throw payloadInvalid('git.tree.read');
      if (payload.truncated === true) throw payloadInvalid('git.tree.read'); // 截断树不得当作完整状态
      const entries: CloudTreeEntry[] = [];
      for (const item of payload.tree) {
        if (!isRecord(item) || item.type !== 'blob' || typeof item.path !== 'string' || typeof item.sha !== 'string') continue;
        entries.push({ path: item.path, blobSha: item.sha });
      }
      return entries;
    },

    async readBlob(blobSha: string): Promise<string | null> {
      const res = await request('git.blob.read', 'GET', `${repo}/git/blobs/${encodeSegment(blobSha)}`);
      if (res.status === 404) return null;
      if (res.status !== 200) throw new GitHubRestError('git.blob.read', res.status);
      const payload = res.payload;
      if (!isRecord(payload) || payload.encoding !== 'base64' || typeof payload.content !== 'string') throw payloadInvalid('git.blob.read');
      return Buffer.from(payload.content, 'base64').toString('utf8');
    },

    async createBlob(content: string): Promise<string> {
      const res = await request('git.blob.create', 'POST', `${repo}/git/blobs`, { content, encoding: 'utf-8' });
      if (res.status !== 201) throw new GitHubRestError('git.blob.create', res.status);
      if (!isRecord(res.payload) || typeof res.payload.sha !== 'string') throw payloadInvalid('git.blob.create');
      return res.payload.sha;
    },

    async createTree(entries: CloudTreeEntry[]): Promise<string> {
      // CAS 核心传全量条目：不携带 base_tree，避免增量语义造成静默丢失。
      const res = await request('git.tree.create', 'POST', `${repo}/git/trees`, {
        tree: entries.map(entry => ({ path: entry.path, mode: '100644', type: 'blob', sha: entry.blobSha })),
      });
      if (res.status !== 201) throw new GitHubRestError('git.tree.create', res.status);
      if (!isRecord(res.payload) || typeof res.payload.sha !== 'string') throw payloadInvalid('git.tree.create');
      return res.payload.sha;
    },

    async createCommit(input: { message: string; treeSha: string; parents: string[] }): Promise<string> {
      const res = await request('git.commit.create', 'POST', `${repo}/git/commits`, {
        message: input.message,
        tree: input.treeSha,
        parents: input.parents,
      });
      if (res.status !== 201) throw new GitHubRestError('git.commit.create', res.status);
      if (!isRecord(res.payload) || typeof res.payload.sha !== 'string') throw payloadInvalid('git.commit.create');
      if (config) {
        const actual = await readEvidence({ repositoryId: options.repository, method: 'commit', sha: res.payload.sha });
        const expected = options.writerId ?? config.trustedWriterIds[0];
        if (!isRecord(actual) || actual.sha !== res.payload.sha || !isRecord(actual.commit) || !isRecord(actual.commit.verification) || actual.commit.verification.verified !== true || actual.commit.verification.reason !== 'valid'
          || !isRecord(actual.committer) || !Number.isSafeInteger(actual.committer.id) || Number(actual.committer.id) < 1 || String(actual.committer.id) !== expected || !config.trustedWriterIds.includes(String(actual.committer.id))
          || !isRecord(actual.commit.tree) || actual.commit.tree.sha !== input.treeSha || actual.commit.message !== input.message || !Array.isArray(actual.parents)
          || actual.parents.length !== input.parents.length || actual.parents.some((parent: unknown, index: number) => !isRecord(parent) || parent.sha !== input.parents[index])) throw new ExternalWorkError('cloud_receiver_created_commit_unproven', 503);
        createdWriters.set(res.payload.sha, { writerId: String(actual.committer.id), parentCommit: input.parents[0] ?? null });
      }
      return res.payload.sha;
    },

    async updateRef(ref: string, commitSha: string, force: boolean): Promise<void> {
      // 绝不 force：条件更新是本适配器的硬合同（cloud-receiver-research「Git references」）。
      if (force !== false) throw new ExternalWorkError('cloud_receiver_force_forbidden', 400);
      const short = ref.startsWith('refs/') ? ref.slice('refs/'.length) : ref;
      const res = await request('git.ref.update', 'PATCH', `${repo}/git/refs/${encodeRefPath(short)}`, { sha: commitSha, force: false });
      if (res.status === 404) {
        if (options.allowInitializeStateRef !== true) throw new GitHubRestError('git.ref.update', 404);
        // 404 → 初始化创建（0-parent 提交由 CAS 核心构造）；创建竞争（422/409）同样是 CAS 冲突。
        const created = await request('git.ref.create', 'POST', `${repo}/git/refs`, { ref, sha: commitSha });
        if (created.status === 422 || created.status === 409) throw new CloudRefConflictError(`ref create rejected (${created.status})`);
        if (created.status !== 201) throw new GitHubRestError('git.ref.create', created.status);
        return;
      }
      if (res.status === 422 || res.status === 409) throw new CloudRefConflictError(`ref update rejected (${res.status})`);
      if (res.status !== 200) throw new GitHubRestError('git.ref.update', res.status);
    },

    async readIssue(issueNumber: number): Promise<CloudIssueView | null> {
      const res = await request('issue.read', 'GET', `${repo}/issues/${issueNumber}`);
      if (res.status === 404) return null;
      if (res.status !== 200) throw new GitHubRestError('issue.read', res.status);
      const payload = res.payload;
      if (!isRecord(payload) || typeof payload.number !== 'number' || !isRecord(payload.user) || typeof payload.user.id !== 'number') {
        throw payloadInvalid('issue.read');
      }
      const assignees = Array.isArray(payload.assignees) ? payload.assignees : [];
      return {
        number: payload.number,
        body: typeof payload.body === 'string' ? payload.body : '',
        user: { id: payload.user.id, login: typeof payload.user.login === 'string' ? payload.user.login : '' },
        state: payload.state === 'closed' ? 'closed' : 'open',
        isPullRequest: payload.pull_request !== undefined && payload.pull_request !== null,
        assigneeIds: assignees
          .map((assignee: unknown) => (isRecord(assignee) && typeof assignee.id === 'number' ? assignee.id : null))
          .filter((id: number | null): id is number => id !== null),
      };
    },

    async readComments(issueNumber: number): Promise<CloudIssueComment[]> {
      const comments: CloudIssueComment[] = [];
      let nextQuery = `?per_page=${COMMENTS_PER_PAGE}&page=1`;
      for (let page = 0; page < maxCommentPages; page += 1) {
        const res = await request('issue.comments.read', 'GET', `${repo}/issues/${issueNumber}/comments${nextQuery}`);
        if (res.status !== 200) throw new GitHubRestError('issue.comments.read', res.status);
        if (!Array.isArray(res.payload)) throw payloadInvalid('issue.comments.read');
        for (const item of res.payload) {
          if (!isRecord(item) || typeof item.id !== 'number' || !isRecord(item.user) || typeof item.user.id !== 'number'
            || typeof item.created_at !== 'string' || typeof item.updated_at !== 'string') {
            throw payloadInvalid('issue.comments.read');
          }
          comments.push({
            id: item.id,
            body: typeof item.body === 'string' ? item.body : '',
            user: { id: item.user.id, login: typeof item.user.login === 'string' ? item.user.login : '' },
            createdAt: item.created_at,
            updatedAt: item.updated_at,
            // REST 列表看不到已删除评论（deleted 由事件 envelope 处理）；编辑过的历史评论按 edited 只留痕。
            status: item.updated_at > item.created_at ? 'edited' : 'created',
          });
        }
        // 分页有界：Link rel="next" 且未达页数上限才继续。
        const nextPage = extractNextPageQuery(res.linkHeader);
        if (nextPage === null) break;
        nextQuery = nextPage;
      }
      return comments.sort((a, b) => a.id - b.id);
    },

    async createComment(issueNumber: number, body: string): Promise<{ id: number; createdAt: string }> {
      const res = await request('issue.comment.create', 'POST', `${repo}/issues/${issueNumber}/comments`, { body });
      if (res.status !== 201) throw new GitHubRestError('issue.comment.create', res.status);
      const payload = res.payload;
      if (!isRecord(payload) || typeof payload.id !== 'number' || typeof payload.created_at !== 'string') throw payloadInvalid('issue.comment.create');
      return { id: payload.id, createdAt: payload.created_at };
    },

    async readRun(runId: string): Promise<CloudRunIdentity | null> {
      const res = await request('actions.run.read', 'GET', `${repo}/actions/runs/${encodeSegment(runId)}`);
      if (res.status === 404) return null; // run 不可读：证明不可得，由 receiver 失败关闭
      if (res.status !== 200) throw new GitHubRestError('actions.run.read', res.status);
      if (config) {
        const payload = res.payload;
        if (!isRecord(payload) || !isRecord(payload.repository) || String(payload.repository.id) !== config.repositoryId || typeof payload.repository.full_name !== 'string' || payload.repository.full_name.toLowerCase() !== config.repository.toLowerCase() || payload.path !== config.workflowPath || typeof payload.head_sha !== 'string' || !/^[a-f0-9]{40}$/.test(payload.head_sha)) return null;
        const source = await readEvidence({ repositoryId: config.repository, method: 'file', sha: payload.head_sha, path: config.workflowPath });
        const reviewed = await readEvidence({ repositoryId: config.repository, method: 'file', sha: config.reviewedCodeSha, path: config.workflowPath });
        if (!isRecord(source) || !isRecord(reviewed) || source.encoding !== 'base64' || reviewed.encoding !== 'base64' || typeof source.content !== 'string' || typeof reviewed.content !== 'string') return null;
        const sourceBytes = Buffer.from(source.content, 'base64'), reviewedBytes = Buffer.from(reviewed.content, 'base64');
        if (sourceBytes.length === 0 || sourceBytes.length > 256 * 1024 || !sourceBytes.equals(reviewedBytes)) return null;
        const expected = options.writerId ?? config.trustedWriterIds[0];
        if (!expected || !config.trustedWriterIds.includes(expected)) return null;
        // Installation tokens need not support /user. This is an expected writer;
        // its actual signed numeric identity is checked before each ref PATCH.
        return mapRunPayload(payload, expected, config.reviewedCodeSha);
      }
      const writerId = await resolveWriterId();
      if (writerId === null) return null; // 写者稳定 ID 不可证明：不以机器人显示名代替
      return mapRunPayload(res.payload, writerId);
    },
  };
}

/** 从 Link 头解析 rel="next" 的页码；只取页码重建本端点查询，不跟随任意 URL。 */
function extractNextPageQuery(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  const match = linkHeader.match(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="next"/);
  if (!match) return null;
  return `?per_page=${COMMENTS_PER_PAGE}&page=${match[1]}`;
}
