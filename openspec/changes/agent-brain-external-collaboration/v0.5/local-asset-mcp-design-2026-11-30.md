# v0.5 内部本地资产 MCP 最小传输设计 · 2026-11-30

依据：冻结 spec §4、AB02–AB05/AB19/AB20、E01/E02、R2-01/R2-06。固定官方 Pi 1.4.0 与 MCP SDK 1.32.2，不升级、不改包、不覆写实例方法或原型。

## 1. 传输选择：worker 内真实 MCP，而非新建 stdio 子进程

评估了现有 `pi.registerMcpServer` stdio 模式。它适合商圈/天气等纯数据配置服务，但 stdio child 只有 stdin/stdout/stderr，没有当前 project-session worker 的 Node IPC；Host 的 `runToken`、current operation、owner 与取消资格也不能安全序列化给 child。为内部资产另造 stdio-child→Host relay 会扩大权限面和生命周期，不是最小切片。

采用以下最小结构：

1. 在**现有 project-session worker** 内创建官方 SDK `McpServer`，只通过公开 `registerTool` 注册内部只读工具。
2. `InMemoryTransport.createLinkedPair()` 一端交 SDK server，另一端经产品自有、极小的 **Pi transport ↔ SDK transport 接口适配器** 交 Pi `McpClient`。这是接口适配，不修改 `createMcpExtension` 全局工厂，不影响任意用户/既有 stdio/HTTP/OAuth MCP。
3. 保留 `read_semantic_context`、`studio_assets` 等现有兼容工具名。其 execute 对获准内部资产调用改为真实 `tools/call`，而不是直接调用 Host port；其他 Case/个人/外部工具保持原路径。
4. Pi client 使用公开 `request('tools/call', { name, arguments, _meta })`，`_meta` 只携带当前 `requestId/sessionId/toolCallId/feature/action`。MCP handler 从 `extra._meta` 和 `extra.signal` 取调用绑定，再调用原 `requestHostTool`。
5. `_meta` 不是授权证明。Host `project-runtime.#personalRequest` 继续独立核对当前 child、当前 running、requestId/sessionId、owner/task、profile、action、取消与返回前资格；模型参数不能指定 owner、根目录或 runToken。
6. client/server 都随现有 worker/runtime dispose 关闭，失败只影响本次内部资产查读；没有第二 Runtime、全局 MCP 服务、第二资产库或公网入口。

## 2. 公开接口与适配边界

- Pi `McpTransport`：`start/send/close/onMessage/onError/onClose`；SDK `Transport`：`start/send/close/onmessage/onerror/onclose`。适配器只做监听器注册/退订、消息转发和关闭幂等；send 前若 Pi signal 已 abort 则不派发。
- Pi `McpClient.request` 负责真实 initialize/tools/list/tools/call；SDK server handler 负责业务调用。JSON-RPC request id 与 Pi run requestId 是不同命名空间，不混用。
- 兼容工具返回值继续经过现有 32KiB/graph 24KiB/IPC 256KiB 限制、`assertCurrent`、`recordSourceDelivery` 和原 native 回执，不新增另一份来源权威。
- 旧远端 `OriginalAssetReader` 要求 principal＋active claim，不能用于内部路径；内部 handler 直接复用 server.ts 已注入的 semantic/graph/Studio/SAP/Skill 原端口。

## 3. 工具面与原权威

| MCP 工具 | 原参数与业务接缝 | 边界 |
| --- | --- | --- |
| `semantic_context` | find/read/trace → `createSemanticContextPort`；graph → `createSemanticContextReadPort`/`SemanticGraphService` | 准确 target/version/hash、分页、来源；无 record 写 |
| `studio_assets` | catalog/read/read-source → `studioRead` analysisOnly port | 不开放 reason/pack-read 之外的兼容目标由 E02 逐项核定；不开放建设/发布写 |
| `sap_method_source` | 原 catalog/find/read method/session 只读 action | 保留已发布方法和准确修订，不新建资产 |
| `task_skill` | 固定启用包的 SKILL.md 与 references/说明/模板 | 复用 packageIdentity、选择顺序、包内防逃逸/分页；脚本只读不执行，执行仍走 Pi |

首切片只贯通普通原 Task 的 semantic find/read＋实际 Host/Pi 调用；E02 再逐项开放 graph/Studio/Skill 并保留正反例。未就绪、目录失败、真实空、版本缺失/撤回/图不可用是不同结果。

## 4. profile 白名单，而非全局 MCP 开关

| profile/资源 | 本期内部 MCP 策略 |
| --- | --- |
| 普通 project-task，unmanaged | 按 Host 已注入 semantic/studio/sap/skill 资格建立对应工具；无资格不注册，不强制查读 |
| managed ordinary | 只允许原 graph-only/明确收窄的 Host read 子集；existing/remote/user MCP 继续禁用 |
| source-reader | 仅原 scoped find/read/trace；不开放任意 Studio/Skill/graph |
| fixed-draft、text-only、独立核算、restricted member pack、subagent | 不创建内部 MCP；保持原封闭/专属只读工具合同 |
| protectedExecution（非明确 ordinary 子集） | 不创建；不放宽现有 ordinary/protected 工具保护 |

实现通过 Host 注入的 capability bit/工厂决定，不把布尔值“启用完整 MCP”传给 worker。旧 remote MCP 与第三方访问保持默认不可用。

## 5. R2-06：删除旧官方实例覆写

`src/host/external-mcp/bootstrap.ts` 当前 `wrapMcpServerWithCallScope` 直接给 `server.registerTool` 赋值，必须整体删除。若旧远端工程回归仍需 ALS，只在产品自有注册 helper 中包装每个 callback，然后调用原始 `server.registerTool`；不得保留任何实例/原型赋值路径。此修复独立于内部 in-memory 设计，并以静态反例＋行为回归证明。

## 6. 生命周期、错误与证据

- bridge 在 worker 创建时初始化，在 runtime dispose 先停止新调用，再 close client/server；关闭/取消后拒绝迟到内容，Host 清理 UNKNOWN 不改成读取成功。
- 目录/读取异常使用 typed code，UI 可定位并重试；真实空结果单独返回，不静默变成“无资料”。基础设施不可用不阻断普通任务其他工具。
- 验证层分别记录：标准 MCP initialize/list/call 协议证据、真实 Host/Pi/合成 Provider 原 Task 工具调用证据、owner/profile/取消/分页正反例、故障恢复与同 worker 生命周期证据。仅构造 server 或工具名存在不算 AB02。

## 7. TDD 最小切片

1. Pi↔SDK transport 适配器：真实 initialize/listTools/callTool、消息/错误/关闭/取消反例。
2. `semantic_context` MCP handler：正文/版本/hash 与来源透传；伪造 `_meta`、跨 owner、旧 run、取消和返回前撤权仍被原 Host 拒绝。
3. 兼容 `read_semantic_context` 实际经过 MCP 的可观察计数；固定工具名/native 回执不变。
4. 正式启动＋合成 Provider 的原 Task 正例，再扩 graph/Studio/Skill 白名单与故障恢复；同时跑受影响公共消费者与 check:agent-sessions/build。

允许改动为本功能 `src/agent/project-session.ts` 的必要适配、`src/host` 内部 MCP/原端口装配、相关类型与测试/记录；不改官方包、分析资产本体或其他 Runtime。
