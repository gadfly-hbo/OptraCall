import { createHash } from 'node:crypto';
import { ExternalWorkError } from './external-work-types.ts';

export type ExternalWorkV2Action = 'claim' | 'start' | 'progress' | 'renew' | 'release' | 'question' | 'deliver' | 'supplement' | 'review' | 'cancel';
export type ExternalWorkV2File = { repo: string; commit: string; path: string; bytes: number; sha256: string; mediaType: string };
export type ExternalWorkV2Request = {
  protocol: 'optracall-work/v2';
  action: ExternalWorkV2Action;
  workId: string;
  revision: number;
  requestId: string;
  principal: string;
  agentInstance?: string;
  claimId?: string;
  epoch?: number;
  deliveryId?: string;
  decision?: 'accepted' | 'rejected';
  facts?: { done: string[]; notDone: string[]; failed: string[]; unknown: string[] };
  files?: ExternalWorkV2File[];
  commentText: string;
  commentTextSha256: string;
};

const ACTIONS: readonly ExternalWorkV2Action[] = ['claim', 'start', 'progress', 'renew', 'release', 'question', 'deliver', 'supplement', 'review', 'cancel'];
const COMMON_KEYS = ['protocol', 'action', 'workId', 'revision', 'requestId', 'principal', 'agentInstance', 'claimId', 'epoch', 'deliveryId', 'decision', 'facts', 'files'];
const MAX_COMMENT_BYTES = 64 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const invalid = () => new ExternalWorkError('external_v2_protocol_invalid', 400);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

