# .qoder/ 本地目录忽略规则

## 目标、授权与基线

用户在 2026-11-30 会话中提出两项要求：读取仓库代码文档做摘要；将 `.qoder/` 放入 `.gitignore`，使 git 不推送该目录、clone 与更新都不覆盖它。

基线为 `418a8f8a2d6c627cd1984a4e87924b1349228bb2`（`docs: 发布工程规范 v1.18 并停用旧专项移交模式 (#159)`）。fetch 后 `origin/main` 为该提交，本地 `main` 由 `032e8dd` 快进到该提交后在其上建立独立分支 `work/qoder/ignore-qoder-dir`。

本轮属简单、范围闭合的仓库卫生修正，按工程规范第 3 节沿用结果记录形式，不另建 spec：只改 `.gitignore` 一行，不动产品代码、依赖、接口、持久化、构建、配置和输入。不切换服务、不操作设备、不调用真实模型、不改任何 Host／Agent 职责边界。

## 冻结范围与执行清单

- [x] 01 在 `.gitignore` 的「Local SDK state and product workspaces」段加入 `/.qoder/`，与既有 `/.pi/`、`/.optracall/`、`/.local/` 同一锚定风格。
- [x] 02 证明该规则使 `.qoder/` 不被 git 跟踪、不被 `git add -A` 暂存、不出现在 `git status --porcelain=v1 --untracked-files=all`。
- [x] 03 证明更新流程的脏树检查与快进合并不受 `.qoder/` 影响，且 `.qoder/` 内容在合并后完好。
- [x] 04 跑 CI 同口径适用检查（`npm run check`），记录完整退出码与失败／跳过项。
- [x] 05 记录无 UI 影响分析与截图不适用理由，由非作者独立复核核定。
- [x] 06 完成职责边界与复用检查结论。
- [x] 07 非作者独立复核完成：结论 PASS、无阻断项；无 UI 影响核定成立，Demo 与截图门禁核定为「有依据的不适用」。
- [x] 08 PR 实际 head CI 通过并获授权 squash 合并、`main` push CI 通过、本地 `main` 安全快进：已完成，实际身份见「合并交付与原位归档」节。

## 复现与修正

**复现（修正前，`/.qoder/` 未被忽略）**

1. 工作树存在 `.qoder/` 时，`git status --porcelain=v1 --untracked-files=all` 非空。更新流程 `scripts/trial-update.mjs:29` 以该输出为空作为硬前置，非空即抛 `trial_checkout_dirty`，用户侧提示为「产品副本中有本地改动，已停止操作并保留现场；请反馈检查。」（`scripts/trial-launcher.mjs:28`）。因此 `.qoder/` 一旦出现在工作树，「更新并启动 OptraCall.command」会被整体阻断，用户无法再更新到新 `main`。
2. **同一条未忽略状态还有第二条独立阻断路径**：构建身份生成 `scripts/stamp-build.mjs:22` 用 `git status --porcelain=v1 --untracked-files=normal` 计算 `dirty` 字段，未忽略的 `.qoder/` 会使 `dirty=true`，启动入口据「包版本与源码树须与构建身份一致」拒绝启动（`build_checkout_mismatch`）。即：未忽略时不仅无法更新，**已构建的版本也会因身份被判脏而拒绝启动**。此路径由独立复核者的变异测试复现并补记。
3. `git add -A` 会把 `.qoder/` 下文件纳入暂存区，一旦提交即被推送到 `https://github.com/gadfly-hbo/OptraCall.git`（公开仓库），违反「git 不 push」要求。
4. 仓库 `origin` 的 pushurl 设为 `DISABLED`（`docs/macbook-trial.md`「该副本禁用默认代码 push」），本机为 MacBook 浅克隆，默认推送路径本已禁用；忽略规则同时保证不依赖该禁用开关。

**修正**

`.gitignore` 第 30 行新增 `/.qoder/`，根锚定，与同段既有条目一致。

**修正后的实测（本机 `/Users/huangbo/Dev/OptraCall`，分支 `work/qoder/ignore-qoder-dir`）**

