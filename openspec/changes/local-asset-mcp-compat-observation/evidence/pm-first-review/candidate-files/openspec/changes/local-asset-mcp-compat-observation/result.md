# Issue #168 实施与验证记录

- 工单：Refs #168（总单 Refs #165，一期冻结规格 `openspec/changes/agent-brain-external-collaboration/v0.5/spec.md`）
- 执行 Agent：Antigravity (devbox)
- 独立分支：`work/antigravity/issue-168-local-asset-mcp`
- 基线完整 SHA：`52024598549d400f12a2d693ab17897dd76f7edb`（`origin/main`）
- 环境与固定官方依赖：Linux Ubuntu 24.04 · Node `v25.9.0` · npm `11.12.1` · `@earendil-works/pi-coding-agent@1.4.0` · `@modelcontextprotocol/sdk@1.32.2`（原包未修改、未升级、未覆写实例/原型）
- 规范版本：`docs/engineering-workflow.md` v1.18、`docs/agent-session-integration.md`（Interface v3）

## 1. 参数兼容诊断（Task 1）

通过只读核对 Pi 1.4.0 内置模型目录、工具序列化与校验路径，固定以下可复现事实：

1. **注册 schema 差异**：
   - `read_semantic_context` 使用 `legacyReadSemanticContextParameters` / `readSemanticContextParameters` / `semanticGraphParameters`，根级均为 `Type.Union([...])`（JSON Schema 根键仅 `["anyOf"]`，无根级 `type: "object"`、`properties`、`required`）。
   - 同组其余本地资产 MCP 工具（`studio_assets`、`sap_method_source`、`read_task_skill`）均为根级 `Type.Object`。
2. **模型/Provider/API 路径**：
   - Pi 1.4.0 内置 `zai/glm-5.3-flash` 为 `api: "openai-completions"`，`compat.supportsStrictMode: true`、`compat.zaiToolStream: true`。
   - `pi-ai` 在 `makeStrictJsonSchema` 遇到对象联合时抛出 `UnsupportedStrictJsonSchemaError: object and array unions are unsupported`，自动回落 `strict: false`，并以 `getJsonSchemaToolParameters(tool, false)` 原样输出 `{ anyOf: [...] }`。
   - `src/agent/project-session.ts` 的 `before_provider_request` 此前仅在 `ctx.model?.api === 'anthropic-messages'` 调用 `semanticContextAnthropicPayload` 补全根级 `type: "object"` 与 `properties`，遗漏了 `openai-completions` 与 `openai-responses`。
3. **codemode 声明对比**：
   - `@earendil-works/pi-codemode/declarations` 的 `renderToolSample` 会将 `anyOf` 展开为完整 TypeScript 联合声明，因此在 `codemode` 中模型可直接看到 `{ action: "find", ... } | { action: "read" | "trace", target: ... }`。
4. **空 `{}` 失败阶段**：
   - `read_semantic_context({})` 在 Pi `validateToolArguments` 阶段即被拒绝（`Validation failed for tool "read_semantic_context"`），未进入 `execute()`，本地 MCP 桥 `clientCalls = 0`、`serverHandlerCalls = 0`。
5. **未证边界**：
   - 本次无真实模型授权且未获得原 Mac 私有 JSONL，`GLM-5.3-Flash[zai]` 真实线上调用是否仅由该 wire 缺口导致保持 **`NOT_RUN`**，不以合成模型通过代替真实模型验收。

## 2. 修前 RED 反例（基线 `52024598549d400f12a2d693ab17897dd76f7edb`）

在修改产品代码前运行 `node --test tests/local-asset-mcp-compat-observation.test.ts`（3 FAIL）：
1. `openai-completions` 广告 `read_semantic_context` 缺少根级 `type: 'object'`（`actual: undefined, expected: 'object'`）。
2. `LocalAssetMcpBridge` 缺少 `failedCalls` / `cancelledCalls` 分离计数（`actual: undefined, expected: 1`）。
3. Host `GET /api/external-dispatch/settings` 返回的 `localMcp` 缺少 `lifecycle`（`actual: undefined, expected: 'live'`），且重启后内存丢失。

