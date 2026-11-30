# v0.5 冻结页面 → 生产实现映射 · 2026-11-29

基准：`7cc59ea57d16848667d3f743d37c743dfb5650d1` 上 spec/tasks/ui-demo（摘要见[阅读回执](evidence/implementation/reading/receipt-2026-11-29.md)）。开工候选：`4efe7ae0f7d59fcb4e1ca0da18114b83de236898`，产品实现与 `2f6907b` 相同。以下均为拟实施映射，不表示已经完成。

## 1. 页面与真实数据接线

| 冻结页面/状态 → 视觉与交互要求 | 当前产品差异（源码＋真实基线） | 拟修改生产组件与真实数据接线 |
| --- | --- | --- |
| 首页：180px 侧栏、日常工作台、保留原工作；无外派收件队列 | `WorkspaceHome` 保留真实首页，当前没有 v0.5 本地 MCP 入口；Demo 的合成卡不可搬运 | `WorkspaceHome.tsx`/原首页模型只保留真实工作、Case 和原有基础入口；本地资产入口接当前 project/task，不加首页云端队列或模拟状态。基线 `baseline-001` |
| 项目：六类 Task 各自用途、报告/草稿状态与入口 | 原项目/任务权威已有；旧外派状态混在通用工作卡中 | 原 Project/App 任务表接六类真实 assignment；摘要从迁移后的 ExternalWorkStore 按准确 project/task 投影，旧 work 标“旧版工作，待核对/迁移安排” |
| Case 四页签与准确来源返回 | main 已有四页签/事项/范围；旧候选 Case 外派 inset 仍按旧状态 | 保留原 Case 组件与 `assignment.issue` 匹配；只替换为 v2 云端快照＋本地核验摘要，不改轮次、人的回应、目标实绩；继续保存来源 tab/scope/focus |
| Task 对话：page-head→归属横条→四 tabs→主列＋310px 右栏 | `TaskViewChrome.tsx:21-80` 已有骨架；真实基线默认文件检视栏挤压布局，标题/内容宽度与 Demo 不同 | `App.tsx:1205-1290`、`external-dispatch.css:165-228`：默认文件栏不得挤压冻结布局；1440/1024 保持 180/310，390 单列；真实聊天、配置、草稿、native 不变。基线 `baseline-001/002` |
| 报告与草稿 | `TaskReportDesk`、`TaskDraftDesk` 已有原工具；Demo 明确外部接受不覆盖原报告/UNKNOWN | 复用原保存/历史接缝；接受外部片段只通过原 Agent 原工具新增/修订任务成果，不把 ExternalDeliveryRef 伪造成 native，不串写 Case/正式资产 |
| 右栏工作方式＋本任务保留 | `TaskWorkModeCard.tsx:73-99` 已有双选择；执行者仍显示“通用 Agent 集合”，保留卡第三项是 Case 而非本地资产 | 更新工作卡为真实 v2 状态/上次拉取时间；未授权保持内部主按钮与 GitHub 次按钮；保留卡接原报告、原草稿和新的内部本地资产页，不删 Case 来源返回 |
| 授权抽屉：540/全宽、goal/scope/forbidden/criteria、企业名、可信仓库/账户、确切 disclosures、期限额度、autoResume | `ExternalDispatchDrawer.tsx:60-217`：scope 只读、forbidden 空、generic-agent、企业文本框、资产 ref 当外发、autoResume 固定 true，仍有 WB select；候选读取失败静默为空 | 重构该抽屉及 `external-dispatch-client`/Host grant input：四段可编辑；企业按原关联名称默认/选择，服务器 ID 绑定；仓库/账户从可信连接选择；disclosures 为确切正文＋版本/hash 且允许零项；autoResume 默认 true 可关；读取失败明确错误/重试；取消零出站；删除 WB 选用入口 |
| 授权只读快照 | `ExternalGrantSnapshotDrawer` 已是只读，但数据是旧 grant/assetRefs | 复用抽屉与焦点基础设施，改为冻结 revision 的完整授权及确切外发摘录；0 表单控件；已发内容不可追回、费用/期限/autoResume 如实 |
| Issue 预览与 v2 机器段 | 当前只有 publication operation/status 预览，没有冻结授权正文和 v2 action 示例 | 在 ExternalWorkPanel 增加只读预览，正文来自 ExternalPublisher 实际将发内容；机器段支持 `optracall-work/v2` protocol/action/workId/revision/requestId 及各动作字段；principal 只取 GitHub envelope 稳定 ID |
| 工作页顶部：发布回执＋一键拉取＋上次时间/尚未拉取＋非实时 | `ExternalWorkPanel.tsx:120-234` 当前是“一段工作”＋Host 台账自动续接，ExternalInbox 默认轮询；无手动同步事务/取消/旧响应保护 | 重排为该冻结骨架；新增 manual sync client/route → 原 connector 单次有界读取 → 可信云端快照/事件去重 → 本地 projection/watermark；启动/打开/焦点/网络/计时器不拉取；失败保旧快照/时间 |
| 领取待开工 vs 执行中 | `externalWorkStatusView` 仅按 active claim 显示执行中，不能表达 claim-pending/claimed/running 分层 | 从云端可信 commit/seq/request/action 投影；claim 确认只显示已领取待开工，start 回执才执行中；普通评论/assignee/关单无效 |
| 工作详情：云端快照与本地保全/核验分区 | 旧 Host 台账把发布/领取/交付/验收混成单一时间线 | 新投影保存 cloud acceptedAt/stateCommit/seq、local pulledAt/preservedAt/review；控制请求 pending 与后续手动拉取确认分开；UNKNOWN 只读核定不盲重发 |
| 交付页：正文/文件、云端接收与本地保存时间、接受/补充/不接受 | `ExternalDeliveryPanel.tsx:82-217` 只显示 manifest/facts，正文仍靠 Host 私有 storage 引用；缺 v2 准时/晚拉分区和单次核验 | 改为 current/previous delivery 卡；原 connector 读评论正文（≤64KiB）及固定 commit 文件（20MiB/件、50MiB 总、20 件、sha256）；本地原子保全；`external_delivery_read` 按 deliveryId 分页返回真实正文/文件片段；手动单次核验受 busy/暂停/配置约束 |
| 本地资产 MCP 目录：内部可读、准确版本/来源/图/Skill 同包参考 | `ExternalAssetAccessPanel.tsx` 是旧“外部获准资产＋受保护远端入口”，语义和权限都不适用；正式启动没有内部 MCP 目录 | 新增本功能最小组件（拟 `LocalAssetMcpPanel.tsx`）并接原 App 内部资产入口；Host 自动管理本地 MCP，原 Task 真实请求/响应；复用 SemanticContextService/ReadPort、graph capability/runToken、Studio/原 Store、Pi Skill 固定包；旧 ExternalAssetAccessPanel 仅旧工作历史 |
| 资产错误：未就绪/读取失败/真实空/版本缺失/撤回分开，可重试 | 旧候选读取 catch 为空，无法定位；无内部状态路由 | UI 显示 typed fault 与重试，不静默空；读取前/返回前复核 owner/profile/current run；受限 profile 原子集，失败可继续原工作，无强制查读步骤 |
| 设置：GitHub、云端接单器、本地 MCP、后续范围四区 | `ExternalDispatchSettings.tsx:28-78` 仍是“GitHub＋资产工作 MCP”与 WB 可选适配；真实基线无云端接单器/本地 MCP 区 | 重构为 GitHub 状态＋受审 workflow/ref/writer/version 就绪/一次性接入/失败；本地 MCP 自动管理状态/重试；WB/第三方远端资产 MCP 仅后续说明且不可启用；不提供模拟安装按钮或权限变更 |
| 取消/补充/迟到/冲突/超范围 | 旧取消立即按本地取消展示；幂等只覆盖部分字段 | 控制请求先提交 pending，云端 CAS 确认后更新；接受/拒绝/取消/到期/撤权终止旧 claim/资格；同键全内容 hash，变 facts/文件/来源/revision/claim/epoch 冲突；迟到隔离，UNKNOWN/额度保留 |
| 三宽亮暗、键盘/焦点/返回 | 540 抽屉和焦点框架可复用；`external-work-grid` 1130 即单列、Task 1023 即单列，与冻结 1024 双栏边界需实测修正 | `external-dispatch.css` 按 1440/1024/390 亮暗逐片同视口对照；背景 inert、首焦点、Tab 圈定、Escape 返回触发；移动汉堡/表格容器滚动，无 body 横溢 |

