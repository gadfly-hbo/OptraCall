/**
 * E12b Actions 入口（scripts/cloud-work-receiver/main.ts）。真实 GITHUB_EVENT_PATH 形状＋临时目录，
 * 不访问真实 GitHub。覆盖（spec §6.1/§6.2、cloud-receiver-design §2/§3/§7）：
 * 缺配置/无效配置/错仓库/错 workflow ref/错代码版本/缺令牌全部失败关闭且零适配器调用；
 * 事件文件大小上限；PR 评论防御性跳过；workflow_dispatch 显式补扫走 rescan；
 * run 身份证明不可得失败关闭；令牌与事件正文不进日志；任意错误消息不回显。
 */
import test from 'node:test';
import { GENESIS_COMMIT } from './cloud-work-receiver-helpers.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  loadCloudReceiverConfig, readIssueCommentEventFile, runCloudWorkReceiverEntry as actualRunCloudWorkReceiverEntry,
  MAX_EVENT_FILE_BYTES, RECEIVER_WORKFLOW_PATH,
} from '../scripts/cloud-work-receiver/main.ts';
import type { ReceiverEntryEnv } from '../scripts/cloud-work-receiver/main.ts';
import { GitHubRestError } from '../src/host/cloud-work-receiver/github-rest.ts';
import { ExternalWorkError } from '../src/host/external-work-types.ts';
import {
  createMemoryCloud, makeRun, v2CommentBody,
  PUBLISHER_ID, REPOSITORY, REVIEWED_CODE_SHA, WORKER_A, WORKFLOW_PATH, WRITER_ID,
} from './cloud-work-receiver-helpers.ts';

// Real checkout identity is tested separately; other event fixtures use a pinned
// synthetic checkout rather than the unrelated engineering worktree's HEAD.
const runCloudWorkReceiverEntry = (options: Parameters<typeof actualRunCloudWorkReceiverEntry>[0]) => actualRunCloudWorkReceiverEntry({ checkoutSha: () => REVIEWED_CODE_SHA, ...options });

const TOKEN = 'ghs_entry_token_do_not_log';
const RUN_ID = '900';
const RUN = makeRun(RUN_ID, { eventId: 'issue_comment:1' });

function tempDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'oc155-e12b-entry-'));
}

function writeConfig(dir: string, config: Record<string, unknown>): string {
  const file = path.join(dir, 'optracall-work-receiver.json');
  writeFileSync(file, JSON.stringify(config), 'utf8');
  return file;
}

function validConfig(): Record<string, unknown> {
  return {
    repository: REPOSITORY,
    repositoryId: '123',
    genesisCommit: GENESIS_COMMIT,
    workflowPath: WORKFLOW_PATH,
    reviewedCodeSha: REVIEWED_CODE_SHA,
    trustedWriterIds: [WRITER_ID],
    stateRef: 'refs/heads/optracall-work-state',
  };
}

/** 真实 GitHub issue_comment webhook 事件形状（合成数据）。 */
function writeIssueCommentEvent(dir: string, input: {
  action?: string; issueNumber?: number; commentId?: number; pullRequest?: boolean; pad?: boolean;
} = {}): string {
  const file = path.join(dir, 'event.json');
  const body: Record<string, unknown> = {
    action: input.action ?? 'created',
    issue: {
      number: input.issueNumber ?? 7,
      title: '合成工单标题',
      user: { id: PUBLISHER_ID, login: 'publisher', type: 'User' },
      state: 'open',
      assignees: [],
      body: '合成 Issue 正文 SYNTHETIC_ISSUE_BODY',
      ...(input.pullRequest ? { pull_request: { url: 'https://api.github.com/repos/x/pulls/7' } } : {}),
    },
    comment: {
      id: input.commentId ?? 1000,
      user: { id: WORKER_A, login: 'worker-a', type: 'User' },
      body: input.pad ? 'x'.repeat(MAX_EVENT_FILE_BYTES) : v2CommentBody('claim'),
      created_at: '2026-11-30T10:00:01Z',
      updated_at: '2026-11-30T10:00:01Z',
    },
    repository: { full_name: REPOSITORY, private: true },
    sender: { id: WORKER_A, login: 'worker-a' },
    installation: null,
  };
  writeFileSync(file, JSON.stringify(body), 'utf8');
  return file;
}

