import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

/**
 * Issue #155 返工 R-U2：任务视图布局/导航骨架对齐冻结 Demo（PM UI 复核第 5 项）。
 * 冻结基准 openspec/changes/agent-brain-external-collaboration/ui-demo.html renderTask：
 * 顶级 page-head「TASK / 类型」+ 任务名、taskEntryBanner 原归属横条、
 * taskTabs 四入口「任务对话／报告与成果／保留的草稿／外部协作」（testid report-tab/draft-tab/work-tab）、
 * v0.2 原180px公共壳由Issue #181用户全站统一决定更新为战略选择公共252px，
 * 原冻结件保留；四步 TaskWorkflow 仍不在冻结主列上部常驻。
 * 断言映射既有真实功能：报告与成果=TaskReportDesk 数据路径、保留的草稿=activeTask.draft/persistDraft、
 * 外部协作=真实台账。沿 tests/external-delivery-ui.test.ts 的 esbuild+vm hooks 模式。
 */

const HOUR = 3_600_000;
const iso = (offset: number) => new Date(Date.parse('2026-11-28T10:00:00.000Z') + offset).toISOString();

type Element = { type: string | ((props: any) => any); props: Record<string, any> };
const nodes = (node: any): Element[] => {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (typeof node.type === 'function') return nodes(node.type(node.props ?? {}));
  return [node, ...nodes(node.props?.children)];
};
const text = (node: any): string => node == null || node === false ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(text).join('') : typeof node.type === 'function' ? text(node.type(node.props ?? {})) : text(node.props?.children);
const findAll = (tree: Element[], predicate: (node: Element) => boolean): Element[] => nodes(tree).filter(predicate);
const byTestId = (tree: Element[], testId: string): Element | undefined => findAll(tree, node => typeof node.type === 'string' && node.props['data-testid'] === testId).at(0);
const click = (tree: Element[], predicate: (node: Element) => boolean) => {
  const target = findAll(tree, predicate).at(-1);
  assert.ok(target, 'expected a clickable node');
  target.props.onClick?.({ preventScroll: true, currentTarget: {} });
};

let bundle: string | undefined;
async function harness(fetcher: (url: string, init?: RequestInit) => Promise<Response>) {
  const built = await build({
    stdin: { contents: `export {TaskViewTitle,TaskEntryBanner,TaskViewTabs,TaskWorkflowDisclosure,TaskDraftDesk} from './src/host/ui/TaskViewChrome.tsx';export {ExternalWorkPanel} from './src/host/ui/ExternalWorkPanel.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'TaskLayoutTest',
    plugins: [{ name: 'layout-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'layout-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'layout-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__layoutHooks.state(v);export const useRef=v=>globalThis.__layoutHooks.ref(v);export const useEffect=(f,d)=>globalThis.__layoutHooks.effect(f,d);export const useId=()=>`layout-${globalThis.__layoutHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;' }));
    } }],
  });
  bundle ??= built.outputFiles[0].text;
  const sandbox: Record<string, any> = { fetch: fetcher as typeof fetch, document: { addEventListener() {}, removeEventListener() {}, activeElement: null, body: {} }, structuredClone, crypto, Response, Request, Headers, URL, URLSearchParams, setTimeout, clearTimeout, AbortController, window: { addEventListener() {}, removeEventListener() {}, location: { href: 'http://127.0.0.1:4183/' } } };
  runInNewContext(bundle, sandbox);
  function mount(Component: (props: any) => Element, props: Record<string, any>) {
    const values: any[] = [], dependencies: any[][] = [], cleanup: (() => void)[] = [], effects: (() => void)[] = [];
    let cursor = 0, tree: Element;
    const hooks = {
      cursor: () => cursor,
      state(initial: any) { const i = cursor++; if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial; return [values[i], (v: any) => { values[i] = typeof v === 'function' ? v(values[i]) : v; }]; },
      ref(initial: any) { const i = cursor++; return values[i] ??= { current: initial }; },
      effect(fn: () => any, deps: any[]) { const i = cursor++; if (!dependencies[i] || deps.some((v, n) => v !== dependencies[i][n])) { dependencies[i] = deps; effects.push(() => { cleanup[i]?.(); cleanup[i] = fn(); }); } },
    };
    const render = () => { cursor = 0; sandbox.__layoutHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, nodes: () => nodes(tree), tree: () => tree, text: () => text(tree), close: () => { for (const fn of cleanup) fn?.(); } };
  }
  return { ...sandbox.TaskLayoutTest, mount };
}

