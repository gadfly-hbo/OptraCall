# 会员包企业场景的安全外派兼容与授权边界 · 任务目标执行清单 v0.1

2026-12-01 · 关联工单：[Issue #170](https://github.com/gadfly-hbo/OptraCall/issues/170) · 总单：[Issue #165](https://github.com/gadfly-hbo/OptraCall/issues/165) · 基线 `origin/main`：`52024598549d400f12a2d693ab17897dd76f7edb`

> **范围冻结说明**：本单当前处于**可领取阶段：仅方案设计与隔离反例，禁止实施产品放权**。下列 `P` 组为本轮可交付范围；`E` 组全部为**确认后实施任务**，须待 PM 审核、用户明确确认 [spec.md](spec.md) / 本清单 / [ui-demo.html](ui-demo.html) 及 `D01–D07` 并在 Issue #170 追加实施授权与冻结版本后才可开工。

---

## 目标与预期交付

- **本阶段目标**：以未修改的真实代码与可执行隔离反例厘清企业会员包权限合同与任务市场外派的真实冲突，重点评估“Host 冻结外派工单窄出口（个人任意账号工具继续禁用）”的可行性与局限，给出 A/B/C 三方案对比、7 项明确决策点（`D01–D07`）、简洁规格、任务清单与可点击合成 Demo，交 PM 审核与用户确认。
- **硬性禁做**：不修改 `src/`、`tests/`、`package.json`、`package-lock.json` 或一期冻结 `openspec/changes/agent-brain-external-collaboration/v0.5/`；不开启真实个人连接、不外发业务数据、不调真实模型、不改企业授权或设备服务；本轮交回前不开 PR、不合并。

---

## P · 本轮方案设计与隔离反例（可领取阶段）

| ID | 任务与完成条件 | 状态 | 证据位置 |
| --- | --- | --- | --- |
| **P01** | 读取根 `AGENTS.md`、工程规范 v1.18、`agent-session-integration.md`、一期冻结 `v0.5` 三件、Issue #170 与总单 #165；核实最新 `origin/main`（`52024598549d400f12a2d693ab17897dd76f7edb`）、环境（Node 25.9.0 / Pi 1.4.0 / MCP 1.32.2）、建独立分支并留言回读领取。 | `[x]` 已完成 | [Issue #170 领取评论](https://github.com/gadfly-hbo/OptraCall/issues/170#issuecomment-7315126919)、[result.md](result.md) |
| **P02** | 只读梳理 `member-pack-host.ts`、`member-pack-data-view.ts`、`server.ts`、`project-session.ts`、`external-*.ts`、`service-connection-manager.ts` 及前端组件，固定现有权限合同、建设 owner 豁免边界、全出站面盘点与既有实现缺口。 | `[x]` 已完成 | [spec.md §2–§3](spec.md) |
| **P03** | 编写并实跑可执行隔离反例套件（CE-01 ~ CE-06），零修改源码复现零摘录自由文本侧信道、既有 `disclosure-candidates` 越界吐出、个人账号工具绕过 grant、撤权后 claim/resume/缓存未联动、`allowlist` 本地过滤与上下文起点，保留原始日志。 | `[x]` 已完成 | [counterexamples/reproduce-counterexamples.ts](counterexamples/reproduce-counterexamples.ts)、[evidence/counterexamples.txt](evidence/counterexamples.txt) |
| **P04** | 完成 [spec.md](spec.md) 与本清单：重点评估方案 B（Host 冻结窄出口）可行性与技术局限，横向对比方案 A/B/C，完成四原则前置检查、IN01–IN07 与官方包复用说明、安全回退、用户决策点 `D01–D07` 及后续正反验收 `MPD-01`–`MPD-16`。 | `[x]` 已完成 | [spec.md](spec.md)、[tasks.md](tasks.md) |
| **P05** | 完成严格 CSP 封闭、零外呼的合成可点击 Demo（[ui-demo.html](ui-demo.html)）与走查映射（[demo-guide.md](demo-guide.md)），覆盖方案 A/B1/B2/C 切换、`deny-detail`/`allowlist`/`construction-owner`/`revoked` 四类状态、逐字节预览抽屉、撤权联动与安全反例互动演示；在真实 Chrome 完成 1440×1000 / 1024×900 / 390×844 亮暗渲染、交互核查并实际查看原图。 | `[x]` 已完成 | [ui-demo.html](ui-demo.html)、[demo-guide.md](demo-guide.md)、[evidence/browser/browser-verification.json](evidence/browser/browser-verification.json) |
| **P06** | 对完整设计包执行独立（非作者上下文）复核与四原则检查，核对零修改 `src/`/`tests/`/`v0.5/`、`npm run check:agent-sessions`、`npm audit --audit-level=high` 与基线测试，提交推送独立任务分支并回读完整 SHA，按规范回执交回 PM（不开 PR、不合并）。 | `[x]` 已完成 | [result.md](result.md)（独立复核二轮终判 `PASS`） |

---

## D · 待用户确认的决策项（用户明确确认前禁止进入 E 组）

- [ ] **D01**：整体路线选择（`A` 准确提示+收口 / **`B` Host 冻结窄出口 [推荐]** / `C` 完整企业四层治理）
- [ ] **D02**：受限消费项目准入分层（**`B1` 仅 `deny-detail` [推荐]** / `B2` 含 `allowlist` 人工起草+告警）
- [ ] **D03**：受限任务默认披露摘录边界（`D03-1` 仅零摘录 / **`D03-2` 默认零摘录+仅限可外发定义 [推荐]** / `D03-3` 含汇总）
- [ ] **D04**：是否要求原权责维护主体（`grantAuthority`）预先开启项目外派开关（`D04-A` 否 / **`D04-B` 是 [推荐]**）
- [ ] **D05**：受限任务 Agent 外派工具面（**`D05-A` 保留字节锁死 `publish` [推荐]** / `D05-B` 仅 Host 发布、Agent 仅只读与核验）
- [ ] **D06**：会员包撤权/过期后对云端 active claim 的取消触发（**`D06-A` 本地冻结+一键显式发云端取消 [推荐]** / `D06-B` 自动发云端取消）
- [ ] **D07**：建设 owner 项目现行豁免边界（**`D07-A` 维持现状+抽屉风险提醒 [推荐]** / `D07-B` 统一纳入窄出口隔离）

---

## E · 确认后的工程实施任务（全部待确认与追加授权，本轮禁止执行）

| ID | 实施切片与完成条件（按确认后的 D01–D07 裁剪） | 对应验收 | 状态 |
| --- | --- | --- | --- |
| **E01** | **安全收口（A/B/C 均必做）**：① `disclosure-candidates`、`asset-candidates` 与 `qualifyAssets` 接入 `externalDispatchProfile` 及 `memberPack` 三层授权交集；② `externalDispatchProfile`/`externalDispatch` profile 回调在查缓存前实时校验 `memberPack.getProjectToolScope(projectId)` 并覆写/删除 `externalProfileByTask`（修补 `server.ts:2515`），同步在 `retireProjectPermission` 与新建会员包时清缓存；③ 补 CE-02/CE-04 因果 RED→GREEN 永久回归。 | MPD-01, MPD-02 | `[ ]` 待用户确认后授权 |
| **E02** | **Host-only 外派传输绑定解耦（选 B/C）**：新增 `task.externalDispatchBinding`（仅 Host 读写，绝不进入 `createBoundServiceTools`），保持 `taskServiceEligibility` 对受限任务为 `false`、`service_profile_restricted` 403；由单一 Host 解析器统一覆盖 `server.ts` 全部 10 处 `serviceConnections?.github` 接缝（含 `invalidate`/`affectedTasks` `:252-253`、`policyFingerprint`/`policyCurrent` `:754-755`、`publicationBindingAvailable`、Publisher、ReceiverReadiness、CloudPull、dispatch-options 与 publish）。 | MPD-03, MPD-04, MPD-12 | `[ ]` 待用户确认后授权 |
| **E03** | **分层准入与窄工具面（选 B/C）**：按 D02/D04/D05 落实 `deny-detail`（及可选 `allowlist`）准入、披露候选交集、`external_work_propose` 边界与 `ProjectAgent` 窄工具注册（如窄化 `ProjectAgentOptions` 须按 IN06 同步 `docs/agent-session-integration.md`）；更新 `tests/external-agent-port-host.test.ts` 并保留受限零个人工具、非授权态零外派工具断言。 | MPD-05, MPD-06, MPD-09, MPD-11 | `[ ]` 待用户确认后授权 |
| **E04** | **权限指纹绑定与撤权联动（A/B/C）**：`WorkGrant` 仅 Host 本地加法字段 `memberPackPolicy`（不入云端 `register` JSON）；`retireProjectPermission` 同步暂停 `externalResume`；`POST .../resume-resume`、`taskAvailable`、`authorize`/`publish`/非 cancel `control` 校验实时权限指纹；**`ExternalDispatch.control()` 对 `cancel` 显式豁免 `policyFingerprint` 与 `externalDispatchAllowed` 拦截**，确保撤权/回退后云端 `cancel` 可发出，撤权后 `cloudPull` 仅审计不触发续接。 | MPD-07, MPD-08 | `[ ]` 待用户确认后授权 |
| **E05** | **前端 UI 对齐确认 Demo（A/B/C）**：按本包确认 Demo 的浏览器阅读与 DOM/CSS 映射更新 `TaskWorkModeCard`、`ExternalDispatchDrawer`（逐字节完整出站预览 + 不可追回明示）、`ExternalWorkPanel`（撤权冻结态 + 云端取消）与 `TaskServiceConnections`（清楚区分个人工具禁用 vs Host 窄通道），保留 180px/310px/540px/四页签与三宽亮暗。 | MPD-06, MPD-10 | `[ ]` 待用户确认后授权 |
| **E06** | **兼容回退开关与只读兼容**：实现受限外派特性开关（可回退为方案 A 且保留 E01 安全收口），验证旧台账/旧会话/旧报告零改写兼容与回退后云端 `cancel` 可用。 | MPD-13 | `[ ]` 待用户确认后授权 |
| **E07** | **全量回归与安全反例转正**：运行 `npm run check`、`npm audit --audit-level=high`、受影响消费者（普通外派/个人连接/会员包/M4/M5/M6）回归及隔离合成端到端路径；明确标记真实 GitHub/真实模型/macOS 实机为 `NOT_RUN`。 | MPD-12, MPD-15 | `[ ]` 待用户确认后授权 |
| **E08** | **逐项矩阵、独立复核、PR 前真实产品截图确认与交付**：非作者完成 spec/清单/Demo 逐项矩阵与四原则专项检查；PM 展示真实产品截图并取得用户针对该候选明确确认后，再开 PR（`Refs #170`）、核对 PR head CI、获授权 squash 合并及 `main` push CI。 | MPD-14, MPD-16 | `[ ]` 待用户确认后授权 |

---

## M · 本轮设计交回核对

- [x] **M01**：所有结论与源码行号精确对应 `52024598549d400f12a2d693ab17897dd76f7edb`，CE-01 ~ CE-06 隔离反例 6/6 可复现，未知与不可证明边界诚实标注。
- [x] **M02**：`src/`、`tests/`、`package.json`、`package-lock.json` 与一期 `v0.5/` 冻结件零改动（`git diff --stat` 与 SHA-256 核验）。
- [x] **M03**：合成 Demo 在真实 Chrome 完成 1440×1000 / 1024×900 / 390×844 亮暗渲染、交互测试与原图查看，无横向溢出、焦点圈定有效。
- [x] **M04**：完成独立（隔离上下文）复核与四原则检查（终判 `PASS`），推送独立分支并回读远端完整 SHA，按工程规范 v1.18 回执表交回 PM（暂不开 PR、不合并）。
