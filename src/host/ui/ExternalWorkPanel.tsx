import { useEffect, useRef, useState } from 'react';
import type { ExternalWorkSummaryEntry } from '../external-work-types.ts';
import {
  cancelExternalWork, cloudPhaseView, cloudPullFailureLabel, externalDispatchErrorText, localTime,
  pauseExternalResume, preservationLabel, preservationFailureReason, unpreservedCloudDeliveries, pullExternalWork, readTaskExternalDispatch,
  resumeExternalResume, resumePendingLabel, type ExternalDispatchView, type ExternalResumeOutcome,
  type ExternalWorkSummaryV2Entry,
} from './external-dispatch-client.ts';
import './external-dispatch.css';
import { TERMINAL_CLOUD_WORK_PHASES } from '../cloud-work-receiver/types.ts';

/**
 * 外部协作页（冻结 Demo v0.5 `workPage` 的生产实现）：一段工作，始终回到原任务。
 * v0.5 E09 骨架：顶部「GitHub 进展快照」（发布回执＋一键拉取＋上次成功时间/尚未拉取＋非实时声明）、
 * 云端快照分区（phase 主状态/principal/lease/commit/seq/acceptedAt/证明状态）、本地保全与原任务核验分区
 * （preservation/pulledAt 与云端 acceptedAt 分开/late/核验结论/正文前 200 字/单次核验入口）、
 * Issue 预览与 v2 机器段（只读 publicationTemplate）。全部状态来自真实 Host 台账与拉取投影，
 * 打开/聚焦/定时器零自动拉取；失败/取消保留旧快照与时间；legacy work 只标注不拉取。
 */

export type WorkStatusTone = 'green' | 'amber' | 'red' | 'gray';
/** Composed strictly from ledger facts; never a merged success flag. */
export function externalWorkStatusView(entry: ExternalWorkSummaryEntry & Partial<ExternalWorkSummaryV2Entry>): { label: string; tone: WorkStatusTone } {
  if (entry.status === 'cancelled') {
    const published = entry.publications.some(item => ['submitted', 'unknown', 'succeeded'].includes(item.status));
    return { label: !published ? '本地已取消' : entry.cloudPull?.lastSuccess?.proofStatus === 'verified' && entry.cloudPull.lastSuccess.phase === 'cancelled' ? '已取消外派资格' : '取消待核', tone: 'red' };
  }
  if (entry.protocol === 'optracall-work/v2' && entry.cloudPull?.lastSuccess) {
    const snapshot = entry.cloudPull.lastSuccess;
    return snapshot.proofStatus === 'verified' ? cloudPhaseView(snapshot.phase) : { label: '云端状态待核', tone: 'amber' };
  }
  if (entry.stopRequests?.some(item => item.kind === 'cloud-control' && item.status !== 'confirmed')) return { label: '取消请求待核', tone: 'amber' };
  const created = entry.publications.find(item => item.action === 'issue-create');
  if (created && (created.status === 'unknown' || created.status === 'prepared' || created.status === 'submitted')) return { label: '发布待核 · UNKNOWN', tone: 'amber' };
  if (created && created.status === 'rejected') return { label: '发布被拒', tone: 'red' };
  if (!created || created.status !== 'succeeded') return { label: '准备发布', tone: 'gray' };
  if (entry.protocol === 'optracall-work/v2') return { label: '已发布，尚未拉取', tone: 'gray' };
  if (entry.latestReview?.decision === 'accepted') return { label: '已接受', tone: 'green' };
  if (entry.latestReview?.decision === 'needs-supplement') return { label: '需补充', tone: 'amber' };
  if (entry.latestReview?.decision === 'rejected') return { label: '需重派', tone: 'red' };
  if (entry.deliveryCount > entry.reviewCount) return { label: '待验收', tone: 'amber' };
  if (entry.claim && entry.claim.status === 'active') return { label: '执行中', tone: 'green' };
  return { label: '待领取', tone: 'gray' };
}

const isV2 = (work: ExternalWorkSummaryV2Entry): boolean => work.protocol === 'optracall-work/v2';
const shortId = (value: string) => value.length > 18 ? `${value.slice(0, 18)}…` : value;

