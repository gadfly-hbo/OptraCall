/**
 * Issue #155 v0.5 E09：工作页（ExternalWorkPanel）按冻结 Demo #work 对齐的行为合同测试。
 *
 * 覆盖（ui-implementation-mapping §1 工作页顶部/云端快照/本地保全/Issue 预览行、spec §9 L155-161、
 * 交接简报行为合同 1/2/3/4/7/8/9）：
 * - 顶部：发布回执＋一键拉取＋上次成功时间/尚未拉取＋「仅代表该次记录，非实时」；挂载/聚焦/定时零自动拉取；
 *   同步中禁用并显示同步中＋可取消；失败/取消显示原因枚举中文并保留旧快照与时间；legacy work 标注且不拉取。
 * - 云端快照分区：phase 主状态（claimed=已领取，待开工 / running=执行中 分开）、principal、修订、lease、
 *   commit/seq/acceptedAt、证明状态（unproven 如实显示证明不可得，待核）。
 * - 本地保全/核验分区：preservation 文案、pulledAt 与云端 acceptedAt 分开、late 标记、核验结论、
 *   正文预览（前 200 字）、「用原 Agent 核验此交付」→ resume-resume 单次，pending 原因如实展示，不自动重试。
 * - Issue 预览与 v2 机器段：只读 publicationTemplate，plain-text 渲染（无 dangerouslySetInnerHTML）。
 * - TaskWorkModeCard：未授权内部主按钮＋GitHub 次按钮；已授权显示真实 v2 状态与上次拉取时间/尚未拉取。
 * - Host 加法：summary 暴露 protocol/cloudPull/deliveryPreservation/publicationTemplate；settings 暴露
 *   cloudReceiver/localMcp。
 * - CSS：1024 双栏（external-work-grid 不再被 1130 断点单列化）、390 容器规则、可见 focus。
 * 组件挂载沿 tests/external-dispatch-v2-ui.test.ts 的 esbuild+vm hooks 模式；路由沿 external-dispatch-ui 的真实 Host。
 */
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { startTestHost } from './fixtures/host-process.ts';

const HOUR = 3_600_000;
const local = (iso: string) => new Date(iso).toLocaleString('zh-CN', { hour12: false });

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
    stdin: { contents: `export {ExternalWorkPanel, externalWorkStatusView} from './src/host/ui/ExternalWorkPanel.tsx';export {TaskWorkModeCard} from './src/host/ui/TaskWorkModeCard.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'WorkPanelV2Test',
    plugins: [{ name: 'work-panel-v2-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'work-panel-v2-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'work-panel-v2-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__workPanelHooks.state(v);export const useRef=v=>globalThis.__workPanelHooks.ref(v);export const useEffect=(f,d)=>globalThis.__workPanelHooks.effect(f,d);export const useId=()=>`wp-${globalThis.__workPanelHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;' }));
    } }],
  });
  bundle ??= built.outputFiles[0].text;
  const sandbox: Record<string, any> = { fetch: fetcher as typeof fetch, document: { addEventListener() {}, removeEventListener() {}, activeElement: null, body: {} }, structuredClone, crypto, Response, Request, Headers, URL, URLSearchParams, setTimeout, clearTimeout, setInterval: () => { throw new Error('the frozen work page never installs timers'); }, clearInterval, AbortController, window: { addEventListener() {}, removeEventListener() {}, location: { href: 'http://127.0.0.1:4183/' } } };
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
    const render = () => { cursor = 0; sandbox.__workPanelHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, nodes: () => nodes(tree), tree: () => tree, text: () => text(tree), close: () => { for (const fn of cleanups) fn?.(); } };
  }
  return { ...sandbox.WorkPanelV2Test, mount };
}

// ---------------------------------------------------------------------------
// 合成 v2 台账视图（结构与 Host summary 加法字段一致；全部合成数据）
// ---------------------------------------------------------------------------

