import { createPrivateKey, createSign } from 'node:crypto';
import type { CloudWorkReceiverConfig } from './types.ts';

/** Optional dedicated writer for repositories whose rules allow a specific
 * installed App. No key/token is returned to comments, logs or the product. */
export async function createReceiverAppToken(options: { appId: string; installationId: string; privateKey: string; config: CloudWorkReceiverConfig; fetchImpl?: typeof fetch; now?: () => number }): Promise<{ token: string; writerId: string }> {
  const invalid = (): never => { throw new Error('cloud_receiver_app_auth_invalid'); };
  const positive = (value: string) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
  if (!positive(options.appId) || !positive(options.installationId) || !options.config.repositoryId || !positive(options.config.repositoryId) || !options.config.trustedAppIds?.includes(options.appId) || !options.privateKey || options.privateKey.length > 32768) return invalid();
  const key = createPrivateKey(options.privateKey);
  if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return invalid();
  const now = Math.floor((options.now?.() ?? Date.now()) / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iat: now - 60, exp: now + 540, iss: options.appId })}`;
  const signer = createSign('RSA-SHA256'); signer.update(unsigned); signer.end();
  const jwt = `${unsigned}.${signer.sign(key).toString('base64url')}`;
  const request = async (path: string, token: string, body?: unknown): Promise<Record<string, any>> => {
    const response = await (options.fetchImpl ?? fetch)(`https://api.github.com${path}`, { method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(30000), headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'OptraCall', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (!response.ok) { await response.body?.cancel(); return invalid(); }
    const reader = response.body?.getReader(), parts: Uint8Array[] = []; let size = 0;
    while (reader) {
      const part = await reader.read(); if (part.done) break;
      size += part.value.byteLength;
      if (size > 65536) { await reader.cancel(); return invalid(); }
      parts.push(part.value);
    }
    const value = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
    return value;
  };
  const app = await request('/app', jwt);
  if (String(app.id) !== options.appId || typeof app.slug !== 'string' || !/^[a-z0-9-]+$/.test(app.slug)) return invalid();
  const installation = await request(`/app/installations/${options.installationId}`, jwt);
  if (String(installation.app_id) !== options.appId || installation.suspended_at != null) return invalid();
  const token = await request(`/app/installations/${options.installationId}/access_tokens`, jwt, { repository_ids: [Number(options.config.repositoryId)], permissions: { contents: 'write', issues: 'write', actions: 'read' } });
  if (typeof token.token !== 'string' || !token.token || !Number.isFinite(Date.parse(token.expires_at)) || Date.parse(token.expires_at) <= now * 1000 + 60000 || token.permissions?.contents !== 'write' || token.permissions?.issues !== 'write' || token.permissions?.actions !== 'read') return invalid();
  // General REST endpoints do not accept App JWT authentication. Resolve the
  // public bot identity with the newly scoped installation token instead.
  const bot = await request(`/users/${encodeURIComponent(`${app.slug}[bot]`)}`, token.token);
  if (bot.type !== 'Bot' || !options.config.trustedWriterIds.includes(String(bot.id))) return invalid();
  return { token: token.token, writerId: String(bot.id) };
}
