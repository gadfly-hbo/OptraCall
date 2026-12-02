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

---

## 6. R1 返工记录（续接候选 `618786714696a65cdb1b834339efc4d9e4e50766`）

- **PM 首审结论保全**：首审 FAIL（[7317298827](https://github.com/gadfly-hbo/OptraCall/issues/168#issuecomment-7317298827)），证据归档提交 `1e1b9dbd6bd5ff999286b2932633db853cc4ce99`（分支 `codex/issue-168-pm-review-r1`）。
- **R1 领取回执**：[7329948968](https://github.com/gadfly-hbo/OptraCall/issues/168#issuecomment-7329948968)（唯一有效领取）。
- **整合最新 `origin/main`**：从原候选 `618786714696a65cdb1b834339efc4d9e4e50766` 保留续接点，零冲突合并包含 #167（PR #175）的最新 `origin/main`（`c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`）。
- **因果表述收窄（F1）**：根 `anyOf` 本身是合法 JSON Schema，`pi-ai` `strict` 回落不证明真实 `GLM-5.3-Flash[zai]` 线上发送 `{}` 的原因；真实 GLM 线上验证仍为 **`NOT_RUN`**。

### R1 修前 RED 与修后 GREEN

- **R1 修前 RED（原日志 [`evidence/r1/red-r1.log`](evidence/r1/red-r1.log)）**：3/3 FAIL
  - **F1 RED**：最终 OpenAI wire schema 接受了缺 `target` 的 `{"action":"read"}`（`true !== false`），与原 SDK TypeBox 校验不一致。
  - **F2 RED**：两个真实 run 复用同一 `toolCallId`（`call_reused_168`）均触发参数校验失败，累计却为 `1 !== 2`。
  - **F3 RED**：22 个含 `lastRun` 的历史会话（第 22 个含 MCP 观测）超出 20 文件预算时返回 `null` 而非 `unknown`。
- **R1 逐项修正**：
  - **F1**：[`src/agent/semantic-context-wire.ts`](../../../src/agent/semantic-context-wire.ts) 的 `projectOpenAIParameters` 保留原 `parameters.anyOf` 分支契约，确保广告给模型的 JSON Schema 与 Pi 注册的 TypeBox 校验接受集合逐项一致。
  - **F2**：[`src/agent/project-session.ts`](../../../src/agent/project-session.ts) 将参数校验失败防重键改为 `(sessionId, runId, turnSeq, toolCallId)`，并在 `turn_start` 递增 `turnSeq`、清理单轮防重集，既防止同一事件多入口重复计数，又确保跨轮/跨 run 复用编号准确累计。
  - **F3**：[`src/host/local-asset-mcp-observation.ts`](../../../src/host/local-asset-mcp-observation.ts) 保持有界读取（20 文件 / 50 MiB），优先扫描执行过 `lastRun` 的任务，并在文件或字节预算耗尽时诚实返回 `scanCoverage`（`complete: false`、`scannedSessions`、`totalSessions`、`unscannedSessions`、`truncatedReason`）；未命中返回 `lifecycle: 'unknown'`（绝不伪装成 `null`），命中则附带部分范围说明。[`ExternalDispatchSettings.tsx`](../../../src/host/ui/ExternalDispatchSettings.tsx) 第三卡同步展示未知状态与部分扫描范围说明。
- **R1 修后 GREEN 与受影响回归（含 #167 共享接缝）**：
  - R1 定向 GREEN（[`evidence/r1/green-r1.log`](evidence/r1/green-r1.log)）：**4 PASS / 0 FAIL**（exit `0`）。
  - R1 + #167 共享接缝回归（[`evidence/r1/regression-r1.log`](evidence/r1/regression-r1.log)，12 个测试文件）：**170 项，169 PASS / 0 FAIL / 1 条件 SKIP**（exit `0`）。
  - `npm run check:agent-sessions` → **PASS**（exit `0`，未扩白名单）。
  - `npm run build` → **PASS**（exit `0`）。
  - `npm audit --audit-level=high` → **exit `1`（范围外既有锁文件新增上游公告）**：`ws 8.0.0 - 8.22.2`（`GHSA-37g9-w4hg-h9qr`，高危）为既有锁文件传递依赖的新增公告；本单未改动 `package.json` / `package-lock.json`，按规范不擅自升降依赖或改写 overrides，如实上报 PM。
  - 官方依赖：`@earendil-works/pi-coding-agent@1.4.0`、`@modelcontextprotocol/sdk@1.32.2` 原包未改。
- **真实产品截图证据**：见 [`evidence/r1/shots/`](evidence/r1/shots/)（真实编译产物 + 隔离 loopback Host，覆盖 1440 / 1024 / 390 亮暗模式下的 `unknown` 不完整扫描态与 `historical-partial` 部分扫描历史态）；PR 前用户截图确认仍待 PM 复核后组织。


## 7. PM二审接手与收口（进行中）

用户已要求二审及接手修复；PM按[7332386073](https://github.com/gadfly-hbo/OptraCall/issues/168#issuecomment-7332386073)从完整R1 `ec141eceec0eb4433a479d086fcd3b3e1a8f9297`另树`codex/issue-168-pm-final`续接，原作者停写，不再第三次领取。非作者二审确认F1 wire/SDK接受集合与F2真实run/turn重号计数符合预期；F3尚有两项因果反例，原R1和首审记录保留：

- F3a：同native原有client/server=1，追加不完整尾部后安全快照拒绝，扫描却返回null。PM新增永久coverage测试保留5FAIL/1PASS RED，并保留设置UI错误预算文案的RED。现将拒读归未可靠核查，保留原保护/预算和取消，增加缺失/坏JSON/UTF8/链接拒绝/部分成功/提前路径拒绝预算等回归。
- F3b：真实Host GET对部分历史命中缓存不重核，源文件恢复后刷新仍旧值，重启才更新。PM永久Host测试保留1→2断言RED；只让partial历史在已有GET同预算重核，未新增后台工作或第二Store。测试为真实Host入口＋合成native元数据，无真实模型调用，不把合成计数当真实业务调用。
- PM现有GREEN：7个coverage/Host测试＋10个设置测试共17PASS/0FAIL，typecheck PASS；正式日志在`evidence/pm-final/author/`归档。四原则、官方Pi1.4.0/MCP1.32.2、Interface v3、原owner/profile及真实GLM NOT_RUN不变。
- 全量/最终独立复核/真实产品新状态三宽亮暗与用户截图确认仍待执行；不把旧原图或定向PASS当新候选完整验收。新的公共ws高危审计已分[维护#177](https://github.com/gadfly-hbo/OptraCall/issues/177)，本功能单不混锁文件修正。


### 二审原件与PM验证身份

二审ec141完整FAIL报告/矩阵/命令及191份载荷已按原manifest逐字节归档[`evidence/pm-second-review/`](evidence/pm-second-review/)，只复制获准清单，未纳入运行Host auth/settings/config根。原full check按PM指令在已证FAIL后取消，属于PARTIAL/CANCELLED而非PASS；早期4项FAIL及隔离3PASS/1既定Linux条件SKIP保留，不能把已完成报告行数当完整测试总数。继承U01设置2×2/全局导航与冻结Demo差异、U02旧缺次数仍显示0的限制均不追改为全面PASS，须向用户如实展示当前实际产品。

PM功能修正提交`d11d21485689c168c622b3eb923df7413bbd736c`已build PASS，实际运行身份需由后续截图/独立复核固定；之后归档提交若仅日志/进度变化，核源码及bundle等价再沿用。原始RED日志包含Node reporter空白尾，完整diff格式检查会如实报告；原件不为格式GREEN而改写，实际源/测试差异另做diff --check。最终全量npm run check正在以4个CPU亲和性运行（原脚本/断言未改），新候选终审与用户截图确认待完成。


### PM修正后的独立终审与用户确认

[独立终审](evidence/pm-final/independent/report.md)对a360功能专项PASS：F3a/F3b关闭、F1/F2有效，102目标全部PASS，boundary/build与3231官方发行文件绑定通过；[矩阵](evidence/pm-final/independent/matrix.md)、86份原载荷和manifest全部逐字节归档。独立报告的full RUNNING/审计阻断/用户确认待取是封存时状态，后续用单独实际回执推进，不追改原记录。

用户已于2026-12-02实际看6张代表原图及25张固定原图入口，明确“确认截图，继续 PR、CI 和合并”，含U01/U02继承差异；[完整确认回执](evidence/pm-final/user-confirmation.md)、[GitHub7332891627](https://github.com/gadfly-hbo/OptraCall/issues/168#issuecomment-7332891627)。确认图片归档a191989，实际产品a360与功能d11源码/构建资产等价已独立核定。本单后续完整check、#177、实际PR/main CI仍分别验收，不把确认提前当工程完成。


### PM完整本地check结束

原脚本`npm run check`（4CPU进程亲和性，不改命令/断言）exit0：4446总，4245PASS/0FAIL/201原条件SKIP，boundary及完整build通过。功能输入d11至682归档链无差异，构建实际标识6827650；[摘要/原字节hash](evidence/pm-final/author/full-check-summary.json)、[原日志gzip](evidence/pm-final/author/full-check.txt.gz)保全。

此本地运行仍采用原锁ws8.22.0，公共high仍由#177先行交付；不把本地check冒充最终安全审计或新依赖组合的实际PR/main CI。#177 main通过后，本单整合最新main、标准安装实际新锁、重验接缝，再对实际交付head跑完整CI及合并提交main push CI。用户对a191真实图与继承差异的确认保持，纯归档与无UI影响锁叶子的适用性另核。


### 整合安全修复main后的复验

已保留90037完整候选后合入main `15fa3f4798837b9d632317187254a9d59dc94fff`（#177/PR178），整合提交19e786。main树已与通过全量PR Check的9d19完全一致；#177 main push Check另待实际结果。产品src/tests/scripts/extensions/配置不变，仅采用main锁叶子ws8.23.0及维护记录。标准npm ci后实际ws8.23.0，78目标PASS/0FAIL/0SKIP、build和high audit退出0（0high/critical、保留2moderate）。[整合摘要](evidence/pm-final/author/post-main-integration.json)及gzip原日志保留，非作者另核整合与已确认图片绑定。

用户7332891627所确认的产品输入未改，继承差异继续明确保留；后续可并行验证本单PR与#177 main push，合并本单前须两者均通过，合并后再等本单实际main push CI，不以依赖PR成功替代任一门禁。
