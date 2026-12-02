/**
 * Issue #155 v0.5 E09：设置四区（ExternalDispatchSettings）按冻结 Demo #setup 对齐的行为合同测试。
 *
 * 覆盖（ui-implementation-mapping §1 设置行、spec §9 L155-161、交接简报行为合同 6/9）：
 * - ① GitHub：当前连接/账号/仓库范围（来自真实 settings）；
 * - ② 云端接单器：ready/reason 中文（未配置／未就绪〈原因〉／已就绪）＋「一次性接入由维护者完成，产品不提供
 *   安装/权限变更按钮」＋ workflow 路径/ref/受审版本只在 ready 且 Host 提供时显示；核对按钮只使用可信仓库候选；
 * - ③ 本地资产 MCP：Host 自动管理声明＋最近任务会话 capabilities.localAssetMcp（tools/clientCalls/
 *   serverHandlerCalls/failure；无则「尚无会话记录」）＋失败原因与「重试」（重试只是提示在原任务重新发起，零出站）；
 * - ④ 后续范围：WB 自动触发、第三方本地/远端资产 MCP、云端资产库/同步、飞书邮箱完整外派、远程 Skill 计算、
 *   正式资产写入——仅说明，无任何可启用开关；远端 MCP 入口保持「不可用（本期延期）」。
 * - 删除 WB 可选适配卡与「资产工作 MCP」旧文案；不出现「模拟」按钮。
 * 组件挂载沿 tests/external-dispatch-v2-ui.test.ts 的 esbuild+vm hooks 模式。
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
    stdin: { contents: `export {ExternalDispatchSettings} from './src/host/ui/ExternalDispatchSettings.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'SettingsV2Test',
    plugins: [{ name: 'settings-v2-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'settings-v2-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'settings-v2-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__settingsHooks.state(v);export const useRef=v=>globalThis.__settingsHooks.ref(v);export const useEffect=(f,d)=>globalThis.__settingsHooks.effect(f,d);export const useId=()=>`st-${globalThis.__settingsHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;' }));
    } }],
  });
  bundle ??= built.outputFiles[0].text;
  const sandbox: Record<string, any> = { fetch: fetcher as typeof fetch, document: { addEventListener() {}, removeEventListener() {}, activeElement: null, body: {} }, structuredClone, crypto, Response, Request, Headers, URL, URLSearchParams, setTimeout, clearTimeout, AbortController, window: { addEventListener() {}, removeEventListener() {}, location: { href: 'http://127.0.0.1:4183/' } } };
  runInNewContext(bundle, sandbox);
  function mount(Component: (props: any) => Element, props: Record<string, any>) {
    const values: any[] = [], dependencies: any[][] = [], effects: (() => void)[] = [];
    const cleanups: (() => void)[] = [];
    let cursor = 0, tree: Element;
    const hooks = {
      cursor: () => cursor,
      state(initial: any) { const i = cursor++; if (!(i in values)) values[i] = typeof initial === 'function' ? initial() : initial; return [values[i], (v: any) => { values[i] = typeof v === 'function' ? v(values[i]) : v; }]; },
      ref(initial: any) { const i = cursor++; return values[i] ??= { current: initial }; },
      effect(fn: () => any, deps: any[]) { const i = cursor++; if (!dependencies[i] || deps.some((v, n) => v !== dependencies[i][n])) { dependencies[i] = deps; effects.push(() => { cleanups[i]?.(); cleanups[i] = fn(); }); } },
    };
    const render = () => { cursor = 0; sandbox.__settingsHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, nodes: () => nodes(tree), tree: () => tree, text: () => text(tree), close: () => { for (const fn of cleanups) fn?.(); } };
  }
  return { ...sandbox.SettingsV2Test, mount };
}

const baseSettings = (overrides: Record<string, unknown> = {}) => ({
  core: {
    github: { status: 'disconnected', verified: false },
    protectedMcp: { available: false, reason: 'protected_mcp_endpoint_not_mounted' },
    executorClosedLoop: { verified: false, reason: 'executor_closed_loop_not_exercised' },
  },
  optional: { optional: true, defaultState: 'integration_unverified', connection: 'synthetic', ready: false, verification: { apiOnline: 'unverified', connector: 'unverified', joint: 'unverified' }, quota: { limit: 3 } },
  cloudReceiver: { ready: false, reason: 'cloud_receiver_not_configured' },
  localMcp: null,
  ...overrides,
});
function fetcher(state: { posts: string[]; settings: unknown }) {
  return async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/settings')) return Response.json(state.settings);
    return Response.json({});
  };
}
/** All cards labelled by their heading text, so a section-scoped assertion never leaks into another card. */
function cardByHeading(ui: any, heading: string): Element {
  const card = findAll(ui.tree(), node => typeof node.type === 'string' || typeof node.type === 'function')
    .filter(node => node.props?.['aria-label'] && String(node.props['aria-label']).includes(heading))
    .at(-1);
  assert.ok(card, `expected a card labelled with ${heading}`);
  return card!;
}