function baseEnv(dir: string, overrides: ReceiverEntryEnv = {}): ReceiverEntryEnv {
  return {
    GITHUB_EVENT_NAME: 'issue_comment',
    GITHUB_EVENT_PATH: path.join(dir, 'event.json'),
    GITHUB_REPOSITORY: REPOSITORY,
    GITHUB_REPOSITORY_ID: '123',
    // 官方文档形状：GITHUB_WORKFLOW_REF = <owner>/<repo>/<workflow path>@<ref>
    // （https://docs.github.com/en/actions/reference/workflows-and-actions/variables）。
    GITHUB_WORKFLOW_REF: `${REPOSITORY}/${RECEIVER_WORKFLOW_PATH}@refs/heads/main`,
    GITHUB_SHA: REVIEWED_CODE_SHA,
    GITHUB_RUN_ID: RUN_ID,
    GITHUB_WORKSPACE: dir,
    GH_TOKEN: TOKEN,
    OPTRACALL_CONFIG_PATH: path.join(dir, 'optracall-work-receiver.json'),
    ...overrides,
  };
}

type RunResult = { outcome: Awaited<ReturnType<typeof runCloudWorkReceiverEntry>>; logs: string[]; adapterCreated: number; cloud: ReturnType<typeof createMemoryCloud> };

async function runEntry(envOverrides: ReceiverEntryEnv = {}, options: {
  config?: Record<string, unknown> | null;
  event?: Parameters<typeof writeIssueCommentEvent>[1] | null;
  cloud?: ReturnType<typeof createMemoryCloud>;
  dispatchInput?: string;
} = {}): Promise<RunResult> {
  const dir = tempDir();
  if (options.config !== null) writeConfig(dir, options.config ?? validConfig());
  if (options.event !== null) writeIssueCommentEvent(dir, options.event ?? {});
  const cloud = options.cloud ?? createMemoryCloud({ runs: [RUN] });
  const logs: string[] = [];
  let adapterCreated = 0;
  const env = baseEnv(dir, {
    ...(options.dispatchInput === undefined ? {} : { INPUT_ISSUENUMBER: options.dispatchInput }),
    ...envOverrides,
  });
  const outcome = await runCloudWorkReceiverEntry({
    env,
    log: line => logs.push(line),
    createAdapter: () => { adapterCreated += 1; return cloud.adapter; },
    // 固定时钟落在 register 有效期内（与 E12a 夹具一致）：不随真实运行时间翻转 not-yet-valid/expired。
    now: () => Date.parse('2026-11-30T10:00:00.000Z'),
  });
  return { outcome, logs, adapterCreated, cloud };
}

test('issue_comment(created) 真实事件形状：调用 E12a handleIssueCommentEvent 完成 register+claim', async () => {
  const cloud = createMemoryCloud({ runs: [RUN] });
  const claim = cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const { outcome, logs, adapterCreated } = await runEntry({}, { cloud, event: { commentId: claim.id } });
  assert.equal(outcome.status, 'processed');
  assert.equal(outcome.exitCode, 0);
  assert.equal(adapterCreated, 1);
  assert.equal(outcome.summary?.registered, true);
  assert.ok(cloud.tip(), '状态必须已持久化');
  assert.equal(cloud.stateAt(null, 7)?.phase, 'claimed');
  assert.equal(cloud.ackComments().length, 1);
  // 凭据与事件正文脱敏
  const all = logs.join('\n');
  assert.ok(!all.includes(TOKEN), '日志不得包含令牌');
  assert.ok(!all.includes('SYNTHETIC_ISSUE_BODY'), '日志不得包含事件正文');
  assert.ok(!all.includes('optracall-work/v2'), '日志不得回显协议段内容');
});