const COMMIT = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const lastSuccessOf = (overrides: Record<string, unknown> = {}) => ({
  workId: 'work-1', roundId: 'round-1', startedAt: '2026-11-29T08:29:00.000Z', finishedAt: '2026-11-29T08:30:00.000Z',
  pulledAt: '2026-11-29T08:30:00.000Z', cloudStateCommit: COMMIT, cloudSeq: 7, cloudAcceptedAt: '2026-11-29T08:00:00.000Z',
  phase: 'claimed', revision: 1,
  claim: { claimId: 'claim-9', principal: 'github-90210', epoch: 2, leaseDeadline: '2026-11-29T09:00:00.000Z', status: 'active' },
  proofStatus: 'verified', deliveries: [], counts: { requests: 3, comments: 2, events: 1, saved: 1, duplicates: 0 },
  ...overrides,
});
const attemptOf = (overrides: Record<string, unknown> = {}) => ({ roundId: 'round-2', status: 'failed', reason: 'account_changed', startedAt: '2026-11-29T09:00:00.000Z', finishedAt: '2026-11-29T09:00:05.000Z', requests: 2, ...overrides });
const v2Work = (overrides: Record<string, unknown> = {}) => ({
  workId: 'work-1', revision: 1, status: 'authorized', summary: '核查四店会员字段映射与重复记录',
  grantId: 'grant-1', grantVersion: 1, createdAt: '2026-11-28T10:00:00.000Z',
  protocol: 'optracall-work/v2',
  publications: [{ operationId: 'op-1', action: 'issue-create', status: 'succeeded', issueId: '42' }],
  claim: null, deliveryCount: 0, reviewCount: 0, latestReview: null,
  cloudPull: null, deliveryPreservation: [], publicationTemplate: null,
  ...overrides,
});
const legacyWork = (overrides: Record<string, unknown> = {}) => {
  const { protocol: _drop, ...rest } = v2Work(overrides) as Record<string, unknown>;
  return { ...rest, workId: 'work-legacy' };
};
const viewPayload = (works: unknown[], pause: unknown = null) => ({
  summary: { projectId: 'project-a', taskId: 'task-a', internalChoice: null, works }, pause, pull: { mode: 'manual', polling: false },
});
const TEMPLATE_BODY = [
  '# 外派工作 · 核查四店会员字段映射与重复记录',
  '## 可读授权', '目标：核对四店会员口径。',
  '```optracall-work/v2 register',
  JSON.stringify({ protocol: 'optracall-work/v2', action: 'register', workId: 'work-1', revision: 1, projectId: 'project-a', taskId: 'task-a', repository: 'example-org/private-work', publisherAccountId: '90210', allowedGitHubAccounts: ['90210'] }, null, 2),
  '```',
  'claim/deliver 示例只展示字段名与规则。',
].join('\n');

function panelFetcher(state: { posts: string[]; view: unknown; pullResponse?: unknown; resumeResponse?: unknown; pullGate?: Promise<unknown> } ) {
  return async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/external-dispatch') && (!init?.method || init.method === 'GET')) return Response.json(state.view);
    if (target.endsWith('/pull') && init?.method === 'POST') {
      if (state.pullGate) await state.pullGate;
      return Response.json(state.pullResponse ?? { pull: { status: 'succeeded', snapshot: lastSuccessOf(), record: { workId: 'work-1', lastSuccess: lastSuccessOf(), lastAttempt: { roundId: 'r', status: 'succeeded', startedAt: '', finishedAt: '' } } } });
    }
    if (target.endsWith('/resume-resume') && init?.method === 'POST') return Response.json(state.resumeResponse ?? { pause: null, resume: { dispatched: 1, skipped: 0, pending: [] } });
    if (target.endsWith('/pause-resume') && init?.method === 'POST') return Response.json({ pause: { reason: 'manual' } });
    return Response.json({});
  };
}
const panelProps = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', panel: 'external', externalCount: 1,
  onSwitchPanel: () => {}, onOpenDrawer: () => {}, onOpenGrantSnapshot: () => {}, ...overrides,
});

// ---------------------------------------------------------------------------
// 合同 1：工作页顶部（发布回执＋一键拉取＋上次时间/尚未拉取＋非实时；零自动拉取）
// ---------------------------------------------------------------------------

