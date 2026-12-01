/**
 * E12b：受审 GitHub Actions 云端接单器入口（`.github/workflows/optracall-work-receiver.yml` 唯一 run 步骤）。
 * 依据 spec §6.1/§6.2、cloud-receiver-design §2/§3/§7、cloud-receiver-research。
 *
 * 安全合同：
 * - 只读 GITHUB_EVENT_PATH（大小上限）与可信配置 `.github/optracall-work-receiver.json`
 *   （可由 OPTRACALL_CONFIG_PATH 指定；缺失/无效即失败关闭，绝不以默认值继续）。
 * - handler 核对 GITHUB_REPOSITORY/GITHUB_WORKFLOW_REF/GITHUB_SHA 与可信配置一致，
 *   不一致失败关闭：只运行固定 repository、固定 workflow 路径、受审代码版本。
 * - writerId 使用安装时登记的稳定 ID（数值字符串），机器人显示名不是身份；
 *   缺配置/证明即不处理（run 身份不可证明 → 非零退出）。
 * - GH_TOKEN/GITHUB_TOKEN 只在内存中传给 REST 适配器；日志只输出固定 reason、数字与枚举，
 *   绝不打印令牌、事件正文、评论正文或任意错误消息。
 * - 不执行评论内容（协议段由 E12a 核心作严格 JSON 解析）；不读取 OptraCall 数据根/资产库/Pi；
 *   不引入本地 service；本地拉取不 dispatch，workflow_dispatch 仅作维护者显式补扫。
 */
import { readFileSync, statSync, writeSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CloudWorkReceiver } from '../../src/host/cloud-work-receiver/receiver.ts';
import { createGitHubRestAdapter, GitHubRestError } from '../../src/host/cloud-work-receiver/github-rest.ts';
import { CloudRefConflictError } from '../../src/host/cloud-work-receiver/types.ts';
import { ExternalWorkError } from '../../src/host/external-work-types.ts';
import { createReceiverAppToken } from '../../src/host/cloud-work-receiver/github-app-token.ts';
import { parseCloudReceiverConfigurationJson } from '../../src/host/cloud-work-receiver/config.ts';
import type {
  CloudProcessReport,
  CloudWorkReceiverAdapter,
  CloudWorkReceiverConfig,
} from '../../src/host/cloud-work-receiver/types.ts';

export const MAX_EVENT_FILE_BYTES = 1024 * 1024;
export const MAX_CONFIG_FILE_BYTES = 64 * 1024;
export const RECEIVER_WORKFLOW_PATH = '.github/workflows/optracall-work-receiver.yml';
export const DEFAULT_CONFIG_PATH = '.github/optracall-work-receiver.json';

export type ReceiverEntryEnv = Record<string, string | undefined>;

/** 入口失败关闭原因（固定枚举；日志只输出 reason，不回显任意错误消息/正文/凭据）。 */
export type ReceiverEntryReason =
  | 'config-missing'
  | 'config-invalid'
  | 'token-missing'
  | 'app-auth-invalid'
  | 'repository-mismatch'
  | 'workflow-ref-mismatch'
  | 'code-version-mismatch'
  | 'event-file-too-large'
  | 'event-invalid'
  | 'dispatch-input-invalid'
  | 'unexpected-event'
  | 'run-identity-invalid'
  | 'receiver-error';

export class ReceiverEntryError extends Error {
  readonly reason: ReceiverEntryReason;
  constructor(reason: ReceiverEntryReason) {
    super(`cloud work receiver entry failed closed: ${reason}`);
    this.name = 'ReceiverEntryError';
    this.reason = reason;
  }
}

export type CloudReceiverEntryOutcome = {
  status: 'processed' | 'skipped' | 'failed';
  exitCode: 0 | 1;
  reason?: string;
  stage?: string;
  httpStatus?: number;
  summary?: {
    issueNumber: number;
    registered: boolean;
    processedCount: number;
    seq: number | null;
    stateCommit: string | null;
  };
};

type ReceiverFailureDiagnostic = { reason: string; stage?: string; httpStatus?: number };