test('缺配置文件/无效配置：失败关闭，零适配器调用', async () => {
  const missing = await runEntry({}, { config: null });
  assert.equal(missing.outcome.status, 'failed');
  assert.equal(missing.outcome.exitCode, 1);
  assert.equal(missing.outcome.reason, 'config-missing');
  assert.equal(missing.adapterCreated, 0);

  const invalidCases: Array<Record<string, unknown>> = [
    { ...validConfig(), reviewedCodeSha: 'not-a-sha' },
    { ...validConfig(), trustedWriterIds: [] },
    { ...validConfig(), trustedWriterIds: ['optracall-receiver[bot]'] }, // 机器人显示名不是稳定 ID
    { ...validConfig(), repository: '' },
    { ...validConfig(), stateRef: 'heads/optracall-work-state' }, // 必须 refs/ 前缀
    { repository: REPOSITORY }, // 缺关键字段
  ];
  for (const config of invalidCases) {
    const result = await runEntry({}, { config });
    assert.equal(result.outcome.status, 'failed', JSON.stringify(config));
    assert.equal(result.outcome.reason, 'config-invalid');
    assert.equal(result.adapterCreated, 0);
  }
});

test('运行环境核对：错仓库/错 workflow ref/错代码版本/缺令牌均失败关闭', async () => {
  const cases: Array<[ReceiverEntryEnv, string]> = [
    [{ GITHUB_REPOSITORY: 'evil/other' }, 'repository-mismatch'],
    [{ GITHUB_WORKFLOW_REF: `${REPOSITORY}/.github/workflows/other.yml@refs/heads/main` }, 'workflow-ref-mismatch'],
    // ref 的仓库前缀必须与固定仓库一致；裸路径（无 <owner>/<repo>/ 前缀）不是 GitHub 文档形状，不接受。
    [{ GITHUB_WORKFLOW_REF: `evil/other/${RECEIVER_WORKFLOW_PATH}@refs/heads/main` }, 'workflow-ref-mismatch'],
    [{ GITHUB_WORKFLOW_REF: `${RECEIVER_WORKFLOW_PATH}@refs/heads/main` }, 'workflow-ref-mismatch'],
    [{ GITHUB_WORKFLOW_REF: undefined }, 'workflow-ref-mismatch'],
    [{ OPTRACALL_RECEIVER_CODE_SHA: 'f'.repeat(40) }, 'code-version-mismatch'],
    [{ GH_TOKEN: undefined, GITHUB_TOKEN: undefined }, 'token-missing'],
  ];
  for (const [overrides, reason] of cases) {
    const result = await runEntry(overrides);
    assert.equal(result.outcome.status, 'failed', JSON.stringify(overrides));
    assert.equal(result.outcome.exitCode, 1);
    assert.equal(result.outcome.reason, reason);
    assert.equal(result.adapterCreated, 0, '环境不一致时不得触达 GitHub');
  }
  // GITHUB_TOKEN 也接受（Actions 标准变量）
  const viaGithubToken = await runEntry({ GH_TOKEN: undefined, GITHUB_TOKEN: TOKEN });
  assert.equal(viaGithubToken.outcome.status, 'processed');
});

test('事件文件超上限/结构非法/未知 action：失败关闭', async () => {
  const tooLarge = await runEntry({}, { event: { pad: true } });
  assert.equal(tooLarge.outcome.status, 'failed');
  assert.equal(tooLarge.outcome.reason, 'event-file-too-large');
  assert.equal(tooLarge.adapterCreated, 0);

  const badAction = await runEntry({}, { event: { action: 'transferred' } });
  assert.equal(badAction.outcome.status, 'failed');
  assert.equal(badAction.outcome.reason, 'event-invalid');

  const missingPath = await runEntry({ GITHUB_EVENT_PATH: undefined });
  assert.equal(missingPath.outcome.status, 'failed');
  assert.equal(missingPath.outcome.reason, 'event-invalid');
});

test('PR 评论防御性跳过：零写入零确认（workflow 层已排除，入口再兜底）', async () => {
  const cloud = createMemoryCloud({ runs: [RUN] });
  cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const { outcome, adapterCreated, cloud: c } = await runEntry({}, { cloud, event: { pullRequest: true } });
  assert.equal(outcome.status, 'skipped');
  assert.equal(outcome.exitCode, 0);
  assert.equal(outcome.reason, 'pull-request');
  assert.equal(c.tip(), GENESIS_COMMIT);
  assert.equal(c.ackComments().length, 0);
  assert.ok(adapterCreated <= 1);
});

