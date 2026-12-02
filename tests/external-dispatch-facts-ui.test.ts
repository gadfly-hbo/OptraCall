/**
 * Issue #167 R1/R2/R3/R4：授权抽屉、设置、工作方式卡的事实呈现与刷新。
 *
 * 覆盖：
 * - 抽屉显示 Host 读到的真实可见性（public/private/unknown），提交同一事实；缺事实时如实写「可见性未知」，
 *   不再写死 private。
 * - 抽屉显示本次有效额度（默认 1 个工作片段 / 24 小时窗口）与「费用未知」，不猜剩余量。
 * - 设置与抽屉订阅既有连接变更事件，事件后仅重新 GET 本机事实；迟到的旧响应不覆盖当前任务的新事实。
 * - 工作方式卡按 none/failed/current/stale 如实显示：失败可定位可重试，旧建议标注非本轮，不冒充成功。
 * 组件挂载沿 tests/external-dispatch-v2-ui.test.ts 的 esbuild+vm hooks 模式（本文件补 window 事件分发）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

type Element = { type: string | ((props: any) => any); props: Record<string, any> };
const nodes = (node: any): Element[] => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
const text = (node: any): string => node == null || node === false ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(text).join('') : text(node.props?.children);
const findAll = (tree: Element[], predicate: (node: Element) => boolean): Element[] => {
  const found: Element[] = [];
  const walk = (node: any): void => { for (const current of nodes(node)) { if (predicate(current)) found.push(current); walk(current.props?.children); } };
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
    stdin: { contents: `export {ExternalDispatchDrawer} from './src/host/ui/ExternalDispatchDrawer.tsx';export {ExternalDispatchSettings} from './src/host/ui/ExternalDispatchSettings.tsx';export {TaskWorkModeCard} from './src/host/ui/TaskWorkModeCard.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'DispatchFactsUiTest',
    plugins: [{ name: 'dispatch-facts-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'dispatch-facts-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'dispatch-facts-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__dispatchFactsHooks.state(v);export const useRef=v=>globalThis.__dispatchFactsHooks.ref(v);export const useEffect=(f,d)=>globalThis.__dispatchFactsHooks.effect(f,d);export const useId=()=>`facts-${globalThis.__dispatchFactsHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;' }));
    } }],
  });
  bundle ??= built.outputFiles[0].text;
  const listeners: Record<string, ((event: unknown) => void)[]> = {};
  const documentStub = { addEventListener(kind: string, handler: (event: unknown) => void) { (listeners[kind] ??= []).push(handler); }, removeEventListener(kind: string, handler: (event: unknown) => void) { listeners[kind] = (listeners[kind] ?? []).filter(item => item !== handler); }, activeElement: null, body: {}, querySelector: () => null };
  const sandbox: Record<string, any> = { fetch: fetcher as typeof fetch, document: documentStub, structuredClone, crypto, Response, Request, Headers, URL, URLSearchParams, setTimeout, clearTimeout, AbortController,
    window: {
      addEventListener(kind: string, handler: (event: unknown) => void) { (listeners[`window:${kind}`] ??= []).push(handler); },
      removeEventListener(kind: string, handler: (event: unknown) => void) { listeners[`window:${kind}`] = (listeners[`window:${kind}`] ?? []).filter(item => item !== handler); },
      location: { href: 'http://127.0.0.1:4183/' },
    } };
  runInNewContext(bundle, sandbox);
  const emit = (kind: string) => { for (const handler of [...(listeners[`window:${kind}`] ?? [])]) handler(new Event(kind)); };
  function mount(Component: (props: any) => Element, props: Record<string, any>) {
    const values: any[] = [], dependencies: any[][] = [], effects: (() => void)[] = [], cleanups: (() => void)[] = [];
    let cursor = 0, tree: Element;
    const hooks = {
      cursor: () => cursor,
      state(initial: any) { const i = cursor++; if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial; return [values[i], (v: any) => { values[i] = typeof v === 'function' ? v(values[i]) : v; }]; },
      ref(initial: any) { const i = cursor++; return values[i] ??= { current: initial }; },
      effect(fn: () => any, deps: any[]) { const i = cursor++; if (!dependencies[i] || deps.some((v, n) => v !== dependencies[i][n])) { dependencies[i] = deps; effects.push(() => { cleanups[i]?.(); cleanups[i] = fn(); }); } },
    };
    const render = () => { cursor = 0; sandbox.__dispatchFactsHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, nodes: () => nodes(tree), tree: () => tree, text: () => text(tree), emit, close: () => { for (const fn of cleanups) fn?.(); } };
  }
  return { ...sandbox.DispatchFactsUiTest, mount, emit, listeners };
}

const HOUR = 3_600_000;
const GITHUB = { connectionId: 'conn-uuid-1', accountId: '90210', accountLabel: 'synthetic-bot', repositories: ['example-org/public-work', 'example-org/second'] };
const ENTERPRISES = [{ id: 'ent-uuid-1', name: '合成企业甲' }];
const FACTS = [
  { stableId: 'example-org/public-work', visibility: 'public' as const, checkedAt: '2026-12-01T08:00:00.000Z' },
  { stableId: 'example-org/second', visibility: 'unknown' as const },
];
const dispatchOptions = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'project-a', taskId: 'task-a',
  github: GITHUB, enterprises: ENTERPRISES, associatedEnterpriseId: 'ent-uuid-1',
  cloudReceiver: { ready: true }, repositoryFacts: FACTS, ...overrides,
});

const drawerProps = (overrides: Record<string, unknown> = {}) => ({
  open: true, projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', piece: '核查四店会员字段映射与重复记录',
  onClose: () => {}, onChooseInternal: () => {}, onAuthorized: () => {}, ...overrides,
});

async function fillFourSections(ui: any) {
  const byId = (id: string) => findAll(ui.tree(), node => node.type === 'textarea' && node.props.id === id).at(-1);
  for (const [id, value] of Object.entries({ 'ed-goal': '核对四店会员口径', 'ed-scope': '核查四店会员字段映射与重复记录', 'ed-forbidden': '禁止读取真实业务数据', 'ed-criteria': '按业务目标与范围核对交付' })) {
    const box = byId(id);
    assert.ok(box, `textarea #${id} must exist`);
    box!.props.onChange?.({ target: { value } });
    ui.render();
  }
}

function recordingFetcher(state: { bodies: unknown[]; options?: () => Record<string, unknown>; candidates?: unknown[] }) {
  return async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (target.endsWith('/dispatch-options')) return Response.json((state.options ?? (() => dispatchOptions()))());
    if (target.endsWith('/disclosure-candidates')) return Response.json({ projectId: 'project-a', taskId: 'task-a', candidates: state.candidates ?? [], faults: [], catalog: state.candidates?.length ? 'ok' : 'empty' });
    if (target.endsWith('/authorize')) { state.bodies.push(JSON.parse(String(init?.body))); return Response.json({ grant: { grantId: 'g-1' }, work: { workId: 'w-9' } }); }
    if (target.endsWith('/external-dispatch')) return Response.json({ summary: { projectId: 'project-a', taskId: 'task-a', internalChoice: null, works: [] }, pause: null });
    return Response.json({});
  };
}

// ---------------------------------------------------------------------------
// 授权抽屉：真实可见性与额度
// ---------------------------------------------------------------------------

test('R1/R4 drawer: the real Host visibility and the effective quota are shown and submitted, never a hardcoded private', async t => {
  const state: { bodies: unknown[]; options?: () => Record<string, unknown> } = { bodies: [] };
  const h = await harness(recordingFetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /可见性：public/, 'the public repository is disclosed as public');
    assert.ok(!/· private/.test(ui.text()), 'no hardcoded private label anywhere in the drawer');
    const preview = findAll(ui.tree(), node => node.props['aria-label'] === '确切内容快照').at(-1);
    assert.ok(preview, 'the exact snapshot block exists');
    assert.match(text(preview), /example-org\/public-work · public/, 'the snapshot states the same fact');
    assert.match(ui.text(), /1 个工作片段 \/ 24 小时窗口/, 'the effective per-dispatch quota is a real value, not a new limit');
    assert.match(ui.text(), /费用未知/, 'the cost is unknown and says so');
    assert.ok(!/剩余[^，。；]{0,6}\d/.test(ui.text()), 'no remaining quota is invented');
    await fillFourSections(ui);
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.equal(state.bodies.length, 1);
    assert.deepEqual((state.bodies[0] as Record<string, any>).repository, { stableId: 'example-org/public-work', visibility: 'public' }, 'the drawer submits the same fact the Host showed');
  } finally { ui.close(); }
});

test('R1 drawer: an unverified repository is disclosed as unknown and submitted as unknown, never guessed private', async t => {
  const state: { bodies: unknown[]; options?: () => Record<string, unknown> } = { bodies: [], options: () => dispatchOptions({ github: { ...GITHUB, repositories: ['example-org/second'] }, repositoryFacts: [{ stableId: 'example-org/second', visibility: 'unknown' }] }) };
  const h = await harness(recordingFetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /可见性未知（Host 未能核实）/, 'the unverified state is labelled exactly as frozen');
    await fillFourSections(ui);
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.deepEqual((state.bodies[0] as Record<string, any>).repository, { stableId: 'example-org/second', visibility: 'unknown' }, 'the client never invents a visibility the Host did not verify');
  } finally { ui.close(); }
  // an older Host without repositoryFacts can only report unknown, never private
  const legacyHost: { bodies: unknown[]; options?: () => Record<string, unknown> } = { bodies: [], options: () => { const { repositoryFacts, ...rest } = dispatchOptions(); void repositoryFacts; return rest; } };
  const h2 = await harness(recordingFetcher(legacyHost));
  const ui2 = h2.mount(h2.ExternalDispatchDrawer, drawerProps());
  try {
    await ui2.settle();
    assert.match(ui2.text(), /可见性未知（Host 未能核实）/);
    assert.ok(!/· private/.test(ui2.text()));
  } finally { ui2.close(); }
});

test('R1 drawer: an old connection without repository metadata capability gets an exact re-verify hint', async t => {
  const state: { bodies: unknown[]; options?: () => Record<string, unknown> } = {
    bodies: [],
    options: () => dispatchOptions({ repositoryFacts: [{ stableId: 'example-org/public-work', visibility: 'unknown', reason: 'repository_metadata_capability_missing' }] }),
  };
  const h = await harness(recordingFetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /可见性未知（Host 未能核实）/);
    assert.match(ui.text(), /旧连接/, 'the gap names the old verified connection');
    assert.match(ui.text(), /重新核验/, 'the recovery is re-verification, not an automatic permission expansion');
    assert.ok(!/自动扩大权限/.test(ui.text().replace('产品不会自动扩大权限', '')) || /不会自动扩大权限/.test(ui.text()));
  } finally { ui.close(); }
});

test('R6.1 drawer: a refused confirmation re-reads the Host fact and asks for a fresh confirm instead of resubmitting the old value', async t => {
  let optionsReads = 0;
  const bodies: unknown[] = [];
  const facts = [
    [{ stableId: 'example-org/public-work', visibility: 'private' as const }],
    [{ stableId: 'example-org/public-work', visibility: 'public' as const, checkedAt: '2026-12-01T09:00:00.000Z' }],
  ];
  const h = await harness(async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (target.endsWith('/dispatch-options')) { optionsReads += 1; return Response.json(dispatchOptions({ repositoryFacts: facts[Math.min(optionsReads - 1, 1)] })); }
    if (target.endsWith('/disclosure-candidates')) return Response.json({ projectId: 'project-a', taskId: 'task-a', candidates: [], faults: [], catalog: 'empty' });
    if (target.endsWith('/authorize')) {
      bodies.push(JSON.parse(String(init?.body)));
      return Response.json({ code: 'external_repository_visibility_changed' }, { status: 409 });
    }
    return Response.json({});
  });
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /可见性：private/, 'the user first sees the private fact');
    await fillFourSections(ui);
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.equal(bodies.length, 1);
    assert.deepEqual((bodies[0] as Record<string, any>).repository, { stableId: 'example-org/public-work', visibility: 'private' }, 'the first confirmation submits what was shown');
    assert.equal(optionsReads, 2, 'the refusal re-reads the Host facts instead of keeping the stale one');
    assert.match(ui.text(), /可见性已变化/, 'the refusal is shown as a visibility change');
    assert.match(ui.text(), /可见性：public/, 'the fresh fact is displayed for a new confirmation');
    await fillFourSections(ui);
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.deepEqual((bodies[1] as Record<string, any>).repository, { stableId: 'example-org/public-work', visibility: 'public' }, 'the second confirmation submits the re-displayed fact');
  } finally { ui.close(); }
});

test('R3 drawer: the existing connection-changed event re-reads dispatch options locally, and a late old response cannot overwrite the newer fact', async t => {
  let optionsReads = 0;
  let releaseFirst: ((value: Response) => void) | undefined;
  const h = await harness(async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (target.endsWith('/dispatch-options')) {
      optionsReads += 1;
      if (optionsReads === 1) return new Promise<Response>(resolve => { releaseFirst = resolve; });
      return Response.json(dispatchOptions({ repositoryFacts: [{ stableId: 'example-org/public-work', visibility: 'private', checkedAt: '2026-12-01T09:00:00.000Z' }] }));
    }
    if (target.endsWith('/disclosure-candidates')) return Response.json({ projectId: 'project-a', taskId: 'task-a', candidates: [], faults: [], catalog: 'empty' });
    return Response.json({});
  });
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    ui.render();
    ui.emit('optracall:service-connections-changed');
    await ui.settle();
    assert.equal(optionsReads, 2, 'the event re-reads the local facts once');
    assert.match(ui.text(), /可见性：private/, 'the newer fact is displayed');
    releaseFirst?.(Response.json(dispatchOptions({ repositoryFacts: [{ stableId: 'example-org/public-work', visibility: 'public' }] })));
    await ui.settle();
    assert.match(ui.text(), /可见性：private/, 'the late response of the older read never overwrites the current task fact');
    assert.ok(!/可见性：public/.test(ui.text()));
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 设置：连接变更事件后的本地刷新
// ---------------------------------------------------------------------------

const baseSettings = (overrides: Record<string, unknown> = {}) => ({
  core: {
    github: { status: 'verified', verified: true, accountLabel: 'synthetic-bot', repositories: ['example-org/public-work'] },
    protectedMcp: { available: false, reason: 'protected_mcp_endpoint_not_mounted' },
    executorClosedLoop: { verified: false, reason: 'executor_closed_loop_not_exercised' },
  },
  optional: { optional: true, defaultState: 'integration_unverified', connection: 'synthetic', ready: false, verification: { apiOnline: 'unverified', connector: 'unverified', joint: 'unverified' }, quota: { limit: 3 } },
  cloudReceiver: { ready: false, reason: 'cloud_receiver_not_configured' },
  localMcp: null,
  ...overrides,
});

test('R3 settings: both cards stay consistent after a global connection change, with local GETs only', async t => {
  let reads = 0;
  const state = { posts: [] as string[] };
  const h = await harness(async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/settings')) {
      reads += 1;
      return Response.json(reads === 1
        ? baseSettings()
        : baseSettings({
            core: { github: { status: 'verified', verified: true, accountLabel: 'synthetic-bot-2', repositories: ['example-org/public-work'] }, protectedMcp: { available: false }, executorClosedLoop: { verified: false } },
            cloudReceiver: { ready: false, reason: 'synthetic-unknown-reason' },
          }));
    }
    return Response.json({});
  });
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.match(ui.text(), /synthetic-bot（已核验）|synthetic-bot/);
    assert.match(ui.text(), /未配置/, 'the first read shows the unconfigured receiver');
    assert.equal(reads, 1);
    ui.emit('optracall:service-connections-changed');
    await ui.settle();
    assert.equal(reads, 2, 'the event triggers exactly one local re-read');
    assert.match(ui.text(), /synthetic-bot-2/, 'the GitHub card follows the connection change');
    assert.match(ui.text(), /未就绪（synthetic-unknown-reason）/, 'the receiver card follows the same change');
    assert.deepEqual(state.posts, [], 'refreshing connection facts never posts or triggers GitHub reads');
  } finally { ui.close(); }
});

test('R3 settings: a late response from an older read cannot overwrite the current facts', async t => {
  let reads = 0;
  let releaseFirst: ((value: Response) => void) | undefined;
  const h = await harness(async (url: string) => {
    const target = String(url);
    if (target.endsWith('/settings')) {
      reads += 1;
      if (reads === 1) return new Promise<Response>(resolve => { releaseFirst = resolve; });
      return Response.json(baseSettings({ core: { github: { status: 'verified', verified: true, accountLabel: 'newest-account', repositories: [] }, protectedMcp: { available: false }, executorClosedLoop: { verified: false } } }));
    }
    return Response.json({});
  });
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    ui.render();
    ui.emit('optracall:service-connections-changed');
    await ui.settle();
    assert.equal(reads, 2);
    assert.match(ui.text(), /newest-account/);
    releaseFirst?.(Response.json(baseSettings()));
    await ui.settle();
    assert.match(ui.text(), /newest-account/, 'the stale first response is discarded');
    assert.ok(!/synthetic-bot/.test(ui.text()));
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 工作方式卡：none/failed/current/stale
// ---------------------------------------------------------------------------

const cardProps = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'project-a', taskId: 'task-a', onSummary: () => {}, onAuthorize: () => {}, onOpenWork: () => {},
  ...overrides,
});
const cardFetcher = () => async (url: string) => {
  const target = String(url);
  if (target.endsWith('/external-dispatch')) return Response.json({ summary: { projectId: 'project-a', taskId: 'task-a', internalChoice: null, works: [] }, pause: null });
  return Response.json({});
};
const PROPOSAL = { goal: '核对四店会员口径', scope: '只核对字段映射', forbidden: '不修改生产', summary: '字段映射核查', deliveryCriteria: '交回准确差异和未知' };

test('R2 card: a failed proposal shows a locatable error and a retry, never a success badge', async t => {
  const h = await harness(cardFetcher());
  let prepared = 0;
  const ui = h.mount(h.TaskWorkModeCard, cardProps({ proposalState: 'failed', proposalError: { code: 'external_proposal_missing_summary', field: 'summary', message: '缺少必填字段 summary。' }, onPrepare: () => { prepared += 1; } }));
  try {
    await ui.settle();
    assert.match(ui.text(), /external_proposal_missing_summary/, 'the failure code stays locatable');
    assert.match(ui.text(), /summary/, 'the failing field is named');
    assert.match(ui.text(), /未能准备|未成功|失败/, 'the card states the failure honestly');
    assert.match(ui.text(), /请原 Agent 重新准备|重试|修正/, 'the Agent can retry through the original connection');
    click(ui.tree(), node => node.type === 'button' && text(node).includes('请原 Agent'));
    assert.equal(prepared, 1);
    assert.ok(!/原任务 Agent 的建议/.test(ui.text()), 'a failure is not dressed as an Agent suggestion');
  } finally { ui.close(); }
});

test('R2 card: an older success is labelled stale and never presented as this round', async t => {
  const h = await harness(cardFetcher());
  const ui = h.mount(h.TaskWorkModeCard, cardProps({ proposal: PROPOSAL, proposalState: 'stale', onPrepare: () => {} }));
  try {
    await ui.settle();
    assert.match(ui.text(), /旧建议/, 'the stale suggestion is labelled');
    assert.match(ui.text(), /非本轮/, 'stale means not this round');
    assert.match(ui.text(), /字段映射核查/, 'the old content stays readable');
  } finally { ui.close(); }
});

test('R2 card: a current suggestion keeps today\'s presentation and a prepared-none state stays honest', async t => {
  const h = await harness(cardFetcher());
  const current = h.mount(h.TaskWorkModeCard, cardProps({ proposal: PROPOSAL, proposalState: 'current', onPrepare: () => {} }));
  try {
    await current.settle();
    assert.match(current.text(), /原任务 Agent 的建议/);
    assert.match(current.text(), /字段映射核查/);
    assert.ok(!/旧建议/.test(current.text()));
  } finally { current.close(); }
  const none = h.mount(h.TaskWorkModeCard, cardProps({ proposalState: 'none', onPrepare: () => {} }));
  try {
    await none.settle();
    assert.match(none.text(), /尚无已保存的外派建议/);
  } finally { none.close(); }
});

test('restricted proposal views retire before a new mount or binding floor, while fresh native proposals and ordinary history remain', async () => {
  for (const [preparedAt, floor, restricted, expected] of [[1000, 2000, true, false], [2001, 2000, true, true],
    [undefined, 2000, true, false], [1000, null, true, false], [1000, 2000, false, true]] as const) {
    const policy = { restricted, allowed: true, reason: 'eligible', zeroExcerptOnly: restricted, contextStartAt: floor, permissionDigest: 'a'.repeat(64),
      bindingSelectionDigest: 'b'.repeat(64), hasHostBinding: true, bindingRepositories: GITHUB.repositories };
    const h = await harness(async url => String(url).endsWith('/dispatch-options')
      ? Response.json(dispatchOptions({ memberPackPolicy: policy, zeroExcerptOnly: restricted }))
      : String(url).endsWith('/external-dispatch')
        ? Response.json({ summary: { projectId: 'project-a', taskId: 'task-a', internalChoice: null, works: [] }, pause: null, memberPackPolicy: policy })
        : Response.json({ candidates: [], faults: [], catalog: 'empty' }));
    const card = h.mount(h.TaskWorkModeCard, cardProps({ proposal: PROPOSAL, proposalPreparedAt: preparedAt, proposalState: 'current' }));
    const drawer = h.mount(h.ExternalDispatchDrawer, drawerProps({ proposal: PROPOSAL, proposalPreparedAt: preparedAt }));
    try {
      await card.settle(); await drawer.settle();
      assert.equal(card.text().includes(PROPOSAL.summary), expected);
      const title = findAll(drawer.tree(), node => node.props.id === 'ed-summary').at(-1)!;
      assert.equal(title.props.value, expected ? PROPOSAL.summary : '');
      assert.equal(drawer.text().includes('标题：' + PROPOSAL.summary), false, 'retirement notice never echoes old text');
    } finally { card.close(); drawer.close(); }
  }
});
