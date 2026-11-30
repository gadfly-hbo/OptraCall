import type { ReactNode } from 'react';
import './external-dispatch.css';

/**
 * Issue #155 返工 R-U2：任务视图对齐冻结 Demo（ui-demo.html renderTask/renderDraft）的
 * 顶级标题（page-head「TASK / 类型」）、原归属横条（taskEntryBanner）与四入口页签
 * （taskTabs：任务对话／报告与成果／保留的草稿／外部协作）。
 * 只做呈现与回调接线：数据、路由与返回链全部来自生产 App 既有状态，不新建权威。
 */

export type TaskViewPanel = 'chat' | 'report' | 'draft' | 'external';

export type TaskViewTitleProps = {
  typeLabel: string;
  taskName: string;
  description?: string;
  actions?: ReactNode;
};

/** 冻结 page-head：eyebrow「TASK / 类型」+ 任务名顶级标题 + 按需操作。 */
export function TaskViewTitle({ typeLabel, taskName, description = '项目和任务关系保持；按需委派工作片段，由原任务 Agent 收回结果。', actions }: TaskViewTitleProps) {
  return <div className="page-head task-view-head">
    <div>
      <p className="eyebrow">{`TASK / ${typeLabel}`}</p>
      <h1>{taskName}</h1>
      {description && <p className="task-view-desc">{description}</p>}
    </div>
    {actions && <div className="task-view-actions">{actions}</div>}
  </div>;
}

export type TaskEntryBannerProps = {
  typeLabel: string;
  projectName: string;
  sourceTitle?: string;
  onReturnCase?: () => void;
};

/** 冻结 taskEntryBanner：原归属横条；有真实来源 Case 时保留既有返回链，否则明示独立打开。 */
export function TaskEntryBanner({ typeLabel, projectName, sourceTitle, onReturnCase }: TaskEntryBannerProps) {
  return <div className="task-entry-context" data-testid="task-entry-context">
    <div>
      <strong>{`原归属：${typeLabel} Task`}</strong>
      <span>{sourceTitle ? `项目 · ${projectName}　/　来源 Case · ${sourceTitle}` : `项目 · ${projectName}　/　原任务归属保持`}</span>
    </div>
    {sourceTitle && onReturnCase
      ? <button type="button" className="text-button" data-testid="return-source-case" onClick={onReturnCase}>{`← 返回来源 Case · ${sourceTitle}`}</button>
      : <span className="task-entry-hint">独立打开原任务 · 未因浏览自动带入 Case 上下文</span>}
  </div>;
}

export type TaskViewTabsProps = {
  current: TaskViewPanel;
  externalCount?: number;
  onSwitch(panel: TaskViewPanel): void;
};

/** 冻结 taskTabs 四入口；delivery/assets 属于外部协作子页，页签高亮归入 external。 */
export function TaskViewTabs({ current, externalCount = 0, onSwitch }: TaskViewTabsProps) {
  const active: TaskViewPanel = current === 'report' || current === 'draft' || current === 'external' ? current : 'chat';
  const entries: { key: TaskViewPanel; label: string; icon?: string; testId?: string }[] = [
    { key: 'chat', label: '任务对话', icon: 'pv-chat-icon', testId: 'chat-tab' },
    { key: 'report', label: '报告与成果', icon: 'pv-paper-icon', testId: 'report-tab' },
    { key: 'draft', label: '保留的草稿', testId: 'draft-tab' },
    { key: 'external', label: '外部协作', testId: 'work-tab' },
  ];
  return <nav className="tabs task-view-tabs" aria-label="任务内容">
    {entries.map(entry => <button
      key={entry.key}
      type="button"
      className={active === entry.key ? 'active' : undefined}
      aria-pressed={active === entry.key}
      data-testid={entry.testId}
      onClick={() => onSwitch(entry.key)}
    >
      {entry.icon && <span className={entry.icon} aria-hidden="true" />}
      {entry.label}
      {entry.key === 'external' && externalCount > 0 && <span className="ed-tab-count">{externalCount}</span>}
    </button>)}
  </nav>;
}

