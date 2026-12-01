# 独立复核报告 · Issue #167 R1 返工收口前全量档（independent-r1-final）

- 复核模式：**作者侧独立复核（收口前全量档）**。非工程规范第 4 节 PM 组织的最终独立复核；不替代 PM 复核、用户 PR 前截图确认或 CI。
- 复核档位：**全量档**（派发方指定）。含变异测试、独立全量门禁、冻结基准逐项矩阵、亲自浏览器实跑冻结 Demo 与真实产品对照。无轻量档未做项。
- 复核者：SDD·TDD 独立复核子代理（未参与候选任何部分；产品源码/测试/规格/固定证据全程只读；临时文件与变异副本只在 `.local/r1-final/`；本报告与配套日志/截图为派发方明确要求的交付工件，写入本证据目录；未做任何 git 写操作）。
- 日期：2026-12-01。

## 1. 候选身份与范围

- 工作树：`/Users/bendandebaba/.qoder-cn/worktrees/issue-167-dispatch-facts`（分支 `work/qoder/issue-167-dispatch-facts`）。复核开始与结束 `git status` 均 clean，HEAD 始终为最终候选。
- 原候选：`eb013967f3ad826c7d22fecb764062c1b43f9c29`；最终候选：`d77d1095957f0b3dfe6e62ca5ca286c978db58e1`。
- 复核范围：`fb99a0ddf89af5ffd799143a412b76a14ec38d62..d77d1095957f0b3dfe6e62ca5ca286c978db58e1`，含：
  - `d91561f` 整合 origin/main `418e9f4`（#173 cross-spawn 审计修复：package.json overrides 加 `cross-spawn: 7.1.0`、配套兼容测试与合成 stdio 夹具；经 `git show 418e9f4 --stat` 核实这些文件全部来自主线合并，非本单新增改动）；
  - `954b746` R1 P1/P2 修正（authorize 事实门禁、publish 失败关闭、失败结果带 requestId、helper 本轮归属、抽屉拒绝后重读）；
  - `d77d109` 上一轮复核缺口补强（unknown↔unknown 负例、旧连接 `repository_metadata_capability_missing` 精确重新核验提示、允许路径外夹具例外记录入 result.md）＋保存上一轮独立复核证据。
- 产品/测试改动（非证据）18 文件：`src/host/external-dispatch.ts`、`external-agent-port.ts`、`server.ts`、`ui/ExternalDispatchDrawer.tsx`、`ui/external-dispatch-client.ts`、`ui/external-proposal-state.ts`；测试 6 文件＋主线合并带来的 4 文件；`package.json`/`package-lock.json`（仅主线 cross-spawn override）。**未触及**官方 SDK 包、`src/host/cloud-work-receiver/**`、会员包、`src/agent/`、`extensions/`（diff 实核为空）。
- 冻结基准核验（实算 sha256，4/4 匹配 spec §1）：v0.5 @ `7cc59ea57d16848667d3f743d37c743dfb5650d1` 的 spec.md `fe868a7f…`、tasks.md `c9b43e4b…`、ui-demo.html `702fcc05…`、demo-guide.md `0c66e336…` 全部一致。
- 依据实读：根 AGENTS.md、docs/engineering-workflow.md §3/§4（冻结基准逐项复核与 PR 前截图确认）、本变更 spec.md（含 R6.1/R6.2 原文）、tasks.md、result.md、上一轮全量报告 independent-final-full/report.md、product-r1/report.md、RED/GREEN 与上一轮变异日志（仅作线索，全部独立重跑）。

## 2. 预期清单（打开实现前从 spec R6.1/R6.2 与派发验收导出）

- E-P1a：v2 authorize 在客户端可见性与 Host 事实不一致（含 unknown↔已知、private↔public）或事实 unknown/读取失败时，以 `external_repository_visibility_changed` 拒绝；不覆盖、不改记、零 grant/work/额度。
- E-P1b：v2 publish 仅当事实已知且与冻结 grant 完全一致才放行；unknown/读取失败/不一致一律拒绝，零 publication 预留、零 transport；legacy 契约不变。
- E-P1c：unknown↔unknown 亦为未核实范围，authorize 与 publish 均拒绝（负例）。
- E-P1d：预览→确认、确认→发布的 private/public/unknown 正负例齐备。
- E-P1e：旧已核验连接缺 `search_repositories` 时给出准确重新核验提示；不自动扩大冻结工具集。
- E-P2a：`external_work_propose` 结构化失败携带原 `requestId`。
- E-P2b：UI 仅把 `requestId === snapshot.lastRun.requestId` 的失败判为本轮 `failed`；旧失败→新轮 `none`；同轮成功后失败→`failed`；失败后修正成功→`current`；跨任务/迟到不覆盖；历史保留在原 native。
- E- carry：R1–R5 既有验收（事实源/显示映射/兼容字段/结构化错误/连接刷新/额度行/焦点返回）在本轮改动后仍成立。