- `git check-ignore -v .qoder/ .qoder/settings.json` → 均命中 `.gitignore:30:/.qoder/`。
- `git status --porcelain=v1 --untracked-files=all` → 不出现任何 `.qoder/` 条目。（测量时点：提交前的 `6414e49` 工作树，输出含本轮自身的 ` M .gitignore`；提交后该命令输出为空。）
- 对照实验见 `.local/ignore-qoder-dir/repro.sh` 与 `repro.log`：在临时仓库分别以「有规则」「无规则」两种 `.gitignore` 跑同一组断言，6/6 通过。

## 关于「clone 更新不覆盖」的准确结论

需要如实区分两项机制，避免把 git 既有语义记成本次新增能力：

- **快进合并不覆盖未跟踪文件**：`git merge --ff-only` 不触碰未跟踪／被忽略的目录。这在加规则前后都成立，对照实验两组均通过。因此「更新不覆盖 `.qoder/` 内容」本身不是本次改动带来的能力。
- **本次改动真正解决的是另外三条**：一是把 `.qoder/` 从更新流程的脏树判定中排除，使「更新并启动」不会被 `trial_checkout_dirty` 整体阻断；二是把它从构建身份的 `dirty` 判定中排除，使已构建版本不会被 `build_checkout_mismatch` 拒绝启动；三是确保 `.qoder/` 不被 `git add -A` 暂存提交，不会被推送到公开远端。

**「clone 更新不覆盖」的实际含义**：全新 clone 不会包含 `.qoder/`（仓库中不存在该目录），首次运行由本地工具自行创建；后续「更新并启动」按上段实测保留该目录内容。用户若要求旧 clone 继续保留本地 `.qoder/`，依赖的正是上述忽略规则生效。

## 适用性分析

**无 UI 影响**：本轮唯一改动是 `.gitignore` 中一行匹配规则。`.gitignore` 不进入构建资产与 `dist/` 产物（`scripts/stamp-build.mjs` 的 `collect()` 显式跳过点文件，永不将其纳入被哈希的资产清单），不进入任何 Host 运行时读取路径，不改变任何页面布局／导航／交互／状态，不改变任何 API 契约。需精确表述的一点：`.gitignore` 作为提交内容会改变 `HEAD^{tree}`，故构建身份的 `tree`／`commit` 两个 SHA 字段随之变化并经 `/api/health` 的 `runtime` 暴露——这是**任何提交的固有行为**，非本改动特有；`dist/` 的资产字节与页面渲染内容不受影响。依据工程规范第 4 节「无 UI 影响与其他验收分别记录」，不按目录名或「只改后端」推定，而是逐项核对：无新增／修改组件、无样式变更、无构建输入变更、无运行时配置变更、无用户可见文案变更。

**Demo 与截图门禁不适用**：冻结 UI Demo、spec、任务清单中均无与 `.gitignore` 相关的条目；本轮不涉及任何用户界面，故无「冻结页面／状态」可映射，无真实产品截图可展示。依工程规范第 4 节第 6 款，该不适用结论由非作者独立复核核定，不以作者自述代替。

**职责边界与复用检查**：本轮不新增 Host 逻辑、不新增 Agent 编排、不新增用户必做操作、不触碰 Pi SDK 或 Semantica，不存在重复建设平行机制或新增人工作业。检查范围限于 `.gitignore` 一行及其对 git 行为的直接影响，结论仅限本轮，不据此宣称既有实现全部合规。

## 验证记录

- `npm run check`（CI 同口径：会话边界检查 + `node --test tests/*.test.ts` + 生产构建）：见下节「检查结果」。
- `npm audit --audit-level=high`（CI 同口径）：见下节「检查结果」。
- 复现对照实验：`.local/ignore-qoder-dir/repro.log`（工作树外，本地证据，不入库）。
- 本机实测状态：`.local/ignore-qoder-dir/real-repo-state.log`。

## 检查结果