test('E09 work top: published receipt + manual pull entry + 尚未拉取 + zero auto-pull on mount', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work()]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    await new Promise(resolve => setTimeout(resolve, 40));
    ui.render();
    assert.match(ui.text(), /已发布回执：Issue #42 · 修订 r1/, 'the frozen published receipt line');
    assert.ok(findAll(ui.tree(), node => node.type === 'button' && text(node).includes('拉取 GitHub 最新进展')).length, 'the one-click pull button exists');
    assert.match(ui.text(), /尚未拉取；目前只保存发布回执。/, 'honest never-pulled state');
    assert.match(ui.text(), /已发布，尚未拉取/, 'the frozen published state does not infer any cloud claim state');
    assert.doesNotMatch(ui.text(), /待领取|等待领取/, 'without a snapshot the Host cannot assert that the cloud is still awaiting a claim');
    assert.match(ui.text(), /本地不默认轮询。/);
    assert.deepEqual(state.posts.filter(url => url.endsWith('/pull')), [], 'mount/focus/timer never auto-pull');
    assert.deepEqual(state.posts, [], 'mount performs zero outbound mutations');
  } finally { ui.close(); }
});

test('E09 work top: last success shows the local time and 仅代表该次记录，非实时; no bare 实时 claim', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: lastSuccessOf(), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: null } })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.ok(ui.text().includes(`上次成功拉取：${local('2026-11-29T08:30:00.000Z')}（仅代表该次记录，非实时）`), 'exact frozen last-success line');
    const body = ui.text();
    for (const match of body.matchAll(/实时/g)) {
      assert.equal(body.slice(Math.max(0, match.index! - 1), match.index!), '非', 'every 实时 occurrence is the honest 非实时 disclaimer');
    }
  } finally { ui.close(); }
});

test('E09 work top: syncing disables the pull button, offers cancel, and the POST goes to the exact pull route once', async t => {
  let release!: (value: unknown) => void;
  const gate = new Promise(resolve => { release = resolve; });
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: lastSuccessOf(), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: null } })]), pullGate: gate };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    click(ui.tree(), node => node.type === 'button' && text(node).includes('拉取 GitHub 最新进展'));
    ui.render();
    const pullButton = findAll(ui.tree(), node => node.type === 'button' && text(node).includes('正在拉取')).at(-1);
    assert.ok(pullButton, 'the button flips to the syncing label');
    assert.equal(pullButton!.props.disabled, true, 'syncing disables the pull button');
    assert.ok(findAll(ui.tree(), node => node.type === 'button' && text(node).includes('取消本次拉取')).length, 'cancel entry while syncing');
    assert.ok(ui.text().includes(`上次成功拉取：${local('2026-11-29T08:30:00.000Z')}`), 'the previous success line stays while syncing');
    release({});
    await ui.settle();
    assert.equal(state.posts.filter(url => url.endsWith('/works/work-1/pull')).length, 1, 'exactly one pull POST on the exact owner route');
  } finally { ui.close(); }
});

test('E09 work top: a failed attempt maps the reason enum to Chinese, keeps the old snapshot and time, and 重试 pulls once', async t => {
  const state = {
    posts: [] as string[],
    view: viewPayload([v2Work({
      claim: { claimId: 'claim-9', principal: 'github-90210', epoch: 2, leaseDeadline: '2026-11-29T09:00:00.000Z', status: 'active' },
      cloudPull: { lastSuccess: lastSuccessOf(), lastAttempt: attemptOf({ reason: 'account_changed' }), preserve: null },
    })]),
  };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /账号资格已变化/, 'the fixed reason enum is rendered in Chinese');
    assert.match(ui.text(), /旧快照和时间保留。/, 'the frozen retention promise');
    assert.ok(ui.text().includes(`上次成功拉取：${local('2026-11-29T08:30:00.000Z')}`), 'the previous success time is NOT cleared');
    assert.match(ui.text(), /已领取，待开工/, 'the previous cloud snapshot is NOT reset to 无人领取/无交付');
    assert.match(ui.text(), /github-90210/, 'the previous executor stays visible');
    click(ui.tree(), node => node.type === 'button' && text(node).includes('重试'));
    await ui.settle();
    assert.equal(state.posts.filter(url => url.endsWith('/works/work-1/pull')).length, 1, '重试 issues exactly one pull');
  } finally { ui.close(); }
});

test('E09 work top: a cancelled attempt is honest and distinct from failure', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: null, lastAttempt: attemptOf({ status: 'cancelled', reason: 'cancelled' }), preserve: null } })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /本次拉取已取消/);
    assert.match(ui.text(), /尚未拉取；目前只保存发布回执。/, 'without a success the honest 尚未拉取 stays');
  } finally { ui.close(); }
});

