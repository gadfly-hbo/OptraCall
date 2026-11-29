import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import type { OriginalAssetReader } from './asset-tools.ts';
import type { AssetQualification, QualifyAsset } from './intersection.ts';
import { denied } from './intersection.ts';
import type { ExternalWorkStore } from '../external-work-store.ts';
import type { SemanticContextService } from '../semantic-context-service.ts';
import type { SemanticItem, SemanticTarget } from '../../../extensions/business-plugins/semantic-context/types.ts';
import type { StudioPort } from '../../agent/studio.ts';
import type { StudioAuthority, StudioSourceRef } from '../../../extensions/business-plugins/studio/contracts.ts';
import type { EnterpriseScopeStore } from '../enterprise-scope-store.ts';
import type { StudioEnterpriseCatalog } from '../studio-enterprise-catalog.ts';
import type { ExternalAssetRef } from '../external-work-types.ts';
import { canonicalAssetRef } from './intersection.ts';

/**
 * R-W2（Issue #155 返工）：真实 OriginalAssetReader——把受保护 MCP 的原资产只读接缝
 * 接到原实例既有收窄模块（R01「OriginalAssetReader 无实现」缺口）。
 *
 * 装配合同（spec §7 / AB07/AB08/AB10，seam-report §4）：
 * - 不重实现 reader、不建第二资产库：semantic 权限（enterprise/sap-metric/sap-method）沿
 *   `SemanticContextService.query` 的精确 version/hash 语义（audience=agent、typed 降级态、
 *   sourceAllowed 前后复核），复用 project-tasks 域 createSemanticContextReadPort 同款收窄模式
 *   （每步 assertCurrent＋Host 绑定 owner）；studio-source 沿 `studio.port(projectId,taskId,
 *   {analysisOnly:true})` 的 `read-source` 白名单 action——reason/pack-read/任何写 action 不进入
 *   本面。enterprise 的 storeId 经原 `EnterpriseMaterialsStore.referenceIndex` 解析，不自造。
 * - 每调用复核：调用方 principal 只来自服务端核验的 MCP 认证上下文（ALS，由 bootstrap 注入）；
 *   工作上下文（projectId/taskId/enterprise）经原台账当前 active claim∩有效 grant 解析；
 *   显式企业∩grant.enterprise∩项目归属∩原 Studio 当前资格（enterpriseScope.sourceAllowed
 *   ∩enterpriseCatalog eligible）逐一复核；非共享 authority 一律拒绝且不进目录。
 * - 异步读取后/返回前再次复核（撤销不返回迟到正文）；版本缺失、hash 不符、资格撤回分别
 *   明确拒绝，绝不落 latest。
 */

export interface OriginalAssetReaderHost {
  store: ExternalWorkStore;
  semantic: SemanticContextService;
  studioPort: (projectId: string, taskId: string) => StudioPort;
  enterpriseCatalog: { catalog(enterpriseId: string, projectId?: string): Promise<StudioEnterpriseCatalog> };
  enterpriseScope: { sourceAllowed(projectId: string, ref: StudioSourceRef): Promise<boolean> };
  enterpriseScopes: EnterpriseScopeStore;
  now?: () => number;
  isClosing?: () => boolean;
}

export interface ExternalMcpCallContext { principal: string | null; scopes: string[] }

/** bootstrap 在每个工具调用外层注入的服务端核验主体（reader 不接受任何自报身份）。 */
export const externalMcpCallScope = new AsyncLocalStorage<ExternalMcpCallContext>();

export interface BuiltOriginalAssetReader { reader: OriginalAssetReader; qualify: QualifyAsset }

/** spec §7：仅这四类共享资产 authority 可经本服务只读；其余（业务数据/Skill/脚本等）一律拒绝。 */
const SHARED_AUTHORITIES = new Set<string>(['enterprise', 'sap-metric', 'sap-method', 'studio-source']);
const MAX_ASSEMBLED_BODY_BYTES = 4 * 1024 * 1024;
const MAX_TRACE_EXPANSIONS = 8;
const STUDIO_PAGE_CODEPOINTS = 16_000;

interface WorkContext { projectId: string; taskId: string; enterprise: string }

function refKey(ref: ExternalAssetRef): string { return canonicalAssetRef(ref); }

function toStudioSourceRef(ref: ExternalAssetRef): StudioSourceRef {
  return { authority: ref.authority as StudioAuthority, id: ref.id, version: ref.version, sha256: ref.hash };
}

function sha256Hex(value: string): string { return createHash('sha256').update(value, 'utf8').digest('hex'); }

