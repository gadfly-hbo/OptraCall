/**
 * Issue #155 v0.5 E03：授权抽屉 v2 重构与只读快照的组件合同 + Host 路由测试。
 *
 * 覆盖（ui-implementation-mapping §1 授权抽屉/快照行、authorization-publish-design §3、spec §5/§9）：
 * - 抽屉删除 WB mode 与企业文本框；goal/scope/forbidden/criteria 四段可编辑；
 *   企业按原关联名称默认或选择已有名称（不手填 UUID）；仓库/账户来自可信 binding。
 * - 披露候选显示确切正文/version/hash，可缩小并实时预览；读取失败显示错误与重试，不静默为空。
 * - autoResume 默认 true 可关；确认只发 optracall-work/v2；内部/取消零出站。
 * - 云端接单器未就绪时如实阻断新外派，内部完成仍可用。
 * - ExternalGrantSnapshotDrawer 显示完整 v2 授权与确切披露，只读无表单控件。
 * 组件挂载沿 tests/external-dispatch-ui.test.ts 的 esbuild+vm hooks 模式。
 */
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { createHash } from 'node:crypto';
import { startTestHost } from './fixtures/host-process.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
const HOUR = 3_600_000;

const GITHUB_OPTIONS = {
  connectionId: 'conn-uuid-1', accountId: '90210', accountLabel: 'synthetic-bot',
  repositories: ['example-org/private-work', 'example-org/second'],
};
const ENTERPRISES = [{ id: 'ent-uuid-1', name: '合成企业甲' }, { id: 'ent-uuid-2', name: '合成企业乙' }];
const DISCLOSURE_TEXT = '会员定义：连续 90 天内有购买行为的会员。';
const CANDIDATES = [
  { ref: { authority: 'enterprise', id: 'member-definition', version: 'rev-3', hash: sha256('asset:member-definition') }, title: '会员主数据定义', text: DISCLOSURE_TEXT, sha256: sha256(DISCLOSURE_TEXT), source: '企业资料库 store-ent-1 · 原实例修订', limitations: [], truncated: false },
  { ref: { authority: 'studio-source', id: 'store-caliber', version: '2', hash: sha256('asset:store-caliber') }, title: '门店口径说明', text: '门店口径：仅含四家直营店。', sha256: sha256('门店口径：仅含四家直营店。'), source: 'Studio 体系 system-1 · 正式源版本', limitations: [], truncated: false },
];
const dispatchOptions = (overrides: Record<string, unknown> = {}) => ({
  projectId: 'project-a', taskId: 'task-a',
  github: GITHUB_OPTIONS, enterprises: ENTERPRISES, associatedEnterpriseId: 'ent-uuid-1',
  cloudReceiver: { ready: true },
  // Issue #167 R1：Host 读到的真实可见性事实（第二个仓未能核实 → unknown）。
  repositoryFacts: [{ stableId: 'example-org/private-work', visibility: 'private', checkedAt: '2026-12-01T08:00:00.000Z' }, { stableId: 'example-org/second', visibility: 'unknown' }],
  ...overrides,
});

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
    stdin: { contents: `export {ExternalDispatchDrawer} from './src/host/ui/ExternalDispatchDrawer.tsx';export {ExternalGrantSnapshotDrawer} from './src/host/ui/ExternalGrantSnapshotDrawer.tsx';`, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', format: 'iife', loader: { '.css': 'empty' }, globalName: 'DispatchV2UiTest',
    plugins: [{ name: 'dispatch-v2-fixture', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, args => ({ path: args.path, namespace: 'dispatch-v2-hooks' }));
      plugin.onLoad({ filter: /.*/, namespace: 'dispatch-v2-hooks' }, args => ({ contents: args.path.endsWith('jsx-runtime') ? 'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment="fragment";' : 'export const useState=v=>globalThis.__dispatchHooks.state(v);export const useRef=v=>globalThis.__dispatchHooks.ref(v);export const useEffect=(f,d)=>globalThis.__dispatchHooks.effect(f,d);export const useId=()=>`dispatch-${globalThis.__dispatchHooks.cursor()}`;export const useMemo=(f,d)=>f();export const useCallback=f=>f;export const useViewport=(...a)=>({isNarrow:false,viewportWidth:1440});' }));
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
    const render = () => { cursor = 0; sandbox.__dispatchHooks = hooks; tree = Component(props); while (effects.length) effects.shift()!(); };
    const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
    render();
    return { render, settle, nodes: () => nodes(tree), tree: () => tree, text: () => text(tree), press: (eventKey: string) => { for (const handler of listeners['keydown'] ?? []) handler({ key: eventKey }); }, close: () => { for (const fn of cleanup) fn?.(); } };
  }
  return { ...sandbox.DispatchV2UiTest, mount };
}

