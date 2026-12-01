/**
 * E12b GitHub REST 适配器（spec §6.1、cloud-receiver-design §1/§4/§7、cloud-receiver-research
 * 「Git references／GITHUB_TOKEN／保护分支」）。全部用 fake fetch，不访问真实 GitHub。
 * 覆盖：官方 Accept/X-GitHub-Api-Version(2026-03-10)/Authorization 头与 URL 参数；
 * updateRef force=true 拒绝且零请求、force 恒 false、404→初始化创建、422/409→CloudRefConflictError；
 * 分页有界、AbortSignal/超时取消、响应字节上限；凭据与响应正文不进错误消息；
 * readRun 映射真实 run/event/workflow/headSHA/受信 writerId（显示名不是身份）；
 * 与 E12a 核心集成：经 REST 桥完成 register+claim，422 冲突重读重算，不可读 run 失败关闭零写入。
 */
import test from 'node:test';
import { GENESIS_COMMIT } from './cloud-work-receiver-helpers.ts';
import assert from 'node:assert/strict';
import {
  createGitHubRestAdapter, GitHubRestError, GITHUB_API_VERSION, githubProtectionEvidence,
} from '../src/host/cloud-work-receiver/github-rest.ts';
import { CloudRefConflictError } from '../src/host/cloud-work-receiver/types.ts';
import type { CloudRunIdentity } from '../src/host/cloud-work-receiver/types.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import { CloudWorkReceiver } from '../src/host/cloud-work-receiver/receiver.ts';
import { assessCloudReceiverReadiness } from '../src/host/cloud-work-receiver/readiness.ts';
import {
  createMemoryCloud, makeRun, receiverConfig, v2CommentBody,
  REPOSITORY, REVIEWED_CODE_SHA, WORKER_A, WORKFLOW_PATH, WRITER_ID,
} from './cloud-work-receiver-helpers.ts';
import type { MemoryCloud } from './cloud-work-receiver-helpers.ts';

const TOKEN = 'ghs_secret_do_not_log_123';
const BASE = 'https://api.github.com';
const CANONICAL_EMPTY_TREE_SHA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

test('PM: real protection shapes prove exact users/apps and enabled flags; team or admin bypass fails closed', () => {
  const protectedBranch = { enforce_admins: { enabled: true }, allow_deletions: { enabled: false }, allow_force_pushes: { enabled: false }, restrictions: { users: [{ id: 77 }], teams: [], apps: [] } };
  assert.deepEqual(githubProtectionEvidence(protectedBranch, ['77']), { enforced: true, allowsForcePushes: false, restrictsPushToTrustedWriters: true });
  assert.equal(githubProtectionEvidence({ ...protectedBranch, allow_force_pushes: { enabled: true } }, ['77']).allowsForcePushes, true);
  assert.equal(githubProtectionEvidence({ ...protectedBranch, enforce_admins: { enabled: false } }, ['77']).enforced, false);
  assert.equal(githubProtectionEvidence({ ...protectedBranch, lock_branch: { enabled: true } }, ['77']).enforced, false, 'a read-only ref cannot be reported ready for CAS writes');
  assert.equal(githubProtectionEvidence({ ...protectedBranch, restrictions: { users: [{ id: 999 }], teams: [], apps: [] } }, ['77']).restrictsPushToTrustedWriters, false);
  assert.equal(githubProtectionEvidence({ ...protectedBranch, restrictions: { users: [], teams: [], apps: [{ id: 123 }] } }, ['77']).restrictsPushToTrustedWriters, false);
  assert.equal(githubProtectionEvidence({ ...protectedBranch, restrictions: { users: [], teams: [], apps: [{ id: 123 }] } }, ['77'], ['123']).restrictsPushToTrustedWriters, true);
  assert.equal(githubProtectionEvidence({ ...protectedBranch, restrictions: { users: [{ id: 77 }], teams: [{ id: 88 }], apps: [] } }, ['77']).restrictsPushToTrustedWriters, false);
  assert.equal(githubProtectionEvidence({ restrictions: {} }, ['77']).restrictsPushToTrustedWriters, false);
});

type FetchCall = { method: string; url: string; headers: Record<string, string>; body?: any; signal?: AbortSignal };

function jsonResponse(status: number, payload: unknown, headers: Record<string, string> = {}): Response {
  return new Response(status === 204 ? null : JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

/** 按 (method, pathname) 脚本化响应；记录全部请求。 */
function scriptedFetch(routes: (call: FetchCall) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  const fetchImpl = async (input: any, init?: RequestInit): Promise<Response> => {
    const url = String(input instanceof URL ? input.toString() : (typeof input === 'string' ? input : input.url));
    const headers: Record<string, string> = {};
    const rawHeaders = init?.headers as Record<string, string> | undefined;
    for (const [key, value] of Object.entries(rawHeaders ?? {})) headers[key.toLowerCase()] = String(value);
    const call: FetchCall = {
      method: (init?.method ?? 'GET').toUpperCase(),
      url,
      headers,
      ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }),
      ...(init?.signal ? { signal: init.signal } : {}),
    };
    calls.push(call);
    return routes(call);
  };
  return { fetchImpl: fetchImpl as unknown as typeof globalThis.fetch, calls };
}