test('E09 settings: four frozen sections render from real facts; WB card and 资产工作 MCP copy are gone', async t => {
  const state = { posts: [] as string[], settings: baseSettings() };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    const body = ui.text();
    assert.match(body, /GitHub 外派连接/, '① GitHub section');
    assert.match(body, /GitHub 云端接单器/, '② cloud receiver section');
    assert.match(body, /本地语义与分析资产 MCP|本地资产 MCP/, '③ local asset MCP section');
    assert.match(body, /后续范围/, '④ postponed scope section');
    assert.ok(!/可选适配/.test(body), 'the WB optional-adapter card is removed');
    assert.ok(!/资产与工作 MCP/.test(body), 'the old protected-MCP copy is removed');
    assert.ok(!/模拟/.test(body), 'no simulation controls are ported from the prototype');
    assert.match(body, /未配置/, 'the unconfigured receiver stays honest');
    assert.match(body, /尚未连接 GitHub|未连接/, 'the unconnected GitHub row is honest');
    assert.deepEqual(state.posts, [], 'settings is read-only');
  } finally { ui.close(); }
});

test('E09 settings ②: one-time installation copy, no install/permission controls, workflow details only when ready', async t => {
  const state = { posts: [] as string[], settings: baseSettings() };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.match(ui.text(), /一次性接入由维护者完成，产品不提供安装\/权限变更按钮/);
    assert.match(ui.text(), /本地仅按用户点击拉取；没有状态轮询，也不要求填写证书或端口。/);
    const card = cardByHeading(ui, '云端接单器');
    assert.equal(findAll([card], node => node.type === 'button').length, 0, 'the receiver card never offers an install/permission button');
    assert.ok(!ui.text().includes('workflow'), 'workflow details stay hidden while not ready');
  } finally { ui.close(); }
  const ready = { posts: [] as string[], settings: baseSettings({ cloudReceiver: { ready: true, workflow: { path: '.github/workflows/optracall-receiver.yml', stateRef: 'refs/heads/optracall-work-state', reviewedCodeSha: 'e'.repeat(40) } } }) };
  const h2 = await harness(fetcher(ready));
  const readyUi = h2.mount(h2.ExternalDispatchSettings, {});
  try {
    await readyUi.settle();
    assert.match(readyUi.text(), /已就绪/);
    assert.match(readyUi.text(), /\.github\/workflows\/optracall-receiver\.yml/, 'workflow path shown when ready');
    assert.match(readyUi.text(), /refs\/heads\/optracall-work-state/, 'protected ref shown when ready');
    assert.ok(readyUi.text().includes('e'.repeat(40)), 'the reviewed version is shown when ready');
  } finally { readyUi.close(); }
  const notReady = { posts: [] as string[], settings: baseSettings({ cloudReceiver: { ready: false, reason: 'protection_unverified' } }) };
  const h3 = await harness(fetcher(notReady));
  const notReadyUi = h3.mount(h3.ExternalDispatchSettings, {});
  try {
    await notReadyUi.settle();
    assert.match(notReadyUi.text(), /未就绪（protection_unverified）|未就绪/, 'a known but not-ready reason stays locatable');
    assert.ok(!notReadyUi.text().includes('已就绪'), 'never dressed as ready');
  } finally { notReadyUi.close(); }
});