test('E09 work top: a legacy work is labeled 旧版工作，待核对/迁移安排 and offers no pull button', async t => {
  const state = { posts: [] as string[], view: viewPayload([legacyWork()]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /旧版工作，待核对\/迁移安排/);
    assert.equal(findAll(ui.tree(), node => node.type === 'button' && text(node).includes('拉取 GitHub 最新进展')).length, 0, 'legacy works never offer the v2 pull');
    assert.deepEqual(state.posts.filter(url => url.endsWith('/pull')), []);
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 合同 2：云端快照分区（主状态七类分层、principal、lease、commit/seq/acceptedAt、证明状态）
// ---------------------------------------------------------------------------

test('E09 cloud snapshot: claimed reads 已领取，待开工 — never 执行中 — with principal, revision, lease and commit/seq/acceptedAt', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: lastSuccessOf(), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: null } })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /云端快照/, 'the cloud snapshot partition exists');
    assert.match(ui.text(), /已领取，待开工/);
    assert.ok(!ui.text().includes('执行中'), 'claimed is strictly separated from running');
    assert.match(ui.text(), /github-90210/);
    assert.match(ui.text(), /2026-11-29T09:00:00.000Z|租约/, 'the lease deadline is rendered');
    assert.ok(ui.text().includes(COMMIT.slice(0, 12)), 'the cloud state commit is shown');
    assert.match(ui.text(), /seq 7|7/, 'the cloud seq is shown');
    assert.ok(ui.text().includes(local('2026-11-29T08:00:00.000Z')), 'cloudAcceptedAt is shown');
    assert.match(ui.text(), /写者与版本证明已核验/, 'verified proof says verified');
  } finally { ui.close(); }
});

test('E09 cloud snapshot: running phase flips the main state to 执行中', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: lastSuccessOf({ phase: 'running' }), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: null } })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /执行中/);
    assert.ok(!ui.text().includes('已领取，待开工'), 'running never shows the claimed wording');
  } finally { ui.close(); }
});

test('E09 cloud snapshot: unproven proof is displayed as 证明不可得，待核 and never as ready', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: lastSuccessOf({ proofStatus: 'unproven', proofReason: 'state-ref-missing' }), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: null } })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /证明不可得，待核/);
    assert.match(ui.text(), /state-ref-missing/, 'the reason stays locatable');
    assert.ok(!ui.text().includes('就绪'), 'unproven is never dressed as ready');
  } finally { ui.close(); }
});

test('E09 cloud snapshot: invalid proof keeps its reason', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: lastSuccessOf({ proofStatus: 'invalid', proofReason: 'writer-proof-mismatch' }), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: null } })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /证明无效/);
    assert.match(ui.text(), /writer-proof-mismatch/);
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 合同 3：本地保全/核验分区（在工作页上按交付显示；单次核验入口）
// ---------------------------------------------------------------------------

const preservationEntry = (overrides: Record<string, unknown> = {}) => ({
  deliveryId: 'd-1', revision: 1, preservation: 'preserved', late: false,
  pulledAt: '2026-11-29T09:10:00.000Z', cloudAcceptedAt: '2026-11-29T08:00:00.000Z',
  review: null, bodyPreview: '交付正文预览：'.padEnd(260, '字'),
  files: [{ logicalPath: '差异明细.csv', sha256: 'b'.repeat(64), bytes: 2048 }], links: [],
  ...overrides,
});

test('a failed pull preservation remains visible without a local DeliveryRef and never offers business review', async () => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({
    cloudPull: { lastSuccess: lastSuccessOf({ phase: 'delivered' }), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: { processed: [{ deliveryId: 'failed-byte-delivery', preservation: 'failed', reason: 'content_hash_mismatch', files: 0, bytes: 0 }] } },
  })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /已交付，待拉取或核验/);
    assert.match(ui.text(), /交付未保全，不能验收/);
    assert.match(ui.text(), /文件内容与交付清单不一致/);
    assert.match(ui.text(), /failed-byte-delive/);
    assert.doesNotMatch(ui.text(), /尚未拉取到交付/);
    assert.equal(findAll(ui.tree(), node => node.type === 'button' && text(node).includes('用原 Agent 核验此交付')).length, 0);
    assert.deepEqual(state.posts, [], 'displaying the failure does not pull GitHub or run the Agent');
  } finally { ui.close(); }
});

