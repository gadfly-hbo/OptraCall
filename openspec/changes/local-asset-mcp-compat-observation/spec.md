# Issue #168 规格与任务清单：本地资产 MCP 模型参数兼容定位与最近会话观测可靠留存

- 关联工单：Refs #168（总单 Refs #165，一期固定规格 `openspec/changes/agent-brain-external-collaboration/v0.5/spec.md`）
- 规范依据：`docs/engineering-workflow.md` v1.18、`docs/agent-session-integration.md`（Interface v3）
- 固定官方依赖：`@earendil-works/pi-coding-agent@1.4.0`、`@modelcontextprotocol/sdk@1.32.2`（保持原包，不升级、不改包、不覆写实例或原型）
- 允许修改路径：`src/agent/semantic-context-wire.ts`、`src/agent/local-asset-mcp.ts`、`src/agent/project-session.ts`、`src/host/local-asset-mcp-observation.ts`、`src/host/server.ts`、`src/host/ui/external-dispatch-client.ts`、`src/host/ui/ExternalDispatchSettings.tsx`、`src/host/ui/ExternalAssetAccessPanel.tsx` 及对应测试/变更记录。
- UI Demo 适用性说明：沿用已冻结 v0.5 `#setup` 设置第三卡与任务资产只读页骨架，不新增页面、弹窗、必填字段或逐条审批，仅修正状态口径、计数分离与轻量刷新；仍保留 PR 前真实产品截图用户确认门禁。

## 1. 参数兼容诊断边界（R1 收窄说明）

1. **可复现的确定性事实**：
   - `read_semantic_context` 注册参数（`legacyReadSemanticContextParameters` / `readSemanticContextParameters` / `semanticGraphParameters`）均为 `Type.Union([...])`，JSON Schema 根键仅 `{ anyOf: [...] }`（根 `anyOf` 本身是合法 JSON Schema）。其余本地资产 MCP 工具（`studio_assets`、`sap_method_source`、`read_task_skill`）均为根级 `Type.Object`。
   - Pi 1.4.0 内置 `zai/glm-5.3-flash` 使用 `api: "openai-completions"`（`compat.supportsStrictMode: true`）。`makeStrictJsonSchema` 不支持对象联合时回落到 `strict: false`，这是官方 SDK 正常行为，**本身不证明**真实 `GLM-5.3-Flash[zai]` 线上发送空 `{}` 的原因。
   - `src/agent/project-session.ts` 的 `before_provider_request` 此前仅在 `anthropic-messages` 做 wire-only 投影；R1 对非 strict 的 `openai-completions` / `openai-responses` 补充同源 wire-only 投影时，**完整保留原 `anyOf` 分支约束**，确保模型看到的 JSON Schema 与 Pi 注册的 TypeBox 校验接受集合严格一致（缺 `target` 的 `read`/`trace`、混分支、缺 `operation` 的 `graph` 均同时被广告 schema 与 SDK 拒绝）。
   - `pi-codemode` 的 `renderToolSample` 将 `anyOf` 展开为显式 TypeScript 联合声明；模型调用 `read_semantic_context({})` 时在 Pi `validateToolArguments` 阶段即被拒绝，`execute()` 未执行，本地 MCP `clientCalls=0`、`serverHandlerCalls=0`。
2. **未证边界（保留 `NOT_RUN`）**：
   - 无真实模型授权、无原 Mac 私有 JSONL，`GLM-5.3-Flash[zai]` 真实线上表现与空参数归因保持 `NOT_RUN`，不得以合成模型或 strict fallback 宣称已证明或已修好 GLM。
3. **R1 补充约束（对应 PM 首审 F1 / F2 / F3）**：
   - **F1**：wire 投影不得丢弃 `anyOf` 分支契约；用最终 Provider 请求 + 原 SDK 正反例矩阵双向验证。
   - **F2**：参数校验失败防重必须绑定真实 `(sessionId, runId, turnSeq, toolCallId)`，避免跨轮/跨 run 复用调用编号漏记，同时保留单次事件多入口防重。
   - **F3**：有界原生历史扫描优先扫描执行过 run（`task.lastRun`）的任务，且绝不把因文件/字节预算截断的不完整扫描伪装成全局 `null`（`尚无会话记录`）或全局最近：未命中时返回 `lifecycle: 'unknown'` + `scanCoverage`，部分范围命中时附带 `scanCoverage.complete = false`。

