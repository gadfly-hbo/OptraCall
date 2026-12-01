# 结果记录 · Issue #167 任务市场授权事实修正

## 2026-12-01 · 开工与输入固定

- 已读根 `AGENTS.md`、`docs/engineering-workflow.md`、`docs/agent-session-integration.md`、Issue #167 最新正文与评论、总单 #165 最新 5 条评论。
- Issue #167 Open、无人领取；`origin/main` 与指定固定复核 main 一致：`07c038dd228deacb35d3be64e1e9dace0f92f959`。
- 领取回执：<https://github.com/gadfly-hbo/OptraCall/issues/167#issuecomment-7303091005>。任务分支 `work/qoder/issue-167-dispatch-facts`，任务工作树 `/Users/bendandebaba/.qoder-cn/worktrees/issue-167-dispatch-facts`。
- 冻结设计输入 v0.5 @ `7cc59ea57d16848667d3f743d37c743dfb5650d1` 的摘要已核对（见 spec 第 1 节）。
- 初步调用链定位：
  - `src/host/ui/ExternalDispatchDrawer.tsx:172` 写死 `visibility: 'private'`；`:265` 预览固定 `· private`。
  - `src/host/ui/App.tsx:1134-1141` 的 `activeProposal` 过滤 `external_work_propose` 的 `isError` 并回找成功 proposal。
  - `src/host/ui/ExternalDispatchSettings.tsx:46-52` 只在 mount/nonce 读一次；既有事件为 `optracall:service-connections-changed`（`ServiceConnections.tsx:59-62`）。
  - `ExternalGrantSnapshotDrawer.tsx:123` 已显示 resourcePolicy，但授权抽屉无额度行。
  - Host 侧 `ExternalDispatch.#normalizeGrantInput`（`external-dispatch.ts:152-155`）接受客户端 visibility；`ExternalPublisher.#publish`（`external-publish.ts:131-141`）按冻结模板逐字节校验，尚无可见性复核。

## 2026-12-01 · 冻结 Demo 浏览器阅读完成

- 已用 Playwright 真实 Chromium 打开 `http://127.0.0.1:8765/ui-demo.html`（冻结 `ui-demo.html` @ `7cc59ea5…`，sha256 `702fcc05…`），实际点击任务页、四页签、授权抽屉与设置页，切换 1440×1000 / 1024×900 / 390×844 与明暗主题。
- 已亲自查看并保存 12 张截图（`evidence/demo-reading/drawer-*.png`、`settings-*.png`）；DOM/CSS 骨架见 `drawer-dom-css.json`、`settings-dom-css.json`，阅读回执与生产映射见 `evidence/demo-reading/receipt.md`。
- 冻结 Demo 的授权快照资源行已写明 `1 work / 24h；较低原策略优先。GitHub 费用未知；无 WB 触发额度。`，因此 R4 额度呈现是对齐冻结 Demo 的缺失实现，不是新增交互。
- 本次差异限定为已有区域内的准确事实/状态文字（可见性、建议失败、额度），不改变布局、导航、页签、焦点/Tab/Escape 或默认选择；按此记录为无需另做增量 Demo。

## 2026-12-01 · 因果复现与最小实现（RED→GREEN）

- 由「SDD·TDD 实现者」完成主体实现；其达到回合上限后主会话核对并补 `src/agent/project-session.ts` 工具说明文字（external_work_propose 结构化错误自修、收尾按真实结果陈述；external_work_publish 可见性变化错误处理）。
- RED 证据：`evidence/red-green/red-01.log`（新测试在基线失败）、`red-baseline-probe.log` + `red-baseline-probe.test.ts.txt`（在 `7c038dd` 等价基线复现目标缺陷）。
- GREEN 证据：`evidence/red-green/green-02.log`、`targeted-02.log`。
- 实现摘要：
  - `ExternalRepositoryVisibility = private|public|unknown`，`repositoryVisibilityLabel` 冻结显示映射。
  - Host `repositoryFact` seam：`server.ts` 经 `dispatchHostRead(search_repositories)` 读真实元数据，`repositoryVisibilityFromMetadata` 只按精确 full_name/private 字段映射；缺省/403/形状不符即 unknown。
  - `ExternalDispatch.authorize` 用 Host 事实覆盖客户端 visibility；`ExternalDispatch.publish` 发布前复核，实质变化抛 `external_repository_visibility_changed` 且零出站/零预留。
  - `external_work_propose` 失败返回 `isError` 结构化错误（`external_proposal_missing_summary` / `external_proposal_invalid`，带 field/message）；summary 保持必填，不从 scope 推断。
  - `src/host/ui/external-proposal-state.ts` 判定 `none|failed|current|stale`；`App.tsx`/`TaskWorkModeCard.tsx` 按状态展示，不冒充成功。
  - `ExternalDispatchSettings`/`ExternalDispatchDrawer` 订阅 `optracall:service-connections-changed`，序号防迟到覆盖。
  - 授权抽屉显示真实可见性与默认有效额度 `1 个工作片段 / 24 小时窗口`。

