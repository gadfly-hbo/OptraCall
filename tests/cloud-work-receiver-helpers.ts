/**
 * E12a 隔离测试夹具：内存模拟 Git/Issue/Actions 适配器（cloud-receiver-design §7
 * 「隔离测试使用内存/本地 Git 模拟 REST」）。不是 .test.ts，不进入 node --test glob。
 */
import { createHash } from 'node:crypto';
import { serializeExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import type { ExternalWorkV2Register } from '../src/host/external-work-v2.ts';
import { CloudRefConflictError } from '../src/host/cloud-work-receiver/types.ts';
import type { CloudFinalization } from '../src/host/cloud-work-receiver/finalization.ts';
import type {
  CloudIssueComment,
  CloudIssueView,
  CloudRunIdentity,
  CloudTreeEntry,
  CloudWorkReceiverAdapter,
  CloudWorkReceiverConfig,
  CloudWorkState,
} from '../src/host/cloud-work-receiver/types.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const objectSha = (value: string) => createHash('sha1').update(value, 'utf8').digest('hex');

export const REPOSITORY = 'acme/synthetic';
export const REPOSITORY_ID = '123';
export const GENESIS_COMMIT = '1'.repeat(40);
export const WORKFLOW_PATH = '.github/workflows/optracall-work-receiver.yml';
export const REVIEWED_CODE_SHA = 'c'.repeat(40);
export const WRITER_ID = '9001';
export const PUBLISHER_ID = 5001;
export const WORKER_A = 6001;
export const WORKER_B = 6002;
export const FIXED_COMMIT = 'a'.repeat(40);

export type MemoryHooks = {
  /** 接下来 N 次 updateRef 以冲突（等价 422）失败。 */
  failUpdateRefTimes: number;
  /** ok：正常；throw：不发评论直接失败（提交成功丢 ACK）；create-then-throw：评论已创建但响应丢失。 */
  createCommentMode: 'ok' | 'throw' | 'create-then-throw';
  failFinalization: boolean;
};

export type MemoryCloud = {
  adapter: CloudWorkReceiverAdapter;
  hooks: MemoryHooks;
  refs: Map<string, string>;
  commits: Map<string, { sha: string; treeSha: string; parents: string[]; message: string }>;
  trees: Map<string, CloudTreeEntry[]>;
  blobs: Map<string, string>;
  issue: CloudIssueView;
  comments: CloudIssueComment[];
  runs: Map<string, CloudRunIdentity>;
  updateRefCalls: Array<{ ref: string; sha: string; force: boolean }>;
  createCommentCalls: string[];
  finalizations: Map<string, CloudFinalization>;
  tip(): string | null;
  addComment(input: { body: string; userId?: number; createdAt?: string; status?: CloudIssueComment['status'] }): CloudIssueComment;
  editComment(id: number, body: string): void;
  deleteComment(id: number): void;
  stateAt(commitSha: string | null, issueNumber: number): CloudWorkState | null;
  ackComments(): Array<{ id: number; payload: Record<string, unknown> }>;
};

export function makeRegister(overrides: Partial<ExternalWorkV2Register> = {}): ExternalWorkV2Register {
  const disclosureText = '合成外发摘录 SYNTHETIC_DISCLOSURE';
  return {
    protocol: 'optracall-work/v2',
    action: 'register',
    workId: 'work-1',
    revision: 1,
    projectId: 'project-1',
    taskId: 'task-1',
    repository: REPOSITORY,
    publisherAccountId: String(PUBLISHER_ID),
    allowedGitHubAccounts: [String(PUBLISHER_ID), String(WORKER_A), String(WORKER_B)],
    goal: '合成目标',
    scope: '合成片段',
    forbidden: '合成禁做',
    criteria: '合成验收',
    disclosures: [{ source: { authority: 'synthetic', id: 'doc-1', version: 'v1', hash: sha256('src') }, text: disclosureText, sha256: sha256(disclosureText) }],
    validFrom: '2026-11-30T00:00:00.000Z',
    validUntil: '2026-12-30T00:00:00.000Z',
    resourcePolicy: { maxWorks: 1, windowHours: 24 },
    ...overrides,
  };
}

export function makeIssueBody(register: ExternalWorkV2Register): string {
  return `# [OptraCall 外派工单] 合成\n\n可读授权正文。\n\n${serializeExternalWorkV2Register(register)}\n`;
}

export function makeRun(runId: string, overrides: Partial<CloudRunIdentity> = {}): CloudRunIdentity {
  return { repository: REPOSITORY, runId, eventId: 'issue_comment:1', workflowPath: WORKFLOW_PATH, reviewedCodeSha: REVIEWED_CODE_SHA, writerId: WRITER_ID, ...overrides };
}

const machine = (value: unknown) => `\`\`\`optracall-work/v2\n${JSON.stringify(value)}\n\`\`\``;

export function v2CommentBody(action: string, overrides: Record<string, unknown> = {}): string {
  return machine({ protocol: 'optracall-work/v2', action, workId: 'work-1', revision: 1, requestId: `req-${action}-1`, ...overrides });
}

export function createMemoryCloud(options: {
  register?: ExternalWorkV2Register | null;
  issueBody?: string;
  issueOverrides?: Partial<CloudIssueView>;
  runs?: CloudRunIdentity[];
  stateRef?: string;
} = {}): MemoryCloud {
  const register = options.register === undefined ? makeRegister() : options.register;
  const refs = new Map<string, string>();
  const commits = new Map<string, { sha: string; treeSha: string; parents: string[]; message: string }>();
  const trees = new Map<string, CloudTreeEntry[]>();
  const blobs = new Map<string, string>();
  const comments: CloudIssueComment[] = [];
  const runs = new Map<string, CloudRunIdentity>();
  for (const run of options.runs ?? [makeRun('run-1')]) runs.set(run.runId, run);
  const hooks: MemoryHooks = { failUpdateRefTimes: 0, createCommentMode: 'ok', failFinalization: false };
  const finalizations = new Map<string, CloudFinalization>();
  let nextCommentId = 1000;
  let clock = Date.parse('2026-11-30T10:00:00.000Z');

  const issue: CloudIssueView = {
    number: 7,
    body: options.issueBody ?? (register ? makeIssueBody(register) : '# 非 OptraCall 工单\n'),
    user: { id: PUBLISHER_ID, login: 'publisher-bot' },
    state: 'open',
    isPullRequest: false,
    assigneeIds: [],
    ...options.issueOverrides,
  };

  const stateRef = options.stateRef ?? 'refs/heads/optracall-work-state';
  const emptyTree = objectSha('tree:empty');
  trees.set(emptyTree, []);
  commits.set(GENESIS_COMMIT, { sha: GENESIS_COMMIT, treeSha: emptyTree, parents: [], message: 'maintainer-installed empty runtime root' });
  refs.set(stateRef, GENESIS_COMMIT);

  const createBlob = async (content: string) => {
    const sha = objectSha(`blob:${content}`);
    blobs.set(sha, content);
    return sha;
  };
  const createTree = async (entries: CloudTreeEntry[]) => {
    const canonical = entries.map(entry => `${entry.path}:${entry.blobSha}`).sort().join('\n');
    const sha = objectSha(`tree:${canonical}`);
    trees.set(sha, entries.map(entry => ({ ...entry })));
    return sha;
  };

  const adapter: CloudWorkReceiverAdapter = {
    checkProtection: async () => true,
    async readFinalization(input) { return finalizations.get(input.commit.sha) ?? null; },
    publishFinalization(marker) {
      if (hooks.failFinalization) throw new Error('synthetic finalization output failure');
      finalizations.set(marker.stateCommit, structuredClone(marker));
    },
    async readRef(ref) {
      const sha = refs.get(ref);
      return sha === undefined ? null : { commitSha: sha };
    },
    async readCommit(commitSha) {
      const commit = commits.get(commitSha);
      return commit ? { ...commit, parents: [...commit.parents] } : null;
    },
    async readTree(treeSha) {
      const entries = trees.get(treeSha);
      return entries ? entries.map(entry => ({ ...entry })) : [];
    },
    async readBlob(blobSha) {
      const content = blobs.get(blobSha);
      return content === undefined ? null : content;
    },
    createBlob,
    createTree,
    async createCommit(input) {
      const sha = objectSha(`commit:${input.message}:${input.treeSha}:${input.parents.join(',')}`);
      commits.set(sha, { sha, treeSha: input.treeSha, parents: [...input.parents], message: input.message });
      return sha;
    },
    async updateRef(ref, commitSha, force) {
      cloud.updateRefCalls.push({ ref, sha: commitSha, force });
      if (force) throw new Error(`force=true is forbidden on ${ref}`);
      if (hooks.failUpdateRefTimes > 0) {
        hooks.failUpdateRefTimes -= 1;
        throw new CloudRefConflictError('injected 422');
      }
      const commit = commits.get(commitSha);
      if (!commit) throw new Error('unknown commit');
      const current = refs.get(ref);
      // force=false 语义：新提交必须以当前 tip 为父（初始化 tip 不存在时提交必须无父）。
      if (current !== undefined && !commit.parents.includes(current)) throw new CloudRefConflictError('non-fast-forward');
      if (current === undefined && commit.parents.length !== 0) throw new CloudRefConflictError('ref created behind existing history');
      refs.set(ref, commitSha);
    },
    async readIssue(issueNumber) {
      return issueNumber === issue.number ? { ...issue, user: { ...issue.user }, assigneeIds: [...issue.assigneeIds] } : null;
    },
    async readComments() {
      return comments.map(comment => ({ ...comment, user: { ...comment.user } }));
    },
    async createComment(issueNumber, body) {
      cloud.createCommentCalls.push(body);
      if (hooks.createCommentMode === 'throw') throw new Error('ACK response lost');
      const comment: CloudIssueComment = {
        id: nextCommentId++,
        body,
        user: { id: Number(WRITER_ID), login: 'optracall-receiver[bot]' },
        createdAt: new Date(clock).toISOString(),
        updatedAt: new Date(clock).toISOString(),
        status: 'created',
      };
      comments.push(comment);
      if (hooks.createCommentMode === 'create-then-throw') throw new Error('ACK response lost after create');
      return { id: comment.id, createdAt: comment.createdAt };
    },
    async readRun(runId) {
      const run = runs.get(runId);
      return run ? { ...run } : null;
    },
  };

  const cloud: MemoryCloud = {
    adapter,
    hooks,
    refs,
    commits,
    trees,
    blobs,
    issue,
    comments,
    runs,
    updateRefCalls: [],
    createCommentCalls: [],
    finalizations,
    tip() { return refs.get(stateRef) ?? null; },
    addComment(input) {
      clock += 1000;
      const createdAt = input.createdAt ?? new Date(clock).toISOString();
      const comment: CloudIssueComment = {
        id: nextCommentId++,
        body: input.body,
        user: { id: input.userId ?? WORKER_A, login: `user-${input.userId ?? WORKER_A}` },
        createdAt,
        updatedAt: createdAt,
        status: input.status ?? 'created',
      };
      comments.push(comment);
      return comment;
    },
    editComment(id, body) {
      const comment = comments.find(item => item.id === id);
      if (!comment) throw new Error('comment not found');
      clock += 1000;
      comment.body = body;
      comment.updatedAt = new Date(clock).toISOString();
    },
    deleteComment(id) {
      const comment = comments.find(item => item.id === id);
      if (!comment) throw new Error('comment not found');
      clock += 1000;
      comment.status = 'deleted';
      comment.updatedAt = new Date(clock).toISOString();
    },
    stateAt(commitSha, issueNumber) {
      const sha = commitSha ?? refs.get(stateRef) ?? null;
      if (!sha) return null;
      const commit = commits.get(sha);
      if (!commit) return null;
      const entries = trees.get(commit.treeSha) ?? [];
      const entry = entries.find(item => item.path === `optracall-cloud-work/issue-${issueNumber}.json`);
      if (!entry) return null;
      const content = blobs.get(entry.blobSha);
      return content === undefined ? null : (JSON.parse(content) as CloudWorkState);
    },
    ackComments() {
      const found: Array<{ id: number; payload: Record<string, unknown> }> = [];
      for (const comment of comments) {
        const match = comment.body.match(/```optracall-work\/v2-ack\n([\s\S]*?)\n```/);
        if (match) found.push({ id: comment.id, payload: JSON.parse(match[1]!) as Record<string, unknown> });
      }
      return found;
    },
  };
  return cloud;
}

export function receiverConfig(overrides: Partial<CloudWorkReceiverConfig> = {}): CloudWorkReceiverConfig {
  return {
    repository: REPOSITORY,
    repositoryId: REPOSITORY_ID,
    genesisCommit: GENESIS_COMMIT,
    workflowPath: WORKFLOW_PATH,
    reviewedCodeSha: REVIEWED_CODE_SHA,
    trustedWriterIds: [WRITER_ID],
    ...overrides,
  };
}
