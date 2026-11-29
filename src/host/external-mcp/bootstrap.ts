import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createExternalMcpServer } from './server.ts';
import type { ExternalMcpServerEntry } from './server.ts';
import { createExternalMcpOAuth } from './oauth.ts';
import type { ExternalMcpClientRegistration } from './types.ts';
import { createAssetIntersection } from './intersection.ts';
import { registerAssetTools } from './asset-tools.ts';
import { registerWorkTools } from './work-tools.ts';
import { registerDeliveryTools } from './delivery-tools.ts';
import { createOriginalAssetReader, externalMcpCallScope } from './original-asset-reader.ts';
import type { OriginalAssetReaderHost } from './original-asset-reader.ts';
import type { ExternalWorkStore } from '../external-work-store.ts';

/**
 * R-W2（Issue #155 返工）：受保护远端 MCP/OAuth 的产品启动装配（bootstrap）。
 *
 * createHost 在配置了 `options.externalMcp` 时调用本模块（R01「createExternalMcpServer
 * 只有定义无生产装配」缺口）：台账 store、真实 OriginalAssetReader、交集裁定与
 * asset/work/delivery 工具面经 registerTools 注册进 createExternalMcpServer；每个工具
 * 调用外层注入服务端核验主体（ALS），reader 只认这一身份。OAuth 预注册客户端与签名密钥
 * 由受信管理面注入（不进公共配置、不放 secret 到 UI）。传输/发现/授权端点合同见
 * external-mcp/README.md。实际公网/设备部署属 E08，须用户另行授权；本装配保证隔离环境
 * 可启动、可复现闭环。
 */

export interface ExternalMcpHostConfig {
  tls: { key: string | Buffer; cert: string | Buffer };
  signingKey: string;
  managementApprovalToken: string;
  clients: readonly ExternalMcpClientRegistration[];
  port?: number;
  hostname?: string;
  requiredScopes?: readonly string[];
  rateLimit?: { windowMs: number; max: number };
  lease?: { claimMinutes?: number; renewMinutes?: number; maxMinutes?: number };
}

export interface ExternalMcpBootstrap {
  start(): Promise<{ port: number; origin: string }>;
  close(): Promise<void>;
  readonly origin: string | undefined;
  readonly listening: boolean;
  readonly entry: ExternalMcpServerEntry | undefined;
}

/**
 * coordinator retry timer 的关闭入口：createHost 把 externalResume 的 schedule 接经
 * 本注册表，host.close 时 cancelAll 取消全部在途重试（seam P1-R1#4 生命周期缺口）。
 */
export interface ResumeTimerRegistry {
  schedule(delayMs: number, task: () => void): () => void;
  cancelAll(): void;
  active(): number;
}

export function createResumeTimerRegistry(): ResumeTimerRegistry {
  const timers = new Map<number, NodeJS.Timeout>();
  let nextId = 1;
  return {
    schedule(delayMs, task) {
      const id = nextId++;
      const handle = setTimeout(() => { timers.delete(id); task(); }, delayMs);
      handle.unref();
      timers.set(id, handle);
      return () => { const pending = timers.get(id); if (pending !== undefined) { clearTimeout(pending); timers.delete(id); } };
    },
    cancelAll() {
      for (const handle of timers.values()) clearTimeout(handle);
      timers.clear();
    },
    active() { return timers.size; },
  };
}

/** 把 McpServer 的每个工具 handler 包进服务端核验主体的 AsyncLocalStorage 上下文。 */
export function wrapMcpServerWithCallScope(server: McpServer): void {
  const register = server.registerTool.bind(server) as unknown as (...args: unknown[]) => unknown;
  (server as unknown as { registerTool: unknown }).registerTool = (...args: unknown[]) => {
    const index = args.length - 1;
    const handler = args[index];
    if (typeof handler !== 'function') return register(...args);
    args[index] = (toolArgs: unknown, extra: unknown) => {
      const authInfo = (extra as { authInfo?: { clientId?: string; scopes?: string[] } } | undefined)?.authInfo;
      return externalMcpCallScope.run({ principal: authInfo?.clientId ?? null, scopes: authInfo?.scopes ?? [] }, () => (handler as (a: unknown, e: unknown) => unknown)(toolArgs, extra));
    };
    return register(...args);
  };
}

export function createExternalMcpBootstrap(options: { config: ExternalMcpHostConfig; store: ExternalWorkStore; dataRoot: string; readerHost: OriginalAssetReaderHost; deliveryCommitted?: import('./delivery-tools.ts').DeliveryToolsOptions['onDeliveryCommitted'] }): ExternalMcpBootstrap {
  const { config, store, dataRoot } = options;
  if (!config.signingKey || !config.managementApprovalToken) throw new Error('external_mcp_bootstrap requires management-plane-injected signingKey and managementApprovalToken');
  const built = createOriginalAssetReader(options.readerHost);
  const intersection = createAssetIntersection({ store, qualify: built.qualify });
  let entry: ExternalMcpServerEntry | undefined;
  const registerTools = (server: McpServer): void => {
    wrapMcpServerWithCallScope(server);
    registerWorkTools(server, { store, lease: config.lease });
    registerAssetTools(server, { intersection, reader: built.reader });
    // R-W3: the commit→InboxEvent→notifyEvent seam reaches the product coordinator
    // through this injected callback (createHost wires externalResume.notifyEvent).
    registerDeliveryTools(server, { store, dataRoot, ...(options.deliveryCommitted ? { onDeliveryCommitted: options.deliveryCommitted } : {}) });
  };
  return {
    async start() {
      if (entry) throw new Error('external_mcp_bootstrap already started');
      entry = createExternalMcpServer({
        tls: config.tls,
        managementApprovalToken: config.managementApprovalToken,
        ...(config.requiredScopes !== undefined ? { requiredScopes: config.requiredScopes } : {}),
        ...(config.rateLimit !== undefined ? { rateLimit: config.rateLimit } : {}),
        registerTools,
        createOauth: origin => createExternalMcpOAuth({
          issuer: origin,
          resource: `${origin}/mcp`,
          clients: config.clients,
          signingKey: config.signingKey,
          managementApprovalToken: config.managementApprovalToken,
        }),
      });
      const { port } = await entry.listen({ ...(config.port !== undefined ? { port: config.port } : {}), hostname: config.hostname ?? '127.0.0.1' });
      return { port, origin: entry.origin };
    },
    async close() { await entry?.close(); },
    get origin() { return entry?.oauth ? entry.origin : undefined; },
    get listening() { return entry !== undefined && entry.oauth !== undefined; },
    get entry() { return entry; },
  };
}