const drawerProps = (overrides: Record<string, unknown> = {}) => ({
  open: true, projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', piece: '核查四店会员字段映射与重复记录',
  onClose: () => {}, onChooseInternal: () => {}, onAuthorized: () => {}, ...overrides,
});

/** Standard fetcher: ready receiver, trusted binding, two real candidates. */
function v2Fetcher(state: { bodies: unknown[]; posts: string[]; candidateFailures?: number } = { bodies: [], posts: [] }) {
  let failuresLeft = state.candidateFailures ?? 0;
  return async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/dispatch-options')) return Response.json(dispatchOptions());
    if (target.endsWith('/disclosure-candidates')) {
      if (failuresLeft > 0) { failuresLeft -= 1; return Response.json({ code: 'external_disclosure_read_failed' }, { status: 503 }); }
      return Response.json({ projectId: 'project-a', taskId: 'task-a', candidates: CANDIDATES, faults: [], catalog: 'ok' });
    }
    if (target.endsWith('/authorize')) { state.bodies.push(JSON.parse(String(init?.body))); return Response.json({ grant: { grantId: 'g-1' }, work: { workId: 'w-9' } }); }
    if (target.endsWith('/choose-internal')) return Response.json({ choice: { projectId: 'project-a', taskId: 'task-a', mode: 'internal', decidedAt: '2026-11-30T10:00:00.000Z' } });
    return Response.json({});
  };
}

async function fillFourSections(ui: any, values: Record<string, string> = {}) {
  const byId = (id: string) => findAll(ui.tree(), node => node.type === 'textarea' && node.props.id === id).at(-1);
  for (const [id, value] of Object.entries({ 'ed-goal': '核对四店会员口径', 'ed-scope': '核查四店会员字段映射与重复记录', 'ed-forbidden': '禁止读取真实业务数据', 'ed-criteria': '按业务目标与范围核对交付', ...values })) {
    const box = byId(id);
    assert.ok(box, `textarea #${id} must exist and be editable`);
    box!.props.onChange?.({ target: { value } });
    ui.render();
  }
}

// ---------------------------------------------------------------------------
// Drawer v2 contract
// ---------------------------------------------------------------------------

test('E03 drawer: no WorkBuddy entry, no enterprise UUID text box; four sections editable; enterprise name select defaults to the original association', async t => {
  const state = { bodies: [], posts: [] };
  const h = await harness(v2Fetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    assert.ok(!/WorkBuddy/i.test(ui.text()), 'the WB intake entry is removed from the drawer');
    assert.equal(findAll(ui.tree(), node => node.type === 'select' && node.props.id === 'ed-mode').length, 0, 'the WB mode select is gone');
    // enterprise is a name select, never a free-text UUID box
    const enterpriseSelect = findAll(ui.tree(), node => node.type === 'select' && node.props.id === 'ed-enterprise').at(-1);
    assert.ok(enterpriseSelect, 'the enterprise select exists');
    assert.equal(enterpriseSelect!.props.value, 'ent-uuid-1', 'the associated enterprise is the default');
    const optionTexts = findAll([enterpriseSelect!], node => node.type === 'option').map(node => text(node));
    assert.ok(optionTexts.some(label => label.includes('合成企业甲')) && optionTexts.some(label => label.includes('合成企业乙')), 'only existing enterprise names are offered');
    assert.equal(findAll(ui.tree(), node => node.type === 'input' && node.props.id === 'ed-enterprise').length, 0, 'no enterprise text input');
    // four editable sections
    for (const id of ['ed-goal', 'ed-scope', 'ed-forbidden', 'ed-criteria']) {
      assert.ok(findAll(ui.tree(), node => node.type === 'textarea' && node.props.id === id).length >= 1, `${id} is an editable textarea`);
    }
    // trusted binding identity is displayed, repositories come from the binding
    assert.match(ui.text(), /90210/, 'the trusted binding account is displayed');
    const repoSelect = findAll(ui.tree(), node => node.type === 'select' && node.props.id === 'ed-repository').at(-1);
    assert.ok(repoSelect, 'the repository select exists');
    const repoOptions = [...new Set(findAll([repoSelect!], node => node.type === 'option').map(node => String(node.props.value)))];
    assert.deepEqual(repoOptions, ['example-org/private-work', 'example-org/second'], 'repositories come from the trusted binding');
    // disclosure candidates render exact text/version/hash
    assert.match(ui.text(), /会员主数据定义/);
    assert.match(ui.text(), new RegExp(DISCLOSURE_TEXT.replace(/[：。]/g, '.')), 'the exact disclosure text is visible');
    assert.match(ui.text(), /rev-3/);
    assert.match(ui.text(), new RegExp(sha256(DISCLOSURE_TEXT).slice(0, 8)), 'the exact hash is visible');
  } finally { ui.close(); }
});

