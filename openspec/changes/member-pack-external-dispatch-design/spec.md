# 会员包企业场景的安全外派兼容与授权边界 · 方案规格 v0.1

2026-12-01 · 关联工单：[Issue #170](https://github.com/gadfly-hbo/OptraCall/issues/170) · 总单：[Issue #165](https://github.com/gadfly-hbo/OptraCall/issues/165) · **状态：仅设计方案与隔离反例，待 PM 审核与用户确认，禁止实施产品放权**

---

## 1. 依据、基线与阶段边界

1. **依据与固定基线**：
   - 工程规范：[docs/engineering-workflow.md](../../../docs/engineering-workflow.md)（v1.18）、[docs/agent-session-integration.md](../../../docs/agent-session-integration.md)（Interface v3）。
   - 核实基线 `origin/main`：`52024598549d400f12a2d693ab17897dd76f7edb`（基于总单 #165 固定复核基线 `07c038dd` 向前合入 PR #172/#173/#174 后的最新 `main`）。
   - 一期冻结基准（原字节保留，零修改）：
     - `openspec/changes/agent-brain-external-collaboration/v0.5/spec.md`（SHA-256 `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`）
     - `openspec/changes/agent-brain-external-collaboration/v0.5/tasks.md`（SHA-256 `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`）
     - `openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html`（SHA-256 `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`）
   - 官方依赖锁定不变：`@earendil-works/pi-coding-agent@1.4.0`、`@modelcontextprotocol/sdk@1.32.2`（原包不改、不升级、不覆写方法）。
2. **本阶段严格范围（仅设计与隔离证据）**：
   - 允许：只读排查现有 `member-pack` / 服务连接 / 外派 / 会话接缝；在独立任务分支新增本方案目录文档、合成可点击 Demo 与隔离反例复现脚本。
   - 禁止：修改 `src/`、`tests/`、`package.json`、`package-lock.json`、一期冻结件 `v0.5/` 或任何正式资产；删除或绕过现有任务连接与外派 profile guard；开启真实个人连接、外发真实业务数据、调用真实模型、操作目标仓权限或设备服务。
3. **本包交付物**：
   - 本规格 [spec.md](spec.md)
   - 目标执行清单 [tasks.md](tasks.md)
   - 可点击合成 Demo [ui-demo.html](ui-demo.html) 及走查映射 [demo-guide.md](demo-guide.md)
   - 可执行隔离反例复现套件 [counterexamples/reproduce-counterexamples.ts](counterexamples/reproduce-counterexamples.ts)
   - 验证结果与证据索引 [result.md](result.md)

---

## 2. 现有受限数据、工具与出站治理全景（实测源码核对）

### 2.1 `getProjectToolScope` 三种真实状态（驳正“所有企业项目一律不可用”）

`src/host/member-pack-host.ts:633-686` 决定项目是否进入会员包受限作用域：

| 项目情形 | `getProjectToolScope(projectId)` 返回 | `memberPackScoped` | 现有 020 明细权限 | 现有个人连接与外派 |
| --- | --- | --- | --- | --- |
| 无企业归属，或企业无会员包且项目无 `subjectGrants` | `undefined` | `false` | 普通项目策略（010 软约束） | 允许（按普通任务规则） |
| **建设 owner 项目且无 `subjectGrants`**（`member-pack-host.ts:641-649`） | `undefined` | `false` | 完整建设工作区 | **目前未被拦截**（允许绑定 GitHub 与外派） |
| 企业有会员包（或项目有 `subjectGrants`），且无有效 `read-detail-recalculate` 或 `allowedDataPaths` 为空 | `{ mode: 'deny-detail', ... }` | `true` | 禁止全部 `020_clean` 与 `010_draw`（403） | 全部禁用（`service_profile_restricted` / `external_profile_forbidden`） |
| 同上，且存在有效 `read-detail-recalculate` 及非空 `allowedDataPaths` | `{ mode: 'allowlist', allowedPaths, allowedStores, osSandboxAvailable, ... }` | `true` | 仅白名单路径，经 `buildAuthorizedDataView` 按门店/期间/品牌/渠道行级过滤，缺失维度 fail-closed | 全部禁用（同上） |

> **关键事实**：报告 S1-1 将限制概括为“所有企业项目一律不可用”过宽；实际上，**无 `subjectGrants` 的建设 owner 项目当前处于豁免状态**，而消费项目（无论 `deny-detail` 还是 `allowlist`）均被统一拦截。

### 2.2 受限会员包任务的全出站与工具面盘点

| 能力 / 通道 | `restrictedMemberPack` 当前状态 | 精确代码位置 | 是否构成潜在出站面 |
| --- | --- | --- | --- |
| 配置的 LLM Provider（对话/工具结果） | **开启**（模型推理必需） | `src/agent/project-session.ts:754-760` | **是**（属模型配置信任边界，非外派通道；绝不宣称“零数据外传”） |
| 个人账号连接（GitHub/Gmail/腾讯邮箱/飞书） | **禁用**（HTTP 403 + 会话不注入 + 工具返回 `[]` + 对话框拒） | `server.ts:2236, 4239, 816`、`project-runtime.ts:372`、`project-session.ts:999, 1391` | 关闭（若仅删守卫则成为任意出站大洞，见 CE-03） |
| 外派工具（`external_work_*` / `external_delivery_*`） | **禁用**（不注入 `externalWork` + `externalWorkEnabled=false` + HTTP 403） | `server.ts:860, 2360, 2515, 4492, 4543`、`project-runtime.ts:372`、`tests/external-agent-port-host.test.ts:128-132` | 关闭（现行安全合同） |
| 原生 FS / Shell / Codemode | macOS：`sandbox-exec` `(deny default)`，**无 `(allow network*)`**，只读隔离过滤副本；Linux：**全部禁用**，仅留 Host 校验的 `read_input` / `write_report` | `protected-tools.ts:126-136`、`member-pack-host.ts:695, 764-772`、`project-session.ts:440, 1116-1133, 1184` | macOS/Linux 工具本身无直接网络出站（Linux 无 shell，macOS sandbox 默认拒网络；受限环境仍属同机进程隔离边界，不宣称硬件级防旁路） |
| `web_search` / `web_fetch` / `nativeSearch` | **禁用**（`delegation` 排除 `restrictedMemberPack`） | `project-session.ts:1030, 1051-1056` | 关闭 |
| `dbLink` / `simulationTools` / `tradeArea` / `weather` / `modelPack` | **禁用** | `server.ts:797, 816, 2733, 3653`、`project-session.ts:466-467` | 关闭 |
| `subagent` / 用户 MCP 扩展 / 自定义 Pi 扩展 | **禁用**（`noExtensions: true`、`disabledBuiltinExtensions: ['codemode','tool_search','mcp']`、`loadMcpConfig=undefined`） | `project-session.ts:747, 1030, 1098, 1117-1118`、`member-pack-host.ts:1241` | 关闭 |
| 本地资产 MCP（`localAssetMcp`） | **不挂载**（`ordinaryUnmanagedSession` 排除受限会员包；沿原直接 `studio_assets` / `read_semantic_context` / `read_task_skill` 路径工作） | `project-session.ts:538, 1152` | 仅本机内部只读，不向第三方开放 |
| HTTP 外派辅助路由 `disclosure-candidates` / `asset-candidates` / `resume-resume` / `dispatch-options` | **未受 profile 拦截（既有源码缺口！）** | `server.ts:4400-4437, 4506-4513`、`external-disclosures.ts:136-182` | **实际缺口**：`disclosure-candidates` 与 `asset-candidates` 均未检查 `externalDispatchProfile` 与三层授权，分别直接返回企业资料正文与资产目录元数据；`resume-resume` 亦未核对 `externalDispatchProfile` 或权限指纹（见 CE-02 / CE-04） |

---

## 3. 安全反例与攻击路径（已用未修改源码隔离复现）

全部 6 项反例均可由 `node --test openspec/changes/member-pack-external-dispatch-design/counterexamples/reproduce-counterexamples.ts` 在隔离临时目录零修改复现（原始日志见 [evidence/counterexamples.txt](evidence/counterexamples.txt)，6/6 通过）。

| 编号 | 攻击路径 / 安全反例 | 真实源码复现结论（`52024598`） | 技术本质与不可证明边界 |
| --- | --- | --- | --- |
| **CE-01** | **零摘录（`disclosures: []`）但 Agent 将已读明细写入 Issue** | **已复现**：`ExternalDispatch.authorize`（`disclosures: []`）+ `renderExternalWorkIssue` 将 `goal` 中夹带的 `SYNTHETIC_DETAIL_EXFIL:member=M99812,store=星桥店,gmv=12800` 原样写入冻结 Issue 正文与 `register` JSON。同时确认现有 v2 防线有效：冻结后篡改 1 字节即被 `ExternalPublisher` 以 `external_publication_disclosure_conflict` 零出站拒绝；`renderExternalWorkControl` 已剥离本地 `review.reason`。 | **关键结论**：`goal`/`scope`/`forbidden`/`summary`/`deliveryCriteria` 合计最高 16,500 字符，由 Agent 经 `external_work_propose` 预填；**零摘录只证明 Host 未附加资料正文，绝不等于机械证明自由文本零明细外传**。自然语言转述/编码泄漏无法靠提示词、模型自律或纯正则 100% 证明阻断。 |
| **CE-02** | **允许定义/摘要却泄漏未授权摘要正文或企业原件**（含既有源码缺口） | **已复现**：真实 `createHost` 下，消费项目 `projConsumer` 无 `cite-summary`、无明细授权（`memberPackScoped=true`，`020_clean` 403，`service-connections` 403，`authorize` 403），但 `GET .../external-dispatch/disclosure-candidates` 返回 **HTTP 200** 并直接吐出企业内部汇总材料完整正文，且同族 `GET .../external-dispatch/asset-candidates`（`server.ts:4400-4414`）亦返回 **HTTP 200** 暴露企业资产目录标题/引用/哈希！同时复现：建设 owner 无 `subjectGrants` 时 `memberPackScoped=false`、`serviceConnections.supported=true`。 | `external-disclosures.ts`、`server.ts:4400-4414` 与 `server.ts:2361-2374` 仅查 `enterpriseCatalog` + `sourceAllowed`，**未与会员包三层授权（`read-definition`/`cite-summary`/`read-detail-recalculate`）相交**，且未区分“内部可引用”与“允许外发 GitHub”。即使拥有 `cite-summary`，也绝不等同于获准将含门店分项/原件的汇总文本外发到 GitHub。 |
| **CE-03** | **个人账号工具绕过外派 Grant 与冻结模板** | **已复现**：真实 `ServiceConnectionManager.port(...)` 下，一旦任务拿到 `github` `collaborate` 个人工具，`issue_write` 可在**零 `WorkGrant`、零 `ExternalWork`、零 `disclosures`** 的情况下，将任意原始明细字符串直接发出到 GitHub。 | `task.serviceConnections.github` 当前把“Agent 个人账号 MCP 工具”与“Host 外派传输”混绑在同一字段。**仅删除 `taskServiceEligibility` 布尔判断将导致完整安全绕过**，违背既有合同 `tests/external-agent-port-host.test.ts:128-132`。 |
| **CE-04** | **撤权 / 权限变更后，旧缓存、既有外派工作、云端 Claim 与续接仍可继续** | **已复现**：① 权限变更后，既有 `Claim` 仍为 `active`；② 沿用 `server.ts:2214-2218` 的 `taskAvailable` 合同（仅查归档与配置，不核权限指纹）运行真实 `ExternalResumeCoordinator` 时，撤权后仍派发续接 turn（且 `POST .../external-dispatch/resume-resume` `server.ts:4506-4513` 同样未核 `externalDispatchProfile` 与权限指纹）；③ 源码核对双重缓存根因：`retireProjectPermission`（`server.ts:725-731`）**未清理 `externalProfileByTask`**，且 `externalDispatchProfile`（`server.ts:2515`）在检测到 `memberPack` 作用域时**先于 `:2518` 直接 return，既未覆盖也未删除旧 `true` 缓存**；新建会员包亦未调用 `retireProjectPermission`（`member-pack-host.ts:4099`）。 | 撤权面临双重界限：① 本地必须同时实时校验 `memberPack.getProjectToolScope(projectId)`（或总是覆写/删缓存）并以 `memberPackPolicyFingerprint` 立即阻断新发布、新拉取续接与手动 `resume-resume`；② **已发到 GitHub 的 Issue/摘录字节在物理与平台上不可追回**，云端 active `claim` 须发送 `cancel` 控制并等云端 CAS 确认（或到期）才能终止，外部进程是否真正停下仍为 UNKNOWN。 |
| **CE-05** | **`allowlist` 本地行级过滤边界 vs 获准门店进入上下文起点** | **已复现**：`buildAuthorizedDataView` 成功剥离未授权门店（柳岸店）并对缺门店列文件 fail-closed，但**获准门店（星桥店）真实明细行必然进入本地 Agent 上下文**。 | 因此在 `allowlist` 模式下，只要该 Agent 参与起草外派文本（`external_work_propose`），就具备实施 CE-01（外泄星桥店明细）的完整信息源；而 `deny-detail` 模式下 Agent 从根本上读不到任何 `020_clean`/`010_draw` 字节。 |
| **CE-06** | **真实 Host `allowlist` 授权与撤回闭环 + UI 死循环引导** | **已复现**：`allowlist` 下真实 Host 允许读过滤后的星桥店 `020_clean/orders.csv`（200），同时保持 `service-connections` 403 与 `authorize` 403；撤回后 `020_clean` 立即恢复 403。同时确认 `App.tsx:1288, 1303-1316`、`TaskWorkModeCard.tsx:113`（仍提供「通过 GitHub 外派」入口）、`ExternalDispatchDrawer.tsx:155, 228`（提示“请先在右栏任务账号连接开启”）与 `GET .../dispatch-options`（返回 `github: null`）构成死循环。 | 无论后续采纳哪种放权方案，UI 死循环、`disclosure-candidates`/`asset-candidates` 未鉴权、`externalProfileByTask` 缓存与 `retireProjectPermission`/`resume-resume` 缺口均为必须收敛的确定性工程缺陷。 |

---

## 4. 重点可行性评估：Host 冻结外派工单窄出口（个人账号工具继续禁用）

针对工单要求优先研究的方案——**“受限任务仅使用 Host 冻结并经用户确认的外派工单窄出口，个人任意账号工具继续禁用”**（下文称**方案 B**）——以下给出架构拆解、可行性结论与诚实局限。

### 4.1 架构可行性（复用现有 v0.5 + Interface v3，无第二 Runtime）

| 关键接缝 | 技术设计 | 复用机制（零重复建设） |
| --- | --- | --- |
| **1. 通道与工具解耦（根治 CE-03）** | 个人账号连接（`task.serviceConnections`）在受限会员包任务中**保持 100% 禁用**（`taskServiceEligibility.supported = false`，`serviceConnectionsEnabled = false`，`createBoundServiceTools` 永远返回 `[]`）。新增仅 Host 可读写的**外派专用传输绑定**（`task.externalDispatchBinding`，只存已核验 GitHub 连接的 `connectionId`/`accountId`/`repositories` 及仅限 `['read','collaborate']` 的 Host 传输资格），**绝不注入 `ProjectAgent` 或任何个人工具**；由单一 Host 绑定解析器统一服务现有 10 处 `server.ts` 读取点（`serviceConnections` `invalidate`/`affectedTasks` `:252-253`、`policyFingerprint`/`policyCurrent` `:754-755`、`publicationBindingAvailable` `:860`、`externalPublisher` `:2271`、`externalCloudReceiverReadiness` `:2305, 2319, 2345`、`trustedGithubBinding` `:2384`、`externalCloudPull` `:2405, 2411`、`kickoffExternalDispatchTurn` `:2482`、`dispatch-options` `:4419`、`POST .../publish` `:4544`），确保凭据轮换/断开时同步失效受限会话；出站只经 `ServiceConnectionManager.dispatchHostOperation` 与 `dispatchHostRead`。 | 复用现有 `ServiceConnectionManager`、`dispatchHostOperation`、`dispatchHostRead` 与 `ExternalPublisher`，不另建 GitHub 客户端或第二连接库。 |
| **2. 两层准入分级（根治/收缩 CE-01）** | 严格区分 `getProjectToolScope(projectId).mode`：<br>• **B1（默认推荐）：`mode === 'deny-detail'`**——任务从未具备 `020_clean` / `010_draw` 明细读取权，从源头消除明细泄露至自由文本的可能。<br>• **B2（保守默认关闭，可按用户决定选配）：`mode === 'allowlist'`**——任务已可读取获准门店明细。若开放，必须：① **强制禁用 `external_work_propose`**（避免读过明细的 Agent 预填出站字段），要求用户手工撰写或编辑空白表单；② Host 对 `goal`/`scope`/`forbidden`/`summary`/`deliveryCriteria` 执行**仅作提示的本地敏感特征告警**（如命中已读明细文件名、门店/手机号/会员号样式），**绝不宣称检测通过等于零泄露**；③ **默认与 `D04-B` 联用**，由原权责维护主体（`grantAuthority`）预先为该项目开启受限外派许可（若单人本机用户坚持 `B2 + D04-A`，须在用户确认记录中单列接受残余风险）。 | 复用 `memberPack.getProjectToolScope` 与 `optracall-work/v2` 冻结模板，不另建独立权限引擎。 |
| **3. 披露候选与三层授权交集（根治 CE-02）** | 受限会员包任务调用 `disclosure-candidates`、`asset-candidates` 与 `authorize` 时，**默认 `disclosures: []`（零摘录）**。若允许勾选摘录，候选必须同时满足：① 属于当前企业正式目录；② 通过会员包当前有效授权且**仅限 `read-definition` 类口径定义**（**默认排除 `cite-summary` 汇总数值与任何 `020_clean`/`010_draw`/项目报告**）；③ 若未来允许外发 `cite-summary`，必须有显式 `external-disclosable` 标记或 `grantAuthority` 针对精确 `(authority, id, version, sha256)` 的二次确认。 | 复用 `ResourceGrantStore`、`evaluateResourceAccess` 与 `createDisclosureCandidateReader` 交集接缝。 |
| **4. 完整出站逐字节预览与窄 Agent 工具面** | 在 `ExternalDispatchDrawer` 确认前，**展开展示 `renderExternalWorkIssue` 渲染出的完整出站正文（含精确 ` ```optracall-work/v2` register 块，零额外未登记键）**，明确标注“零摘录不等于自动检查自由文本无敏感信息；发布后不可追回”。在受限任务中，`ProjectAgent` 若启用外派工具，**仅开放窄子集**：`external_work_read`、`external_work_publish`（`ExternalPublisher` 强制与 `renderExternalWorkIssue` 逐字节相等，异字节零出站）、`external_delivery_read`（只读本地已验保全字节，绝不执行代码）、`external_delivery_review`（`renderExternalWorkControl` 强制剥离本地 `review.reason`）；`external_work_propose` 仅在 B1（`deny-detail`）可选保留、B2（`allowlist`）禁用。也可进一步收敛为“确认即由 Host 确定性发布，Agent 仅保留只读/核验工具”（见决策点 D05）。 | 复用现有 `createExternalAgentPort`、`ExternalPublisher`、`renderExternalWorkIssue`、`renderExternalWorkControl` 与 `project-tasks` 原会话。 |
| **5. 权限指纹绑定与撤权联动（根治 CE-04）** | `WorkGrant` 新增仅存于 Host 本地的加法可选字段 `memberPackPolicy?: { scopeMode: 'deny-detail' | 'allowlist'; policyFingerprint: string; grantIds: string[] }`（**不写入云端 `optracall-work/v2` register JSON**，保证 v0.5 严格解析器零破坏）。同时修补 `server.ts:2515` 缓存漏洞：调用 `externalDispatchProfile` 或 `externalDispatch` profile 回调前**始终实时校验 `memberPack.getProjectToolScope(projectId)` 并在受限时覆写/删除 `externalProfileByTask`**，且在新建会员包与 `retireProjectPermission(projectId)` 时同步执行四步：① **清空 `externalProfileByTask`** 中该项目的缓存；② **立即暂停该项目的 `externalResume`**（`reason: 'member_pack_permission_changed'`），并在 `POST .../resume-resume`（`server.ts:4506`）与 `taskAvailable`（`server.ts:2214`）校验实时权限指纹；③ 后续 `authorize` / `publish` / 非 cancel `control` 校验当前 `projectPermissionFingerprint(projectId) === grant.memberPackPolicy.policyFingerprint`，不符即以 `409 member_pack_permission_changed` 拒绝；④ **`ExternalDispatch.control()`（`src/host/external-dispatch.ts:461, 519`）对 `kind === 'cancel'`（`reviewId === undefined`）显式豁免 `policyFingerprint` 与 `externalDispatchAllowed` 拦截**，保证撤权后与特性开关回退后用户（或按 D06 自动）仍可向 GitHub 发送 `cancel` 终止云端 active `claim`，同时把撤权后的 `cloudPull` 降级为“仅核对取消回执与历史只读审计，绝不触发 `onDeliveryPulled`/`externalResume`”。 | 复用 `projectPermissionFingerprint`、`retireProjectPermission`、`ExternalDispatch.cancelWork` 与 `optracall-work/v2` 云端取消控制。 |

### 4.2 方案 B 的诚实技术局限（不可标注为“绝对安全”）

1. **自由文本侧信道无法被软件 100% 证明消灭**：即使 `disclosures: []`，只要用户在抽屉中确认了包含业务数字、策略口径或明细转述的 `goal`/`scope`/`criteria`，这些字节就会离开本机进入 GitHub。在 `deny-detail`（B1）下可保证“Agent 读不到 `020_clean` 明细”，但 Agent 仍可能读过 `read-definition` 或 `cite-summary` 并在自由文本中引用；最终把关依赖**人类在逐字节出站预览中的明确确认**，不是可机械证明的零信息流。
2. **已外发字节不可凭撤权追回**：GitHub Issue、评论、云端状态 ref 或第三方已克隆内容一旦出站，撤回会员包授权**只能终止后续云端领取/交付资格与本地续接，不能删除历史已暴露信息**。
3. **撤权到云端生效存在异步窗口**：由于 OptraCall 遵循“零后台轮询、Actions 异步执行”合同，本地撤权虽然可立即停本地会话/续接/新发布，但云端 active `claim` 须等待 `cancel` 评论发出并被 GitHub Actions CAS 确认（或等待 lease/grant 自然到期）才真正失效；且外部执行者本机进程是否停下永远是 **UNKNOWN**。
4. **模型 Provider 与人手复制边界不变**：方案 B 治理的是“任务市场 GitHub 外派通道”，不改变任务所选 LLM Provider 接收对话上下文的事实，也不阻止拥有屏幕阅读权的用户手工复制粘贴。
5. **跨平台执行隔离非对称**：受限任务内部执行在 macOS 依赖 `sandbox-exec`（无网络），在 Linux 依赖禁用原生 FS/Shell 工具；Linux 仍不支持受管 `bash`/`python` 执行，本方案不借外派绕过该平台边界。

---

## 5. 三类产品方案横向取舍对比

| 对比维度 | 方案 A：不支持时准确提示 + 安全收口 | **方案 B（推荐优先）：Host 冻结外派窄出口（个人账号工具继续禁用）** | 方案 C：完整企业四层协作权限模型（`grantAuthority` 全治理） |
| --- | --- | --- | --- |
| **核心策略** | 受限会员包项目一律禁外派与个人账号连接；修补 UI 死循环、CE-02 `disclosure-candidates`/`asset-candidates` 与 CE-04 缓存/撤权/`resume-resume` 缺口 | **解耦**个人账号工具与 Host 外派传输；个人账号工具继续 100% 禁用；仅开放 Host 冻结 `optracall-work/v2` 窄出口（**B1 默认仅 `deny-detail` 零摘录起步**；B2 `allowlist` 默认禁或严格人工起草） | 在 Studio 三层授权上新增第 4 维“外部协作与披露授权”：由 `grantAuthority` 维护企业级允许仓库/账户白名单、按项目授予外派资格、并对任何 `read-definition`/`cite-summary` 外部披露执行双人审批 |
| **满足业务需求程度** | 不满足消费项目使用任务市场的诉求，仅消除误导与现存漏洞 | **满足核心诉求**：企业消费项目可安全外派方法模板、口径核对、公开研究、代码结构等非明细工作片段 | 全面满足多角色企业合规与摘要外发治理诉求 |
| **数据边界** | 消费项目零 GitHub 外派出站（仅建设 owner 仍可按现行豁免外派） | • `010_draw` / `020_clean` 明细永不进入披露候选<br>• `deny-detail`（B1）源头无明细可读<br>• `cite-summary` 默认不可外发<br>• 仅逐字节预览确认后的模板出站 | 在 B 基础上增加企业级资产外发分级标记（内部可引用 ≠ 可外发），可覆盖建设 owner 项目与受审批摘要外发 |
| **谁授权** | 无需新增授权角色 | **两级分离**：数据读取权仍归原 `grantAuthority`；具体单次外派由当前任务用户在抽屉逐字节预览后一次确认（可选加 D04：由 `grantAuthority` 开启项目级允许外派开关） | `grantAuthority` 维护企业外派策略、仓库白名单及披露审批；任务用户发起并确认单次工单 |
| **审批必要性** | 无新增审批 | 仅外派确认时 1 次逐字节抽屉确认（与 v0.5 一致）；**普通查询、内部 `studio_assets`/`read_input` 零审批** | 首次需 `grantAuthority` 配置企业外派策略；带摘录外派需跨角色审批（操作链路更长） |
| **撤权与残余风险** | 本地立即阻断；若之前无外派则无云端残留 | `policyFingerprint` 联动：立即清缓存、停续接、禁新发布；`control()` 豁免 `cancel` 终止云端 claim；诚实声明已发字节不可追回；**自由文本仍靠人审预览，非数学零泄漏** | 与 B 相同（已发 GitHub 字节同样不可追回），但在组织层面可批量撤回整个企业/仓库的外派策略 |
| **原 Runtime / 权限复用** | 100% 复用 | **100% 复用** Interface v3、`project-tasks`、`ProjectAgent`、Pi `1.4.0`、MCP `1.32.2`、`ServiceConnectionManager`、`ExternalDispatch`、`ResourceGrantStore`；零第二 Runtime、零并行权限库 | 复用原 Runtime，但需扩展 `ResourceGrantStore` schema、新增企业外派仓库策略存储与 Studio 审批流 UI |
| **用户操作量** | 最低（不可用时直接引导内部完成） | **低（与 v0.5 持平）**：首次在任务绑定仅限外派的 GitHub 仓库（不启个人工具），日常只需一次抽屉确认 + 一键手动拉取；**不把普通查询变成逐条审批** | 中—高（维护人须先配置企业外派策略与白名单，带摘录需切换权责项目审批） |
| **工程复杂度与风险** | 小（局部收口修复） | **中（清晰可控，可与方案 C 前向演进）**：不破坏一期 v0.5 冻结件，可在后续平滑叠加方案 C 的 `grantAuthority` 策略层 | 大（跨 Studio 权责人/消费项目双角色流、新权限 schema 与仓库治理 UI） |

> **推荐结论**：**推荐优先采用方案 B（以 B1 `deny-detail` + 零摘录默认起步，同步修补 CE-02/CE-04/UI 死循环，且将 `task.externalDispatchBinding` 与 `memberPackPolicyFingerprint` 设计为可前向兼容方案 C 企业策略层的薄接口）**；若用户当前更偏好严格零新增外派风险、先修体验和漏洞，则选**方案 A**；若用户需要企业权责维护人强管控仓库白名单及摘要外发审批，则直接按**方案 C**（或在 B 之上勾选 D04）。

---

## 6. 与旧合同差异、四原则前置检查与兼容回退

### 6.1 与一期 v0.5 及既有会员包合同的逐项差异

| 合同项 | 旧合同（`52024598` 现状） | 新方案（以推荐方案 B1 为例） | 影响与保护 |
| --- | --- | --- | --- |
| `tests/external-agent-port-host.test.ts:128-132` | 受限 `memberPack` 永不暴露 5 个 `external_*` 工具 | 仅在获准开启窄外派的受限配置下暴露受限子集（且 `allowlist` 禁用 `external_work_propose`）；未开启窄外派及 `fixed-draft`/`protected` 仍保持 0 个外派工具 | 个人账号工具仍为 0；须由用户确认本规格变更后再更新原断言并新增对应反例回归 |
| GitHub 绑定承载 | `task.serviceConnections.github` 同时驱动 Agent 个人工具与 Host 外派（10 处 `server.ts` 读取点） | 受限任务保持 `task.serviceConnections` 禁用，独立采用 Host-only `externalDispatchBinding` 并由单一解析器服务全部 10 处接缝与凭据失效通知 | 彻底阻断 CE-03 个人工具绕过并保证凭据变更正确失效会话 |
| `disclosure-candidates` / `asset-candidates` 资格 | 未检查 `externalDispatchProfile` 与会员包三层授权（CE-02 缺口） | 受限任务强制与 `memberPack` 授权交集，默认零摘录，禁止未授权摘要/明细候选与目录暴露 | 立即消除 CE-02 越权读取风险 |
| `retireProjectPermission` / 缓存 / `control(cancel)` | 未清 `externalProfileByTask`、`server.ts:2515` 早返回留脏缓存、未停 `externalResume`、`resume-resume` 未鉴权、`external-dispatch.ts:519` 在禁用时阻断 `cancel` | 实时校验 `memberPack` 作用域 + 清缓存 + 停续接 + `resume-resume` 鉴权 + `policyFingerprint` 阻断非 cancel 出站 + `control()` 显式豁免 `cancel` | 消除 CE-04 缺口并保证撤权/回退后云端 `cancel` 可达 |
| 任务右栏与抽屉 UI | 展示死循环“去右栏开启 GitHub”提示（`TaskWorkModeCard.tsx:113`、`ExternalDispatchDrawer.tsx:155, 228`） | 明确分区展示「个人账号工具（禁用）」「Host 冻结外派通道」「会员包三层授权范围」及「完整出站正文逐字节预览」 | 消除 CE-06 UI 误导，保留 180px/310px/540px/四页签骨架 |

### 6.2 四点产品原则前置检查（正常 / 失败 / 恢复路径）

| 原则 | 正常路径核对 | 失败 / 撤权 / 恢复路径核对 | 明确反例（禁止事项） |
| --- | --- | --- | --- |
| **Host 管环境** | Host 负责三层授权判定、通道解耦、`disclosures` 交集、模板确定性渲染、字节一致校验、权限指纹绑定与手动拉取保全。 | 撤权/到期/网络失败/篡改时，Host 拒绝越权并保留原事实与 UNKNOWN，不替 Agent 改写结论或补算。 | Host 不自动决定该任务应内部完成还是外派，不替用户挑选要披露的段落，也不靠提示词代替权限检查。 |
| **Agent 自主执行** | 在 B1 下原 Agent 仍可自主决定是否查询 `studio_assets`/本地知识、选择方法、决定是否建议外派、并在拉取交付后自主核验（接受/需补充/不接受）与保存报告。 | 交付核验失败或外派被拒/取消时，Agent 可在原授权内自主转为内部完成或说明缺口。 | 不强制外派前必须先查资产或走固定推理步骤；B2 下禁用 `external_work_propose` 属明文登记的环境防泄漏边界（护栏依据：CE-01/CE-05），不限制内部自主分析。 |
| **优先复用 Pi** | 复用现有 `project-tasks` 域、`ProjectAgent`、Interface v3、官方 Pi `1.4.0` 与 MCP SDK `1.32.2`、`ServiceConnectionManager` 与 `ExternalDispatch`。 | 取消、关闭、重启恢复均沿原 `AgentSessionDomain` 与 `ExternalWorkStore` 幂等收据工作。 | **零第二 Runtime**、**零并行权限库**、**零官方 SDK 源码/原型/方法覆写**；不复用已停用的远端 MCP 或 WorkBuddy 触发。 |
| **减少人的操作** | 正常查询与内部计算零审批；外派沿用单抽屉 1 次确认、默认零摘录、默认沿当前项目企业与可用仓库；一键拉取不需手工搬回执。 | 不可外派时直接给明确原因与「在 OptraCall 内完成」入口，消除死循环跳转；撤权后提供一键发送云端取消并展示待核状态。 | 不把普通内部查询或每条评论变成逐条审批；同时**不以“减少点击”为由省略逐字节出站预览、自动勾选企业摘录或放开个人账号工具**。 |

### 6.3 IN01–IN07（Interface v3）、确认后改文件范围与安全回退策略

- **Interface 版本与 owner/profile**：保持 `AGENT_SESSION_INTERFACE_VERSION = 3`、`project-tasks` 域、`projectId + taskId` 原 owner 不变。`SessionProfile.policyFingerprint` 与 `policyCurrent`（`server.ts:754-755`）及 `serviceConnections` `invalidate`/`affectedTasks`（`server.ts:252-253`）同步纳入 `externalDispatchBinding`，不新增会话域或修改 `AgentSessionPort` 公开面。
- **确认后实施允许改动边界（供 `E01–E08` 使用，本轮零改动）**：
  - Host 与持久化：`src/host/{server.ts,external-dispatch.ts,external-disclosures.ts,external-work-types.ts,external-work-store.ts,external-agent-port.ts,member-pack-host.ts}`（若选 D04-B/C 另含 `src/host/studio-host.ts` 与 `extensions/business-plugins/studio/enterprise-pack.ts`）
  - Agent 窄工具面：`src/agent/{project-session.ts,project-runtime.ts}`；若 `ProjectAgentOptions` / `ProjectAgentWireOptions` 新增受限外派动作白名单字段，须按 **IN06** 同步更新 [docs/agent-session-integration.md](../../../docs/agent-session-integration.md)
  - 前端 UI：`src/host/ui/{App.tsx,TaskWorkModeCard.tsx,ExternalDispatchDrawer.tsx,ExternalWorkPanel.tsx,TaskServiceConnections.tsx,ExternalDispatchSettings.tsx,external-dispatch-client.ts}`
  - 回归测试：`tests/` 对应新增反例回归与获确认后更新的 `tests/external-agent-port-host.test.ts`
  - **永久禁止改动**：`node_modules/@earendil-works/pi-coding-agent`、`node_modules/@modelcontextprotocol/sdk`、一期冻结 `openspec/changes/agent-brain-external-collaboration/v0.5/`
- **官方组件治理**：`@earendil-works/pi-coding-agent@1.4.0` 与 `@modelcontextprotocol/sdk@1.32.2` 保持原包锁定，零改动；不引入新第三方依赖。
- **安全回退与数据兼容**：
  1. 兼容特性开关（例如 `--disable-member-pack-external-dispatch` 或配置默认关闭）可一键回退到方案 A（仅保留安全收口修复，彻底关闭受限任务新外派授权与发布），**无需回滚数据结构**。
  2. `WorkGrant.memberPackPolicy`（仅 Host 本地存储，不入云端 `register` JSON）与 `TaskRecord.externalDispatchBinding` 均为**加法可选字段**；旧台账、旧会话、旧 `060_reports` 与已发布历史工单原字节兼容只读；由于 `ExternalDispatch.control()` 对 `kind === 'cancel'` 豁免 `externalDispatchAllowed` 拦截，回退后已发布的云端工单仍保留只读查看与发送 `cancel` 终止资格的能力，绝不用旧快照覆盖新成果。
  3. 仅修补 CE-02/CE-04/UI 提示（方案 A 部分）为单向安全加固，回退特性开关时不撤回安全修复。

---

## 7. 需用户明确决策的 7 个问题（`D01–D07`）

在用户对下列决策及本包三件（spec / tasks / Demo）给出明确确认前，**禁止实施任何受影响的产品代码放权**。

| 编号 | 决策问题 | 可选方案 | 推荐与理由 |
| --- | --- | --- | --- |
| **D01** | **整体路线选择** | `A` 维持禁止 + 准确提示与漏洞收口；<br>`B` Host 冻结外派窄出口 + 个人账号工具继续禁用；<br>`C` 完整企业四层协作权限模型（`grantAuthority` 全治理） | **推荐 `B`**（以 B1 起步，保留前向升级 C 的结构）。直接解决消费项目使用任务市场的真实诉求，同时不开放任意个人账号出站，工程与操作负担最均衡。 |
| **D02** | **受限消费项目的准入分层（仅选 B/C 时适用）** | `B1` 仅开放 `deny-detail`（无明细读取权）项目，继续禁止 `allowlist` 明细项目外派；<br>`B2` 同时开放 `deny-detail` 与 `allowlist`（但 `allowlist` 禁用 Agent `external_work_propose`、强制人工起草 + 本地告警提示，且默认联用 `D04-B`） | **推荐 `B1`**。`deny-detail` 从源头消除了 `020_clean` 明细进入上下文的可能；`allowlist` 的自由文本侧信道在技术上无法机械证明零外泄，宜先保守禁行，待需要时再经独立确认开启 B2。 |
| **D03** | **受限任务的默认披露摘录（`disclosures`）边界** | `D03-1` 仅支持零摘录（`disclosures` 恒为空）；<br>`D03-2` 默认零摘录，仅允许勾选经 `read-definition` 授权且标明可外发的口径定义（排除 `cite-summary` 数值与一切明细）；<br>`D03-3` 允许勾选 `read-definition` 及已授权 `cite-summary` 汇总正文 | **推荐 `D03-2`**（或更保守选 `D03-1`）。`cite-summary` 常含门店/企业敏感经营数字且属“内部引用权”，绝不应自动等同于外发 GitHub 许可；口径定义若经明确筛选和逐字节预览，则既实用又可控。 |
| **D04** | **是否要求原权责维护主体（`grantAuthority`）预先为消费项目开启外派开关？** | `D04-A` 不要求（按本机任务用户在抽屉逐字节确认即可，与普通任务体验一致）；<br>`D04-B` 要求由 `grantAuthority` 在 Studio 三层资源授权中为目标项目勾选“允许受限外派”（单次开启，日常免重复审批） | **推荐 `D04-B`**（单人本机 `B1` 自用为主可选 `D04-A`；若选 `D02=B2` 则默认要求 `D04-B`，若仍选 `B2+D04-A` 须单列接受残余风险）。`D04-B` 只需维护人在授项目权限时勾一次，不增加日常查询或单次外派审批负担，又能守住企业权责归属。 |
| **D05** | **受限任务的出站触发与 Agent 外派工具面** | `D05-A` 保留原 Agent 自主调用字节锁死的 `external_work_publish`（异字节零出站）+ `external_work_read`/`external_delivery_read`/`external_delivery_review`；<br>`D05-B` 进一步收窄：用户抽屉确认后由 Host 直接按冻结模板发布，受限 Agent 仅保留只读与核验工具（`external_work_read`/`external_delivery_read`/`external_delivery_review`，零写类外派工具） | **推荐 `D05-A`**（更严格安全偏好可选 `D05-B`）。在 v2 模板逐字节锁死且 `control` 剥离 `review.reason` 的前提下，`D05-A` 保持一期“原 Agent 自主推进外派”的一致架构；若希望受限 Agent 连触发发布时机都不可控，则选 `D05-B`。 |
| **D06** | **会员包授权被撤回/过期时，对既有进行中外派的处理方式** | `D06-A` 立即本地冻结（清缓存、停续接、禁新发布/补充），并**保留显式一键“发送云端取消”按钮**由用户触发（零静默外呼）；<br>`D06-B` 立即本地冻结，并由 Host **自动发出已冻结的云端 `cancel` 控制请求**以尽快终止云端 active `claim`（失败/未知保持 `cancel_pending` 待核） | **推荐 `D06-A`**（更强调及时停 claim 可选 `D06-B`）。`D06-A` 严格遵守“无隐式自动网络外呼”原则，且界面醒目提示一键取消；若用户希望撤权即刻自动发云端 cancel，可在 D06 选 B。 |
| **D07** | **建设 owner 项目（无 `subjectGrants` 时当前豁免）的边界** | `D07-A` 维持现行合同不变，仅在抽屉增加“本项目为企业资产建设主项目，含完整未过滤资料，请审慎核对出站预览”提醒；<br>`D07-B` 将建设 owner 一并纳入与消费项目相同的外派窄出口与个人账号工具隔离约束 | **推荐 `D07-A`**。避免破坏既有建设主项目的测试与工作流，同时以显式提醒消除盲区；若企业要求所有关联企业项目统一受控，则选 `D07-B`。 |

---

## 8. 确认后实施的正反验收清单（`MPD-01`–`MPD-16`，全部待确认后执行）

> 以下条目仅在用户明确确认上述设计及 `D01–D07`、并在 Issue #170 追加实施授权与冻结版本后生效。

| ID | 类型 | 可观察验收条件 |
| --- | --- | --- |
| **MPD-01** | 安全收口（A/B/C 必做） | 受限项目调用 `GET .../disclosure-candidates` 与 `GET .../asset-candidates` 在方案 A 下返回 403/空阻断，在方案 B/C 下严格按三层授权与外发白名单交集过滤；无 `cite-summary`/外发许可的内部汇总材料正文与未授权资产目录绝不出现（关闭 CE-02）。 |
| **MPD-02** | 安全收口（A/B/C 必做） | `externalDispatchProfile` 与 `externalDispatch` profile 回调在咨询缓存前始终实时核对 `memberPack.getProjectToolScope(projectId)` 并覆写/删除脏缓存，且 `retireProjectPermission(projectId)` 与新建会员包同步清理 `externalProfileByTask`；任意内部/HTTP 路径不再读到陈旧 `externalDispatchAllowed: true`（关闭 CE-04 缓存缺口）。 |
| **MPD-03** | 通道隔离（B/C） | 受限任务即使启用了 Host 外派传输绑定，`taskServiceEligibility.supported` 仍为 `false`，`PUT /service-connections/github` 仍返回 `403 service_profile_restricted`，`ProjectAgent` 活跃工具中零 `service_*` 个人账号工具（关闭 CE-03）。 |
| **MPD-04** | 通道隔离（B/C） | 绕过 `WorkGrant` 直接以受限任务身份调用 `ServiceConnectionManager.port` 或 `service-connection-dialog` 一律拒绝；Host 传输仅接受 `ExternalPublisher` 与 `ExternalCloudPull`，且 10 处 `server.ts` 绑定接缝及凭据断开/轮换失效逻辑统一经单一 Host 解析器工作。 |
| **MPD-05** | 分层准入（B/C） | 按 D02 决定：B1 下 `deny-detail` 可经窄出口授权外派，`allowlist` 保持 `403 external_profile_forbidden`；若选 B2，`allowlist` 强制禁用 `external_work_propose`、需人工输入并运行本地敏感特征提示（不冒充零泄漏证明）。 |
| **MPD-06** | 披露与预览（B/C） | 授权抽屉默认零摘录，展示 `renderExternalWorkIssue` 逐字节完整出站预览（严格符合 ` ```optracall-work/v2` 与 `REGISTER_KEYS`，不向云端 register 注入未登记键），明示自由文本须人审且已发不可追回；`010_draw`/`020_clean`/未授权摘要永不进入候选；发布时篡改 1 字节以 `409 external_publication_disclosure_conflict` 零出站拒绝。 |
| **MPD-07** | 撤权联动（A/B/C） | 撤回或过期会员包授权后，立即暂停 `externalResume`、阻断 `POST .../resume-resume` 与 `taskAvailable` 续接、按 `memberPackPolicyFingerprint` 阻断新授权/发布/非 cancel 控制、`externalCloudPull` 不再触发续接；`ExternalDispatch.control()` 对 `cancel` 显式豁免 `policyFingerprint` 与 `externalDispatchAllowed` 拦截，确保云端 `cancel` 可发出终止 claim，且界面诚实显示已发内容不可追回。 |
| **MPD-08** | 交付回流安全（B/C） | 外部交付经 `external_delivery_read` 只读保全字节，不自动执行代码，原生记录 `userQuoteEligible: false`，不覆盖锁定 `060_reports`，不扩大 `memberPack` 明细读取权或自动成为正式资产。 |
| **MPD-09** | 建设 owner 与普通项目回归 | 建设 owner 项目按 D07 决定工作且已有测试无退化；无企业/无会员包的普通项目完整保留 v0.5 外派与个人连接能力。 |
| **MPD-10** | UI 一致性与无死循环 | 任务右栏、抽屉、外部协作页、设置页消除死循环提示；1440×1000 / 1024×900 / 390×844 亮暗可读、无横向溢出、焦点圈定与 Escape 返回准确；严格通过第 4 节逐项矩阵与 PR 前真实产品截图用户确认。 |
| **MPD-11** | 普通查询零退化 | 受限任务内普通 `studio_assets`、`read_semantic_context`、`read_input`、`write_report` 查询无需新增逐条审批；无 GitHub 连接时内部完成 100% 可用且零出站。 |
| **MPD-12** | Runtime 与官方包 | `npm run check:agent-sessions` 通过；官方 Pi `1.4.0` / MCP SDK `1.32.2` 无改动、无方法覆写；Interface v3（若窄化 `externalWork` 动作则按 IN06 同步 `docs/agent-session-integration.md`）与既有消费者（普通任务、需求梳理、独立核算、SAP、M4/M5/M6）全量回归通过。 |
| **MPD-13** | 兼容与安全回退 | 启用回退开关（关闭受限外派）后，旧台账/历史工单只读兼容、云端 `cancel` 因 `control()` 豁免仍可发出、受限新外派回退为 403，且 CE-02/CE-04 安全收口保持生效；不用旧快照覆盖新成果。 |
| **MPD-14** | 四原则专项复核 | 非作者独立复核覆盖 Host/Agent 职责边界、Pi 复用、人操作负担与不可证明边界，零“以零摘录冒充零外泄”措辞。 |
| **MPD-15** | 平台与未验证诚实标记 | Linux 缺 `sandbox-exec` 限制、真实 GitHub 账号/Actions 联调、真实模型与 macOS 实机分别标注 `NOT_RUN`（无对应授权时不伪造通过）。 |
| **MPD-16** | 工程交付门禁 | 实际候选完成 `npm run check`、`npm audit --audit-level=high`、非作者复核、真实产品截图用户确认、PR head CI 与 `main` push CI，使用 `Refs #170` 禁止自动关单。 |