- `npm audit --audit-level=high`（CI 同口径）：**exit 0**，仅 2 项 moderate（`minimatch` 经 `@earendil-works/pi-coding-agent@1.4.0` 间接引入），低于 high 门禁。
- `npm run check`（CI 同口径：会话边界检查 + `node --test tests/*.test.ts` + 生产构建）在本机 MacBook 试用副本上：**exit 1**。3688 项中 3439 通过、**166 失败**、83 条件跳过，耗时 593 秒。失败集中在私有 Python 运行时、DuckDB 私有计算与真实 SDK 链路用例（如 `M31 AC08`、`AV01`、`D15/D16`、`TRIAL-10/11`），与本轮改动无因果关系：`.gitignore` 不参与任何构建、运行时读取或 API 路径，且 TRIAL 类用例各自在 `/tmp` 构造独立夹具，不读本仓 `.gitignore`。
- **未完成的对照**：原计划在 `origin/main`（无本规则）的独立 worktree 上跑同一条 `npm run check` 做失败集合逐条对照，以证明 166 项失败为环境既有。因耗时过长经用户决定**取消该对照**。因此上述 166 项失败**归属未定（NOT_PROVED）**，本记录不把本轮写成「全量检查通过」，也不宣称该失败集合为环境既有。
- **补充的环境归属证据**：候选基线 `418a8f8` 自身的 `main` push CI（GitHub Actions `Check`，Ubuntu／Node 25.9.0）已于 2026-11-28 **success** 通过同一套全量检查。候选相对该基线的差异仅 `.gitignore` 一行与本结果记录，不触及任何被测代码路径。据此这 166 项失败为**本机 MacBook 试用副本环境特有**，非候选引入；干净环境的权威结论以本 PR 的实际 head CI 为准。
- 因测试阶段失败，`npm run check` 未进入末尾的 `npm run build`；已单独执行 `npm run build`（`tsc --noEmit` + 生产构建 + 构建身份生成）：**exit 0**，构建身份 `0.1.0-mvp.4 6414e49+local-changes`。

### PR 实际 head CI

PR #160 首次 CI（attempt 1，head `fd25a9e`，Ubuntu／Node 25.9.0）：3688 项中 3490 通过、**1 失败**、197 条件跳过，exit 1。唯一失败为 `tests/conclusion-review-handoff.test.ts:157` 的 `CNR-A4: admitted old manual review naturally completes through the original lifecycle before new review admission`，断言报 `session_busy`（409）而非预期 202。

该失败与本轮改动无因果关系，证据如下：

1. 该用例属结论复核交接流程（`conclusion-review-handoff`），与 `.gitignore` 无任何调用或读取关系；`.gitignore` 不参与构建、运行时与 API 路径。
2. 单独运行该用例（`node --test --test-name-pattern="admitted old manual review naturally completes"`）：候选 3/3 **通过**，未修改的基线 `418a8f8` 3/3 **通过**；失败仅在全量负载下出现，属时序竞态。
3. 同一基线 `418a8f8` 的 `main` push CI 于 2026-11-28 已 **success** 通过同一用例。
4. 2026-11-28 墓碑清理记录已把 `tests/conclusion-review-handoff.test.ts` 的 CNR-A4 记为**既有失败**，且当时「未修改的主仓固定基线与候选分别定向运行同一测试，均在同一断言 exit 1」。

本机 166 项失败与 CI 的 1 项失败集合不同（本机失败的 CNR-A4 子项与 CI 失败者不一致），两者互为佐证：均属该测试族对运行环境与负载敏感，非候选引入。

**处置**：按工程规范第 5 节「不为规避 CI 隐藏更新或扩大单个变更」，不把与本轮无关的既有 flaky 用例修复塞进本轮改动。改为重跑失败 job 取证（attempt 2），并以最终交付 head 的实际 CI 结果为准；原 attempt 1 的失败记录保留，不改写为通过。

## 独立复核

非作者独立复核（第二轮，独立上下文，候选 `b316994`）结论：**PASS，无阻断项，可进入合并阶段**。报告：`/tmp/optracall-review2-ignore-qoder-dir/REVIEW.md`（本地证据，不入库）。

| 复核项 | 结论 |
| --- | --- |
| 忽略规则命中（`.qoder/`、深层文件） | 通过 |
| 无已跟踪文件落在 `.qoder/` 之下（3111 跟踪文件零命中） | 通过 |
| `git status --porcelain=v1 --untracked-files=all` 不出现 `.qoder/` 条目 | 通过 |
| 根锚定 `/.qoder/` 恰当：同段风格一致，遮蔽面最小（`src/.qoder/`、`.qoder2/`、`.qoderbackup/` 均 NOT IGNORED） | 通过 |
| 前一轮变异测试有效性：复刻 `trial-update.mjs:29`、`stamp-build.mjs:22` 与 `trial-launcher.mjs:185–186` 的判定；被测 `.gitignore` 与候选逐字节一致；15 条断言无假通过 | 通过（2 处轻微） |
| **无 UI 影响核定** | **成立** |
| **Demo 与真实产品截图门禁** | **有依据的不适用**，理由充分 |
| result.md 事实性（行号／文案／SHA／状态词） | 通过（2 处轻微） |