/** 发布回执行：只陈述台账里的发布事实（Issue #n／修订），不代外部宣称内容。 */
function publicationReceipt(work: ExternalWorkSummaryV2Entry): string {
  const created = work.publications.find(item => item.action === 'issue-create');
  if (created?.status === 'succeeded' && created.issueId) return `已发布回执：Issue #${created.issueId} · 修订 r${work.revision}`;
  if (created && ['unknown', 'prepared', 'submitted'].includes(created.status)) return '发布结果待核 · UNKNOWN：确认前不重复发单，也不盲重发。';
  if (created?.status === 'rejected') return '发布被拒：连接或仓库权限拒绝；原授权不变。';
  return '准备发布，尚无发布回执。';
}

/** 云端主状态的一句话说明（沿冻结 Demo description；未拉取时如实说明只是发布回执）。 */
const phaseDescription = (phase: string | undefined, pulled: boolean): string => {
  if (!pulled) return '仅确认工单已发布，云端最新进展尚未拉取；云端可在本地关闭后继续接单。';
  switch (phase) {
    case 'awaiting-claim': return '截至上次拉取尚无有效领取；GitHub 留言不授予身份或资产权限。';
    case 'claim-pending': return '已收到领取请求，云端尚未作有效确认，执行者不能先开工。';
    case 'claimed': return '云端已确认唯一领取；尚未收到明确开工回执。';
    case 'running': return '截至上次拉取，执行者已报告开工；非实时在线状态，仅代表该次记录。';
    case 'delivered': return '云端已登记交付，文件保全和原 Agent 核验分别记录。';
    case 'accepted': return '云端已登记接受；本地核验结论以原任务为准。';
    case 'rejected': return '云端已登记不接受；产物与理由保留。';
    case 'cancelled': return '云端已结束后续资格；对方进程是否已停仍待核。';
    case 'expired': return '云端资格已到期，历史及按时提交事实仍保留。';
    default: return '云端状态待核定；已保留全部台账事实，不自动重派。';
  }
};

const proofText = (snapshot: { proofStatus: string; proofReason?: string }): string =>
  snapshot.proofStatus === 'verified' ? '写者与版本证明已核验'
  : snapshot.proofStatus === 'unproven' ? `证明不可得，待核${snapshot.proofReason ? `（${snapshot.proofReason}）` : ''}`
  : `证明无效${snapshot.proofReason ? `（${snapshot.proofReason}）` : ''}`;

const reviewLabel = (review: { decision: string } | null | undefined): { label: string; tone: WorkStatusTone } =>
  review?.decision === 'accepted' ? { label: '核验结论：接受', tone: 'green' }
  : review?.decision === 'needs-supplement' ? { label: '核验结论：需补充', tone: 'amber' }
  : review?.decision === 'rejected' ? { label: '核验结论：不接受', tone: 'red' }
  : { label: '核验结论：待核验', tone: 'gray' };

const preservationTone = (preservation: string): WorkStatusTone =>
  preservation === 'preserved' ? 'green' : preservation === 'failed' ? 'red' : preservation === 'pending' ? 'gray' : 'amber';