## 2026-12-01 · 检查结果

- 定向测试：`node --test tests/external-agent-port-host.test.ts tests/external-dispatch-v2.test.ts tests/external-publish.test.ts tests/external-work-issue.test.ts tests/external-repository-facts.test.ts tests/external-proposal-state.test.ts tests/external-dispatch-facts-ui.test.ts tests/external-settings-v2-ui.test.ts` → 78 PASS / 0 FAIL（独立预检修复后 `external-repository-facts.test.ts` 11/11 PASS）。
- 完整门禁：`npm run check` → `check:agent-sessions` PASS；`npm test` 4380 项 / 4267 PASS / 0 FAIL / 113 SKIP；`npm run build` 成功（最终 SHA 见提交）。完整输出：`evidence/red-green/full-check-03.log`。
- 依赖审计：`npm audit --audit-level=high` exit 1，命中已知 #171 cross-spawn（critical）经 Pi SDK 链路及 minimatch（moderate）；未改 SDK、未改审计阈值，按总单约定另单跟踪。日志：`evidence/red-green/audit-01.log`。
- 未验证：真实 GitHub repository 元数据读取（真实平台联调）、真实模型/业务数据、PR/CI、设备运行采用、用户对真实产品截图的明确确认（待 PM 在 PR 前展示）。

## 2026-12-01 · 独立预检（作者侧）与修复

- 「SDD·TDD 独立复核者」全量档预检报告：`evidence/independent-precheck-01/report.md`。结论：**待验证（无阻断）**；规格 R1–R5、TDD 真实性、变异测试、硬约束均通过。
- 重要 I1（事实 seam 正向链路缺端到端用例）已补：`tests/external-repository-facts.test.ts` 新增「trusted binding → connector read → exact mapping → authorize fact」正向用例。
- 重要 I2（旧已核验连接不含 `search_repositories` 时可见性记 unknown；真实 public/private 召回 NOT_RUN）记录为外部验证边界：旧连接需重新核验；真实 GitHub 召回仍 NOT_RUN。
- 建议 S1（文末换行）已修；S2 已保存完整 `full-check-02.log`；S3（逐仓 search 速率）记为后续考量；S4（额度行当前入口用默认常量）按本入口准确，未来新增更低策略入口需改读有效策略。

## 2026-12-01 · 真实产品同视口对照

- 隔离 `createHost` + 合成 GitHub MCP 上游启动真实产品入口，实际操作任务页、工作方式卡、授权抽屉、设置页；三宽 1440/1024/390 × 亮暗截图与 DOM 实测见 `evidence/product-comparison/report.md`。
- 对照发现生产缺口：`enforceGithubRepository` 未把 `search_repositories` 视为精确仓库查询，真实产品可见性显示 unknown。已修 `src/host/service-connection-mcp.ts` 并在测试后端补同一生产门禁；修复后真实产品显示 `可见性：public` 与真实额度行。
- 真实产品截图：`product-task-1440-light.png`、`product-drawer-*.png`（6）、`product-settings-*.png`（6）。用户对这些截图的明确确认仍待 PM 在 PR 前展示。

## 2026-12-01 · 独立预检 02（轻量档）与证据补强