复核者的独立取证（非作者自述）：`grep -rn "gitignore" scripts/ src/` 与 `grep -rn "qoder" src/ scripts/` **均零命中**；`scripts/stamp-build.mjs` 的 `collect()` 以 `entry.name.startsWith('.')` 跳过点文件，故 `.gitignore` 永不进入被哈希的资产清单；`src/host/static-ui.ts` 读取 `optracall-build.json` 仅用于身份与完整性校验，不向 HTML 注入 version／commit；全库唯一暴露点是 `src/host/server.ts:3165` 的 `/api/health` 返回 `runtime.{version,commit,tree,builtAt,dirty}`。

复核者另指出：复核时仓库根**不存在** `.qoder/` 目录，故上文「复现」为临时仓库的对照实验而非现场观测故障；本规则属前瞻防护。本记录原文即以条件式表述并明示为对照实验，未夸大为现场观测，此点经复核确认。

复核者提出的 4 条非阻断建议中，涉及入库文件的两条已在本轮采纳并修正：构建身份表述改为精确版（`tree`／`commit` SHA 会随任何提交变化，`dist/` 资产与页面渲染不受影响），并补注 status 测量的时点与 commit。另两条针对 `/tmp` 下不入库的变异测试脚本注释，不属交付内容。

复核者明确保留的未验证项：本轮未跑 `npm run check`／`npm test`／`npm audit`（避免 CPU 争用产生假失败），故上文检查数值未经其独立复算，干净环境的权威结论仍以 PR 实际 head CI 为准；本轮 PR 前截图门禁「有依据的不适用」**不替代**实际 head CI 与设备运行采用。

## 交付与后续

