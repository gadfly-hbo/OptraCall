import { useEffect, useRef, useState } from 'react';
import type { ExternalAssetRef } from '../external-work-types.ts';
import { authorizeExternalWork, externalDispatchErrorText, readExternalAssetCandidates, readExternalDispatchSettings, type ExternalAssetCandidate, type ExternalAuthorizeResult, type ExternalDispatchGrantInput } from './external-dispatch-client.ts';
import './external-dispatch.css';

/**
 * 外派授权抽屉（冻结 Demo 授权抽屉的生产实现）：右侧 540px（≤620px 全宽）。
 * 业务目标可编辑、工作片段只读、接单方式 select（WorkBuddy 未验证禁用、真实联合
 * 验证通过后可选且模式持久）、执行者/仓库按真实任务连接展示、
 * 资产勾选来自真实合格目录（asset-candidates 路由，可缩小，无合格资产如实显示）、
 * 期限 select、确切内容 dl 快照；modal 打开时初始焦点入对话框、Tab 圈定在对话框、
 * 背景 inert、Escape 关闭且焦点回触发按钮。
 */

export type ExternalDispatchDrawerProps = {
  open: boolean;
  projectId: string;
  taskId: string;
  taskName: string;
  piece: string;
  repositories: string[];
  enterprise?: string;
  /** 显式覆盖资产列表；缺省时从真实合格目录读取（R-U1）。 */
  assets?: ExternalAssetRef[];
  sourceCaseRef?: { caseId: string; issueId: string };
  /** 显式覆盖 WorkBuddy 验证状态；缺省时从真实设置台账读取（R-U1）。 */
  workbuddyReady?: boolean;
  busy?: boolean;
  onClose(): void;
  onChooseInternal(): void;
  onAuthorized(result: ExternalAuthorizeResult): void;
};

const assetLabel = (asset: ExternalAssetRef & { title?: string }): string => asset.title ? `${asset.title}（${asset.id} ${asset.version}）` : `${asset.id} ${asset.version}`;
const plainRef = (asset: ExternalAssetRef): ExternalAssetRef => ({ authority: asset.authority, id: asset.id, version: asset.version, hash: asset.hash });
const sameRef = (left: ExternalAssetRef, right: ExternalAssetRef): boolean => left.id === right.id && left.version === right.version && left.hash === right.hash && left.authority === right.authority;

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

