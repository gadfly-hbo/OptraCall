# E09 按冻结 Demo 对齐真实产品 UI 实施结果 · 2026-11-30

状态：**作者侧切片 GREEN，待独立复核**。本切片只有隔离工程证据（真实 `createHost` 路由 + esbuild/vm 组件挂载 + 合成台账视图，绝不访问真实公网/GitHub/真实模型），不构成 AB06/AB18/AB19 的最终通过。**同视口（1440/1024/390 亮暗）Demo↔真实产品视觉对照由主会话完成后另行记录，本作者侧不宣称视觉一致；真实数据下的 1024×900 双栏与 390×844 单列浏览器实测 = NOT_RUN（本切片以 CSS 静态断言证明断点规则，未起浏览器）。** 未执行 git commit（实现者是唯一写入者，交回主会话审阅）。

## 1. 范围与候选

- 任务：Issue #155 v0.5 E09（tasks.md 第 28 行）。依据冻结 spec §9（L155–161）与 AB06/AB18/AB19、`ui-implementation-mapping-2026-11-29.md`（§1 第 17–26 行、§2 设计令牌、§4 禁止事项）、冻结 Demo `ui-demo.html`（`workPage`/`deliveryPage`/`settings` 骨架，只读）。
- 起点 HEAD `c3b6812fa5bcb4c641e52870f92068fd093c7b46`（E08 已提交）；本切片为工作树未提交改动。
- 实施方式：按工程规范由「SDD·TDD 实现者」子代理先写测试取真实行为 RED，再最小实现转 GREEN。冻结三件（spec/tasks/ui-demo.html）未改；`src/agent/*`、`src/host/cloud-work-receiver/*`、`external-cloud-*`、`external-resume.ts`、Pi/MCP 官方包未改；`App.tsx` 无需改（面板 props/签名不变，tsc 通过）。
- 文件：
  - `src/host/ui/external-dispatch-client.ts`：加法——`pullExternalWork`（POST …/works/:id/pull，signal 透传，断开即取消）；`ExternalWorkSummaryV2Entry`/`ExternalTaskSummaryV2`/`ExternalDeliveryPreservationEntry`/`ExternalCloudPullOutcome`/`ExternalResumeOutcome` 类型；`cloudPullFailureText`（15 个失败/取消枚举→中文）、`resumePendingText`（pending 原因→中文）、`cloudPhaseView`（phase→主状态文案＋tone，claimed=已领取，待开工 与 running=执行中 分开）、`preservationLabel`（已保全/未保全/仅链接/待核/失败〈原因〉）、`localTime`（zh-CN 24h）；`readTaskExternalDispatch` 返回 `pull:{mode:'manual',polling:false}`；`resumeExternalResume` 返回含 `resume`；settings 类型加 `cloudReceiver?`/`localMcp?`/`core.github.repositories?`；`sync_in_progress`/`host_closing` 错误文案。
  - `src/host/ui/ExternalWorkPanel.tsx`：重写为冻结 `workPage` 骨架——① 顶部「GitHub 进展快照」卡（发布回执、一键拉取/同步中禁用/取消、上次成功拉取时间＋「仅代表该次记录，非实时」/尚未拉取、失败·取消原因中文＋重试＋保留旧快照与时间）；② 云端快照分区（主状态/principal/修订/lease/commit·seq/acceptedAt/证明状态，unproven 如实「证明不可得，待核」）；③ 本地保全与原任务核验分区（每交付 preservation/pulledAt 与云端 acceptedAt 分开/late 标记/核验结论/正文前 200 字折叠/「用原 Agent 核验此交付」→ resume-resume 单次、pending 如实、不自动重试）；④ GitHub Issue 预览与交接规则（只读 publicationTemplate/issuePreview 的 plain-text `<pre>`，v2 register 字段可见，无 dangerouslySetInnerHTML）；legacy（无 protocol）work 标「旧版工作，待核对/迁移安排」且无拉取按钮；删除旧「三个边界/双状态格/工作交接与回执」结构；打开/聚焦/定时器零自动拉取。`externalWorkStatusView` 导出保留不变（tone 系统）。
  - `src/host/ui/ExternalDeliveryPanel.tsx`：加法——current/previous 交付卡在既有保全事实上增加「云端正式接收（acceptedAt·commit·seq）」与「本地保存（pulledAt）」分开行、真实评论正文 plain-text 折叠、link-only/无正文如实「本交付没有已保全的评论正文」；文件清单只出 logicalPath/sha256/bytes，绝不渲染 relativePath；不提供代替核验的按钮（核验结论只由 review 决定显示）。
  - `src/host/ui/ExternalDispatchSettings.tsx`：重写为冻结四区——① GitHub 外派连接（真实 status/账号/仓库范围）；② GitHub 云端接单器（ready/reason 中文＋「一次性接入由维护者完成，产品不提供安装/权限变更按钮」＋workflow 路径/ref/受审版本仅 ready 时显示，卡内零按钮）；③ 本地语义与分析资产 MCP（Host 自动管理声明＋最近会话 tools/clientCalls/serverHandlerCalls 或 failure＋「重试」只提示在原任务重新发起、零出站；无会话→「尚无会话记录」）；④ 后续范围（WB 自动触发/第三方本地·远端资产 MCP/云端资产库·同步/飞书·邮箱完整外派/远程 Skill 计算/正式资产写入——仅说明，远端 MCP「不可用（本期延期）」，零可启用开关）。删除 WB 可选适配卡与「资产工作 MCP」旧文案。
  - `src/host/ui/TaskWorkModeCard.tsx`：未授权保持内部主按钮＋GitHub 次按钮；已授权 v2 显示真实云端主状态（cloudPhaseView）＋上次拉取时间/尚未拉取（「本地记录，非实时」）；legacy 标注不拉取；保留卡（TaskRetentionCard）原样不动。
  - `src/host/ui/external-dispatch.css`：`external-work-grid` 断点 1130→1023（1024 保持双栏主列＋320px，仅 <1024 单列）；新增 `.ed-sync-heading/.ed-time-split/.ed-delivery-row/.ed-body-pre` 全部用现有令牌（--surface/--line/--muted/--accent-wash/--focus），亮暗随主题；工作页/设置页 button·summary 可见 focus。
  - `src/host/server.ts`（仅加法）：summary 路由每 work 附 `protocol`（grant 精确匹配才出）、`publicationTemplate`（`externalWorkPublicationTemplate` 同源渲染，null 如实）、`issuePreview`（已发布修订用同一渲染器逐字节复现，仅 sha256 与发布回执 bodyHash 一致才暴露，否则 null）、`deliveryPreservation` 增 `pulledAt`/`cloudAcceptedAt`/`review`/`bodyPreview`（前 200 字），绝不出 relativePath/dataRoot；settings 路由附 `cloudReceiver`（ready 才带 workflow path/ref/reviewedCodeSha）与 `localMcp`（taskState 观察到的最近会话 capabilities.localAssetMcp，无则 null）；不改任何已有路由语义。
  - 测试：新增 `tests/external-work-panel-v2-ui.test.ts`（21）、`tests/external-delivery-panel-v2-ui.test.ts`（5）、`tests/external-settings-v2-ui.test.ts`（6）；改 `tests/external-dispatch-ui.test.ts`（2 处旧文案断言）、`tests/external-delivery-ui.test.ts`（2 处旧设置分区断言）——见 §2「既有测试改动清单」。