const REST_STAGES = new Set([
  'user.read', 'git.ref.read', 'git.ref.create', 'git.ref.update', 'git.commit.read', 'git.commit.create',
  'git.tree.read', 'git.tree.create', 'git.blob.read', 'git.blob.create', 'issue.read',
  'issue.comments.read', 'issue.comment.create', 'actions.run.read',
]);
const EXTERNAL_FAILURES: Record<string, { reason: string; stage?: string }> = {
  cloud_receiver_rest_payload_invalid: { reason: 'github-payload-invalid' },
  cloud_receiver_request_aborted: { reason: 'github-request-aborted' },
  cloud_receiver_response_too_large: { reason: 'github-response-too-large' },
  cloud_receiver_rest_config_invalid: { reason: 'config-invalid' },
  cloud_receiver_config_invalid: { reason: 'config-invalid' },
  cloud_receiver_cas_exhausted: { reason: 'state-cas-exhausted', stage: 'git.ref.update' },
  cloud_receiver_state_ref_missing: { reason: 'state-ref-missing', stage: 'git.ref.read' },
  cloud_receiver_state_corrupt: { reason: 'state-corrupt' },
  cloud_receiver_parent_unproven: { reason: 'state-parent-unproven' },
  cloud_receiver_created_commit_unproven: { reason: 'created-commit-unproven', stage: 'git.commit.create' },
  cloud_receiver_finalization_unproven: { reason: 'finalization-unproven' },
  cloud_receiver_finalization_invalid: { reason: 'finalization-invalid' },
  cloud_receiver_finalization_not_synchronous: { reason: 'finalization-not-synchronous' },
  cloud_receiver_proof_unconfigured: { reason: 'proof-unconfigured' },
  cloud_receiver_writer_untrusted: { reason: 'writer-untrusted' },
  cloud_receiver_register_failed: { reason: 'register-failed' },
  cloud_receiver_clock_unproven: { reason: 'clock-unproven' },
};

function httpStatus(value: number): number | undefined {
  return Number.isInteger(value) && value >= 400 && value <= 599 ? value : undefined;
}

function failureDiagnostic(error: unknown): ReceiverFailureDiagnostic {
  if (error instanceof ReceiverEntryError) return { reason: error.reason };
  if (error instanceof GitHubRestError) {
    const reason = error.status === 401 || error.status === 403 ? 'github-permission-denied'
      : error.status === 404 ? 'github-object-missing'
        : error.status === 409 || error.status === 422 ? 'github-write-conflict'
          : error.status === 429 ? 'github-rate-limited' : 'github-http-error';
    return { reason, ...(REST_STAGES.has(error.endpoint) ? { stage: error.endpoint } : {}), ...(httpStatus(error.status) === undefined ? {} : { httpStatus: httpStatus(error.status)! }) };
  }
  if (error instanceof CloudRefConflictError) return { reason: 'state-cas-conflict', stage: 'git.ref.update', httpStatus: 409 };
  if (error instanceof ExternalWorkError && EXTERNAL_FAILURES[error.code]) {
    return { ...EXTERNAL_FAILURES[error.code]!, ...(httpStatus(error.status) === undefined ? {} : { httpStatus: httpStatus(error.status)! }) };
  }
  return { reason: 'receiver-error' };
}

export type IssueCommentEventFile = {
  action: 'created' | 'edited' | 'deleted';
  issueNumber: number;
  commentId: number;
  isPullRequest: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 可信配置加载：缺失/超限/结构非法/写者非稳定数值 ID → 失败关闭，绝不以默认值继续。 */
export function loadCloudReceiverConfig(configPath: string): CloudWorkReceiverConfig {
  let size: number;
  try {
    size = statSync(configPath).size;
  } catch {
    throw new ReceiverEntryError('config-missing');
  }
  if (size > MAX_CONFIG_FILE_BYTES) throw new ReceiverEntryError('config-invalid');
  try { return parseCloudReceiverConfigurationJson(readFileSync(configPath, 'utf8')); }
  catch { throw new ReceiverEntryError('config-invalid'); }

}

/** 运行环境核对：只运行固定 repository/workflow 路径/受审代码版本；令牌只进内存。 */
export function assertReceiverRunEnvironment(env: ReceiverEntryEnv, config: CloudWorkReceiverConfig, checkoutSha: string): string {
  const token = env.GH_TOKEN ?? env.GITHUB_TOKEN;
  if (!token) throw new ReceiverEntryError('token-missing');
  if (env.GITHUB_REPOSITORY !== config.repository || env.GITHUB_REPOSITORY_ID !== config.repositoryId) throw new ReceiverEntryError('repository-mismatch');
  const workflowRef = env.GITHUB_WORKFLOW_REF;
  // 官方形状：<owner>/<repo>/<workflow path>@<ref>（docs: GITHUB_WORKFLOW_REF）。裸路径或错仓库前缀都不是本仓库的受审 workflow。
  if (typeof workflowRef !== 'string' || !workflowRef.startsWith(`${config.repository}/${config.workflowPath}@`)) {
    throw new ReceiverEntryError('workflow-ref-mismatch');
  }
  if (checkoutSha !== config.reviewedCodeSha || env.OPTRACALL_RECEIVER_CODE_SHA !== undefined && env.OPTRACALL_RECEIVER_CODE_SHA !== config.reviewedCodeSha || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? '')) throw new ReceiverEntryError('code-version-mismatch');
  return token;
}

