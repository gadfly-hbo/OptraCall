import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import path from 'node:path';

const root = path.dirname(new URL(import.meta.url).pathname);
const source = path.join(root, 'source');
const require = createRequire(path.join(source, 'package.json'));
const { build } = require('esbuild');
const built = await build({ stdin: { contents: `export {ExternalAssetAccessPanel} from './src/host/ui/ExternalAssetAccessPanel.tsx'; export {ExternalDeliveryPanel} from './src/host/ui/ExternalDeliveryPanel.tsx';`, resolveDir: source, loader: 'tsx' }, bundle: true, write: false, platform: 'browser', format: 'iife', globalName: 'Subject', loader: { '.css': 'empty' }, plugins: [{ name: 'isolated-react-hooks', setup(b) {
  b.onResolve({ filter: /^react(?:\/jsx-runtime)?$/ }, a => ({ path: a.path, namespace: 'hooks' }));
  b.onLoad({ filter: /.*/, namespace: 'hooks' }, a => ({ contents: a.path.endsWith('jsx-runtime')
    ? 'export const jsx=(type,props,key)=>({type,props,key});export const jsxs=jsx;export const Fragment="fragment";'
    : 'export const useState=v=>globalThis.hooks.state(v);export const useRef=v=>globalThis.hooks.ref(v);export const useEffect=(f,d)=>globalThis.hooks.effect(f,d);export const useId=()=>globalThis.hooks.id();export const useMemo=(f,d)=>f();export const useCallback=f=>f;' }));
} }] });
const item = body => ({ target: { kind: 'sap-method', methodId: 'synthetic-method', version: 3, publishedHash: 'a'.repeat(64) }, title: 'SYNTHETIC SOURCE', state: 'available', sha256: 'a'.repeat(64), body, range: { start: 0, end: body.length, total: body.length }, recordedAt: null, businessTime: [], governance: null, declaration: null, relations: [], gaps: [] });
const semantic = (body, action = 'read') => ({ schemaVersion: 1, type: 'optracall.semantic-context-result', action, state: 'available', items: [item(body)], unknownTime: [], indexRevision: null, coverage: { complete: true, continuation: null, gaps: [] } });
const skill = body => ({ available: true, skill: { id: 'synthetic-skill', version: '3', sha256: 'b'.repeat(64) }, file: 'SKILL.md', content: [{ type: 'text', text: body }] });
const graph = { schemaVersion: 1, type: 'optracall.semantic-graph-result', action: 'graph', operation: 'definition', state: 'available', snapshot: null, nodes: [], edges: [], paths: [], sources: [], coverage: { complete: true, continuation: null, gaps: [] } };
const delivery = { deliveryId: 'delivery-synthetic', workId: 'work-synthetic', revision: 1, manifestHash: 'c'.repeat(64), preservation: 'preserved', storage: [{ logicalPath: 'synthetic.txt', bytes: 8, sha256: 'd'.repeat(64) }], links: [], assetsUsed: [], facts: { done: [], notDone: [], failed: [], unknown: [] }, createdAt: '2026-11-30T00:00:00Z' };
const work = { workId: 'work-synthetic', revision: 1, status: 'authorized', summary: 'synthetic', deliveryCriteria: 'synthetic', publications: [], grant: null, reviews: [], deliveries: [delivery], createdAt: '2026-11-30T00:00:00Z' };
const requests = [], pending = [];
const respond = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
let deferSkill = false;
const sandbox = { Response, Request, Headers, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, structuredClone, crypto, document: { activeElement: null, body: {} }, window: { addEventListener() {}, removeEventListener() {}, location: { href: 'http://127.0.0.1:1/' } }, fetch: async (url, init = {}) => {
  const request = { url: String(url), method: init.method ?? 'GET', input: init.body ? JSON.parse(init.body) : null, signal: init.signal }; requests.push(request);
  if (request.url.endsWith('/semantic-context') && request.input.action === 'find') return respond(semantic('CATALOG', 'find'));
  if (request.url.endsWith('/semantic-context')) return await new Promise(resolve => pending.push({ request, resolve: v => resolve(respond(v)) }));
  if (request.url.includes('/local-assets/skill')) {
    if (!deferSkill) return respond(skill('CATALOG SKILL'));
    return await new Promise(resolve => pending.push({ request, resolve: v => resolve(respond(v)) }));
  }
  if (request.url.endsWith('/settings')) return respond({});
  if (request.url.endsWith('/deliveries')) { const p = request.url.split('/'); return respond({ projectId: p[3], taskId: p[5], works: [work] }); }
  if (request.url.includes('/file?')) return await new Promise(resolve => pending.push({ request, resolve: v => resolve(respond(v)) }));
  throw new Error('Unexpected request ' + request.method + ' ' + request.url);
} };
runInNewContext(built.outputFiles[0].text, sandbox);
function mount(Component, initial) {
  const frames = new Map(); let tree, props = initial;
  function walk(node, at, used, effects) {
    if (Array.isArray(node)) return node.map((child, i) => walk(child, at + '/' + (child?.key ?? i), used, effects));
    if (!node || typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      const key = at + ':' + node.type.name; used.add(key);
      let f = frames.get(key); if (!f) { f = { values: [], deps: [], clean: [], cursor: 0 }; frames.set(key, f); } f.cursor = 0;
      sandbox.hooks = {
        state(initial) { const n = f.cursor++; if (!(n in f.values)) f.values[n] = typeof initial === 'function' ? initial() : initial; return [f.values[n], value => { f.values[n] = typeof value === 'function' ? value(f.values[n]) : value; }]; },
        ref(initial) { const n = f.cursor++; return f.values[n] ??= { current: initial }; },
        effect(fn, deps) { const n = f.cursor++; if (!f.deps[n] || deps.some((v, i) => !Object.is(v, f.deps[n][i]))) { f.deps[n] = deps; effects.push(() => { f.clean[n]?.(); f.clean[n] = fn(); }); } },
        id() { return key + ':' + f.cursor++; },
      };
      return walk(node.type(node.props), key, used, effects);
    }
    return { ...node, props: { ...node.props, children: walk(node.props?.children, at + '/children', used, effects) } };
  }
  function render() {
    const used = new Set(), effects = []; tree = walk({ type: Component, props }, 'root', used, effects);
    for (const [key, f] of frames) if (!used.has(key)) { for (const cleanup of f.clean) cleanup?.(); frames.delete(key); }
    for (const effect of effects) effect();
  }
  function nodes(n = tree) { if (Array.isArray(n)) return n.flatMap(v => nodes(v ?? null)); if (!n || typeof n !== 'object') return []; return [n, ...nodes(n.props?.children ?? null)]; }
  function text(n = tree) { if (Array.isArray(n)) return n.map(v => text(v ?? null)).join(''); if (n == null || typeof n === 'boolean') return ''; if (typeof n !== 'object') return String(n); return text(n.props?.children ?? null); }
  const settle = async () => { for (let i = 0; i < 6; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } };
  render();
  return { render, settle, text, nodes, setProps(next) { props = next; render(); }, click(label) { const n = nodes().find(v => v.type === 'button' && text(v ?? null).includes(label)); assert.ok(n, 'button ' + label); n.props.onClick({ currentTarget: {} }); render(); }, cancel() { const n = nodes().find(v => v.type === 'dialog'); assert.ok(n); n.props.onCancel({ preventDefault() {} }); render(); }, close() { for (const f of frames.values()) for (const cleanup of f.clean) cleanup?.(); frames.clear(); } };
}
const facts = [];
const assertNo = (view, marker) => assert.ok(!view.text().includes(marker), 'discard ' + marker);
const assetProps = { projectId: 'project-a', taskId: 'task-a', taskName: 'synthetic', graphs: [graph], onSwitchPanel() {} };
const asset = mount(sandbox.Subject.ExternalAssetAccessPanel, assetProps); await asset.settle();
asset.click('读取准确版本'); const closedAsset = pending.shift(); assert.ok(closedAsset); asset.cancel(); assert.equal(closedAsset.request.signal.aborted, true); closedAsset.resolve(semantic('LATE_CLOSED_ASSET')); await asset.settle(); assertNo(asset, 'LATE_CLOSED_ASSET'); assert.equal(asset.nodes().some(n => n.type === 'dialog'), false); facts.push({ case: 'asset close aborts and discards transport that ignores abort', pass: true });
asset.click('读取准确版本'); const accurate = pending.shift(); accurate.resolve(semantic('ACCURATE_SYNTHETIC_BODY')); await asset.settle(); assert.ok(asset.text().includes('ACCURATE_SYNTHETIC_BODY')); assert.ok(asset.text().includes('a'.repeat(64))); assert.equal(accurate.request.input.target.version, 3); asset.cancel(); facts.push({ case: 'asset exact original target/version/hash/body is displayed from its read reply', pass: true });
asset.click('读取准确版本'); const oldOwner = pending.shift(); asset.setProps({ ...assetProps, projectId: 'project-b', taskId: 'task-b' }); await asset.settle(); assert.equal(oldOwner.request.signal.aborted, true); oldOwner.resolve(semantic('LATE_FOREIGN_OWNER')); await asset.settle(); assertNo(asset, 'LATE_FOREIGN_OWNER'); facts.push({ case: 'asset owner change aborts and discards old owner response', pass: true });
const beforeGraph = requests.length; asset.click('查看已有语义图及来源'); await asset.settle(); assert.equal(requests.length, beforeGraph); asset.cancel(); facts.push({ case: 'saved graph modal makes zero new requests', pass: true });
// Catalog refresh above consumed one Skill GET, so arrange only the explicit next Skill read as deferred.
deferSkill = true;
let skillButtonPositive = asset.nodes().filter(n => n.type === 'button' && asset.text(n).includes('读取准确版本')).at(-1); skillButtonPositive.props.onClick({ currentTarget: {} }); asset.render(); let sp = pending.shift(); sp.resolve(skill('PINNED_SKILL [source](references/synthetic.md)')); await asset.settle(); assert.ok(asset.text().includes('PINNED_SKILL')); asset.click('读取参考'); sp = pending.shift(); assert.ok(sp.request.url.endsWith('file=references%2Fsynthetic.md')); sp.resolve({ ...skill('PINNED_REFERENCE'), file: 'references/synthetic.md' }); await asset.settle(); assert.ok(asset.text().includes('PINNED_REFERENCE')); assert.ok(asset.text().includes('b'.repeat(64))); asset.cancel(); facts.push({ case: 'Skill and same-package reference display original fixed version/hash through the original HTTP reader only', pass: true });
const skillButton = asset.nodes().filter(n => n.type === 'button' && asset.text(n).includes('读取准确版本')).at(-1); assert.ok(skillButton); skillButton.props.onClick({ currentTarget: {} }); asset.render(); const skillPending = pending.shift(); assert.ok(skillPending); asset.close(); assert.equal(skillPending.request.signal.aborted, true); skillPending.resolve(skill('LATE_UNMOUNTED_SKILL')); await new Promise(resolve => setImmediate(resolve)); facts.push({ case: 'Skill unmount aborts original read', pass: true });
const deliveryProps = { projectId: 'project-a', taskId: 'task-a', taskName: 'synthetic', onSwitchPanel() {} };
const view = mount(sandbox.Subject.ExternalDeliveryPanel, deliveryProps); await view.settle(); view.click('查看已保全内容'); let goodFile = pending.shift(); goodFile.resolve({ deliveryId: delivery.deliveryId, logicalPath: 'synthetic.txt', offset: 0, text: 'ACCURATE_CHUNK_ONE', bytes: 8, binary: false, sha256: 'd'.repeat(64), nextOffset: 8 }); await view.settle(); assert.ok(view.text().includes('ACCURATE_CHUNK_ONE')); view.click('继续读取原文件'); goodFile = pending.shift(); assert.ok(goodFile.request.url.endsWith('offset=8')); goodFile.resolve({ deliveryId: delivery.deliveryId, logicalPath: 'synthetic.txt', offset: 8, text: 'ACCURATE_CHUNK_TWO', bytes: 8, binary: false, sha256: 'd'.repeat(64), nextOffset: null }); await view.settle(); assert.ok(view.text().includes('ACCURATE_CHUNK_TWO')); assertNo(view, 'ACCURATE_CHUNK_ONE'); view.cancel(); facts.push({ case: 'delivery exact owner/path/hash and explicit offset continuation display the returned preserved chunks', pass: true });
view.click('查看已保全内容'); const closedFile = pending.shift(); view.cancel(); assert.equal(closedFile.request.signal.aborted, true); closedFile.resolve({ deliveryId: delivery.deliveryId, logicalPath: 'synthetic.txt', offset: 0, text: 'LATE_CLOSED_FILE', bytes: 8, binary: false, sha256: 'd'.repeat(64), nextOffset: null }); await view.settle(); assertNo(view, 'LATE_CLOSED_FILE'); facts.push({ case: 'delivery file close aborts and discards late bytes', pass: true });
view.click('查看已保全内容'); const foreignFile = pending.shift(); view.setProps({ ...deliveryProps, projectId: 'project-b', taskId: 'task-b' }); await view.settle(); assert.equal(foreignFile.request.signal.aborted, true); foreignFile.resolve({ deliveryId: delivery.deliveryId, logicalPath: 'synthetic.txt', offset: 0, text: 'LATE_FOREIGN_FILE', bytes: 8, binary: false, sha256: 'd'.repeat(64), nextOffset: null }); await view.settle(); assertNo(view, 'LATE_FOREIGN_FILE'); facts.push({ case: 'keyed delivery owner change unmounts and aborts old file', pass: true });
for (const bad of [{ deliveryId: 'foreign' }, { logicalPath: 'foreign.txt' }, { offset: 99 }]) { view.click('查看已保全内容'); const p = pending.shift(); p.resolve({ deliveryId: delivery.deliveryId, logicalPath: 'synthetic.txt', offset: 0, text: 'WRONG_RECEIPT', bytes: 8, binary: false, sha256: 'd'.repeat(64), nextOffset: null, ...bad }); await view.settle(); assertNo(view, 'WRONG_RECEIPT'); assert.ok(view.text().includes('文件回包归属不匹配')); view.cancel(); }
facts.push({ case: 'delivery reply deliveryId/path/offset mismatches are rejected', pass: true }); view.close();
assert.equal(pending.length, 0);
assert.ok(requests.every(r => r.url.endsWith('/semantic-context') && r.method === 'POST' && ['find', 'read'].includes(r.input.action) || r.method === 'GET' && (r.url.includes('/local-assets/skill') || r.url.endsWith('/settings') || r.url.endsWith('/deliveries') || r.url.includes('/file?'))));
facts.push({ case: 'all requests remain original read-only HTTP; no command/model/MCP/GitHub action', pass: true });
const result = { candidate: 'bde3de6cdcf4da38476a91068ae42921dff7d6b3', scope: 'actual bundled components with independent hook frames and deferred synthetic HTTP that deliberately ignores AbortSignal; DOM refs stay null', facts, requests: requests.map(({ signal, ...r }) => ({ ...r, abortedAtEnd: signal?.aborted ?? null })), nativeDialogBrowserFocusInertOrVisualProved: false, actualBackendPermissionRetestedHere: false };
await writeFile(path.join(root, 'modal-lifecycle-facts.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ cases: facts.length, pass: facts.every(f => f.pass), requests: requests.length }));