- 轻量复核报告：`evidence/independent-precheck-02/report.md`。结论：待验证（无阻断），两项重要：F1 修复效果证据未持久化；F2 门禁改动需收口前全量档复核。
- F1 已补持久工件：`evidence/product-comparison/product-drawer-facts.json`、`product-drawer-facts-1440-light.png`（修复后 `public` + 真实额度行）、`pre-fix-observation.md`（修复前 `unknown` 因果对照）。
- 门禁拒绝分支已补直接单测 `R1: repository metadata read is an exact bound-repository query, never a search syntax escape`；测试后端继续走同一生产门禁函数。
- F2 按要求将在最终候选上执行全量档独立复核（含变异测试）；此前全量预检报告不覆盖该门禁改动。

## 2026-12-01 · 收口前全量档独立复核

- 报告：`evidence/independent-final-full/report.md`（含独立运行日志与 7 张实跑截图）。范围 `07c038dd..fb99a0d`。
- 结论：**本轮复核范围通过（无阻断）**；整体交付仍待真实 GitHub 平台联调、用户 PR 前截图确认与 PM 终审。
- 变异测试 4/4 检出：门禁 query 分支、Host 事实覆盖、publish gate、stale/current 判定；还原后 26/26 绿。
- 独立浏览器实跑：产品抽屉 `可见性：public` + 真实额度行，1440/1024 抽屉 540px、390 全宽，焦点/Escape/返回与冻结 Demo 一致；R3 同页连接断开/核验两卡即时一致。
- 重要遗留：I2 延续（旧已核验连接需重新核验才含 `search_repositories`；真实 GitHub 召回 NOT_RUN），须 PM 终审前落实提示与真实平台验证。

## 2026-12-01 · 推送与交回

- 任务分支 `work/qoder/issue-167-dispatch-facts` 已推送 origin；远端候选 SHA 回读一致。代码候选为 `fb99a0d`，独立复核报告与结果记录追加后的交付候选以远端最新提交为准（见 Issue 回执）。
- 未开 PR、未合并；用户对真实产品截图的明确确认待 PM 在 PR 前展示后取得。

## 2026-12-01 · 实现轮（SDD·TDD 实现者）

### 本轮目标与范围

只做 Issue #167 已证问题：
1. Host 作为事实源读取准入仓真实可见性（`unknown` 不猜 private），确认与发布都以此为准；
2. 建议失败的结构化错误与 UI 状态（none/failed/current/stale）；
3. 连接变更事件后仅本地 GET 刷新设置与授权事实，迟到/错版响应不覆盖当前任务；
4. 授权界面显示真实有效额度数值/范围（默认 `1 个工作片段 / 24 小时窗口`，费用未知）。

### 因果复现（RED）

- `evidence/red-green/red-baseline-probe.log`：在基线 `07c038d` 的临时导出树（`git archive`，非工作树写入）上运行只使用既有导出的探针
  `red-baseline-probe.test.ts.txt`，6 项断言全部失败，逐条对应缺陷：
  1. Host 已知 public，v2 authorize 仍按客户端声明记 `private`；
  2. 无法核实时仍记 `private`，不是 `unknown`；
  3. store 拒绝持久化 `unknown`；
  4. 可见性变化后 `publish` 仍照常出站（未拒绝、零出站不成立）；
  5. Issue 正文不披露未知可见性；
  6. `external_work_propose` 缺 summary 直接抛错，没有结构化 `isError` 结果。
- `evidence/red-green/red-01.log`：同一批新增组件/状态测试在未修改的产品代码上运行，UI 侧真实行为失败
  （抽屉预览固定 `· private`、无可见性事实行与额度行、连接变更事件不触发重读、卡片无 failed/stale 状态）；
  其中 2 项为模块未创建导致的导入错误，不计为行为 RED。
- 测试先行的完整命令：`node --test tests/external-repository-facts.test.ts tests/external-proposal-state.test.ts tests/external-dispatch-facts-ui.test.ts`。

### 最小实现（GREEN）

- `external-work-types.ts`：`ExternalRepositoryVisibility='private'|'public'|'unknown'`、`repositoryVisibilityLabel`（冻结映射）、
  `repositoryVisibilityFromMetadata`（精确 full_name；`visibility`/`private` 布尔；`internal`/缺字段/非布尔/403 正文一律 unknown）。