/** 读取事件文件：大小上限＋严格结构核对；正文内容不解析为可执行物、不进日志。 */
export function readIssueCommentEventFile(eventPath: string, maxBytes: number = MAX_EVENT_FILE_BYTES): IssueCommentEventFile {
  if (!eventPath) throw new ReceiverEntryError('event-invalid');
  let size: number;
  try {
    size = statSync(eventPath).size;
  } catch {
    throw new ReceiverEntryError('event-invalid');
  }
  if (size > maxBytes) throw new ReceiverEntryError('event-file-too-large');
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(eventPath, 'utf8'));
  } catch {
    throw new ReceiverEntryError('event-invalid');
  }
  if (!isRecord(parsed)) throw new ReceiverEntryError('event-invalid');
  const action = parsed.action;
  if (action !== 'created' && action !== 'edited' && action !== 'deleted') throw new ReceiverEntryError('event-invalid');
  const issue = parsed.issue;
  const comment = parsed.comment;
  if (!isRecord(issue) || !isRecord(comment)) throw new ReceiverEntryError('event-invalid');
  if (typeof issue.number !== 'number' || !Number.isSafeInteger(issue.number) || issue.number < 1) throw new ReceiverEntryError('event-invalid');
  if (typeof comment.id !== 'number' || !Number.isSafeInteger(comment.id)) throw new ReceiverEntryError('event-invalid');
  return {
    action,
    issueNumber: issue.number,
    commentId: comment.id,
    // issue_comment 对 PR 也触发：workflow 层已排除，入口再作防御性核对。
    isPullRequest: issue.pull_request !== undefined && issue.pull_request !== null,
  };
}

/** workflow_dispatch 仅作维护者显式补扫：issueNumber 必须显式给出且为正整数。 */
export function readDispatchIssueNumber(env: ReceiverEntryEnv, eventPath: string | undefined): number {
  let raw = env.INPUT_ISSUENUMBER;
  if ((raw === undefined || raw === '') && eventPath) {
    try {
      if (statSync(eventPath).size <= MAX_EVENT_FILE_BYTES) {
        const parsed = JSON.parse(readFileSync(eventPath, 'utf8')) as unknown;
        if (isRecord(parsed) && isRecord(parsed.inputs) && typeof parsed.inputs.issueNumber === 'string') {
          raw = parsed.inputs.issueNumber;
        }
      }
    } catch {
      throw new ReceiverEntryError('dispatch-input-invalid');
    }
  }
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) throw new ReceiverEntryError('dispatch-input-invalid');
  const issueNumber = Number(raw);
  if (!Number.isSafeInteger(issueNumber) || issueNumber < 1) throw new ReceiverEntryError('dispatch-input-invalid');
  return issueNumber;
}

function summarize(report: CloudProcessReport): CloudReceiverEntryOutcome['summary'] {
  return {
    issueNumber: report.issueNumber,
    registered: report.registered,
    processedCount: report.processed.length,
    seq: report.seq,
    stateCommit: report.stateCommit,
  };
}