## 2. TDD 证据

- Work RED：21 用例 **19 fail**（真实行为失败：无拉取按钮/无上次时间/无云端快照分区/无本地保全分区/legacy 无标注/无 Issue 预览/CSS 仍 1130 单列/summary·settings 缺加法字段），2 pass（未授权卡与 390 容器规则已成立）[logs/e09-work-red.log](logs/e09-work-red.log)。→ GREEN **21/21** [logs/e09-work-green.log](logs/e09-work-green.log)。
- Delivery RED（对原始组件、修正后 harness）：5 用例 **3 fail**（无云端接收/本地保存分开行、无真实正文、link-only 无诚实空态），2 pass（review 驱动与 previous/late 隔离在旧组件已成立，为回归保护）[logs/e09-delivery-red.log](logs/e09-delivery-red.log)。→ GREEN **5/5** [logs/e09-delivery-green.log](logs/e09-delivery-green.log)。
  - harness 更正（如实记录）：delivery 面板用子函数组件（DeliveryCard/ManifestSection/ConclusionCard），初版 `nodes/text` 未调用函数组件导致误 RED；改用 `external-task-layout.test.ts` 的函数调用型 `nodes/text` 后对原始组件取得真 RED（3 fail）。这是测试 harness 修正，未削弱任何产品断言。
