import { useEffect, useRef, useState } from 'react';
import type { ExternalWorkProposal } from '../external-work-proposal.ts';
import { DEFAULT_EXTERNAL_RESOURCE_POLICY, repositoryVisibilityLabel } from '../external-work-types.ts';
import type { ExternalDisclosure, ExternalRepositoryVisibility } from '../external-work-types.ts';
import {
  authorizeExternalWork, ExternalDispatchRequestError, externalDispatchErrorText, previewExternalWorkOutbound,
  readExternalDisclosureCandidates, readExternalDispatchOptions, setTaskExternalDispatchBinding,
  type ExternalAuthorizeResult, type ExternalDisclosureCandidate, type ExternalDispatchGrantInput, type ExternalDispatchOptions,
  type ExternalOutboundPreviewResult,
} from './external-dispatch-client.ts';
import './external-dispatch.css';
import { externalProposalContextCurrent } from './external-proposal-state.ts';

/**
 * 外派授权抽屉（v0.5 冻结 Demo 授权抽屉的生产实现，E03 重构 + Issue #176 R1 收口）：右侧 540px（≤620px 全宽）。
 * summary/goal/scope/forbidden/criteria 独立可编辑（不把 scope 覆盖为 summary）；
 * 企业按原关联名称默认或选择已有名称（不手填 UUID）；
 * 仓库/账户来自任务可信 GitHub binding（受限会员包消费项目可在抽屉内选择已核验 Host 连接绑定，不启用个人账号工具）；
 * 预览展示 Host 渲染器生成的完整实际出站正文、标题、UTF-8 字节数与 SHA-256，确认时逐字节绑定；
 * 同纪元取消重开保留草稿，权限/绑定纪元变化后保全退役提示且不自动重载旧建议；
 * 内部完成与取消零出站。modal 打开时初始焦点入对话框、Tab 圈定在对话框、背景 inert、Escape 关闭且焦点回触发按钮。
 */

export type ExternalDispatchDrawerProps = {
  open: boolean;
  projectId: string;
  taskId: string;
  taskName: string;
  piece: string;
  proposal?: ExternalWorkProposal;
  proposalPreparedAt?: number;
  /** 仅作 dispatch-options 不可得时的仓库展示回退；可信身份始终来自 Host binding。 */
  repositories?: string[];
  sourceCaseRef?: { caseId: string; issueId: string };
  busy?: boolean;
  factsVersion?: number;
  onClose(): void;
  onChooseInternal(): void;
  onAuthorized(result: ExternalAuthorizeResult): void;
};

const refKey = (ref: { authority: string; id: string; version: string; hash: string }): string => `${ref.authority}/${ref.id}@${ref.version}#${ref.hash}`;
const DEFAULT_CRITERIA = '列出准确差异位置、采用依据及版本、已做/未做/失败/未知事项，并交回可读取的报告正文或固定提交文件。';

/** modal 焦点接管：背景 inert（沿祖先链标记兄弟节点），关闭时仅释放本轮标记的节点。 */
function inertOutside(dialog: HTMLElement): () => void {
  const marked: HTMLElement[] = [];
  for (let node: HTMLElement | null = dialog; node && node !== document.body && node.parentElement; node = node.parentElement) {
    for (const sibling of Array.from(node.parentElement.children) as HTMLElement[]) {
      if (sibling !== node && !sibling.inert) { sibling.inert = true; marked.push(sibling); }
    }
  }
  return () => { for (const element of marked) element.inert = false; };
}

const FOCUSABLE = 'button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';
function containTab(dialog: HTMLElement, event: KeyboardEvent) {
  const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(element => !(element as HTMLButtonElement).disabled && (!element.getClientRects || element.getClientRects().length > 0));
  const first = items[0], last = items[items.length - 1];
  if (!first || !last) { event.preventDefault?.(); dialog.focus?.(); return; }
  const focused = document.activeElement as HTMLElement | null;
  if (!focused || !items.includes(focused)) { event.preventDefault?.(); (event.shiftKey ? last : first).focus?.(); return; }
  if (event.shiftKey && focused === first) { event.preventDefault?.(); last.focus?.(); }
  else if (!event.shiftKey && focused === last) { event.preventDefault?.(); first.focus?.(); }
}