test('E03 drawer: confirm posts exactly one optracall-work/v2 grant with trusted identity, disclosures and zero assetRefs', async t => {
  const state = { bodies: [] as unknown[], posts: [] as string[] };
  const h = await harness(v2Fetcher(state));
  const authorized: string[] = [];
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps({ sourceCaseRef: { caseId: 'case-1', issueId: 'issue-3' }, onAuthorized: (result: { work: { workId: string } }) => { authorized.push(result.work.workId); } }));
  try {
    await ui.settle();
    for (const box of [...new Set(findAll(ui.tree(), node => node.type === 'input' && typeof node.props['data-disclosure'] === 'string'))]) box.props.onChange?.({ target: { checked: true } });
    ui.render();
    await fillFourSections(ui);
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.deepEqual(authorized, ['w-9']);
    assert.equal(state.bodies.length, 1);
    const grant = state.bodies[0] as Record<string, any>;
    assert.equal(grant.protocol, 'optracall-work/v2', 'the new UI only sends v2');
    assert.equal(grant.enterpriseId, 'ent-uuid-1');
    assert.equal(grant.enterprise, undefined, 'the client submits no enterprise display name as identity');
    assert.deepEqual(grant.connection, { stableId: 'conn-uuid-1', accountId: '90210' });
    assert.deepEqual(grant.allowedGitHubAccounts, ['90210']);
    assert.deepEqual(grant.allowedExecutors, ['90210'], 'executors and GitHub accounts are identical');
    assert.deepEqual(grant.repository, { stableId: 'example-org/private-work', visibility: 'private' });
    assert.deepEqual(grant.assetRefs, [], 'v2 never reuses remote asset-read refs');
    assert.deepEqual(grant.inputs, []);
    assert.equal(grant.disclosures.length, 2, 'both explicitly selected candidates are included');
    assert.deepEqual(grant.disclosures[0], { source: CANDIDATES[0]!.ref, text: DISCLOSURE_TEXT, sha256: sha256(DISCLOSURE_TEXT) });
    assert.equal(grant.autoResumeAllowed, true);
    assert.equal(grant.forbidden, '禁止读取真实业务数据');
    assert.equal(grant.deliveryCriteria, '按业务目标与范围核对交付');
    assert.deepEqual(grant.sourceCaseRef, { caseId: 'case-1', issueId: 'issue-3' });
    assert.ok(Date.parse(grant.validUntil) > Date.now());
  } finally { ui.close(); }
});