## 3. 实施变更范围

- `src/agent/semantic-context-wire.ts`：保留原 `semanticContextAnthropicPayload` 向后兼容；新增 `semanticContextProviderPayload`，为非 strict 的 `openai-completions` / `openai-responses`（及 codex/azure responses）做 wire-only 根级 `type: "object"`、`properties`、`required`、`additionalProperties: false` 与字符串字面量联合 `enum` 扁平化投影；注册的 TypeBox `Type.Union` 原对象不可变，不猜默认 `action`/`target`/`latest`，不触碰 `strict: true`。
- `src/agent/local-asset-mcp.ts`：`LocalAssetMcpBridge.stats` 增加 `failedCalls` 与 `cancelledCalls`，严格区分已完成往返、失败响应/连接异常与信号取消。
- `src/agent/project-session.ts`：
  - `before_provider_request` 改用 `semanticContextProviderPayload(ctx.model?.api, event.payload, tool.parameters)`。
  - 通过官方 `tool_call` / `tool_result` / `message_end` 钩子分别记录 `validationFailures`（按 `toolCallId` 去重，且不计入 `clientCalls`/`serverHandlerCalls`）与 `directCalls` / `codemodeCalls`。
  - 在运行 settle 时将脱敏 `optracall.local-asset-mcp` 记录追加到原任务 native JSONL（仅工具名、时间戳、身份与计数，零正文/路径/凭据）。
- `src/host/local-asset-mcp-observation.ts` & `src/host/server.ts`：
  - 新增纯只读重建器 `findLatestLocalAssetMcpObservation`（复用 `readNativeSessionSnapshot` 与读预算，零模型/GitHub/worker 副作用）。
  - `resolveLocalAssetMcpObservation()` 结合 `projectSessions.read(ref).live` 实时判定 `lifecycle`（`live` / `closed` / `historical`），标注 `source`（`live-session` / `native-history`），任务删除时自动失效缓存并重建。
- `src/host/ui/external-dispatch-client.ts`、`src/host/ui/ExternalDispatchSettings.tsx`、`src/host/ui/ExternalAssetAccessPanel.tsx`：
  - 设置第三卡如实区分当前活会话 / 已关闭历史 / 重启原生历史 / 启动失败 / 尚无记录，展示分离计数与来源，提供只读「刷新状态」按钮（零 POST/外呼）；资产面板按当前 `(projectId, taskId)` 隔离显示。

## 4. 逐项验收矩阵与验证结果