function text(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.length || value !== value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw invalid();
  return value;
}
function positive(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1) throw invalid();
  return Number(value);
}
function optionalText(value: unknown, max: number): string | undefined {
  return value === undefined ? undefined : text(value, max);
}
function keys(value: Record<string, unknown>): void {
  if (Object.keys(value).some(key => !COMMON_KEYS.includes(key))) throw invalid();
}
function stringList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 50) throw invalid();
  return value.map(item => text(item, 1000));
}
function facts(value: unknown): ExternalWorkV2Request['facts'] {
  if (!isRecord(value) || Object.keys(value).some(key => !['done', 'notDone', 'failed', 'unknown'].includes(key))) throw invalid();
  return { done: stringList(value.done), notDone: stringList(value.notDone), failed: stringList(value.failed), unknown: stringList(value.unknown) };
}
function file(value: unknown): ExternalWorkV2File {
  if (!isRecord(value) || Object.keys(value).some(key => !['repo', 'commit', 'path', 'bytes', 'sha256', 'mediaType'].includes(key))) throw invalid();
  const repo = text(value.repo, 300);
  const commit = text(value.commit, 40);
  const path = text(value.path, 300);
  const hash = text(value.sha256, 64);
  if (!/^[a-z0-9][a-z0-9_.-]*\/[a-z0-9_.-]+$/i.test(repo) || !/^[a-f0-9]{40}$/.test(commit) || !/^[a-f0-9]{64}$/.test(hash)) throw invalid();
  if (path.startsWith('/') || path.includes('\\') || path.includes(':') || path.split('/').some(part => !part.length || part === '.' || part === '..')) throw invalid();
  if (!Number.isSafeInteger(value.bytes) || Number(value.bytes) < 0 || Number(value.bytes) > MAX_FILE_BYTES) throw invalid();
  return { repo, commit, path, bytes: Number(value.bytes), sha256: hash, mediaType: text(value.mediaType, 100) };
}
function files(value: unknown): ExternalWorkV2File[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 20) throw invalid();
  const entries = value.map(file);
  if (entries.reduce((sum, entry) => sum + entry.bytes, 0) > MAX_TOTAL_BYTES) throw invalid();
  const identities = new Set(entries.map(entry => `${entry.repo}\0${entry.commit}\0${entry.path}`));
  if (identities.size !== entries.length) throw invalid();
  return entries;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isRecord(value)) return `{${Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

export function parseOptraCallWorkV2Comment(input: { envelope: 'created' | 'edited' | 'deleted'; authorId: string | number; body: string }): ExternalWorkV2Request {
  if (input.envelope !== 'created') throw new ExternalWorkError('external_v2_comment_not_new', 409);
  if (typeof input.body !== 'string' || Buffer.byteLength(input.body, 'utf8') > MAX_COMMENT_BYTES) throw invalid();
  const principal = typeof input.authorId === 'number' ? String(positive(input.authorId)) : text(input.authorId, 100);
  const blocks = [...input.body.matchAll(/```optracall-work\/v2\s*\n([\s\S]*?)\n```/g)];
  if (blocks.length !== 1) throw invalid();
  let raw: unknown;
  try { raw = JSON.parse(blocks[0]![1]!); } catch { throw invalid(); }
  if (!isRecord(raw)) throw invalid();
  keys(raw);
  if (raw.protocol !== 'optracall-work/v2' || typeof raw.action !== 'string' || !ACTIONS.includes(raw.action as ExternalWorkV2Action)) throw invalid();
  const action = raw.action as ExternalWorkV2Action;
  const request: ExternalWorkV2Request = {
    protocol: 'optracall-work/v2', action,
    workId: text(raw.workId, 100), revision: positive(raw.revision), requestId: text(raw.requestId, 200), principal,
    commentText: input.body.replace(blocks[0]![0]!, '').trim(),
    commentTextSha256: '',
  };
  request.commentTextSha256 = sha256(request.commentText);
  if (raw.agentInstance !== undefined) request.agentInstance = optionalText(raw.agentInstance, 300);
  if (raw.claimId !== undefined) request.claimId = text(raw.claimId, 100);
  if (raw.epoch !== undefined) request.epoch = positive(raw.epoch);
  if (raw.deliveryId !== undefined) request.deliveryId = text(raw.deliveryId, 100);
  if (raw.decision !== undefined) {
    if (action !== 'review' || raw.decision !== 'accepted' && raw.decision !== 'rejected') throw invalid();
    request.decision = raw.decision;
  }
  if (['start', 'progress', 'renew', 'release', 'deliver'].includes(action) && (!request.claimId || !request.epoch)) throw invalid();
  if (action === 'claim' && (raw.claimId !== undefined || raw.epoch !== undefined || raw.deliveryId !== undefined || raw.decision !== undefined || raw.facts !== undefined || raw.files !== undefined)) throw invalid();
  if (action === 'deliver' || action === 'review') {
    if (!request.deliveryId) throw invalid();
  } else if (action !== 'supplement' && raw.deliveryId !== undefined) throw invalid();
  if (action === 'review' && !request.decision) throw invalid();
  if (action === 'deliver') {
    if (raw.facts !== undefined) request.facts = facts(raw.facts);
    request.files = files(raw.files);
    if (!request.commentText && !request.files?.length) throw invalid();
  } else if (raw.facts !== undefined || raw.files !== undefined) throw invalid();
  return request;
}

export function externalWorkV2RequestHash(request: ExternalWorkV2Request): string {
  return sha256(canonical(request));
}

// E04 register metadata: publisher-only registration carried inside the frozen Issue body.
// It is NOT an executor action; the ordinary claim/start/renew/release/deliver comment rules above
// stay unchanged, and a register block never grants a claim.
export type ExternalWorkV2RegisterDisclosure = { source: { authority: string; id: string; version: string; hash: string }; text: string; sha256: string; mediaType?: string };
export type ExternalWorkV2Register = {
  protocol: 'optracall-work/v2';
  action: 'register';
  workId: string;
  revision: number;
  projectId: string;
  taskId: string;
  repository: string;
  publisherAccountId: string;
  allowedGitHubAccounts: string[];
  goal: string;
  scope: string;
  forbidden: string;
  criteria: string;
  disclosures: ExternalWorkV2RegisterDisclosure[];
  validFrom: string;
  validUntil: string;
  resourcePolicy: { maxWorks: number; windowHours: number };
};

const REGISTER_KEYS = ['protocol', 'action', 'workId', 'revision', 'projectId', 'taskId', 'repository', 'publisherAccountId', 'allowedGitHubAccounts', 'goal', 'scope', 'forbidden', 'criteria', 'validFrom', 'validUntil', 'resourcePolicy', 'disclosures'];
const registerDisclosureHashMismatch = () => new ExternalWorkError('external_v2_disclosure_hash_mismatch', 400);

/** Deterministic canonical serialization: fixed key order, then wrapped in exactly one machine block. */
export function serializeExternalWorkV2Register(register: ExternalWorkV2Register): string {
  const canonicalRegister = {
    protocol: 'optracall-work/v2' as const,
    action: 'register' as const,
    workId: register.workId,
    revision: register.revision,
    projectId: register.projectId,
    taskId: register.taskId,
    repository: register.repository,
    publisherAccountId: register.publisherAccountId,
    allowedGitHubAccounts: register.allowedGitHubAccounts,
    goal: register.goal,
    scope: register.scope,
    forbidden: register.forbidden,
    criteria: register.criteria,
    validFrom: register.validFrom,
    validUntil: register.validUntil,
    resourcePolicy: { maxWorks: register.resourcePolicy.maxWorks, windowHours: register.resourcePolicy.windowHours },
    disclosures: register.disclosures.map(disclosure => ({
      source: { authority: disclosure.source.authority, id: disclosure.source.id, version: disclosure.source.version, hash: disclosure.source.hash },
      text: disclosure.text,
      sha256: disclosure.sha256,
      ...(disclosure.mediaType === undefined ? {} : { mediaType: disclosure.mediaType }),
    })),
  };
  return `\`\`\`optracall-work/v2\n${JSON.stringify(canonicalRegister)}\n\`\`\``;
}

