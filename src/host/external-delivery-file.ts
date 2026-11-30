import { createHash } from 'node:crypto';
import { ExternalWorkError } from './external-work-types.ts';
import type { ExternalDeliveryRef } from './external-work-types.ts';

/** Both native Agent and human preview recheck the bytes that will be served. */
export async function readVerifiedDeliveryFile(entry: NonNullable<ExternalDeliveryRef['storage']>[number], read?: (input: { relativePath: string }) => Promise<Buffer | null>): Promise<Buffer | null> {
  const bytes = read ? await read({ relativePath: entry.relativePath }) : null;
  if (bytes !== null && (bytes.length !== entry.bytes || createHash('sha256').update(bytes).digest('hex') !== entry.sha256)) throw new ExternalWorkError('external_delivery_preserved_bytes_mismatch', 409);
  return bytes;
}
export function deliveryFileText(bytes: Buffer, mediaType?: string): string | null {
  if (bytes.includes(0) || mediaType && !mediaType.startsWith('text/')) return null;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return null; }
}