- Settings RED（对原始组件）：6 用例 **6 fail**（旧结构无四区/无一次性接入文案/无 Host 自动管理/无 remote MCP 延期/无 workflow-ready 门控）[logs/e09-settings-red.log](logs/e09-settings-red.log)。→ GREEN **6/6** [logs/e09-settings-green.log](logs/e09-settings-green.log)。
- 既有测试改动清单（只改明确断言被删旧文案的断言，行为意图保留）：
  1. `tests/external-dispatch-ui.test.ts` 「dispatched work renders…」：旧断言 `GitHub 通信/证据`、`三个边界`、`工单/GitHub`、`远端 MCP/两组权限`、`验收/原任务 Agent`、`工作交接与回执`、`暂停本 Task 续接` → 改为断言冻结 v0.5 骨架（`旧版工作，待核对/迁移安排`、`云端与本地分开`、`已拉取回执与本地处理记录`、`暂停原任务核验`），保留 `一段工作，始终回到原任务`/`Issue #42`/`外派授权已确认`/`executor-a`/查看本次授权→drawer 的行为断言（该 fixture 无 protocol→legacy 路径）。
  2. `tests/external-dispatch-ui.test.ts` 「paused auto-resume…」：按钮断言 `恢复本 Task 续接` → `恢复原任务核验`；`自动续接已暂停` 保留。
  3. `tests/external-delivery-ui.test.ts` 「settings partition: core four rows/optional three rows」（2 个）：旧断言 `基础路径`/`资产与工作 MCP`/`可选适配`/`WorkBuddy`/`API/在线`/`Connector`/`禁用`/`3 次` → 改为断言 E09 冻结四区（`GitHub 外派连接`/`GitHub 云端接单器`/`本地…资产 MCP`/`后续范围`/`一次性接入由维护者完成…`/`Host 自动管理`/`尚无会话记录`/`不可用（本期延期）`），并断言旧 WB 卡与旧文案已移除（`!可选适配`、`!资产与工作 MCP`、`!模拟`、`!已就绪`）。
  - 说明：`external-delivery-ui.test.ts` 未在简报「允许修改测试」显式清单内，但简报总则「既有 UI 测试若因文案/结构变化而失败，只改那些明确断言旧文案的断言，并在回报里逐条列出」适用；这两个 settings 测试断言的正是 E09 合同项 6 强制删除的旧文案，不改则最终门禁 `node --test tests/external-*.test.ts` 无法通过。delivery/assets 面板测试因本切片是加法式改动全部原样通过（未改）。

## 3. 覆盖矩阵（按实现简报行为合同 1–9）