test('E09 settings ③: Host-managed copy, the latest session capabilities, and 尚无会话记录 without one', async t => {
  const state = { posts: [] as string[], settings: baseSettings() };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.match(ui.text(), /Host 自动管理/, 'the Host-managed statement');
    assert.match(ui.text(), /随原任务会话启动/, 'starts with the original task session');
    assert.match(ui.text(), /无端口\/证书配置|不要求填写端口|无端口、证书配置/, 'no port/certificate configuration');
    assert.match(ui.text(), /尚无会话记录/, 'honest empty state');
  } finally { ui.close(); }
  const running = {
    posts: [] as string[],
    settings: baseSettings({ localMcp: { observedAt: '2026-11-29T08:00:00.000Z', projectId: 'project-a', taskId: 'task-a', tools: ['semantic_context', 'studio_assets'], clientCalls: 3, serverHandlerCalls: 3 } }),
  };
  const h2 = await harness(fetcher(running));
  const runUi = h2.mount(h2.ExternalDispatchSettings, {});
  try {
    await runUi.settle();
    assert.match(runUi.text(), /semantic_context/);
    assert.match(runUi.text(), /studio_assets/);
    assert.match(runUi.text(), /客户端调用 3 次/, 'clientCalls from the real session');
    assert.match(runUi.text(), /服务端处理 3 次/, 'serverHandlerCalls from the real session');
    assert.ok(!runUi.text().includes('尚无会话记录'));
  } finally { runUi.close(); }
});

test('E09 settings ③: an explicit failure keeps its reason and 重试 only explains the original-task retry (zero outbound)', async t => {
  const state = { posts: [] as string[], settings: baseSettings({ localMcp: { observedAt: '2026-11-29T08:00:00.000Z', projectId: 'project-a', taskId: 'task-a', failure: 'local_asset_mcp_unavailable' } }) };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.match(ui.text(), /local_asset_mcp_unavailable/, 'the failure reason stays locatable');
    const retry = findAll(ui.tree(), node => node.type === 'button' && text(node).includes('重试')).at(-1);
    assert.ok(retry, 'a retry entry exists');
    retry!.props.onClick?.({ preventScroll: true, currentTarget: {} });
    ui.render();
    assert.match(ui.text(), /在原任务重新发起/, 'retry explains the honest path instead of faking a restart');
    assert.deepEqual(state.posts, [], 'the retry button performs zero outbound calls');
  } finally { ui.close(); }
});

test('E09 settings ④: postponed scope lists every frozen item with zero enable controls; remote MCP stays 不可用（本期延期）', async t => {
  const state = { posts: [] as string[], settings: baseSettings() };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.match(ui.text(), /WorkBuddy 自动触发/);
    assert.match(ui.text(), /第三方访问本地\/远端资产 MCP|第三方.*资产 MCP/);
    assert.match(ui.text(), /云端资产库\/同步|云端资产库/);
    assert.match(ui.text(), /飞书.*邮箱|飞书\/邮箱/);
    assert.match(ui.text(), /远程 Skill 计算/);
    assert.match(ui.text(), /正式资产写入/);
    assert.match(ui.text(), /不可用（本期延期）/, 'the remote MCP entry stays unavailable');
    const card = cardByHeading(ui, '后续范围');
    assert.equal(findAll([card], node => node.type === 'button').length, 0, 'no enable buttons');
    assert.equal(findAll([card], node => node.type === 'input' || node.type === 'select' || node.type === 'textarea').length, 0, 'no toggles or form controls');
  } finally { ui.close(); }
});

test('E09 settings ①: a verified connection shows the real account and repository scope when the Host provides it', async t => {
  const state = {
    posts: [] as string[],
    settings: baseSettings({ core: { github: { status: 'verified', verified: true, accountLabel: 'synthetic-bot', repositories: ['example-org/private-work'] }, protectedMcp: { available: false, reason: 'protected_mcp_endpoint_not_mounted' }, executorClosedLoop: { verified: false, reason: 'executor_closed_loop_not_exercised' } } }),
  };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.match(ui.text(), /已核验/);
    assert.match(ui.text(), /synthetic-bot/, 'the real account label');
    assert.match(ui.text(), /example-org\/private-work/, 'the repository scope when present');
  } finally { ui.close(); }
});