export function createOriginalAssetReader(host: OriginalAssetReaderHost): BuiltOriginalAssetReader {
  const now = host.now ?? Date.now;
  const closingNow = () => { if (host.isClosing?.()) throw denied('external_asset_unavailable', 409, 'the Host is closing; the read was not served'); };

  /** 服务端核验 principal∩当前 active claim∩有效 grant 解析工作上下文；未领取一律拒绝。 */
  async function resolveWorkContext(refs: readonly ExternalAssetRef[]): Promise<WorkContext> {
    const principal = externalMcpCallScope.getStore()?.principal;
    if (!principal) throw denied('external_asset_principal_unbound', 401, 'the reader only serves server-verified bearer principals');
    const works = await host.store.listWorks();
    for (const work of [...works].sort((a, b) => a.workId.localeCompare(b.workId))) {
      if (work.status !== 'authorized') continue;
      const grant = await host.store.getGrant(work.grantId);
      if (!grant || grant.grantVersion !== work.grantVersion) continue;
      if (!(Date.parse(grant.validFrom) <= now() && now() < Date.parse(grant.validUntil))) continue;
      const allow = new Set(grant.assetRefs.map(refKey));
      if (!refs.every(ref => allow.has(refKey(ref)))) continue;
      const claims = await host.store.listClaims(work.workId);
      const active = claims.find(claim => claim.status === 'active' && claim.revision === work.revision && claim.principal === principal && Date.parse(claim.leaseDeadline) > now());
      if (!active) continue;
      return { projectId: work.projectId, taskId: work.taskId, enterprise: grant.enterprise };
    }
    throw denied('external_asset_no_claim', 403, 'asset reads require the current active claim of this verified principal');
  }

  /** 每次调用的显式企业∩原资格复核；非共享 authority 不进目录、读取另有明确拒绝。 */
  async function assertQualified(ctx: WorkContext, ref: ExternalAssetRef): Promise<void> {
    if (!host.enterpriseScopes.list().enterprises.length) throw denied('external_asset_legacy_not_exposed', 403, 'projects without an explicit enterprise assignment never expose assets remotely');
    const assigned = host.enterpriseScopes.enterpriseIdForProject(ctx.projectId);
    if (!assigned || assigned !== ctx.enterprise) throw denied('external_asset_enterprise_mismatch', 403, 'the authorization enterprise no longer matches the original project assignment');
    if (SHARED_AUTHORITIES.has(ref.authority) && !await host.enterpriseScope.sourceAllowed(ctx.projectId, toStudioSourceRef(ref))) {
      throw denied('external_asset_qualification_revoked', 403, 'the original project/Studio no longer qualifies this asset');
    }
  }

  const qualify: QualifyAsset = async (input): Promise<AssetQualification> => {
    if (!host.enterpriseScopes.list().enterprises.length) return { ok: false, reason: 'legacy-no-enterprise' };
    const assigned = host.enterpriseScopes.enterpriseIdForProject(input.projectId);
    if (!assigned || assigned !== input.enterprise) return { ok: false, reason: 'enterprise-mismatch' };
    if (SHARED_AUTHORITIES.has(input.ref.authority) && !await host.enterpriseScope.sourceAllowed(input.projectId, toStudioSourceRef(input.ref))) return { ok: false, reason: 'revoked' };
    return { ok: true };
  };

  async function semanticQueryItem(ctx: WorkContext, target: SemanticTarget): Promise<SemanticItem> {
    const controller = new AbortController();
    let result;
    try {
      result = await host.semantic.query(ctx.projectId, ctx.taskId, { action: 'read', target }, { audience: 'agent', signal: controller.signal, assertCurrent: closingNow });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && typeof (error as { code: unknown }).code === 'string' && /^[a-z_]+$/.test((error as { code: string }).code)) throw denied(`external_asset_${(error as { code: string }).code}`, (error as { status?: number }).status ?? 409, 'the original asset store refused this read');
      throw denied('external_asset_source_unavailable', 409, 'the original asset store could not serve this read');
    }
    const item = result.items[0];
    if (!item) throw denied('external_asset_source_missing', 404, 'the exact authorized asset is no longer present in the original store');
    return item;
  }

  function itemFailure(item: SemanticItem): never {
    const code = item.state === 'hash-conflict' ? 'external_asset_hash_mismatch' : item.state === 'missing' ? 'external_asset_source_missing' : item.state === 'disabled' || item.state === 'forbidden' || item.state === 'excluded' ? 'external_asset_qualification_revoked' : 'external_asset_source_unavailable';
    const status = code === 'external_asset_source_missing' ? 404 : code === 'external_asset_hash_mismatch' ? 409 : code === 'external_asset_qualification_revoked' ? 403 : 409;
    throw denied(code, status, `the original store reports the exact asset as ${item.state}; nothing was substituted`);
  }

  async function enterpriseStoreId(): Promise<string> {
    const index = await host.semantic.options.enterprise.referenceIndex({ readOnly: true });
    return index.storeId;
  }

  async function toSemanticTarget(ctx: WorkContext, ref: ExternalAssetRef, location?: { start: number; end: number }): Promise<SemanticTarget> {
    if (ref.authority === 'sap-metric') return { kind: 'sap', packageId: ref.id, version: ref.version, publishedHash: ref.hash };
    if (ref.authority === 'sap-method') {
      const version = Number(ref.version);
      if (!Number.isSafeInteger(version) || version < 1) throw denied('external_asset_version_invalid', 400, 'a published method ref requires an exact numeric version');
      return { kind: 'sap-method', methodId: ref.id, version, publishedHash: ref.hash };
    }
    const storeId = await enterpriseStoreId();
    return { kind: 'enterprise', storeId, materialId: ref.id, revisionId: ref.version, ...(location ? { location } : {}) };
  }

  function describeSource(ref: ExternalAssetRef, item: SemanticItem): string {
    if (ref.authority === 'sap-metric') return 'SAP·已发布指标库（原实例 metric-assets）';
    if (ref.authority === 'sap-method') return 'SAP·已发布方法库（原实例 metric-assets）';
    return `企业资料库 ${item.target.kind === 'enterprise' ? item.target.storeId : ''} · 原实例修订`;
  }

  function describeApplicability(ref: ExternalAssetRef, item: SemanticItem): string {
    const authority = item.governance && typeof item.governance === 'object' && 'authority' in item.governance ? String(item.governance.authority) : null;
    const enabled = item.governance && typeof item.governance === 'object' && 'enabled' in item.governance ? `启用状态 ${String(item.governance.enabled)}` : null;
    const base = authority ?? enabled ?? `原实例 ${ref.authority} 精确修订`;
    return item.recordedAt ? `${base} · ${item.recordedAt.field} ${item.recordedAt.value}` : base;
  }

  /** studio-source：目录项即原 Studio 当前资格与 locator 的单一来源；不可得即明确拒绝。 */
  async function studioCatalogItem(ctx: WorkContext, ref: ExternalAssetRef) {
    const catalog = await host.enterpriseCatalog.catalog(ctx.enterprise, ctx.projectId);
    const item = catalog.items.find(entry => entry.authority === 'studio-source' && entry.id === ref.id && entry.version === ref.version);
    if (!item) return null;
    if (!item.eligible || !item.ref) throw denied('external_asset_qualification_revoked', 403, 'the original Studio withdrew this formal source');
    if (item.ref.sha256 !== undefined && item.ref.sha256 !== ref.hash) throw denied('external_asset_hash_mismatch', 409, 'the original Studio revision hash no longer matches the authorized hash');
    return item;
  }

  function studioCallContext(): Parameters<StudioPort>[2] {
    return { requestId: `external-mcp-${randomUUID()}`, sessionId: `external-mcp-${randomUUID()}`, toolCallId: `external-mcp-${randomUUID()}`, signal: new AbortController().signal, assertCurrent: closingNow };
  }

  function studioResult(reply: Awaited<ReturnType<StudioPort>>): Record<string, unknown> {
    return (reply.details as { result?: Record<string, unknown> }).result ?? (reply.details as Record<string, unknown>);
  }

  async function studioReadFull(ctx: WorkContext, ref: ExternalAssetRef, item: { ref: StudioSourceRef; title: string }): Promise<{ body: string; sha256: string; source: string }> {
    const port = host.studioPort(ctx.projectId, ctx.taskId);
    const context = studioCallContext();
    const systemId = item.ref.locator ?? '';
    let body = '';
    let start = 0;
    let length = STUDIO_PAGE_CODEPOINTS;
    let observedSha256: string | undefined;
    for (let guard = 0; guard < 512; guard++) {
      const reply = await port('read-source', { systemId, payload: { ref: item.ref, start, length } }, context);
      const result = studioResult(reply);
      const page = result as { text?: string; range?: { end: number; total: number }; complete?: boolean; continuation?: { start?: number; length?: number } | null; ref?: { sha256?: string } };
      if (typeof page.text !== 'string') throw denied('external_asset_source_unavailable', 409, 'the original Studio returned no source text');
      body += page.text;
      observedSha256 = page.ref?.sha256 ?? observedSha256;
      if (Buffer.byteLength(body, 'utf8') > MAX_ASSEMBLED_BODY_BYTES) throw denied('external_asset_fragment_limit', 413, 'the original source exceeds the reader assembly ceiling');
      const end = page.range?.end ?? start + Array.from(page.text).length;
      if (page.complete || !page.continuation || end >= (page.range?.total ?? end)) break;
      start = typeof page.continuation.start === 'number' ? page.continuation.start : end;
      length = typeof page.continuation.length === 'number' ? page.continuation.length : STUDIO_PAGE_CODEPOINTS;
    }
    return { body, sha256: observedSha256 ?? item.ref.sha256 ?? sha256Hex(body), source: `Studio 体系 ${systemId} · 正式源版本` };
  }

  const reader: OriginalAssetReader = {
    async catalog(refs) {
      const ctx = await resolveWorkContext(refs);
      const entries: Array<{ ref: ExternalAssetRef; title: string; applicability: string; sha256: string; source: string }> = [];
      for (const ref of refs) {
        if (!SHARED_AUTHORITIES.has(ref.authority)) continue; // 先筛选后返回：非共享 authority 不泄露任何元信息
        await assertQualified(ctx, ref);
        if (ref.authority === 'studio-source') {
          let item;
          try { item = await studioCatalogItem(ctx, ref); } catch (error) { if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'external_asset_qualification_revoked') continue; throw error; }
          if (!item || !item.ref) continue;
          entries.push({ ref, title: item.title, applicability: `Studio 正式当前版本 · ${item.status}`, sha256: item.ref.sha256 ?? '', source: `Studio 体系 ${item.ref.locator ?? ''} · 正式源版本` });
          continue;
        }
        const item = await semanticQueryItem(ctx, await toSemanticTarget(ctx, ref));
        if (item.state !== 'available') continue;
        entries.push({ ref, title: item.title ?? ref.id, applicability: describeApplicability(ref, item), sha256: item.sha256 ?? '', source: describeSource(ref, item) });
      }
      closingNow();
      for (const ref of refs) if (SHARED_AUTHORITIES.has(ref.authority)) await assertQualified(ctx, ref);
      return entries;
    },
    async read(ref) {
      const ctx = await resolveWorkContext([ref]);
      if (!SHARED_AUTHORITIES.has(ref.authority)) throw denied('external_asset_authority_unsupported', 403, 'this asset authority is never exposed through the protected MCP reader');
      await assertQualified(ctx, ref);
      if (ref.authority === 'studio-source') {
        const item = await studioCatalogItem(ctx, ref);
        if (!item || !item.ref) throw denied('external_asset_source_missing', 404, 'the original Studio has no formal entry for this exact ref');
        const read = await studioReadFull(ctx, ref, { ref: item.ref, title: item.title });
        await assertQualified(ctx, ref);
        closingNow();
        return { title: item.title, body: read.body, sha256: read.sha256, source: read.source, limitations: ['studio-source reads expose the exact formal revision only; publications and adoptions remain separate facts'] };
      }
      const item = await semanticQueryItem(ctx, await toSemanticTarget(ctx, ref));
      if (item.state !== 'available' || item.body === null) itemFailure(item);
      await assertQualified(ctx, ref);
      closingNow();
      return { title: item.title ?? ref.id, body: item.body ?? '', sha256: item.sha256 ?? sha256Hex(item.body ?? ''), source: describeSource(ref, item), limitations: [...item.gaps] };
    },
    async readSource(ref, location) {
      const ctx = await resolveWorkContext([ref]);
      if (!SHARED_AUTHORITIES.has(ref.authority)) throw denied('external_asset_authority_unsupported', 403, 'this asset authority is never exposed through the protected MCP reader');
      await assertQualified(ctx, ref);
      if (ref.authority === 'studio-source') {
        const item = await studioCatalogItem(ctx, ref);
        if (!item || !item.ref) throw denied('external_asset_source_missing', 404, 'the original Studio has no formal entry for this exact ref');
        const start = location?.start ?? 0;
        const length = location ? location.end - location.start : STUDIO_PAGE_CODEPOINTS;
        if (length > 20_000) throw denied('external_asset_fragment_limit', 413, 'a single studio source page stays within the original 20K codepoint ceiling');
        const port = host.studioPort(ctx.projectId, ctx.taskId);
        const reply = await port('read-source', { systemId: item.ref.locator ?? '', payload: { ref: item.ref, start, length } }, studioCallContext());
        const result = studioResult(reply) as { text?: string; ref?: { sha256?: string }; range?: { start: number; end: number } };
        if (typeof result.text !== 'string') throw denied('external_asset_source_unavailable', 409, 'the original Studio returned no source text');
        await assertQualified(ctx, ref);
        closingNow();
        const locator = `Studio ${item.ref.locator ?? ''}:${ref.id}@${ref.version}:${result.range?.start ?? start}-${result.range?.end ?? start + Array.from(result.text).length}`;
        return { title: item.title, fragment: result.text, sha256: result.ref?.sha256 ?? item.ref.sha256 ?? sha256Hex(result.text), locator, source: `Studio 体系 ${item.ref.locator ?? ''} · 正式源版本`, limitations: [] };
      }
      if (ref.authority === 'enterprise') {
        const item = await semanticQueryItem(ctx, await toSemanticTarget(ctx, ref, location));
        if (item.state !== 'available' || item.body === null) itemFailure(item);
        await assertQualified(ctx, ref);
        closingNow();
        const locator = location ? `企业资料 ${ref.id} · 修订 ${ref.version} · ${location.start}-${location.end}` : `企业资料 ${ref.id} · 修订 ${ref.version}`;
        return { title: item.title ?? ref.id, fragment: item.body ?? '', sha256: item.sha256 ?? '', locator, source: describeSource(ref, item), limitations: [...item.gaps] };
      }
      const item = await semanticQueryItem(ctx, await toSemanticTarget(ctx, ref));
      if (item.state !== 'available' || item.body === null) itemFailure(item);
      const body = item.body ?? '';
      const fragment = location ? body.slice(location.start, location.end) : body.slice(0, 512 * 1024);
      if (Buffer.byteLength(fragment, 'utf8') > 512 * 1024) throw denied('external_asset_fragment_limit', 413, 'the requested source fragment exceeds the 512KiB slice ceiling');
      await assertQualified(ctx, ref);
      closingNow();
      const locator = `${ref.authority} ${ref.id}@${ref.version}${location ? `:${location.start}-${location.end}` : ''}`;
      return { title: item.title ?? ref.id, fragment, sha256: item.sha256 ?? '', locator, source: describeSource(ref, item), limitations: [...item.gaps] };
    },
    async trace(ref) {
      const ctx = await resolveWorkContext([ref]);
      if (!SHARED_AUTHORITIES.has(ref.authority)) throw denied('external_asset_authority_unsupported', 403, 'this asset authority is never exposed through the protected MCP reader');
      await assertQualified(ctx, ref);
      if (ref.authority === 'studio-source') {
        // 原 Studio 的邻接关系只在正式 publication 事实内展开；reader 不新增第二套关系库。
        const item = await studioCatalogItem(ctx, ref);
        if (!item) return [];
        await assertQualified(ctx, ref);
        return [];
      }
      const root = await semanticQueryItem(ctx, await toSemanticTarget(ctx, ref));
      const relations: Array<{ relation: string; target: ExternalAssetRef }> = [];
      for (const relation of root.relations.slice(0, MAX_TRACE_EXPANSIONS)) {
        const target = relation.target;
        if (!target) continue;
        let candidate: ExternalAssetRef | null = null;
        if (target.kind === 'sap') candidate = { authority: 'sap-metric', id: target.packageId, version: target.version, hash: target.publishedHash ?? '' };
        else if (target.kind === 'sap-method') candidate = { authority: 'sap-method', id: target.methodId, version: String(target.version), hash: target.publishedHash ?? '' };
        else if (target.kind === 'enterprise') candidate = { authority: 'enterprise', id: target.materialId, version: target.revisionId, hash: '' };
        if (!candidate) continue; // 范围外邻接关系在返回前丢弃，不泄露
        if (!candidate.hash) {
          try {
            const resolved = await semanticQueryItem(ctx, await toSemanticTarget(ctx, candidate));
            if (resolved.state !== 'available' || resolved.sha256 === null) continue;
            candidate = { ...candidate, hash: resolved.sha256 };
          } catch { continue; }
        }
        try { await assertQualified(ctx, candidate); } catch { continue; }
        relations.push({ relation: relation.relation, target: candidate });
      }
      await assertQualified(ctx, ref);
      closingNow();
      return relations;
    },
  };
  return { reader, qualify };
}