- `external-work-store.ts`：`parseRepository` 接受 `unknown`，旧 private/public 记录照常可读，其它值仍拒。
- `external-dispatch.ts`：`repositoryFact` seam + `#readRepositoryFact`（缺省/抛错/形状不符即 unknown）；
  v2 authorize 用事实覆盖客户端声明；`repositoryFacts()` 供抽屉；`publish` 前 `#assertRepositoryVisibility`
  在可见性实质变化（含 known↔unknown）时抛 `external_repository_visibility_changed`，零出站、零预留、不改冻结 grant。
- `service-connection-manager.ts` / `service-connection-mcp.ts`：`dispatchHostRead` 最小扩展 `search_repositories`
  （仍受原 read scope、绑定仓与被准入仓精确 owner/name 约束，一次请求一次调用；不接受任何调用方搜索语法）。
  **未采用**另加 `get /repos/{owner}/{name}` 证据路由：那需要改 `github-host-read.ts`（不在允许修改路径内），
  且 `search_repositories` 属原 connector 官方只读工具，改动面更小。
- `external-work-issue.ts` / `server.ts`：Issue 正文、抽屉、快照与 kickoff 文本统一按冻结映射显示；`dispatch-options`
  加法返回 `repositoryFacts`（`repositories: string[]` 兼容字段保留）。
- `external-work-proposal.ts` + `external-agent-port.ts`：缺 summary → `external_proposal_missing_summary`（field=summary），
  其它必填/格式/未知字段 → `external_proposal_invalid`（带 field），结果 JSON `{type:'optracall.external-work-proposal-error', code, field?, message}`
  且 `isError:true`（官方 Pi 支持该结果位）；失败不写 work/grant/额度。
- `ui/external-proposal-state.ts`：`readExternalProposalState`（原 native toolResult + `snapshot.lastRun.requestId`）；
  `App.tsx` 只有 `current` 才预填确认抽屉，`stale` 交给卡片如实标注，`failed` 显示 code/field/message。
- `TaskWorkModeCard.tsx`：failed/stale/current/none 四态文案；失败可由原 Agent 重试。
- `ExternalDispatchDrawer.tsx` / `ExternalDispatchSettings.tsx`：订阅既有 `optracall:service-connections-changed`，
  只重新 GET `/dispatch-options`、`/external-dispatch/settings`；序号 + AbortController 保证迟到/错版响应不覆盖；
  抽屉显示真实可见性与额度行并把同一可见性回传（Host 仍会覆盖）。
- `external-dispatch-client.ts`：`external_repository_visibility_changed` 中文提示（要求重新核对并确认新范围）。

### 检查与证据

- 定向（新增）：`node --test tests/external-repository-facts.test.ts tests/external-proposal-state.test.ts tests/external-dispatch-facts-ui.test.ts`
  → 24 pass / 0 fail（`evidence/red-green/green-02.log`，含新增只读 seam 用例后重跑为 10+8+... 见最终 `full-check-01.log`）。
- 定向（既有外派/接缝）：`evidence/red-green/targeted-01.log`（169 pass / 2 fail → 定位为旧夹具未提供 `repositoryFacts`
  导致客户端回传 unknown，已给夹具补真实事实，重跑 42/42 通过）、`evidence/red-green/targeted-02.log`（263 pass / 0 fail）。
- 完整：见下节「全量检查」。

### 待决与偏差（需主 Agent 决定）

1. **工具说明未改**：`src/agent/project-session.ts:628` 的 `external_work_propose` 描述仍是旧文案，R2 要求
   「工具说明明确：失败可按结构化错误自行修正；收尾按真实工具结果陈述」。该文件不在本轮允许修改路径内，
   未擅自扩展范围；结构化错误本身的 message 已写明修正方式。需要授权后补一句描述。
   → **已由主会话补入**：`external_work_propose` 描述已含结构化错误自修与收尾按真实结果陈述；`external_work_publish` 已补 `external_repository_visibility_changed` 处理说明。该文件已扩入允许路径。