| 合同 | 实现与用例 |
| --- | --- |
| 1 工作页顶部（回执＋一键拉取＋上次时间/尚未拉取＋非实时；同步中禁用；失败/取消中文＋重试＋保旧；legacy 标注；零自动拉取） | work-panel 用例：published receipt+manual pull+尚未拉取+zero auto-pull（挂载/等待 40ms 零 POST）；last success 显示本地时间＋「仅代表该次记录，非实时」（并逐字校验无裸「实时」）；syncing 禁用＋取消＋恰好一次 POST 到 …/works/work-1/pull；failed(account_changed) 中文＋「旧快照和时间保留」＋上次时间不清空＋重试一次；cancelled 与 failed 分开、诚实；legacy 无 protocol→「旧版工作，待核对/迁移安排」＋零拉取按钮 |
| 2 云端快照分区（七类主状态；claimed≠running；principal/修订/lease/commit·seq/acceptedAt；证明 verified/unproven〈原因〉/invalid〈原因〉） | work-panel：claimed→「已领取，待开工」且不含「执行中」＋principal/lease/commit/seq/acceptedAt/「写者与版本证明已核验」；running→「执行中」且不含「已领取，待开工」；unproven→「证明不可得，待核（state-ref-missing）」且全页无「就绪」；invalid→「证明无效（writer-proof-mismatch）」 |
| 3 本地保全/核验分区（preservation 文案；pulledAt 与云端 acceptedAt 分开；late；核验结论；正文前 200 字折叠；「用原 Agent 核验此交付」→resume-resume；busy/暂停按钮可用、pending 如实、不自动重试） | work-panel：preservation 已保全/失败（content_hash_mismatch）/仅链接＋「本地拉取：…」与「云端接受：…」分行＋「云端已判迟到」＋「核验结论：需补充/待核验」；正文预览恰好 200 字、无 dangerouslySetInnerHTML；核验按钮 POST resume-resume 恰好一次、pending(busy)→「原任务正忙」＋「保留待处理」＋「已跳过 1 条」、等待 30ms 不自动重试 |
| 4 Issue 预览与 v2 机器段（只读 publicationTemplate；可读授权＋register 机器段；claim/deliver 只展示字段名与规则、不伪造 requestId） | work-panel：publicationTemplate plain-text `<pre>` 渲染，`optracall-work/v2`＋protocol/action/workId/revision/projectId/taskId/repository/publisherAccountId/allowedGitHubAccounts 逐字段可见＋「不伪造 requestId」＋无 dangerouslySetInnerHTML＋无 input/textarea（只读）；无模板→「当前修订没有待发布模板；已发布正文以发布回执与授权快照为准」。server：issuePreview 仅 sha256 与发布回执一致才暴露 |
| 5 交付页（current/previous 卡；云端接收与本地保存分开；正文/文件清单不出 relativePath；review 决定显示、无代替核验按钮） | delivery-panel：「云端正式接收：…commit…seq 9」与「本地保存：…」分行；正文可读、文件出 logicalPath/sha256/bytes、全页不含 `external-delivery/work-1`（relativePath）；accepted review 文案来自台账、无任何「接受/不接受/需补充/核验此交付/代替核验」按钮、全页零 POST；previous(missing_pieces) 与 late 隔离保留；link-only 无正文/无本地时间如实 |
| 6 设置四区 | settings：四区标题齐备＋WB 可选适配卡与「资产与工作 MCP」旧文案已删＋无「模拟」；② 「一次性接入由维护者完成，产品不提供安装/权限变更按钮」＋卡内零按钮＋workflow 仅 ready 时显示（not-ready 无 workflow 字样）＋未就绪保留 reason；③ 「Host 自动管理/随原任务会话启动/无端口·证书配置」＋运行态 tools·clientCalls·serverHandlerCalls＋failure 保留原因＋「重试」只提示「在原任务重新发起」且零出站＋无会话→「尚无会话记录」；④ WB 自动触发/第三方本地·远端资产 MCP/云端资产库·同步/飞书·邮箱/远程 Skill/正式资产写入全列＋远端 MCP「不可用（本期延期）」＋卡内零 button/input/select；① verified→账号＋仓库范围。host 路由：settings 加法 `cloudReceiver={ready:false,reason:'cloud_receiver_not_configured'}`、`localMcp=null`（无会话） |
| 7 Task 右栏工作方式卡 | work-panel(card)：未授权→内部 primary＋GitHub secondary；已授权 v2→真实主状态（running→「执行中」）＋「上次拉取：…；本地记录，非实时」；never pulled→「上次拉取：尚未拉取…」；卡自身零 POST。TaskRetentionCard 未改（原报告/原草稿/Case 来源返回保留） |
| 8 响应式与可访问性（1024 双栏、<1024 单列、390 无横溢、可见 focus、令牌色） | work-panel(css)：`.external-work-grid` 基础 `minmax(0,1fr) 320px`；唯一 narrow-collapse 媒体查询 ≤1023 且为单列（1130 断点已移除对该 grid 的作用）；`.external-work-scroll overflow:auto`＋`.ed-stack min-width:0`＋`.ed-table-wrap overflow-x:auto`（390 容器滚动、body 不横溢）；`focus-visible … var(--focus)`；`max-width:620px` 窄屏规则保留 |
| 9 文案真实 | 全切片：无裸「实时」（每处均「非实时」）；unproven 绝不标就绪；无模拟开关/安装按钮；外部正文 plain-text 渲染（无 dangerouslySetInnerHTML）；legacy/无正文/无会话/未就绪均有诚实空态 |

## 4. 适用检查

- `npx tsc --noEmit`：PASS（空输出，exit 0）[logs/e09-tsc.log](logs/e09-tsc.log)。
- 简报指定 6 文件（work-panel-v2 + delivery-panel-v2 + settings-v2 + dispatch-ui + dispatch-v2-ui + grant-snapshot-ui）：**81/81 PASS** [logs/e09-targeted-green.log](logs/e09-targeted-green.log)。
- `node --test tests/external-*.test.ts`：**417/417 PASS** [logs/e09-external-all-green.log](logs/e09-external-all-green.log)。
- `npm run check:agent-sessions`：PASS [logs/e09-check-agent-sessions.log](logs/e09-check-agent-sessions.log)。
- `npm run build`：PASS，`Trial build: 0.1.0-mvp.4 c3b6812+local-changes` [logs/e09-build.log](logs/e09-build.log)。
- 全量 `npm test`：NOT_RUN（留 E10）。

## 5. 真实入口与缺口（如实）

