import { useEffect, useState } from 'react';
import type { ExternalWorkProposal } from '../external-work-proposal.ts';
import type { ExternalTaskSummary } from '../external-work-types.ts';
import { TERMINAL_CLOUD_WORK_PHASES } from '../cloud-work-receiver/types.ts';
import { chooseInternalCompletion, cloudPhaseView, externalDispatchErrorText, localTime, memberPackPolicyReasonText, readTaskExternalDispatch, type ExternalWorkSummaryV2Entry, type MemberPackDispatchPolicyView } from './external-dispatch-client.ts';
import type { ExternalProposalErrorView, ExternalProposalStateKind } from './external-proposal-state.ts';
import { externalProposalContextCurrent } from './external-proposal-state.ts';
import { externalWorkStatusView } from './ExternalWorkPanel.tsx';
import './external-dispatch.css';

/**
 * 右栏「工作方式」卡（冻结 Demo collabCard 的生产实现）：
 * 未授权零外部注记；[在 OptraCall 内完成] 主 / [通过 GitHub 外派] 次；
 * 已外派时改为真实台账状态摘要 + 查看协作进展。内部选择仅记录意图，零出站动作。
 * v0.5 E09：已授权 v2 工作显示真实云端主状态（claimed=已领取，待开工 与 running=执行中 分开）
 * 与上次拉取时间（未拉取则「尚未拉取」；本地记录，非实时）；legacy 工作只标注待核对，不拉取。
 * Issue #176 v0.2：受限会员包消费项目清晰呈现资格/被拒原因、个人账号工具禁用与 Host 已核验连接分离、
 * 内部完成常驻，不循环引导去启用个人账号连接。
 */

export type TaskWorkModeCardProps = {
  projectId: string;
  taskId: string;
  proposal?: ExternalWorkProposal;
  proposalPreparedAt?: number;
  /** Issue #167 R2：本轮建议的真实状态；缺省按旧行为（有建议即当作本轮）。 */
  proposalState?: ExternalProposalStateKind;
  proposalError?: ExternalProposalErrorView;
  onPrepare?(): void;
  prepareReady?: boolean;
  busy?: boolean;
  archived?: boolean;
  refreshToken?: number;
  onSummary(summary: ExternalTaskSummary): void;
  onAuthorize(): void;
  onOpenWork(): void;
};

export type TaskRetentionCardProps = {
  taskName: string;
  hasDraft: boolean;
  sourceCase?: { caseId: string; caseTitle?: string };
  onOpenReport(): void;
  onOpenDraft(): void;
  onOpenAssets?(): void;
  onOpenCase?(): void;
};

/**
 * 右栏「本任务保留」卡（Issue #155 首审返工 B3，冻结 Demo 任务页 aside 第二卡）：
 * 原报告／业务草稿／关联 Case 三行均来自真实任务数据，链接只走原返回路径，
 * 不新建权威、不伪造关联。
 */
export function TaskRetentionCard({ taskName, hasDraft, sourceCase, onOpenReport, onOpenDraft, onOpenAssets, onOpenCase }: TaskRetentionCardProps) {
  return <section className="ed-card task-retention-card" aria-label={`本任务保留 · ${taskName}`}>
    <div className="ed-card-head"><h2>本任务保留</h2></div>
    <div className="ed-card-body">
      <div className="ed-list-row"><div><strong>原报告 · 结论与依据</strong><small>沿原任务保存，不被外派覆盖</small></div><button type="button" className="text-button" onClick={onOpenReport}>打开报告 ↗</button></div>
      <div className="ed-list-row"><div><strong>业务草稿</strong><small>{hasDraft ? '草稿已随任务保留；未发送不发布' : '本任务尚无草稿'}</small></div><button type="button" className="text-button" onClick={onOpenDraft}>查看草稿</button></div>
      {onOpenAssets && <div className="ed-list-row"><div><strong>语义与分析依据</strong><small>本地 MCP · 原任务按需查用</small></div><button type="button" className="text-button" onClick={onOpenAssets}>查看依据</button></div>}
      <div className="ed-list-row"><div><strong>{sourceCase ? sourceCase.caseTitle || '关联 Case' : '关联 Case'}</strong><small>{sourceCase ? '来源 Case · 返回时保留页签与焦点' : '未关联 Case；任务仍属于原项目'}</small></div>{sourceCase && onOpenCase && <button type="button" className="text-button" onClick={onOpenCase}>打开 Case</button>}</div>
    </div>
  </section>;
}

