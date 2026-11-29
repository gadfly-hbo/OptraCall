/**
 * Issue #155 v0.5 E04：固定 Issue/修订正文渲染与发布模板推导
 * （authorization-publish-design §4，protocol-and-ledger-design §2/§3，spec §5/AB07/AB08）。
 *
 * renderExternalWorkIssue 从**冻结授权快照**（WorkGrant + ExternalWork + 可选补充上下文）确定性生成
 * 出站正文：可读授权、每条 disclosure 的来源/版本/hash/确切正文、v2 领取/开工/交付规则与 claim 机器段，
 * 以及一个仅供云端接单器登记的 register 机器段。它绝不引入 localhost MCP、原库地址、完整目录或未确认内容；
 * 超过 200k 字符在渲染阶段（即授权/发布之前）拒绝。
 *
 * register 只是发布者登记，不是外部执行者动作；普通 claim/start/renew/release/deliver 评论规则不变。
 */
import { createHash } from 'node:crypto';
import { ExternalWorkError, externalAssetRefText } from './external-work-types.ts';
import type { ExternalDeliveryRef, ExternalWork, ReviewDecision, WorkGrant } from './external-work-types.ts';
import { parseOptraCallWorkV2Register, serializeExternalWorkV2Register } from './external-work-v2.ts';
import type { ExternalWorkV2Register, ExternalWorkV2RegisterDisclosure } from './external-work-v2.ts';

