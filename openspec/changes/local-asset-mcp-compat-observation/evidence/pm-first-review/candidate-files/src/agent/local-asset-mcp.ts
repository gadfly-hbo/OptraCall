// Issue #155 v0.5 · E01/E02 内部本地资产 MCP 最小传输（local-asset-mcp-design-2026-11-30）。
//
// 产品自有的 Pi↔SDK MCP transport 适配器与 worker 内本地 MCP server/client 桥。
// 只使用官方公开接口：@earendil-works/pi-mcp 的 McpClient（经 src/agent/sdk.ts 单一
// 导入面）与 @modelcontextprotocol/sdk 的 McpServer/InMemoryTransport。绝不改动 Pi 的
// 全局 MCP extension 工厂，绝不给任何官方实例/方法/原型赋值覆写（R2-06）。
//
// 适配器只做监听器注册/退订、消息转发和幂等关闭；send 前若 Pi signal 已 abort 则不派发。
// `_meta` 只携带调用绑定（requestId/sessionId/toolCallId/feature/action），不是授权证明：
// handler 仅把它转交原 requestHostTool，Host project-runtime 继续独立复核 owner/current
// run/profile/取消/返回前资格。
//
// E02 只读面：semantic_context（find/read/trace/graph）、studio_assets（仅
// catalog/read/read-source，写与 reason/pack-read 留原直连路径）、sap_method_source
// （仅原六个只读 action）、task_skill（固定 Skill 包内 SKILL.md/references 只读，
// 脚本读作字面文本、绝不执行；加载与执行仍由原 Pi 机制承担）。工具按 Host 已注入
// 能力选择性注册；未注册的工具不可调用，服务端对越权 action 直接拒绝且零 Host IO。
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { McpClient, type McpTransport } from './sdk.ts';

export type SemanticContextArgs = Record<string, unknown>;
export type SemanticContextMeta = { feature: string; action: string; toolCallId: string; requestId: string; sessionId: string };
export type SemanticContextResult = { content: { type: 'text'; text: string }[]; details: unknown };
export type SemanticContextInvoker = (
  input: { feature: string; action: string; input: Record<string, unknown>; toolCallId: string; requestId: string; sessionId: string },
  signal: AbortSignal,
) => Promise<SemanticContextResult>;
export type LocalAssetToolName = 'semantic_context' | 'studio_assets' | 'sap_method_source' | 'task_skill';
export type TaskSkillReadInput = { file?: string; offset?: number; limit?: number };
/** Worker-local read-only reader for the pinned Skill package; never touches the Host IPC path. */
export type TaskSkillReadHandler = (input: TaskSkillReadInput, signal: AbortSignal, toolCallId: string) => Promise<SemanticContextResult>;

/** The MCP studio surface is exactly these original read actions; writes and reason/pack-read stay on their original paths. */
export const STUDIO_MCP_READ_ACTIONS = ['catalog', 'read', 'read-source'] as const;
/** The original read-only sap-method-source actions; the tool has no write action and none is added. */
export const SAP_MCP_READ_ACTIONS = ['catalog', 'read-session', 'find-memory', 'read-memory', 'find-methods', 'read-method'] as const;

export interface LocalAssetMcpBridge {
  /** Issue a real MCP `tools/call` for one registered read tool; resolves with the original Host/handler result. */
  callTool(tool: LocalAssetToolName, args: SemanticContextArgs, meta: SemanticContextMeta, signal: AbortSignal, errorCode: string): Promise<SemanticContextResult>;
  /** Compatibility wrapper for the original E01 semantic path. */
  callSemanticContext(args: SemanticContextArgs, meta: SemanticContextMeta, signal: AbortSignal, errorCode: string): Promise<SemanticContextResult>;
  /** Real `tools/list` round-trip; used to prove the protocol path is live. */
  listTools(): Promise<{ name: string }[]>;
  close(): Promise<void>;
  readonly closed: boolean;
  readonly stats: { clientCalls: number; serverHandlerCalls: number; failedCalls: number; cancelledCalls: number };
}

