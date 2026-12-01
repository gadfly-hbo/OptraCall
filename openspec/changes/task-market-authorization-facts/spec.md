# 任务市场授权事实修正 · spec

日期：2026-12-01 · 执行者：QoderCN（当前主会话） · Issue：#167

## 1. 依据与冻结输入

- 工程规范 v1.18、根 `AGENTS.md`、`docs/agent-session-integration.md`（IN01–IN07）。
- Issue #167 正文（2026-12-01T03:30:37Z）及总单 #165 最新裁定；领取回执 comment id 7303091005。
- 一期固定设计输入 `openspec/changes/agent-brain-external-collaboration/v0.5` @ `7cc59ea57d16848667d3f743d37c743dfb5650d1`：
  - spec.md sha256 `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`
  - tasks.md sha256 `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`
  - ui-demo.html sha256 `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`
  - demo-guide.md sha256 `0c66e3361289f38d1b59e27c0bd597e821d1eb213e6a4254c3d70b1c2700585f`
- 基线 main：`07c038dd228deacb35d3be64e1e9dace0f92f959`（领取时已重核）。

## 2. 目标与不做

目标：用户确认外派时看到的公开范围、建议状态及连接事实准确。只修 #167 已证问题：

1. **真实仓库可见性**：Host 作为事实源按准入仓读取实际 repository 元数据并固定可见性；`unknown` 不猜 `private`；可见性在确认/发布时发生实质变化须失效原确认并重新展示，不静默改快照或重放。
2. **建议失败状态**：用原 native toolResult／请求身份区分本轮成功、本轮失败、本轮未准备与旧建议；失败可定位、可沿原 Agent 正常重试；不成功不得用成功状态背书；Agent 收尾按真实工具结果陈述。`goal/scope/forbidden/criteria` 与身份／披露边界不得推断补造。
3. **连接刷新**：用既有 `optracall:service-connections-changed` 事件／本地同源状态刷新设置与授权事实；仅本地 GET，不触发 GitHub 进度读取或自动模型；错版／跨任务／迟到响应不得覆盖当前任务。
4. **额度显示**：授权界面显示本次真实有效额度数值／范围；UNKNOWN 已占额度保留；不是新增限额。

不做：不改空表单可发单／409 必清空等未证结论；不改内部完成入口；不放开会员包或云接单可信门禁；不升级／改写 Pi SDK、MCP SDK；不建 Host 专业分析循环；不启用 WorkBuddy／第三方远端 MCP；不执行真实模型、真实 GitHub 发布、设备启停或部署。

## 3. 规格条款

### R1 仓库可见性事实

- `ExternalRepositoryRef.visibility` 扩展支持 `'unknown'`；旧 `private/public` 记录保持可读。
- Host 通过原可信连接的只读能力读取准入仓元数据，取得真实 `visibility`；读取不到／403／形状不符按 `unknown` 记录，绝不回退 `private`。
- `dispatch-options` 返回每个准入仓的事实（含 `visibility` 与可选 `checkedAt`）；Drawer 预览、授权快照与 Issue 正文显示同一事实。
- 客户端提交的 `repository.visibility` 不能成为事实源：Host 覆盖为实际读取值。伪填 `private` 不能使 Host 记录假事实。
- 发布前复核当前可见性；与冻结 grant 中可见性实质不同（含 `unknown`→已知）时以 `external_repository_visibility_changed` 拒绝，零出站，要求重新确认；不静默更新 grant/template。

### R2 建议状态与结构化错误

- `external_work_propose` 缺 `summary` 或其它必填失败时返回 `isError` 的结构化错误结果（含可定位 code／field），不产生成功 proposal 状态。
- UI 以原 native toolResult 与请求身份区分：
  - `none`：本轮未准备；
  - `failed`：最近一次准备失败，显示错误并允许重试；
  - `current`：本轮成功建议；
  - `stale`：旧成功建议（非本轮），如实标注，不当本轮成功。
- 成功后再失败不得冒充新成功；历史准确保留。
- 工具说明明确：失败可按结构化错误自行修正；收尾按真实工具结果陈述，不宣称未成功准备。

### R3 连接事实刷新

- `ExternalDispatchSettings`、授权抽屉的 `dispatch-options` 读取订阅 `optracall:service-connections-changed`，在事件后仅重新 GET 本机事实。
- 任务级绑定与全局连接仍分开；不把全局连接伪装成任务级差别。
- 迟到／错版响应不得覆盖当前任务的新状态（请求序号／AbortController 保护）。

### R4 额度呈现

- 授权抽屉显示当前有效策略的真实数值与范围（默认 `1 个工作片段 / 24 小时窗口`；较低已批准策略优先；费用未知）。
- 不猜剩余量；UNKNOWN／已取消但有外部历史的记录仍占额度的语义由台账保留，不在 UI 伪造剩余数。

### R5 实现合同（冻结）

- 可见性类型：`'private' | 'public' | 'unknown'`；显示映射 `public=public`、`private=private`、`unknown=可见性未知（Host 未能核实）`。
- Host 事实 seam：`repositoryFact(projectId, taskId, repositoryId)` 返回 `{ visibility, checkedAt? }`；缺省/失败/403/形状不符即 `unknown`。authorize 用它覆盖输入值；publish 前用它复核。
- `dispatch-options` 保留 `repositories: string[]` 兼容字段，另加 `repositoryFacts: { stableId; visibility; checkedAt? }[]`。
- `external_work_propose` 错误结果 JSON：`{ type:'optracall.external-work-proposal-error', code, field?, message }` + `isError:true`；缺 summary 用 `external_proposal_missing_summary`，其它必填/格式用 `external_proposal_invalid`。
- UI proposal 状态由原 native toolResult 与 `snapshot.lastRun.requestId` 判定；helper 放 `src/host/ui/external-proposal-state.ts`，导出可测纯函数。