test('I166 settings ②: trusted repository candidates unlock one explicit bounded check with zero load-time POST', async () => {
  const calls: Array<{ url: string; method: string; body?: unknown }> = [];
  const settings = baseSettings({ core: { github: { status: 'verified', verified: true, accountLabel: 'synthetic-bot', repositories: ['example-org/private-work', 'example-org/second'] }, protectedMcp: { available: false }, executorClosedLoop: { verified: false } } });
  const h = await harness(async (url, init) => {
    const target = String(url), method = init?.method ?? 'GET';
    calls.push({ url: target, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    if (target.endsWith('/settings')) return Response.json(settings);
    if (target.endsWith('/receiver-check')) return Response.json({ cloudReceiver: { ready: false, configured: true, reason: 'run_unproven', checkedAt: '2026-12-01T04:00:00.000Z' } });
    throw new Error('unexpected request');
  });
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.equal(calls.filter(call => call.method !== 'GET').length, 0, 'opening settings performs no GitHub check');
    const card = cardByHeading(ui, '云端接单器');
    const button = findAll([card], node => node.type === 'button' && text(node).includes('核对云端接单器')).at(-1);
    assert.ok(button, 'a verified repository scope exposes the existing check button');
    assert.ok(findAll([card], node => node.type === 'select' && node.props.value === 'example-org/private-work').length > 0);
    button!.props.onClick?.({ preventScroll: true, currentTarget: {} });
    await ui.settle();
    assert.deepEqual(calls.filter(call => call.method !== 'GET'), [{ url: '/api/external-dispatch/receiver-check', method: 'POST', body: { repositoryId: 'example-org/private-work' } }]);
    assert.match(ui.text(), /核对时间：/);
    assert.match(ui.text(), /仅代表该次记录/);
  } finally { ui.close(); }

  const emptyCalls: Array<{ method: string }> = [];
  const noRepository = baseSettings({ core: { github: { status: 'verified', verified: true, accountLabel: 'synthetic-bot' }, protectedMcp: { available: false }, executorClosedLoop: { verified: false } } });
  const h2 = await harness(async (url, init) => {
    emptyCalls.push({ method: init?.method ?? 'GET' });
    return Response.json(noRepository);
  });
  const second = h2.mount(h2.ExternalDispatchSettings, {});
  try {
    await second.settle();
    assert.equal(findAll(second.tree(), node => node.type === 'button' && text(node).includes('核对云端接单器')).length, 0, 'no repository is guessed');
    assert.equal(emptyCalls.filter(call => call.method !== 'GET').length, 0);
  } finally { second.close(); }
});

test('I168 settings ③: distinguishes historical/closed lifecycle from live, separates validation/failed/cancelled/codemode counters, and refreshes read-only', async () => {
  let reads = 0;
  const posts: string[] = [];
  let currentSettings = baseSettings({
    localMcp: {
      observedAt: '2026-12-01T10:00:00.000Z',
      projectId: 'proj-168',
      taskId: 'task-168',
      lifecycle: 'historical',
      source: 'native-history',
      tools: ['semantic_context', 'task_skill'],
      clientCalls: 2,
      serverHandlerCalls: 2,
      failedCalls: 1,
      cancelledCalls: 1,
      validationFailures: 3,
      directCalls: 1,
      codemodeCalls: 1,
    },
  });
  const h = await harness(async (url, init) => {
    const method = init?.method ?? 'GET';
    if (method !== 'GET') { posts.push(`${method} ${url}`); throw new Error('unexpected write'); }
    reads += 1;
    return Response.json(currentSettings);
  });
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    assert.equal(reads, 1);
    const body = ui.text();
    assert.match(body, /历史记录（当前未运行）/, 'reconstructed native history must not claim live');
    assert.ok(!body.includes('运行中（最近任务会话）'), 'historical observation must not display as running');
    assert.ok(!body.includes('尚无会话记录'), 'historical observation must not display as never used');
    assert.match(body, /客户端调用 2 次 · 服务端处理 2 次/);
    assert.match(body, /失败请求 1 次 · 已取消 1 次/);
    assert.match(body, /校验失败 3 次（未进入本地 MCP）/);
    assert.match(body, /直接调用 1 次 · codemode 1 次/);
    assert.match(body, /原任务原生记录（只读重建 · 当前未运行）/);

    // Switch backend state to closed and click 刷新状态 (read-only GET).
    currentSettings = baseSettings({
      localMcp: {
        observedAt: '2026-12-01T10:05:00.000Z',
        projectId: 'proj-168',
        taskId: 'task-168',
        lifecycle: 'closed',
        source: 'live-session',
        tools: ['semantic_context'],
        clientCalls: 0,
        serverHandlerCalls: 0,
        failedCalls: 0,
        cancelledCalls: 0,
        validationFailures: 0,
        directCalls: 0,
        codemodeCalls: 0,
      },
    });
    const card = cardByHeading(ui, '本地语义与分析资产 MCP');
    const refresh = findAll([card], node => node.type === 'button' && text(node).includes('刷新状态')).at(-1);
    assert.ok(refresh, 'card 3 exposes a read-only refresh button');
    refresh!.props.onClick?.({ preventScroll: true, currentTarget: {} });
    await ui.settle();
    assert.equal(reads, 2);
    assert.deepEqual(posts, [], 'refresh performs zero POST/write requests');
    assert.match(ui.text(), /会话已关闭（保留历史记录）/);
    assert.match(ui.text(), /本进程已关闭会话（保留最近记录）/);
  } finally { ui.close(); }
});

