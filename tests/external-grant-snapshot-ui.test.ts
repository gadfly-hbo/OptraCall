import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import type { ExternalTaskSummary } from '../src/host/external-work-types.ts';

/**
 * Issue #155 首审返工 B2/B3 的回归测试。
 * B2：「查看本次授权」必须打开只读授权快照抽屉（冻结 Demo viewAuth），不得复用可编辑新派单抽屉。
 * B3：任务页冻结双栏布局（310px 右栏常驻，工作方式卡在右栏顶部）的布局合同与保留卡行为。
 * 组件挂载沿 tests/external-dispatch-ui.test.ts 的 esbuild+vm hooks 模式。
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (offset: number) => new Date(Date.parse('2026-11-28T10:00:00.000Z') + offset).toISOString();

type Element = { type: string | ((props: any) => any); props: Record<string, any> };
const nodes = (node: any): Element[] => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
const text = (node: any): string => node == null || node === false ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(text).join('') : text(node.props?.children);
const findAll = (tree: Element[], predicate: (node: Element) => boolean): Element[] => {
  const found: Element[] = [];
  const walk = (node: any): void => {
    for (const current of nodes(node)) { if (predicate(current)) found.push(current); walk(current.props?.children); }
  };
  walk(tree);
  return found;
};
const click = (tree: Element[], predicate: (node: Element) => boolean) => {
  const target = findAll(tree, predicate).at(-1);
  assert.ok(target, 'expected a clickable node');
  target.props.onClick?.({ preventScroll: true, currentTarget: {} });
};

let bundle: string | undefined;
async function harness(fetcher: (url: string, init?: RequestInit) => Promise<Response>) {
  const built = await build({
    stdin: { contents: `export {ExternalWorkPanel, externalWorkStatusView} from './src/host/ui/ExternalWorkPanel.tsx';export {TaskWorkModeCard, TaskRetentionCard} from './src/host/ui/TaskWorkModeCard.tsx';export {ExternalGrantSnapshotDrawer} from './src/host/ui/ExternalGrantSnapshotDrawer.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'GrantSnapshotTest',
    plugins: [{ name: 'grant-snapshot-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'snapshot-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'snapshot-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__snapshotHooks.state(v);export const useRef=v=>globalThis.__snapshotHooks.ref(v);export const useEffect=(f,d)=>globalThis.__snapshotHooks.effect(f,d);export const useId=()=>`snapshot-${globalThis.__snapshotHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;export const useViewport=(...a)=>({isNarrow:false,viewportWidth:1440});' }));
    } }],
  });
  bundle ??= built.outputFiles[0].text;
  const listeners: Record<string, ((event: unknown) => void)[]> = {};
  const documentStub = { addEventListener(kind: string, handler: (event: unknown) => void) { (listeners[kind] ??= []).push(handler); }, removeEventListener(kind: string, handler: (event: unknown) => void) { listeners[kind] = (listeners[kind] ?? []).filter(item => item !== handler); }, activeElement: null, body: {} };
  const sandbox: Record<string, any> = { fetch: fetcher as typeof fetch, document: documentStub, structuredClone, crypto, Response, Request, Headers, URL, URLSearchParams, setTimeout, clearTimeout, AbortController, window: { addEventListener() {}, removeEventListener() {}, location: { href: 'http://127.0.0.1:4183/' } } };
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
    const render = () => { cursor = 0; sandbox.__snapshotHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, nodes: () => nodes(tree), tree: () => tree, text: () => text(tree), press: (eventKey: string) => { for (const handler of listeners['keydown'] ?? []) handler({ key: eventKey }); }, close: () => { for (const fn of cleanup) fn?.(); } };
  }
  return { ...sandbox.GrantSnapshotTest, mount };
}

const summaryWork = (overrides: Partial<ExternalTaskSummary['works'][number]> = {}): ExternalTaskSummary['works'][number] => ({
  workId: 'work-1', revision: 1, status: 'authorized', summary: '核查四店会员字段映射与重复记录', grantId: 'grant-1', grantVersion: 1, createdAt: iso(-HOUR),
  publications: [{ operationId: 'op-1', action: 'issue-create', status: 'succeeded', issueId: '42' }],
  claim: { claimId: 'claim-1', principal: 'executor-a', epoch: 1, leaseDeadline: iso(HOUR / 4), status: 'active' },
  deliveryCount: 0, reviewCount: 0, latestReview: null, ...overrides,
});
const grantSnapshot = {
  grantId: 'grant-1', grantVersion: 1,
  goal: '核对四店会员资料的一致性，交回可追溯的差异表和检查说明',
  scope: '核查四店会员字段映射与重复记录',
  enterprise: 'ent-1',
  allowedExecutors: ['generic-agent'],
  repository: { stableId: 'example-org/private-work', visibility: 'private' as const },
  validFrom: iso(-HOUR), validUntil: iso(DAY - HOUR),
  assetRefs: [
    { authority: 'optracall/studio', id: '会员与有效会员定义', version: 'v2.1', hash: 'b'.repeat(64) },
    { authority: 'optracall/studio', id: '跨店重复记录数', version: 'v1.3', hash: 'c'.repeat(64) },
  ],
};
const deliveriesView = (status: 'authorized' | 'cancelled' = 'authorized') => ({
  projectId: 'project-a', taskId: 'task-a',
  works: [{
    workId: 'work-1', revision: 1, status, summary: '核查四店会员字段映射与重复记录',
    deliveryCriteria: '覆盖字段映射并列出未核事项；不代外部宣称完成', createdAt: iso(-HOUR),
    publications: [{ operationId: 'op-1', action: 'issue-create' as const, status: 'succeeded' as const, issueId: '42' }],
    claim: status === 'authorized' ? { claimId: 'claim-1', principal: 'executor-a', epoch: 1, leaseDeadline: iso(HOUR / 4), status: 'active' as const } : null,
    grant: grantSnapshot, deliveries: [], reviews: [],
  }],
});

function panelFetcher(entries: 'authorized' | 'cancelled' = 'authorized', cancels: string[] = []) {
  return async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (target.endsWith('/deliveries')) return Response.json(deliveriesView(entries));
    if (target.endsWith('/cancel') && init?.method === 'POST') {
      cancels.push(target);
      return Response.json({ work: { ...summaryWork({ status: 'cancelled' as const, claim: null }), }, stopRequest: { stopRequestId: 'stop-1', workId: 'work-1', status: 'unsupported', createdAt: iso(0), updatedAt: iso(0) } });
    }
    return Response.json({ summary: { projectId: 'project-a', taskId: 'task-a', internalChoice: null, works: [summaryWork(entries === 'cancelled' ? { status: 'cancelled' as const, claim: null } : {})] }, pause: null });
  };
}

// ---------------------------------------------------------------------------
// B2: read-only grant snapshot drawer behind 查看本次授权 (frozen Demo viewAuth)
// ---------------------------------------------------------------------------

test('B2 panel: 查看本次授权 opens the read-only grant snapshot drawer, never the editable dispatch drawer', async t => {
  const h = await harness(panelFetcher());
  const drawerOpens: number[] = [];
  const snapshotOpens: string[] = [];
  const ui = h.mount(h.ExternalWorkPanel, {
    projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', panel: 'external', externalCount: 1,
    onSwitchPanel: () => {}, onOpenDrawer: () => { drawerOpens.push(1); }, onOpenGrantSnapshot: (workId: string) => { snapshotOpens.push(workId); },
  });
  try {
    await ui.settle();
    click(ui.tree(), node => node.type === 'button' && text(node).includes('查看本次授权'));
    assert.deepEqual(snapshotOpens, ['work-1'], 'the review entry opens the snapshot for the real workId');
    assert.deepEqual(drawerOpens, [], 'the editable new-dispatch drawer callback is not used for 查看本次授权');
  } finally { ui.close(); }
});

test('B2 snapshot: the read-only drawer re-renders the persisted grant exactly like the frozen Demo viewAuth', async t => {
  const h = await harness(panelFetcher());
  const closes: number[] = [];
  const ui = h.mount(h.ExternalGrantSnapshotDrawer, {
    open: true, projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', workId: 'work-1',
    onClose: () => { closes.push(1); }, onCancelled: () => {},
  });
  try {
    await ui.settle();
    // frozen Demo viewAuth: heading + sub + read-only dl + callout + footer
    assert.match(ui.text(), /本次必要授权/, 'the snapshot drawer heading matches the frozen Demo');
    assert.match(ui.text(), /授权快照保留，可回看；不会因浏览而扩大/, 'the snapshot sub-line is exact');
    assert.match(ui.text(), /原任务/, 'the snapshot starts from the real task');
    assert.match(ui.text(), /四店会员资料一致性核查/);
    assert.match(ui.text(), /核对四店会员资料的一致性，交回可追溯的差异表和检查说明/, 'the goal comes from the persisted grant, not a blank form');
    assert.match(ui.text(), /渠道/);
    assert.match(ui.text(), /GitHub Issue/);
    assert.match(ui.text(), /接单方式/);
    assert.match(ui.text(), /通用 Agent|通用Agent/);
    assert.match(ui.text(), /执行者/);
    assert.match(ui.text(), /example-org\/private-work/, 'the repository is the granted stable id');
    assert.match(ui.text(), /private/, 'visibility is shown');
    assert.match(ui.text(), /只读资产/, 'the assets row exists');
    assert.match(ui.text(), /v2\.1/);
    assert.match(ui.text(), /v1\.3/, 'exact asset versions are re-readable');
    assert.match(ui.text(), /期限/);
    assert.match(ui.text(), /24 小时或工作结束，以先到为准|24小时或工作结束/);
    assert.match(ui.text(), /资源与费用/, 'quota and cost appear in the reviewable snapshot');
    assert.match(ui.text(), /1 个工作片段|1个工作片段/);
    assert.match(ui.text(), /不触发 WorkBuddy|不申请|零 WorkBuddy|WorkBuddy 触发 0/);
    assert.match(ui.text(), /费用未知，不等于免费|费用未知不等于免费|不等于免费/);
    assert.match(ui.text(), /较低已批准策略优先|较低策略优先/);
    assert.match(ui.text(), /动作/);
    assert.match(ui.text(), /覆盖字段映射并列出未核事项/, 'the delivery criteria are part of the snapshot');
    assert.match(ui.text(), /资产留在实际 OptraCall 运行实例/, 'the asset-residency callout is exact');
    assert.match(ui.text(), /受保护入口/);
    // read-only: no editable form controls and no second dispatch possible from here
    assert.equal(findAll(ui.tree(), node => node.type === 'textarea').length, 0, 'the snapshot has no editable goal box');
    assert.equal(findAll(ui.tree(), node => node.type === 'select').length, 0, 'the snapshot has no editable selects');
    assert.ok(!findAll(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派，范围内自主推进')).length, 'the snapshot never offers a dispatch confirm');
    const buttons = findAll(ui.tree(), node => node.type === 'button').map(node => text(node));
    assert.ok(buttons.some(label => label.includes('取消外派并撤回访问')), 'active work: revoke stays available from the snapshot');
    assert.ok(buttons.some(label => label.includes('返回')), 'the snapshot footer offers 返回');
    ui.press('Escape');
    assert.deepEqual(closes, [1], 'Escape closes the snapshot drawer without touching the ledger');
  } finally { ui.close(); }
});

test('B2 snapshot: a cancelled work shows the revoked snapshot without a second revoke action', async t => {
  const h = await harness(panelFetcher('cancelled'));
  const ui = h.mount(h.ExternalGrantSnapshotDrawer, {
    open: true, projectId: 'project-a', taskId: 'task-a', taskName: '任务', workId: 'work-1',
    onClose: () => {}, onCancelled: () => {},
  });
  try {
    await ui.settle();
    assert.match(ui.text(), /本次必要授权/, 'the cancelled snapshot remains reviewable');
    assert.match(ui.text(), /已撤回/, 'the revoked state is disclosed in the snapshot');
    assert.ok(!findAll(ui.tree(), node => node.type === 'button' && text(node).includes('取消外派并撤回访问')).length, 'a cancelled work never offers a second revoke');
  } finally { ui.close(); }
});

test('B2 snapshot: revoke from the snapshot posts exactly one cancel and reports back', async t => {
  const cancels: string[] = [];
  const h = await harness(panelFetcher('authorized', cancels));
  const done: string[] = [];
  const ui = h.mount(h.ExternalGrantSnapshotDrawer, {
    open: true, projectId: 'project-a', taskId: 'task-a', taskName: '任务', workId: 'work-1',
    onClose: () => {}, onCancelled: (workId: string) => { done.push(workId); },
  });
  try {
    await ui.settle();
    click(ui.tree(), node => node.type === 'button' && text(node).includes('取消外派并撤回访问'));
    ui.render();
    assert.match(ui.text(), /撤回新的领取与资产访问资格/, 'revoke from the snapshot explains the honest stop semantics before acting');
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认取消外派'));
    await ui.settle();
    assert.deepEqual(cancels, ['/api/projects/project-a/tasks/task-a/external-dispatch/works/work-1/cancel'], 'revoke uses the owner-bound cancel route once');
    assert.deepEqual(done, ['work-1'], 'the caller closes and refreshes the ledger after the revoke receipt');
  } finally { ui.close(); }
});

test('B2 panel: the no-work suggestion CTA still opens the editable dispatch drawer', async t => {
  const h = await harness(async () => Response.json({ summary: { projectId: 'project-a', taskId: 'task-a', internalChoice: null, works: [] }, pause: null }));
  const opens: number[] = [];
  const ui = h.mount(h.ExternalWorkPanel, {
    projectId: 'project-a', taskId: 'task-a', taskName: '任务', panel: 'external',
    onSwitchPanel: () => {}, onOpenDrawer: () => { opens.push(1); },
  });
  try {
    await ui.settle();
    click(ui.tree(), node => node.type === 'button' && text(node).includes('查看外派建议与授权'));
    assert.deepEqual(opens, [1], 'the new-dispatch path is unchanged');
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// B3: frozen two-column task layout — 310px right rail contract (layout CSS + App wiring)
// ---------------------------------------------------------------------------

test('B3 layout: external-dispatch.css carries the frozen 310px right-rail grid with a stacking breakpoint', async t => {
  const css = await readFile(path.join(process.cwd(), 'src/host/ui/external-dispatch.css'), 'utf8');
  assert.match(css, /\.task-workspace-layout\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+310px/, 'the task grid mirrors the Demo minmax(0,1fr) 310px columns');
  assert.match(css, /\.task-workspace-rail/, 'the right rail has its own container');
  assert.match(css, /@media\s*\(max-width:\s*(1023|1024)px\)[\s\S]*?\.task-workspace-layout\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/, 'narrow screens stack the rail below the main column instead of overflowing');
});

test('B3 layout: App wires the work-mode card into the right rail above the retention card, out of the centered tools column', async t => {
  const app = await readFile(path.join(process.cwd(), 'src/host/ui/App.tsx'), 'utf8');
  const railAt = app.indexOf('task-workspace-rail');
  const cardAt = app.indexOf('<TaskWorkModeCard');
  const toolsAt = app.indexOf('task-workspace-tools');
  assert.ok(railAt >= 0, 'the task view renders a right rail aside');
  assert.ok(cardAt >= 0, 'the work-mode card is still mounted');
  assert.ok(toolsAt >= 0, 'the existing tools column remains for the other panels');
  assert.ok(railAt < cardAt, 'TaskWorkModeCard lives inside the rail, not the centered tools column');
  assert.match(app, /task-workspace-rail[\s\S]{0,4000}<TaskRetentionCard/, 'the 本任务保留 card sits below the work-mode card in the same rail');
});

test('B3 retention card: real task facts render the three retained rows with working return paths', async t => {
  const h = await harness(async () => Response.json({}));
  const counts = { report: 0, draft: 0, case: 0 };
  const ui = h.mount(h.TaskRetentionCard, {
    taskName: '四店会员资料一致性核查',
    hasDraft: true,
    sourceCase: { caseId: 'case-1', caseTitle: '会员资料治理' },
    onOpenReport: () => { counts.report += 1; },
    onOpenDraft: () => { counts.draft += 1; },
    onOpenCase: () => { counts.case += 1; },
  });
  try {
    await ui.settle();
    assert.match(ui.text(), /本任务保留/, 'the rail card keeps the Demo heading');
    assert.match(ui.text(), /原报告/);
    assert.match(ui.text(), /业务草稿/);
    assert.match(ui.text(), /草稿已随任务保留|跨页保留/, 'the draft row reflects the real persisted draft');
    assert.match(ui.text(), /会员资料治理/, 'the Case row uses the real source Case');
    click(ui.tree(), node => node.type === 'button' && text(node).includes('打开报告'));
    click(ui.tree(), node => node.type === 'button' && text(node).includes('查看草稿'));
    click(ui.tree(), node => node.type === 'button' && text(node).includes('打开 Case'));
    assert.deepEqual(counts, { report: 1, draft: 1, case: 1 }, 'each row wires its real return path');
  } finally { ui.close(); }
});

test('B3 retention card: without a source Case the row stays honest and offers no fake link', async t => {
  const h = await harness(async () => Response.json({}));
  const ui = h.mount(h.TaskRetentionCard, {
    taskName: '独立任务', hasDraft: false, sourceCase: undefined,
    onOpenReport: () => {}, onOpenDraft: () => {}, onOpenCase: () => { throw new Error('must not be offered without a real Case'); },
  });
  try {
    await ui.settle();
    assert.match(ui.text(), /未关联 Case/, 'an unbound task never invents a Case link');
    assert.match(ui.text(), /尚无草稿|暂无草稿/, 'no draft is pretended when the task has none');
  } finally { ui.close(); }
});