const emptyDispatchFetcher = async (url: string) => String(url).endsWith('/external-dispatch')
  ? Response.json({ summary: { projectId: 'project-a', taskId: 'task-a', internalChoice: null, works: [] }, pause: null })
  : Response.json({});

// ---------------------------------------------------------------------------
// 冻结四入口 tab 条
// ---------------------------------------------------------------------------

test('RU2-01 TaskViewTabs renders the frozen four entries with real switch callbacks', async () => {
  const h = await harness(emptyDispatchFetcher);
  const switches: string[] = [];
  const ui = h.mount(h.TaskViewTabs, { current: 'chat', externalCount: 2, onSwitch: (panel: string) => { switches.push(panel); } });
  try {
    const nav = findAll(ui.tree(), node => node.type === 'nav' && node.props['aria-label'] === '任务内容').at(0);
    assert.ok(nav, 'frozen demo taskTabs is nav[aria-label=任务内容]');
    const labels = ['任务对话', '报告与成果', '保留的草稿', '外部协作'];
    const buttons = findAll(ui.tree(), node => node.type === 'button');
    assert.equal(buttons.length, 4, 'four entries, not three tabs');
    for (const [index, label] of labels.entries()) {
      assert.ok(text(buttons[index]).includes(label), `entry ${index} must read ${label}`);
    }
    // 冻结 testid：report-tab / draft-tab / work-tab
    for (const id of ['report-tab', 'draft-tab', 'work-tab']) assert.ok(byTestId(ui.tree(), id), `frozen data-testid ${id} must exist`);
    assert.match(text(ui.tree()), /外部协作2/, 'ledger count badge rides on 外部协作 like the frozen notice-count');
    assert.equal(buttons[0].props['aria-pressed'], true, 'chat entry is active');
    assert.equal(buttons[1].props['aria-pressed'], false);
    click(ui.tree(), node => text(node).includes('保留的草稿'));
    click(ui.tree(), node => text(node).includes('报告与成果'));
    click(ui.tree(), node => text(node).startsWith('外部协作'));
    assert.deepEqual(switches, ['draft', 'report', 'external']);
  } finally { ui.close(); }
});

test('RU2-02 TaskViewTabs marks the active entry for every panel and folds delivery/assets under external', async () => {
  const h = await harness(emptyDispatchFetcher);
  for (const [current, activeLabel] of [['report', '报告与成果'], ['draft', '保留的草稿'], ['external', '外部协作']] as const) {
    const ui = h.mount(h.TaskViewTabs, { current, onSwitch: () => {} });
    const pressed = findAll(ui.tree(), node => node.type === 'button' && node.props['aria-pressed'] === true);
    assert.equal(pressed.length, 1, `${current}: exactly one active entry`);
    assert.ok(text(pressed[0]).includes(activeLabel));
    ui.close();
  }
});

// ---------------------------------------------------------------------------
// 顶级标题与原归属横条
// ---------------------------------------------------------------------------

test('RU2-03 TaskViewTitle puts TASK / type and the real task name at page top', async () => {
  const h = await harness(emptyDispatchFetcher);
  const ui = h.mount(h.TaskViewTitle, { typeLabel: '分析 Analysis', taskName: '四店会员资料一致性核查', description: '项目和任务关系保持。' });
  try {
    const eyebrow = findAll(ui.tree(), node => node.type === 'p' && node.props.className?.includes('eyebrow')).at(0);
    assert.ok(eyebrow, 'frozen page-head eyebrow');
    assert.equal(text(eyebrow), 'TASK / 分析 Analysis');
    const heading = findAll(ui.tree(), node => node.type === 'h1').at(0);
    assert.ok(heading, 'frozen page-head h1');
    assert.equal(text(heading), '四店会员资料一致性核查');
  } finally { ui.close(); }
});