test('E09 local partition: preservation wording, pulledAt vs cloud acceptedAt, late mark and review conclusion', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({
    deliveryCount: 1,
    deliveryPreservation: [
      preservationEntry(),
      preservationEntry({ deliveryId: 'd-2', preservation: 'failed', preservationReason: 'content_hash_mismatch', late: true, review: { decision: 'needs-supplement', reason: '缺少行号' }, bodyPreview: null }),
      preservationEntry({ deliveryId: 'd-3', preservation: 'link-only', bodyPreview: null }),
    ],
  })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /本地保全与原任务核验/, 'the local partition heading exists');
    assert.match(ui.text(), /已保全/);
    assert.match(ui.text(), /失败（content_hash_mismatch）/);
    assert.match(ui.text(), /仅链接/);
    assert.ok(ui.text().includes(`本地拉取：${local('2026-11-29T09:10:00.000Z')}`), 'local pulledAt line');
    assert.ok(ui.text().includes(`云端接受：${local('2026-11-29T08:00:00.000Z')}`), 'cloud acceptedAt is a separate line');
    assert.match(ui.text(), /云端已判迟到/, 'the late mark');
    assert.match(ui.text(), /核验结论：需补充/, 'the review conclusion comes from the real ledger');
    assert.match(ui.text(), /待核验/, 'an unreviewed delivery stays 待核验');
  } finally { ui.close(); }
});