type PiJsonRpcMessage = Parameters<McpTransport['send']>[0];

/**
 * Adapt one official SDK `Transport` end (an InMemoryTransport) to the official Pi
 * `McpTransport` interface. Interface adaptation only: it registers/unregisters
 * listeners, forwards messages both ways, and closes idempotently. It never assigns
 * over an official method or prototype; the SDK transport's `onmessage/onerror/onclose`
 * are the documented callback properties the SDK itself expects a consumer to install.
 */
export function createPiTransportBridge(sdkTransport: Transport): McpTransport {
  const messageListeners = new Set<(message: PiJsonRpcMessage) => void>();
  const errorListeners = new Set<(error: Error) => void>();
  const closeListeners = new Set<() => void>();
  let closed = false;
  let closeEmitted = false;

  sdkTransport.onmessage = (message: JSONRPCMessage) => {
    for (const listener of [...messageListeners]) listener(message as unknown as PiJsonRpcMessage);
  };
  sdkTransport.onerror = (error: Error) => {
    for (const listener of [...errorListeners]) listener(error);
  };
  sdkTransport.onclose = () => {
    closed = true;
    if (closeEmitted) return;
    closeEmitted = true;
    for (const listener of [...closeListeners]) listener();
  };

  return {
    async start() { await sdkTransport.start(); },
    async send(message: PiJsonRpcMessage, options?: { signal?: AbortSignal }) {
      // An aborted Pi signal means the sender no longer waits for a reply; do not dispatch.
      if (options?.signal?.aborted) return;
      await sdkTransport.send(message as unknown as JSONRPCMessage);
    },
    async close() {
      if (closed) return;
      closed = true;
      await sdkTransport.close();
    },
    onMessage(listener: (message: PiJsonRpcMessage) => void) { messageListeners.add(listener); return () => { messageListeners.delete(listener); }; },
    onError(listener: (error: Error) => void) { errorListeners.add(listener); return () => { errorListeners.delete(listener); }; },
    onClose(listener: () => void) { closeListeners.add(listener); return () => { closeListeners.delete(listener); }; },
  };
}

const SEMANTIC_CONTEXT_TOOL: LocalAssetToolName = 'semantic_context';
const STUDIO_ASSETS_TOOL: LocalAssetToolName = 'studio_assets';
const SAP_METHOD_SOURCE_TOOL: LocalAssetToolName = 'sap_method_source';
const TASK_SKILL_TOOL: LocalAssetToolName = 'task_skill';

const str = (value: unknown) => (typeof value === 'string' ? value : '');
const binding = (extra: { _meta?: Record<string, unknown> } | undefined) => (extra?._meta ?? {}) as Record<string, unknown>;
const rawInput = (rawArgs: unknown) => (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) ? rawArgs : {}) as Record<string, unknown>;
const typedError = (code: string) => { const error = new Error(code) as Error & { code: string }; error.code = code; return error; };
const errorResult = (error: unknown) => {
  const code = (error as { code?: unknown })?.code;
  const message = error instanceof Error ? error.message : String(error);
  const details = (error as { details?: unknown })?.details;
  const diagnosticId = (error as { diagnosticId?: unknown })?.diagnosticId;
  return {
    content: [{ type: 'text' as const, text: message }],
    isError: true,
    structuredContent: { error: { ...(typeof code === 'string' ? { code } : {}), message, ...(details !== undefined ? { details } : {}), ...(typeof diagnosticId === 'string' ? { diagnosticId } : {}) } },
  };
};
const successResult = (result: SemanticContextResult | undefined) => ({
  content: Array.isArray(result?.content) ? result.content : [],
  structuredContent: { details: result?.details },
});