test('RU2-04 TaskEntryBanner mirrors the frozen task-entry-context with the real return chain', async () => {
  const h = await harness(emptyDispatchFetcher);
  const returns: string[] = [];
  const withCase = h.mount(h.TaskEntryBanner, { typeLabel: '分析', projectName: '四店会员资料核查', sourceTitle: '会员资料治理 · 资料一致性核查', onReturnCase: () => { returns.push('case'); } });
  try {
    const banner = byTestId(withCase.tree(), 'task-entry-context');
    assert.ok(banner, 'frozen data-testid task-entry-context');
    assert.match(text(banner), /原归属：分析 Task/);
    assert.match(text(banner), /项目 · 四店会员资料核查/);
    assert.match(text(banner), /来源 Case · 会员资料治理/);
    const back = byTestId(withCase.tree(), 'return-source-case');
    assert.ok(back, 'frozen data-testid return-source-case');
    assert.match(text(back), /返回来源 Case/);
    click(withCase.tree(), node => node.props['data-testid'] === 'return-source-case');
    assert.deepEqual(returns, ['case'], 'the existing source-case return stays wired');
  } finally { withCase.close(); }
  const standalone = h.mount(h.TaskEntryBanner, { typeLabel: '分析', projectName: '四店会员资料核查' });
  try {
    assert.match(text(standalone.tree()), /独立打开原任务/, 'frozen standalone hint when no Case entered the task');
    assert.ok(!byTestId(standalone.tree(), 'return-source-case'), 'no fake return button without a real source');
  } finally { standalone.close(); }
});

// ---------------------------------------------------------------------------
// TaskWorkflow 四步卡让位（折叠，不常驻主列上部，不删功能）
// ---------------------------------------------------------------------------