test('E09 local partition: the body preview is bounded to the first 200 chars and rendered as plain text', async t => {
  const preview = '差'.repeat(200);
  const state = { posts: [] as string[], view: viewPayload([v2Work({ deliveryCount: 1, deliveryPreservation: [preservationEntry({ bodyPreview: preview })] })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.ok(ui.text().includes(preview), 'the preview text is rendered');
    assert.ok(!ui.text().includes('差'.repeat(201)), 'never more than 200 chars');
    assert.equal(findAll(ui.tree(), node => node.props && 'dangerouslySetInnerHTML' in node.props).length, 0, 'external text is never injected as HTML');
  } finally { ui.close(); }
});

test('E09 local partition: 用原 Agent 核验此交付 posts resume-resume once and shows pending reasons without auto-retry', async t => {
  const state = {
    posts: [] as string[],
    view: viewPayload([v2Work({ deliveryCount: 1, deliveryPreservation: [preservationEntry()] })]),
    resumeResponse: { pause: null, resume: { dispatched: 0, skipped: 1, pending: [{ deliveryId: 'd-1', reason: 'busy' }] } },
  };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    click(ui.tree(), node => node.type === 'button' && text(node).includes('用原 Agent 核验此交付'));
    await ui.settle();
    await new Promise(resolve => setTimeout(resolve, 30));
    ui.render();
    assert.equal(state.posts.filter(url => url.endsWith('/resume-resume')).length, 1, 'a single manual verification request, never auto-retried');
    assert.match(ui.text(), /原任务正忙/, 'the pending reason is shown verbatim in Chinese');
    assert.match(ui.text(), /保留待处理/, 'pending stays pending');
    assert.match(ui.text(), /已跳过 1 条/, 'skipped count is honest');
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 合同 4：Issue 预览与 v2 机器段
// ---------------------------------------------------------------------------

test('E09 issue preview: the frozen publicationTemplate renders read-only with the v2 register fields and no HTML injection', async t => {
  const template = { action: 'issue-create', revision: 1, body: TEMPLATE_BODY, bodySha256: 'c'.repeat(64) };
  const state = { posts: [] as string[], view: viewPayload([v2Work({ publicationTemplate: template })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /GitHub Issue 预览/, 'the preview partition exists');
    assert.match(ui.text(), /optracall-work\/v2/);
    for (const field of ['protocol', 'action', 'workId', 'revision', 'projectId', 'taskId', 'repository', 'publisherAccountId', 'allowedGitHubAccounts']) {
      assert.ok(ui.text().includes(field), `the register machine block shows ${field}`);
    }
    assert.match(ui.text(), /不伪造 requestId/, 'the honest note about the examples');
    assert.equal(findAll(ui.tree(), node => node.props && 'dangerouslySetInnerHTML' in node.props).length, 0);
    assert.equal(findAll(ui.tree(), node => node.type === 'textarea' || node.type === 'input').length, 0, 'the preview is read-only');
  } finally { ui.close(); }
});

test('E09 issue preview: without a pending template the panel stays honest instead of fabricating a body', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ publicationTemplate: null })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.ExternalWorkPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /当前修订没有待发布模板|已发布正文以发布回执与授权快照为准/);
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// 合同 7：Task 右栏工作方式卡
// ---------------------------------------------------------------------------

const cardProps = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'project-a', taskId: 'task-a', suggestion: '片段', onSummary: () => {}, onAuthorize: () => {}, onOpenWork: () => {}, ...overrides,
});

test('E09 work-mode card: unauthorized keeps the internal primary and GitHub secondary buttons', async t => {
  const state = { posts: [] as string[], view: viewPayload([]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.TaskWorkModeCard, cardProps());
  try {
    await ui.settle();
    const buttons = findAll(ui.tree(), node => node.type === 'button').map(node => ({ label: text(node), className: String(node.props.className ?? '') }));
    const internal = buttons.find(item => item.label.includes('在 OptraCall 内完成'));
    const github = buttons.find(item => item.label.includes('通过 GitHub 外派'));
    assert.ok(internal && internal.className.includes('primary-button'), 'internal stays the primary button');
    assert.ok(github && github.className.includes('secondary-button'), 'GitHub stays the secondary button');
  } finally { ui.close(); }
});

test('preparing an Agent suggestion waits for the original connection without blocking local work choices', async () => {
  const state = { posts: [] as string[], view: viewPayload([]) };
  const h = await harness(panelFetcher(state));
  let prepared = 0;
  const props = { ...cardProps(), prepareReady: false, onPrepare: () => { prepared++; } };
  const ui = h.mount(h.TaskWorkModeCard, props);
  const prepareButton = () => findAll(ui.tree(), node => node.type === 'button' && text(node).includes('请原 Agent 准备建议')).at(-1)!;
  try {
    await ui.settle();
    assert.equal(prepareButton().props.disabled, true, 'a disconnected send must not look actionable and silently discard a click');
    assert.match(ui.text(), /原任务连接就绪后可准备建议/);
    for (const label of ['在 OptraCall 内完成', '通过 GitHub 外派']) {
      assert.equal(findAll(ui.tree(), node => node.type === 'button' && text(node) === label).at(-1)!.props.disabled, false, 'only the model-dependent preparation is waiting');
    }
    assert.equal(prepared, 0); assert.deepEqual(state.posts, []);
    props.prepareReady = true; ui.render(); await ui.settle();
    assert.equal(prepareButton().props.disabled, false);
    assert.doesNotMatch(ui.text(), /原任务连接就绪后可准备建议/);
    prepareButton().props.onClick(); assert.equal(prepared, 1, 'one explicit click, never a queued or automatic model call');
  } finally { ui.close(); }
});

test('E09 work-mode card: authorized v2 work shows the real cloud state and the last pull time / 尚未拉取', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work({ cloudPull: { lastSuccess: lastSuccessOf({ phase: 'running' }), lastAttempt: attemptOf({ status: 'succeeded', reason: undefined }), preserve: null } })]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.TaskWorkModeCard, cardProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /执行中/, 'the card carries the real v2 main state');
    assert.ok(ui.text().includes(`上次拉取：${local('2026-11-29T08:30:00.000Z')}`), 'the last pull time is shown');
    assert.match(ui.text(), /非实时/);
    assert.deepEqual(state.posts, [], 'the card never pulls by itself');
  } finally { ui.close(); }
});