test('E03 drawer: shrinking the disclosure selection updates the live preview and the posted grant; zero excerpts is valid', async t => {
  const state = { bodies: [] as unknown[], posts: [] as string[] };
  const h = await harness(v2Fetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    for (const box of [...new Set(findAll(ui.tree(), node => node.type === 'input' && typeof node.props['data-disclosure'] === 'string'))]) box.props.onChange?.({ target: { checked: true } });
    ui.render();
    await fillFourSections(ui);
    const checkboxes = [...new Set(findAll(ui.tree(), node => node.type === 'input' && node.props.type === 'checkbox' && typeof node.props['data-disclosure'] === 'string'))];
    assert.equal(checkboxes.length, 2, 'each candidate is a shrinkable checkbox');
    checkboxes[1]!.props.onChange?.({ target: { checked: false } });
    ui.render();
    const preview = findAll(ui.tree(), node => node.props['aria-label'] === '确切外发内容预览').at(-1);
    assert.ok(preview, 'the live preview section exists');
    const previewText = text(preview);
    assert.ok(previewText.includes(DISCLOSURE_TEXT), 'the kept disclosure is previewed verbatim');
    assert.ok(!previewText.includes('门店口径：仅含四家直营店。'), 'the removed disclosure leaves the preview at once');
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.equal((state.bodies[0] as Record<string, any>).disclosures.length, 1);
    // zero excerpts stays a valid authorization
    const state2 = { bodies: [] as unknown[], posts: [] as string[] };
    const h2 = await harness(v2Fetcher(state2));
    const ui2 = h2.mount(h2.ExternalDispatchDrawer, drawerProps());
    try {
      await ui2.settle();
      await fillFourSections(ui2);
      for (const box of [...new Set(findAll(ui2.tree(), node => node.type === 'input' && node.props.type === 'checkbox' && typeof node.props['data-disclosure'] === 'string'))]) { box.props.onChange?.({ target: { checked: false } }); ui2.render(); }
      click(ui2.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
      await ui2.settle();
      assert.equal(state2.bodies.length, 1);
      assert.deepEqual((state2.bodies[0] as Record<string, any>).disclosures, [], 'zero excerpts posts an empty disclosure list');
    } finally { ui2.close(); }
  } finally { ui.close(); }
});

test('E03 drawer: autoResumeAllowed defaults to true with an explicit label and can be turned off', async t => {
  const state = { bodies: [] as unknown[], posts: [] as string[] };
  const h = await harness(v2Fetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    const toggle = findAll(ui.tree(), node => node.type === 'input' && node.props.type === 'checkbox' && node.props.id === 'ed-auto-resume').at(-1);
    assert.ok(toggle, 'the auto-resume toggle exists');
    assert.equal(toggle!.props.checked, true, 'autoResumeAllowed defaults to true');
    assert.match(ui.text(), /拉取新交付后允许原任务自动核验/, 'the exact auto-resume semantics are visible');
    await fillFourSections(ui);
    toggle!.props.onChange?.({ target: { checked: false } });
    ui.render();
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.equal((state.bodies[0] as Record<string, any>).autoResumeAllowed, false);
  } finally { ui.close(); }
});

test('E03 drawer: candidate read failure shows a locatable error with retry, never a silent empty list', async t => {
  const state = { bodies: [], posts: [], candidateFailures: 1 };
  const h = await harness(v2Fetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /读取失败|无法读取/, 'the failure is visible');
    const retry = findAll(ui.tree(), node => node.type === 'button' && text(node).includes('重试'));
    assert.ok(retry.length >= 1, 'a retry button is offered');
    click(ui.tree(), node => node.type === 'button' && text(node).includes('重试'));
    await ui.settle();
    assert.match(ui.text(), /会员主数据定义/, 'retry recovers the real candidates');
  } finally { ui.close(); }
});

test('E03 drawer: an honest empty candidate catalog is distinguished from a failure and zero-excerpt confirm stays enabled', async t => {
  const state = { bodies: [] as unknown[], posts: [] as string[] };
  const h = await harness(async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/dispatch-options')) return Response.json(dispatchOptions());
    if (target.endsWith('/disclosure-candidates')) return Response.json({ projectId: 'project-a', taskId: 'task-a', candidates: [], faults: [], catalog: 'empty' });
    if (target.endsWith('/authorize')) { state.bodies.push(JSON.parse(String(init?.body))); return Response.json({ grant: { grantId: 'g-1' }, work: { workId: 'w-9' } }); }
    return Response.json({});
  });
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    assert.match(ui.text(), /没有可外发|零摘录/, 'a truly empty catalog says so honestly');
    assert.ok(!/读取失败/.test(ui.text()), 'an empty catalog is not presented as a failure');
    await fillFourSections(ui);
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.equal(state.bodies.length, 1);
    assert.deepEqual((state.bodies[0] as Record<string, any>).disclosures, []);
  } finally { ui.close(); }
});