function makeAdapter(options: Partial<Parameters<typeof createGitHubRestAdapter>[0]> = {}, routes: (call: FetchCall) => Response | Promise<Response> = () => jsonResponse(404, { message: 'Not Found' })) {
  const scripted = scriptedFetch(routes);
  const adapter = createGitHubRestAdapter({ token: TOKEN, repository: REPOSITORY, fetchImpl: scripted.fetchImpl, ...options });
  return { adapter, calls: scripted.calls };
}

test('请求使用官方 REST 头：Accept、X-GitHub-Api-Version=2026-03-10、Bearer 令牌、User-Agent', async () => {
  const { adapter, calls } = makeAdapter({}, () => jsonResponse(200, { ref: 'refs/heads/optracall-work-state', object: { type: 'commit', sha: 'a'.repeat(40) } }));
  const ref = await adapter.readRef('refs/heads/optracall-work-state');
  assert.deepEqual(ref, { commitSha: 'a'.repeat(40) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${BASE}/repos/${REPOSITORY}/git/ref/heads/optracall-work-state`);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.accept, 'application/vnd.github+json');
  assert.equal(calls[0].headers['x-github-api-version'], GITHUB_API_VERSION);
  assert.equal(GITHUB_API_VERSION, '2026-03-10');
  assert.equal(calls[0].headers.authorization, `Bearer ${TOKEN}`);
  assert.ok(calls[0].headers['user-agent'], 'GitHub REST 要求 User-Agent');
});

test('凭据脱敏：HTTP 失败错误不携带令牌、URL 查询或响应正文', async () => {
  const { adapter } = makeAdapter({}, (call) => jsonResponse(401, {
    message: `token echo ${TOKEN} from ${call.url}`,
    documentation_url: 'https://docs.github.com/rest',
  }));
  const error = await adapter.readCommit('b'.repeat(40)).then(() => null, (e: unknown) => e);
  assert.ok(error, '401 必须失败关闭');
  const text = `${(error as Error).name} ${(error as Error).message} ${JSON.stringify(Object.keys(error as object))}`;
  assert.ok(!text.includes(TOKEN), '错误不得包含令牌');
  assert.ok(!text.includes('token echo'), '错误不得回显响应正文');
  assert.ok(error instanceof GitHubRestError);
  assert.equal((error as GitHubRestError).status, 401);
});

test('updateRef：force=true 直接拒绝且零请求；PATCH 恒 force:false；422/409→CloudRefConflictError', async () => {
  const forced = makeAdapter();
  await assert.rejects(forced.adapter.updateRef('refs/heads/optracall-work-state', 'a'.repeat(40), true),
    (error: unknown) => error instanceof ExternalWorkError && (error as ExternalWorkError).code === 'cloud_receiver_force_forbidden');
  assert.equal(forced.calls.length, 0, 'force=true 不得发出任何请求');

  const ok = makeAdapter({}, (call) => {
    if (call.method === 'PATCH') return jsonResponse(200, { ref: 'refs/heads/optracall-work-state', object: { type: 'commit', sha: call.body.sha } });
    return jsonResponse(404, { message: 'Not Found' });
  });
  await ok.adapter.updateRef('refs/heads/optracall-work-state', 'a'.repeat(40), false);
  const patch = ok.calls.find(c => c.method === 'PATCH')!;
  assert.equal(patch.url, `${BASE}/repos/${REPOSITORY}/git/refs/heads/optracall-work-state`);
  assert.deepEqual(patch.body, { sha: 'a'.repeat(40), force: false });

  for (const status of [422, 409]) {
    const conflict = makeAdapter({}, () => jsonResponse(status, { message: 'Update is not a fast forward' }));
    await assert.rejects(conflict.adapter.updateRef('refs/heads/optracall-work-state', 'a'.repeat(40), false), CloudRefConflictError,
      `${status} 必须映射 CloudRefConflictError（重读重算，绝不 force）`);
  }
});

test('updateRef：runtime refuses a missing ref; only explicit installation may initialize it', async () => {
  const runtime = makeAdapter({}, () => jsonResponse(404, {}));
  await assert.rejects(runtime.adapter.updateRef('refs/heads/optracall-work-state', 'a'.repeat(40), false));
  assert.equal(runtime.calls.length, 1);
  assert.equal(runtime.calls[0]!.method, 'PATCH');
  const created = makeAdapter({ allowInitializeStateRef: true }, (call) => {
    if (call.method === 'PATCH') return jsonResponse(404, { message: 'Not Found' });
    if (call.method === 'POST') return jsonResponse(201, { ref: call.body.ref, object: { type: 'commit', sha: call.body.sha } });
    return jsonResponse(404, { message: 'Not Found' });
  });
  await created.adapter.updateRef('refs/heads/optracall-work-state', 'a'.repeat(40), false);
  const post = created.calls.find(c => c.method === 'POST')!;
  assert.equal(post.url, `${BASE}/repos/${REPOSITORY}/git/refs`);
  assert.deepEqual(post.body, { ref: 'refs/heads/optracall-work-state', sha: 'a'.repeat(40) });
  assert.ok(!('force' in post.body), '创建 ref 不得携带 force');

  const conflict = makeAdapter({ allowInitializeStateRef: true }, (call) => (call.method === 'PATCH' ? jsonResponse(404, {}) : jsonResponse(422, { message: 'Reference already exists' })));
  await assert.rejects(conflict.adapter.updateRef('refs/heads/optracall-work-state', 'a'.repeat(40), false), CloudRefConflictError);
});

test('git 数据面映射：readRef 404→null、readCommit/readTree/readBlob 参数与解码、truncated 失败关闭', async () => {
  const notFound = makeAdapter();
  assert.equal(await notFound.adapter.readRef('refs/heads/optracall-work-state'), null);
  assert.equal(await notFound.adapter.readCommit('b'.repeat(40)), null);
  assert.equal(await notFound.adapter.readBlob('c'.repeat(40)), null);

  const sha = 'b'.repeat(40);
  const git = makeAdapter({}, (call) => {
    const path = new URL(call.url).pathname;
    if (path.endsWith(`/git/commits/${sha}`)) {
      return jsonResponse(200, { sha, tree: { sha: 't'.repeat(40) }, parents: [{ sha: 'p'.repeat(40) }], message: 'optracall-work work-1 seq=3 request=req-1' });
    }
    if (path.endsWith(`/git/trees/${'t'.repeat(40)}`)) {
      assert.equal(new URL(call.url).searchParams.get('recursive'), '1', 'nested state files require a recursive tree read');
      return jsonResponse(200, {
        sha: 't'.repeat(40),
        truncated: false,
        tree: [
          { path: 'optracall-cloud-work/issue-7.json', type: 'blob', mode: '100644', sha: 'd'.repeat(40) },
          { path: 'subdir', type: 'tree', mode: '040000', sha: 'e'.repeat(40) },
        ],
      });
    }
    if (path.endsWith(`/git/blobs/${'d'.repeat(40)}`)) {
      return jsonResponse(200, { sha: 'd'.repeat(40), encoding: 'base64', content: Buffer.from('{"schema":"optracall-cloud-work/v1"}', 'utf8').toString('base64') });
    }
    return jsonResponse(404, { message: 'Not Found' });
  });
  const commit = await git.adapter.readCommit(sha);
  assert.deepEqual(commit, { sha, treeSha: 't'.repeat(40), parents: ['p'.repeat(40)], message: 'optracall-work work-1 seq=3 request=req-1' });
  const tree = await git.adapter.readTree('t'.repeat(40));
  assert.deepEqual(tree, [{ path: 'optracall-cloud-work/issue-7.json', blobSha: 'd'.repeat(40) }], '只映射 blob 条目');
  const blob = await git.adapter.readBlob('d'.repeat(40));
  assert.equal(blob, '{"schema":"optracall-cloud-work/v1"}');

  const truncated = makeAdapter({}, () => jsonResponse(200, { sha: 't'.repeat(40), truncated: true, tree: [] }));
  await assert.rejects(truncated.adapter.readTree('t'.repeat(40)),
    (error: unknown) => error instanceof ExternalWorkError, 'truncated 树必须失败关闭，不得当作完整状态');
});

test('I166: only the canonical empty tree 404 is empty; every other tree 404 stays a staged REST failure', async () => {
  const { adapter } = makeAdapter();
  assert.deepEqual(await adapter.readTree(CANONICAL_EMPTY_TREE_SHA), []);
  await assert.rejects(adapter.readTree('b'.repeat(40)), (error: unknown) => {
    assert.ok(error instanceof GitHubRestError);
    assert.equal((error as GitHubRestError).endpoint, 'git.tree.read');
    assert.equal((error as GitHubRestError).status, 404);
    return true;
  });
});

test('写入面参数：createBlob/createTree/createCommit 的 POST 端点与请求体', async () => {
  const { adapter, calls } = makeAdapter({}, (call) => {
    if (call.method !== 'POST') return jsonResponse(404, {});
    return jsonResponse(201, { sha: 'f'.repeat(40) });
  });
  assert.equal(await adapter.createBlob('{"a":1}'), 'f'.repeat(40));
  assert.equal(await adapter.createTree([{ path: 'optracall-cloud-work/issue-7.json', blobSha: 'd'.repeat(40) }]), 'f'.repeat(40));
  assert.equal(await adapter.createCommit({ message: 'm seq=1 request=r', treeSha: 't'.repeat(40), parents: [] }), 'f'.repeat(40));

  const blobPost = calls.find(c => c.url.endsWith('/git/blobs'))!;
  assert.equal(blobPost.url, `${BASE}/repos/${REPOSITORY}/git/blobs`);
  assert.deepEqual(blobPost.body, { content: '{"a":1}', encoding: 'utf-8' });
  const treePost = calls.find(c => c.url.endsWith('/git/trees'))!;
  assert.deepEqual(treePost.body, { tree: [{ path: 'optracall-cloud-work/issue-7.json', mode: '100644', type: 'blob', sha: 'd'.repeat(40) }] });
  assert.ok(!('base_tree' in treePost.body), 'CAS 传全量条目：不得用 base_tree 增量');
  const commitPost = calls.find(c => c.url.endsWith('/git/commits'))!;
  assert.deepEqual(commitPost.body, { message: 'm seq=1 request=r', tree: 't'.repeat(40), parents: [] });
});

test('readIssue/readComments/createComment：字段映射、PR 标记、404→null', async () => {
  const { adapter, calls } = makeAdapter({}, (call) => {
    const path = new URL(call.url).pathname;
    if (path.endsWith('/issues/7') && call.method === 'GET') {
      return jsonResponse(200, {
        number: 7, body: 'issue body', state: 'open',
        user: { id: 5001, login: 'publisher' },
        pull_request: { url: 'https://api.github.com/x' },
        assignees: [{ id: 6001 }, { id: 6002 }],
      });
    }
    if (path.endsWith('/issues/8') && call.method === 'GET') return jsonResponse(404, { message: 'Not Found' });
    if (path.endsWith('/issues/7/comments') && call.method === 'POST') {
      return jsonResponse(201, { id: 4242, created_at: '2026-11-30T10:00:00Z' });
    }
    return jsonResponse(404, { message: 'Not Found' });
  });
  const issue = await adapter.readIssue(7);
  assert.deepEqual(issue, {
    number: 7, body: 'issue body', user: { id: 5001, login: 'publisher' },
    state: 'open', isPullRequest: true, assigneeIds: [6001, 6002],
  });
  assert.equal(await adapter.readIssue(8), null);
  const created = await adapter.createComment(7, 'ack body');
  assert.deepEqual(created, { id: 4242, createdAt: '2026-11-30T10:00:00Z' });
  const post = calls.find(c => c.method === 'POST')!;
  assert.equal(post.url, `${BASE}/repos/${REPOSITORY}/issues/7/comments`);
  assert.deepEqual(post.body, { body: 'ack body' });
});

test('readComments：per_page=100 分页合并、有界页数、字段与 edited 状态派生', async () => {
  const page = (items: Array<Record<string, unknown>>, next?: number) => jsonResponse(200, items, next === undefined ? {} : {
    link: `<${BASE}/repos/${REPOSITORY}/issues/7/comments?per_page=100&page=${next}>; rel="next"`,
  });
  const comment = (id: number, edited = false) => ({
    id, body: `body-${id}`, user: { id: 6001, login: 'worker-a' },
    created_at: '2026-11-30T10:00:00Z',
    updated_at: edited ? '2026-11-30T11:00:00Z' : '2026-11-30T10:00:00Z',
  });
  const { adapter, calls } = makeAdapter({ maxCommentPages: 5 }, (call) => {
    const url = new URL(call.url);
    if (!url.pathname.endsWith('/issues/7/comments')) return jsonResponse(404, {});
    if (url.searchParams.get('page') === '2') return page([comment(102, true)]);
    return page([comment(100), comment(101)], 2);
  });
  const comments = await adapter.readComments(7);
  assert.deepEqual(comments.map(c => c.id), [100, 101, 102]);
  assert.equal(comments[0].status, 'created');
  assert.equal(comments[2].status, 'edited', 'updatedAt>createdAt 必须派生为 edited（只留痕不授权）');
  assert.equal(comments[0].createdAt, '2026-11-30T10:00:00Z');
  assert.ok(calls[0].url.includes('per_page=100'), '分页参数固定 per_page=100');
  assert.ok(calls[1].url.includes('page=2'));

  const bounded = makeAdapter({ maxCommentPages: 1 }, () => page([comment(1)], 2));
  const onlyOnePage = await bounded.adapter.readComments(7);
  assert.equal(onlyOnePage.length, 1);
  assert.equal(bounded.calls.length, 1, '页数上限后不得继续请求（请求有界）');
});

test('超时与取消：每请求超时、外部 AbortSignal 生效，中止后不返回部分数据', async () => {
  const hanging = (call: FetchCall) => new Promise<Response>((_resolve, reject) => {
    if (call.signal?.aborted) { reject(new DOMException('This operation was aborted', 'AbortError')); return; }
    call.signal?.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')));
  });
  const timeout = makeAdapter({ timeoutMillis: 25 }, hanging);
  await assert.rejects(timeout.adapter.readCommit('b'.repeat(40)),
    (error: unknown) => error instanceof ExternalWorkError && (error as ExternalWorkError).code === 'cloud_receiver_request_aborted');
  assert.equal(timeout.calls[0].signal?.aborted, true, '超时必须中止底层请求');

  const external = AbortSignal.abort();
  const cancelled = makeAdapter({ signal: external }, hanging);
  await assert.rejects(cancelled.adapter.readCommit('b'.repeat(40)),
    (error: unknown) => error instanceof ExternalWorkError && (error as ExternalWorkError).code === 'cloud_receiver_request_aborted');
});

test('响应字节上限：超限立即中止并失败关闭，不返回内容', async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < 20; i += 1) controller.enqueue(new Uint8Array(64).fill(65));
      controller.close();
    },
  });
  const big = () => new Response(stream, { status: 200, headers: { 'content-type': 'application/json' } });
  const { adapter } = makeAdapter({ maxResponseBytes: 128 }, big);
  await assert.rejects(adapter.readRef('refs/heads/optracall-work-state'),
    (error: unknown) => error instanceof ExternalWorkError && (error as ExternalWorkError).code === 'cloud_receiver_response_too_large');
});

test('readRun：映射真实 run/event/workflow/headSHA 与受信 writerId；不可得即 null（显示名不是身份）', async () => {
  const runPayload = {
    id: 900,
    event: 'issue_comment',
    run_attempt: 2,
    path: WORKFLOW_PATH,
    head_sha: REVIEWED_CODE_SHA,
    repository: { full_name: REPOSITORY },
    actor: { id: 1, login: 'someone' },
  };
  const { adapter, calls } = makeAdapter({}, (call) => {
    const path = new URL(call.url).pathname;
    if (path === '/user') return jsonResponse(200, { id: Number(WRITER_ID), login: 'optracall-receiver[bot]' });
    if (path.endsWith('/actions/runs/900')) return jsonResponse(200, runPayload);
    return jsonResponse(404, { message: 'Not Found' });
  });
  const run = await adapter.readRun('900');
  assert.deepEqual(run, {
    repository: REPOSITORY,
    runId: '900',
    eventId: 'issue_comment:2',
    workflowPath: WORKFLOW_PATH,
    reviewedCodeSha: REVIEWED_CODE_SHA,
    writerId: WRITER_ID,
  });
  assert.ok(calls.some(c => new URL(c.url).pathname === '/user'), '未显式配置 writerId 时必须经 GET /user 解析真实写者稳定 ID');

  const missing = makeAdapter({}, () => jsonResponse(404, { message: 'Not Found' }));
  assert.equal(await missing.adapter.readRun('901'), null, 'run 不可读必须返回 null，由 receiver 失败关闭');
});

test('readRun：/user 解析结果缓存（不重复请求）；解析失败返回 null 不猜测写者', async () => {
  let userCalls = 0;
  const ok = makeAdapter({}, (call) => {
    const path = new URL(call.url).pathname;
    if (path === '/user') { userCalls += 1; return jsonResponse(200, { id: Number(WRITER_ID), login: 'optracall-receiver[bot]' }); }
    if (path.endsWith('/actions/runs/900')) {
      return jsonResponse(200, { id: 900, event: 'issue_comment', run_attempt: 1, path: WORKFLOW_PATH, head_sha: REVIEWED_CODE_SHA, repository: { full_name: REPOSITORY } });
    }
    return jsonResponse(404, {});
  });
  await ok.adapter.readRun('900');
  await ok.adapter.readRun('900');
  assert.equal(userCalls, 1);

  const denied = makeAdapter({ writerId: undefined }, (call) => {
    const path = new URL(call.url).pathname;
    if (path === '/user') return jsonResponse(403, { message: 'Resource not accessible by integration' });
    return jsonResponse(200, { id: 900, event: 'issue_comment', run_attempt: 1, path: WORKFLOW_PATH, head_sha: REVIEWED_CODE_SHA, repository: { full_name: REPOSITORY } });
  });
  assert.equal(await denied.adapter.readRun('900'), null, '写者身份不可证明时 run 不可信');

  const explicit = makeAdapter({ writerId: WRITER_ID }, (call) => {
    const path = new URL(call.url).pathname;
    if (path === '/user') throw new Error('must not call /user when writerId configured');
    return jsonResponse(200, { id: 900, event: 'issue_comment', run_attempt: 1, path: WORKFLOW_PATH, head_sha: REVIEWED_CODE_SHA, repository: { full_name: REPOSITORY } });
  });
  const run = await explicit.adapter.readRun('900');
  assert.equal(run?.writerId, WRITER_ID);
});

// ---------------------------------------------------------------------------
// 与 E12a 核心集成：REST 桥（fake fetch 按 GitHub REST 语义代理内存云）。
// ---------------------------------------------------------------------------

const STATE_REF = 'refs/heads/optracall-work-state';
const RUN_ID = '900';
const RUN: CloudRunIdentity = {
  repository: REPOSITORY, runId: RUN_ID, eventId: 'issue_comment:1',
  workflowPath: WORKFLOW_PATH, reviewedCodeSha: REVIEWED_CODE_SHA, writerId: WRITER_ID,
};

function makeFakeGitHubRest(cloud: MemoryCloud) {
  const calls: FetchCall[] = [];
  const proofLogLines: string[] = [];
  const json = (status: number, payload: unknown, headers: Record<string, string> = {}) => jsonResponse(status, payload, headers);
  const fetchImpl = async (input: any, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = init?.body === undefined ? undefined : JSON.parse(String(init.body));
    calls.push({ method, url: url.toString(), headers: {}, body });
    const p = url.pathname;
    const repoPrefix = `/repos/${REPOSITORY}`;

    if (p === '/user') return json(403, { message: 'Resource not accessible by installation' });
    if (p === `${repoPrefix}/rules/branches/optracall-work-state`) return json(200, []);
    if (p === `${repoPrefix}/branches/optracall-work-state/protection`) return json(200, {
      enforce_admins: { enabled: true }, allow_deletions: { enabled: false }, allow_force_pushes: { enabled: false }, restrictions: { users: [{ id: Number(WRITER_ID) }], teams: [], apps: [] },
    });
    if (p === `${repoPrefix}/contents/${WORKFLOW_PATH}`) return new Response('fixed reviewed receiver workflow bytes', { status: 200 });
    const fullCommit = p.match(new RegExp(`^${repoPrefix}/commits/([a-f0-9]{40})$`));
    if (fullCommit && method === 'GET') {
      const commit = cloud.commits.get(fullCommit[1]!);
      return commit ? json(200, { sha: commit.sha, commit: { message: commit.message, tree: { sha: commit.treeSha }, verification: { verified: true, reason: 'valid' } }, author: { id: Number(WRITER_ID) }, committer: { id: Number(WRITER_ID) }, parents: commit.parents.map(sha => ({ sha })) }) : json(404, {});
    }
    const jobs = p.match(new RegExp(`^${repoPrefix}/actions/runs/(\\d+)/attempts/(\\d+)/jobs$`));
    if (jobs && method === 'GET') {
      const run = cloud.runs.get(jobs[1]!);
      return run ? json(200, { total_count: 1, jobs: [{ id: 901, run_id: Number(jobs[1]), run_attempt: Number(jobs[2]), head_sha: run.reviewedCodeSha, name: 'Receive work protocol comments', status: 'completed', conclusion: 'failure', started_at: '2026-11-30T09:59:00.000Z', completed_at: '2026-11-30T10:10:00.000Z' }] }) : json(404, {});
    }
    if (p === `${repoPrefix}/actions/jobs/901/logs`) return new Response(proofLogLines.join('\n'), { status: 200 });

    let match = p.match(new RegExp(`^${repoPrefix}/git/ref/(.+)$`));
    if (match && method === 'GET') {
      const sha = cloud.refs.get(`refs/${match[1]}`);
      return sha === undefined ? json(404, { message: 'Not Found' }) : json(200, { ref: `refs/${match[1]}`, object: { type: 'commit', sha } });
    }
    if (p === `${repoPrefix}/git/refs` && method === 'POST') {
      // 404→POST 初始化创建等价于适配器的一次 updateRef(ref, sha, false) 尝试。
      cloud.updateRefCalls.push({ ref: body.ref, sha: body.sha, force: false });
      if (cloud.refs.has(body.ref) || !cloud.commits.has(body.sha)) return json(422, { message: 'Validation Failed' });
      cloud.refs.set(body.ref, body.sha);
      return json(201, { ref: body.ref, object: { type: 'commit', sha: body.sha } });
    }
    match = p.match(new RegExp(`^${repoPrefix}/git/refs/(.+)$`));
    if (match && method === 'PATCH') {
      const ref = `refs/${match[1]}`;
      const current = cloud.refs.get(ref);
      if (current === undefined) return json(404, { message: 'Not Found' });
      // 与内存适配器一致：每次 PATCH 尝试都记录（含被注入 422 的尝试），force 恒按请求体记录。
      cloud.updateRefCalls.push({ ref, sha: body.sha, force: body.force });
      if (cloud.hooks.failUpdateRefTimes > 0) { cloud.hooks.failUpdateRefTimes -= 1; return json(422, { message: 'Update is not a fast forward' }); }
      const commit = cloud.commits.get(body.sha);
      if (!commit || body.force !== false || !commit.parents.includes(current)) return json(422, { message: 'Update is not a fast forward' });
      cloud.refs.set(ref, body.sha);
      return json(200, { ref, object: { type: 'commit', sha: body.sha } });
    }
    // Opaque test object identities use the real 40-hex width. Actual Git CAS is separately exercised.
    match = p.match(new RegExp(`^${repoPrefix}/git/commits(?:/([a-f0-9]{40,64}))?$`));
    if (match && method === 'GET') {
      const commit = cloud.commits.get(match[1]);
      return commit === undefined ? json(404, { message: 'Not Found' })
        : json(200, { sha: commit.sha, tree: { sha: commit.treeSha }, parents: commit.parents.map(sha => ({ sha })), message: commit.message });
    }
    if (p === `${repoPrefix}/git/commits` && method === 'POST') {
      const sha = await cloud.adapter.createCommit({ message: body.message, treeSha: body.tree, parents: body.parents });
      return json(201, { sha });
    }
    match = p.match(new RegExp(`^${repoPrefix}/git/trees/([a-f0-9]{40,64})$`));
    if (match && method === 'GET') {
      const entries = cloud.trees.get(match[1]);
      return entries === undefined ? json(404, { message: 'Not Found' })
        : json(200, { sha: match[1], truncated: false, tree: entries.map(e => ({ path: e.path, type: 'blob', mode: '100644', sha: e.blobSha })) });
    }
    if (p === `${repoPrefix}/git/trees` && method === 'POST') {
      const sha = await cloud.adapter.createTree(body.tree.map((t: any) => ({ path: t.path, blobSha: t.sha })));
      return json(201, { sha });
    }
    match = p.match(new RegExp(`^${repoPrefix}/git/blobs/([a-f0-9]{40,64})$`));
    if (match && method === 'GET') {
      const content = cloud.blobs.get(match[1]);
      return content === undefined ? json(404, { message: 'Not Found' })
        : json(200, { sha: match[1], encoding: 'base64', content: Buffer.from(content, 'utf8').toString('base64') });
    }
    if (p === `${repoPrefix}/git/blobs` && method === 'POST') {
      const sha = await cloud.adapter.createBlob(body.content);
      return json(201, { sha });
    }
    match = p.match(new RegExp(`^${repoPrefix}/issues/(\\d+)$`));
    if (match && method === 'GET') {
      if (Number(match[1]) !== cloud.issue.number) return json(404, { message: 'Not Found' });
      const issue = cloud.issue;
      return json(200, {
        number: issue.number, body: issue.body, state: issue.state,
        user: { id: issue.user.id, login: issue.user.login },
        ...(issue.isPullRequest ? { pull_request: { url: `${BASE}/x` } } : {}),
        assignees: issue.assigneeIds.map(id => ({ id })),
      });
    }
    match = p.match(new RegExp(`^${repoPrefix}/issues/(\\d+)/comments$`));
    if (match && method === 'GET') {
      return json(200, cloud.comments.map(c => ({
        id: c.id, body: c.body, user: { id: c.user.id, login: c.user.login },
        created_at: c.createdAt, updated_at: c.updatedAt,
      })));
    }
    if (match && method === 'POST') {
      if (cloud.hooks.createCommentMode === 'throw') return json(500, { message: 'Server Error' });
      const id = 5000 + cloud.comments.length;
      const now = new Date().toISOString();
      cloud.comments.push({ id, body: body.body, user: { id: Number(WRITER_ID), login: 'optracall-receiver[bot]' }, createdAt: now, updatedAt: now, status: 'created' });
      if (cloud.hooks.createCommentMode === 'create-then-throw') return json(500, { message: 'Server Error' });
      return json(201, { id, created_at: now });
    }
    match = p.match(new RegExp(`^${repoPrefix}/actions/runs/(\\d+)(?:/attempts/\\d+)?$`));
    if (match && method === 'GET') {
      const run = cloud.runs.get(match[1]);
      if (!run) return json(404, { message: 'Not Found' });
      const [event, attempt] = run.eventId.split(':');
      return json(200, {
        id: Number(run.runId), event, run_attempt: Number(attempt),
        path: run.workflowPath, head_sha: run.reviewedCodeSha,
        repository: { full_name: run.repository, id: 123 },
      });
    }
    return json(404, { message: 'Not Found' });
  };
  return { fetchImpl: fetchImpl as unknown as typeof globalThis.fetch, calls, proofLogLines };
}

test('集成：register+claim 经 REST 桥完成，先持久后 ACK，force 恒 false，422 冲突重读重算', async () => {
  const cloud = createMemoryCloud({ runs: [makeRun(RUN_ID, RUN)] });
  cloud.hooks.failUpdateRefTimes = 1; // 首次状态写入遭遇 422
  const rest = makeFakeGitHubRest(cloud);
  const adapter = createGitHubRestAdapter({ token: TOKEN, repository: REPOSITORY, fetchImpl: rest.fetchImpl, writerId: WRITER_ID, receiverConfig: receiverConfig(), emitFinalization: line => { rest.proofLogLines.push(line); } });
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => Date.parse('2026-11-30T10:00:00.000Z') }), adapter);

  const claim = cloud.addComment({ body: v2CommentBody('claim', { agentInstance: 'inst-a' }), userId: WORKER_A });
  const report = await receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: claim.id, envelope: 'created', runId: RUN_ID });

  assert.equal(report.registered, true);
  assert.equal(report.skippedReason, undefined);
  const processing = report.processed.find(item => item.commentId === claim.id)!;
  assert.equal(processing.outcome, 'accepted');
  assert.ok(processing.receipt?.claimId, '必须返回 claimId');
  assert.ok(cloud.tip(), '状态必须已持久化到 ref');
  assert.equal(cloud.ackComments().length, 1, '持久成功后才发布确认评论');
  assert.ok(cloud.updateRefCalls.length >= 2, '422 后必须重读重算再次尝试');
  for (const call of cloud.updateRefCalls) assert.equal(call.force, false, 'force 恒 false');
  const state = cloud.stateAt(null, cloud.issue.number)!;
  assert.equal(state.phase, 'claimed');
  assert.equal(state.claim?.status, 'active');
  assert.equal(state.lastWriter?.writerId, WRITER_ID);
  assert.equal(state.lastWriter?.reviewedCodeSha, REVIEWED_CODE_SHA);
  // 全程不得出现 force 更新或未知端点导致的静默失败
  assert.ok(rest.calls.every(c => !(c.body && 'force' in c.body && c.body.force !== false)));
  assert.equal(rest.calls.some(call => new URL(call.url).pathname === '/user'), false, 'production installation-token path never depends on /user');
  assert.ok(rest.calls.some(call => new URL(call.url).pathname.includes('/commits/') && !new URL(call.url).pathname.includes('/git/commits/')), 'created commit has an actual full API signer check');
});

test('I166 integration: a pinned zero-parent canonical empty-tree genesis accepts the first state and becomes ready', async () => {
  const cloud = createMemoryCloud({ runs: [makeRun(RUN_ID, RUN)] });
  cloud.commits.get(GENESIS_COMMIT)!.treeSha = CANONICAL_EMPTY_TREE_SHA;
  const rest = makeFakeGitHubRest(cloud);
  const adapter = createGitHubRestAdapter({ token: TOKEN, repository: REPOSITORY, fetchImpl: rest.fetchImpl, writerId: WRITER_ID, receiverConfig: receiverConfig(), emitFinalization: line => { rest.proofLogLines.push(line); } });
  const receiver = new CloudWorkReceiver(receiverConfig({ now: () => Date.parse('2026-11-30T10:00:00.000Z') }), adapter);
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'canonical-genesis-first-claim' }), userId: WORKER_A });

  const report = await receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: claim.id, envelope: 'created', runId: RUN_ID });
  assert.equal(report.registered, true);
  assert.equal(report.processed.find(item => item.commentId === claim.id)?.outcome, 'accepted');
  assert.equal(cloud.stateAt(null, cloud.issue.number)?.phase, 'claimed');
  assert.equal(cloud.ackComments().length, 1);
  assert.ok(rest.calls.some(call => new URL(call.url).pathname.endsWith(`/git/trees/${CANONICAL_EMPTY_TREE_SHA}`)), 'the real 404 tree path is exercised');

  const readiness = await assessCloudReceiverReadiness(receiverConfig(), adapter);
  assert.equal(readiness.ready, true, JSON.stringify(readiness));
  assert.equal(readiness.reason, undefined);
});

test('production REST restart proves old exact job markers and recovers only the lost ACK after the lease expires', async () => {
  const cloud = createMemoryCloud({ runs: [makeRun(RUN_ID, RUN), makeRun('902', { ...RUN, runId: '902', eventId: 'workflow_dispatch:1' })] });
  const rest = makeFakeGitHubRest(cloud);
  const factory = () => createGitHubRestAdapter({ token: TOKEN, repository: REPOSITORY, fetchImpl: rest.fetchImpl, receiverConfig: receiverConfig(), writerId: WRITER_ID, emitFinalization: line => { rest.proofLogLines.push(line); } });
  const initial = new CloudWorkReceiver(receiverConfig({ now: () => Date.parse('2026-11-30T10:00:00.000Z') }), factory());
  cloud.hooks.createCommentMode = 'throw';
  const claim = cloud.addComment({ body: v2CommentBody('claim', { requestId: 'rest-lost-ack' }), userId: WORKER_A });
  await initial.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: claim.id, envelope: 'created', runId: RUN_ID });
  const stateCommit = cloud.tip()!, writes = cloud.updateRefCalls.length;
  assert.equal(cloud.ackComments().length, 0);
  cloud.hooks.createCommentMode = 'ok';
  const resumed = new CloudWorkReceiver(receiverConfig({ now: () => Date.parse('2026-11-30T12:00:00.000Z') }), factory());
  await resumed.rescanIssue({ issueNumber: cloud.issue.number, runId: '902' });
  assert.equal(cloud.tip(), stateCommit);
  assert.equal(cloud.updateRefCalls.length, writes);
  assert.equal(cloud.ackComments().length, 1);
  assert.equal(cloud.ackComments()[0]!.payload.stateCommit, stateCommit);
  assert.equal(cloud.ackComments()[0]!.payload.requestId, 'rest-lost-ack');
  assert.ok(rest.calls.some(call => new URL(call.url).pathname.endsWith('/actions/jobs/901/logs')), 'fresh adapter must read actual old-job log evidence');
  assert.equal(rest.calls.some(call => new URL(call.url).pathname === '/user'), false);
});

test('集成：run 不可读或写者不受信时失败关闭，零状态写入、零评论', async () => {
  const cloud = createMemoryCloud({ runs: [] }); // run 900 不存在
  const rest = makeFakeGitHubRest(cloud);
  const adapter = createGitHubRestAdapter({ token: TOKEN, repository: REPOSITORY, fetchImpl: rest.fetchImpl, writerId: WRITER_ID, receiverConfig: receiverConfig(), emitFinalization: line => { rest.proofLogLines.push(line); } });
  const receiver = new CloudWorkReceiver(receiverConfig(), adapter);
  cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });

  const report = await receiver.handleIssueCommentEvent({ issueNumber: cloud.issue.number, commentId: 1000, envelope: 'created', runId: RUN_ID });
  assert.equal(report.registered, false);
  assert.equal(report.skippedReason, 'run-identity-invalid');
  assert.equal(cloud.tip(), GENESIS_COMMIT);
  assert.equal(cloud.comments.length, 1, '只有执行者评论，接单器零输出');

  // 令牌身份不在安装时登记的受信写者集合：写者证明失败，同样失败关闭。
  const untrusted = createMemoryCloud({ runs: [makeRun(RUN_ID, RUN)] });
  const rest2 = makeFakeGitHubRest(untrusted);
  const adapter2 = createGitHubRestAdapter({ token: TOKEN, repository: REPOSITORY, fetchImpl: rest2.fetchImpl, writerId: '7777', receiverConfig: receiverConfig(), emitFinalization: line => { rest2.proofLogLines.push(line); } });
  const receiver2 = new CloudWorkReceiver(receiverConfig(), adapter2);
  const report2 = await receiver2.handleIssueCommentEvent({ issueNumber: untrusted.issue.number, commentId: 1000, envelope: 'created', runId: RUN_ID });
  assert.equal(report2.skippedReason, 'run-identity-invalid', '机器人显示名/未登记写者 ID 不是身份');
  assert.equal(untrusted.tip(), GENESIS_COMMIT);
});