2. **允许路径外的 1 行夹具补充**：`tests/external-dispatch-ui.test.ts` 的 `dispatch-options` 桩补了 `repositoryFacts`
   （真实私有仓事实），以保持该文件原有「提交 private」断言仍代表真实事实；未改任何断言。若不接受，请改判为
   该断言应随 R1 变为 `unknown`。
   → **接受**：夹具提供的是 Host 事实，断言仍验证客户端回传同一事实；无断言弱化。
3. **v2 作用域界定**：可见性事实覆盖与发布前复核只作用于 `optracall-work/v2`；legacy（无 protocol）授权的旧自由正文契约保持不变
   （有专门正例锁定）。理由：旧记录没有 v2 披露台账，且相关 legacy 测试不在允许修改路径内。
   → **接受**：与 spec「旧记录保持可读」一致。
4. **seam 缺省语义**：进程未注入 `repositoryFact` 时 authorize 记 `unknown`、publish 不做复核（Host 无读取能力即无事实可断，
   不虚构变化）；生产 `server.ts` 始终注入，行为完整。
   → **接受并限定**：仅限无 seam 的隔离测试环境；生产路径始终注入 seam。此边界在独立复核中再核。
   → **R1 首审已推翻**：本项判定与 R6.1 冲突，见下节「R1 首审退回修正」；现为 v2 全程失败关闭（无 seam 即不可确认、不可发布）。

## 2026-12-01 · R1 首审退回修正（SDD·TDD 实现者）

### 退回项与本轮规格

- P1（确认范围可被扩大）：用户确认 private 后 Host 可改记 public 并继续发布；visible unknown 也能授权/发布。反例：
  `displayed=private, submitted=private, recorded=public, publish=succeeded, outbound=1`。
- P2（旧失败冒充本轮失败）：上一轮失败 + 本轮未准备建议时，卡片仍显示 `failed`。
- 规格依据：`spec.md` R6.1／R6.2（主会话已加入并确认；本轮未改规格措辞）。

### 因果复现（RED）

- `evidence/red-green/r1/red-01.log`：在未改产品代码上运行 `node --test tests/external-repository-facts.test.ts tests/external-proposal-state.test.ts`
  → 24 tests / 16 pass / 8 fail，失败用例逐条对应缺陷：确认 private→事实 public 未被拒绝（改记后成功）、unknown↔已知未拒绝、
  事实 unknown/读取失败仍可授权、publish 在无 seam/403/离线/unknown/形状不符时仍出站、失败结果无 `requestId`、旧失败被当成本轮 `failed`。
- `evidence/red-green/r1/red-02-drawer-reread.log`：抽屉「不一致后重读 Host 事实并要求重新确认」断言的因果 RED
  （临时禁用该行时仅这 1 项失败，恢复后 9/9 绿）。
- `evidence/red-green/r1/targeted-01.log`：实现后受影响定向 71/71 PASS。

### 最小修正（GREEN）

- `src/host/external-dispatch.ts`：
  - `authorize`（v2）在读取事实后**不再覆盖**客户端值：事实 `unknown`/读取失败，或与客户端提交值不一致（含 unknown↔已知、private↔public）
    一律 `external_repository_visibility_changed`（409）；不创建 grant/work/额度。企业关联（真实副作用）移到该门禁之后。
  - `#assertRepositoryVisibility`（v2 publish）失败关闭：只有事实**已知且与冻结 grant 完全一致**才放行；无 seam/403/离线/形状不符/
    unknown/不一致一律拒绝，零 publication 预留、零 transport；冻结 grant 不改写。legacy（无 protocol）行为不变。
  - 旧台账中已记录 `unknown` 的 v2 grant 从此不可发布，必须重新确认（与「unknown 不得外发」一致）。
- `src/host/external-agent-port.ts`：`external_work_propose` 两处结构化错误结果都携带 `requestId: context.requestId`。
- `src/host/ui/external-proposal-state.ts`：只把 `requestId === snapshot.lastRun.requestId` 的失败判为本轮 `failed`；旧 run 的失败、
  身份不可读/不可归属的失败不再返回 `failed`，继续向后查找本轮结果；本轮未准备即 `none`，历史失败保留在原 native。
  成功/失败按同一 requestId 归属（本轮成功后失败→`failed`，失败后修正成功→`current`，旧成功→`stale`）。
