import { useEffect, useRef, useState } from 'react';
import { ExternalReadDialog } from './ExternalReadDialog.tsx';
import { readSemanticContext, SemanticContextRequestError, type SemanticItem, type SemanticQueryInput, type SemanticQueryResult, type SemanticGraphResult } from './semantic-context-client.ts';
import { SemanticGraphEvidence } from './SemanticContextPanel.tsx';
import { externalDispatchErrorText, readExternalDispatchSettings, type ExternalDispatchSettings } from './external-dispatch-client.ts';
import './external-dispatch.css';

export type ExternalAssetAccessPanelProps = {
  projectId: string; taskId: string; taskName: string;
  graphs?: SemanticGraphResult[];
  onSwitchPanel(panel: 'chat' | 'report' | 'external' | 'delivery' | 'assets'): void;
  onOpenSettings?(): void;
};
type SkillView = { available: boolean; reason?: string; skill?: { id: string; version: string; sha256: string }; file?: string; content?: { type: string; text?: string }[]; details?: Record<string, unknown> };
async function readSkill(projectId: string, taskId: string, file = 'SKILL.md', signal?: AbortSignal): Promise<SkillView> {
  const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/local-assets/skill?file=${encodeURIComponent(file)}`, { signal, credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', headers: { 'x-optracall-client': '1' } });
  const value = await response.json();
  if (!response.ok) throw new Error(value.message ?? value.code ?? '固定 Skill 暂不可读取');
  return value;
}
const title = (item: SemanticItem) => item.title ?? `${item.target.kind} · 准确来源`;
const version = (item: SemanticItem) => 'version' in item.target ? String(item.target.version) : 'revisionId' in item.target ? item.target.revisionId : '原准确引用';
const assetError = (fault: unknown) => fault instanceof SemanticContextRequestError ? fault.message : '本次资产读取未完成，原依据和输入保留。';
const kindsFor = (filter: string): SemanticQueryInput['kinds'] => filter === 'analysis' ? ['sap-method'] : filter === 'semantic' ? ['sap', 'enterprise', 'data-input', 'data-description', 'data-citation', 'data-evidence', 'case-decision', 'case-choice', 'source', 'personal'] : undefined;

/** Human preview reuses original qualified Stores and the pinned Skill reader.
 * The Agent's real MCP calls remain in its original runtime, not this view. */
export function ExternalAssetAccessPanel({ projectId, taskId, taskName, graphs = [], onSwitchPanel, onOpenSettings }: ExternalAssetAccessPanelProps) {
  const [catalog, setCatalog] = useState<SemanticQueryResult>();
  const [selection, setSelection] = useState<SemanticQueryResult>();
  const [skill, setSkill] = useState<SkillView>();
  const [skillRead, setSkillRead] = useState<SkillView>();
  const [settings, setSettings] = useState<ExternalDispatchSettings>();
  const [error, setError] = useState(''), [query, setQuery] = useState(''), [catalogQuery, setCatalogQuery] = useState(''), [filter, setFilter] = useState('all');
  const [nonce, setNonce] = useState(0), [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<'asset' | 'skill' | 'graph' | null>(null);
  const [readBusy, setReadBusy] = useState(false), [readError, setReadError] = useState(''), [readSequence, setReadSequence] = useState(0);
  const readController = useRef<AbortController | null>(null), trigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    setPreview(null); setSelection(undefined); setSkillRead(undefined); setReadError(''); setReadBusy(false);
    return () => { readController.current?.abort(); readController.current = null; };
  }, [projectId, taskId]);
  useEffect(() => {
    const controller = new AbortController();
    setError(''); setBusy(true); setCatalog(undefined);
    Promise.allSettled([
      readSemanticContext(projectId, taskId, { action: 'find', query: catalogQuery, kinds: kindsFor(filter), pageSize: 10 }, controller.signal),
      readSkill(projectId, taskId, 'SKILL.md', controller.signal),
      readExternalDispatchSettings(controller.signal),
    ]).then(([assets, skillResult, status]) => {
      if (controller.signal.aborted) return;
      if (assets.status === 'fulfilled') setCatalog(assets.value);
      else setError(assetError(assets.reason));
      if (skillResult.status === 'fulfilled') setSkill(skillResult.value.available ? skillResult.value : { ...skillResult.value, reason: skillResult.value.reason === 'task_skill_not_enabled' ? '本任务未启用固定 Skill' : skillResult.value.reason });
      else setSkill({ available: false, reason: '固定 Skill 读取失败，原版本保持；可重试。' });
      if (status.status === 'fulfilled') setSettings(status.value);
      setBusy(false);
    });
    return () => controller.abort();
    // Query is submitted explicitly; typing never reloads or invokes a model.
  }, [projectId, taskId, nonce, catalogQuery, filter]);
  const closePreview = () => {
    readController.current?.abort(); readController.current = null;
    setReadBusy(false); setPreview(null);
  };
  const beginRead = (kind: 'asset' | 'skill', button?: HTMLElement) => {
    if (!preview) trigger.current = button ?? (document.activeElement as HTMLElement | null);
    readController.current?.abort();
    const controller = new AbortController(); readController.current = controller;
    setPreview(kind); setReadBusy(true); setReadError('');
    return controller;
  };
  const load = async (item: SemanticItem, continuation?: string | null, button?: HTMLElement) => {
    if (!continuation) setSelection(undefined);
    const controller = beginRead('asset', button);
    try {
      const result = await readSemanticContext(projectId, taskId, { action: 'read', target: item.target, ...(continuation ? { continuation } : {}) }, controller.signal);
      if (!controller.signal.aborted) { setSelection(result); setReadSequence(value => value + 1); }
    } catch (fault) { if (!controller.signal.aborted) setReadError(assetError(fault)); }
    finally { if (readController.current === controller) { readController.current = null; setReadBusy(false); } }
  };
  const loadSkill = async (file = 'SKILL.md', button?: HTMLElement) => {
    setSkillRead(undefined);
    const controller = beginRead('skill', button);
    try {
      const result = await readSkill(projectId, taskId, file, controller.signal);
      if (!controller.signal.aborted) { setSkillRead(result); setReadSequence(value => value + 1); }
    } catch (fault) { if (!controller.signal.aborted) setReadError(fault instanceof Error ? fault.message : '固定包读取失败，未换用最新版。'); }
    finally { if (readController.current === controller) { readController.current = null; setReadBusy(false); } }
  };
  const nextPage = async () => {
    if (!catalog?.coverage.continuation || busy) return;
    setBusy(true); setError('');
    try { setCatalog(await readSemanticContext(projectId, taskId, { action: 'find', query: catalogQuery, kinds: kindsFor(filter), pageSize: 10, continuation: catalog.coverage.continuation })); }
    catch (fault) { setError(assetError(fault)); }
    finally { setBusy(false); }
  };
  const items = catalog ? [...catalog.items, ...catalog.unknownTime] : [];
  const observation = settings?.localMcp?.projectId === projectId && settings.localMcp.taskId === taskId ? settings.localMcp : null;
  const skillText = skillRead?.content?.filter(part => part.type === 'text').map(part => part.text ?? '').join('\n') ?? '';
  const references = [...skillText.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1]!).filter(file => /^(references|templates|scripts)\/[a-zA-Z0-9_./-]+$/.test(file) && !file.split('/').includes('..'));
  return <div className="external-work-page"><div className="external-work-scroll">
    <header className="page-heading external-work-heading"><div><p className="eyebrow">LOCAL ASSET MCP</p><h2>语义与分析依据</h2><p>当前项目原权限内读取，不依赖 GitHub 或外派领取。第三方本期不使用此入口。</p></div><button type="button" className="text-button" onClick={() => onSwitchPanel('chat')}>← 原任务</button></header>
    {error && <div className="ed-notice" role="alert">{error}<button type="button" className="text-button" onClick={() => setNonce(value => value + 1)}>重试读取</button></div>}
    <div className="external-work-grid"><div className="ed-stack"><section className="ed-card" aria-label="当前项目可查用的资产">
      <div className="ed-card-head"><h2>当前项目可查用的资产</h2><span className="ed-pill" data-tone={observation?.failure ? 'amber' : observation?.lifecycle === 'live' ? 'green' : 'gray'}>{observation ? observation.failure ? '本地 MCP 需重试' : observation.lifecycle === 'live' ? '本地 MCP 当前会话运行中' : '本地 MCP 已有历史记录' : '本地 MCP 随原任务按需启动'}</span></div>
      <div className="ed-card-body"><form className="ed-actions ed-asset-filters" onSubmit={event => { event.preventDefault(); setCatalogQuery(query.trim()); setNonce(value => value + 1); }}><label>类型 <select value={filter} disabled={busy} onChange={event => setFilter(event.target.value)}><option value="all">全部</option><option value="semantic">语义</option><option value="analysis">分析</option></select></label><label>查找 <input value={query} onChange={event => setQuery(event.target.value)} placeholder="名称或关键词" /></label><button type="submit" className="secondary-button" disabled={busy}>查找</button></form>
        {busy && <p role="status">正在读取原依据…</p>}
        {items.map(item => <div className="ed-list-row" key={JSON.stringify(item.target)}><div><strong>{title(item)}</strong><small>{item.target.kind} · {version(item)} · {item.state}</small></div><button type="button" className="secondary-button" disabled={busy || readBusy} onClick={event => void load(item, undefined, event.currentTarget)}>读取准确版本</button></div>)}
        {catalog?.coverage.continuation && <button type="button" className="text-button" disabled={busy} onClick={() => void nextPage()}>下一页原来源</button>}
        {catalog && !items.length && <p className="ed-muted">当前范围尚无匹配来源；未改用其他项目或未授权资料。</p>}
        {filter !== 'semantic' && <div className="ed-list-row"><div><strong>{skill?.skill?.id ?? '本任务固定 Skill 与参考'}</strong><small>{skill?.available ? `${skill.skill?.version} · 原启用包` : skill?.reason ?? '状态尚待读取'}</small></div>{skill?.available && <button type="button" className="secondary-button" disabled={busy || readBusy} onClick={event => void loadSkill('SKILL.md', event.currentTarget)}>读取准确版本</button>}</div>}
        <button type="button" className="secondary-button section-space" onClick={event => { trigger.current = event.currentTarget; setPreview('graph'); setReadError(''); }}>查看已有语义图及来源</button>
        <p className="ed-muted section-space">Agent 按需要经本地 MCP 查读；本页浏览不启动模型、不执行 Skill。创建和发布继续沿原业务流程。</p>
      </div></section>
    </div><aside className="ed-stack"><section className="ed-card"><div className="ed-card-body"><h3>读取与外发分开</h3><p>这里可读的资料不会自动发给第三方。外派只发送用户确认的说明和必要摘录。</p><p className="ed-muted">同一原资产 Store、准确版本、来源与准入；没有新增资产副本库。</p>{onOpenSettings && <button type="button" className="text-button" onClick={onOpenSettings}>连接状态</button>}</div></section><section className="ed-card"><div className="ed-card-body"><h3>失败时保留依据</h3><p className="ed-muted">缺件、错版本或资格变化有明确结果，不静默改读最新版；{taskName} 的草稿、原报告和历史引用保持。</p></div></section></aside></div>
  </div>{preview && <ExternalReadDialog
    title={preview === 'asset' ? selection?.items.length === 1 ? title(selection.items[0]) + ' · ' + version(selection.items[0]) : '准确来源正文'
      : preview === 'skill' ? skillRead?.available ? (skillRead.skill?.id ?? '固定 Skill') + ' / ' + (skillRead.file ?? 'SKILL.md') : '本任务固定 Skill 与参考'
      : '已有语义图及准确来源'}
    description="当前任务原权限内的准确版本；查看不等于 Agent 已采用，也不会自动外发。"
    returnFocusTo={trigger.current} resetKey={readSequence} onClose={closePreview}>
    {readBusy && <p role="status">正在读取准确版本…</p>}
    {readError && <p role="alert" className="ed-notice" data-tone="error">{readError}</p>}
    {preview === 'asset' && selection && <>
      {!selection.items.length && <p className="ed-muted">本次未取得可展示的准确正文；原引用与版本保持，不改用最新版。</p>}
      {selection.items.map(item => <article key={JSON.stringify(item.target)}><h3>{title(item)}</h3><p className="ed-muted">{version(item)} · {item.state}</p>
        <pre className="ed-file-body">{item.body ?? item.code ?? '本次未取得正文；原引用与版本保持。'}</pre>
        <details><summary>准确来源、摘要与范围</summary><pre className="ed-file-body">{JSON.stringify({ target: item.target, sha256: item.sha256, range: item.range, gaps: item.gaps }, null, 2)}</pre></details>
        {selection.coverage.continuation && <button type="button" className="text-button" disabled={readBusy} onClick={() => void load(item, selection.coverage.continuation)}>继续读取原版本</button>}
      </article>)}
    </>}
    {preview === 'skill' && skillRead && <>
      {!skillRead.available ? <p role="alert">{skillRead.reason ?? '当前未取得固定 Skill；原版本保持。'}</p> : <>
        <p>{skillRead.skill?.id} · {skillRead.skill?.version} · 固定原包 · {skillRead.file ?? 'SKILL.md'}</p><pre className="ed-file-body">{skillText}</pre>
        <p className="ed-mono">包 sha256：{skillRead.skill?.sha256}</p>
        {[...new Set(references)].map(file => <button type="button" className="text-button" disabled={readBusy} key={file} onClick={() => void loadSkill(file)}>读取参考 · {file}</button>)}
      </>}
      <p className="ed-muted">脚本仅作为原包文字查看；不在此执行。</p>
    </>}
    {preview === 'graph' && (graphs.length ? graphs.map((result, index) => <SemanticGraphEvidence key={index} result={result} />) : <p className="ed-muted">本任务尚无已保存的语义图读取记录。原 Agent 可按需查询当前合格快照；本页不新建图，也不把普通正文当作图查询成功。</p>)}
  </ExternalReadDialog>}</div>;
}
