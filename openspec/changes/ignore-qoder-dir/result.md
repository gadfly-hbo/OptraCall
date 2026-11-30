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
- [ ] 07 非作者独立复核完成（待独立复核者提交结论后回填）。
- [ ] 08 PR 实际 head CI 通过并获授权 squash 合并、`main` push CI 通过、本地 `main` 安全快进（待执行后回填）。

## 复现与修正

**复现（修正前，`/.qoder/` 未被忽略）**

1. 工作树存在 `.qoder/` 时，`git status --porcelain=v1 --untracked-files=all` 非空。更新流程 `scripts/trial-update.mjs:29` 以该输出为空作为硬前置，非空即抛 `trial_checkout_dirty`，用户侧提示为「产品副本中有本地改动，已停止操作并保留现场；请反馈检查。」（`scripts/trial-launcher.mjs:28`）。因此 `.qoder/` 一旦出现在工作树，「更新并启动 OptraCall.command」会被整体阻断，用户无法再更新到新 `main`。
2. `git add -A` 会把 `.qoder/` 下文件纳入暂存区，一旦提交即被推送到 `https://github.com/gadfly-hbo/OptraCall.git`（公开仓库），违反「git 不 push」要求。
3. 仓库 `origin` 的 pushurl 设为 `DISABLED`（`docs/macbook-trial.md`「该副本禁用默认代码 push」），本机为 MacBook 浅克隆，默认推送路径本已禁用；忽略规则同时保证不依赖该禁用开关。

**修正**

`.gitignore` 第 30 行新增 `/.qoder/`，根锚定，与同段既有条目一致。

**修正后的实测（本机 `/Users/huangbo/Dev/OptraCall`，分支 `work/qoder/ignore-qoder-dir`）**

- `git check-ignore -v .qoder/ .qoder/settings.json` → 均命中 `.gitignore:30:/.qoder/`。
- `git status --porcelain=v1 --untracked-files=all` → 仅显示本轮 ` M .gitignore`，不出现任何 `.qoder/` 条目。
- 对照实验见 `.local/ignore-qoder-dir/repro.sh` 与 `repro.log`：在临时仓库分别以「有规则」「无规则」两种 `.gitignore` 跑同一组断言，6/6 通过。

## 关于「clone 更新不覆盖」的准确结论

需要如实区分两项机制，避免把 git 既有语义记成本次新增能力：

- **快进合并不覆盖未跟踪文件**：`git merge --ff-only` 不触碰未跟踪／被忽略的目录。这在加规则前后都成立，对照实验两组均通过。因此「更新不覆盖 `.qoder/` 内容」本身不是本次改动带来的能力。
- **本次改动真正解决的是另外两条**：一是把 `.qoder/` 从更新流程的脏树判定中排除，使「更新并启动」不会被 `trial_checkout_dirty` 整体阻断；二是确保 `.qoder/` 不被 `git add -A` 暂存提交，不会被推送到公开远端。

**「clone 更新不覆盖」的实际含义**：全新 clone 不会包含 `.qoder/`（仓库中不存在该目录），首次运行由本地工具自行创建；后续「更新并启动」按上段实测保留该目录内容。用户若要求旧 clone 继续保留本地 `.qoder/`，依赖的正是上述忽略规则生效。

## 适用性分析

**无 UI 影响**：本轮唯一改动是 `.gitignore` 中一行匹配规则。`.gitignore` 不参与任何构建产物（`dist/`、`index.html`、`scripts/stamp-build.mjs` 的构建身份）、不进入任何 Host 运行时读取路径、不改变任何页面布局／导航／交互／状态、不改变任何 API 契约。依据工程规范第 4 节「无 UI 影响与其他验收分别记录」，不按目录名或「只改后端」推定，而是逐项核对：无新增／修改组件、无样式变更、无构建输入变更、无运行时配置变更、无用户可见文案变更。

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
- **未完成的对照**：原计划在 `origin/main`（无本规则）的独立 worktree 上跑同一条 `npm run check` 做失败集合逐条对照，以证明 166 项失败为环境既有。因耗时过长经用户决定**取消该对照**。因此上述 166 项失败**归属未定（NOT_PROVED）**，本记录不把本轮写成「全量检查通过」，也不宣称该失败集合为环境既有。同一 `.gitignore` 改动在干净 Ubuntu／Node 25.9.0 环境下的表现以 **PR 实际 head CI** 为准。
- 因测试阶段失败，`npm run check` 未进入末尾的 `npm run build`；已单独执行 `npm run build`（`tsc --noEmit` + 生产构建 + 构建身份生成）：**exit 0**，构建身份 `0.1.0-mvp.4 6414e49+local-changes`。

## 独立复核

见下节。

## 交付与后续

见下节，按实际执行回填。