- `src/host/ui/ExternalDispatchDrawer.tsx`：确认被 `external_repository_visibility_changed` 拒绝后重读 `dispatch-options`，
  重新展示新的可见性并要求再次确认，避免用旧值反复提交（R6.1「要求重新展示并确认」）。

### 测试改动说明（非断言弱化）

- 旧的「authorize 用事实覆盖客户端声明」断言按 R6.1 改为「不一致即拒绝」，这是规格变更而非放宽：正例仍要求确认值与事实一致时成功且
  记录同一事实；`tests/external-repository-facts.test.ts` 新增 4 组 R6.1 正负例（private→public 与 public→private、unknown↔已知、
  6 种不可核实读法之授权拒绝、同 6 种读法之发布拒绝、一致时授权/发布各一次、legacy 不变）。
- 「身份不可读的最新结果」由 `failed` 改为「不冒充本轮」：R6.2 要求失败必须可归属；该用例在 `tests/external-proposal-state.test.ts`
  改为验证「无身份不可读结果不覆盖可归属的本轮结果」，另补「本轮可归属但内容不完整的失败仍为 failed」。
- 夹具补充（Host 事实 seam）：`tests/external-dispatch-v2.test.ts`（fixture + `makePublisherDispatch`）、
  `tests/external-agent-port-host.test.ts`（v2 e2e fixture）各补 `repositoryFact`（与所种子 grant 一致的 private）。
- **允许路径外 1 行夹具**：`tests/external-agent-port-v2.test.ts` 的 fixture 补 `repositoryFact`。理由：v2 publish 现为失败关闭，
  该文件若干发布/复核用例若不提供 seam 必然全部失败；未改任何断言。需主 Agent 确认接受（否则请改判该文件为「无事实即不可发布」的负例）。
  → **接受**：该 fixture 提供的是与种子 grant 一致的 private 事实，只维持原用例的发布前提；无断言弱化。R6.1 的「无事实/不可核实」负例由 `external-repository-facts.test.ts` 覆盖。
- 未搬入模拟数据、未改 SDK/依赖、未触碰 `cloud-work-receiver/**` 与会员包权限。

### 待决与边界（需主 Agent 决定）

1. `ExternalDispatch.control`（复核触发的 issue-comment control）不过 `#assertRepositoryVisibility`，R6.1 只点名 publish；
   若要也按事实门禁需另行授权（会影响 review→control 的既有行为）。→ **接受**：control 评论是发布者控制（review/supplement/cancel），不是新增披露正文；若也因可见性变化阻断会卡住取消等安全动作。本轮按 R6.1 只门禁 `publish`，control 保留原行为。
2. 真实产品可见性读取（真实 GitHub 元数据）仍 NOT_RUN；本轮未执行真实模型/真实 GitHub 写操作。
3. 真实产品截图（错误/恢复/重新确认路径）已完成：`evidence/product-r1/report.md`（private 预览、不一致拒绝、重读 public、重新确认）；独立复核与推送随后执行。

### 检查

- 定向：`node --test tests/external-repository-facts.test.ts tests/external-proposal-state.test.ts tests/external-dispatch-v2.test.ts tests/external-dispatch-facts-ui.test.ts tests/external-agent-port-host.test.ts tests/external-agent-port-v2.test.ts`
  → 71 PASS / 0 FAIL（`evidence/red-green/r1/targeted-01.log`）。
- 类型：`npx tsc --noEmit` exit 0（`evidence/red-green/r1/typecheck-01.log`）。
- 完整：`npm run check` exit 0 → `check:agent-sessions` PASS；全量测试 4394 项 / 4281 PASS / 0 FAIL / 113 SKIP（duration 462s）；
  `build`（tsc + 前端打包 + stamp）成功，stamp 记为 `0.1.0-mvp.4 d91561f+local-changes`。日志 `evidence/red-green/r1/full-check-01.log`。
- 依赖审计：`npm audit --audit-level=high` exit 0；仅剩 minimatch（moderate，经 Pi SDK 1.4.0 链路），修复需升级 Pi 到 1.7.0
  （超出声明范围、未获授权），未改 SDK、未改审计阈值。`evidence/red-green/r1/audit-01.log`。