## 2. 设计令牌落到生产样式

- 沿用生产相近语义变量，不复制 Demo 的 sessionStorage、合成人物或业务数据。目标视觉令牌：亮 `canvas #f7f5fa / surface #fff / ink #292636 / muted #81758e / line #e9e2f3 / purple #7850d0 / soft #f0eaf9`；暗 `#201b2a / #282232 / #f2edf8 / #c4b5d3 / #44364f / #b296f4 / #3b2e51`。
- 桌面骨架：rail 180；shell margin-left 180；topbar 58；Task 右栏 310；主间距 17–20；卡片 radius 12；抽屉 540；正文 14/1.6、次要 12、pill 10、页标题 27/650。
- 响应式：1024 保持双栏与可读标题，390 单列、抽屉全宽；隐藏 rail 后必须用真实移动工作区菜单，不以整页横向滚动代替容器滚动。

## 3. 后端与协议最小接缝（与 UI 同源）

1. **v2 工单协议**：`external-work-types.ts`/新 v2 类型固定 action、work/revision/request、claim/epoch/lease、facts、delivery manifest、可信 envelope 和 state commit/seq/writer/version 证明；评论编辑/删除不授新权。
2. **台账迁移与回退**：`external-work-store.ts` 原位兼容旧 schema；新本地 projection 不争当云端 claim 权威；旧 remote MCP work 不重发/重放。回退代码能读新增记录或明确不支持并保留数据，不用旧快照覆盖。
3. **本地 MCP**：优先现有 Pi 本地 stdio 注册；Host-bound 资格若需 IPC，仅转发绑定 owner/current run 的获准调用，模型参数不能指定 owner/任意根。不得覆写官方 McpServer `registerTool`（R2-06）。
4. **GitHub 原 connector**：`service-connection-manager.ts` 只加 Host-only 单次有界读取与固定 commit 字节读取，不伪造前台 tool context；发布/修订先持久再出站，UNKNOWN 只读核定。
5. **云端接单器**：受审 workflow＋隔离 handler；专用受保护 ref 基于旧 tip 单父提交、`force=false` 真实 CAS；先持久再回执；丢 ACK 核定、事件补扫去重、写者/版本证明。只开发和隔离验证，实际安装/权限/ref 均 NOT_RUN。
6. **原 Agent 续接**：`external-resume.ts` 只在手动拉取到新保全交付后通知；拉取本身零模型；同 owner/native、providedContext 非用户原话；autoResume false 或 busy/暂停时保留待处理，手动单次不改后续授权。

