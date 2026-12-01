# 会员包企业场景的安全外派兼容与授权边界 · 阶段验证结果与证据索引

2026-12-01 · 关联工单：[Issue #170](https://github.com/gadfly-hbo/OptraCall/issues/170) · 总单：[Issue #165](https://github.com/gadfly-hbo/OptraCall/issues/165) · 分支：`work/antigravity/issue-170-member-pack-dispatch-design`

---

## 1. 基线、环境与零改动核验

- **核实基线 `origin/main`**：`52024598549d400f12a2d693ab17897dd76f7edb`
- **唯一领取记录**：[Issue #170 comment #7315126919](https://github.com/gadfly-hbo/OptraCall/issues/170#issuecomment-7315126919)
- **环境与官方组件版本**（`/home/antigravity/env-setup.sh` 退出码 0）：
  - Node.js `v25.9.0`、npm `11.12.1`、Chrome `/usr/bin/google-chrome` + Python Playwright
  - `@earendil-works/pi-coding-agent@1.4.0`（原包锁定，零改动）
  - `@modelcontextprotocol/sdk@1.32.2`（原包锁定，零改动）
  - `AGENT_SESSION_INTERFACE_VERSION = 3`（Interface v3）
- **严格范围边界核验**（`git status --short` 仅含 `openspec/changes/member-pack-external-dispatch-design/`）：
  - `src/`、`tests/`、`package.json`、`package-lock.json`：**零修改**
  - 一期冻结基准 `openspec/changes/agent-brain-external-collaboration/v0.5/`：**原字节零改动**（SHA-256 逐项核对一致）：
    - `v0.5/spec.md`：`fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`
    - `v0.5/tasks.md`：`c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`
    - `v0.5/ui-demo.html`：`702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`

---

## 2. 实际执行命令与结果汇总

| 检查项 | 实际执行命令 | 结果 | 原始证据 |
| --- | --- | --- | --- |
| **隔离安全反例复现（CE-01 ~ CE-06）** | `node --test openspec/changes/member-pack-external-dispatch-design/counterexamples/reproduce-counterexamples.ts` | **PASS（6/6，4.85s）** — 零修改复现自由文本侧信道、既有 `disclosure-candidates` 与 `asset-candidates` 越界吐出、个人账号绕过 grant、撤权后 claim/resume/`resume-resume` 与 `server.ts:2515` 缓存未联动、`allowlist` 本地过滤与上下文起点及闭环 | [evidence/counterexamples.txt](evidence/counterexamples.txt) |
| **既有外派主合同基线测试** | `node --test tests/external-agent-port-host.test.ts` | **PASS（6/6，22.44s）** — 未改任何测试或源码 | [evidence/baseline-external-agent-port-host.txt](evidence/baseline-external-agent-port-host.txt) |
| **会话边界与官方包锁校验** | `npm run check:agent-sessions` | **PASS**（`Agent session integration boundary and pinned SDK materials: PASS`） | [evidence/check-agent-sessions.txt](evidence/check-agent-sessions.txt) |
| **高危依赖审计** | `npm audit --audit-level=high` | **PASS（exit 0）** — 0 high / 0 critical（仅上游 `@earendil-works/pi-coding-agent@1.4.0` 传递的 2 个 moderate `minimatch`） | [evidence/npm-audit-high.txt](evidence/npm-audit-high.txt) |
| **真实 Chrome 合成 Demo 渲染与交互检查** | `python3 openspec/changes/member-pack-external-dispatch-design/evidence/browser/verify-demo.py` | **PASS** — 0 console error、0 page error、0 外呼网络请求；25/25 横向溢出检查通过（1440×1000 / 1024×900 / 390×844 × 亮/暗 × 三视图及抽屉）；6/6 交互链路通过（含 `optracall-work/v2` register/control 精确线协议、双触发按钮与草稿隔离回归）；全部 12 张渲染原图均已逐张实看并完成两轮视觉与协议对齐修复 | [evidence/browser/browser-verification.json](evidence/browser/browser-verification.json) 及 12 张原图 |

---

## 3. 合成 Demo 实看原图清单（均已通过 `view_file` 人工审阅）

位于 [evidence/browser/](evidence/browser/)：
- `01-task-b1-1440-light.png`（1440×1000 亮色，默认方案 B1 + `deny-detail`，180px 左栏 / 310px 右栏 / 四页签 / 个人账号禁用 vs Host 通道隔离）
- `02-drawer-b1-1440-light.png`（540px 右侧抽屉展开、背景 `inert`、默认零摘录与 `cite-summary`/`020_clean` 禁用态）
- `02b-drawer-preview-1440-light.png`（抽屉底部展开的精确 ` ```optracall-work/v2` Issue 预览、Host 本地绑定元数据分离展示、实时字节数/SHA-256 与不可追回警示）
- `03-external-revoked-1440-light.png`（外部协作页 `409 member_pack_permission_changed` 撤权本地冻结、不可追回诚实声明、精确 `renderExternalWorkControl` `action:"supplement"` / `revision:1` 预览与显式云端 `cancel`）
- `04-option-a-blocked-1440-light.png`（方案 A 禁止外派准确提示，消除原“去账号连接开启 GitHub”死循环）
- `05-drawer-b2-allowlist-warning-1440-light.png`（方案 B2 `allowlist` 禁用 Agent 预填 + 本地敏感特征提醒及非完备检测明示）
- `06-compare-1440-dark.png`（1440×1000 暗色 `#compare`：A/B/C 横向对比表、CE-01..CE-06 卡片与 D01..D07 交互决策试算）
- `07-setup-1024-dark.png`（1024×900 暗色 `#setup`：个人账号工具 vs Host 冻结外派绑定隔离与 `Interface v3` 边界）
- `08-task-b1-1024-light.png`（1024×900 亮色任务工作区）
- `09-task-b1-390-light.png`（390×844 亮色窄屏，移动导航按钮正常显现、零横向溢出）
- `10-task-b1-390-dark.png`（390×844 暗色窄屏）
- `11-drawer-b1-390-dark.png`（390×844 暗色全宽抽屉，底部三按钮全宽纵排无窄折行）

---

## 4. 四点产品原则检查结果

- **Host 管环境**：明确由 Host 执行三层授权、通道解耦（`task.serviceConnections` vs `externalDispatchBinding` 10 处接缝统一解析）、披露候选交集、模板逐字节锁死、`ExternalDispatch.control()` 对 `cancel` 的显式豁免与撤权四步联动；不靠提示词替代权限检查。
- **Agent 自主执行**：普通内部查询与计算零审批、零强制顺序；交付本地保全后由原 Agent 自主核验；仅在 `allowlist`（若用户选 B2）登记明确环境防泄漏边界（禁 `external_work_propose`）。
- **优先复用 Pi**：完整复用 `Interface v3`、`ProjectAgent`、官方 Pi `1.4.0` 与 MCP `1.32.2`、`ServiceConnectionManager`、`ExternalDispatch` 与 `ResourceGrantStore`，零第二 Runtime、零并行权限库。
- **减少人的操作**：日常查询零逐条审批；外派保持单抽屉一次确认与一键手动拉取；方案 A/B/C 均消除原 UI 死循环；且不以减少点击为由省略逐字节出站预览或放开个人账号工具。

---

## 5. 明确未执行项（`NOT_RUN` — 禁止冒充通过）

| 项目 | 状态 | 原因 |
| --- | --- | --- |
| 产品代码实施（`E01`–`E08`）与 `npm run check` 全仓改造验证 | `NOT_RUN` | 本阶段严格限于设计与隔离反例；待 PM 审核与用户明确确认 `D01–D07` 及追加实施授权后再执行 |
| 真实 GitHub 账号凭据与真实 GitHub Actions 云端接单器联调 | `NOT_RUN` | 本阶段禁止开启真实个人连接、外发真实数据或修改目标仓权限/workflow |
| 真实模型（LLM Provider）端到端调用 | `NOT_RUN` | 本阶段禁止调用真实外部模型 |
| macOS 实机 `sandbox-exec`（无网络沙箱）验证与设备部署 | `NOT_RUN` | 当前在 Linux VM（无 `sandbox-exec`）运行，且本阶段禁止触碰部署或设备服务 |
| PR 前真实产品截图用户确认 | `NOT_RUN` | 本阶段不开 PR、不合并；本包合成 Demo 确认绝不替代后续实施阶段 PR 前的真实产品截图确认 |

---

## 6. 独立（非作者上下文）复核记录

由隔离只读复核子代理（`bd33d524fd7f27efa6563c7e423acc93`）对照 `AGENTS.md`、工程规范 v1.18、`docs/agent-session-integration.md`、Issue #170 与 `52024598` 主线源码逐项交叉核查：

- **初轮发现（0 Blocker / 3 Major / 2 组 Minor）与已落地整改**：
  1. **MAJOR-1（Demo 两处 `||` 短路导致空协作页「打开确认外派抽屉」与方案 C 右栏开关按钮无响应）**：已改为独立事件绑定，并在 `verify-demo.py` 增加对 `#btn-open-drawer-empty` 与 `#btn-rail-ent-switch` 的实测回归断言（PASS）。
  2. **MAJOR-2（Demo 中 `optracall-work/v2` register 围栏/键名及 control 预览与真实 `external-work-v2.ts`/`external-work-control.ts` 解析器不一致）**：已完全对齐精确 ` ```optracall-work/v2` 围栏、`REGISTER_KEYS` 与 `action:"review"`/`"supplement"`（`revision:1`）线协议，并将 `memberPackPolicyFingerprint` / `personalToolsDisabled` 移出云端 register JSON 作为 Host 本地元数据独立展示；已重跑 Chrome 截图并实看 `02b`、`03`。
  3. **MAJOR-3（4 项源码既有缺口与接缝补全）**：
     - 补全并实测复现同族未鉴权路由 `GET .../external-dispatch/asset-candidates`（`server.ts:4400-4414`，加入 CE-02 实测断言）与 `POST .../external-dispatch/resume-resume`（`server.ts:4506-4513`，加入 CE-04 实测断言）；
     - 补全 `server.ts:2515` 早返回未清脏缓存根因及新建会员包不触发 `retireProjectPermission`（`member-pack-host.ts:4099`），修正 `reproduce-counterexamples.ts` 注释；
     - 补全 `ExternalDispatch.control()`（`external-dispatch.ts:461, 519`）在禁用/回退态下会 403 拦截云端 `cancel` 的制约，在 `spec.md`/`tasks.md`/`MPD-07`/`MPD-13` 明文要求对 `cancel` 豁免 `policyFingerprint` 与 `externalDispatchAllowed`；
     - 补全 `server.ts` 全部 10 处 `task.serviceConnections?.github` 读取点与 `invalidate`/`affectedTasks`/`policyCurrent` 解耦映射。
  4. **MINOR 项**：已修正 `role="radiogroup"`→`role="group"`、`allowlist`/`deny-detail` 草稿隔离与切回权限态 `revokedFrozen` 重算、左栏快捷文案、UI 精确行号（`TaskWorkModeCard.tsx:113`、`ExternalDispatchDrawer.tsx:155, 228`）、`D02=B2` 与 `D04-B` 关系说明、IN06 改文件边界，以及 `check-agent-sessions.txt` / `npm-audit-high.txt` 落盘链接。
- **二轮独立复验终判：`PASS`** — 复核子代理（`bd33d524fd7f27efa6563c7e423acc93`）逐项核验 `MAJOR-1`、`MAJOR-2`、`MAJOR-3` 及 `MINOR-1`/`MINOR-2` 均已关闭（`RESOLVED`），并复看更新后的 `01`、`02b`、`03` 渲染原图，确认 `git diff HEAD` 为空、仅新增 `openspec/changes/member-pack-external-dispatch-design/` 且一期冻结 `v0.5/` 字节零变动，结论 **`PASS`**。