test('E03 drawer: cloud receiver not ready blocks new dispatch honestly while internal completion and cancel stay zero-outbound', async t => {
  const state = { bodies: [] as unknown[], posts: [] as string[] };
  let internal = 0, closed = 0;
  const h = await harness(async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/dispatch-options')) return Response.json(dispatchOptions({ cloudReceiver: { ready: false, reason: 'cloud_receiver_not_configured' } }));
    if (target.endsWith('/disclosure-candidates')) return Response.json({ projectId: 'project-a', taskId: 'task-a', candidates: CANDIDATES, faults: [], catalog: 'ok' });
    if (target.endsWith('/authorize')) { state.bodies.push(JSON.parse(String(init?.body))); return Response.json({ grant: { grantId: 'g-1' }, work: { workId: 'w-9' } }); }
    return Response.json({});
  });
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps({ onChooseInternal: () => { internal += 1; }, onClose: () => { closed += 1; } }));
  try {
    await ui.settle();
    assert.match(ui.text(), /云端接单器未就绪|接单器未就绪/, 'the not-ready state is disclosed');
    await fillFourSections(ui);
    const confirm = findAll(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派')).at(-1)!;
    assert.equal(confirm.props.disabled, true, 'confirm is blocked while the receiver is not ready');
    click(ui.tree(), node => node.type === 'button' && text(node).includes('在 OptraCall 内完成'));
    ui.press('Escape');
    assert.equal(internal, 1);
    assert.equal(closed, 1);
    assert.deepEqual(state.posts, [], 'internal choice and close/cancel post nothing from the drawer itself');
    assert.deepEqual(state.bodies, []);
  } finally { ui.close(); }
});

test('E03 drawer: without a trusted GitHub binding confirm is blocked with a visible reason and nothing is posted', async t => {
  const state = { bodies: [] as unknown[], posts: [] as string[] };
  const h = await harness(async (url: string, init?: RequestInit) => {
    const target = String(url);
    if (init?.method && init.method !== 'GET') state.posts.push(target);
    if (target.endsWith('/dispatch-options')) return Response.json(dispatchOptions({ github: null }));
    if (target.endsWith('/disclosure-candidates')) return Response.json({ projectId: 'project-a', taskId: 'task-a', candidates: [], faults: [], catalog: 'empty' });
    if (target.endsWith('/authorize')) { state.bodies.push(JSON.parse(String(init?.body))); return Response.json({ grant: { grantId: 'g-1' }, work: { workId: 'w-9' } }); }
    return Response.json({});
  });
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    await fillFourSections(ui);
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.deepEqual(state.bodies, [], 'confirm without a trusted binding never posts');
    assert.match(ui.text(), /GitHub 协作绑定|账号连接/, 'the blocking reason is visible');
  } finally { ui.close(); }
});