### R6 首审退回修正（R1）

#### R6.1 确认/发布共用准确可见性门禁（P1）

- v2 authorize：Host 读取事实后，若客户端提交的可见性与事实**不一致**（含 `unknown`↔已知、`private`↔`public`），或事实为 `unknown`/读取失败，则以 `external_repository_visibility_changed` 拒绝；不覆盖、不改记、不创建 grant/work/额度，要求重新展示并确认。
- v2 publish：仅当事实**已知**且与冻结 grant 可见性完全一致时才允许出站；事实 `unknown`/读取失败或与 grant 不一致，一律以 `external_repository_visibility_changed` 拒绝，零 publication 预留、零 transport。
- 旧 legacy（无 protocol）契约不变；旧台账记录保持可读。

#### R6.2 旧失败不冒充本轮失败（P2）

- `external_work_propose` 结构化错误结果必须携带原 `requestId`；UI helper 只把 `requestId === snapshot.lastRun.requestId` 的失败判为本轮 `failed`。
- 非本轮的旧失败不返回 `failed`，继续向后查找本轮结果；本轮未准备即 `none`，历史失败保留在原 native 记录。
- 成功/失败按同一 requestId 归属：本轮成功后失败为 `failed`，失败后修正成功为 `current`，旧成功仍为 `stale`。

## 4. 允许修改路径

- `src/host/external-work-types.ts`、`external-work-store.ts`、`external-dispatch.ts`、`external-publish.ts`、`external-work-issue.ts`、`external-work-proposal.ts`、`external-agent-port.ts`
- `src/host/service-connection-manager.ts`、`service-connection-mcp.ts`、`server.ts`（仅外派相关路由／接缝）
- `src/host/ui/ExternalDispatchDrawer.tsx`、`ExternalDispatchSettings.tsx`、`ExternalGrantSnapshotDrawer.tsx`、`TaskWorkModeCard.tsx`、`App.tsx`（proposal 状态）、`external-dispatch-client.ts`、`external-proposal-state.ts`（新增纯函数 helper）
- `src/agent/project-session.ts`（仅 external_work_propose/external_work_publish 工具说明文字）
- `tests/external-dispatch-v2*.test.ts`、`tests/external-settings-v2-ui.test.ts`、`tests/external-agent-port-host.test.ts`、`tests/external-work-issue*.test.ts`、`tests/external-publish*.test.ts` 及新增定向测试
- 本变更目录 `openspec/changes/task-market-authorization-facts/`

PM二审必要适配：`src/agent/context-presentation.ts` 的既有原生只读展示投影、`src/host/ui/project-types.ts` 的可选投影字段，以及直接SDK/投影回归。用于落实原R2/R6.2，不新增会话权威、权限、持久化或用户操作；Interface v3、原project-task owner/profile及生命周期不变。

禁止：官方 SDK 包、`src/host/cloud-work-receiver/**` 的可信门禁、会员包权限、无关模块。

## 5. 关键边界

- Host 只核结构／权限／事实源，不作业务判断、不补模型循环。
- 零摘录继续有效；披露 hash／来源资格规则不变。
- 取消零出站；UNKNOWN 不自动重放；公开材料脱敏。
- Pi 1.4.0 / MCP SDK 1.32.2 保持官方原包。

## 6. 适用检查

- 定向：`node --test tests/external-dispatch-v2.test.ts tests/external-settings-v2-ui.test.ts tests/external-agent-port-host.test.ts tests/external-work-issue.test.ts tests/external-publish.test.ts`（实际文件名以仓库为准）
- 完整：`npm run check`
- 依赖审计：`npm audit --audit-level=high`（已知 #171 cross-spawn 公告另单跟踪，不因本单改阈值）
- UI：冻结 Demo 三宽亮暗、焦点／返回与现有 Demo 对照；真实产品截图交 PM 前用户确认。

## 7. 未决问题

- 可见性未知、建议失败、额度行是否属于“新增实质 UI 状态”需在冻结 Demo 阅读后判断；若属于，先补最小 Demo 并取得用户确认后再编码。

## 8. PM二审：官方SDK预校验失败的原生归属

R6与本节优先于前文R1/R5中已被首审推翻的“覆盖客户端值”表述；早期规格文字作为取舍历史保留，当前确认/发布必须失败关闭。

独立复核在817851c（R1候选整合main5202459）证实：官方Pi会在Host port前拒绝缺summary的参数。此类原native错误没有业务payload requestId，原helper会漏报失败，甚至沿用同轮较早成功。保留原候选、失败和原native，不改写为通过。

- 复用原`optracall.run` started/settled、实际session与assistant/toolResult的准确工具调用关联，在既有只读投影追加可选`nativeRequestId`。缺边界、异会话、错call、settled后迟到或相同字节多义结果不猜归属。
- helper以该原生归属识别当前SDK失败；从匹配的原assistant工具参数复用既有`parseExternalWorkProposal`定位code/field，保留原错误供Agent正常纠正。不把SDK错误中的参数全文复制到卡片，不补造业务内容。
- 同轮先成功再SDK失败显示failed，修正成功显示current；新轮未准备时旧失败不冒充当前，原成功仍可标stale。重开历史与实时快照共用原投影；读取不发模型请求、不创建grant/work或占额度。
- 官方SDK、必填schema、原消息及JSONL字节保持。该投影是原记录展示元数据，不成为运行或授权身份来源；不增加Host分析流程或重试循环。
- 真实SDK永久回归覆盖上述同轮/跨轮、原件保全、重开与零副作用；共享投影原用户文字/assistant原生引用及受影响消费者分别回归。适用UI须在修正候选重新实跑并独立复核，PR前截图确认仍待用户。
