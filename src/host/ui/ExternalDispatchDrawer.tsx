import { useEffect, useRef, useState } from 'react';
import type { ExternalWorkProposal } from '../external-work-proposal.ts';
import { DEFAULT_EXTERNAL_RESOURCE_POLICY, repositoryVisibilityLabel } from '../external-work-types.ts';
import type { ExternalDisclosure, ExternalRepositoryVisibility } from '../external-work-types.ts';
import {
  authorizeExternalWork, ExternalDispatchRequestError, externalDispatchErrorText, readExternalDisclosureCandidates, readExternalDispatchOptions,
  type ExternalAuthorizeResult, type ExternalDisclosureCandidate, type ExternalDispatchGrantInput, type ExternalDispatchOptions,
} from './external-dispatch-client.ts';
import './external-dispatch.css';

/**
 * 外派授权抽屉（v0.5 冻结 Demo 授权抽屉的生产实现，E03 重构）：右侧 540px（≤620px 全宽）。
 * goal/scope/forbidden/criteria 四段可编辑；企业按原关联名称默认或选择已有名称（不手填 UUID）；
 * 仓库/账户来自任务可信 GitHub binding；披露候选显示确切正文/version/hash，可缩小并实时预览，
 * 零摘录有效；autoResume 默认 true 可关；候选读取失败显示错误与重试，不静默为空；
 * 内部完成与取消零出站。云端接单器未就绪时如实阻断新外派，内部路径不受影响。
 * modal 打开时初始焦点入对话框、Tab 圈定在对话框、背景 inert、Escape 关闭且焦点回触发按钮。
 */

