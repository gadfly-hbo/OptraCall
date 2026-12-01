import { useEffect, useState } from 'react';
import { repositoryVisibilityLabel } from '../external-work-types.ts';
import type { ExternalAssetRef } from '../external-work-types.ts';
import { cancelExternalWork, externalDispatchErrorText, readTaskExternalDeliveries, type ExternalDeliveryWorkEntry } from './external-dispatch-client.ts';
import './external-dispatch.css';

/**
 * 只读授权快照抽屉（Issue #155 首审返工 B2，冻结 Demo `viewAuth` 的生产实现）：
 * 「查看本次授权」回看已确认的必要授权快照（AB02 快照可回看），数据全部来自
 * Host 台账中持久化的 WorkGrant 只读视图；本组件没有任何可编辑控件，
 * 浏览不会扩大授权。底部保留 [取消外派并撤回访问]（仅在途工作，沿原确认语义）与 [返回]。
 */

export type ExternalGrantSnapshotDrawerProps = {
  open: boolean;
  projectId: string;
  taskId: string;
  taskName: string;
  workId?: string;
  busy?: boolean;
  onClose(): void;
  onCancelled(workId: string): void;
};

const assetText = (asset: ExternalAssetRef): string => `${asset.id} ${asset.version}（hash ${asset.hash.slice(0, 8)}）`;

const grantedHours = (validFrom: string, validUntil: string): number | undefined => {
  const span = Date.parse(validUntil) - Date.parse(validFrom);
  if (!Number.isFinite(span) || span <= 0) return undefined;
  return Math.max(1, Math.round(span / 3_600_000));
};