test('E09 work-mode card: authorized but never pulled says 尚未拉取', async t => {
  const state = { posts: [] as string[], view: viewPayload([v2Work()]) };
  const h = await harness(panelFetcher(state));
  const ui = h.mount(h.TaskWorkModeCard, cardProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /上次拉取：尚未拉取/);
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// Host 加法字段（真实 test host 路由）
// ---------------------------------------------------------------------------

async function routeHost(t: TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-e09-work-'));
  t.after(async () => { await rm(root, { recursive: true, force: true }); });
  const host = await startTestHost({ dataRoot: path.join(root, 'host'), projectsRoot: path.join(root, 'projects') });
  t.after(async () => { await host.close().catch(() => {}); });
  const configured = await host.request('/api/configuration', 'PUT', { name: '外派UI', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1', model: 'synthetic-e09', apiKey: 'synthetic-e09-only' });
  assert.equal(configured.status, 200, await configured.clone().text());
  return host;
}

test('E09 host routes: summary exposes the additive per-work fields and settings exposes cloudReceiver/localMcp', { timeout: 90_000 }, async t => {
  const host = await routeHost(t);
  const created = await host.request('/api/projects', 'POST', { name: '外派UI E09' });
  const { project } = await created.json();
  const taskCreated = await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: 'E09 加法字段' });
  const { task } = await taskCreated.json();
  const route = `/api/projects/${project.id}/tasks/${task.id}/external-dispatch`;
  const authorized = await host.request(`${route}/authorize`, 'POST', {
    goal: '核对口径', scope: '整理字段映射', forbidden: '', allowedExecutors: ['generic-agent'],
    repository: { stableId: 'example-org/private-work', visibility: 'private' }, assetRefs: [], inputs: [],
    enterprise: 'ent-1', validUntil: new Date(Date.now() + HOUR).toISOString(), summary: 'E09 片段', deliveryCriteria: '列出未核事项',
  });
  assert.equal(authorized.status, 201, await authorized.clone().text());
  const view = await (await host.request(route, 'GET')).json();
  const entry = view.summary.works[0];
  assert.equal(entry.cloudPull, null, 'a never-pulled work honestly reports cloudPull null');
  assert.deepEqual(entry.deliveryPreservation, []);
  assert.equal(entry.publicationTemplate, null, 'a legacy (non-v2) work has no v2 template');
  assert.equal(view.pull.mode, 'manual');
  assert.equal(view.pull.polling, false);
  const settings = await (await host.request('/api/external-dispatch/settings', 'GET')).json();
  assert.deepEqual(settings.cloudReceiver, { ready: false, configured: false, reason: 'cloud_receiver_not_configured' }, 'the honest receiver state is additive on settings');
  assert.equal(settings.localMcp, null, 'no task session ran yet — honest 尚无会话记录');
  assert.equal(settings.core.github.status, 'disconnected', 'the existing core rows keep their semantics');
});

// ---------------------------------------------------------------------------
// 合同 8：CSS 边界（1024 双栏、390 无横溢、可见 focus）
// ---------------------------------------------------------------------------

test('E09 css: external-work-grid stays two-column at 1024 and only collapses below 1024', async () => {
  const css = await readFile(path.join(process.cwd(), 'src/host/ui/external-dispatch.css'), 'utf8');
  assert.match(css, /\.external-work-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+310px/, 'desktop keeps the frozen main column + 310px rail');
  const mediaBlocks = [...css.matchAll(/@media\s*\(max-width:\s*(\d+)px\)\s*\{([\s\S]*?)\n\}/g)];
  for (const [, width, block] of mediaBlocks) {
    if (block.includes('.external-work-grid')) {
      assert.ok(Number(width) <= 1023, `the work grid may only collapse below 1024 (found a ${width}px breakpoint)`);
      assert.match(block, /\.external-work-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*;?\s*\}/, 'the collapse is a single column');
    }
  }
  const collapsed = mediaBlocks.filter(([, width, block]) => Number(width) <= 1023 && block.includes('.external-work-grid'));
  assert.equal(collapsed.length, 1, 'exactly one narrow-screen collapse rule for the grid');
});

test('E09 css: 390 safety (container scrolling, min-width 0) and visible focus for the new controls', async () => {
  const css = await readFile(path.join(process.cwd(), 'src/host/ui/external-dispatch.css'), 'utf8');
  assert.match(css, /\.external-work-scroll\s*\{[^}]*overflow:\s*auto/, 'the page scrolls inside its container, not the body');
  assert.match(css, /\.ed-stack\s*\{[^}]*min-width:\s*0/, 'grid children are allowed to shrink (no body overflow at 390)');
  assert.match(css, /\.ed-table-wrap\s*\{[^}]*overflow-x:\s*auto/, 'tables scroll in their container');
  assert.match(css, /focus-visible[^}]*var\(--focus\)/, 'interactive elements keep a visible focus ring');
  assert.match(css, /max-width:\s*620px/, 'the narrow-phone rules survive');
  const hardCoded = [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].length;
  assert.ok(hardCoded > 0, 'existing tone colors stay as-is (this slice adds no new hard-coded palette)');
});