- 未验证（NOT_RUN）：真实 GitHub 平台元数据读取、真实模型、设备运行采用、用户对真实产品截图的明确确认、独立复核（待主会话）。


## 2026-12-01 · R1 独立复核与收口

- R1 独立复核报告：`evidence/independent-r1-final/report.md`（含变异测试 6/6 检出、独立实跑 drift/capability/stable 三模式）。结论：**待验证（无阻断）**，应修 F1 为缺少 public 发布正例/负例的持久测试。
- F1 已补：`tests/external-repository-facts.test.ts` 新增「public grant + public fact 发布成功一次」与「public grant + fact private 发布拒绝」用例；行为本身此前已由复核者探针验证。
- 旧连接提示缺口已补：`repositoryFacts` 带 `reason:'repository_metadata_capability_missing'`，抽屉显示「旧连接…重新核验…不会自动扩大权限」。
- `tests/external-agent-port-v2.test.ts` 夹具例外已接受记录（只补事实 seam，无断言弱化）。
- 最终完整检查：`npm run check` exit 0 → 4396 项 / 4283 PASS / 0 FAIL / 113 SKIP，构建 stamp `d77d109+local-changes`；日志 `evidence/red-green/r1/full-check-03.log`。
- `npm audit --audit-level=high` exit 0；仅 minimatch（moderate，经 Pi 1.4.0），#171 cross-spawn 已由合并 main 修复。


## 2026-12-01 · R1 推送与交回

- 最终代码/测试候选：`7848fd72ecf6e5bee2a9e57885d1a6d6fa2ff159`（含 R1 P1/P2 修正、独立复核证据、F1 发布正负例）。推送后以远端最新提交为准。
- 未开 PR、未合并；用户对真实产品截图的明确确认待 PM 展示后取得。
## 2026-12-01 · PM二审终审接手修正与待确认交付

PM Codex /root 从交回候选00f43d3ef1825d2c2be45d5a23988368adbce8aa续接，无冲突整合最新main52024598549d400f12a2d693ab17897dd76f7edb，保留817851c完整二审不通过及原SDK反例；不再第三次退回领取方。产品修正实际受验提交为 **59236f6e13d89fd56ed346326fd68ab1e6e7bf32**，分支`codex/issue-167-pm-sdk-errors`。

二审非作者复核发现：官方Pi在Host port前拒绝缺summary的参数，原native错误没有业务payload requestId，UI漏判失败，甚至沿用同轮较早成功。PM在既有只读context-presentation投影中沿准确run/session/toolCall关联补可选nativeRequestId，业务helper复用原参数parser定位失败code/field；保留原SDK错误供原Agent纠正，不复制其参数全文到卡片。严格schema、官方SDK、原JSONL与Interface v3/原owner/profile均保持，不增加运行权威、模型循环或用户操作。

先补永久RED，再最小修正；独立实际SDK复验缺字段、同run先成后败、纠正成功、新轮未准备与原历史重开，原F1已关闭，无新增阻断。真实产品以592 clean构建完成50张图及逐项矩阵；PM本地完整`npm run check` exit0：**4429 tests /4228 PASS /0 FAIL /201条件SKIP**，build592成功；高危审计exit0（high0/critical0/moderate2）。Pi1.4.0/MCP1.32.2官方原包及cross-spawn7.1.0保持，PM/独立构建资产数组相同。

完整固定证据归档为36014eb0d886e6c3b2c9faebbbb49bdf57230e23，证据分支不是产品版本：