## 3. P1/P2 逐项矩阵

结论取值：通过 / 不通过 / 待验证 / 有依据的不适用。

| 条目 | 预期 | 实际代码 | 测试/实跑证据 | 差异 | 结论 |
| --- | --- | --- | --- | --- | --- |
| P1-1 确认 private→事实 public | authorize 拒绝，零 grant/work/额度 | `external-dispatch.ts:381-385`（门禁在企业关联/资产资格/额度/createGrantWithWork 之前） | `external-repository-facts.test.ts:172`（含反向 public→private）；变异 M1 检出 4 失败；产品 drift 实跑拒绝文案准确 | 无 | 通过 |
| P1-2 事实 unknown/读取失败 | authorize 与 publish 均拒绝；v2 未核实不得外发 | `external-dispatch.ts:382`、`:577-582`（无 seam 亦失败关闭） | 同文件 `:201`（6 种读法 authorize）、`:306`（5 种＋形状不符 publish，零预留零 transport）；变异 M2/M3/M4 检出；产品 capability 实跑拒绝后台账 works=[] | 无 | 通过 |
| P1-3 publish 仅已知且完全一致放行 | 零 publication 预留、零 transport | `external-dispatch.ts:566-567`（门禁先于 publisher）、`:581` | 同文件 `:334` private 正例一次出站、`:276` 漂移负例；**public 正例候选测试缺失**，复核者隔离探针 2/2 通过（`logs/probe-public-publish.log`） | 见应修 F1 | 行为通过；候选正例覆盖待补 |
| P1-4 unknown↔unknown 负例 | authorize 与 publish 均拒绝 | 同 P1-2 门禁（unknown 子句） | 同文件 `:230`（authorize＋publish、零出站零预留）；变异 M2/M4 均被该用例检出 | 无（上一轮缺口已补） | 通过 |
| P1-5 预览→确认、确认→发布正负例齐备 | private/public/unknown 全矩阵 | 抽屉 `ExternalDispatchDrawer.tsx:166-174,206-214` | 预览→确认：`external-dispatch-facts-ui.test.ts:113`（public 正）、`:135`（unknown）、`:174`（private 预览→拒绝→重读 public→再确认）；确认→发布：private 正/负、unknown 负齐备，**public 发布正例与 public→private 发布负例缺失** | 见应修 F1 | 部分通过（待补例） |
| P1-6 旧连接重新核验提示 | 准确提示、不自动扩权 | `server.ts:2401-2406`（`service_permission_missing`→`repository_metadata_capability_missing`）；`service-connection-manager.ts:590` 拒绝先于 connector；`ExternalDispatchDrawer.tsx:170-174,258` 提示 | `external-dispatch-facts-ui.test.ts:158`；产品 capability 实跑：提示原文「当前已核验连接不包含仓库元数据读取能力（旧连接）；请在连接配置中重新核验后再确认外派，产品不会自动扩大权限。」，确认被拒、零 work；代码无工具集扩写路径 | 无（上一轮缺口已补） | 通过 |
| P2-1 失败携带原 requestId | 两处结构化失败均带 | `external-agent-port.ts:407-412`、`:421` | `external-proposal-state.test.ts:62`；变异 M5（改成错误 requestId）检出 | 无 | 通过 |
| P2-2 仅本轮 requestId 的失败为 failed | 旧失败/无身份失败跳过继续后找 | `external-proposal-state.ts:57-63,76-89` | 同测试 `:161,:179,:197,:210`；变异 M6 检出 2 失败 | 无 | 通过 |
| P2-3 旧失败→新轮 none | 含无 lastRun 身份情形 | helper `:63,77` | 测试 `:161-177` 三断言 | 无 | 通过 |
| P2-4 同轮成功后失败→failed；失败后修正成功→current | 同一 requestId 归属 | helper `:59-74,89` | 测试 `:179-195` | 无 | 通过 |
| P2-5 跨任务/迟到不覆盖 | 它任务载荷与错版身份跳过 | helper `:60-62,80-83` | 测试 `:197-208,:210-231` | 无 | 通过 |
| P2-6 历史保留在原 native | helper 只读、不改台账 | helper 全文件无写操作；port 失败不写 store | 测试 `:94-111`（成功/失败两条独立 native 事实、listWorks/listGrants 空） | 无 | 通过 |