type TimelineItem = { time: string; label: string; body: string };
const timelineOf = (view: ExternalDispatchView): TimelineItem[] => {
  const items: TimelineItem[] = [];
  for (const work of view.summary.works) {
    items.push({ time: work.createdAt, label: '外派授权已确认', body: `授权版本 ${work.grantVersion} · 工作片段：${work.summary}` });
    for (const publication of work.publications) {
      items.push({ time: publication.updatedAt ?? '', label: publication.control ? `GitHub 控制请求 · ${publication.control.kind}` : publication.action === 'issue-create' ? 'GitHub 工单发布' : 'GitHub 工单追加', body: `${publication.action} · ${publication.status}${publication.issueId ? ` · Issue #${publication.issueId}` : ''}` });
    }
    const pull = work.cloudPull;
    if (pull?.lastSuccess) items.push({ time: pull.lastSuccess.pulledAt, label: '手动拉取成功', body: `云端 commit ${pull.lastSuccess.cloudStateCommit.slice(0, 12)} · seq ${pull.lastSuccess.cloudSeq} · 状态 ${pull.lastSuccess.proofStatus === 'verified' ? cloudPhaseView(pull.lastSuccess.phase).label : '待核声明'}（仅代表该次记录）` });
    if (pull && pull.lastAttempt.status !== 'succeeded') items.push({ time: pull.lastAttempt.finishedAt, label: pull.lastAttempt.status === 'cancelled' ? '拉取已取消' : '拉取失败', body: `${cloudPullFailureLabel(pull.lastAttempt.reason)}旧快照和时间保留。` });
    if (work.claim && (work.protocol !== 'optracall-work/v2' || pull?.lastSuccess?.proofStatus === 'verified')) items.push({ time: work.claim.createdAt ?? '', label: '领取记录', body: `principal ${work.claim.principal} · epoch ${work.claim.epoch} · 租约至 ${work.claim.leaseDeadline}` });
    for (const entry of work.deliveryPreservation ?? []) items.push({ time: entry.pulledAt ?? work.createdAt, label: `本地保全 · ${preservationLabel(entry.preservation, entry.preservationReason)}`, body: `交付 ${shortId(entry.deliveryId)} · 文件 ${entry.files.length} 件${entry.late ? ' · 云端已判迟到' : ''}` });
    for (const stop of work.stopRequests ?? []) items.push({ time: stop.updatedAt, label: stop.kind === 'cloud-control' ? '云端取消请求' : stop.kind === 'local-only' ? '本地未发布授权取消' : '外部进程停止请求', body: stop.status + (stop.kind === 'cloud-control' ? '；云端资格确认与外部进程是否停止分别核对。' : '') });
    if (work.latestReview) items.push({ time: work.latestReview.createdAt ?? '', label: work.latestReview.decision === 'accepted' ? '核验：已接受' : work.latestReview.decision === 'needs-supplement' ? '核验：需补充' : '核验：已拒绝', body: work.latestReview.reason });
  }
  return items.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
};

export type ExternalWorkPanelProps = {
  projectId: string;
  taskId: string;
  taskName: string;
  archived?: boolean;
  panel: string;
  externalCount?: number;
  /** Rework B2: bumped by the snapshot drawer's revoke so the ledger view refreshes from the Host receipt. */
  refreshToken?: number;
  onSwitchPanel(panel: 'chat' | 'report' | 'draft' | 'external' | 'delivery' | 'assets'): void;
  onOpenDrawer(): void;
  /**
   * Rework B2: 查看本次授权 opens the read-only grant snapshot drawer (frozen Demo viewAuth).
   * Optional for legacy mounts; the production App always wires it, so the editable
   * new-dispatch drawer is never reachable from the review entry.
   */
  onOpenGrantSnapshot?(workId: string): void;
};

export function ExternalWorkPanel({ projectId, taskId, taskName, archived, panel, externalCount, refreshToken, onSwitchPanel, onOpenDrawer, onOpenGrantSnapshot }: ExternalWorkPanelProps) {
  const [view, setView] = useState<ExternalDispatchView>();
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState<string>();
  const [nonce, setNonce] = useState(0);
  // v0.5 E09：一键拉取只在点击时发生；同步中禁用按钮并提供取消（客户端断开即取消）。
  const [syncingWork, setSyncingWork] = useState<string | null>(null);
  const pullAbort = useRef<AbortController | null>(null);
  const [resumeOutcome, setResumeOutcome] = useState<ExternalResumeOutcome | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setView(undefined); setError('');
    readTaskExternalDispatch(projectId, taskId, controller.signal)
      .then(value => { if (!controller.signal.aborted) { setView(value); setError(''); } })
      .catch(fault => { if (!controller.signal.aborted && (fault as Error).name !== 'AbortError') setError(externalDispatchErrorText(fault)); });
    return () => controller.abort();
  }, [projectId, taskId, nonce, refreshToken]);
  useEffect(() => () => pullAbort.current?.abort(), []);
  const refresh = () => setNonce(value => value + 1);
  const run = async (operation: () => Promise<unknown>) => {
    setBusy(true); setActionError('');
    try { await operation(); refresh(); }
    catch (fault) { setActionError(externalDispatchErrorText(fault)); }
    finally { setBusy(false); }
  };
  const doPull = async (workId: string) => {
    const ac = new AbortController();
    pullAbort.current = ac; setSyncingWork(workId); setActionError('');
    try {
      await pullExternalWork(projectId, taskId, workId, ac.signal);
      refresh();
    } catch (fault) {
      if (ac.signal.aborted) refresh(); // 取消也是台账事实：刷新后显示「本次拉取已取消」
      else setActionError(externalDispatchErrorText(fault));
    } finally {
      if (pullAbort.current === ac) pullAbort.current = null;
      setSyncingWork(null);
    }
  };
  const verifyWithOriginalAgent = async () => {
    setBusy(true); setActionError('');
    try {
      const value = await resumeExternalResume(projectId, taskId);
      setResumeOutcome(value.resume ?? { dispatched: 0, skipped: 0, pending: [] });
      refresh();
    } catch (fault) { setActionError(externalDispatchErrorText(fault)); }
    finally { setBusy(false); }
  };
  const works = view?.summary.works ?? [];
  const activeWorks = works.filter(work => work.status !== 'cancelled');
  const automaticWorks = activeWorks.filter(work => work.autoResumeAllowed === true && !(work.cloudPull?.lastSuccess?.proofStatus === 'verified' && work.cloudPull.lastSuccess.revision === work.revision && (TERMINAL_CLOUD_WORK_PHASES as readonly string[]).includes(work.cloudPull.lastSuccess.phase)));
  const tabs = [
    { key: 'chat' as const, label: '任务对话', icon: 'pv-chat-icon' },
    { key: 'report' as const, label: '报告与成果', icon: 'pv-paper-icon' },
    { key: 'draft' as const, label: '保留的草稿', icon: undefined },
  ];
  return <div className="external-work-page">
    <div className="external-work-scroll">
      <header className="page-heading external-work-heading">
        <div><p className="eyebrow">EXTERNAL COLLABORATION</p><h2>一段工作，始终回到原任务</h2><p>Host 原子工作台账保存发布、领取、交付和验收状态；GitHub 仅承载通信与证据。云端进展由你一键拉取，本地不默认轮询。</p></div>
        <button type="button" className="text-button" onClick={() => onSwitchPanel('chat')}>← 继续查看原任务</button>
      </header>
      {(error || actionError) && <div className="ed-notice" data-tone="error" role="alert">{actionError || error}<button type="button" className="text-button" onClick={refresh}>刷新台账状态</button></div>}
      {!view && !error && <p className="ed-notice" role="status">正在读取外派台账…</p>}
      {view && !works.length && <section className="ed-card" aria-label="外派建议">
        <div className="ed-card-body">
          <h2>把适合外部能力的片段交出去</h2>
          <p className="ed-lead">{taskName}</p>
          <div className="ed-callout section-space">Agent 会准备、发布、跟进并验收。你只需一次确认业务目标与必要权限；逐条读取、评论和回执由 Agent 在授权范围内处理。未授权不发单、不触发外部执行者。</div>
          <button type="button" className="primary-button" disabled={Boolean(archived) || busy} onClick={onOpenDrawer}>查看外派建议与授权</button>
        </div>
      </section>}
      {view && works.length > 0 && <div className="external-work-grid">
        <div className="ed-stack">
          {works.map(work => {
            const status = externalWorkStatusView(work);
            const v2 = isV2(work);
            const pull = work.cloudPull ?? null;
            const snapshot = pull?.lastSuccess ?? null;
            const attempt = pull?.lastAttempt ?? null;
            const syncing = syncingWork === work.workId;
            const phase = status;
            const executor = snapshot?.proofStatus === 'verified' ? snapshot.claim?.principal ?? null : v2 ? null : work.claim?.principal ?? null;
            const template = work.publicationTemplate ?? work.issuePreview ?? null;
            const deliveries = work.deliveryPreservation ?? [];
            const unpreserved = unpreservedCloudDeliveries(pull);
            return <div className="ed-stack" key={work.workId}>
              {v2 && <section className="ed-card ed-sync-card" aria-label="GitHub 进展快照">
                <div className="ed-card-body">
                  <div className="ed-row-wrap">
                    <h2 className="ed-sync-heading">GitHub 进展快照</h2>
                    <button type="button" className="primary-button" disabled={syncing || Boolean(syncingWork) || !work.publications.some(item => item.action === 'issue-create' && ['succeeded', 'submitted', 'unknown'].includes(item.status))} onClick={() => void doPull(work.workId)}>
                      {syncing ? '正在拉取…' : '拉取 GitHub 最新进展'}
                    </button>
                    {syncing && <button type="button" className="secondary-button" onClick={() => pullAbort.current?.abort()}>取消本次拉取</button>}
                  </div>
                  <p className="ed-muted section-space">
                    {snapshot ? `上次成功拉取：${localTime(snapshot.pulledAt)}（仅代表该次记录，非实时）` : '尚未拉取；目前只保存发布回执。'} 本地不默认轮询。
                  </p>
                  <p className="ed-muted-line">{publicationReceipt(work)}</p>
                  {attempt && attempt.status !== 'succeeded' && <div className="ed-callout amber section-space" data-tone="amber" role="alert">
                    {cloudPullFailureLabel(attempt.reason)} 旧快照和时间保留。
                    {!syncing && <button type="button" className="text-button" disabled={Boolean(syncingWork)} onClick={() => void doPull(work.workId)}>重试</button>}
                  </div>}
                  <div className="ed-row-wrap section-space">
                    <strong>上次取得的外部状态</strong>
                    <span className="ed-pill" data-tone={phase.tone}>{phase.label}</span>
                    <span className="ed-muted">执行者：{executor ?? '尚无已拉取的有效领取'}</span>
                  </div>
                  <p className="ed-status-text">{snapshot && snapshot.proofStatus !== 'verified' ? '云端状态尚未取得完整证明；领取、开工或交付声明待核，不能据此确认资格或自动续接。' : phaseDescription(snapshot?.phase, Boolean(snapshot))}</p>
                  {view.pause && <p className="ed-muted">本地处理：原任务核验已暂停（{view.pause.reason}）。</p>}
                </div>
              </section>}
              {!v2 && <section className="ed-card" aria-label="旧版工作">
                <div className="ed-card-body">
                  <div className="ed-callout amber" data-tone="amber" role="status">旧版工作，待核对/迁移安排</div>
                  <p className="ed-muted">旧版工作不提供一键拉取；历史台账保留可查，不重发、不重放，旧远端入口本期默认不启用。</p>
                </div>
              </section>}
              <section className="ed-card" aria-label={`外派工作 ${work.summary}`}>
                <div className="ed-card-body">
                  <div className="ed-status-heading">
                    <div className="ed-status-symbol" aria-hidden="true">⇄</div>
                    <div>
                      <div className="ed-row-wrap"><h2>{work.summary}</h2><span className="ed-pill" data-tone={status.tone}>{status.label}</span></div>
                      <p className="ed-muted">GitHub Issue 渠道 · 授权版本 {work.grantVersion} · 修订 r{work.revision}</p>
                    </div>
                  </div>
                  {work.contentMasked && (
                    <div className="ed-notice" data-tone="error" data-testid="ed-work-masked-notice" role="status">
                      本地已冻结或权限未核定。云端 claim 可能仍有效；已发字节不能追回，外部进程状态 UNKNOWN。原内容仅保全；Agent、页面、分页和自动续接都不能用只读名义绕过当前资格。
                    </div>
                  )}
                  <dl className="ed-meta section-space">
                    <div><dt>工单</dt><dd>{work.publications.find(item => item.action === 'issue-create')?.issueId ? `GitHub Issue #${work.publications.find(item => item.action === 'issue-create')!.issueId} · 本地修订 r${work.revision}` : '尚未确认发布'}</dd></div>
                    <div><dt>本地保全</dt><dd>{unpreserved.length > 0 && '交付未保全，不能验收。'}{deliveries.length ? `${deliveries.filter(entry => entry.preservation === 'preserved').length}/${deliveries.length} 件已保全${!work.contentMasked && deliveries.some(entry => entry.bodyPreview) ? '，正文可读' : ''}` : unpreserved.length ? '尚无可核验的本地交付。' : '尚未拉取到交付'}</dd></div>
                    <div><dt>原任务核验</dt><dd>{work.latestReview ? `${reviewLabel(work.latestReview).label.replace('核验结论：', '')}${!work.contentMasked && work.latestReview.reason ? ` · ${work.latestReview.reason}` : ''}` : work.deliveryCount > 0 ? '交付已到，尚未核验' : '尚未核验'}</dd></div>
                  </dl>
                  <div className="ed-actions section-space">
                    <button type="button" className="text-button" onClick={() => onSwitchPanel('delivery')}>交付与原 Agent 核验</button>
                    <button type="button" className="text-button" onClick={() => onSwitchPanel('assets')}>查看资产取用</button>
                    <button type="button" className="text-button" onClick={() => onOpenGrantSnapshot ? onOpenGrantSnapshot(work.workId) : onOpenDrawer()}>查看本次授权</button>
                    {work.status === 'authorized' && !archived && !work.stopRequests?.some(item => item.kind === 'cloud-control' && (item.status === 'unknown' || item.status === 'confirmed')) && (confirmCancel === work.workId
                      ? <span className="ed-cancel-confirm">
                          <span className="ed-callout amber" data-tone="amber">取消外派将撤回新的领取与资产访问资格，并记录外部停止请求；外部动作的实际停止状态以台账核定为准，不假称已停止。原任务不受影响。</span>
                          <button type="button" className="secondary-button" disabled={busy} onClick={() => setConfirmCancel(undefined)}>保留外派</button>
                          <button type="button" className="secondary-button ed-danger" disabled={busy} onClick={() => void run(() => cancelExternalWork(projectId, taskId, work.workId, '从原任务取消外派'))}>确认取消外派</button>
                        </span>
                      : <button type="button" className="text-button ed-danger-text" disabled={busy} onClick={() => setConfirmCancel(work.workId)}>{work.stopRequests?.some(item => item.kind === 'cloud-control' && item.status === 'failed') ? '显式重试取消' : '取消外派并撤回访问'}</button>)}
                    {work.stopRequests?.some(item => item.kind === 'cloud-control' && item.status === 'unknown') && <span className="ed-muted" data-testid="ed-cancel-unknown-note">取消出站结果 UNKNOWN，禁止盲重发；请先一键手动拉取核对云端状态。</span>}
                    {work.stopRequests?.some(item => item.kind === 'cloud-control' && item.status !== 'unknown') && <span className="ed-muted">已请求云端结束外派资格；需拉取匹配回执确认。对方进程是否已停另待核，原事实与额度保留。</span>}
                  </div>
                </div>
              </section>
              {v2 && <section className="ed-card" aria-label="云端快照">
                <div className="ed-card-head"><h2>云端快照 · 仅代表上次拉取</h2>{snapshot && <span className="ed-pill" data-tone={phase.tone}>{phase.label}</span>}</div>
                <div className="ed-card-body">
                  {snapshot ? <>
                    <dl className="ed-meta">
                      <div><dt>云端主状态</dt><dd>{phase.label}</dd></div>
                      <div><dt>执行者</dt><dd>{snapshot.claim ? `${snapshot.claim.principal}（claim epoch ${snapshot.claim.epoch}）` : '尚无有效领取'}</dd></div>
                      <div><dt>修订</dt><dd>r{snapshot.revision}</dd></div>
                      <div><dt>领取租约截止</dt><dd>{snapshot.claim ? snapshot.claim.leaseDeadline : '无有效领取租约'}</dd></div>
                      <div><dt>云端状态版本</dt><dd className="ed-mono">commit {snapshot.cloudStateCommit} · seq {snapshot.cloudSeq}</dd></div>
                      <div><dt>云端接受时间</dt><dd>{snapshot.cloudAcceptedAt ? localTime(snapshot.cloudAcceptedAt) : '尚无可信接受回执'}</dd></div>
                      <div><dt>证明状态</dt><dd>{proofText(snapshot)}</dd></div>
                    </dl>
                    <p className="ed-muted section-space">云端是领取/开工/交付/按时性的唯一权威；本地只保存该次读取的投影，绝不用当前时刻改判云端已接受的提交。</p>
                  </> : <p className="ed-muted">尚无云端快照；拉取后仅记录该次读取结果。发布 UNKNOWN 可经拉取只读核定，不自动重发。</p>}
                  {pull?.preserve?.skipped === 'unproven' && <p className="ed-callout amber" data-tone="amber">本轮云端证明不可得，交付未保全（skipped: unproven）；不冒充完整。</p>}
                </div>
              </section>}
              {v2 && <section className="ed-card" aria-label="本地保全与原任务核验">
                <div className="ed-card-head"><h2>本地保全与原任务核验</h2><span className="ed-pill" data-tone="gray">与云端接收分开</span></div>
                <div className="ed-card-body">
                  {unpreserved.map(entry => <div className="ed-callout section-space" data-tone={entry.preservation === 'failed' ? 'red' : 'amber'} role="status" key={entry.deliveryId}>
                    <strong>交付未保全，不能验收</strong>
                    <p>交付 {shortId(entry.deliveryId)} · {preservationFailureReason(entry.reason)}。未登记成功交付，未交原 Agent 核验；既有交付与核验记录保留。</p>
                  </div>)}
                  {deliveries.length ? deliveries.map(entry => {
                    const review = reviewLabel(entry.review);
                    return <div className="ed-delivery-row" key={entry.deliveryId}>
                      <div className="ed-row-wrap">
                        <strong>交付 {shortId(entry.deliveryId)}</strong>
                        <span className="ed-pill" data-tone={preservationTone(entry.preservation)}>{preservationLabel(entry.preservation, entry.preservationReason)}</span>
                        {entry.late && <span className="ed-pill" data-tone="red">云端已判迟到</span>}
                        <span className="ed-pill" data-tone={review.tone}>{review.label}</span>
                      </div>
                      <p className="ed-muted">本地拉取：{entry.pulledAt ? localTime(entry.pulledAt) : '尚未拉取到本地'} · 云端接受：{entry.cloudAcceptedAt ? localTime(entry.cloudAcceptedAt) : '尚无可信接受回执'}</p>
                      <p className="ed-muted">文件 {entry.files.length} 件{entry.links.length ? ` · 仅链接 ${entry.links.length} 条（字节未保全）` : ''}{entry.late ? ' · 迟到交付已隔离保存，不接受、不复活原工作' : ''}</p>
                      {entry.bodyPreview && <details className="ed-preview">
                        <summary>交付正文预览（前 200 字）</summary>
                        <p className="ed-body-pre">{entry.bodyPreview}</p>
                      </details>}
                      {!entry.bodyPreview && <p className="ed-muted">本交付没有已保全的评论正文{entry.preservationReason ? `（${entry.preservationReason}）` : ''}；不宣称已读正文。</p>}
                      {entry.preservation === 'preserved' && !entry.late && work.status !== 'cancelled' && <div className="ed-actions section-space">
                        <button type="button" className="secondary-button" disabled={busy} onClick={() => void verifyWithOriginalAgent()}>用原 Agent 核验此交付</button>
                        <span className="ed-muted">单次手动核验；busy/暂停时保留待处理，不自动重试。</span>
                      </div>}
                    </div>;
                  }) : !unpreserved.length && <p className="ed-muted">尚未拉取到交付；云端交付经拉取保全后在此逐件显示。</p>}
                  {resumeOutcome && <div className="ed-callout section-space" data-tone={resumeOutcome.pending.length ? 'amber' : 'green'} role="status">
                    {resumeOutcome.dispatched > 0 && <span>已请原 Agent 核验：本次派发 {resumeOutcome.dispatched} 条。</span>}
                    {resumeOutcome.skipped > 0 && <span> 已跳过 {resumeOutcome.skipped} 条（已有结论或已处理）。</span>}
                    {resumeOutcome.pending.length > 0 && <span> 保留待处理：{resumeOutcome.pending.map(item => `${shortId(item.deliveryId)} · ${resumePendingLabel(item.reason)}`).join('；')}。等下一次显式触发，不自动重试。</span>}
                    {!resumeOutcome.dispatched && !resumeOutcome.skipped && !resumeOutcome.pending.length && <span>本次没有待核验的交付。</span>}
                  </div>}
                </div>
              </section>}
              {v2 && <section className="ed-card" aria-label="GitHub Issue 预览与交接规则">
                <div className="ed-card-head"><h2>GitHub Issue 预览与交接规则</h2><span className="ed-pill" data-tone="gray">只读</span></div>
                <div className="ed-card-body">
                  {template ? <>
                    <details className="ed-preview">
                      <summary>查看 Issue 与交接规则 · GitHub Issue 预览（修订 r{template.revision} · 只读）</summary>
                      <pre className="ed-disclosure-pre">{template.body}</pre>
                    </details>
                    <p className="ed-muted section-space">正文 sha256：<span className="ed-mono">{template.bodySha256}</span> · 机器段（optracall-work/v2 register）由 Host 按冻结授权确定性生成；claim/deliver 示例只展示字段名与规则，不伪造 requestId。</p>
                  </> : <p className="ed-muted">当前修订没有待发布模板；已发布正文以发布回执与授权快照为准，本页不代外部宣称内容。</p>}
                </div>
              </section>}
            </div>;
          })}
        </div>
        <aside className="ed-stack">
          <section className="ed-card" aria-label="云端与本地分开">
            <div className="ed-card-head"><h2>云端与本地分开</h2></div>
            <div className="ed-card-body">
              <p>领取确认只代表接单；开工另有回执。云端登记交付，不等于文件已在本地保存或原 Agent 已接受。</p>
              <p className="ed-muted section-space">已发送的披露摘录不能凭撤销追回。云端接单不持有原资产库；本期第三方不使用远端 MCP。</p>
            </div>
          </section>
          <section className="ed-card" aria-label="已拉取回执与本地处理记录">
            <div className="ed-card-head"><h2>已拉取回执与本地处理记录</h2></div>
            <div className="ed-card-body">
              {timelineOf(view).map((item, index) => <div className="ed-event" key={`${item.time}-${index}`}>
                <div className="ed-when">{item.time}<span className="ed-source"> · OptraCall Host 台账</span></div>
                <strong>{item.label}</strong>
                <p>{item.body}</p>
              </div>)}
            </div>
          </section>
          <section className="ed-card" aria-label="本 Task 自动续接">
            <div className="ed-card-head"><h2>本 Task 自动续接</h2></div>
            <div className="ed-card-body">
              {!automaticWorks.length ? <p className="ed-muted">当前没有仍在授权中的自动核验。关闭自动核验的交付会保留待处理，可按需请原 Agent 核验单次；拉取本身不调用模型。</p> : view.pause
                ? <p className="ed-callout amber" data-tone="amber">本 Task 自动续接已暂停（{view.pause.reason}）；外部工作及其授权继续有效。这不会停止外部执行者。恢复后仅在授权有效、模型空闲时继续处理。</p>
                : <p className="ed-muted">手动拉取并保全新的交付后，仅对允许自动核验的工作，原任务在空闲且授权有效时另行核验续接。</p>}
              {!archived && automaticWorks.length > 0 && (view.pause
                ? <button type="button" className="secondary-button" disabled={busy} onClick={() => void run(() => resumeExternalResume(projectId, taskId))}>恢复原任务核验</button>
                : <button type="button" className="text-button" disabled={busy || !activeWorks.length} onClick={() => void run(() => pauseExternalResume(projectId, taskId, 'manual'))}>暂停原任务核验</button>)}
            </div>
          </section>
        </aside>
      </div>}
    </div>
  </div>;
}