export function ExternalGrantSnapshotDrawer({ open, projectId, taskId, taskName, workId, busy, onClose, onCancelled }: ExternalGrantSnapshotDrawerProps) {
  const [entry, setEntry] = useState<ExternalDeliveryWorkEntry>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [working, setWorking] = useState(false);
  useEffect(() => {
    if (!open || !workId) { setEntry(undefined); setError(''); setConfirmRevoke(false); return; }
    const controller = new AbortController();
    setEntry(undefined); setError(''); setActionError(''); setConfirmRevoke(false); setLoading(true);
    readTaskExternalDeliveries(projectId, taskId, controller.signal)
      .then(value => { if (!controller.signal.aborted) { setEntry(value.works.find(item => item.workId === workId)); setLoading(false); } })
      .catch(fault => { if (!controller.signal.aborted && (fault as Error).name !== 'AbortError') { setError(externalDispatchErrorText(fault)); setLoading(false); } });
    return () => controller.abort();
  }, [open, workId, projectId, taskId]);
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const onKey = (event: unknown) => {
      const keyEvent = event as { key?: string; shiftKey?: boolean; preventDefault?(): void };
      if (keyEvent.key === 'Escape') { if (!working) onClose(); return; }
      if (keyEvent.key !== 'Tab' || typeof document.querySelector !== 'function') return;
      const dialog = document.querySelector<HTMLElement>('[data-ed-dialog="snapshot"]');
      if (!dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>('button, input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])')).filter(element => !(element as HTMLButtonElement).disabled && (!element.getClientRects || element.getClientRects().length > 0));
      const first = items[0], last = items[items.length - 1];
      if (!first || !last) { keyEvent.preventDefault?.(); dialog.focus?.(); return; }
      const focused = document.activeElement as HTMLElement | null;
      if (!focused || !items.includes(focused)) { keyEvent.preventDefault?.(); (keyEvent.shiftKey ? last : first).focus?.(); return; }
      if (keyEvent.shiftKey && focused === first) { keyEvent.preventDefault?.(); last.focus?.(); }
      else if (!keyEvent.shiftKey && focused === last) { keyEvent.preventDefault?.(); first.focus?.(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, working, onClose]);
  // R-U1: modal focus takeover — initial focus into the dialog, background inert, focus back to the trigger.
  useEffect(() => {
    if (!open || typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[data-ed-dialog="snapshot"]');
    if (!dialog) return;
    const marked: HTMLElement[] = [];
    for (let node: HTMLElement | null = dialog; node && node !== document.body && node.parentElement; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement.children) as HTMLElement[]) {
        if (sibling !== node && !sibling.inert) { sibling.inert = true; marked.push(sibling); }
      }
    }
    (dialog.querySelector<HTMLElement>('[data-ed-autofocus]') ?? dialog).focus?.();
    return () => { for (const element of marked) element.inert = false; previous?.focus?.(); };
  }, [open]);
  if (!open) return null;
  const grant = entry?.grant ?? null;
  const revoked = entry?.status === 'cancelled';
  const issueId = entry?.publications.find(publication => publication.action === 'issue-create' && publication.issueId)?.issueId;
  const hours = grant ? grantedHours(grant.validFrom, grant.validUntil) : undefined;
  const expired = grant ? Date.parse(grant.validUntil) <= Date.now() : false;
  const deadline = grant
    ? `${hours ?? '按授权期限'} 小时或工作结束，以先到为准${revoked ? ' · 已撤回' : expired ? ' · 期限已过，新读取已停止' : ''}`
    : '授权快照暂不可读取';
  const revoke = async () => {
    if (!entry || working) return;
    setWorking(true); setActionError('');
    try { await cancelExternalWork(projectId, taskId, entry.workId, '从授权快照取消外派并撤回访问'); onCancelled(entry.workId); }
    catch (fault) { setActionError(externalDispatchErrorText(fault)); }
    finally { setWorking(false); }
  };
  return <div className="ed-drawer-backdrop" role="presentation">
    <section className="ed-drawer ed-snapshot-drawer" role="dialog" aria-modal="true" aria-label="本次授权快照" data-ed-dialog="snapshot" tabIndex={-1}>
      <header className="ed-drawer-head">
        <div><h2>本次授权快照</h2><p>授权快照保留，可回看；不会因浏览而扩大</p></div>
        <button type="button" className="icon-button" aria-label="关闭授权快照" disabled={working} onClick={onClose}>×</button>
      </header>
      <div className="ed-drawer-body">
        {loading && <p className="ed-notice" role="status">正在读取授权快照…</p>}
        {error && <p className="ed-notice" data-tone="error" role="alert">{error}</p>}
        {actionError && <p className="ed-notice" data-tone="error" role="alert">{actionError}</p>}
        {!loading && !error && !grant && <p className="ed-notice" data-tone="error" role="alert">授权快照暂不可读取；台账保留原记录，本页不代其宣称内容。</p>}
        {!loading && grant && entry && grant.protocol === 'optracall-work/v2' && <section className="ed-auth-preview" aria-label="授权快照">
          <h3>已确认的确切授权 · optracall-work/v2</h3>
          <dl>
            <div><dt>原任务</dt><dd>{taskName} · {entry.summary}</dd></div>
            <div><dt>目标</dt><dd>{grant.goal}</dd></div>
            <div><dt>工作片段</dt><dd>{grant.scope}</dd></div>
            <div><dt>禁做事项</dt><dd>{grant.forbidden || '（无）'}</dd></div>
            <div><dt>验收标准</dt><dd>{entry.deliveryCriteria}</dd></div>
            <div><dt>企业</dt><dd>{grant.enterprise}{grant.enterpriseId ? <small className="ed-muted"> · 服务器 ID 绑定 {grant.enterpriseId.slice(0, 8)}…</small> : null}</dd></div>
            <div><dt>渠道</dt><dd>GitHub Issue{issueId ? ` · Issue #${issueId}` : ''}</dd></div>
            <div><dt>仓库</dt><dd>{grant.repository.stableId} · {repositoryVisibilityLabel(grant.repository.visibility)}{grant.repository.visibility === 'unknown' ? <small className="ed-muted"> · 该次授权未核实可见性；外发前 Host 会重新读取，实质变化须重新确认</small> : null}</dd></div>
            <div><dt>连接/账户</dt><dd>{grant.connection ? `连接 ${grant.connection.stableId.slice(0, 8)}… · 账户 ${grant.connection.accountId}` : '（旧记录无连接身份）'}</dd></div>
            <div><dt>允许 GitHub 账户</dt><dd>{(grant.allowedGitHubAccounts ?? []).join(' · ') || '（无）'}</dd></div>
            <div><dt>期限</dt><dd>{deadline}</dd></div>
            <div><dt>资源与费用</dt><dd data-testid="resource-policy-summary">{grant.resourcePolicy ? `${grant.resourcePolicy.maxWorks} 个工作片段 / ${grant.resourcePolicy.windowHours} 小时窗口` : '1 个工作片段；上限 24h'}；费用未知，不等于免费。较低已批准策略优先。</dd></div>
            <div><dt>自动核验</dt><dd>{grant.autoResumeAllowed ? '拉取新交付后允许原任务自动核验' : '不自动核验（自动核验：否，已关闭）；交付保留待手动处理'}</dd></div>
          </dl>
          <h3>确切外发披露（{(grant.disclosures ?? []).length} 条）</h3>
          {(grant.disclosures ?? []).length ? (grant.disclosures ?? []).map((disclosure, index) => <div className="ed-disclosure-preview" key={index}>
            <strong>{disclosure.source.authority}/{disclosure.source.id}@{disclosure.source.version} · sha256 {disclosure.sha256.slice(0, 8)}</strong>
            <pre className="ed-disclosure-pre">{disclosure.text}</pre>
          </div>) : <p className="ed-muted">零摘录：本次授权不含任何外发正文。</p>}
        </section>}
        {!loading && grant && entry && grant.protocol !== 'optracall-work/v2' && <section className="ed-auth-preview" aria-label="授权快照">
          <h3>已确认的确切授权</h3>
          <dl>
            <div><dt>原任务</dt><dd>{taskName} · {entry.summary}</dd></div>
            <div><dt>目标</dt><dd>{grant.goal}</dd></div>
            <div><dt>渠道</dt><dd>GitHub Issue{issueId ? ` · Issue #${issueId}` : ''}</dd></div>
            <div><dt>接单方式</dt><dd>{entry.targetExecutor === 'workbuddy' ? 'WorkBuddy 已验证触发（真实联合测试通过后选用）· GitHub Issue 仍为通信与证据' : '通用 Agent 自主领取；不依赖 WorkBuddy'}</dd></div>
            <div><dt>执行者</dt><dd>{grant.allowedExecutors.join(' · ') || '已批准通用 Agent 集合'}</dd></div>
            <div><dt>仓库</dt><dd>{grant.repository.stableId} · {repositoryVisibilityLabel(grant.repository.visibility)}{grant.repository.visibility === 'unknown' ? <small className="ed-muted"> · 该次授权未核实可见性；外发前 Host 会重新读取，实质变化须重新确认</small> : null}</dd></div>
            <div><dt>只读资产</dt><dd>{grant.assetRefs.length ? grant.assetRefs.map(assetText).join('；') : '不开放资产读取'}</dd></div>
            <div><dt>企业范围</dt><dd>{grant.enterprise}</dd></div>
            <div><dt>期限</dt><dd>{deadline}</dd></div>
            <div><dt>资源与费用</dt><dd data-testid="resource-policy-summary">{entry.targetExecutor === 'workbuddy' ? '1 个工作片段；上限 24h；另含最多 3 次 WorkBuddy API 触发额度（含修订，不跨 turn/修订重置）；费用未知，不等于免费。' : '1 个工作片段；上限 24h；不触发 WorkBuddy、不申请也不消耗其额度；费用未知，不等于免费。较低已批准策略优先。'}</dd></div>
            <div><dt>动作</dt><dd>{entry.deliveryCriteria}；不改生产、不扩大范围、不发布正式资产。</dd></div>
          </dl>
        </section>}
        {grant?.protocol === 'optracall-work/v2'
          ? <div className="ed-callout section-space">以上披露正文是本次授权确切允许发到 GitHub 的内容；已外发内容不可凭撤销追回。本地可读不代表允许外发，本快照只读回看，不变更授权。</div>
          : <div className="ed-callout section-space">资产留在实际 OptraCall 运行实例，执行者必须通过受保护入口、在本任务与有效期限内读取所选准确版本。增权或扩额须另行确认，本快照只回看不变更。</div>}
      </div>
      <footer className="ed-drawer-foot">
        {entry && !revoked && (confirmRevoke
          ? <span className="ed-cancel-confirm">
              <span className="ed-callout amber" data-tone="amber">取消外派将撤回新的领取与资产访问资格，并记录外部停止请求；实际停止状态以台账核定为准，不假称已停止。原任务不受影响。</span>
              <button type="button" className="secondary-button" disabled={working} onClick={() => setConfirmRevoke(false)}>保留外派</button>
              <button type="button" className="secondary-button ed-danger" disabled={working} onClick={() => void revoke()}>确认取消外派</button>
            </span>
          : <button type="button" className="secondary-button ed-danger" disabled={working} onClick={() => setConfirmRevoke(true)}>取消外派并撤回访问</button>)}
        <button type="button" className="primary-button" disabled={working} onClick={onClose}>返回</button>
      </footer>
    </section>
  </div>;
}