## 4. 冻结基准逐项矩阵（spec / tasks / Demo）

范围说明：本轮产品源码改动仅第 1 节所列 6 文件；R3 设置卡、R4 额度行、App/TaskWorkModeCard 渲染、焦点/Escape 骨架自 `fb99a0d` 后**零改动**（diff 实核），其结论延续 independent-final-full 全量复核，但本轮仍重跑受影响测试并亲自实跑抽屉与 Demo 对照。

| 基准条目 | 预期 | 实际/证据 | 结论 |
| --- | --- | --- | --- |
| spec R1 可见性事实 | 三值/精确映射/unknown 不猜/事实源覆盖→R6.1 改为一致才确认 | `external-work-types.ts` 映射未变；`external-repository-facts.test.ts:131-168` 类型/映射/异仓/403/internal/非布尔全过；门禁见 P1 矩阵 | 通过 |
| spec R2 结构化错误与四态 | isError＋code/field；none/failed/current/stale；工具说明 | `external-agent-port.ts` 失败带 requestId（加法）；`project-session.ts:628,630` 说明含自修与收尾真实陈述（本范围未改，延续上轮实读）；proposal-state 13 例全过 | 通过 |
| spec R3 连接刷新 | 事件后仅本地 GET、序号/Abort 防迟到 | `ExternalDispatchSettings.tsx` 本范围零改动；facts-ui R3 四例（`:210,:253,:285`）在本轮 99/99 内重跑；上轮亲自实跑断开/核验两卡一致延续 | 通过 |
| spec R4 额度呈现 | 真实数值/范围、费用未知、不猜剩余 | 产品三模式实跑资源行原文「1 个工作片段 / 24 小时窗口；较低已批准策略优先；GitHub 费用未知，不猜剩余量。」；facts-ui `:124-126` | 通过 |
| spec R5 实现合同 | seam 签名/兼容字段/错误 JSON/helper 位置 | `repositoryFact(projectId,taskId,repositoryId)` 不变；`repositoryFacts` 行加法加 `reason`（`external-dispatch.ts:44-46,171`、client 类型同步）；错误 JSON 加法加 `requestId`（R6.2 要求）；helper 位置不变 | 通过（加法兼容） |
| spec R6.1/R6.2 | 见 P1/P2 矩阵 | 同上 | 通过（P1-3/P1-5 覆盖待补，见 F1） |
| tasks A01–A04 | 输入固定/Demo 阅读/新增状态判定 | 冻结哈希 4/4 实算；demo-reading 回执延续；本轮亲自重开冻结 Demo 抽屉两视口 | 通过 |
| tasks B01–B04 / R02 / R04 | 因果 RED | `red-green/r1/red-01.log` 8 项失败用例名与本轮测试逐条一致；`red-02-drawer-reread.log` 单例因果 RED；早期 red-baseline-probe 延续上轮核验 | 通过 |
| tasks C01–C05 / R03 / R05 | 最小 GREEN | diff 聚焦允许路径；实现逐行实读（门禁顺序、失败关闭、身份归属） | 通过 |
| tasks D01–D04 / R06 | 定向全绿＋正负例齐备＋门禁＋对照＋预检 | 独立定向 99/99、全量 exit 0；**R06 声称「确认→发布 private/public/unknown 正负例齐备」与候选测试不符（public 发布正例缺失）** | 待补（F1） |
| tasks R07 | 检查/对照/独立复核/推送回执停写 | 定向与全量本轮已独立重跑；产品对照本轮亲自完成；推送与 Issue 回执未到执行阶段 | 待执行 |
| Demo 抽屉页面/布局/导航 | 右固定 540px、390 全宽、四段＋企业＋仓库＋账户＋ footer 三按钮 | 本轮亲自实跑：Demo 1440 抽屉 box {x:900,w:540}、390 {x:0,w:390}；产品同视口 box 一致；章节顺序/主次/footer 一致（shots/ 并排） | 通过 |
| Demo 状态/关键交互 | 预览→确认→拒绝→重读→再确认；Escape 关闭 | 产品 drift 实跑全链路＋台账核验；capability Escape 实测关闭；焦点骨架未改延续上轮 | 通过 |
| Demo 设置页 | 连接卡事实刷新 | 本范围零改动，延续 independent-final-full 亲自实跑 | 通过（延续，有 diff 依据） |