1. **生产入口**：summary 路由 → 面板顶部/云端快照/本地保全/Issue 预览；pull 路由（POST …/works/:id/pull）由「拉取 GitHub 最新进展」按钮触发、signal 断开即取消；resume-resume 路由由「用原 Agent 核验此交付」触发（沿用 E08 手动单次核验入口）；settings 路由 → 四区。全部走真实 Host 装配。**真实 GitHub/云端接单器/真实模型 = NOT_RUN**——测试用合成台账视图与合成 fetcher，只证明 UI 结构、状态映射、接线与零自动拉取/零代替核验语义，不证明真实云端拉取内容或专业核验质量。
2. **同视口视觉对照 = 主会话职责，本切片 NOT_RUN**：Demo↔真实产品 1440×1000/1024×900/390×844 亮暗原图对照、以及真实数据下 1024 双栏/390 单列无 body 横溢的浏览器实测，均由主会话完成后另行记录。本切片只以 CSS 静态断言证明断点规则（1023 单列、基础双栏、容器滚动、可见 focus），未起浏览器渲染，不宣称像素级视觉一致。
3. **localMcp 观察点**：`capabilities.localAssetMcp` 无 host 侧全局注册表，且不得改 `src/agent/*`；因此在 `taskState`（打开任务/SSE 快照经过处）观察最近一次会话能力并暴露到 settings。含义：Host 重启后尚无任务会话经过时 `localMcp=null`（设置页如实「尚无会话记录」），打开一个原任务会话后即显示该会话真实 tools/调用计数或 failure。这是加法观察，不新启会话、不改 src/agent。
4. **issuePreview 逐字节门控**：已发布修订没有待发布模板；只有用同一确定性渲染器复现出与发布回执 `bodyHash` 一致的正文才暴露只读回放，sha256 不匹配一律 `null`（不用相近内容冒充已发布正文）。生产真实 grant 的复现能力取决于 `renderExternalWorkIssue` 的确定性（E04 已固定），本切片未用真实 v2 grant 在 Host 级验证 issuePreview 非空路径（合成 v2 授权需真实企业目录/可信绑定，超出本切片），故 issuePreview 非空分支 = NOT_RUN，仅验证 null 分支的诚实空态。
5. **既有 UI 测试改动**：见 §2「既有测试改动清单」，共 4 处（dispatch-ui 2、delivery-ui 2），全部只改明确断言被删旧文案的断言，行为意图与新冻结结构一致；delivery/assets 面板与 grant-snapshot 抽屉测试因加法改动全部原样通过。

## 6. 原始证据索引

- 日志（本目录 logs/，与 `/tmp/oc155-v05/logs/` 同源同名；`.gitignore:41 *.log` 忽略、不入库；入库前扫描真实令牌模式 `ghp_`/`github_pat_`/`xox*`/`AKIA`/`PRIVATE KEY` 全部 0 命中）：e09-work-red/green、e09-delivery-red/green、e09-settings-red/green、e09-targeted-green、e09-external-all-green、e09-tsc、e09-check-agent-sessions、e09-build。
- 改动文件（7 源 + 3 新测试 + 2 既有测试）见 §1；`App.tsx` 未改（面板签名不变）；冻结三件未改。

## 7. 主会话接手核实（2026-11-30）

- 复核：`npx tsc --noEmit` PASS；指定 7 个 UI 测试文件（含实现者额外修改的 `external-delivery-ui.test.ts`）**94/94** [logs/e09-main-verify.log](logs/e09-main-verify.log)；`npm run build` PASS（[logs/e09-main-build.log](logs/e09-main-build.log)）；`tests/external-*.test.ts` **417/417**（[logs/e09-main-external-all.log](logs/e09-main-external-all.log)）；冻结三件 `git status` 无改动；新增代码行静态扫描：无 `dangerouslySetInnerHTML`、无写死十六进制/rgb 色值、无 `relativePath`/`dataRoot` 泄漏、无 `setTimeout`/`setInterval`、无可启用开关（WB 仅出现在"后续范围"的延期说明里）。
- **同视口视觉对照：NOT_RUN（阻断，未完成）**。主会话已起冻结 Demo（`http://127.0.0.1:8791/ui-demo.html#task/analysis` → "外部协作"页签，1440×1000 亮色）并截原图到 `/tmp/oc155-v05/shots/demo-waiting-1440-light.png`（临时位置，不作证据），但 `Read` 返回"当前模型不支持读图"；用 11-29 盲测图 `/tmp/oc155-v05/vision-random.png` 复测结果相同。即本会话的主模型**当前没有视觉能力**，而规则要求同视口对照由主会话亲自视觉阅读、不委派、不得以 DOM 文本或未查看的截图替代。因此本切片**不宣称任何视觉一致**，1024×900 双栏与 390×844 无横溢的浏览器实测同样 NOT_RUN；UI 门禁保持未通过，待主会话恢复视觉能力后补做并另行记录对照结果。
- 候选按"视觉对照未完成"状态提交到任务分支（工程规范允许任务分支先行提交/推送；开 PR 前的截图确认与最终复核属 PM）。