/**
 * Create the worker-local MCP server/client pair over an InMemoryTransport, register the
 * capability-selected read-only tools, and connect the official Pi McpClient through the
 * adapter. Host-backed handlers are thin pass-throughs: they read the call binding from
 * `extra._meta`, the cancellation from `extra.signal`, and forward to the original
 * `requestHostTool` (injected as `invoke`). Authorization stays entirely in the Host; the
 * server-side action allowlists are read-only defense in depth, never a grant. The
 * task_skill handler stays worker-local: it reads the pinned package read-only and never
 * executes anything; Skill loading/execution remains with the original Pi mechanism.
 */
export async function createLocalAssetMcpBridge(options: {
  invoke: SemanticContextInvoker;
  semanticContext?: boolean;
  semanticActions?: readonly string[];
  studioAssets?: boolean;
  sapMethodSource?: boolean;
  taskSkill?: TaskSkillReadHandler;
  clientName?: string;
  clientVersion?: string;
}): Promise<LocalAssetMcpBridge> {
  const invoke = options.invoke;
  const stats = { clientCalls: 0, serverHandlerCalls: 0, failedCalls: 0, cancelledCalls: 0 };
  let closed = false;

  const server = new McpServer({ name: 'optracall-local-asset', version: '0.2.0' });

  const forwardToHost = async (rawArgs: unknown, extra: { _meta?: Record<string, unknown>; signal: AbortSignal }, allowed?: readonly string[], refusalCode?: string) => {
    stats.serverHandlerCalls += 1;
    const bound = binding(extra);
    const args = rawInput(rawArgs);
    // `action` is the call binding carried in _meta; strip it so the Host input matches the
    // original requestHostTool contract (input excludes the action key).
    const { action: _actionKey, ...input } = args;
    const action = str(bound.action);
    if (allowed && !(allowed as readonly string[]).includes(action)) return errorResult(typedError(refusalCode ?? 'invalid_action'));
    try {
      const result = await invoke(
        { feature: str(bound.feature), action, input, toolCallId: str(bound.toolCallId), requestId: str(bound.requestId), sessionId: str(bound.sessionId) },
        extra.signal,
      );
      return successResult(result);
    } catch (error) {
      return errorResult(error);
    }
  };

  // Public registrar only; the handler wraps nothing official. `_meta` is untrusted input.
  if (options.semanticContext !== false) {
    server.registerTool(SEMANTIC_CONTEXT_TOOL, {
      title: SEMANTIC_CONTEXT_TOOL,
      description: '内部只读语义资产查询：action=find/read/trace/graph 沿原参数；调用绑定经 _meta 由产品注入，Host 独立复核资格。',
      inputSchema: z.looseObject({ action: z.string().optional() }),
      annotations: { readOnlyHint: true },
    }, (rawArgs, extra) => forwardToHost(rawArgs, extra, options.semanticActions, 'invalid_semantic_context_action'));
  }
  if (options.studioAssets) {
    server.registerTool(STUDIO_ASSETS_TOOL, {
      title: STUDIO_ASSETS_TOOL,
      description: '内部只读体系资产面：仅 action=catalog/read/read-source 沿原参数；写、发布、reason/pack-read 等其余 action 一律拒绝并留在各自原路径。Host 独立复核资格。',
      inputSchema: z.looseObject({ action: z.string().optional() }),
      annotations: { readOnlyHint: true },
    }, (rawArgs, extra) => forwardToHost(rawArgs, extra, STUDIO_MCP_READ_ACTIONS, 'invalid_studio_action'));
  }
  if (options.sapMethodSource) {
    server.registerTool(SAP_METHOD_SOURCE_TOOL, {
      title: SAP_METHOD_SOURCE_TOOL,
      description: '内部只读 SAP 提炼来源面：仅 action=catalog/read-session/find-memory/read-memory/find-methods/read-method 沿原参数；其余 action 拒绝。Host 独立复核资格。',
      inputSchema: z.looseObject({ action: z.string().optional() }),
      annotations: { readOnlyHint: true },
    }, (rawArgs, extra) => forwardToHost(rawArgs, extra, SAP_MCP_READ_ACTIONS, 'invalid_sap_method_source_action'));
  }
  if (options.taskSkill) {
    const readSkill = options.taskSkill;
    server.registerTool(TASK_SKILL_TOOL, {
      title: TASK_SKILL_TOOL,
      description: '内部只读固定 Skill 包：SKILL.md 与同包 references/说明/模板，沿用原 file/offset/limit 参数与包内防逃逸；脚本读作字面文本、绝不执行。',
      inputSchema: z.looseObject({ file: z.string().optional(), offset: z.number().int().optional(), limit: z.number().int().optional() }),
      annotations: { readOnlyHint: true },
    }, async (rawArgs, extra) => {
      stats.serverHandlerCalls += 1;
      const bound = binding(extra);
      const args = rawInput(rawArgs);
      try {
        const result = await readSkill(
          {
            ...(typeof args.file === 'string' ? { file: args.file } : {}),
            ...(typeof args.offset === 'number' ? { offset: args.offset } : {}),
            ...(typeof args.limit === 'number' ? { limit: args.limit } : {}),
          },
          extra.signal,
          str(bound.toolCallId),
        );
        return successResult(result);
      } catch (error) {
        return errorResult(error);
      }
    });
  }

  const [clientSdkTransport, serverSdkTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSdkTransport);
  const client = new McpClient({ name: options.clientName ?? 'optracall-local-asset', version: options.clientVersion ?? '0.1.0' });
  await client.connect(createPiTransportBridge(clientSdkTransport));

  type CallResult = { content?: { type: 'text'; text: string }[]; isError?: boolean; structuredContent?: { details?: unknown; error?: { code?: string; message?: string; details?: unknown; diagnosticId?: string } } };

  const callTool = async (tool: LocalAssetToolName, args: SemanticContextArgs, bound: SemanticContextMeta, signal: AbortSignal, errorCode: string): Promise<SemanticContextResult> => {
    if (closed) { stats.failedCalls += 1; throw new Error(errorCode); }
    if (signal.aborted) { stats.cancelledCalls += 1; signal.throwIfAborted(); }
    let result: CallResult;
    try {
      result = await client.request('tools/call', { name: tool, arguments: args, _meta: bound }, { signal }) as CallResult;
    } catch (error) {
      const name = (error as Error)?.name;
      if (signal.aborted || name === 'AbortError') { stats.cancelledCalls += 1; throw new Error(errorCode); }
      stats.failedCalls += 1;
      if (closed || name === 'McpConnectionClosedError' || name === 'McpTimeoutError') throw new Error(errorCode);
      throw error;
    }
    stats.clientCalls += 1;
    const fault = result?.structuredContent?.error;
    if (result?.isError || fault) {
      stats.failedCalls += 1;
      const error = new Error(fault?.message ?? errorCode) as Error & { code?: string; details?: unknown; diagnosticId?: string };
      error.code = typeof fault?.code === 'string' ? fault.code : errorCode;
      if (fault?.details !== undefined) error.details = fault.details;
      if (typeof fault?.diagnosticId === 'string') error.diagnosticId = fault.diagnosticId;
      throw error;
    }
    return { content: Array.isArray(result?.content) ? result.content : [], details: result?.structuredContent?.details };
  };

  return {
    callTool,
    callSemanticContext: (args, bound, signal, errorCode) => callTool(SEMANTIC_CONTEXT_TOOL, args, bound, signal, errorCode),
    async listTools() {
      const tools = await client.listTools();
      return tools.map(tool => ({ name: tool.name }));
    },
    async close() {
      if (closed) return;
      closed = true;
      try { await client.close(); } catch { /* the client already tore down its transport */ }
      try { await server.close(); } catch { /* the server transport is already closed */ }
    },
    get closed() { return closed; },
    get stats() { return { ...stats }; },
  };
}