## 5. TDD 真实性与变异测试

- RED 对应性：`red-green/r1/red-01.log`（24 tests/16 pass/8 fail）失败用例名与当前 `external-repository-facts.test.ts`/`external-proposal-state.test.ts` 逐条一致，缺陷语义对应 P1/P2；`red-02-drawer-reread.log` 为抽屉重读断言的单例因果 RED。未发现拿旧日志冒充本轮。
- 变异测试（隔离副本 `.local/r1-final/mutation`，`git archive d77d109` 导出＋node_modules 符号链接；文件备份还原，未用 git checkout；工作树零污染）：

| 变异 | 改动 | 结果 | 检出用例 |
| --- | --- | --- | --- |
| 基线 | 无 | 35/35 绿 | — |
| M1 | authorize 事实门禁整体关闭 | exit 1，4 fail | R6.1 private→public 等 |
| M2 | authorize 去掉 unknown 子句 | exit 1，1 fail | unknown↔unknown |
| M3 | publish 恢复「无 seam 即放行」 | exit 1，1 fail | publish 不可核实拒绝 |
| M4 | publish 去掉 unknown 子句 | exit 1，1 fail | unknown↔unknown publish |
| M5 | 失败结果 requestId 改为错误值 | exit 1，1 fail | R2 失败携带原 requestId |
| M6 | helper 去掉旧失败跳过 | exit 1，2 fail | R6.2 旧失败不冒充 |
| 还原 | 备份恢复 | 35/35 绿，逐字节比对一致 | — |

- 独立探针（隔离副本内，非候选文件）：public grant＋public fact 发布一次成功；public grant＋private fact 拒绝零出站零预留 → 2/2 通过（`logs/probe-public-publish.test.ts`、`logs/probe-public-publish.log`）。证明 R6.1 对 public 行为正确，缺口仅在候选测试覆盖（F1）。

## 6. 实际命令与结果

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| `node --test`（9 个外派/事实/状态/UI 定向文件） | exit 0，99 pass / 0 fail | logs/targeted.log |
| `npm run check` | exit 0；tests 4396 / pass 4283 / fail 0 / skip 113；build stamp `0.1.0-mvp.4 d77d109`（clean 候选） | logs/full-check.log |
| `npm audit --audit-level=high` | exit 0；仅 2 moderate（minimatch 经 Pi 1.4.0 链路，修复需升级 SDK 超出授权）；无 high/critical | logs/audit.log |
| 变异 6 项＋基线＋还原 | 6/6 检出，还原绿 | logs/mutation-*.log |
| 隔离产品实跑（drift/capability/stable）＋冻结 Demo 两视口 | 全部步骤通过 | logs/browser-facts-*.json、shots/ |

## 7. 亲自浏览器实跑与同视口对照

- 运行身份：隔离 `createHost`（临时 dataRoot/projectsRoot）＋合成 GitHub MCP 上游（仅回环，fetch 守卫拒绝任何非白名单外部请求）；合成 PAT/模型配置，不触真实 GitHub/模型/业务数据。Node v25.9.0，Chromium headless（Playwright）。候选 SHA d77d109（clean）。
- 截图登记（时间见 logs/browser-facts-*.json capturedAt；视口/状态如下）：

| 文件 | 视口/主题 | 页面/状态 |
| --- | --- | --- |
| shots/demo-drawer-1440-light.png | 1440×1000 亮 | 冻结 Demo 授权抽屉（540px 右固定） |
| shots/demo-drawer-390-dark.png | 390×844 暗 | 冻结 Demo 抽屉全宽 |
| shots/drift-drawer-1440-light.png | 1440 亮 | 产品预览 private＋真实额度行 |
| shots/drift-refused-reread-1440-light.png | 1440 亮 | 确认被拒后重读显示 public（错误文案经 DOM role=alert 实测） |
| shots/drift-drawer-390-dark.png | 390 暗 | 产品抽屉全宽（public 事实） |
| shots/capability-drawer-1440-light.png | 1440 亮 | unknown＋旧连接重新核验提示 |
| shots/capability-refused-1440-light.png | 1440 亮 | unknown 确认被拒、抽屉保持、台账零 work |
| shots/capability-drawer-390-dark.png | 390 暗 | 产品抽屉全宽 unknown |
| shots/stable-drawer-1440-light.png / -390-dark.png | 1440 亮 / 390 暗 | private 正例确认前后 |