test('workflow_dispatch 显式补扫：走 rescanIssue，处理全部未处理评论；输入非法失败关闭', async () => {
  const cloud = createMemoryCloud({ runs: [RUN] });
  const claim = cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const { outcome } = await runEntry(
    { GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_EVENT_PATH: undefined },
    { cloud, event: null, dispatchInput: String(cloud.issue.number) },
  );
  assert.equal(outcome.status, 'processed');
  assert.equal(outcome.summary?.registered, true);
  assert.equal(cloud.stateAt(null, cloud.issue.number)?.phase, 'claimed');
  assert.equal(cloud.ackComments().length, 1);
  assert.ok(claim.id > 0);

  for (const dispatchInput of ['abc', '-3', '']) {
    const bad = await runEntry({ GITHUB_EVENT_NAME: 'workflow_dispatch' }, { event: null, dispatchInput });
    assert.equal(bad.outcome.status, 'failed', JSON.stringify(dispatchInput));
    assert.equal(bad.outcome.reason, 'dispatch-input-invalid');
    assert.equal(bad.adapterCreated, 0);
  }

  const unexpected = await runEntry({ GITHUB_EVENT_NAME: 'issues' }, { event: null });
  assert.equal(unexpected.outcome.status, 'failed');
  assert.equal(unexpected.outcome.reason, 'unexpected-event');
});

test('run 身份证明不可得：失败关闭（非零退出），零写入', async () => {
  const cloud = createMemoryCloud({ runs: [] }); // GITHUB_RUN_ID 对应 run 不可读
  cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const { outcome } = await runEntry({}, { cloud });
  assert.equal(outcome.status, 'failed');
  assert.equal(outcome.exitCode, 1);
  assert.equal(outcome.reason, 'run-identity-invalid');
  assert.equal(cloud.tip(), GENESIS_COMMIT);
  assert.equal(cloud.ackComments().length, 0);
});

test('普通非工单 Issue：register 无效按 skipped 退出 0（不使每次评论都失败）', async () => {
  const cloud = createMemoryCloud({ register: null, runs: [RUN] });
  cloud.addComment({ body: '路人的普通评论', userId: WORKER_A });
  const { outcome } = await runEntry({}, { cloud, event: { issueNumber: cloud.issue.number } });
  assert.equal(outcome.status, 'skipped');
  assert.equal(outcome.exitCode, 0);
  assert.equal(outcome.reason, 'register-invalid');
  assert.equal(cloud.tip(), GENESIS_COMMIT);
});

test('I166: controlled failures expose only known reason, REST stage and numeric HTTP status', async () => {
  const cases = [
    { error: new GitHubRestError('git.tree.read', 404), reason: 'github-object-missing', stage: 'git.tree.read', httpStatus: 404 },
    { error: new GitHubRestError('actions.run.read', 403), reason: 'github-permission-denied', stage: 'actions.run.read', httpStatus: 403 },
    { error: new ExternalWorkError('cloud_receiver_rest_payload_invalid', 502), reason: 'github-payload-invalid', httpStatus: 502 },
    { error: new ExternalWorkError('cloud_receiver_cas_exhausted', 409), reason: 'state-cas-exhausted', stage: 'git.ref.update', httpStatus: 409 },
  ];
  for (const item of cases) {
    const cloud = createMemoryCloud({ runs: [RUN] });
    cloud.adapter.readRun = async () => { throw item.error; };
    const result = await runEntry({}, { cloud });
    assert.equal(result.outcome.status, 'failed');
    assert.equal(result.outcome.reason, item.reason);
    assert.equal(result.outcome.stage, item.stage);
    assert.equal(result.outcome.httpStatus, item.httpStatus);
    const expected = `failed: ${item.reason}${item.stage ? ` stage=${item.stage}` : ''} http=${item.httpStatus}`;
    assert.ok(result.logs.includes(expected), JSON.stringify(result.logs));
    assert.ok(!result.logs.join('\n').includes(TOKEN));
  }

  const cloud = createMemoryCloud({ runs: [RUN] });
  cloud.adapter.readRun = async () => { throw new GitHubRestError(`https://invalid.example/${TOKEN}`, 403); };
  const unsafe = await runEntry({}, { cloud });
  assert.equal(unsafe.outcome.reason, 'github-permission-denied');
  assert.equal(unsafe.outcome.stage, undefined);
  assert.ok(!unsafe.logs.join('\n').includes(TOKEN));
  assert.ok(!unsafe.logs.join('\n').includes('invalid.example'));
});