## 4. 四原则与禁止事项

- Host 只做身份、权限、连接、CAS、同步、字节保存、取消/状态与展示；不以测试计数、文件存在或固定流程代替原 Agent 专业判断。
- 原 Agent 可零次/多次查本地资产、选择方法与工具、接受/补充/不接受并用原工具保存；不强制固定 MCP 查询顺序。
- Pi 1.4.0 / MCP SDK 1.32.2 原包原版本，复用统一 project-tasks owner/native/会话与 Skill；无第二 Runtime、无全局 Agent 队列、无官方对象/方法/原型覆写。
- 默认沿当前项目/企业/可信连接与合格资料；不让用户填 UUID、端口、证书、claim 字段或手工搬运正文。
- 不实现/启用 WB 自动触发、第三方资产 MCP、云端资产库/同步、飞书邮箱完整外派、远程 Skill 计算、正式资产写入。

## 5. 每片视觉与行为验收

- 每个受影响切片完成后，主会话用同一 1440×1000、1024×900、390×844 和可比较状态查看 Demo/真实产品原图；记录页面、状态、候选 SHA、入口、时间、数据差异和未解决差异。
- 文字存在、API 200、测试总数和 CI 不能替代视觉对照；实际生产路径必须验证真实数据接线、权限、取消、保存/恢复。
- 最终只由领取方做作者侧预检并交回 PM；开 PR 前真实产品截图展示/用户确认、最终独立复核、PR/CI/合并/结案均由 PM 组织。