- 对照结论：产品与冻结 Demo 抽屉同视口骨架一致（右固定 540px／390 全宽、章节顺序、主次区域、footer 三按钮、默认焦点在业务目标）；可见性事实行与提示为已有区域内的事实文字加法，未改布局/导航/页签。drift 全链路：预览 private→确认被拒（准确文案）→重读 public→再确认成功→台账 1 条 authorized work；capability：提示准确、确认被拒、零 work、Escape 关闭；stable：private 一致确认成功。截图不能单独证明交互，上述均经实际操作＋台账 API 核验。
- 说明：drift 模式 390 截图显示 public 系合成上游读取计数被窄屏抽屉自身读取消耗（夹具时序），非产品缺陷；状态已如实登记。

## 8. 项目硬约束核对

- 官方 SDK 原包：Pi 1.4.0 / MCP SDK 1.32.2 pin 未变（package.json 实读）；cross-spawn override 来自主线 #173 合并，非 SDK 改造。
- 禁改路径：`cloud-work-receiver/**`、会员包、`src/agent/`、`extensions/` 本范围 diff 为空。
- 零出站/零预留：publish 门禁先于 publisher；负例断言 `github.calls.length===0`、`listPublications===[]`；产品 capability 拒绝后台账 works=[]。
- 不自动扩权：`dispatchHostRead` 对缺工具拒绝先于 connector，无工具集扩写代码路径。
- 只读纪律：产品源码/测试/规格/固定证据零修改（结束 git status clean）；临时文件仅 `.local/r1-final/`（gitignore 第 31 行）；无 git 写操作；未启动真实模型/真实 GitHub/真实凭据。
- 状态词：本报告所有 PASS 均有本轮独立运行证据；未运行项单列待验证。

## 9. 发现分级

- **阻断：无。**
- **应修 F1**：`tests/external-repository-facts.test.ts` 缺「public grant＋public fact 发布一次成功」正例与「public grant＋private fact 发布拒绝」负例（确认→发布 public 方向仅行为被复核者探针验证，候选套件无持久用例）。`tasks.md:42` R06 已勾选并声称「确认→发布的 private/public/unknown 正负例齐备」，状态词与证据不完全相符。影响：回归覆盖缺口与记录准确性，非行为缺陷（门禁对称、变异 M1–M4 检出、探针 2/2）。修法：在该文件补 2 例（可复用 `seededV2(t,{visibility:'public',repositoryFact:...})`），重跑定向。
- **建议 S1**：`src/host/ui/ExternalDispatchDrawer.tsx:310` 拒绝错误提示位于可滚动正文，1440 视口拒绝后可能处于折叠线以下（footer 确认按钮仍可见）；建议拒绝时把错误提示滚入视口。不违反 R6.1（重读＋重新确认已验证）。
- **记录在案的例外（非发现）**：① `tests/external-agent-port-v2.test.ts` 允许路径外 1 行夹具补 `repositoryFact`，result.md 已记主 Agent 接受、无断言弱化（本轮 diff 实核仅夹具）；② `tests/external-dispatch-v2.test.ts`、`external-agent-port-host.test.ts` 夹具补 seam 同在允许路径内；③ cross-spawn override 为主线合并输入。

## 10. 结论

**待验证（无阻断）** —— 本轮复核范围内 P1/P2 行为、TDD 真实性、变异检出、全量门禁、审计、硬约束与同视口对照全部独立验证通过；但存在 1 项应修（F1：public 发布正/负例未入候选测试，R06 状态词需随补例更正）与下列待验证/待执行项，按纪律不写 PASS：

1. F1 补例并重跑受影响定向测试（作者侧，收口前）。
2. 真实 GitHub repository 元数据读取（真实平台联调）NOT_RUN；旧连接需重新核验才含 `search_repositories` 的提示已实现并实跑，真实平台召回仍待验证。
3. 用户对真实产品截图的明确确认：待 PM 在 PR 前展示（PM 门禁）。
4. R07 推送回执/停写、PM 终审、PR/CI：未到执行阶段。

F1 修复并受影响范围重验后，本复核范围可转通过；整体交付仍以 PM 终审与用户确认为准。本报告为作者侧预检性质，不替代工程规范第 4 节最终独立复核。

- 复核档位：全量档；未做项：无（变异测试、全量门禁、逐项矩阵、亲自浏览器对照均已执行）。