export function ExternalDispatchDrawer({ open, projectId, taskId, taskName, piece, repositories, enterprise, assets, sourceCaseRef, workbuddyReady, busy, onClose, onChooseInternal, onAuthorized }: ExternalDispatchDrawerProps) {
  const [goal, setGoal] = useState('');
  const [repository, setRepository] = useState(repositories[0] ?? '');
  const [enterpriseInput, setEnterpriseInput] = useState(enterprise ?? '');
  const [expiry, setExpiry] = useState('24');
  const [selectedAssets, setSelectedAssets] = useState<ExternalAssetRef[]>(assets ?? []);
  const [candidates, setCandidates] = useState<ExternalAssetCandidate[]>([]);
  const [mode, setMode] = useState<'github' | 'workbuddy'>('github');
  const [verifiedWorkbuddy, setVerifiedWorkbuddy] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const workingRef = useRef(false);
  workingRef.current = working;
  const readyAssets = assets ?? candidates;
  const wbReady = workbuddyReady ?? verifiedWorkbuddy;
  useEffect(() => {
    if (!open) return;
    setSelectedAssets(assets ?? []); setRepository(repositories[0] ?? ''); setEnterpriseInput(enterprise ?? ''); setMode('github'); setError('');
  }, [open]);
  // R-U1: real qualified candidates, read from the same qualification seam authorize applies.
  useEffect(() => {
    if (!open || assets !== undefined) return;
    const controller = new AbortController();
    readExternalAssetCandidates(projectId, taskId, controller.signal)
      .then(value => { if (!controller.signal.aborted) { setCandidates(value.candidates); setSelectedAssets(value.candidates.map(plainRef)); } })
      .catch(() => { if (!controller.signal.aborted) setCandidates([]); });
    return () => controller.abort();
  }, [open, projectId, taskId, assets]);
  // R-U1: the WorkBuddy option reflects the real joint-verification ledger, never a fixed value.
  useEffect(() => {
    if (!open || workbuddyReady !== undefined) return;
    const controller = new AbortController();
    readExternalDispatchSettings(controller.signal)
      .then(value => { if (!controller.signal.aborted) setVerifiedWorkbuddy(value.optional.ready === true); })
      .catch(() => { /* the honest default stays: unverified, disabled */ });
    return () => controller.abort();
  }, [open, workbuddyReady]);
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
  const ready = goal.trim().length > 0 && repository.length > 0 && enterpriseInput.trim().length > 0;
  const effectiveMode = mode === 'workbuddy' && wbReady ? 'workbuddy' : 'github';
  const confirm = async () => {
    if (!ready || working) { setError(!repository.trim() ? '本任务还没有可用的 GitHub 仓库绑定；请先在任务账号连接开启 GitHub 协作。' : !enterpriseInput.trim() ? '外派授权需要明确的企业范围；请在原项目核对后填写。' : '请先填写业务目标。'); return; }
    setWorking(true); setError('');
    const grant: ExternalDispatchGrantInput = {
      goal: goal.trim(),
      scope: piece,
      forbidden: '',
      allowedExecutors: effectiveMode === 'workbuddy' ? ['generic-agent', 'workbuddy'] : ['generic-agent'],
      repository: { stableId: repository, visibility: 'private' },
      assetRefs: selectedAssets.map(plainRef),
      enterprise: enterpriseInput.trim(),
      validUntil: new Date(Date.now() + Number(expiry) * 3_600_000).toISOString(),
      summary: piece,
      deliveryCriteria: '按业务目标与范围核对交付；如实报告已做/未做/失败/未知事项与实际使用的资产引用；不代外部宣称完成。',
      autoResumeAllowed: true,
      mode: effectiveMode,
      ...(sourceCaseRef ? { sourceCaseRef } : {}),
    };
    try { onAuthorized(await authorizeExternalWork(projectId, taskId, grant)); }
    catch (fault) { setError(externalDispatchErrorText(fault)); }
    finally { setWorking(false); }
  };
  return <div className="ed-drawer-backdrop" role="presentation">
    <section className="ed-drawer" role="dialog" aria-modal="true" aria-label="确认外派范围" data-ed-dialog="authorize" tabIndex={-1}>
      <header className="ed-drawer-head">
        <div><h2>确认 GitHub 外派范围</h2><p>默认通用接单；不自动触发 WorkBuddy。</p></div>
        <button type="button" className="icon-button" aria-label="关闭抽屉" disabled={working} onClick={onClose}>×</button>
      </header>
      <div className="ed-drawer-body">
        <div className="ed-callout">发布后由获准的通用 Agent 认证领取，回交原任务核验。你仍可取消；取消是零外部动作。</div>
        <div className="ed-form-field">
          <label htmlFor="ed-goal">业务目标</label>
          <textarea id="ed-goal" data-ed-autofocus value={goal} rows={3} maxLength={4000} onChange={event => setGoal(event.target.value)} placeholder={`为「${taskName}」写下这次外派要达成的业务目标`} />
        </div>
        <div className="ed-form-field">
          <strong>工作片段</strong>
          <p>{piece}</p>
          <small className="ed-muted">只处理该片段约定内容；不改生产、不联系客户、不扩范围、不发布正式资产。</small>
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-mode">接单方式</label>
          <select id="ed-mode" value={mode} onChange={event => { const next = event.target.value === 'workbuddy' ? 'workbuddy' : 'github'; if (next === 'workbuddy' && !wbReady) return; setMode(next); }}>
            <option value="github">GitHub Issue 通用接单（默认）</option>
            <option value="workbuddy" disabled={!wbReady}>可选：远程触发已在线的 WorkBuddy（{wbReady ? '已验证配置' : '联合验证未通过，不可启用'}）</option>
          </select>
          <p className="ed-muted">WorkBuddy 是可选适配；API 在线或单项授权不能代替真实联合测试。此处仅展示真实台账中的验证状态。</p>
        </div>
        <div className="ed-form-field">
          <strong>允许的执行者</strong>
          <p>已批准通用 Agent 集合 · 首个认证有效领取；GitHub 留言不授予身份或资产权限。</p>
          <label htmlFor="ed-repository">GitHub 私有业务仓库</label>
          {repositories.length ? <select id="ed-repository" value={repository} onChange={event => setRepository(event.target.value)}>
            {repositories.map(item => <option key={item} value={item}>{item}</option>)}
          </select> : <p className="ed-callout amber" data-tone="amber">本任务还没有已核验的 GitHub 协作绑定；请先在任务账号连接开启，再确认外派。</p>}
          <label htmlFor="ed-enterprise">企业范围</label>
          <input id="ed-enterprise" value={enterpriseInput} maxLength={200} autoComplete="off" onChange={event => setEnterpriseInput(event.target.value)} placeholder="外派授权必须明确企业范围" />
        </div>
        <div className="ed-form-field">
          <strong>获准资产 · 可缩小</strong>
          {readyAssets.length ? readyAssets.map(asset => <label className="ed-check" key={`${asset.authority}/${asset.id}@${asset.version}`}>
            <input type="checkbox" checked={selectedAssets.some(item => sameRef(item, asset))} onChange={event => setSelectedAssets(previous => event.target.checked ? [...previous, plainRef(asset)] : previous.filter(item => !sameRef(item, asset)))} />
            <span>{assetLabel(asset)}{'scope' in asset && (asset as ExternalAssetCandidate).scope ? <small className="ed-muted">{(asset as ExternalAssetCandidate).scope}</small> : null}<small className="ed-muted">只读 · 精确版本 {asset.hash.slice(0, 8)}</small></span>
          </label>) : <p className="ed-muted">本轮未提供可授资产；外部执行者不读取任何资产正文，仅按工单与交付标准执行。</p>}
        </div>
        <div className="ed-form-field">
          <label htmlFor="ed-expiry">期限</label>
          <select id="ed-expiry" value={expiry} onChange={event => setExpiry(event.target.value)}>
            <option value="24">24 小时或工作结束，以先到为准</option>
            <option value="8">8 小时或工作结束，以先到为准</option>
            <option value="2">2 小时或工作结束，以先到为准</option>
          </select>
        </div>
        <section className="ed-auth-preview" aria-label="确切内容快照">
          <h3>确切内容快照</h3>
          <dl>
            <div><dt>业务目标</dt><dd>{goal.trim() || '（尚未填写）'}</dd></div>
            <div><dt>工作片段</dt><dd>{piece}</dd></div>
            <div><dt>接单方式</dt><dd>{effectiveMode === 'workbuddy' ? 'WorkBuddy 已验证触发 · GitHub Issue 仍为通信与证据' : 'GitHub Issue 通用接单'}</dd></div>
            {effectiveMode === 'workbuddy' && <div><dt>WorkBuddy 额度</dt><dd>另含最多 3 次 API 触发（含修订）· submitted/UNKNOWN 占额，不跨 turn/修订重置</dd></div>}
            <div><dt>执行者</dt><dd>已批准通用 Agent 集合（首个认证有效领取）</dd></div>
            <div><dt>仓库</dt><dd>{repository || '（尚未选择）'} · private</dd></div>
            <div><dt>资产</dt><dd>{selectedAssets.length ? `${selectedAssets.length} 项精确版本 · 只读` : '无 · 不读取资产'}</dd></div>
            <div><dt>期限</dt><dd>{expiry} 小时或工作结束，以先到为准</dd></div>
            {sourceCaseRef && <div><dt>来源 Case</dt><dd>{sourceCaseRef.caseId} / {sourceCaseRef.issueId}</dd></div>}
          </dl>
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