- [本轮结果与边界](https://github.com/gadfly-hbo/OptraCall/blob/36014eb0d886e6c3b2c9faebbbb49bdf57230e23/openspec/changes/task-market-authorization-facts/evidence/pm-r2-ready.md)
- [817原不通过报告](https://github.com/gadfly-hbo/OptraCall/blob/36014eb0d886e6c3b2c9faebbbb49bdf57230e23/openspec/changes/task-market-authorization-facts/evidence/pm-r2-baseline-817/report.md)与[592独立复核通过](https://github.com/gadfly-hbo/OptraCall/blob/36014eb0d886e6c3b2c9faebbbb49bdf57230e23/openspec/changes/task-market-authorization-facts/evidence/pm-r2-fixed-592/report.md)
- [完整日志与实际运行身份](https://github.com/gadfly-hbo/OptraCall/blob/36014eb0d886e6c3b2c9faebbbb49bdf57230e23/openspec/changes/task-market-authorization-facts/evidence/pm-r2-checks/manifest.json)及[最终记录非作者复核](https://github.com/gadfly-hbo/OptraCall/blob/36014eb0d886e6c3b2c9faebbbb49bdf57230e23/openspec/changes/task-market-authorization-facts/evidence/pm-record-review/final-ready-review.md)

全部旧FAIL/UNKNOWN/原native/原图保留。原817中断全套实际8条约10秒失败，早期进度只提及其中3条issue121；旧817单跑6PASS仅覆盖issue121。新592全套中8例均PASS，不倒推旧失败原因。69c新增SDK测试文件被既有会话边界拦截的FAIL也保留，已仅迁移同一测试/断言至原核准的external-agent-port-host.test.ts，没有修改规则或扩大白名单。

**当前待用户截图确认，未开PR、未合并。** 所展示产品实际运行SHA为592；后续仅完成任务状态与本结果记录，不改变产品/构建/配置/规格输入，不能冒充新文档提交已重新运行。适用的最终文档差异及截图沿用映射由非作者另核后交付。

用户确认时明确继承差异：窄屏footer为两行（主确认全宽），设置采用当前main分类导航及四卡2×2；冻结Demo为单行内折字/3+1。当前主产品主题及合成资料差异如实保留，不声称逐像素一致或用户已接受。真实GitHub repository召回/账号、真实模型/私有业务、Mac实机与双端设备采用均NOT_RUN；真实产品截图使用实际Host/React/Pi和回环合成MCP/Provider，receiver ready为明确隔离seam。实际PR head CI、合并提交main push CI、用户确认及工程关单各自待后续，未提前PASS。


## PR #175 首次 CI 失败定位及测试等待修正（2026-12-02 北京时间）

用户已明确确认 7 张实际产品图及列明继承差异，并授权 PR、CI 和合并，回执 [7316372804](https://github.com/gadfly-hbo/OptraCall/issues/167#issuecomment-7316372804)。PR #175 实际 head 74d824716cbca5f3066a55773d825473469578ab 的[首次全量 Check](https://github.com/gadfly-hbo/OptraCall/actions/runs/46682367426)失败：4429 tests / 4226 PASS / 1 FAIL / 202 SKIP；audit 未运行，不标通过。完整日志保全，未合并。

唯一失败为 DW-FINAL-PROJECT-01 第三轮配置凭据变更后的 GET：session_history_unavailable 409。PM 在完全未改的 74d 上单跑前 4 次通过、第 5 次复现同一失败；原 native 在停止后可由原只读 reader 正常读取。非作者在隔离副本的真实 settled append 与原 guarded read 之间控制交错，74d 与 main520 都得到底码 native_snapshot_changed 和同一409。原 reader/history/lifecycle/本测试与 main 无差异，#167 身份投影发生在读取成功后，不是该错误来源。实际 CI 机器已消失，不能追认其瞬间元数据；确定性交错证明同一继承保护窗口，不改写原失败为通过。

本次最小修正只改测试等待：仅第三轮配置退休阶段，允许在原 20 秒期限内对精确 session_history_unavailable 409 继续只读等待；其他响应仍按原规则失败，最后仍必须 HTTP200、同一 requestId、非 running、idle，随后核非 completed、零迟到业务写入、原 Provider 调用次数等全部原断言。持续409仍超时失败；未重发任务、工具或业务请求，未放宽产品保护/SDK/测试时限/CI门禁。记录实际暂时拒绝次数，不能把409本身当 idle 或成功。目标 DW 与 native 保护实跑 11/11 PASS。

产品 src、依赖、构建/CI、配置、冻结输入均相对用户已确认的74d/受验592保持不变；本次只修改测试及追加结果记录。旧产品图和原确认的适用性待非参与作者的复核者核定，完整候选重新跑实际 head 全量 Check；尚未通过 CI 或合并，不提前记完成。所有旧 FAIL/UNKNOWN/SKIP/NOT_RUN 保留，真实平台/模型/设备仍未验证。
