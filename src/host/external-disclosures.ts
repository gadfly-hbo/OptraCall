/**
 * Issue #155 v0.5 E03 — Host-only disclosure candidate reader.
 *
 * authorization-publish-design-2026-11-30 §2 / spec §5（AB07）：授权抽屉需要“确切允许发到
 * GitHub 的文本”，而旧 asset-candidates 只有 ref/title/scope。本 reader 复用原
 * `SemanticContextService.query`（enterprise/sap-metric/sap-method）与
 * `studio.port(projectId,taskId,{analysisOnly:true})` 的 `read-source` 白名单 action
 * （studio-source），返回真实 text/source/limitations 与 Host 重算的 sha256。
 *
 * 边界：
 * - 不使用旧强制 claim 的 OriginalAssetReader；本 reader 是 Host 内部授权前只读，
 *   不依赖 work/claim，不授予任何外部读取资格。
 * - 候选资格与 authorize 使用同一 qualifyAssets 接缝（注入的 qualify）。
 * - 每条候选文本 ≤64KiB；超长如实截断并标注，不假装完整。
 * - 读取失败/撤回/不合格给出可定位 fault，绝不静默变空；真实空目录单独返回
 *   catalog:'empty'，无企业作用域返回 'no-enterprise'，目录不可得返回 'unavailable'。
 * - 只读原端口，不新建资产副本库，不写任何台账。
 */
import { createHash, randomUUID } from 'node:crypto';
import { externalAssetRefText } from './external-work-types.ts';
import type { ExternalAssetRef } from './external-work-types.ts';
import type { SemanticContextService } from './semantic-context-service.ts';
import type { SemanticItem, SemanticTarget } from '../../extensions/business-plugins/semantic-context/types.ts';
import type { StudioPort } from '../agent/studio.ts';
import type { StudioEnterpriseCatalog, StudioEnterpriseCatalogItem } from './studio-enterprise-catalog.ts';

export const MAX_DISCLOSURE_TEXT_BYTES = 64 * 1024;
const STUDIO_PAGE_CODEPOINTS = 16_000;

export type DisclosureCandidate = {
  ref: ExternalAssetRef;
  title: string;
  /** The exact text that would be disclosed; sha256 always matches this exact (possibly truncated) text. */
  text: string;
  sha256: string;
  source: string;
  limitations: string[];
  truncated: boolean;
};
export type DisclosureCandidateFault = { ref: ExternalAssetRef | null; code: string; detail: string };
export type DisclosureCatalogState = 'ok' | 'empty' | 'unavailable' | 'no-enterprise';
export type DisclosureCandidateResult = { candidates: DisclosureCandidate[]; faults: DisclosureCandidateFault[]; catalog: DisclosureCatalogState };

export interface DisclosureReaderHost {
  semantic: Pick<SemanticContextService, 'query' | 'options'>;
  studioPort: (projectId: string, taskId: string) => StudioPort;
  enterpriseCatalog: { catalog(enterpriseId: string, projectId?: string): Promise<StudioEnterpriseCatalog> };
  enterpriseScopes: { enterpriseIdForProject(projectId: string): string | undefined };
  /** The same qualification seam authorize applies (ExternalDispatch.qualifiedRefs in production). */
  qualify: (projectId: string, refs: ExternalAssetRef[]) => Promise<Set<string>> | Set<string>;
  isClosing?: () => boolean;
}

const sha256Hex = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

/** Truncate on a codepoint boundary so the disclosed text is always valid UTF-8. */
function capText(body: string): { text: string; truncated: boolean } {
  if (Buffer.byteLength(body, 'utf8') <= MAX_DISCLOSURE_TEXT_BYTES) return { text: body, truncated: false };
  let text = '';
  for (const unit of body) {
    const next = text + unit;
    if (Buffer.byteLength(next, 'utf8') > MAX_DISCLOSURE_TEXT_BYTES) break;
    text = next;
  }
  return { text, truncated: true };
}

const TRUNCATION_NOTE = '正文超过 64KiB，已按 64KiB 截断；外发内容与 hash 以截断后正文为准。';

