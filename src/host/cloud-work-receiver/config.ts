import { ExternalWorkError } from '../external-work-types.ts';
import type { CloudWorkReceiverConfig } from './types.ts';

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export const MAX_RECEIVER_CONFIG_BYTES = 64 * 1024;
/** Trusted installation configuration, never an executor comment or Agent argument.
 * The serialized form contains no tokens and no self-referential commit file. */
export function parseCloudReceiverConfiguration(value: unknown): CloudWorkReceiverConfig {
  const fail = (): never => { throw new ExternalWorkError('cloud_receiver_config_invalid', 400); };
  if (!record(value) || Object.keys(value).some(key => !['repository', 'repositoryId', 'workflowPath', 'reviewedCodeSha', 'trustedWriterIds', 'trustedAppIds', 'genesisCommit', 'stateRef', 'leaseMinutes', 'maxCasAttempts'].includes(key))) return fail();
  const text = (input: unknown, max: number): string => typeof input === 'string' && input.length > 0 && input.length <= max && input === input.trim() && !/[\u0000-\u001f\u007f]/.test(input) ? input : fail();
  const id = (input: unknown): string => { const id = text(input, 100); return /^[1-9]\d*$/.test(id) ? id : fail(); };
  const sha = (input: unknown): string => { const sha = text(input, 40); return /^[a-f0-9]{40}$/.test(sha) ? sha : fail(); };
  const ids = (input: unknown, optional = false): string[] => {
    if (optional && input === undefined) return [];
    if (!Array.isArray(input) || input.length > 50 || !optional && input.length === 0) return fail();
    const result = input.map(id); return new Set(result).size === result.length ? result : fail();
  };
  const repository = text(value.repository, 300), workflowPath = text(value.workflowPath, 300);
  if (!/^[a-z0-9][a-z0-9_.-]*\/[a-z0-9_.-]+$/i.test(repository) || !/^\.github\/workflows\/[a-z0-9_.-]+\.ya?ml$/i.test(workflowPath)) return fail();
  const stateRef = value.stateRef === undefined ? 'refs/heads/optracall-work-state' : text(value.stateRef, 220);
  if (!/^refs\/heads\/[a-z0-9_.\/-]+$/i.test(stateRef) || stateRef.split('/').some(part => !part || part === '.' || part === '..')) return fail();
  const leaseMinutes = value.leaseMinutes === undefined ? 30 : value.leaseMinutes;
  const maxCasAttempts = value.maxCasAttempts === undefined ? 8 : value.maxCasAttempts;
  if (typeof leaseMinutes !== 'number' || !Number.isFinite(leaseMinutes) || leaseMinutes <= 0
    || !Number.isSafeInteger(maxCasAttempts) || Number(maxCasAttempts) < 1 || Number(maxCasAttempts) > 100) return fail();
  return { repository: repository.toLowerCase(), repositoryId: id(value.repositoryId), workflowPath, reviewedCodeSha: sha(value.reviewedCodeSha),
    genesisCommit: sha(value.genesisCommit), stateRef, trustedWriterIds: ids(value.trustedWriterIds), trustedAppIds: ids(value.trustedAppIds, true), leaseMinutes, maxCasAttempts: Number(maxCasAttempts) };
}

export function parseCloudReceiverConfigurationJson(text: string): CloudWorkReceiverConfig {
  if (Buffer.byteLength(text, 'utf8') > MAX_RECEIVER_CONFIG_BYTES) throw new ExternalWorkError('cloud_receiver_config_invalid', 400);
  try { return parseCloudReceiverConfiguration(JSON.parse(text)); }
  catch { throw new ExternalWorkError('cloud_receiver_config_invalid', 400); }
}
