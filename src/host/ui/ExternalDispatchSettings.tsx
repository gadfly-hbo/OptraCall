import { useEffect, useRef, useState } from 'react';
import { checkExternalCloudReceiver, externalDispatchErrorText, localTime, readExternalDispatchSettings, type ExternalDispatchSettings as ExternalDispatchSettingsView } from './external-dispatch-client.ts';
import './external-dispatch.css';

/**
 * 设置·连接与执行方式中的「外派与执行方式」分区（冻结 Demo v0.5 #setup 的生产实现）。
 * v0.5 E09 四区：① GitHub 外派连接（真实连接/账号/仓库范围）；② GitHub 云端接单器
 * （ready/reason 中文；一次性接入由维护者完成，产品不提供安装/权限变更按钮；workflow 路径/ref/
 * 受审版本只在 ready 且 Host 提供时显示）；③ 本地语义与分析资产 MCP（Host 自动管理，随原任务会话
 * 启动，无端口/证书配置；最近一次任务会话的 capabilities.localAssetMcp 如实显示，失败可定位，
 * 「重试」只提示在原任务重新发起，产品不伪造重启）；④ 后续范围（WB 自动触发、第三方本地/远端资产
 * MCP、云端资产库/同步、飞书邮箱完整外派、远程 Skill 计算、正式资产写入——仅说明，无任何可启用
 * 开关；远端 MCP 入口保持不可用（本期延期））。WB 可选适配卡与「资产工作 MCP」旧文案已删除；
 * 不显示任何模拟按钮；核心未配置不阻断内部任务。
 */

const githubStatusLabel: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'gray' }> = {
  verified: { label: '已核验', tone: 'green' },
  unverified: { label: '已保存配置 · 待核验', tone: 'amber' },
  authorizing: { label: '等待本人授权', tone: 'amber' },
  expired: { label: '授权已失效', tone: 'amber' },
  unknown: { label: '结果待核', tone: 'amber' },
  error: { label: '核验未通过', tone: 'red' },
  disconnected: { label: '未配置', tone: 'gray' },
};

/** 云端接单器 reason → 中文；未知 reason 保留原枚举，可定位。 */
const receiverReasonText: Record<string, string> = {
  cloud_receiver_not_configured: '未配置',
  cloud_receiver_not_checked: '已配置，尚未核对',
  'config-invalid': '本地配置需维护者核对',
  'protection-unverified': '仓库保护或完整写者范围尚未证实',
  'run-unproven': '尚无已验证的真实评论接单记录',
  'state-ref-missing': '可信状态存储缺失',
  protection_unverified: '保护或写者证明未核验',
  receiver_not_installed: '接单工作流尚未安装',
  state_ref_missing: '可信状态存储缺失',
};