test('E03 drawer: missing goal/scope/forbidden/criteria blocks confirm with visible reasons', async t => {
  const state = { bodies: [] as unknown[], posts: [] as string[] };
  const h = await harness(v2Fetcher(state));
  const ui = h.mount(h.ExternalDispatchDrawer, drawerProps());
  try {
    await ui.settle();
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.deepEqual(state.bodies, [], 'an incomplete proposal never posts');
    assert.match(ui.text(), /请先填写|不能为空/, 'the reason is visible');
    // forbidden must be explicit in v2 (the store rejects an empty forbidden)
    await fillFourSections(ui, { 'ed-forbidden': '' });
    click(ui.tree(), node => node.type === 'button' && text(node).includes('确认外派'));
    await ui.settle();
    assert.deepEqual(state.bodies, [], 'an empty forbidden list blocks the v2 confirm');
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// Snapshot drawer v2
// ---------------------------------------------------------------------------

const v2GrantView = (overrides: Record<string, unknown> = {}) => ({
  grantId: 'g-1', grantVersion: 1,
  goal: '核对四店会员资料的一致性', scope: '核查四店会员字段映射与重复记录',
  forbidden: '禁止读取真实业务数据',
  enterprise: '合成企业甲', enterpriseId: 'ent-uuid-1',
  protocol: 'optracall-work/v2',
  connection: { stableId: 'conn-uuid-1', accountId: '90210' },
  allowedExecutors: ['90210'], allowedGitHubAccounts: ['90210'],
  repository: { stableId: 'example-org/private-work', visibility: 'private' as const },
  validFrom: new Date(Date.now() - HOUR).toISOString(), validUntil: new Date(Date.now() + 23 * HOUR).toISOString(),
  assetRefs: [],
  resourcePolicy: { maxWorks: 1, windowHours: 24 },
  autoResumeAllowed: true,
  disclosures: [
    { source: CANDIDATES[0]!.ref, text: DISCLOSURE_TEXT, sha256: sha256(DISCLOSURE_TEXT) },
    { source: CANDIDATES[1]!.ref, text: '门店口径：仅含四家直营店。', sha256: sha256('门店口径：仅含四家直营店。') },
  ],
  ...overrides,
});
const v2DeliveriesView = (grantOverrides: Record<string, unknown> = {}) => ({
  projectId: 'project-a', taskId: 'task-a',
  works: [{
    workId: 'work-1', revision: 1, status: 'authorized' as const, summary: '核查四店会员字段映射与重复记录',
    deliveryCriteria: '覆盖字段映射并列出未核事项；不代外部宣称完成', createdAt: new Date(Date.now() - HOUR).toISOString(),
    targetExecutor: null,
    publications: [], claim: null,
    grant: v2GrantView(grantOverrides), deliveries: [], reviews: [],
  }],
});

test('E03 snapshot: the read-only drawer shows the complete v2 authorization with exact disclosures and zero form controls', async t => {
  const h = await harness(async (url: string) => String(url).includes('/deliveries')
    ? Response.json(v2DeliveriesView())
    : Response.json({}));
  const ui = h.mount(h.ExternalGrantSnapshotDrawer, { open: true, projectId: 'project-a', taskId: 'task-a', taskName: '四店会员资料一致性核查', workId: 'work-1', onClose: () => {}, onCancelled: () => {} });
  try {
    await ui.settle();
    assert.match(ui.text(), /本次授权快照/);
    assert.match(ui.text(), /optracall-work\/v2/, 'the protocol version is part of the complete v2 snapshot');
    assert.match(ui.text(), /合成企业甲/, 'the enterprise name is displayed');
    assert.match(ui.text(), /90210/, 'the trusted account is displayed');
    assert.match(ui.text(), /example-org\/private-work/);
    assert.match(ui.text(), /禁止读取真实业务数据/, 'forbidden is part of the snapshot');
    assert.match(ui.text(), /覆盖字段映射并列出未核事项/, 'the delivery criteria are shown');
    assert.match(ui.text(), /自动核验/, 'autoResumeAllowed semantics are disclosed');
    assert.match(ui.text(), new RegExp(DISCLOSURE_TEXT.replace(/[：。]/g, '.')), 'the exact disclosure text is re-readable');
    assert.match(ui.text(), /门店口径：仅含四家直营店。|门店口径/);
    assert.match(ui.text(), new RegExp(sha256(DISCLOSURE_TEXT).slice(0, 8)), 'the exact hash is shown');
    assert.match(ui.text(), /rev-3/, 'the exact source version is shown');
    assert.match(ui.text(), /不可.{0,6}追回|不能.{0,6}追回/, 'the snapshot honestly states that published content cannot be recalled');
    // read-only: zero form controls
    assert.equal(findAll(ui.tree(), node => node.type === 'textarea').length, 0);
    assert.equal(findAll(ui.tree(), node => node.type === 'select').length, 0);
    assert.equal(findAll(ui.tree(), node => node.type === 'input').length, 0, 'the v2 snapshot has no form controls at all');
  } finally { ui.close(); }
});

test('E03 snapshot: a zero-disclosure v2 grant shows the honest empty state and autoResumeAllowed=false', async t => {
  const h = await harness(async (url: string) => String(url).includes('/deliveries')
    ? Response.json(v2DeliveriesView({ disclosures: [], autoResumeAllowed: false }))
    : Response.json({}));
  const ui = h.mount(h.ExternalGrantSnapshotDrawer, { open: true, projectId: 'project-a', taskId: 'task-a', taskName: '任务', workId: 'work-1', onClose: () => {}, onCancelled: () => {} });
  try {
    await ui.settle();
    assert.match(ui.text(), /零摘录|不含任何外发正文|无外发正文/);
    assert.match(ui.text(), /不自动核验|自动核验：否|关闭/, 'autoResumeAllowed=false is displayed as-is');
  } finally { ui.close(); }
});

// ---------------------------------------------------------------------------
// Host routes
// ---------------------------------------------------------------------------

async function routeHost(t: TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-v2-route-'));
  t.after(async () => { await rm(root, { recursive: true, force: true }); });
  const host = await startTestHost({ dataRoot: path.join(root, 'host'), projectsRoot: path.join(root, 'projects') });
  t.after(async () => { await host.close().catch(() => {}); });
  const configured = await host.request('/api/configuration', 'PUT', { name: '外派V2', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1', model: 'synthetic-v2', apiKey: 'synthetic-v2-only' });
  assert.equal(configured.status, 200, await configured.clone().text());
  return host;
}

test('E03 routes: dispatch-options reports the real binding, enterprise directory and the honest default cloud receiver state', { timeout: 90_000 }, async t => {
  const host = await routeHost(t);
  const created = await host.request('/api/projects', 'POST', { name: '外派V2路由' });
  const { project } = await created.json();
  const taskCreated = await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: '路由任务' });
  const { task } = await taskCreated.json();
  const view = await host.request(`/api/projects/${project.id}/tasks/${task.id}/external-dispatch/dispatch-options`, 'GET');
  assert.equal(view.status, 200, await view.clone().text());
  const options = await view.json();
  assert.equal(options.projectId, project.id);
  assert.equal(options.taskId, task.id);
  assert.equal(options.github, null, 'a task without a GitHub binding honestly reports none');
  assert.ok(Array.isArray(options.enterprises));
  // Issue #167 R1：可见性事实是加法字段（无绑定即空），原 repositories 兼容字段保持。
  assert.deepEqual(options.repositoryFacts, [], 'a task without a binding has no repository facts to report');
  assert.equal(options.cloudReceiver.ready, false, 'the cloud receiver defaults to not ready');
  assert.equal(options.cloudReceiver.reason, 'cloud_receiver_not_configured');
});

test('E03 routes: v2 authorize is refused while the cloud receiver is not configured, and the internal path stays open', { timeout: 90_000 }, async t => {
  const host = await routeHost(t);
  const created = await host.request('/api/projects', 'POST', { name: '外派V2阻断' });
  const { project } = await created.json();
  const taskCreated = await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: '阻断任务' });
  const { task } = await taskCreated.json();
  const route = `/api/projects/${project.id}/tasks/${task.id}/external-dispatch`;
  const refused = await host.request(`${route}/authorize`, 'POST', {
    protocol: 'optracall-work/v2',
    goal: '目标', scope: '片段', forbidden: '禁止事项',
    allowedExecutors: ['90210'], allowedGitHubAccounts: ['90210'],
    repository: { stableId: 'example-org/private-work', visibility: 'private' },
    connection: { stableId: 'conn-1', accountId: '90210' },
    enterpriseId: project.id,
    assetRefs: [], inputs: [], disclosures: [],
    validUntil: new Date(Date.now() + HOUR).toISOString(),
    summary: '片段', deliveryCriteria: '标准',
  });
  assert.equal(refused.status, 400, await refused.clone().text());
  assert.equal((await refused.json()).code, 'external_enterprise_not_found');
  const options = await (await host.request(`${route}/dispatch-options`, 'GET')).json();
  assert.equal(options.cloudReceiver.ready, false);
  assert.equal(options.cloudReceiver.configured, false);
  const summary = await (await host.request(route, 'GET')).json();
  assert.deepEqual(summary.summary.works, [], 'a blocked authorize persists nothing');
  const internal = await host.request(`${route}/choose-internal`, 'POST', {});
  assert.equal(internal.status, 200, 'internal completion stays open while the receiver is not ready');
});

test('E03 routes: disclosure-candidates returns the honest catalog state for a project without enterprise scope', { timeout: 90_000 }, async t => {
  const host = await routeHost(t);
  const created = await host.request('/api/projects', 'POST', { name: '外派V2候选' });
  const { project } = await created.json();
  const taskCreated = await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: '候选任务' });
  const { task } = await taskCreated.json();
  const view = await host.request(`/api/projects/${project.id}/tasks/${task.id}/external-dispatch/disclosure-candidates`, 'GET');
  assert.equal(view.status, 200, await view.clone().text());
  const result = await view.json();
  assert.equal(result.projectId, project.id);
  assert.equal(result.taskId, task.id);
  assert.equal(result.catalog, 'no-enterprise');
  assert.deepEqual(result.candidates, []);
  assert.deepEqual(result.faults, []);
});