export type ExternalDispatchDrawerProps = {
  open: boolean;
  projectId: string;
  taskId: string;
  taskName: string;
  piece: string;
  proposal?: ExternalWorkProposal;
  /** 仅作 dispatch-options 不可得时的仓库展示回退；可信身份始终来自 Host binding。 */
  repositories?: string[];
  sourceCaseRef?: { caseId: string; issueId: string };
  busy?: boolean;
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

export function ExternalDispatchDrawer({ open, projectId, taskId, taskName, piece, proposal, repositories, sourceCaseRef, busy, onClose, onChooseInternal, onAuthorized }: ExternalDispatchDrawerProps) {
  const [goal, setGoal] = useState(proposal?.goal ?? '');
  const [scope, setScope] = useState(proposal?.scope ?? piece);
  const [forbidden, setForbidden] = useState(proposal?.forbidden ?? '');
  const [criteria, setCriteria] = useState(proposal?.deliveryCriteria ?? DEFAULT_CRITERIA);
  const [expiry, setExpiry] = useState('24');
  const [autoResume, setAutoResume] = useState(true);
  const [options, setOptions] = useState<ExternalDispatchOptions | null>(null);
  const [optionsError, setOptionsError] = useState('');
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
  const workingRef = useRef(false);
  workingRef.current = working;
  useEffect(() => {
    if (!open) return;
    selectionInitialized.current = false;
    setGoal(proposal?.goal ?? ''); setScope(proposal?.scope ?? piece); setForbidden(proposal?.forbidden ?? ''); setCriteria(proposal?.deliveryCriteria ?? DEFAULT_CRITERIA); setExpiry('24'); setAutoResume(true); setError('');
  }, [open]);
  // v0.5 E03: trusted drawer inputs — binding/enterprise directory/cloud receiver come from the Host, never typed by hand.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const sequence = ++factsSequence.current;
    setOptionsError('');
    readExternalDispatchOptions(projectId, taskId, controller.signal)
      .then(value => {
        if (controller.signal.aborted || sequence !== factsSequence.current) return;
        setOptions(value);
        setEnterpriseId(value.associatedEnterpriseId ?? (value.enterprises.length === 1 ? value.enterprises[0]!.id : ''));
        setRepository(previous => {
          const available = value.github?.repositories ?? repositories ?? [];
          if (previous && available.includes(previous)) return previous;
          return value.github?.repositories[0] ?? repositories?.[0] ?? '';
        });
      })
      .catch(fault => { if (!controller.signal.aborted && sequence === factsSequence.current && (fault as Error).name !== 'AbortError') setOptionsError(externalDispatchErrorText(fault)); });
    return () => controller.abort();
  }, [open, projectId, taskId, retryNonce, factsNonce]);
  // Issue #176 F1/AC07: retire draft whenever permissionDigest changes so a revoked/re-granted epoch never auto-loads prior high-privilege draft text.
  const lastPermissionDigest = useRef<string | undefined>(undefined);
  useEffect(() => {
    const digest = options?.memberPackPolicy?.permissionDigest;
    if (!digest) return;
    if (lastPermissionDigest.current !== undefined && lastPermissionDigest.current !== digest) {
      setGoal(proposal?.goal ?? '');
      setScope(proposal?.scope ?? piece);
      setForbidden(proposal?.forbidden ?? '');
      setCriteria(proposal?.deliveryCriteria ?? DEFAULT_CRITERIA);
      setSelected([]);
    }
    lastPermissionDigest.current = digest;
  }, [options?.memberPackPolicy?.permissionDigest, proposal, piece]);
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
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = typeof document.querySelector === 'function' ? document.querySelector<HTMLElement>('[data-ed-dialog="authorize"]') : null;
    if (!dialog) return previous ? () => { previous.focus?.(); } : undefined;
    const releaseInert = inertOutside(dialog);
    const initial = dialog.querySelector<HTMLElement>('[data-ed-autofocus]') ?? dialog;
    initial.focus?.();
    return () => { releaseInert(); previous?.focus?.(); };
  }, [open]);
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
  const zeroExcerptOnly = options?.zeroExcerptOnly === true;
  const github = options?.github ?? null;
  const cloudReady = options?.cloudReceiver.ready === true;
  const cloudConfigured = cloudReady || options?.cloudReceiver.configured === true;
  const selectedCandidates = zeroExcerptOnly ? [] : candidates.filter(candidate => selected.includes(refKey(candidate.ref)));
  const sectionsFilled = goal.trim().length > 0 && scope.trim().length > 0 && forbidden.trim().length > 0 && criteria.trim().length > 0;
  const memberPolicyReady = !options?.memberPackPolicy?.restricted || options.memberPackPolicy.allowed;
  const ready = sectionsFilled && Boolean(enterpriseId) && Boolean(repository) && Boolean(github) && cloudConfigured && memberPolicyReady;
  // Issue #167 R1：仓库可见性只来自 Host 事实；没有事实就是未知，绝不回退 private。
  const fact = options?.repositoryFacts?.find(item => item.stableId === repository);
  const visibility: ExternalRepositoryVisibility = fact?.visibility ?? 'unknown';
  const visibilityText = repositoryVisibilityLabel(visibility);
  const capabilityHint = visibility === 'unknown' && fact?.reason === 'repository_metadata_capability_missing'
    ? '当前已核验连接不包含仓库元数据读取能力（旧连接）；请在连接配置中重新核验后再确认外派，产品不会自动扩大权限。'
    : '';
  const resourcePolicy = DEFAULT_EXTERNAL_RESOURCE_POLICY;
  const confirm = async () => {
    if (working) return;
    if (!goal.trim() || !scope.trim() || !forbidden.trim() || !criteria.trim()) { setError('请先填写完整的业务目标、工作片段、禁做事项与验收标准；四段都不能为空。'); return; }
    if (!github) { setError(zeroExcerptOnly ? '本任务还没有已核验的 Host 外派连接绑定；请先绑定已核验 GitHub 连接（不启用个人账号工具），再确认外派。' : '本任务还没有已核验的 GitHub 协作绑定；请先在右栏任务账号连接开启，再确认外派。'); return; }
    if (!enterpriseId) { setError('外派授权需要明确的企业范围；请选择已有企业（不手填 UUID），未关联时确认后将经原企业入口关联。'); return; }
    if (!repository) { setError('还没有可选的可信仓库；请先核对 GitHub 仓库授权范围。'); return; }
    if (!cloudConfigured) { setError('云端接单器未配置，新外派暂被阻断；内部完成与本地资产读取不受影响。'); return; }
    setWorking(true); setError('');
    const disclosures: ExternalDisclosure[] = zeroExcerptOnly ? [] : selectedCandidates.map(candidate => ({
      source: { authority: candidate.ref.authority, id: candidate.ref.id, version: candidate.ref.version, hash: candidate.ref.hash },
      text: candidate.text,
      sha256: candidate.sha256,
    }));
    const grant: ExternalDispatchGrantInput = {
      protocol: 'optracall-work/v2',
      goal: goal.trim(),
      scope: scope.trim(),
      forbidden: forbidden.trim(),
      allowedExecutors: [github.accountId],
      allowedGitHubAccounts: [github.accountId],
      repository: { stableId: repository, visibility },
      connection: { stableId: github.connectionId, accountId: github.accountId },
      enterpriseId,
      assetRefs: [],
      inputs: [],
      disclosures,
      validUntil: new Date(Date.now() + Number(expiry) * 3_600_000).toISOString(),
      summary: scope.trim(),
      deliveryCriteria: criteria.trim(),
      autoResumeAllowed: autoResume,
      ...(sourceCaseRef ? { sourceCaseRef } : {}),
    };
    try { onAuthorized(await authorizeExternalWork(projectId, taskId, grant)); }
    catch (fault) {
      setError(externalDispatchErrorText(fault));
      // Issue #167 R6.1：确认与 Host 事实不一致/无法核实已被拒绝；重新读取本机事实并重新展示，
      // 让用户对新事实再次确认，而不是拿旧值反复提交。
      if (fault instanceof ExternalDispatchRequestError && fault.code === 'external_repository_visibility_changed') setFactsNonce(value => value + 1);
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
        <div className="ed-callout">确认前取消是零外部动作；只有确认后才会创建外派授权。已外发内容不可凭撤销追回。</div>
        {options && !cloudConfigured && <p className="ed-callout amber" data-tone="amber">云端接单器未就绪（{options.cloudReceiver.reason === 'cloud_receiver_not_configured' ? '尚未完成一次性接入' : options.cloudReceiver.reason ?? '原因未知'}）：新外派暂被阻断；在 OptraCall 内完成与本地资产读取不受影响。</p>}
        {optionsError && <p className="ed-notice" data-tone="error" role="alert">授权选项读取失败：{optionsError}<button type="button" className="text-button" onClick={() => setRetryNonce(value => value + 1)}>重试</button></p>}
        <div className="ed-form-field">
          <label htmlFor="ed-goal">业务目标</label>
          <textarea id="ed-goal" data-ed-autofocus value={goal} rows={3} maxLength={4000} onChange={event => setGoal(event.target.value)} placeholder={`为「${taskName}」写下这次外派要达成的业务目标`} />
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
          <label htmlFor="ed-repository">GitHub 仓库（来自任务可信连接）</label>
          {github && github.repositories.length ? <select id="ed-repository" value={repository} onChange={event => setRepository(event.target.value)}>
            {github.repositories.map(item => <option key={item} value={item}>{item}</option>)}
          </select> : <p className="ed-callout amber" data-tone="amber">本任务还没有已核验的 GitHub 协作绑定；请先在右栏任务账号连接开启，再确认外派。</p>}
          {github && github.repositories.length > 0 && <p className="ed-muted" data-testid="ed-repository-visibility">可见性：{visibilityText}<small>（Host 按可信连接读取实际 repository 元数据；未能核实即未知，不猜 private）</small>{capabilityHint && <><br /><span data-testid="ed-repository-capability-hint" className="ed-notice amber" data-tone="amber" role="status">{capabilityHint}</span></>}</p>}
          {github && <p className="ed-muted">允许账户：{github.accountLabel ? `${github.accountLabel} · ` : ''}{github.accountId}（可信连接绑定，不接受自报名称）</p>}
        </div>
        <div className="ed-form-field">
          {zeroExcerptOnly ? (
            <>
              <strong>外发摘录：0 条（仅支持零摘录）</strong>
              <p className="ed-muted" data-testid="ed-zero-excerpt-locked">受限会员包消费项目本期仅支持零摘录外派，无可选摘录项，不扫描/附加内库目录。</p>
              <div className="ed-callout amber" data-tone="amber">
                零摘录不等于自由文本已自动脱敏。请核对全部正文；发布后不可凭撤权追回。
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
        <section className="ed-auth-preview" aria-label="确切外发内容预览">
          <h3>确切外发内容预览（{selectedCandidates.length} 条）</h3>
          {selectedCandidates.length ? selectedCandidates.map(candidate => <div className="ed-disclosure-preview" key={refKey(candidate.ref)}>
            <strong>{candidate.title} · 版本 {candidate.ref.version} · sha256 {candidate.sha256.slice(0, 8)}</strong>
            <pre className="ed-disclosure-pre">{candidate.text}</pre>
          </div>) : <p className="ed-muted">零摘录：本次授权不包含任何外发正文；外部执行者只按工单目标/片段/禁做/验收工作。</p>}
        </section>
        {error && <p className="ed-notice" data-tone="error" role="alert">{error}</p>}
      </div>
      <footer className="ed-drawer-foot">
        <button type="button" className="secondary-button" disabled={working} onClick={onChooseInternal}>在 OptraCall 内完成</button>
        <button type="button" className="secondary-button" disabled={working} onClick={onClose}>取消</button>
        <button type="button" className="primary-button" disabled={!ready || working || Boolean(busy)} onClick={() => void confirm()}>{working ? '正在确认…' : '确认外派，范围内自主推进'}</button>
      </footer>
    </section>
  </div>;
}
