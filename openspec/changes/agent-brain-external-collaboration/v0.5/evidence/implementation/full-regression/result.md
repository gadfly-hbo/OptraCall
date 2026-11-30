# E10 全量因果回归 · 公共消费者 · 平台适用性 实施结果 · 2026-11-30

状态：**全量 `npm run check` 端到端 PASS（第二次）**。本记录只证明隔离工程回归；真实 GitHub/Actions/模型/业务采用、以及 **E09 Demo↔产品同视口视觉对照（NOT_RUN，主会话当前无视觉能力）** 不在本记录覆盖范围内，UI 门禁保持未过。

## 1. 范围与候选

- 任务：Issue #155 v0.5 E10（tasks.md 第 29 行）：因果反例→永久回归、官方来源/版本/无覆写、受影响公共消费者、完整 `npm run check`；Linux `unsupported_protection` 由真实平台适用性处理，绝不删保护/断言换绿。
- 候选：代码起点 `ce358d84e059fa19022d9d51d17e92cbf9326751`（E09）；本片只改 2 个既有测试文件的 3 处状态标签断言并新增 2 处治理断言（见 §2）。冻结基线 `7cc59ea57d16848667d3f743d37c743dfb5650d1`。

## 2. 全量检查与两处失败的根因

- 第一次 `npm run check`（[logs/e10-full-check.log](logs/e10-full-check.log)）：会话边界 PASS；`npm test` **4238 项：4123 过、2 败、113 跳过**，因 `npm test` 失败 build 未执行。
- 两处失败同根因，均为 `actual 'excluded' / expected 'disabled'`：
  - `tests/project-method-adjustment-gaps-v020.test.ts` PG02「a later known-error change fails only the existing affected Task start and its precise semantic read remains refused」
  - `tests/studio-phase2-consumption.test.ts` SU10/22「confirmed incorrect methods are not current Agent evidence or directory recommendations」
- 根因：E01/E02 对 `src/host/semantic-context-service.ts` 的一行修正——已确认已知错误（`issue.status === 'confirmed'`）的 Agent 读取结果由 `state:'disabled'` 改为 `state:'excluded'` 并附 `governance:{authority:'published-SAP-method', issue}`，`...item`（含 `body:null`）与 `gaps:['known-error-not-current-evidence']` 不变。该改动由**既有** `s4-graph-authority` 测试所要求（图权威把带治理记录的 `excluded` 映射为排除），当时只核对了该测试，未跑全量，两个旧测试在 E10 才暴露。
- 保护未放宽的核对：两处测试的核心保护断言（`body === null` 读取被拒、`title === null`、gaps 含原因、不进目录推荐、Task 启动 `project_plan_method_unavailable` 失败且无静默替换、无原任务运行）全部保留；产品消费者对 `disabled`/`excluded` 的拒绝逻辑相同（`external-mcp/original-asset-reader.ts:126` 与 `external-disclosures.ts:122` 均把两者映射为资格撤回），全仓无任何按 `state==='disabled'` 单独放行的逻辑。
- 修正（只改标签、不动保护）：PG02 与 SU10/22 的 3 处 `state` 断言改为 `'excluded'`，并**新增** `governance.authority === 'published-SAP-method'` 断言；`studio-phase2-consumption.test.ts` 中企业资料被禁用的 `disabled` 断言（另一条路径）保持不变。两文件 12/12（[logs/e10-two-files-green.log](logs/e10-two-files-green.log)）。
- 第二次 `npm run check`（[logs/e10-full-check-2.log](logs/e10-full-check-2.log)）：会话边界 PASS；`npm test` **4238 项：4125 过、0 败、113 跳过、0 取消**（572 s）；`npm run build` PASS（`Trial build: 0.1.0-mvp.4 ce358d8+local-changes`）；`exit=0`。

## 3. 断言/保护审计（相对冻结基线）

- 删除的断言行：105 条，全部位于有意重构的三处——被删除的 `tests/external-inbox.test.ts` 与重写的 `external-inbox-resume-wiring.test.ts → external-pull-wiring.test.ts`（E05 移除默认轮询）；设置页旧 WB／"资产工作 MCP"文案（E09）；抽屉旧 WB 模式／资产复选框流程与"本次必要授权"标题（E03）。
- 关键保护在新测试中均有替代（抽查）：无 WB 入口与模式选择（`external-dispatch-v2-ui.test.ts:133-134`）、确认只发一次授权（`:171/:221/:279 bodies.length===1`）、披露复选框（`:199-201`）、autoResume 可关（`:233`）、云端未就绪阻断新外派而取消/内部零出站（`:284`）、快照零表单控件（`:384/:404`、`external-grant-snapshot-ui.test.ts:167-171`）。
- 本分支新增的 `skip` 仅 1 处：`tests/local-asset-mcp-runtime.test.ts:334` 受管执行用例 `{ skip: process.platform !== 'darwin' }`，与仓库既有受管执行测试（`weather-agent-flow`、`target-forecast-skills`、`subagent-runtime`）的平台约定一致；在 macOS 本地实际运行、未跳过。
- 保护文件：`src/agent/protected-tools.ts`、`automatic-verification-*` 相对基线无改动；`unsupported_protection` 仍是既有的真实平台适用性行为（`protected-tools.ts:218` 非 macOS／无 `sandbox-exec` 即失败关闭），`experience-learning-runtime`/`case-decision-runtime` 断言该错误如实浮现，未被删改。`src/host/external-mcp/bootstrap.ts` 的改动是 E02 删除对官方 `McpServer.registerTool` 的覆写（`external-mcp-no-override.test.ts` 静态守卫通过）。
- 113 个跳过为既有环境条件测试（真实 soffice 页面渲染、官方 Semantica/Pi 组合、原生来源、图 worker 等），与本分支无关；可见 SKIP 清单见首次全量日志。

## 4. 官方来源与依赖

- `package.json`／`package-lock.json` 相对基线无变化；官方 Pi SDK 1.4.0／MCP SDK 1.32.2 未升级、未改包（`check:agent-sessions` PASS；官方归档校验按仓库约定另行执行）。

## 5. 未覆盖（如实）

- E09 Demo↔真实产品 1440×1000／1024×900／390×844 亮暗同视口对照与 1024/390 浏览器实测：**NOT_RUN**（主会话当前模型无视觉能力，已两次验证），UI 门禁未过。
- 真实 GitHub MCP 输出形状、真实 Actions 安装/权限/保护/状态 ref、真实模型核验、业务/Semantica 采用：NOT_RUN。
- Linux CI 实跑：由 PM 的 CI 承担；本地 macOS 全量已 PASS。

## 6. 原始证据索引

- 本目录 logs/（与 /tmp/oc155-v05/logs/ 同源同名；入库前扫描真实令牌模式 0 命中）：e10-full-check.log（第一次，2 败）、e10-full-check-2.log（第二次，PASS）、e10-two-files-green.log。