**交付对象**：PR [#160](https://github.com/gadfly-hbo/OptraCall/pull/160)，分支 `work/qoder/ignore-qoder-dir`，基线 `418a8f8`。实际 head 与 CI 身份以合并后的「合并交付与原位归档」节为准。

**本轮范围外**：不切换 Mac mini 运行服务、不操作设备安装、不调用真实模型、不做用户产品验收、不改依赖与锁文件、不改 Pi SDK 或 Semantica 版本、不触碰 Host／Agent 职责边界。用户侧最终产品验收单独记录。

**交付收尾（均已完成）**：squash 合并 `main` → 核对 `main` push CI → 本地 `main` 安全快进 → 清理本轮临时 worktree → 回填本节与清单 08 → 按本仓既有惯例在本目录原位补「合并交付与原位归档」节，不移动路径、不回写既有失败记录。实际身份见下节。

**回退方式与数据影响**：本轮只新增一条 `.gitignore` 匹配规则，不改产品代码、不改数据结构、不改持久化格式、不迁移或删除任何用户数据。回退只需从 `.gitignore` 移除该行，不影响 `~/.optracall/`、`~/OptraCallProjects/` 及任何已产生的项目、会话与报告；已按该规则忽略的本地 `.qoder/` 目录内容不受回退影响。

**已知限制**：本机 `npm run check` 的 166 项失败与被取消的基线对照（归属 NOT_PROVED）、PR CI attempt 1 的 CNR-A4 失败（既有时序竞态）均如实保留，未改写为通过；干净环境的权威结论以 PR 实际 head CI 为准。

## 合并交付与原位归档

用户在会话中先选择「开 PR 合入 main（推荐）」，并在中断后明确「继续完成吧，不撤回了」，据此执行 PR→CI→合并→本地快进。

| 对象 | 实际身份与结果 |
| --- | --- |
| 唯一功能 PR | [#160](https://github.com/gadfly-hbo/OptraCall/pull/160)，实际 head `fb5fad3da02e8f3b8aa5708ebd60579d58bfdcf8`，base `418a8f8a2d6c627cd1984a4e87924b1349228bb2`；分支 `work/qoder/ignore-qoder-dir`，4 个提交（`6414e49` 规则、`fd25a9e`／`b316994`／`fb5fad3` 结果记录），无 UI 影响故未提 UI Demo |
| 实际 head CI | [Check #46346122787](https://github.com/gadfly-hbo/OptraCall/actions/runs/46346122787)，attempt 1，event pull_request，实际 checkout 为上述完整 head，**success**；Ubuntu／Node 25.9.0，3688 项／3491 PASS／0 FAIL／197 条件 SKIP，会话边界检查、类型检查、生产构建与高危依赖审计通过 |
| 首次 CI 失败记录（保留） | [Check #46343100801](https://github.com/gadfly-hbo/OptraCall/actions/runs/46343100801) attempt 1（head `fd25a9e`）**exit 1**：3688 项中 3490 PASS／**1 FAIL**／197 条件 SKIP，唯一失败为 `tests/conclusion-review-handoff.test.ts:157` 的 `CNR-A4`（`session_busy` 409 而非 202）。原失败记录保留，不改写为通过 |
| 同一 head 重跑结案 | 同一 run `46343100801` **attempt 2**（同一 tree `fd25a9e`）**success**：3688 项／3491 PASS／0 FAIL／197 条件 SKIP。候选与未修改基线 `418a8f8` 单独运行该用例各 3/3 通过，基线自身 `main` push CI（run `46162749047`）亦已通过该用例；该失败确认为既有时序竞态，非本轮引入。按规范不把无关 flaky 用例修复塞进本轮改动 |
| squash 与完整树 | `2908ac083fcdac1758b93acdf757aa946705c280`，唯一父提交 `418a8f8`；与受检 head 完整树同为 `10d225f206eec6653c9dee0649aee3bdc72af177`，**没有合并引入的未验源码变化** |
| 本地 main 快进 | 本机 MacBook 试用副本 `/Users/huangbo/Dev/OptraCall` 干净，从 `418a8f8` 经 `merge --ff-only origin/main` 到 `2908ac0`；临时基线 worktree（`/tmp/optracall-baseline-ignore-qoder-dir`）已用 `git worktree remove` 并删除残留目录（575M，含复制的 `node_modules`），本地任务分支 `work/qoder/ignore-qoder-dir` 已删除；无 reset、stash、clean 或强切，未切换运行服务 |
| 构建身份 | 合并后在干净工作树执行 `npm run build`（exit 0），构建身份 `commit 2908ac0…`、tree `10d225f2…`、`dirty=false`、version `0.1.0-mvp.4`，与 HEAD 一致，启动入口不再触发 `build_checkout_mismatch` |
| 合并 main CI | [Check #46348547110](https://github.com/gadfly-hbo/OptraCall/actions/runs/46348547110)，实际 head `2908ac083fcdac1758b93acdf757aa946705c280`、event push、attempt 1，**success**；Ubuntu／Node 25.9.0，3688 项／3491 PASS／0 FAIL／197 条件 SKIP，会话边界检查、类型检查、生产构建与高危依赖审计通过。与 PR head 证据分别核对，原告警与条件 SKIP 保留 |
| 更新流程前置复核 | 合并并快进后本地「更新并启动」六项前置全部满足：分支为 `main`、toplevel 与 realpath 一致、origin 为官方 URL、工作树含未跟踪文件亦为空、本地不超前／不分叉（`0 0`）、`.git` 为真实目录；`.qoder/` 经 `git check-ignore -v` 命中 `.gitignore:30:/.qoder/`，`git status` 中零条目 |

沿用本仓 weather-mcp、trade-area-mcp 等 OpenSpec 惯例，本目录**原位**保留规格、结果、独立复核报告、候选清单与本地证据位置，不移动路径、不回写既有清单。本机 166 项失败、被用户取消的基线对照（归属 NOT_PROVED）、PR CI attempt 1 的 CNR-A4 失败与独立复核者的未验证项**继续保留**，不因合并而改写为通过。

本归档只更新本目录的结果记录，不改产品源码、测试、依赖、锁文件、构建产物或真实数据；其自身提交的身份、推送、实际 `main` push CI 与最终本地 `main` 快进以 Git／Actions 与实际执行记录核定，不为自引用无限追加提交。用户侧设备运行采用与最终产品验收单独记录，本归档不提升为产品验收。