test('I168 R1 F3 settings ③: incomplete bounded scan renders unknown state honestly instead of 尚无会话记录, and partial historical record displays scan coverage caveat', async () => {
  const unknownState = baseSettings({
    localMcp: {
      observedAt: '2026-12-01T16:00:00.000Z',
      lifecycle: 'unknown',
      source: 'native-history',
      scanCoverage: { complete: false, scannedSessions: 20, totalSessions: 22, unscannedSessions: 2, truncatedReason: 'file_budget_exhausted' },
    },
  });
  const h1 = await harness(async () => Response.json(unknownState));
  const ui1 = h1.mount(h1.ExternalDispatchSettings, {});
  try {
    await ui1.settle();
    const body = ui1.text();
    assert.match(body, /历史范围未扫全（状态未知）/);
    assert.match(body, /已核查 20 \/ 22 个历史会话/);
    assert.match(body, /尚余 2 个未扫描/);
    assert.ok(!body.includes('尚无会话记录'), 'incomplete scan must never claim globally empty');
    assert.ok(!body.includes('运行中（最近任务会话）'), 'incomplete scan must never claim live');
  } finally { ui1.close(); }

  const partialHistorical = baseSettings({
    localMcp: {
      observedAt: '2026-12-01T16:00:00.000Z',
      projectId: 'proj-f3',
      taskId: 'task-f3',
      lifecycle: 'historical',
      source: 'native-history',
      scanCoverage: { complete: false, scannedSessions: 20, totalSessions: 21, unscannedSessions: 1, truncatedReason: 'file_budget_exhausted' },
      tools: ['semantic_context'],
      clientCalls: 1,
      serverHandlerCalls: 1,
    },
  });
  const h2 = await harness(async () => Response.json(partialHistorical));
  const ui2 = h2.mount(h2.ExternalDispatchSettings, {});
  try {
    await ui2.settle();
    const body = ui2.text();
    assert.match(body, /历史记录（当前未运行）/);
    assert.match(body, /已核查 20 \/ 21 个历史会话（余 1 个未扫，仅代表已扫范围内最近记录）/);
  } finally { ui2.close(); }
});

test('I168 PM F3 settings ③: unreadable history is unknown, with no invented budget exhaustion', async () => {
  const settings = baseSettings({ localMcp: {
    observedAt: '2026-12-02T00:00:00.000Z', lifecycle: 'unknown', source: 'native-history',
    scanCoverage: { complete: false, scannedSessions: 0, totalSessions: 1, unscannedSessions: 1, unreadableSessions: 1 },
  } });
  const h = await harness(async () => Response.json(settings));
  const ui = h.mount(h.ExternalDispatchSettings, {});
  try {
    await ui.settle();
    const body = ui.text();
    assert.match(body, /状态未知/);
    assert.match(body, /1 个未能可靠读取/);
    assert.ok(!body.includes('尚无会话记录'));
    assert.ok(!body.includes('因达到'));
    assert.ok(!body.includes('运行中（最近任务会话）'));
  } finally { ui.close(); }
});