export const MAX_EXTERNAL_ISSUE_BODY_CHARS = 200_000;
export type ExternalWorkIssueAction = 'issue-create' | 'issue-comment';
export type ExternalWorkIssueSupplement = { fromRevision: number; deliveryId: string; deliveryHash: string; reason: string };
export type ExternalWorkPublicationTemplate = { action: ExternalWorkIssueAction; revision: number; body: string; bodySha256: string };

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const invalid = () => new ExternalWorkError('external_publication_invalid', 400);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A markdown fence strictly longer than any backtick run inside the text, so the body never closes early. */
function fenceFor(text: string): string {
  let longest = 0;
  for (const match of text.matchAll(/`+/g)) longest = Math.max(longest, match[0].length);
  return '`'.repeat(Math.max(3, longest + 1));
}
function boundedText(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.length || value.length > max) throw invalid();
  return value;
}

/** Read-only seams the template derivation needs; satisfied by ExternalWorkStore. */
type TemplateStore = {
  listPublications(workId: string, revision?: number): Promise<Array<{ action: string; revision: number; status: string }>>;
  listReviews(workId: string): Promise<ReviewDecision[]>;
  getDelivery(deliveryId: string): Promise<ExternalDeliveryRef | null>;
};

/**
 * The exact supplement context that promoted `revision`: the latest needs-supplement review whose
 * delivery sits on revision-1. Deterministic and ledger-derived so the publisher and the port render
 * byte-identically. Returns null when the revision was not produced by a supplement.
 */
export async function deriveExternalWorkSupplement(store: Pick<TemplateStore, 'listReviews' | 'getDelivery'>, workId: string, revision: number): Promise<ExternalWorkIssueSupplement | null> {
  if (!Number.isSafeInteger(revision) || revision < 2) return null;
  const reviews = await store.listReviews(workId);
  for (let i = reviews.length - 1; i >= 0; i -= 1) {
    const review = reviews[i]!;
    if (review.decision !== 'needs-supplement') continue;
    const delivery = await store.getDelivery(review.deliveryId);
    if (delivery && delivery.revision === revision - 1) {
      return { fromRevision: revision - 1, deliveryId: review.deliveryId, deliveryHash: review.deliveryHash, reason: review.reason };
    }
  }
  return null;
}

function assertV2(grant: WorkGrant): asserts grant is WorkGrant & { protocol: 'optracall-work/v2'; connection: { stableId: string; accountId: string }; allowedGitHubAccounts: string[]; disclosures: Array<{ source: { authority: string; id: string; version: string; hash: string }; text: string; sha256: string; mediaType?: string }> } {
  if (grant.protocol !== 'optracall-work/v2' || !isRecord(grant.connection) || !Array.isArray(grant.allowedGitHubAccounts) || !Array.isArray(grant.disclosures)) throw invalid();
}

function registerOf(grant: WorkGrant, work: ExternalWork, revision: number): ExternalWorkV2Register {
  assertV2(grant);
  const publisherAccountId = grant.connection.accountId;
  if (!grant.allowedGitHubAccounts.includes(publisherAccountId)) throw invalid();
  const disclosures: ExternalWorkV2RegisterDisclosure[] = grant.disclosures.map(disclosure => ({
    source: { authority: disclosure.source.authority, id: disclosure.source.id, version: disclosure.source.version, hash: disclosure.source.hash },
    text: disclosure.text,
    sha256: disclosure.sha256,
    ...(disclosure.mediaType === undefined ? {} : { mediaType: disclosure.mediaType }),
  }));
  return {
    protocol: 'optracall-work/v2', action: 'register',
    workId: work.workId, revision, projectId: grant.projectId, taskId: grant.taskId,
    repository: grant.repository.stableId, publisherAccountId,
    allowedGitHubAccounts: [...grant.allowedGitHubAccounts],
    goal: grant.goal, scope: grant.scope, forbidden: grant.forbidden, criteria: work.deliveryCriteria,
    disclosures, validFrom: grant.validFrom, validUntil: grant.validUntil,
    resourcePolicy: { maxWorks: grant.resourcePolicy.maxWorks, windowHours: grant.resourcePolicy.windowHours },
  };
}

function authorizationSection(grant: WorkGrant, work: ExternalWork, revision: number): string[] {
  assertV2(grant);
  return [
    '## 授权（用户已确认，只读，不随本轮扩大）',
    '',
    `- 业务目标：${grant.goal}`,
    `- 工作片段：${work.summary}`,
    `- 范围：${grant.scope}`,
    `- 禁做：${grant.forbidden}`,
    `- 交付/验收标准：${work.deliveryCriteria}`,
    `- 企业：${grant.enterprise}`,
    `- 仓库：${grant.repository.stableId}（${grant.repository.visibility}）`,
    `- 发布者账户（GitHub 稳定 ID）：${grant.connection.accountId}`,
    `- 允许接单账户（GitHub 稳定 ID）：${grant.allowedGitHubAccounts.join('、')}`,
    `- 有效期：${grant.validFrom} 至 ${grant.validUntil}`,
    `- 资源额度：${grant.resourcePolicy.windowHours} 小时内最多 ${grant.resourcePolicy.maxWorks} 项工作`,
    `- 当前修订：${revision}`,
    `- 授权身份：grantId ${grant.grantId} · grantVersion ${grant.grantVersion} · workId ${work.workId}`,
  ];
}

function disclosureSection(grant: WorkGrant): string[] {
  assertV2(grant);
  const disclosures = grant.disclosures;
  const lines = [`## 授权外发摘录（${disclosures.length} 条）`, ''];
  if (!disclosures.length) {
    lines.push('本次授权为零摘录：没有额外正文被批准外发，执行者只能依据本工单可读授权工作。');
    return lines;
  }
  lines.push('以下每条摘录都是用户确认、允许逐字节发到 GitHub 的确切内容，附准确来源/版本/hash；未列出的内容一律未获授权外发。');
  disclosures.forEach((disclosure, index) => {
    const fence = fenceFor(disclosure.text);
    lines.push(
      '',
      `### 摘录 ${index + 1}/${disclosures.length}`,
      `- 来源：${externalAssetRefText(disclosure.source)}`,
      `- 版本：${disclosure.source.version}`,
      `- 来源 hash：${disclosure.source.hash}`,
      `- 正文 sha256：${disclosure.sha256}`,
      ...(disclosure.mediaType === undefined ? [] : [`- 媒体类型：${disclosure.mediaType}`]),
      '- 确切正文：',
      '',
      `${fence}text`,
      disclosure.text,
      fence,
    );
  });
  return lines;
}

function rulesSection(workId: string, revision: number): string[] {
  return [
    '## 领取与交付规则（optracall-work/v2）',
    '',
    '1. 主体身份取自 GitHub API envelope 的稳定账户 ID，正文自报的 principal 无效；只有允许接单账户可领取。',
    `2. claim：新建一条评论，正文含且仅含一个以 optracall-work/v2 标注的机器段，action=claim，携带 workId、revision=${revision}、唯一 requestId；可附仅作审计的 agentInstance。云端裁定唯一有效领取并回 claimId/epoch/leaseDeadline。`,
    '3. start/progress：领取确认后同一 claim/epoch 下新建评论上报；领取只表示"已领取，待开工"，明确开工回执后才显示执行中。',
    '4. renew/release：默认 30 分钟 lease，可续但不超过授权有效期；release 结束占用并保留已发生/UNKNOWN 事实，不自动重派。',
    '5. question：允许账户可有界询问；云端只收件，由原 Agent 在既有确切披露范围内回复。',
    '6. deliver：同一 claim/epoch 下新建评论，携带 deliveryId、facts(done/notDone/failed/unknown) 及文件清单（repo/commit(完整40位hex)/path/bytes/sha256/mediaType）或评论正文来源；按时提交以云端可信 acceptedAt 为准。',
    '7. 每个新请求必须是新建评论；修改/删除已有评论只留痕或冲突，不授新权、不追溯替换既有确认。同 requestId 同完整内容回原回执，任一实质内容不同即冲突。',
    '8. 本工单不提供、也不要求任何 OptraCall 本地/远端资产 MCP、本机服务入口或原项目目录访问；执行者仅依据本工单与上述确切摘录工作，不得据正文访问发布者内部系统。',
    '',
    'claim 机器段内容模板：新建评论时，将下面 JSON 原样放进一个以 optracall-work/v2 标注的三反引号围栏内（替换 requestId 为唯一值），作为评论中唯一的机器段发送。',
    '',
    JSON.stringify({ protocol: 'optracall-work/v2', action: 'claim', workId, revision, requestId: '<替换为唯一 requestId>', agentInstance: '<可选，仅审计>' }),
  ];
}

/**
 * Deterministically render the outbound Issue body (issue-create) or the revision comment body
 * (issue-comment) from the frozen snapshot. The output is byte-stable for identical inputs and ends
 * with exactly one register machine block for the cloud receiver. Throws external_publication_invalid
 * on any structural misuse or when the body would exceed MAX_EXTERNAL_ISSUE_BODY_CHARS.
 */
export function renderExternalWorkIssue(grant: WorkGrant, work: ExternalWork, revision: number, action: ExternalWorkIssueAction, supplement?: ExternalWorkIssueSupplement): string {
  assertV2(grant);
  if (!Number.isSafeInteger(revision) || revision < 1) throw invalid();
  if (work.grantId !== grant.grantId || work.grantVersion !== grant.grantVersion) throw invalid();
  if (action === 'issue-create') {
    if (supplement !== undefined) throw invalid();
  } else if (action === 'issue-comment') {
    if (!isRecord(supplement as unknown)) throw invalid();
    const context = supplement as ExternalWorkIssueSupplement;
    if (context.fromRevision !== revision - 1) throw invalid();
    if (typeof context.deliveryId !== 'string' || !context.deliveryId.length) throw invalid();
    if (typeof context.deliveryHash !== 'string' || !/^[a-f0-9]{64}$/.test(context.deliveryHash)) throw invalid();
    boundedText(context.reason, 4000);
  } else throw invalid();

  const lines: string[] = [];
  if (action === 'issue-create') {
    lines.push(`# [OptraCall 外派工单] ${work.summary}`, '');
    lines.push('本工单由 OptraCall Host 依据用户已确认的冻结授权快照确定性生成；正文与授权逐字节一致，不含未确认内容。', '');
  } else {
    const context = supplement as ExternalWorkIssueSupplement;
    lines.push(`# [OptraCall 外派工单 · 修订 r${context.fromRevision}→r${revision}] ${work.summary}`, '');
    lines.push('本修订沿同一 Issue 追加，由 Host 依据冻结授权快照与原 Agent 补充结论确定性生成；不扩大目标、范围、执行者、披露或额度。', '');
    lines.push('## 本次修订（needs-supplement）', '');
    lines.push(`- 引用旧交付：${context.deliveryId}（manifest ${context.deliveryHash}）`);
    lines.push(`- 原 Agent 补充要求：${context.reason}`);
    lines.push('- 旧交付与不足保留可回看；旧领取已失去有效资格，新的有效领取按本修订执行。', '');
  }
  lines.push(...authorizationSection(grant, work, revision), '');
  lines.push(...disclosureSection(grant), '');
  lines.push(...rulesSection(work.workId, revision), '');
  lines.push('## 发布者登记（register，仅供云端接单器登记，不是执行者动作）', '');
  lines.push(serializeExternalWorkV2Register(registerOf(grant, work, revision)));

  const body = lines.join('\n');
  if (body.length > MAX_EXTERNAL_ISSUE_BODY_CHARS) throw invalid();
  // Fail closed: the rendered body must read back as exactly one register block. A confirmed excerpt
  // that itself smuggles a line-start v2 machine block would create a second block and is refused here.
  let parsed: ExternalWorkV2Register;
  try { parsed = parseOptraCallWorkV2Register(body); } catch { throw invalid(); }
  if (parsed.revision !== revision || parsed.workId !== work.workId) throw invalid();
  return body;
}

/**
 * The publication the original Agent should send now for the current revision, or null when nothing
 * is pending (legacy work, already-published revision, or no supplement produced this revision).
 */
export async function externalWorkPublicationTemplate(store: TemplateStore, grant: WorkGrant | null, work: ExternalWork): Promise<ExternalWorkPublicationTemplate | null> {
  if (!grant || grant.protocol !== 'optracall-work/v2') return null;
  if (work.status === 'cancelled') return null;
  const publications = await store.listPublications(work.workId);
  const created = publications.find(item => item.action === 'issue-create' && item.status === 'succeeded');
  if (!created) {
    const body = renderExternalWorkIssue(grant, work, work.revision, 'issue-create');
    return { action: 'issue-create', revision: work.revision, body, bodySha256: sha256(body) };
  }
  const publishedRevision = publications.some(item => item.action === 'issue-comment' && item.revision === work.revision && item.status === 'succeeded');
  if (publishedRevision || work.revision <= 1) return null;
  const supplement = await deriveExternalWorkSupplement(store, work.workId, work.revision);
  if (!supplement) return null;
  const body = renderExternalWorkIssue(grant, work, work.revision, 'issue-comment', supplement);
  return { action: 'issue-comment', revision: work.revision, body, bodySha256: sha256(body) };
}