export async function runCloudWorkReceiverEntry(options: {
  env: ReceiverEntryEnv;
  log?: (line: string) => void;
  /** 测试注入点；生产缺省为 GitHub REST 适配器。 */
  createAdapter?: (input: { config: CloudWorkReceiverConfig; token: string }) => CloudWorkReceiverAdapter;
  fetchImpl?: typeof globalThis.fetch;
  /** 测试注入点；生产缺省为真实时钟（期限/有效期判定不信任事件或评论自报时间）。 */
  now?: () => number;
  /** Isolated test seam for the actual checkout fact; production reads git HEAD. */
  checkoutSha?: () => string;
}): Promise<CloudReceiverEntryOutcome> {
  const emit = options.log ?? ((line: string) => { writeSync(1, `${line}\n`); });
  try {
    const env = options.env;
    const configPath = env.OPTRACALL_CONFIG_PATH || path.join(env.GITHUB_WORKSPACE || '.', DEFAULT_CONFIG_PATH);
    let config: CloudWorkReceiverConfig;
    if (env.OPTRACALL_RECEIVER_CONFIG_JSON !== undefined) {
      try { config = parseCloudReceiverConfigurationJson(env.OPTRACALL_RECEIVER_CONFIG_JSON); }
      catch { throw new ReceiverEntryError('config-invalid'); }
    } else config = loadCloudReceiverConfig(configPath);
    let checkoutSha: string;
    try { checkoutSha = options.checkoutSha ? options.checkoutSha() : execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: env.GITHUB_WORKSPACE || process.cwd(), encoding: 'utf8', maxBuffer: 256 }).trim(); }
    catch { throw new ReceiverEntryError('code-version-mismatch'); }
    let token = assertReceiverRunEnvironment(env, config, checkoutSha);
    let writerId = config.trustedWriterIds[0];
    const runId = env.GITHUB_RUN_ID;
    if (!runId) throw new ReceiverEntryError('event-invalid');

    let task: { kind: 'comment'; issueNumber: number; commentId: number; envelope: 'created' | 'edited' | 'deleted' }
      | { kind: 'rescan'; issueNumber: number };
    if (env.GITHUB_EVENT_NAME === 'issue_comment') {
      const event = readIssueCommentEventFile(env.GITHUB_EVENT_PATH ?? '');
      if (event.isPullRequest) {
        // PR 评论不是云端工单输入：防御性跳过，零写入零确认。
        emit('skipped: pull-request');
        return { status: 'skipped', exitCode: 0, reason: 'pull-request' };
      }
      task = { kind: 'comment', issueNumber: event.issueNumber, commentId: event.commentId, envelope: event.action };
    } else if (env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
      task = { kind: 'rescan', issueNumber: readDispatchIssueNumber(env, env.GITHUB_EVENT_PATH) };
    } else {
      throw new ReceiverEntryError('unexpected-event');
    }

    if ([env.OPTRACALL_RECEIVER_APP_ID, env.OPTRACALL_RECEIVER_INSTALLATION_ID, env.OPTRACALL_RECEIVER_APP_PRIVATE_KEY].some(value => value !== undefined && value !== '')) {
      try { const app = await createReceiverAppToken({ appId: env.OPTRACALL_RECEIVER_APP_ID ?? '', installationId: env.OPTRACALL_RECEIVER_INSTALLATION_ID ?? '', privateKey: env.OPTRACALL_RECEIVER_APP_PRIVATE_KEY ?? '', config, ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}) }); token = app.token; writerId = app.writerId; }
      catch { throw new ReceiverEntryError('app-auth-invalid'); }
    }
    const adapter = options.createAdapter
      ? options.createAdapter({ config, token })
      : createGitHubRestAdapter({ token, evidenceToken: env.OPTRACALL_RECEIVER_READ_TOKEN || undefined, repository: config.repository, receiverConfig: config, writerId, emitFinalization: emit, ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}) });
    const receiver = new CloudWorkReceiver(options.now ? { ...config, now: options.now } : config, adapter);
    const report = task.kind === 'comment'
      ? await receiver.handleIssueCommentEvent({ issueNumber: task.issueNumber, commentId: task.commentId, envelope: task.envelope, runId })
      : await receiver.rescanIssue({ issueNumber: task.issueNumber, runId });

    const summary = summarize(report);
    emit(`issue=${report.issueNumber} registered=${String(report.registered)} processed=${report.processed.length} seq=${report.seq ?? '-'} commit=${report.stateCommit ?? '-'}`);
    for (const item of report.processed) {
      // 只输出稳定 ID 与固定枚举；不回显 requestId/正文等未信任文本。
      emit(`comment=${item.commentId} outcome=${item.outcome}${item.action ? ` action=${item.action}` : ''}${item.reason ? ` reason=${item.reason}` : ''}`);
    }
    if (report.skippedReason === 'run-identity-invalid') {
      // 写者/workflow/代码版本证明不可得：失败关闭，等待维护者核定，不降级处理。
      emit('failed: run-identity-invalid');
      return { status: 'failed', exitCode: 1, reason: 'run-identity-invalid', summary };
    }
    if (report.skippedReason) {
      // 普通 Issue 评论（非工单/不存在/发布者不符）：按 skipped 正常退出，零写入。
      emit(`skipped: ${report.skippedReason}`);
      return { status: 'skipped', exitCode: 0, reason: report.skippedReason, summary };
    }
    return { status: 'processed', exitCode: 0, summary };
  } catch (error) {
    const diagnostic = failureDiagnostic(error);
    // 只输出白名单分类、阶段与数字状态；不回显任意错误消息、URL 或正文。
    emit(`failed: ${diagnostic.reason}${diagnostic.stage ? ` stage=${diagnostic.stage}` : ''}${diagnostic.httpStatus === undefined ? '' : ` http=${diagnostic.httpStatus}`}`);
    return { status: 'failed', exitCode: 1, reason: diagnostic.reason, ...(diagnostic.stage ? { stage: diagnostic.stage } : {}), ...(diagnostic.httpStatus === undefined ? {} : { httpStatus: diagnostic.httpStatus }) };
  }
}

async function main(): Promise<void> {
  const outcome = await runCloudWorkReceiverEntry({ env: process.env as ReceiverEntryEnv });
  process.exitCode = outcome.exitCode;
}

const invokedDirectly = typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  void main();
}