test('RU2-05 TaskWorkflowDisclosure collapses the four-step strip out of the frozen main-column top', async () => {
  const h = await harness(emptyDispatchFetcher);
  const ui = h.mount(h.TaskWorkflowDisclosure, { children: '四步内容' });
  try {
    const details = findAll(ui.tree(), node => node.type === 'details').at(0);
    assert.ok(details, 'the workflow moves into a disclosure');
    assert.ok(String(details.props.className).includes('task-workflow-disclosure'));
    assert.ok(!details.props.open, 'collapsed by default so it no longer occupies the top of the main column');
    assert.ok(findAll(ui.tree(), node => node.type === 'summary').length === 1);
    assert.match(text(ui.tree()), /四步内容/, 'the workflow itself is preserved, not deleted');
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 保留的草稿页签：真实 activeTask.draft 与 persistDraft 路径
// ---------------------------------------------------------------------------

test('RU2-06 TaskDraftDesk shows the retained draft in its own tab without losing save semantics', async () => {
  const h = await harness(emptyDispatchFetcher);
  const changes: string[] = [], switches: string[] = [];
  let saved = 0;
  const ui = h.mount(h.TaskDraftDesk, {
    typeLabel: '分析', taskName: '四店会员资料一致性核查', projectName: '四店会员资料核查',
    sourceTitle: '会员资料治理', onReturnCase: () => {}, draft: '继续核对四店字段差异',
    externalCount: 0,
    onDraftChange: (value: string) => { changes.push(value); },
    onSave: () => { saved += 1; },
    onSwitch: (panel: string) => { switches.push(panel); },
  });
  try {
    // 草稿页签本身保持四入口与归属上下文（冻结 renderDraft = title+banner+tabs+card）
    assert.ok(byTestId(ui.tree(), 'task-entry-context'), 'draft page keeps the frozen entry banner');
    assert.equal(byTestId(ui.tree(), 'draft-tab')?.props['aria-pressed'], true, 'draft entry is active here');
    const area = findAll(ui.tree(), node => node.type === 'textarea').at(0);
    assert.ok(area, 'frozen saved-draft textarea');
    assert.equal(area.props.value, '继续核对四店字段差异', 'the real draft value is shown, not a mock');
    area.props.onChange({ target: { value: '补充一句' } });
    assert.deepEqual(changes, ['补充一句'], 'typing goes through the same persist path');
    click(ui.tree(), node => text(node).includes('保存草稿'));
    assert.equal(saved, 1);
    click(ui.tree(), node => text(node).includes('继续原任务'));
    assert.deepEqual(switches, ['chat']);
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 外部协作面板的页签条同为四入口（含 draft 接线）
// ---------------------------------------------------------------------------

test('RU2-07 shared TaskViewTabs used by collaboration subpages offers the four frozen entries and switches to draft', async () => {
  const h = await harness(emptyDispatchFetcher);
  const counts: Record<string, number> = {};
  const ui = h.mount(h.TaskViewTabs, {
    projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', archived: false,
    current: 'external', externalCount: 1, refreshToken: 0,
    onSwitch: (panel: string) => { counts[panel] = (counts[panel] ?? 0) + 1; },
    onOpenDrawer: () => {}, onOpenGrantSnapshot: () => {},
  });
  try {
    await ui.settle();
    const strip = findAll(ui.tree(), node => node.type === 'nav' && node.props['aria-label'] === '任务内容').at(0);
    assert.ok(strip, 'the external page keeps the frozen 任务内容 tab bar');
    const buttons = findAll([strip], node => node.type === 'button');
    const labels = buttons.map(node => text(node));
    assert.deepEqual(labels.map(label => label.replace(/\d+$/, '')), ['任务对话', '报告与成果', '保留的草稿', '外部协作'], 'four entries with the frozen wording, no 结论报告 leftover');
    click(ui.tree(), node => text(node) === '保留的草稿');
    assert.equal(counts.draft, 1, 'draft entry reaches the real panel switch');
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// App 接线与 CSS 骨架（沿 tests/external-grant-snapshot-ui.test.ts 的源级断言先例）
// ---------------------------------------------------------------------------

test('RU2-08 App wires the frozen chrome above the workspace grid and the draft panel', async () => {
  const source = await readFile(path.join(process.cwd(), 'src/host/ui/App.tsx'), 'utf8');
  assert.match(source, /currentTaskPanel === 'draft'/, 'the draft panel is reachable from the task view');
  assert.ok(source.includes('TaskViewTabs'), 'chat view renders the four-entry tab bar');
  assert.ok(source.includes('TaskEntryBanner'), 'chat view renders the entry banner');
  assert.ok(source.includes('TaskWorkflowDisclosure'), 'the four-step strip lives inside a disclosure');
  const chrome = source.indexOf('<TaskViewTitle');
  const grid = source.indexOf('task-workspace-layout');
  assert.ok(chrome >= 0 && chrome < grid, 'the frozen title sits above the main/rail grid, not inside the main column');
  assert.ok(!source.includes('结论报告'), 'the renamed 报告与成果 entry replaces the old 结论报告 tab wording in App');
  assert.ok(!source.includes('task-mode-strip'), 'the old three-tab strip is gone from App');
  assert.match(source, /data-task-workspace=/, 'the task view retains its business workspace marker');
  assert.match(source, /onOpenDraft=\{\(\) => switchTaskPanel\('draft'\)\}/, 'the retention card draft row opens the draft tab');
});

test('RU2-09 task shell shares the 252px navigation and keeps the collapsed workflow from per-character wrapping', async () => {
  const dispatch = await readFile(path.join(process.cwd(), 'src/host/ui/external-dispatch.css'), 'utf8');
  const visual = await readFile(path.join(process.cwd(), 'src/host/ui/workspace-visual.css'), 'utf8');
  assert.match(visual, /^\.workspace-panel-navigation\s*\{[^}]*flex:\s*0 0 252px/m, 'Issue #181 uses the strategic 252px public navigation');
  assert.doesNotMatch(visual, /\[data-task-workspace=["']?true["']?\]\s+\.workspace-panel-navigation\s*\{[^}]*(?:flex(?:-basis)?|(?:min-|max-)?width)\s*:/, 'task routes must not size the public navigation independently');
  assert.match(dispatch, /\.task-view-tabs\s*\{/, 'the four-entry tab bar has styles');
  assert.match(dispatch, /\.task-entry-context\s*\{/, 'the entry banner has styles');
  assert.match(dispatch, /\.task-workflow-disclosure \.task-workflow ol\s*\{[^}]*repeat\(2/, '1024 wraps the step cards two-by-two, not per character');
});

// ---------------------------------------------------------------------------
// 回归：既有台账/返回动作不被改名破坏
// ---------------------------------------------------------------------------

test('RU2-10 existing external ledger return actions keep their established wording', async () => {
  const h = await harness(emptyDispatchFetcher);
  const ui = h.mount(h.ExternalWorkPanel, {
    projectId: 'project-a', taskId: 'task-a', taskName: '任务', archived: false,
    panel: 'external', externalCount: 0, refreshToken: 0,
    onSwitchPanel: () => {}, onOpenDrawer: () => {}, onOpenGrantSnapshot: () => {},
  });
  try {
    await ui.settle();
    assert.match(ui.text(), /EXTERNAL COLLABORATION/);
    assert.match(ui.text(), /继续查看原任务/, 'the original task return path stays');
  } finally { ui.close(); }
});