## 2. 目标与验收映射

| 标识 | 要求 | 完成标准 |
| --- | --- | --- |
| T1 | 固定广告 schema、模型/API 版本、错误阶段与 codemode 声明；补齐非 strict `openai-completions` / `openai-responses` wire 投影 | 合成 `openai-completions` / `openai-responses` 请求中 `read_semantic_context` 具有根级 `type: "object"`、`properties`、`required`，且不修改注册 TypeBox schema、不扩 `additionalProperties`、不猜默认 `action`/`target`/`latest`、不触碰 `strict: true` |
| T2 | 保留 `find`/`read`/`trace`/`graph` 原能力与精确 target/version/hash、分页、权限/撤权/取消及合法直接/codemode 调用 | 空 `{}` 仍被 Pi `validateToolArguments` 拒绝且零 MCP 调用；模型按错误反馈修正后，直接调用与 `codemode` 调用均经真实本地 MCP 读到准确正文 |
| T3 | 计数分离与调用方式追溯 | `LocalAssetMcpBridge` 与 `project-session` 分别记录 `clientCalls`、`serverHandlerCalls`、`failedCalls`、`cancelledCalls`、`validationFailures`、`directCalls`、`codemodeCalls`；schema 校验失败不计入 `clientCalls`/`serverHandlerCalls` |
| T4 | 最近已证观测复用原 native JSONL 留存/重建与生命周期区分 | 在原任务 native JSONL 追加脱敏 `optracall.local-asset-mcp` 记录（无正文/路径/凭据）；Host 重启后只读重建为 `lifecycle: 'historical'`（`source: 'native-history'`），会话关闭后动态投影为 `lifecycle: 'closed'`，活会话为 `lifecycle: 'live'`；零调用、失败、取消、跨任务与失效缓存均准确表达 |
| T5 | 设置第三卡与资产面板口径准确、无敏感保存、无隐式外派/模型/GitHub 读取 | `ExternalDispatchSettings` 第三卡清晰区分当前活会话/已关闭历史/重启后原生历史/启动失败/尚无记录，展示分离计数并提供只读刷新；`ExternalAssetAccessPanel` 保持按当前任务隔离 |

## 3. 四点产品原则检查

- **Host 管环境**：只读重建与生命周期判定在 Host（`readNativeSessionSnapshot` + `projectSessions.read`），不建立第二资产库或新运行时；保留所有现有 owner/profile/撤权/取消边界。
- **Agent 自主执行**：不强迫直调或禁用 `codemode`，不代 Agent 猜 `action`/`target`/`version`，将清晰校验与 MCP 错误返回给原 Pi 由 Agent 自主修正。
- **优先复用 Pi 已有能力**：复用官方 `before_provider_request`、`tool_call`/`tool_result` 钩子、`appendCustomEntry` 与 `McpClient`/`McpServer`，不修改官方包。
- **减少人的操作**：不新增技术必填项、不新增逐条失败审批，设置页第三卡提供只读刷新查看最新状态。


## PM二审F3收口（从R1候选ec141续接）

保持原T1–T5与已冻结设置骨架，不新增权限/页面/审批。安全快照拒绝、损坏/未完整写入/缺失native均不能计为成功扫描：`scannedSessions`只计可靠读完的会话，`unreadableSessions`是`unscannedSessions`内的未能可靠核查子集；无已证观测返回unknown，已证命中附partial，不宣称全局最近。路径验证提前拒绝也消耗一次文件尝试，默认20次/50MiB不放宽，Abort继续传播，原文件不修补或改写。UI区分未能可靠读取与真实预算耗尽，不泄漏路径/正文。

部分native历史命中不视作重建完成；用户已有“刷新状态”GET在同一预算内重新核查partial范围，文件恢复后无需重启Host即可更新观测。完整历史与活会话仍复用原缓存/生命周期，保留已证原件，不后台轮询或调用模型。
