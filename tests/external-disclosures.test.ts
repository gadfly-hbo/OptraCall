/**
 * Issue #155 v0.5 E03：Host-only disclosure candidate reader 测试。
 *
 * 覆盖（authorization-publish-design §2、spec §5/AB07）：
 * - 候选正文来自真实注入的原 Store 接缝（SemanticContextService.query / studio.port read-source），
 *   返回确切 text/source/limitations 与 sha256，候选资格与 authorize 使用同一 qualifyAssets 接缝。
 * - 每条候选文本 ≤64KiB；超长截断且如实标注。
 * - 读取失败/撤回/不合格给出可定位 fault，绝不静默变空；真实空目录单独返回。
 * - 不使用旧强制 claim 的 OriginalAssetReader（本 reader 只依赖注入的原端口）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createDisclosureCandidateReader, MAX_DISCLOSURE_TEXT_BYTES } from '../src/host/external-disclosures.ts';
import { externalAssetRefText } from '../src/host/external-work-types.ts';
import type { ExternalAssetRef } from '../src/host/external-work-types.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

type CatalogItem = { authority: string; id: string; version: string; title: string; eligible: boolean; sha256?: string; locator?: string };

function hostFixture(options: {
  catalogItems?: CatalogItem[];
  catalogError?: string;
  enterpriseId?: string | null;
  qualified?: (ref: ExternalAssetRef) => boolean;
  semanticBody?: (ref: ExternalAssetRef) => { state: string; body: string | null; gaps?: string[] } | { throws: string };
  studioPages?: Record<string, string[]>;
  studioError?: string;
} = {}) {
  const enterpriseId = options.enterpriseId === undefined ? 'ent-uuid-1' : options.enterpriseId;
  const items = options.catalogItems ?? [
    { authority: 'enterprise', id: 'member-definition', version: 'rev-3', title: '会员主数据定义', eligible: true, sha256: sha256('asset:member-definition') },
    { authority: 'studio-source', id: 'store-caliber', version: '2', title: '门店口径说明', eligible: true, sha256: sha256('asset:store-caliber'), locator: 'system-1' },
  ];
  const semanticReads: string[] = [];
  const studioReads: { systemId: string; start: number }[] = [];
  const host = {
    semantic: {
      options: { enterprise: { referenceIndex: async () => ({ storeId: 'store-ent-1' }) } },
      query: async (_projectId: string, _taskId: string, input: any) => {
        const target = input.target as { kind: string; materialId?: string; packageId?: string };
        const id = target.materialId ?? target.packageId ?? '';
        semanticReads.push(id);
        const produced = options.semanticBody?.({ authority: target.kind === 'sap' ? 'sap-metric' : 'enterprise', id, version: '', hash: '' })
          ?? { state: 'available', body: `企业资料正文：${id}`, gaps: [] };
        if ('throws' in produced) throw new Error(produced.throws);
        return { items: [{ target, title: `标题 ${id}`, state: produced.state, sha256: null, body: produced.body, gaps: produced.gaps ?? [], relations: [], businessTime: [], recordedAt: null, governance: null, declaration: null, range: null, metadataFragment: undefined }] };
      },
    },
    studioPort: (_projectId: string, _taskId: string) => async (action: string, input: any) => {
      assert.equal(action, 'read-source', 'the reader only uses the whitelisted read-source action');
      const payload = input.payload as { ref: { id: string }; start: number; length: number };
      studioReads.push({ systemId: String(input.systemId), start: payload.start });
      if (options.studioError) throw new Error(options.studioError);
      const pages = options.studioPages?.[payload.ref.id] ?? [`Studio 正式源正文：${payload.ref.id}`];
      const page = pages[Math.min(payload.start / 100, pages.length - 1)] ?? '';
      const index = Math.min(payload.start / 100, pages.length - 1);
      return { details: { result: { text: page, complete: index >= pages.length - 1, range: { start: payload.start, end: payload.start + Array.from(page).length, total: 100 * pages.length }, continuation: index >= pages.length - 1 ? null : { start: payload.start + 100, length: 100 }, ref: { sha256: sha256(pages.join('')) } } } };
    },
    enterpriseCatalog: {
      catalog: async () => {
        if (options.catalogError) throw new Error(options.catalogError);
        return { items: items.map(item => ({ id: item.id, authority: item.authority, version: item.version, title: item.title, status: 'formal-current', eligible: item.eligible, ...(item.eligible && item.sha256 ? { ref: { authority: item.authority, id: item.id, version: item.version, sha256: item.sha256, ...(item.locator ? { locator: item.locator } : {}) } } : {}) })) };
      },
    },
    enterpriseScopes: { enterpriseIdForProject: () => enterpriseId ?? undefined },
    qualify: async (_projectId: string, refs: ExternalAssetRef[]) => new Set(refs.filter(ref => options.qualified ? options.qualified(ref) : true).map(externalAssetRefText)),
  };
  const reader = createDisclosureCandidateReader(host as never);
  return { reader, semanticReads, studioReads };
}

test('candidates carry the exact store text with recomputed sha256, real source and limitations', async () => {
  const { reader } = hostFixture();
  const result = await reader.candidates('project-1', 'task-1');
  assert.equal(result.catalog, 'ok');
  assert.equal(result.candidates.length, 2);
  assert.deepEqual(result.faults, []);
  const enterprise = result.candidates.find(candidate => candidate.ref.id === 'member-definition')!;
  assert.equal(enterprise.text, '企业资料正文：member-definition');
  assert.equal(enterprise.sha256, sha256(enterprise.text), 'the Host recomputes the UTF-8 hash of the exact text');
  assert.ok(enterprise.source.length > 0, 'the real source description is returned');
  assert.ok(Array.isArray(enterprise.limitations));
  assert.equal(enterprise.title, '会员主数据定义');
  assert.equal(enterprise.ref.authority, 'enterprise');
  assert.equal(enterprise.ref.version, 'rev-3');
  const studio = result.candidates.find(candidate => candidate.ref.id === 'store-caliber')!;
  assert.equal(studio.text, 'Studio 正式源正文：store-caliber');
  assert.equal(studio.ref.hash, sha256('asset:store-caliber'), 'the catalog ref hash stays the identity of the candidate');
});

test('candidate qualification uses the same seam as authorize: unqualified/withdrawn refs become locatable faults, never silent entries', async () => {
  const { reader } = hostFixture({ qualified: ref => ref.id !== 'store-caliber' });
  const result = await reader.candidates('project-1', 'task-1');
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0]?.ref.id, 'member-definition');
  const fault = result.faults.find(entry => entry.ref?.id === 'store-caliber');
  assert.ok(fault, 'a withdrawn qualification is reported, not dropped silently');
  assert.equal(fault!.code, 'qualification_revoked');
});

test('read failures are reported per candidate with a locatable code; the rest still returns', async () => {
  const { reader } = hostFixture({ semanticBody: () => ({ throws: 'semantic engine offline' }) });
  const result = await reader.candidates('project-1', 'task-1');
  assert.equal(result.catalog, 'ok');
  assert.equal(result.candidates.length, 1, 'the studio-source candidate is unaffected by the semantic failure');
  const fault = result.faults.find(entry => entry.ref?.id === 'member-definition');
  assert.ok(fault, 'the failed read is a locatable fault');
  assert.equal(fault!.code, 'read_failed');
  assert.match(fault!.detail, /semantic engine offline/);
});

test('non-available semantic states (missing/hash-conflict/disabled) map to distinct fault codes', async () => {
  for (const [state, code] of [['missing', 'source_missing'], ['hash-conflict', 'hash_mismatch'], ['disabled', 'qualification_revoked'], ['forbidden', 'qualification_revoked'], ['unknown', 'source_unavailable']] as const) {
    const { reader } = hostFixture({ semanticBody: () => ({ state, body: null }) });
    const result = await reader.candidates('project-1', 'task-1');
    const fault = result.faults.find(entry => entry.ref?.id === 'member-definition');
    assert.equal(fault?.code, code, `state ${state} maps to ${code}`);
  }
});

test('an honest empty catalog is distinguishable from failures and from a missing enterprise scope', async () => {
  const empty = hostFixture({ catalogItems: [] });
  const emptyResult = await empty.reader.candidates('project-1', 'task-1');
  assert.equal(emptyResult.catalog, 'empty');
  assert.deepEqual(emptyResult.candidates, []);
  assert.deepEqual(emptyResult.faults, []);

  const broken = hostFixture({ catalogError: 'catalog store unreachable' });
  const brokenResult = await broken.reader.candidates('project-1', 'task-1');
  assert.equal(brokenResult.catalog, 'unavailable');
  assert.ok(brokenResult.faults.some(fault => fault.code === 'catalog_unavailable'), 'a catalog failure is locatable');

  const scoped = hostFixture({ enterpriseId: null });
  const scopedResult = await scoped.reader.candidates('project-1', 'task-1');
  assert.equal(scopedResult.catalog, 'no-enterprise');
});

test('candidate text is capped at 64KiB and truncation is disclosed instead of pretending completeness', async () => {
  const long = 'A'.repeat(MAX_DISCLOSURE_TEXT_BYTES + 5_000);
  const { reader } = hostFixture({ semanticBody: () => ({ state: 'available', body: long, gaps: [] }) });
  const result = await reader.candidates('project-1', 'task-1');
  const candidate = result.candidates.find(entry => entry.ref.id === 'member-definition')!;
  assert.ok(Buffer.byteLength(candidate.text, 'utf8') <= MAX_DISCLOSURE_TEXT_BYTES);
  assert.equal(candidate.truncated, true);
  assert.ok(candidate.limitations.some(note => note.includes('64KiB')), 'the truncation limitation is explicit');
  assert.equal(candidate.sha256, sha256(candidate.text), 'the hash always matches the exact truncated text that would be disclosed');
});

test('studio-source reads page through the original port and assemble the full body with its real sha256', async () => {
  const pages = ['第一段内容。', '第二段内容。', '第三段内容。'];
  const { reader, studioReads } = hostFixture({ studioPages: { 'store-caliber': pages } });
  const result = await reader.candidates('project-1', 'task-1');
  const studio = result.candidates.find(candidate => candidate.ref.id === 'store-caliber')!;
  assert.equal(studio.text, pages.join(''));
  assert.equal(studio.truncated, false);
  assert.ok(studioReads.length >= 2, 'the reader pages through the original read-source port');
  assert.ok(studioReads.every(read => read.systemId === 'system-1'), 'pages go to the real locator');
});

test('a studio read failure is a locatable fault and never an empty candidate', async () => {
  const { reader } = hostFixture({ studioError: 'studio port refused' });
  const result = await reader.candidates('project-1', 'task-1');
  assert.ok(!result.candidates.some(candidate => candidate.ref.id === 'store-caliber'));
  const fault = result.faults.find(entry => entry.ref?.id === 'store-caliber');
  assert.equal(fault?.code, 'read_failed');
  assert.match(fault!.detail, /studio port refused/);
});

test('candidate text is trimmed before hashing so it stays acceptable to the v2 grant/store contract', async () => {
  const { reader } = hostFixture({ semanticBody: () => ({ state: 'available', body: '\n  带首尾空白的正文  \n', gaps: [] }) });
  const result = await reader.candidates('project-1', 'task-1');
  const candidate = result.candidates.find(entry => entry.ref.id === 'member-definition')!;
  assert.equal(candidate.text, '带首尾空白的正文');
  assert.equal(candidate.text, candidate.text.trim(), 'the disclosed bytes satisfy the trimmed-text disclosure contract');
  assert.equal(candidate.sha256, sha256(candidate.text));
});
