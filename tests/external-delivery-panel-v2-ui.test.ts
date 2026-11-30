/**
 * Issue #155 v0.5 E09：交付页（ExternalDeliveryPanel）按冻结 Demo #delivery 对齐的行为合同测试。
 *
 * 覆盖（ui-implementation-mapping §1 交付页行、spec §9 L155-161、交接简报行为合同 3/5/9）：
 * - current/previous 交付卡；云端接收（acceptedAt/commit/seq）与本地保存（pulledAt）分开显示；
 * - 正文（云端评论真实正文）与文件清单（logicalPath/sha256/bytes）；绝不显示 relativePath/本机路径；
 * - 接受/补充/不接受由原 Agent 的 review 决定显示；UI 不提供「代替核验」的按钮，全页零 POST；
 * - 迟到隔离与仅链接/失败保全的既有诚实语义保留。
 * 组件挂载沿 tests/external-dispatch-v2-ui.test.ts 的 esbuild+vm hooks 模式。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { runInNewContext } from 'node:vm';

const local = (iso: string) => new Date(iso).toLocaleString('zh-CN', { hour12: false });

type Element = { type: string | ((props: any) => any); props: Record<string, any> };
const nodes = (node: any): Element[] => {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (typeof node.type === 'function') return nodes(node.type(node.props ?? {}));
  return [node, ...nodes(node.props?.children)];
};
const text = (node: any): string => node == null || node === false ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(text).join('') : typeof node.type === 'function' ? text(node.type(node.props ?? {})) : text(node.props?.children);
const findAll = (tree: Element[], predicate: (node: Element) => boolean): Element[] => nodes(tree).filter(predicate);

let bundle: string | undefined;
async function harness(fetcher: (url: string, init?: RequestInit) => Promise<Response>) {
  const built = await build({
    stdin: { contents: `export {ExternalDeliveryPanel} from './src/host/ui/ExternalDeliveryPanel.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'DeliveryPanelV2Test',
    plugins: [{ name: 'delivery-panel-v2-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'delivery-panel-v2-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'delivery-panel-v2-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__deliveryPanelHooks.state(v);export const useRef=v=>globalThis.__deliveryPanelHooks.ref(v);export const useEffect=(f,d)=>globalThis.__deliveryPanelHooks.effect(f,d);export const useId=()=>`dp-${globalThis.__deliveryPanelHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;' }));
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
    const render = () => { cursor = 0; sandbox.__deliveryPanelHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, nodes: () => nodes(tree), tree: () => tree, text: () => text(tree), close: () => { for (const fn of cleanups) fn?.(); } };
  }
  return { ...sandbox.DeliveryPanelV2Test, mount };
}

const COMMIT = 'f0e1d2c3b4a5968778695a4b3c2d1e0f12345678';
const deliveryCurrent = {
  deliveryId: 'delivery-new', workId: 'work-1', revision: 2, claimId: 'claim-1', idempotencyKey: 'key-2', manifestHash: 'e'.repeat(64),
  preservation: 'preserved',
  storage: [{ logicalPath: '差异明细.csv', relativePath: 'external-delivery/work-1/差异明细.csv', sha256: 'b'.repeat(64), bytes: 2048 }],
  links: [], assetsUsed: [], facts: { done: ['4 店映射差异已列出'], notDone: [], failed: [], unknown: [] }, late: false,
  createdAt: '2026-11-29T08:00:00.000Z', pulledAt: '2026-11-29T09:10:00.000Z',
  body: { commentId: 77, text: '交付正文：四店会员字段映射差异已逐行列出，行号见附件。', sha256: 'c'.repeat(64) },
  cloud: { stateCommit: COMMIT, seq: 9, acceptedAt: '2026-11-29T08:00:00.000Z', commentCreatedAt: '2026-11-29T07:59:00.000Z', inputCommentId: 77 },
};
const deliveryPrevious = {
  ...deliveryCurrent, deliveryId: 'delivery-old', revision: 1, idempotencyKey: 'key-1', preservation: 'failed', preservationReason: 'missing_pieces',
  storage: [], body: undefined, cloud: undefined, pulledAt: undefined, late: false,
};
const workEntry = (overrides: Record<string, unknown> = {}) => ({
  workId: 'work-1', revision: 2, status: 'authorized', summary: '核查四店会员字段映射与重复记录', deliveryCriteria: '覆盖字段映射并列出未核事项',
  createdAt: '2026-11-28T10:00:00.000Z', targetExecutor: null,
  publications: [{ operationId: 'op-1', action: 'issue-create', status: 'succeeded', issueId: '42' }],
  claim: { claimId: 'claim-1', principal: 'executor-a', epoch: 1, leaseDeadline: '2026-11-29T10:00:00.000Z', status: 'active' },
  grant: null, deliveries: [deliveryPrevious, deliveryCurrent],
  reviews: [{ reviewId: 'rev-1', workId: 'work-1', deliveryId: 'delivery-new', decision: 'accepted', reason: '差异位置与映射出处已补齐，接受这一片段', deliveryHash: 'h', createdAt: '2026-11-29T10:00:00.000Z' }],
  ...overrides,
});
function fetcher(state: { posts: string[]; works: unknown[] }) {
  return async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/deliveries')) return Response.json({ projectId: 'project-a', taskId: 'task-a', works: state.works });
    return Response.json({});
  };
}
const panelProps = (overrides: Record<string, unknown> = {}) => ({ projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', onSwitchPanel: () => {}, ...overrides });

test('E09 delivery: cloud acceptance (acceptedAt/commit/seq) and local save (pulledAt) are separate lines', async t => {
  const state = { posts: [] as string[], works: [workEntry()] };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDeliveryPanel, panelProps());
  try {
    await ui.settle();
    assert.ok(ui.text().includes(`云端正式接收：${local('2026-11-29T08:00:00.000Z')} · commit ${COMMIT.slice(0, 12)} · seq 9`), 'the frozen cloud acceptance line');
    assert.ok(ui.text().includes(`本地保存：${local('2026-11-29T09:10:00.000Z')}`), 'the local save time is its own line');
    assert.ok(ui.text().includes(local('2026-11-29T08:00:00.000Z')) && ui.text().includes(local('2026-11-29T09:10:00.000Z')), 'both timestamps stay visible and distinct');
  } finally { ui.close(); }
});

test('E09 delivery: the real comment body renders as plain text and the file list never leaks relativePath', async t => {
  const state = { posts: [] as string[], works: [workEntry()] };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDeliveryPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /四店会员字段映射差异已逐行列出/, 'the preserved comment body is readable');
    assert.match(ui.text(), /差异明细\.csv/, 'logicalPath is listed');
    assert.ok(ui.text().includes('b'.repeat(64)), 'sha256 is listed');
    assert.match(ui.text(), /2048/, 'bytes are listed');
    assert.ok(!ui.text().includes('external-delivery/work-1'), 'the Host-private relativePath never reaches the UI text');
    assert.equal(findAll(ui.tree(), node => node.props && 'dangerouslySetInnerHTML' in node.props).length, 0, 'the body is escaped plain text');
  } finally { ui.close(); }
});

test('E09 delivery: the review decision drives 接受/需补充/不接受 and the page offers no substitute-verification control (zero POST)', async t => {
  const state = { posts: [] as string[], works: [workEntry()] };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDeliveryPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /差异位置与映射出处已补齐，接受这一片段/, 'the accepted decision text comes from the ledger review');
    const buttons = findAll(ui.tree(), node => node.type === 'button').map(node => text(node));
    for (const label of buttons) {
      assert.ok(!/接受|不接受|需补充|核验此交付|代替核验/.test(label), `the delivery page never offers a verification-decision button (found "${label}")`);
    }
    await new Promise(resolve => setTimeout(resolve, 30));
    ui.render();
    assert.deepEqual(state.posts, [], 'the delivery page performs zero mutations');
  } finally { ui.close(); }
});

test('E09 delivery: previous deliveries stay readable with their failure reasons; late deliveries keep the quarantine callout', async t => {
  const late = { ...deliveryCurrent, deliveryId: 'delivery-late', revision: 1, late: true };
  const state = { posts: [] as string[], works: [workEntry({ deliveries: [deliveryPrevious, deliveryCurrent, late] })] };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDeliveryPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /旧交付/, 'the older non-late delivery is retained and readable');
    assert.match(ui.text(), /missing_pieces/, 'the failed previous delivery keeps its audit reason');
    assert.match(ui.text(), /迟到交付已隔离保存/, 'the late quarantine wording survives');
    assert.match(ui.text(), /不接受、不复活原工作/);
  } finally { ui.close(); }
});

test('E09 delivery: a link-only delivery without body is honest — no fabricated text, no local timestamp', async t => {
  const linkOnly = { ...deliveryCurrent, deliveryId: 'delivery-link', preservation: 'link-only', storage: [], links: [{ logicalPath: '外部清单.pdf', url: 'https://example.invalid/list' }], body: undefined, cloud: undefined, pulledAt: undefined };
  const state = { posts: [] as string[], works: [workEntry({ deliveries: [linkOnly], reviews: [] })] };
  const h = await harness(fetcher(state));
  const ui = h.mount(h.ExternalDeliveryPanel, panelProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /仅链接/);
    assert.match(ui.text(), /本交付没有已保全的评论正文|尚无已保全正文/, 'no body is invented');
    assert.match(ui.text(), /尚无可信接受回执/, 'cloud acceptance stays honest');
    assert.match(ui.text(), /尚未拉取到本地|尚未保全/, 'local save stays honest');
  } finally { ui.close(); }
});