function registerDate(value: unknown): string {
  const text = registerText(value, 40);
  if (!Number.isFinite(Date.parse(text)) || new Date(text).toISOString() !== text) throw invalid();
  return text;
}
function registerText(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.length || value !== value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) throw invalid();
  return value;
}
/** Disclosure text may be multi-line (newlines allowed) but never carries NUL and stays bounded. */
function registerDisclosureText(value: unknown): string {
  if (typeof value !== 'string' || !value.length || value !== value.trim() || value.includes('\u0000') || Buffer.byteLength(value, 'utf8') > 64 * 1024) throw invalid();
  return value;
}
function registerDisclosure(value: unknown): ExternalWorkV2RegisterDisclosure {
  if (!isRecord(value) || Object.keys(value).some(key => !['source', 'text', 'sha256', 'mediaType'].includes(key))) throw invalid();
  const source = value.source;
  if (!isRecord(source) || Object.keys(source).some(key => !['authority', 'id', 'version', 'hash'].includes(key))) throw invalid();
  const parsedSource = { authority: registerText(source.authority, 200), id: registerText(source.id, 300), version: registerText(source.version, 200), hash: registerText(source.hash, 64) };
  if (!/^[a-f0-9]{64}$/.test(parsedSource.hash)) throw invalid();
  const text = registerDisclosureText(value.text);
  const hash = registerText(value.sha256, 64);
  if (!/^[a-f0-9]{64}$/.test(hash)) throw invalid();
  // The Host always recomputes the UTF-8 hash of the exact text; a mismatch is a hard refusal.
  if (sha256(text) !== hash) throw registerDisclosureHashMismatch();
  return { source: parsedSource, text, sha256: hash, ...(value.mediaType === undefined ? {} : { mediaType: registerText(value.mediaType, 100) }) };
}

/**
 * Parse exactly one register machine block out of a frozen Issue/revision body. It is strict: a
 * second block, an executor action, an unknown key or a bad disclosure hash is refused. This never
 * authorizes a claim — it only reads back the publisher registration the Host itself rendered.
 */
export function parseOptraCallWorkV2Register(body: string): ExternalWorkV2Register {
  if (typeof body !== 'string') throw invalid();
  const blocks = [...body.matchAll(/```optracall-work\/v2\s*\n([\s\S]*?)\n```/g)];
  if (blocks.length !== 1) throw invalid();
  let raw: unknown;
  try { raw = JSON.parse(blocks[0]![1]!); } catch { throw invalid(); }
  if (!isRecord(raw) || Object.keys(raw).some(key => !REGISTER_KEYS.includes(key))) throw invalid();
  if (raw.protocol !== 'optracall-work/v2' || raw.action !== 'register') throw invalid();
  const accounts = raw.allowedGitHubAccounts;
  if (!Array.isArray(accounts) || !accounts.length || accounts.length > 50) throw invalid();
  const allowedGitHubAccounts = accounts.map(account => registerText(account, 100));
  if (new Set(allowedGitHubAccounts).size !== allowedGitHubAccounts.length) throw invalid();
  const publisherAccountId = registerText(raw.publisherAccountId, 100);
  if (!allowedGitHubAccounts.includes(publisherAccountId)) throw invalid();
  const repository = registerText(raw.repository, 300);
  if (!/^[a-z0-9][a-z0-9_.-]*\/[a-z0-9_.-]+$/i.test(repository)) throw invalid();
  const disclosures = raw.disclosures;
  if (!Array.isArray(disclosures) || disclosures.length > 50) throw invalid();
  const policy = raw.resourcePolicy;
  if (!isRecord(policy) || Object.keys(policy).some(key => !['maxWorks', 'windowHours'].includes(key))) throw invalid();
  return {
    protocol: 'optracall-work/v2',
    action: 'register',
    workId: registerText(raw.workId, 100),
    revision: positive(raw.revision),
    projectId: registerText(raw.projectId, 100),
    taskId: registerText(raw.taskId, 100),
    repository,
    publisherAccountId,
    allowedGitHubAccounts,
    goal: registerText(raw.goal, 4000),
    scope: registerText(raw.scope, 4000),
    forbidden: registerText(raw.forbidden, 4000),
    criteria: registerText(raw.criteria, 4000),
    disclosures: disclosures.map(registerDisclosure),
    validFrom: registerDate(raw.validFrom),
    validUntil: registerDate(raw.validUntil),
    resourcePolicy: { maxWorks: positive(policy.maxWorks), windowHours: positive(policy.windowHours) },
  };
}