export function TaskWorkModeCard({ projectId, taskId, proposal, proposalPreparedAt, proposalState, proposalError, onPrepare, prepareReady = true, busy, archived, refreshToken, onSummary, onAuthorize, onOpenWork }: TaskWorkModeCardProps) {
  const [view, setView] = useState<{ internalChoice: string | null; works: ExternalWorkSummaryV2Entry[] }>();
  const [memberPackPolicy, setMemberPackPolicy] = useState<MemberPackDispatchPolicyView | undefined>();
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [working, setWorking] = useState(false);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readTaskExternalDispatch(projectId, taskId, controller.signal)
      .then(value => { if (!controller.signal.aborted) { setView(value.summary); setMemberPackPolicy(value.memberPackPolicy); setError(''); onSummary(value.summary); } })
      .catch(fault => { if (!controller.signal.aborted && (fault as Error).name !== 'AbortError') setError(externalDispatchErrorText(fault)); });
    return () => controller.abort();
    // onSummary is a state setter from the parent; it stays stable across renders.
  }, [projectId, taskId, nonce, refreshToken]);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const refresh = () => setNonce(value => value + 1);
    window.addEventListener('optracall:service-connections-changed', refresh);
    return () => window.removeEventListener('optracall:service-connections-changed', refresh);
  }, []);
  const activeWorks = view?.works.filter(work => work.status !== 'cancelled') ?? [];
  const latest = activeWorks[activeWorks.length - 1];
  const restrictedMemberPack = memberPackPolicy?.restricted === true;
  if (restrictedMemberPack && proposal && !externalProposalContextCurrent(proposalPreparedAt, memberPackPolicy.contextStartAt)) {
    proposal = undefined;
    proposalState = 'none';
    proposalError = undefined;
  }
  const restrictedDisallowed = restrictedMemberPack && !memberPackPolicy.allowed;
  // v0.5 E09：v2 工作显示云端可信主状态（仅代表上次拉取）；legacy/未拉取回落到台账状态视图。
  const snapshot = latest?.protocol === 'optracall-work/v2' ? latest.cloudPull?.lastSuccess ?? null : null;
  const status = latest ? externalWorkStatusView(latest) : undefined;
  const settled = snapshot?.proofStatus === 'verified' && snapshot.revision === latest?.revision && (TERMINAL_CLOUD_WORK_PHASES as readonly string[]).includes(snapshot.phase);
  const isV2 = latest?.protocol === 'optracall-work/v2';
  const lastPullLine = isV2 ? (snapshot ? `上次拉取：${localTime(snapshot.pulledAt)}；本地记录，非实时。` : '上次拉取：尚未拉取；目前只保存发布回执。') : null;
  const chooseInternal = async () => {
    setWorking(true); setActionError('');
    try { await chooseInternalCompletion(projectId, taskId); setNonce(value => value + 1); }
    catch (fault) { setActionError(externalDispatchErrorText(fault)); }
    finally { setWorking(false); }
  };
  return <section className="ed-card task-work-mode-card" aria-label="工作方式">
    <div className="ed-card-head">
      <h2>{restrictedMemberPack ? '当前工作方式' : '工作方式'}</h2>
      {status
        ? <span className="ed-pill" data-tone={status.tone}>{status.label}</span>
        : restrictedMemberPack
          ? <span className="ed-pill" data-tone={memberPackPolicy.allowed ? (memberPackPolicy.hasHostBinding ? 'green' : 'amber') : 'red'}>{memberPackPolicyReasonText(memberPackPolicy)}</span>
          : view?.internalChoice
            ? <span className="ed-pill" data-tone="gray">内部继续</span>
            : <span className="ed-pill" data-tone="gray">可自主选择</span>}
    </div>
    <div className="ed-card-body">
      {error && <div className="ed-notice" data-tone="error" role="alert">{error}<button type="button" className="text-button" onClick={() => setNonce(value => value + 1)}>重新读取</button></div>}
      {restrictedMemberPack && (
        <p className="ed-muted" data-testid="ed-member-pack-policy-note">
          个人 GitHub、邮件、飞书工具保持停用。系统仅使用 Host 已核验连接，传递这次确认的零摘录工单。
        </p>
      )}
      {status && latest ? <>
        <h3>{latest.summary}</h3>
        {latest.contentMasked && <p className="ed-notice" data-tone="amber" role="status">本地已冻结或权限未核定：原记录保留，不返回未核正文。</p>}
        {latest.protocol !== 'optracall-work/v2' && <p className="ed-muted">旧版工作，待核对/迁移安排；不提供一键拉取。</p>}
        <dl className="ed-meta section-space">
          <div><dt>外派渠道</dt><dd>GitHub Issue{latest.publications.some(item => item.action === 'issue-create' && item.issueId) ? ` · Issue #${latest.publications.find(item => item.action === 'issue-create')!.issueId!}` : ''}</dd></div>
          <div><dt>执行方式</dt><dd>{snapshot?.proofStatus === 'verified' && snapshot.claim ? `上次记录的领取 · ${snapshot.claim.principal}` : !isV2 && latest.claim ? `已领取 · ${latest.claim.principal}` : '已批准可信 GitHub 账户 · 首个有效领取'}</dd></div>
          <div><dt>状态</dt><dd>{status.label} · 交付 {latest.deliveryCount} · 核验 {latest.reviewCount}</dd></div>
        </dl>
        {lastPullLine && <p className="ed-muted section-space">{lastPullLine}</p>}
        <button type="button" className="primary-button section-space" onClick={onOpenWork}>查看协作进展 →</button>
        {settled && <div className="section-space"><p className="ed-muted">这段外派工作已结束，原记录保留。后续工作可继续在本任务内完成；新的外派仍须重新确认范围并核对额度。</p><div className="ed-actions"><button type="button" className="secondary-button" disabled={Boolean(busy) || Boolean(archived) || working} onClick={() => void chooseInternal()}>在 OptraCall 内继续</button><button type="button" className="secondary-button" disabled={Boolean(busy) || Boolean(archived) || working || restrictedDisallowed} onClick={onAuthorize}>确认新的外派片段</button></div>{actionError && <p className="ed-notice" data-tone="error" role="alert">{actionError}</p>}</div>}
      </> : <>
        {proposalState === 'failed'
          ? <>
              <div className="eyebrow">本轮外派建议未准备成功</div>
              <h3>本轮建议未成功，不会用旧建议或成功状态顶替</h3>
              <p className="ed-notice" data-tone="error" role="alert">
                错误码：{proposalError?.code ?? 'external_proposal_unreadable'}
                {proposalError?.field ? ` · 字段：${proposalError.field}` : ''}
                <br />{proposalError?.message ?? '请按原任务真实目标修正参数后重试；Host 不代为推断补造业务内容。'}
              </p>
            </>
          : <>
              <div className="eyebrow">{proposal ? '原任务 Agent 的建议' : '工作安排'}</div>
              <h3>{proposal?.summary ?? '按当前目标选择完成方式'}</h3>
              {proposal && proposalState === 'stale' && <p className="ed-muted" data-testid="ed-proposal-stale">旧建议（非本轮）：这是更早一轮准备的建议，本轮尚未准备成功；确认外派前请先请原 Agent 更新。</p>}
              {!proposal && <p className="ed-muted">尚无已保存的外派建议，可请原任务 Agent 先准备。</p>}
            </>}
        {onPrepare && <button type="button" className="text-button" disabled={!prepareReady || Boolean(busy) || Boolean(archived) || working || restrictedDisallowed} onClick={onPrepare}>{proposal || proposalState === 'failed' ? '请原 Agent 更新建议' : '请原 Agent 准备建议'}</button>}
        {onPrepare && !prepareReady && <p className="ed-muted" role="status">原任务连接就绪后可准备建议。</p>}
        {proposalState === 'failed' && <p className="ed-muted">原任务 Agent 可据上面的错误码与字段自行修正后重试；失败不产生外派授权、工单或额度占用。</p>}
        {restrictedDisallowed && (
          <p className="ed-callout amber" data-tone="amber" data-testid="ed-member-pack-blocked-reason" role="status">
            {memberPackPolicyReasonText(memberPackPolicy)}。可继续在 OptraCall 内完成，无需启用个人账号连接。
          </p>
        )}
        <p>这段工作可借助外部能力。你也可以选择在 OptraCall 内完成；若现有能力不足，我会说明并由你决定。</p>
        <div className="ed-actions section-space">
          <button type="button" className="primary-button" disabled={Boolean(busy) || Boolean(archived) || working} onClick={() => void chooseInternal()}>在 OptraCall 内完成</button>
          <button type="button" className="secondary-button" disabled={Boolean(busy) || Boolean(archived) || working || restrictedDisallowed} onClick={onAuthorize}>{restrictedMemberPack ? '查看外派确认' : '通过 GitHub 外派'}</button>
        </div>
        {view?.internalChoice && <p className="ed-muted section-space">已记录按内部方式继续；这条选择不触发任何外部动作。</p>}
        {actionError && <p className="ed-notice" data-tone="error" role="alert">{actionError}</p>}
        <p className="ed-muted section-space">{restrictedMemberPack ? '第一次发布完整冻结零摘录工单；后续核验保存本地 review 并发送固定控制评论（内部评语不出站）；权限失效时本地冻结并在原连接可用时自动尝试一次 cancel。' : '未授权不发单、不触发外部执行者、不开放外部资产。内部工作沿原权限继续，无需配置任何外派连接。'}</p>
      </>}
    </div>
  </section>;
}