export function ExternalDispatchDrawer({ open, projectId, taskId, taskName, piece, proposal, proposalPreparedAt, repositories, sourceCaseRef, busy, factsVersion, onClose, onChooseInternal, onAuthorized }: ExternalDispatchDrawerProps) {
  const [summary, setSummary] = useState(proposal?.summary ?? piece);
  const [goal, setGoal] = useState(proposal?.goal ?? '');
  const [scope, setScope] = useState(proposal?.scope ?? piece);
  const [forbidden, setForbidden] = useState(proposal?.forbidden ?? '');
  const [criteria, setCriteria] = useState(proposal?.deliveryCriteria ?? DEFAULT_CRITERIA);
  const [expiry, setExpiry] = useState('24');
  const [autoResume, setAutoResume] = useState(true);
  const [options, setOptions] = useState<ExternalDispatchOptions | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [factsReady, setFactsReady] = useState(false);
  const [enterpriseId, setEnterpriseId] = useState('');
  const [repository, setRepository] = useState('');
  const [candidates, setCandidates] = useState<ExternalDisclosureCandidate[]>([]);
  const [candidateFaults, setCandidateFaults] = useState<{ ref: unknown; code: string; detail: string }[]>([]);
  const [catalogState, setCatalogState] = useState<'loading' | 'ok' | 'empty' | 'unavailable' | 'no-enterprise' | 'failed'>('loading');
  const [selected, setSelected] = useState<string[]>([]);
  const selectionInitialized = useRef(false);
  const [retryNonce, setRetryNonce] = useState(0);
  // Issue #167 R3：连接变更只重新 GET 本机事实；序号保证迟到/错版响应不覆盖当前任务的更新事实。
  const [factsNonce, setFactsNonce] = useState(0);
  const factsSequence = useRef(0);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  // Issue #176 F2: Host-rendered exact outbound preview state (title, full body, sha256, bytes).
  const [outboundPreview, setOutboundPreview] = useState<ExternalOutboundPreviewResult | null>(null);
  const [outboundPreviewLoading, setOutboundPreviewLoading] = useState(false);
  const [outboundPreviewError, setOutboundPreviewError] = useState('');
  const [previewNonce, setPreviewNonce] = useState(0);
  const previewSequence = useRef(0);
  // Issue #176 F5: In-drawer Host-only GitHub binding state for restricted member-pack tasks.
  const [hostBindRepo, setHostBindRepo] = useState('');
  const [hostBindingWorking, setHostBindingWorking] = useState(false);
  const [hostBindingError, setHostBindingError] = useState('');
  // Issue #176 F6: Preserve draft across same-epoch cancel/reopen; retire without auto-reloading old proposal on epoch change.
  const draftOwnerRef = useRef(`${projectId}/${taskId}`);
  const [retiredDraftNotice, setRetiredDraftNotice] = useState('');
  const lastEpochKey = useRef<string | null>(null);
  // Hidden session-only retirement: never render or automatically restore old permission content.
  const retiredDraftRef = useRef<unknown>(null);
  const workingRef = useRef(false);
  workingRef.current = working;

  // Reset form ONLY when switching to a different (projectId, taskId), NOT on same-epoch cancel/reopen!
  useEffect(() => {
    const ownerKey = `${projectId}/${taskId}`;
    if (draftOwnerRef.current !== ownerKey) {
      draftOwnerRef.current = ownerKey;
      selectionInitialized.current = false;
      setSummary(proposal?.summary ?? piece);
      setGoal(proposal?.goal ?? '');
      setScope(proposal?.scope ?? piece);
      setForbidden(proposal?.forbidden ?? '');
      setCriteria(proposal?.deliveryCriteria ?? DEFAULT_CRITERIA);
      setExpiry('24');
      setAutoResume(true);
      setSelected([]);
      setRetiredDraftNotice('');
      lastEpochKey.current = null;
      retiredDraftRef.current = null;
      setOutboundPreview(null);
      setOutboundPreviewError('');
      setError('');
    }
  }, [projectId, taskId, proposal, piece]);

  // Clear transient error on reopen while preserving the user's same-epoch draft edits.
  useEffect(() => {
    if (!open) return;
    setError('');
    setHostBindingError('');
  }, [open]);

  // v0.5 E03: trusted drawer inputs — binding/enterprise directory/cloud receiver come from the Host, never typed by hand.
  useEffect(() => {
    setFactsReady(false);
    if (!open) return;
    const controller = new AbortController();
    const sequence = ++factsSequence.current;
    setOptionsError('');
    readExternalDispatchOptions(projectId, taskId, controller.signal)
      .then(value => {
        if (controller.signal.aborted || sequence !== factsSequence.current) return;
        const epochKey = value.memberPackPolicy?.restricted
          ? `${value.memberPackPolicy.permissionDigest}|${value.memberPackPolicy.bindingSelectionDigest ?? ''}` : 'ordinary';
        const initialProposalUnverified = lastEpochKey.current === null && value.memberPackPolicy?.restricted && proposal
          && !externalProposalContextCurrent(proposalPreparedAt, value.memberPackPolicy.contextStartAt);
        if (initialProposalUnverified || lastEpochKey.current !== null && lastEpochKey.current !== epochKey) {
          retiredDraftRef.current = { summary, goal, scope, forbidden, criteria, expiry, autoResume, selected: [...selected] };
          setRetiredDraftNotice('先前草稿已在本次会话中保留并退役；权限或绑定已变化，旧内容不会回填，请按当前权限重新填写。');
          setSummary(''); setGoal(''); setScope(''); setForbidden(''); setCriteria(DEFAULT_CRITERIA);
          setSelected([]); setOutboundPreview(null); setOutboundPreviewError('');
        }
        lastEpochKey.current = epochKey;
        setOptions(value);
        setFactsReady(true);
        setEnterpriseId(value.associatedEnterpriseId ?? (value.enterprises.length === 1 ? value.enterprises[0]!.id : ''));
        setRepository(previous => {
          const available = value.github?.repositories ?? repositories ?? [];
          if (previous && available.includes(previous)) return previous;
          return value.github?.repositories[0] ?? repositories?.[0] ?? '';
        });
        const firstConn = value.availableGithubConnections?.[0];
        if (firstConn && firstConn.repositories.length) {
          setHostBindRepo(previous => (previous && firstConn.repositories.includes(previous) ? previous : firstConn.repositories[0]!));
        }
      })
      .catch(fault => { if (!controller.signal.aborted && sequence === factsSequence.current && (fault as Error).name !== 'AbortError') setOptionsError(externalDispatchErrorText(fault)); });
    return () => controller.abort();
  }, [open, projectId, taskId, retryNonce, factsNonce, factsVersion]);

  // Issue #167 R3：复用既有连接变更事件，只重新读取本机授权事实（不触发 GitHub 进度读取或自动模型）。
  useEffect(() => {
    if (!open || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const refresh = () => setFactsNonce(value => value + 1);
    window.addEventListener('optracall:service-connections-changed', refresh);
    return () => window.removeEventListener('optracall:service-connections-changed', refresh);
  }, [open]);

  // v0.5 E03: exact outward-text candidates from the same qualification seam authorize applies;
  // a read failure stays visible with a retry, never a silent empty list.
  // Issue #176 D03/AC05: restricted zero-excerpt mode never scans or lists disclosure candidates.
  useEffect(() => {
    if (!open) return;
    if (options?.zeroExcerptOnly) {
      setCandidates([]);
      setCandidateFaults([]);
      setSelected([]);
      setCatalogState('empty');
      return;
    }
    const controller = new AbortController();
    setCatalogState('loading');
    readExternalDisclosureCandidates(projectId, taskId, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        setCandidates(value.candidates);
        setCandidateFaults(value.faults);
        setCatalogState(value.candidates.length ? 'ok' : value.catalog === 'ok' ? 'empty' : value.catalog);
        // Only exact sources suggested by the original Agent start selected;
        // a readable catalogue is not disclosure consent. Retry keeps edits.
        const eligible = new Set(value.candidates.map(candidate => refKey(candidate.ref)));
        if (selectionInitialized.current) setSelected(previous => previous.filter(key => eligible.has(key)));
        else setSelected((proposal?.disclosureRefs ?? []).map(refKey).filter(key => eligible.has(key)));
        selectionInitialized.current = true;
      })
      .catch(fault => { if (!controller.signal.aborted && (fault as Error).name !== 'AbortError') { setCandidates([]); setCandidateFaults([]); setCatalogState('failed'); } });
    return () => controller.abort();
  }, [open, projectId, taskId, retryNonce, options?.zeroExcerptOnly]);

  const zeroExcerptOnly = options?.zeroExcerptOnly === true;
  const github = options?.github ?? null;
  const cloudReady = options?.cloudReceiver.ready === true;
  const cloudConfigured = cloudReady || options?.cloudReceiver.configured === true;
  const selectedCandidates = zeroExcerptOnly ? [] : candidates.filter(candidate => selected.includes(refKey(candidate.ref)));
  const sectionsFilled = summary.trim().length > 0 && goal.trim().length > 0 && scope.trim().length > 0 && forbidden.trim().length > 0 && criteria.trim().length > 0;
  const memberPolicyReady = !options?.memberPackPolicy?.restricted || options.memberPackPolicy.allowed;
  // Issue #167 R1：仓库可见性只来自 Host 事实；没有事实就是未知，绝不回退 private。
  const fact = options?.repositoryFacts?.find(item => item.stableId === repository);
  const visibility: ExternalRepositoryVisibility = fact?.visibility ?? 'unknown';
  const visibilityText = repositoryVisibilityLabel(visibility);
  const capabilityHint = visibility === 'unknown' && fact?.reason === 'repository_metadata_capability_missing'
    ? '当前已核验连接不包含仓库元数据读取能力（旧连接）；请在连接配置中重新核验后再确认外派，产品不会自动扩大权限。'
    : '';

  // Issue #176 F2: On restricted zero-excerpt tasks, fetch exact Host-rendered outbound Issue title,
  // body, SHA-256, and UTF-8 bytes whenever draft inputs are complete so the user confirms exact bytes.
  const selectedKeysSignature = selectedCandidates.map(c => `${refKey(c.ref)}:${c.sha256}`).join(',');
  useEffect(() => {
    if (!open || !factsReady || !zeroExcerptOnly || !cloudConfigured || !sectionsFilled || !enterpriseId || !repository || !github || !memberPolicyReady) {
      setOutboundPreview(null);
      setOutboundPreviewError('');
      setOutboundPreviewLoading(false);
      return;
    }
    const controller = new AbortController();
    const seq = ++previewSequence.current;
    setOutboundPreviewLoading(true);
    setOutboundPreview(null);
    setOutboundPreviewError('');
    const validUntil = new Date(Date.now() + Number(expiry) * 3_600_000).toISOString();
    const draftGrant: ExternalDispatchGrantInput = {
      protocol: 'optracall-work/v2',
      goal,
      scope,
      forbidden,
      allowedExecutors: [github.accountId],
      allowedGitHubAccounts: [github.accountId],
      repository: { stableId: repository, visibility },
      connection: { stableId: github.connectionId, accountId: github.accountId },
      enterpriseId,
      assetRefs: [],
      inputs: [],
      disclosures: [],
      validUntil,
      summary,
      deliveryCriteria: criteria,
      autoResumeAllowed: autoResume,
      ...(sourceCaseRef ? { sourceCaseRef } : {}),
    };
    previewExternalWorkOutbound(projectId, taskId, draftGrant, controller.signal)
      .then(result => {
        if (controller.signal.aborted || seq !== previewSequence.current) return;
        setOutboundPreview(result.preview);
        setOutboundPreviewError('');
      })
      .catch(fault => {
        if (controller.signal.aborted || seq !== previewSequence.current || (fault as Error).name === 'AbortError') return;
        setOutboundPreview(null);
        setOutboundPreviewError(externalDispatchErrorText(fault));
      })
      .finally(() => {
        if (!controller.signal.aborted && seq === previewSequence.current) setOutboundPreviewLoading(false);
      });
    return () => controller.abort();
  }, [open, factsReady, projectId, taskId, summary, goal, scope, forbidden, criteria, enterpriseId, repository, visibility, github?.connectionId, github?.accountId, expiry, autoResume, zeroExcerptOnly, cloudConfigured, memberPolicyReady, selectedKeysSignature, previewNonce]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = typeof document.querySelector === 'function' ? document.querySelector<HTMLElement>('[data-ed-dialog="authorize"]') : null;
    if (!dialog) return previous ? () => { previous.focus?.(); } : undefined;
    const releaseInert = inertOutside(dialog);
    const field = dialog.querySelector<HTMLElement>('[data-ed-autofocus]');
    const initial = field?.getClientRects?.().length ? field : dialog;
    initial.focus?.();
    return () => { releaseInert(); previous?.focus?.(); };
  }, [open]);
  useEffect(() => {
    if (!open || !factsReady || typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
    const dialog = document.querySelector<HTMLElement>('[data-ed-dialog="authorize"]');
    if (dialog && document.activeElement === dialog) dialog.querySelector<HTMLElement>('[data-ed-autofocus]')?.focus();
  }, [open, factsReady]);
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const onKey = (event: unknown) => {
      const keyEvent = event as { key?: string; shiftKey?: boolean; preventDefault?(): void };
      if (keyEvent.key === 'Escape') { if (!working) onClose(); return; }
      if (keyEvent.key !== 'Tab' || typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
      const dialog = document.querySelector<HTMLElement>('[data-ed-dialog="authorize"]');
      if (dialog) containTab(dialog, keyEvent as unknown as KeyboardEvent);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, working, onClose]);
  if (!open) return null;

  const previewGateReady = !zeroExcerptOnly || (Boolean(outboundPreview) && !outboundPreviewLoading && !outboundPreviewError);
  const ready = factsReady && sectionsFilled && Boolean(enterpriseId) && Boolean(repository) && Boolean(github) && cloudConfigured && memberPolicyReady && previewGateReady;
  const resourcePolicy = DEFAULT_EXTERNAL_RESOURCE_POLICY;
  const verifiedGithubConn = options?.availableGithubConnections?.[0] ?? null;

  const bindHostGithub = async (enabled: boolean) => {
    if (hostBindingWorking) return;
    setHostBindingWorking(true);
    setHostBindingError('');
    try {
      if (enabled) {
        if (!verifiedGithubConn) {
          setHostBindingError('当前没有已核验的 GitHub 连接；请先在系统设置中核验 GitHub 连接（不启用个人账号工具）。');
          return;
        }
        const repos = hostBindRepo ? [hostBindRepo] : verifiedGithubConn.repositories.slice(0, 1);
        if (!repos.length) {
          setHostBindingError('已核验 GitHub 连接缺少可用仓库范围；请在连接设置中核对仓库授权。');
          return;
        }
        const scopes = verifiedGithubConn.scopes.length ? verifiedGithubConn.scopes : ['read', 'write'];
        await setTaskExternalDispatchBinding(projectId, taskId, {
          enabled: true,
          expectedConnectionRevision: verifiedGithubConn.revision,
          scopes,
          repositories: repos,
        });
      } else {
        await setTaskExternalDispatchBinding(projectId, taskId, { enabled: false });
      }
      setFactsNonce(value => value + 1);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('optracall:service-connections-changed'));
      }
    } catch (fault) {
      setHostBindingError(externalDispatchErrorText(fault));
    } finally {
      setHostBindingWorking(false);
    }
  };

  const confirm = async () => {
    if (working || !factsReady) return;
    if (!summary.trim() || !goal.trim() || !scope.trim() || !forbidden.trim() || !criteria.trim()) { setError('请先填写完整的工单标题/摘要、业务目标、工作片段、禁做事项与验收标准；均不能为空。'); return; }
    if (!github) { setError(zeroExcerptOnly ? '本任务还没有已核验的 Host 外派连接绑定；请在上方直接绑定已核验 GitHub 连接（不启用个人账号工具），再确认外派。' : '本任务还没有已核验的 GitHub 协作绑定；请先在右栏任务账号连接开启，再确认外派。'); return; }
    if (!enterpriseId) { setError('外派授权需要明确的企业范围；请选择已有企业（不手填 UUID），未关联时确认后将经原企业入口关联。'); return; }
    if (!repository) { setError('还没有可选的可信仓库；请先核对 GitHub 仓库授权范围。'); return; }
    if (!cloudConfigured) { setError('云端接单器未配置，新外派暂被阻断；内部完成与本地资产读取不受影响。'); return; }
    if (zeroExcerptOnly && !outboundPreview) { setError('请等待 Host 生成完整出站正文预览并核对后再确认。'); return; }
    setWorking(true); setError('');
    const disclosures: ExternalDisclosure[] = zeroExcerptOnly ? [] : selectedCandidates.map(candidate => ({
      source: { authority: candidate.ref.authority, id: candidate.ref.id, version: candidate.ref.version, hash: candidate.ref.hash },
      text: candidate.text,
      sha256: candidate.sha256,
    }));
    const grant: ExternalDispatchGrantInput = {
      protocol: 'optracall-work/v2',
      goal: zeroExcerptOnly ? goal : goal.trim(),
      scope: zeroExcerptOnly ? scope : scope.trim(),
      forbidden: zeroExcerptOnly ? forbidden : forbidden.trim(),
      allowedExecutors: [github.accountId],
      allowedGitHubAccounts: [github.accountId],
      repository: { stableId: repository, visibility },
      connection: { stableId: github.connectionId, accountId: github.accountId },
      enterpriseId,
      assetRefs: [],
      inputs: [],
      disclosures,
      validUntil: outboundPreview ? outboundPreview.confirmedOutbound.validUntil : new Date(Date.now() + Number(expiry) * 3_600_000).toISOString(),
      summary: zeroExcerptOnly ? summary : summary.trim(),
      deliveryCriteria: zeroExcerptOnly ? criteria : criteria.trim(),
      autoResumeAllowed: autoResume,
      ...(outboundPreview ? { confirmedOutbound: outboundPreview.confirmedOutbound } : {}),
      ...(sourceCaseRef ? { sourceCaseRef } : {}),
    };
    try { onAuthorized(await authorizeExternalWork(projectId, taskId, grant)); }
    catch (fault) {
      setError(externalDispatchErrorText(fault));
      // Issue #167 R6.1 / #176 F2: facts or outbound preview changed — refresh so user confirms exact fresh bytes.
      if (fault instanceof ExternalDispatchRequestError && (fault.code === 'external_repository_visibility_changed' || fault.code === 'external_outbound_preview_mismatch')) {
        setFactsNonce(value => value + 1);
        setPreviewNonce(value => value + 1);
      }
    }
    finally { setWorking(false); }
  };
  const enterpriseName = options?.enterprises.find(item => item.id === enterpriseId)?.name;
  return <div className="ed-drawer-backdrop" role="presentation">
    <section className="ed-drawer" role="dialog" aria-modal="true" aria-label="确认外派范围" data-ed-dialog="authorize" tabIndex={-1}>
      <header className="ed-drawer-head">
        <div><h2>确认 GitHub 外派范围</h2><p>由获准 GitHub 账户认证领取，成果交回原任务核验。</p></div>
        <button type="button" className="icon-button" aria-label="关闭抽屉" disabled={working} onClick={onClose}>×</button>
      </header>
      <div className="ed-drawer-body">
        <div className="ed-callout">确认前取消是零外部动作且保留当前草稿；只有确认后才会创建外派授权。已外发内容不可凭撤销追回。</div>
        {retiredDraftNotice && <p className="ed-callout amber" data-tone="amber" data-testid="ed-draft-retired-notice" role="status">{retiredDraftNotice}</p>}
        {options && !cloudConfigured && <p className="ed-callout amber" data-tone="amber">云端接单器未就绪（{options.cloudReceiver.reason === 'cloud_receiver_not_configured' ? '尚未完成一次性接入' : options.cloudReceiver.reason ?? '原因未知'}）：新外派暂被阻断；在 OptraCall 内完成与本地资产读取不受影响。</p>}
        {optionsError && <p className="ed-notice" data-tone="error" role="alert">授权选项读取失败：{optionsError}<button type="button" className="text-button" onClick={() => setRetryNonce(value => value + 1)}>重试</button></p>}
        {!factsReady && !optionsError && <p className="ed-muted" role="status">正在核对当前权限与连接，草稿暂不展示…</p>}
        {factsReady && <fieldset className="ed-draft-fields">
        <div className="ed-form-field">
          <label htmlFor="ed-summary">工单标题 / 摘要（summary）</label>
          <textarea id="ed-summary" data-ed-autofocus value={summary} rows={2} maxLength={4000} onChange={event => setSummary(event.target.value)} placeholder={`为「${taskName}」写下简明的 GitHub 工单标题`} />
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-goal">业务目标</label>
          <textarea id="ed-goal" value={goal} rows={3} maxLength={4000} onChange={event => setGoal(event.target.value)} placeholder={`为「${taskName}」写下这次外派要达成的业务目标`} />
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-scope">工作片段（scope）</label>
          <textarea id="ed-scope" value={scope} rows={3} maxLength={4000} onChange={event => setScope(event.target.value)} />
          <small className="ed-muted">只处理该片段约定内容；不改生产、不联系客户、不扩范围、不发布正式资产。</small>
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-forbidden">禁做事项</label>
          <textarea id="ed-forbidden" value={forbidden} rows={2} maxLength={4000} onChange={event => setForbidden(event.target.value)} placeholder="明确本次外派禁止的动作（v2 授权必须显式）" />
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-criteria">验收标准</label>
          <textarea id="ed-criteria" value={criteria} rows={2} maxLength={4000} onChange={event => setCriteria(event.target.value)} />
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-enterprise">企业范围</label>
          {options && options.enterprises.length ? <select id="ed-enterprise" value={enterpriseId} onChange={event => setEnterpriseId(event.target.value)}>
            <option value="" disabled>请选择企业</option>
            {options.enterprises.map(item => <option key={item.id} value={item.id}>{item.name}{item.id === options.associatedEnterpriseId ? '（当前项目关联）' : ''}</option>)}
          </select> : <p className="ed-callout amber" data-tone="amber">还没有可用企业；请先在原企业入口创建并关联项目，再确认外派。此处不手填 UUID。</p>}
          <small className="ed-muted">名称仅展示，服务器端以企业 ID 绑定；项目未关联时确认后将经原关联入口关联，既有关联不同会被拒绝。</small>
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-repository">{zeroExcerptOnly ? 'GitHub 仓库（Host 已核验外派连接，不启用个人工具）' : 'GitHub 仓库（来自任务可信连接）'}</label>
          {github && github.repositories.length ? <>
            <select id="ed-repository" value={repository} onChange={event => setRepository(event.target.value)}>
              {github.repositories.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            {zeroExcerptOnly && (
              <div className="ed-actions" style={{ marginTop: 6 }} data-testid="ed-host-binding-controls">
                {verifiedGithubConn && verifiedGithubConn.repositories.length > 0 && (
                  <>
                    <select aria-label="切换 Host 外派绑定仓库" value={hostBindRepo} onChange={event => setHostBindRepo(event.target.value)} disabled={hostBindingWorking}>
                      {verifiedGithubConn.repositories.map(item => <option key={item} value={item}>{item}</option>)}
                    </select>
                    <button type="button" className="text-button" disabled={hostBindingWorking || !hostBindRepo} onClick={() => void bindHostGithub(true)}>更新 Host 绑定仓库</button>
                  </>
                )}
                <button type="button" className="text-button" disabled={hostBindingWorking} onClick={() => void bindHostGithub(false)}>解绑 Host 外派连接</button>
              </div>
            )}
          </> : zeroExcerptOnly ? (
            <div data-testid="ed-host-binding-setup">
              {verifiedGithubConn ? (
                <div className="ed-callout amber" data-tone="amber">
                  <p>本任务尚未绑定 Host 外派连接（个人账号工具保持停用）。请直接选择下方已核验连接绑定到本任务：</p>
                  <p className="ed-muted">已核验账户：{verifiedGithubConn.accountLabel ? `${verifiedGithubConn.accountLabel} · ` : ''}{verifiedGithubConn.accountId}</p>
                  {verifiedGithubConn.repositories.length > 0 ? (
                    <div className="ed-actions" style={{ marginTop: 6 }}>
                      <select id="ed-host-bind-repo" aria-label="选择 Host 外派绑定仓库" value={hostBindRepo} onChange={event => setHostBindRepo(event.target.value)} disabled={hostBindingWorking}>
                        {verifiedGithubConn.repositories.map(item => <option key={item} value={item}>{item}</option>)}
                      </select>
                      <button type="button" className="secondary-button" data-testid="ed-host-bind-submit" disabled={hostBindingWorking || !hostBindRepo} onClick={() => void bindHostGithub(true)}>{hostBindingWorking ? '正在绑定…' : '绑定到本任务（仅 Host 外派）'}</button>
                    </div>
                  ) : <p className="ed-muted">该已核验连接尚未配置仓库范围，请先在系统连接设置中核对仓库权限。</p>}
                </div>
              ) : (
                <p className="ed-callout amber" data-tone="amber">当前系统还没有已核验的 GitHub 连接；请先在系统设置中核验 GitHub 连接（不启用个人账号工具），再返回此处绑定到本任务。</p>
              )}
            </div>
          ) : (
            <p className="ed-callout amber" data-tone="amber">本任务还没有已核验的 GitHub 协作绑定；请先在右栏任务账号连接开启，再确认外派。</p>
          )}
          {hostBindingError && <p className="ed-notice" data-tone="error" role="alert">{hostBindingError}</p>}
          {github && github.repositories.length > 0 && <p className="ed-muted" data-testid="ed-repository-visibility">可见性：{visibilityText}<small>（Host 按可信连接读取实际 repository 元数据；未能核实即未知，不猜 private）</small>{capabilityHint && <><br /><span data-testid="ed-repository-capability-hint" className="ed-notice amber" data-tone="amber" role="status">{capabilityHint}</span></>}</p>}
          {github && <p className="ed-muted">允许账户：{github.accountLabel ? `${github.accountLabel} · ` : ''}{github.accountId}（可信连接绑定，不接受自报名称）</p>}
        </div>
        <div className="ed-form-field">
          {zeroExcerptOnly ? (
            <>
              <strong>外发摘录：0 条（仅支持零摘录）</strong>
              <p className="ed-muted" data-testid="ed-zero-excerpt-locked">受限会员包消费项目本期仅支持零摘录外派，无可选摘录项，不扫描/附加内库目录。</p>
              <div className="ed-callout amber" data-tone="amber">
                零摘录不等于自由文本已自动脱敏。请核对下方完整实际出站正文；发布后不可凭撤权追回。
              </div>
              <p className="ed-muted" data-testid="ed-revoke-cancel-consent">
                <strong>本次确认包含收尾授权：</strong>权限撤回或到期后，本机运行且原连接可用时，Host 自动尝试一次原工单 cancel；失败/UNKNOWN 只记录并等待核对，不盲重发。
              </p>
            </>
          ) : (
            <>
              <strong>可外发披露候选 · 可缩小，零摘录有效</strong>
              {catalogState === 'loading' && <p className="ed-muted" role="status">正在读取可外发候选…</p>}
              {catalogState === 'failed' && <p className="ed-notice" data-tone="error" role="alert">披露候选读取失败；未读到任何正文，不会静默按空处理。<button type="button" className="text-button" onClick={() => setRetryNonce(value => value + 1)}>重试</button></p>}
              {(catalogState === 'empty' || catalogState === 'no-enterprise') && <p className="ed-muted">当前没有可外发的合格资料；零摘录同样可以确认外派，外部执行者将只按工单正文工作。</p>}
              {catalogState === 'unavailable' && <p className="ed-notice" data-tone="error" role="alert">资格目录暂不可读取；请重试。<button type="button" className="text-button" onClick={() => setRetryNonce(value => value + 1)}>重试</button></p>}
              {candidates.map(candidate => <label className="ed-check" key={refKey(candidate.ref)}>
                <input type="checkbox" data-disclosure={refKey(candidate.ref)} checked={selected.includes(refKey(candidate.ref))} onChange={event => setSelected(previous => event.target.checked ? [...previous, refKey(candidate.ref)] : previous.filter(key => key !== refKey(candidate.ref)))} />
                <span>{candidate.title}（版本 {candidate.ref.version}）<small className="ed-muted">确切来源：{candidate.source} · sha256 {candidate.sha256.slice(0, 8)}{candidate.truncated ? ' · 已按 64KiB 截断' : ''}</small><pre className="ed-disclosure-pre">{candidate.text}</pre>{candidate.limitations.map((note, index) => <small className="ed-muted" key={index}>{note}</small>)}</span>
              </label>)}
              {candidateFaults.map((fault, index) => <p className="ed-notice amber" data-tone="amber" key={index} role="status">候选 {fault.ref ? refKey(fault.ref as { authority: string; id: string; version: string; hash: string }) : '目录'} 读取未完成（{fault.code}）：{fault.detail}</p>)}
            </>
          )}
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-expiry">期限</label>
          <select id="ed-expiry" value={expiry} onChange={event => setExpiry(event.target.value)}>
            <option value="24">24 小时或工作结束，以先到为准</option>
            <option value="8">8 小时或工作结束，以先到为准</option>
            <option value="2">2 小时或工作结束，以先到为准</option>
          </select>
        </div>
        <div className="ed-form-field">
          <label className="ed-check" htmlFor="ed-auto-resume">
            <input type="checkbox" id="ed-auto-resume" checked={autoResume} onChange={event => setAutoResume(event.target.checked)} />
            <span>拉取新交付后允许原任务自动核验<small className="ed-muted">关闭后交付保留待处理，可手动请原 Agent 核验单次；两种选择都不引入自动轮询。</small></span>
          </label>
        </div>
        <section className="ed-auth-preview" aria-label="确切内容快照">
          <h3>确切内容快照</h3>
          <dl>
            <div><dt>工单标题</dt><dd>{summary.trim() || '（尚未填写）'}</dd></div>
            <div><dt>业务目标</dt><dd>{goal.trim() || '（尚未填写）'}</dd></div>
            <div><dt>工作片段</dt><dd>{scope.trim() || '（尚未填写）'}</dd></div>
            <div><dt>禁做事项</dt><dd>{forbidden.trim() || '（尚未填写，v2 授权必须显式）'}</dd></div>
            <div><dt>验收标准</dt><dd>{criteria.trim() || '（尚未填写）'}</dd></div>
            <div><dt>企业</dt><dd>{enterpriseName ?? '（尚未选择）'}</dd></div>
            <div><dt>仓库</dt><dd>{repository || '（尚未选择）'} · {visibilityText}</dd></div>
            <div><dt>允许账户</dt><dd>{github ? github.accountId : '（无可信绑定）'}</dd></div>
            <div><dt>资源</dt><dd data-testid="ed-resource-policy">{resourcePolicy.maxWorks} 个工作片段 / {resourcePolicy.windowHours} 小时窗口；较低已批准策略优先；GitHub 费用未知，不猜剩余量。</dd></div>
            <div><dt>期限</dt><dd>{expiry} 小时或工作结束，以先到为准</dd></div>
            <div><dt>自动核验</dt><dd>{autoResume ? '拉取新交付后允许原任务自动核验' : '不自动核验；交付保留待手动处理'}</dd></div>
            {sourceCaseRef && <div><dt>来源 Case</dt><dd>{sourceCaseRef.caseId} / {sourceCaseRef.issueId}</dd></div>}
          </dl>
        </section>
        {zeroExcerptOnly ? (
          <section className="ed-auth-preview" aria-label="完整实际出站正文预览" data-testid="ed-outbound-preview">
            <h3>完整实际出站正文预览（摘录 0 条）</h3>
            {outboundPreviewLoading && <p className="ed-muted" role="status">正在由 Host 渲染完整出站正文与 SHA-256…</p>}
            {outboundPreviewError && <p className="ed-notice" data-tone="error" role="alert">出站正文预览失败：{outboundPreviewError}<button type="button" className="text-button" onClick={() => setPreviewNonce(value => value + 1)}>重试</button></p>}
            {outboundPreview ? (
              <div className="ed-disclosure-preview">
                <p className="ed-muted" data-testid="ed-outbound-meta">
                  <strong>Issue 标题：</strong>{outboundPreview.title}<br />
                  <strong>UTF-8 字节数：</strong>{outboundPreview.bodyBytes} B · <strong>SHA-256：</strong><code>{outboundPreview.bodySha256}</code>
                </p>
                <pre className="ed-disclosure-pre" data-testid="ed-outbound-body">{outboundPreview.body}</pre>
              </div>
            ) : !outboundPreviewLoading && !outboundPreviewError ? (
              <p className="ed-muted">填齐工单标题、四段范围、企业与可信仓库后，此处将展示 Host 逐字节渲染的完整出站 Issue 正文、字节数与 SHA-256。</p>
            ) : null}
          </section>
        ) : (
          <section className="ed-auth-preview" aria-label="确切外发内容预览">
            <h3>确切外发内容预览（{selectedCandidates.length} 条）</h3>
            {selectedCandidates.length ? selectedCandidates.map(candidate => <div className="ed-disclosure-preview" key={refKey(candidate.ref)}>
              <strong>{candidate.title} · 版本 {candidate.ref.version} · sha256 {candidate.sha256.slice(0, 8)}</strong>
              <pre className="ed-disclosure-pre">{candidate.text}</pre>
            </div>) : <p className="ed-muted">零摘录：本次授权不包含任何外发正文；外部执行者只按工单目标/片段/禁做/验收工作。</p>}
          </section>
        )}
        {error && <p className="ed-notice" data-tone="error" role="alert">{error}</p>}
        </fieldset>}
      </div>
      <footer className="ed-drawer-foot">
        <button type="button" className="secondary-button" disabled={working} onClick={onChooseInternal}>在 OptraCall 内完成</button>
        <button type="button" className="secondary-button" disabled={working} onClick={onClose}>取消</button>
        <button type="button" className="primary-button" disabled={!ready || working || Boolean(busy)} onClick={() => void confirm()}>{working ? '正在确认…' : '确认外派，范围内自主推进'}</button>
      </footer>
    </section>
  </div>;
}