| 验收项 | 预期 | 证据 | 结论 |
| --- | --- | --- | --- |
| T1 广告 schema 与非 strict wire 投影 | `openai-completions` / `openai-responses` 暴露根级 `type: "object"`、`properties`、`required`、`additionalProperties: false`；不改注册 TypeBox schema、不触碰 `strict: true`、不注入未授权分支 | `tests/local-asset-mcp-compat-observation.test.ts` (`#168 T1 wire unit`)、`tests/local-asset-mcp-runtime.test.ts` (`#168 T1/T2/T3`)、`tests/semantic-context-runtime.test.ts` (`L1 wire`) | 通过（合成确定性验证） |
| T2 空 `{}` 失败阶段与直调/codemode 读取 | `{}` 在 Pi `validateToolArguments` 拒绝且零 MCP 调用；模型按错误反馈修正后，直接调用与 `codemode` 均经本地 MCP 读到准确正文 | `tests/local-asset-mcp-runtime.test.ts` (`#168 T1/T2/T3`)、`tests/local-asset-mcp-host.test.ts` | 通过 |
| 真实模型 GLM-5.3-Flash[zai] 线上验证 | 无真实模型授权与原 Mac 私有 JSONL 时保留 `NOT_RUN`，不以合成模型冒充 | 无真实模型调用（本单未授权） | **NOT_RUN** |
| T3 计数分离与调用方式追溯 | `clientCalls` / `serverHandlerCalls` / `failedCalls` / `cancelledCalls` / `validationFailures` / `directCalls` / `codemodeCalls` 分别计数；校验失败不伪造成 server 调用 | `tests/local-asset-mcp-compat-observation.test.ts` (`#168 T3`)、`tests/local-asset-mcp-runtime.test.ts` (`#168 T1/T2/T3`) | 通过 |
| T4/T5 重启/关闭/零调用/跨任务/脱敏与 UI 显示 | 会话关闭呈 `closed`、Host 重启自 native JSONL 只读重建呈 `historical`（`native-history`）、零调用可区分、跨任务隔离、无密钥/正文留存；设置第三卡只读刷新零 POST | `tests/local-asset-mcp-compat-observation.test.ts` (`#168 T4/T5`)、`tests/external-settings-v2-ui.test.ts` (`I168 settings ③`) | 通过（工程/组件验收；PR 前真实产品截图待 PM/用户确认） |
| 原资产/权限/官方包/统一会话回归 | 原目录/版本/hash/Skill/Studio/SAP/撤权/分页回归有效；官方 Pi 1.4.0 & MCP SDK 1.32.2 未改；`check:agent-sessions` 通过且未扩白名单 | 下述命令汇总 | 通过 |

### 实际运行命令与退出结果

- `npm run check:agent-sessions` → exit `0`（PASS）
- `npm run build` (`tsc --noEmit && node scripts/frontend.mjs build && node scripts/stamp-build.mjs`) → exit `0`（PASS）
- `npm audit --audit-level=high` → exit `0`（0 high/critical）
- `node --test tests/local-asset-mcp-compat-observation.test.ts tests/local-asset-mcp-runtime.test.ts` → exit `0`（14 PASS / 0 FAIL / 1 条件 SKIP）
- `node --test tests/external-settings-v2-ui.test.ts tests/local-asset-mcp.test.ts tests/local-asset-mcp-host.test.ts` → exit `0`（27 PASS / 0 FAIL / 0 SKIP）
- `node --test tests/semantic-context-runtime.test.ts` → exit `0`（28 PASS / 0 FAIL / 0 SKIP）
- `node --test tests/external-work-panel-v2-ui.test.ts tests/agent-sessions.test.ts` → exit `0`（57 PASS / 0 FAIL / 0 SKIP）
- `node --test tests/external-dispatch-v2-ui.test.ts` → exit `0`（14 PASS / 0 FAIL / 0 SKIP）
- 未全量跑 `npm run test`（其余无关模块留待 PM 集成复核与全量 Check）；`tests/local-asset-mcp-graph-host.test.ts` 中 2 项需独立 S3/S2 Python 环境保持 `NOT_RUN`。

## 5. 四点产品原则与回退说明

- **四点产品原则**：Host 仅负责只读重建、生命周期判定与权限边界；Agent 沿原 Pi 自主选择直调/`codemode` 并按清晰错误自纠；全部复用官方 Pi 1.4.0 钩子与 MCP SDK 1.32.2，无官方包修改；未新增用户必填或逐条审批。
- **回退方式**：本变更向后兼容旧 native JSONL（无 `optracall.local-asset-mcp` 时 `localMcp` 返回 `null`），不改写旧文件；如需回退，直接回退本分支提交即可，新增 native custom entry 不破坏旧代码读取。
- **未执行项（保留 `NOT_RUN`）**：
  - 真实 `GLM-5.3-Flash[zai]` 线上模型验证（缺真实模型调用授权与原 Mac 私有 JSONL）。
  - `tests/local-asset-mcp-graph-host.test.ts` 中需独立 S3/S2 Python 环境的 2 项及 macOS 专有受管执行 1 项条件 `SKIP`。
  - PR 前真实产品截图用户确认（交回 PM 后按流程组织，本轮暂不开 PR、不合并）。