export function createDisclosureCandidateReader(host: DisclosureReaderHost): { candidates(projectId: string, taskId: string): Promise<DisclosureCandidateResult> } {
  const closingNow = () => { if (host.isClosing?.()) throw Object.assign(new Error('host_closing'), { code: 'host_closing' }); };

  function studioCallContext(): Parameters<StudioPort>[2] {
    return { requestId: `external-disclosure-${randomUUID()}`, sessionId: `external-disclosure-${randomUUID()}`, toolCallId: `external-disclosure-${randomUUID()}`, signal: new AbortController().signal, assertCurrent: closingNow };
  }
  function studioResult(reply: Awaited<ReturnType<StudioPort>>): Record<string, unknown> {
    return (reply.details as { result?: Record<string, unknown> }).result ?? (reply.details as Record<string, unknown>);
  }

  async function readStudioSource(owner: { projectId: string; taskId: string }, item: StudioEnterpriseCatalogItem, ref: ExternalAssetRef): Promise<{ body: string; source: string; limitations: string[] }> {
    const port = host.studioPort(owner.projectId, owner.taskId);
    const context = studioCallContext();
    const systemId = item.ref?.locator ?? '';
    let body = '';
    let start = 0;
    let length = STUDIO_PAGE_CODEPOINTS;
    for (let guard = 0; guard < 512; guard++) {
      closingNow();
      const reply = await port('read-source', { systemId, payload: { ref: item.ref, start, length } }, context);
      const page = studioResult(reply) as { text?: string; complete?: boolean; range?: { end: number; total: number }; continuation?: { start?: number; length?: number } | null };
      if (typeof page.text !== 'string') throw Object.assign(new Error('the original Studio returned no source text'), { code: 'source_unavailable' });
      body += page.text;
      if (Buffer.byteLength(body, 'utf8') > MAX_DISCLOSURE_TEXT_BYTES) break; // the cap below truncates; stop paging early
      const end = page.range?.end ?? start + Array.from(page.text).length;
      if (page.complete || !page.continuation || end >= (page.range?.total ?? end)) break;
      start = typeof page.continuation.start === 'number' ? page.continuation.start : end;
      length = typeof page.continuation.length === 'number' ? page.continuation.length : STUDIO_PAGE_CODEPOINTS;
    }
    return { body, source: `Studio 体系 ${systemId} · 正式源版本 ${ref.version}`, limitations: ['studio-source 只暴露该正式修订的确切正文；发布与采用是另行记录的事实。'] };
  }

  async function semanticTarget(owner: { projectId: string; taskId: string }, ref: ExternalAssetRef): Promise<SemanticTarget> {
    if (ref.authority === 'sap-metric') return { kind: 'sap', packageId: ref.id, version: ref.version, publishedHash: ref.hash };
    if (ref.authority === 'sap-method') {
      const version = Number(ref.version);
      if (!Number.isSafeInteger(version) || version < 1) throw Object.assign(new Error('a published method ref requires an exact numeric version'), { code: 'version_invalid' });
      return { kind: 'sap-method', methodId: ref.id, version, publishedHash: ref.hash };
    }
    const index = await host.semantic.options.enterprise.referenceIndex({ readOnly: true });
    return { kind: 'enterprise', storeId: index.storeId, materialId: ref.id, revisionId: ref.version };
  }

  function semanticSource(ref: ExternalAssetRef, item: SemanticItem): string {
    if (ref.authority === 'sap-metric') return 'SAP·已发布指标库（原实例 metric-assets）';
    if (ref.authority === 'sap-method') return 'SAP·已发布方法库（原实例 metric-assets）';
    return `企业资料库 ${item.target.kind === 'enterprise' ? item.target.storeId : ''} · 原实例修订 ${ref.version}`;
  }

  function stateFaultCode(state: string): string {
    if (state === 'missing') return 'source_missing';
    if (state === 'hash-conflict') return 'hash_mismatch';
    if (state === 'disabled' || state === 'forbidden' || state === 'excluded') return 'qualification_revoked';
    return 'source_unavailable';
  }

  async function readSemantic(owner: { projectId: string; taskId: string }, ref: ExternalAssetRef): Promise<{ body: string; source: string; limitations: string[] }> {
    const target = await semanticTarget(owner, ref);
    const result = await host.semantic.query(owner.projectId, owner.taskId, { action: 'read', target }, { audience: 'agent', assertCurrent: closingNow });
    const item = result.items[0];
    if (!item) throw Object.assign(new Error('the exact asset is no longer present in the original store'), { code: 'source_missing' });
    if (item.state !== 'available' || item.body === null) throw Object.assign(new Error(`the original store reports the exact asset as ${item.state}; nothing was substituted`), { code: stateFaultCode(item.state) });
    return { body: item.body, source: semanticSource(ref, item), limitations: [...item.gaps] };
  }

  return {
    async candidates(projectId: string, taskId: string): Promise<DisclosureCandidateResult> {
      const owner = { projectId, taskId };
      const faults: DisclosureCandidateFault[] = [];
      const enterpriseId = host.enterpriseScopes.enterpriseIdForProject(projectId);
      if (!enterpriseId) return { candidates: [], faults: [], catalog: 'no-enterprise' };
      let catalog: StudioEnterpriseCatalog;
      try { catalog = await host.enterpriseCatalog.catalog(enterpriseId, projectId); }
      catch (error) {
        return { candidates: [], faults: [{ ref: null, code: 'catalog_unavailable', detail: error instanceof Error ? error.message : String(error) }], catalog: 'unavailable' };
      }
      // the same listing contract as the asset-candidates route: eligible items with an exact 64-hex ref hash
      const listed = catalog.items
        .filter(item => item.eligible && item.ref && typeof item.ref.sha256 === 'string' && /^[a-f0-9]{64}$/.test(item.ref.sha256))
        .map(item => ({ item, ref: { authority: String(item.ref!.authority), id: String(item.ref!.id), version: String(item.ref!.version), hash: String(item.ref!.sha256) } as ExternalAssetRef }))
        .filter((entry, index, all) => all.findIndex(other => other.ref.authority === entry.ref.authority && other.ref.id === entry.ref.id && other.ref.version === entry.ref.version) === index);
      if (!listed.length) return { candidates: [], faults: [], catalog: 'empty' };
      // candidate eligibility uses the same qualifyAssets seam authorize applies
      const qualified = await host.qualify(projectId, listed.map(entry => entry.ref));
      const candidates: DisclosureCandidate[] = [];
      for (const { item, ref } of listed) {
        closingNow();
        if (!qualified.has(externalAssetRefText(ref))) {
          faults.push({ ref, code: 'qualification_revoked', detail: '该资料已不在原 Studio/语义目录当前资格交集内（撤回或不合格）；未提供正文。' });
          continue;
        }
        try {
          const read = ref.authority === 'studio-source'
            ? await readStudioSource(owner, item, ref)
            : await readSemantic(owner, ref);
          // the grant/store contract only accepts trimmed disclosure text; trim before capping and
          // hashing so every candidate stays authorizable with its exact displayed bytes
          const { text, truncated } = capText(read.body.trim());
          if (!text.length) throw Object.assign(new Error('the original store returned an empty body for this exact ref'), { code: 'source_unavailable' });
          candidates.push({
            ref, title: item.title || ref.id, text, sha256: sha256Hex(text),
            source: read.source,
            limitations: truncated ? [...read.limitations, TRUNCATION_NOTE] : read.limitations,
            truncated,
          });
        } catch (error) {
          const code = error && typeof error === 'object' && 'code' in error && typeof (error as { code: unknown }).code === 'string' ? (error as { code: string }).code : 'read_failed';
          faults.push({ ref, code: code === 'host_closing' ? 'read_failed' : code, detail: error instanceof Error ? error.message : String(error) });
        }
      }
      closingNow();
      return { candidates, faults, catalog: 'ok' };
    },
  };
}
