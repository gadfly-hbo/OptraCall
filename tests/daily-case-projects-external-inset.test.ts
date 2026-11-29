import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';
import type { ExternalTaskSummary } from '../src/host/external-work-types.ts';

/**
 * Issue #155 首审返工 B1：Case「项目与任务」行外派 inset 的 UI 回归。
 * 断言只按真实 task.assignment.issue 匹配注入（DailyCaseProjects.tsx:46-95）：
 * - 仅本 Case 绑定的任务行渲染浅紫 inset（状态、独立台账、不改待回应/轮次文案）；
 * - 其他 Case 的任务、未绑定任务即便台账有真实外派 work 也不渲染；
 * - 空台账与仅取消的台账不渲染；读取失败不破坏表格。
 * 沿 tests/external-delivery-ui.test.ts 的 esbuild+vm hooks 模式与冻结 Demo #case 状态
 * （evidence/implementation/reading/30-case-projects-with-dispatch-1440.png）。
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (offset: number) => new Date(Date.parse('2026-11-28T10:00:00.000Z') + offset).toISOString();

type Element = { type: string | ((props: any) => any); props: Record<string, any> };
const nodes = (node: any): Element[] => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
const text = (node: any): string => node == null || node === false ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(text).join('') : text(node.props?.children);
// 沿 tests/external-delivery-ui.test.ts：nodes 已含全部后代，findAll 直接扁平过滤，不重复计数
const findAll = (tree: Element[], predicate: (node: Element) => boolean): Element[] => nodes(tree).filter(predicate);

let bundle: string | undefined;
async function harness(fetcher: (url: string, init?: RequestInit) => Promise<Response>) {
  const built = await build({
    stdin: { contents: `export {DailyCaseProjects} from './src/host/ui/DailyCaseProjects.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'CaseInsetTest',
    plugins: [{ name: 'case-inset-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'inset-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'inset-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__insetHooks.state(v);export const useRef=v=>globalThis.__insetHooks.ref(v);export const useEffect=(f,d)=>globalThis.__insetHooks.effect(f,d);export const useId=()=>`inset-${globalThis.__insetHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;' }));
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
    const render = () => { cursor = 0; sandbox.__insetHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, tree: () => tree, text: () => text(tree), close: () => { for (const fn of cleanup) fn?.(); } };
  }
  return { ...sandbox.CaseInsetTest, mount };
}

const configFixture = { id: 'config-1', revision: 1 };
const caseRecord = { id: 'case-1', title: '会员资料治理', description: '', judgement: '', nextStep: '', status: 'analyzing', closeReason: null, closedAt: null, revision: 1, createdAt: iso(-DAY), updatedAt: iso(-HOUR) };
const caseIssues = [{ id: 'issue-9', title: '资料一致性核查' } as never];

const task = (id: string, name: string, issue?: { caseId: string; issueId: string }) => ({
  id, name, draft: '', configuration: configFixture, createdAt: iso(-DAY), updatedAt: iso(-HOUR), sessionStorage: 'task' as const,
  ...(issue || id.startsWith('bound') ? { assignment: { type: 'analysis' as const, skill: null, ...(issue ? { issue } : {}) } } : {}),
});
// 真实归属集合：本 Case 绑定、他 Case 绑定、本 Case 另一事项、完全未绑定
const projectTasks = [
  task('task-bound', '四店会员资料一致性核查', { caseId: 'case-1', issueId: 'issue-9' }),
  task('task-other-case', '其他 Case 的任务', { caseId: 'case-2', issueId: 'issue-9' }),
  task('task-other-issue', '本 Case 其他事项的任务', { caseId: 'case-1', issueId: 'issue-8' }),
  task('task-unbound', '未绑定事项的任务'),
];
const caseProject = { schemaVersion: 2 as const, id: 'project-a', name: '四店会员资料核查', configuration: configFixture, rootPath: '/tmp/x', createdAt: iso(-DAY), updatedAt: iso(-HOUR), archivedAt: null, tasks: projectTasks };

const workEntry = (overrides: Partial<ExternalTaskSummary['works'][number]> = {}): ExternalTaskSummary['works'][number] => ({
  workId: 'work-1', revision: 1, status: 'authorized', summary: '核查四店会员字段映射与重复记录', grantId: 'grant-1', grantVersion: 1, createdAt: iso(-HOUR),
  publications: [{ operationId: 'op-1', action: 'issue-create', status: 'succeeded', issueId: '42' }],
  claim: { claimId: 'claim-1', principal: 'executor-a', epoch: 1, leaseDeadline: iso(HOUR / 4), status: 'active' },
  deliveryCount: 0, reviewCount: 0, latestReview: null, ...overrides,
});

function summariesFetcher(tasksByTaskId: Record<string, ExternalTaskSummary['works'][number][]>, fail = false) {
  return async (url: string) => {
    if (fail && String(url).endsWith('/summaries')) throw new TypeError('offline');
    if (String(url).endsWith('/summaries')) return Response.json({ projectId: 'project-a', tasks: Object.entries(tasksByTaskId).map(([taskId, works]) => ({ taskId, works })) });
    return Response.json({});
  };
}

const insetProps = {
  record: caseRecord, issues: caseIssues, scopeControl: null,
  linkedProjects: [{ link: { caseId: 'case-1', projectId: 'project-a', linkedAt: iso(-DAY) }, project: caseProject }],
  projectLinks: [{ caseId: 'case-1', projectId: 'project-a', linkedAt: iso(-DAY) }],
  onLinkProject: () => {}, onEditWork: () => {}, onUnlinkProject: () => {}, onOpenTask: () => {}, onContinueTask: () => {}, onCreateTask: () => {},
};
const insets = (tree: Element[]) => findAll(tree, node => typeof node.props?.className === 'string' && node.props.className.includes('dcp-external-summary'));

test('B1 inset: renders only on the row truly bound to this Case via assignment.issue, with the frozen wording', async t => {
  // 项目级台账对所有任务都返回真实 work —— inset 仍只能落在 assignment.issue 命中本 Case 的行上
  const h = await harness(summariesFetcher({
    'task-bound': [workEntry()],
    'task-other-case': [workEntry({ workId: 'work-x' })],
    'task-other-issue': [workEntry({ workId: 'work-y' })],
    'task-unbound': [workEntry({ workId: 'work-z' })],
  }));
  const ui = h.mount(h.DailyCaseProjects, { ...insetProps, scope: { mode: 'all', issueId: '', manual: false } });
  try {
    await ui.settle();
    const found = insets(ui.tree());
    assert.equal(found.length, 2, 'only the two rows bound to case-1 (issue-9 and issue-8) get an inset');
    assert.match(ui.text(), /本 Task 外部协作/);
    assert.match(ui.text(), /执行中/, 'the status label comes from the real ledger status view');
    assert.match(ui.text(), /独立外派工作台账/);
    assert.match(ui.text(), /不代表本 Task \/ Case 已完成；不改变人的待回应、项目等待记录或当前轮次/, 'the non-escalation wording is exact');
    assert.ok(!ui.text().includes('其他 Case 的任务'), 'a task bound to another Case never enters this table');
    assert.ok(!ui.text().includes('未绑定事项的任务'), 'an unbound task never enters this table even when the project ledger has its work');
  } finally { ui.close(); }
});

test('B1 inset: issue scope keeps the inset on the matching issue row only', async t => {
  const h = await harness(summariesFetcher({
    'task-bound': [workEntry()],
    'task-other-issue': [workEntry({ workId: 'work-y' })],
  }));
  const ui = h.mount(h.DailyCaseProjects, { ...insetProps, scope: { mode: 'issue', issueId: 'issue-9', manual: false } });
  try {
    await ui.settle();
    assert.equal(insets(ui.tree()).length, 1, 'issue scope narrows both the rows and the inset to the active issue');
    assert.match(ui.text(), /四店会员资料一致性核查/);
    assert.ok(!ui.text().includes('本 Case 其他事项的任务'));
  } finally { ui.close(); }
});

test('B1 inset: an empty ledger renders no inset while the table stays intact', async t => {
  const h = await harness(summariesFetcher({ 'task-bound': [], 'task-other-issue': [] }));
  const ui = h.mount(h.DailyCaseProjects, { ...insetProps, scope: { mode: 'all', issueId: '', manual: false } });
  try {
    await ui.settle();
    assert.equal(insets(ui.tree()).length, 0, 'no inset without a real external work');
    assert.match(ui.text(), /四店会员资料一致性核查/, 'the task table still renders');
  } finally { ui.close(); }
});

test('B1 inset: cancelled-only ledgers never re-surface an inset', async t => {
  const h = await harness(summariesFetcher({ 'task-bound': [workEntry({ status: 'cancelled' })] }));
  const ui = h.mount(h.DailyCaseProjects, { ...insetProps, scope: { mode: 'all', issueId: '', manual: false } });
  try {
    await ui.settle();
    assert.equal(insets(ui.tree()).length, 0, 'a cancelled work is not an active dispatch summary');
  } finally { ui.close(); }
});

test('B1 inset: a failed summary read keeps the Case rows and never blocks the table', async t => {
  const h = await harness(summariesFetcher({ 'task-bound': [workEntry()] }, true));
  const ui = h.mount(h.DailyCaseProjects, { ...insetProps, scope: { mode: 'all', issueId: '', manual: false } });
  try {
    await ui.settle();
    assert.equal(insets(ui.tree()).length, 0, 'no inset is invented when the ledger read fails');
    assert.match(ui.text(), /四店会员资料一致性核查/, 'the Case table remains fully rendered');
  } finally { ui.close(); }
});