test('任意异常只记录受控 reason：错误消息中的敏感文本不进日志', async () => {
  const dir = tempDir();
  writeConfig(dir, validConfig());
  writeIssueCommentEvent(dir, {});
  const logs: string[] = [];
  const outcome = await runCloudWorkReceiverEntry({
    env: baseEnv(dir),
    log: line => logs.push(line),
    createAdapter: () => {
      const boom = new Error(`connection reset while sending Authorization Bearer ${TOKEN}`);
      throw boom;
    },
  });
  assert.equal(outcome.status, 'failed');
  assert.equal(outcome.exitCode, 1);
  assert.equal(outcome.reason, 'receiver-error');
  const all = logs.join('\n');
  assert.ok(!all.includes(TOKEN), '第三方错误消息不得原样进日志');
  assert.ok(!all.includes('connection reset'), '不回显任意错误消息');
});

test('loadCloudReceiverConfig/readIssueCommentEventFile 直接合同', () => {
  const dir = tempDir();
  const configFile = writeConfig(dir, validConfig());
  const config = loadCloudReceiverConfig(configFile);
  assert.deepEqual(config, {
    repository: REPOSITORY,
    repositoryId: '123',
    genesisCommit: GENESIS_COMMIT,
    workflowPath: WORKFLOW_PATH,
    reviewedCodeSha: REVIEWED_CODE_SHA,
    trustedWriterIds: [WRITER_ID],
    stateRef: 'refs/heads/optracall-work-state',
    trustedAppIds: [], leaseMinutes: 30, maxCasAttempts: 8,
  });
  assert.throws(() => loadCloudReceiverConfig(path.join(dir, 'absent.json')), /config-missing|ReceiverEntryError/);

  const eventFile = writeIssueCommentEvent(dir, { action: 'edited', commentId: 1234 });
  const parsed = readIssueCommentEventFile(eventFile);
  assert.deepEqual(parsed, { action: 'edited', issueNumber: 7, commentId: 1234, isPullRequest: false });

  const deletedFile = path.join(dir, 'deleted.json');
  writeFileSync(deletedFile, JSON.stringify({ action: 'deleted', issue: { number: 9 }, comment: { id: 55 } }), 'utf8');
  assert.deepEqual(readIssueCommentEventFile(deletedFile), { action: 'deleted', issueNumber: 9, commentId: 55, isPullRequest: false });

  const badFile = path.join(dir, 'bad.json');
  writeFileSync(badFile, JSON.stringify({ action: 'created', issue: { number: 9 } }), 'utf8');
  assert.throws(() => readIssueCommentEventFile(badFile), /event-invalid|ReceiverEntryError/, '缺 comment.id 必须失败关闭');
});

test('external Actions JSON config and checked-out C work when main workflow source W has advanced', async () => {
  const cloud = createMemoryCloud({ runs: [RUN] });
  const claim = cloud.addComment({ body: v2CommentBody('claim'), userId: WORKER_A });
  const result = await runEntry({ OPTRACALL_RECEIVER_CONFIG_JSON: JSON.stringify(validConfig()), GITHUB_SHA: 'd'.repeat(40) }, { config: null, cloud, event: { commentId: claim.id } });
  assert.equal(result.outcome.status, 'processed');
  assert.equal(result.adapterCreated, 1);
  assert.equal(result.cloud.stateAt(null, 7)!.phase, 'claimed');
  // This fixture proves environment/config handling; production REST tests
  // separately prove that W's workflow bytes still equal the reviewed C.
});

test('the actual checkout fact and numeric repository identity are checked before any adapter effect', async () => {
  const dir = tempDir();
  writeConfig(dir, validConfig()); writeIssueCommentEvent(dir, {});
  let adapters = 0;
  const result = await actualRunCloudWorkReceiverEntry({ env: baseEnv(dir), checkoutSha: () => 'f'.repeat(40), createAdapter: () => { adapters++; return createMemoryCloud().adapter; }, log: () => {} });
  assert.equal(result.status, 'failed'); assert.equal(result.reason, 'code-version-mismatch'); assert.equal(adapters, 0);
  assert.equal((await runEntry({ GITHUB_REPOSITORY_ID: '999' })).outcome.reason, 'repository-mismatch');
});