/** The same Task identity and navigation remain visible on collaboration,
 * delivery and asset subpages; no separate task workspace is created. */
export function TaskExternalFrame({ typeLabel, taskName, projectName, sourceTitle, onReturnCase, externalCount, onSwitch, children }: {
  typeLabel: string; taskName: string; projectName: string; sourceTitle?: string; onReturnCase?(): void;
  externalCount: number; onSwitch(panel: TaskViewPanel): void; children: ReactNode;
}) {
  return <div className="task-external-shell">
    <TaskViewTitle typeLabel={typeLabel} taskName={taskName} />
    <TaskEntryBanner typeLabel={typeLabel} projectName={projectName} sourceTitle={sourceTitle} onReturnCase={onReturnCase} />
    <TaskViewTabs current="external" externalCount={externalCount} onSwitch={onSwitch} />
    {children}
  </div>;
}

/** 四步 TaskWorkflow 让位冻结主列上部：折叠进按需展开的 disclosure，功能原样保留。 */
export function TaskWorkflowDisclosure({ children }: { children: ReactNode }) {
  return <details className="task-workflow-disclosure">
    <summary>任务步骤 · 资料准备／需求梳理／分析对话／结果审查（按需展开）</summary>
    {children}
  </details>;
}

export type TaskDraftDeskProps = {
  typeLabel: string;
  taskName: string;
  projectName: string;
  sourceTitle?: string;
  onReturnCase?: () => void;
  draft: string;
  externalCount?: number;
  draftSaving?: boolean;
  onDraftChange(text: string): void;
  onSave(): void;
  onSwitch(panel: TaskViewPanel): void;
};

/**
 * 冻结 renderDraft 的生产实现：草稿留在原任务（同一个 activeTask.draft 与 persistDraft PATCH），
 * 发送与业务采纳分别记录；此页不新建第二份草稿权威。
 */
export function TaskDraftDesk({ typeLabel, taskName, projectName, sourceTitle, onReturnCase, draft, externalCount = 0, draftSaving, onDraftChange, onSave, onSwitch }: TaskDraftDeskProps) {
  return <div className="task-draft-desk">
    <TaskViewTitle
      typeLabel={`${typeLabel} · 保留的任务草稿`}
      taskName={taskName}
      description="草稿留在原任务；发送与业务采纳分别记录。"
      actions={<>
        <button type="button" className="secondary-button" onClick={() => onSwitch('chat')}>← 原任务</button>
        {sourceTitle && onReturnCase && <button type="button" className="secondary-button" onClick={onReturnCase}>查看原关联 Case</button>}
      </>}
    />
    <TaskEntryBanner typeLabel={typeLabel} projectName={projectName} sourceTitle={sourceTitle} onReturnCase={onReturnCase} />
    <TaskViewTabs current="draft" externalCount={externalCount} onSwitch={onSwitch} />
    <section className="task-draft-card" aria-label={`${taskName} · 草稿`}>
      <div className="task-draft-head">
        <h2>{`${taskName} · 草稿`}</h2>
        <span className="ed-pill" data-tone="gray">未发布</span>
      </div>
      <div className="task-draft-body">
        <label className="task-draft-label" htmlFor="task-draft-saved">补充给原任务 Agent 的说明</label>
        <textarea id="task-draft-saved" data-testid="saved-draft" value={draft} onChange={event => onDraftChange(event.target.value)} />
        <p className="task-draft-note">{draftSaving ? '草稿保存中…' : '草稿随页面往返保留，保存在原任务；未发送不会发布。'}</p>
        <div className="task-draft-actions">
          <button type="button" className="secondary-button" onClick={onSave}>保存草稿</button>
          <button type="button" className="primary-button" onClick={() => onSwitch('chat')}>继续原任务 →</button>
        </div>
      </div>
    </section>
  </div>;
}