export function ExternalDispatchSettings() {
  const [settings, setSettings] = useState<ExternalDispatchSettingsView>();
  const [error, setError] = useState('');
  const [nonce, setNonce] = useState(0);
  const [retryHint, setRetryHint] = useState(false);
  const [checking, setChecking] = useState(false), [repository, setRepository] = useState('');
  // Issue #167 R3：序号保护——迟到或错版的旧响应不得覆盖当前事实。
  const sequence = useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    const current = ++sequence.current;
    readExternalDispatchSettings(controller.signal)
      .then(value => { if (!controller.signal.aborted && current === sequence.current) { setSettings(value); setError(''); } })
      .catch(fault => { if (!controller.signal.aborted && current === sequence.current && (fault as Error).name !== 'AbortError') setError(externalDispatchErrorText(fault)); });
    return () => controller.abort();
  }, [nonce]);
  // Issue #167 R3：沿用既有连接变更事件，仅重新 GET 本机事实（不触发 GitHub 进度读取或自动模型）。
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const refresh = () => setNonce(value => value + 1);
    window.addEventListener('optracall:service-connections-changed', refresh);
    return () => window.removeEventListener('optracall:service-connections-changed', refresh);
  }, []);
  const github = settings ? (githubStatusLabel[settings.core.github.status] ?? githubStatusLabel.disconnected!) : githubStatusLabel.disconnected!;
  const receiver = settings?.cloudReceiver ?? null;
  const receiverLabel = receiver?.ready
    ? { label: '已就绪', tone: 'green' as const }
    : receiver && receiver.reason && receiver.reason !== 'cloud_receiver_not_configured'
      ? { label: `未就绪（${receiverReasonText[receiver.reason] ?? receiver.reason}）`, tone: 'amber' as const }
      : { label: receiverReasonText.cloud_receiver_not_configured!, tone: 'gray' as const };
  const localMcp = settings?.localMcp ?? null;
  const checkReceiver = async () => {
    const selected = repository || settings?.core.github.repositories?.[0];
    if (!selected || checking) return;
    setChecking(true); setError('');
    try { const result = await checkExternalCloudReceiver(selected); setSettings(previous => previous ? { ...previous, cloudReceiver: result.cloudReceiver } : previous); }
    catch (fault) { setError(externalDispatchErrorText(fault)); }
    finally { setChecking(false); }
  };
  const localMcpState = localMcp
    ? localMcp.failure
      ? { label: '未就绪', tone: 'red' as const }
      : localMcp.lifecycle === 'unknown'
        ? { label: localMcp.scanCoverage?.unreadableSessions ? '历史记录未完整核查（状态未知）' : '历史范围未扫全（状态未知）', tone: 'amber' as const }
        : localMcp.lifecycle === 'closed'
          ? { label: '会话已关闭（保留历史记录）', tone: 'gray' as const }
          : localMcp.lifecycle === 'historical'
            ? { label: '历史记录（当前未运行）', tone: 'gray' as const }
            : { label: '运行中（最近任务会话）', tone: 'green' as const }
    : { label: '尚无会话记录', tone: 'gray' as const };
  const localMcpSourceText = localMcp
    ? localMcp.source === 'native-history'
      ? '原任务原生记录（只读重建 · 当前未运行）'
      : localMcp.lifecycle === 'closed'
        ? '本进程已关闭会话（保留最近记录）'
        : '当前活跃任务会话'
    : '';
  const scanBudgetText = (reason?: string) => reason === 'byte_budget_exhausted' ? '字节读取预算' : '文件数量读取预算';
  return <section className="ed-settings" aria-label="外派与执行方式">
    <header className="ed-settings-intro">
      <h3>外派与执行方式</h3>
      <p>沿已有连接设置；本地 MCP 由产品自动管理，日常不填写技术字段。核心未配置不阻断内部任务。</p>
    </header>
    {error && <div className="ed-notice" data-tone="error" role="alert">{error}<button type="button" className="text-button" onClick={() => setNonce(value => value + 1)}>重读设置状态</button></div>}
    {!settings && !error && <p className="ed-notice" role="status">正在读取外派设置…</p>}
    {settings && <div className="ed-settings-grid">
      <article className="ed-card" aria-label="① GitHub 外派连接">
        <div className="ed-card-head"><h2>GitHub 外派连接</h2><span className="ed-pill" data-tone={github.tone}>{github.label}</span></div>
        <div className="ed-card-body">
          {settings.core.github.verified
            ? <>
                <p>当前连接：{settings.core.github.accountLabel ?? '当前账号'}（已核验）。</p>
                {settings.core.github.repositories?.length
                  ? <p>仓库范围：{settings.core.github.repositories.join('、')}（来自已核验连接；任务级绑定以任务账号连接为准）。</p>
                  : <p className="ed-muted">仓库范围按任务级可信绑定选择；本页不输入仓库地址。</p>}
              </>
            : <p role={settings.core.github.status === 'disconnected' ? 'alert' : undefined}>尚未连接 GitHub（{github.label}）。尚不能发布外派；内部工作和本地 MCP 不受影响。</p>}
          <p className="ed-muted section-space">本页不输入真实令牌；连接与核验沿既有服务连接流程。</p>
        </div>
      </article>
      <article className="ed-card" aria-label="② GitHub 云端接单器">
        <div className="ed-card-head"><h2>GitHub 云端接单器</h2><span className="ed-pill" data-tone={receiverLabel.tone}>{receiverLabel.label}</span></div>
        <div className="ed-card-body">
          <p>仓库维护者一次性安装受审接单工作流与可信状态存储/保护，核对权限和 Actions 额度。启用后本机关闭也可接单。</p>
          <p>本地仅按用户点击拉取；没有状态轮询，也不要求填写证书或端口。</p>
          {settings.core.github.verified && settings.core.github.repositories?.length ? <div className="ed-actions section-space"><label>核对仓库 <select value={repository || settings.core.github.repositories[0]} onChange={event => setRepository(event.target.value)}>{settings.core.github.repositories.map(repo => <option key={repo} value={repo}>{repo}</option>)}</select></label><button type="button" className="secondary-button" disabled={checking} onClick={() => void checkReceiver()}>{checking ? '正在只读核对…' : '核对云端接单器'}</button></div> : null}
          {receiver?.checkedAt && <p className="ed-muted">核对时间：{localTime(receiver.checkedAt)}；仅代表该次记录。正常外派确认时会重新核对。</p>}
          {receiver?.ready && receiver.workflow && <dl className="ed-meta section-space">
            <div><dt>工作流</dt><dd className="ed-mono">{receiver.workflow.path}</dd></div>
            {receiver.workflow.stateRef && <div><dt>状态 ref</dt><dd className="ed-mono">{receiver.workflow.stateRef}</dd></div>}
            {receiver.workflow.reviewedCodeSha && <div><dt>受审版本</dt><dd className="ed-mono">{receiver.workflow.reviewedCodeSha}</dd></div>}
          </dl>}
          <p className="ed-callout section-space">一次性接入由维护者完成，产品不提供安装/权限变更按钮；未证明就绪前绝不标就绪。</p>
        </div>
      </article>
      <article className="ed-card" aria-label="③ 本地语义与分析资产 MCP">
        <div className="ed-card-head"><h2>本地语义与分析资产 MCP</h2><span className="ed-pill" data-tone={localMcpState.tone}>{localMcpState.label}</span></div>
        <div className="ed-card-body">
          <p>Host 自动管理：随原任务会话启动，绑定当前任务已有读取资格；无端口/证书配置，无需外派领取。</p>
          {localMcp
            ? localMcp.failure
              ? <>
                  <p className="ed-callout red section-space" data-tone="red" role="alert">最近一次任务会话启动失败：{localMcp.failure}（{localTime(localMcp.observedAt)} 记录；{localMcpSourceText}）。</p>
                  <div className="ed-actions">
                    <button type="button" className="secondary-button" onClick={() => setRetryHint(true)}>重试</button>
                    <button type="button" className="text-button" onClick={() => setNonce(value => value + 1)}>刷新状态</button>
                  </div>
                  {retryHint && <p className="ed-muted section-space">请在原任务重新发起会话以重试；本地 MCP 由 Host 随原任务会话管理，产品不代替原任务伪造重启。</p>}
                </>
              : localMcp.lifecycle === 'unknown'
                ? <>
                    <p className="ed-callout amber section-space" data-tone="amber" role="status">
                      {localMcp.scanCoverage?.unreadableSessions
                        ? <>本次有界只读扫描已核查 {localMcp.scanCoverage.scannedSessions} / {localMcp.scanCoverage.totalSessions} 个历史会话，尚有 {localMcp.scanCoverage.unscannedSessions} 个未完成核查，其中 {localMcp.scanCoverage.unreadableSessions} 个未能可靠读取{localMcp.scanCoverage.truncatedReason ? `，其余范围受${scanBudgetText(localMcp.scanCoverage.truncatedReason)}限制` : ''}；不能断定全局无本地 MCP 记录，未自动修复原文件或放宽安全限制。</>
                        : <>本次有界只读扫描已核查 {localMcp.scanCoverage?.scannedSessions ?? 0} / {localMcp.scanCoverage?.totalSessions ?? 0} 个历史会话，因达到{scanBudgetText(localMcp.scanCoverage?.truncatedReason)}尚余 {localMcp.scanCoverage?.unscannedSessions ?? 0} 个未扫描，不能断定全局无本地 MCP 记录；未自动放宽读取预算。</>}
                    </p>
                    <button type="button" className="text-button section-space" onClick={() => setNonce(value => value + 1)}>刷新状态</button>
                  </>
                : <>
                    <dl className="ed-meta section-space">
                      <div><dt>工具</dt><dd>{localMcp.tools?.length ? localMcp.tools.join(' · ') : '本次会话未登记工具'}</dd></div>
                      <div><dt>调用</dt><dd>客户端调用 {localMcp.clientCalls ?? 0} 次 · 服务端处理 {localMcp.serverHandlerCalls ?? 0} 次</dd></div>
                      {(localMcp.failedCalls !== undefined || localMcp.cancelledCalls !== undefined) && <div><dt>异常与取消</dt><dd>失败请求 {localMcp.failedCalls ?? 0} 次 · 已取消 {localMcp.cancelledCalls ?? 0} 次</dd></div>}
                      {localMcp.validationFailures !== undefined && <div><dt>参数校验</dt><dd>校验失败 {localMcp.validationFailures} 次（未进入本地 MCP）</dd></div>}
                      {(localMcp.directCalls !== undefined || localMcp.codemodeCalls !== undefined) && <div><dt>调用方式</dt><dd>直接调用 {localMcp.directCalls ?? 0} 次 · codemode {localMcp.codemodeCalls ?? 0} 次</dd></div>}
                      <div><dt>来源</dt><dd>{localMcpSourceText}</dd></div>
                      {localMcp.scanCoverage && !localMcp.scanCoverage.complete && <div><dt>扫描范围</dt><dd>已核查 {localMcp.scanCoverage.scannedSessions} / {localMcp.scanCoverage.totalSessions} 个历史会话（{localMcp.scanCoverage.unreadableSessions ? <>余 {localMcp.scanCoverage.unscannedSessions} 个未完成核查，其中 {localMcp.scanCoverage.unreadableSessions} 个未能可靠读取，仅代表已核查范围内最近记录</> : <>余 {localMcp.scanCoverage.unscannedSessions} 个未扫，仅代表已扫范围内最近记录</>}）</dd></div>}
                      <div><dt>最近记录</dt><dd>{localTime(localMcp.observedAt)}</dd></div>
                    </dl>
                    <button type="button" className="text-button section-space" onClick={() => setNonce(value => value + 1)}>刷新状态</button>
                  </>
            : <>
                <p className="ed-muted section-space">尚无会话记录；打开一个原任务会话后，这里显示该会话的真实本地 MCP 状态。</p>
                <button type="button" className="text-button section-space" onClick={() => setNonce(value => value + 1)}>刷新状态</button>
              </>}
          <p className="ed-muted section-space">创建和发布仍走原业务流程；本地 MCP 只提供内部读取，不向第三方开放。</p>
        </div>
      </article>
      <article className="ed-card" aria-label="④ 后续范围">
        <div className="ed-card-head"><h2>后续范围 · 仅说明，不可启用</h2></div>
        <div className="ed-card-body">
          <div className="ed-list-row"><div><strong>WorkBuddy 自动触发</strong><small>本期延期，不提供启用开关；纯 GitHub 外派不受影响。</small></div></div>
          <div className="ed-list-row"><div><strong>第三方访问本地/远端资产 MCP</strong><small>远端 MCP 入口：不可用（本期延期）；后续接入并联调，本期不提供可调用地址。</small></div></div>
          <div className="ed-list-row"><div><strong>云端资产库/同步</strong><small>仅后续说明；云端接单不持有原资产库。</small></div></div>
          <div className="ed-list-row"><div><strong>飞书/邮箱完整外派</strong><small>仅后续说明；本期外派渠道只有 GitHub Issue。</small></div></div>
          <div className="ed-list-row"><div><strong>远程 Skill 计算</strong><small>仅后续说明；Skill 执行仍在本地 Pi 原运行时。</small></div></div>
          <div className="ed-list-row"><div><strong>正式资产写入</strong><small>仍走原业务候选/核定/发布流程；外部交付不直接成为正式资产。</small></div></div>
          <p className="ed-muted section-space">以上各项本期均不能在产品内启用；没有任何可启用开关。</p>
        </div>
      </article>
    </div>}
  </section>;
}
