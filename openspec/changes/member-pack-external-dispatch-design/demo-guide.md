# 会员包企业场景安全外派设计 · 合成 Demo 走查与映射说明

2026-12-01 · 关联工单：[Issue #170](https://github.com/gadfly-hbo/OptraCall/issues/170) · 规格：[spec.md](spec.md) · 任务清单：[tasks.md](tasks.md)

[单文件合成 Demo](ui-demo.html) 全部使用本地合成状态与纯前端内存/独立 `sessionStorage`（`optracall.issue170.memberpack.demo.v01`，不触碰或覆盖一期 `v0.5` 存储键），严格 CSP 封闭（`default-src 'none'; connect-src 'none'`），**零 GitHub / Actions / MCP / 模型 / 账号外呼**。顶部「合成演示 · 非生产」条中的方案切换、权限态切换、模拟云端交付与模拟撤权均属演示工具，不是日常用户操作步骤；本原型仅用于设计与授权边界确认，**不证明真实云端执行、不替代未来实施阶段 PR 前的真实产品截图确认**。

---

## 1. 推荐走查路径（约 5 分钟覆盖全部设计点）

1. **默认态（方案 B1 推荐 · `deny-detail` 消费项目）**：
   - 打开 [ui-demo.html](ui-demo.html)，核对左栏 `180px` 暗色导航、顶栏 `58px` 亮/暗切换、任务四页签（`任务对话` / `报告与成果` / `保留的草稿` / `外部协作`）与 `310px` 右栏骨架。
   - 核对右栏清晰区分：
     - **会员包三层授权状态**（`read-definition` 允许、`cite-summary` 仅内部引用、`read-detail` 禁止，普通内部查询零逐条审批）；
     - **通道与个人账号隔离**：明确标识个人账号连接（GitHub/邮件/飞书）恒为**已禁用（403 `service_profile_restricted`）**，与仅 Host 可调用的 `externalDispatchBinding` 物理分离（防 CE-03）。
2. **体验 540px 确认外派抽屉与逐字节出站预览**：
   - 点「打开 Host 冻结外派抽屉（540px）」，核对自动聚焦、背景 `inert`、`Tab` 焦点圈定与 `Escape` 返回触发按钮。
   - 核对披露候选默认零摘录（`disclosures: []`）：可选仅限三层授权交集且可外发的 `read-definition`；`cite-summary` 内部汇总材料与 `020_clean`/`010_draw` 明细处于禁用不可选态（修补 CE-02）。
   - 编辑表单或勾选定义摘录，实时核对下方展开的 **`optracall-work/v2` 逐字节完整出站预览、实时字节数与同步 SHA-256 摘要**，以及“零摘录 ≠ 机械证明自由文本零敏感信息；已发字节不可追回”警示。
   - 点「取消（零出站）」验证零登记；再次打开并点「确认并按上方逐字节冻结外派」，进入「外部协作」页签看到“已发布，尚未拉取（零后台轮询）”。
3. **体验云端交付、一键手动拉取与撤权四步联动（CE-04 治理）**：
   - 点顶部「模拟云端领取与交付」，观察本地快照不自动刷新（零轮询）；点「一键手动拉取 GitHub 最新进展」取得合成交付物并在本地只读保全（`userQuoteEligible: false`，不自动执行、不覆盖锁定 `060_reports`）；点「模拟原 Agent 核验：需补充」查看 `renderExternalWorkControl` 自动剥离 `review.reason` 的出站控制体。
   - 点顶部「模拟撤回授权」（或将项目权限态切到 `revoked`）：核对立即进入 **`409 member_pack_permission_changed` 撤权本地冻结态**（清缓存、停 `externalResume`、禁用新发布与补充控制、诚实声明已发历史字节不可追回且外部进程为 `UNKNOWN`），但**保留「发送云端取消请求（`cancel`）终止 Claim」按钮**；点击后再点「一键手动拉取」验证云端取消回执核对且不触发续接。
4. **对比方案 A、B2（`allowlist`）、C 与建设主项目（`construction-owner`）**：
   - 切到 **方案 A**：验证右栏彻底消除原死循环——不再引导去“任务账号连接开启 GitHub”，而是直给受限原因与「继续在 OptraCall 内完成（零出站）」。
   - 切到 **方案 B1 + `allowlist`**：验证有明细读取权的项目默认继续禁用外派（防 CE-01）。
   - 切到 **方案 B2 + `allowlist`** 并打开抽屉：验证已强制禁用 Agent `external_work_propose` 自动预填（空白人工表单）；点「测试填入含门店/会员号文本」验证本地敏感特征提示实时弹出，并明示“本地扫描非完备检测，不替代人审”。
   - 切到 **方案 C**：验证右栏新增企业 `grantAuthority` 项目级外派开关演示与仓库白名单锁定。
   - 切到 **`construction-owner`**：验证按 `D07-A` 呈现建设主项目现行豁免态及抽屉完整未过滤资料风险提醒。
5. **切换「方案对比与反例（`#compare`）」与「设置与通道隔离（`#setup`）」**：
   - 在 `#compare` 逐项查阅 A/B/C 横向对比表、6 项已复现反例（CE-01 ~ CE-06），并在底部 `D01–D07` 交互面板试算决策组合。
   - 在 `#setup` 查看 `task.serviceConnections` vs `externalDispatchBinding` 隔离说明、`Interface v3` / Pi `1.4.0` / MCP `1.32.2` 锁定边界及本阶段 `NOT_RUN` 诚实声明。
   - 点击顶栏「切换暗色」并在 1440×1000、1024×900、390×844 下验证对比度、表格容器内滚动及零整页横向溢出。

---

## 2. DOM / CSS 骨架与后续生产组件映射

| Demo 区域 / 元素 | 锁定骨架特征 | 后续生产接缝（待用户确认后在 E05 实施） | 与一期冻结 `v0.5/ui-demo.html` 的差异 |
| --- | --- | --- | --- |
| 左侧导航 `.rail` + 顶栏 `.topbar` | `180px` `#1e1928` 暗色侧栏、`58px` 顶栏、亮/暗主题切换、移动端 `<dialog>` 导航 | 沿用现有 `src/host/ui/App.tsx` 主壳，零改动现有 Case/项目导航 | 聚焦会员包受限任务、方案对比与设置三视图（不改写冻结 `v0.5` 原文件） |
| 任务主区 `.grid` + `.tabs` | `minmax(0,1fr) 310px` 栅格（`<=860px` 折为单列）；四页签固定（对话/报告/草稿/外部协作） | 沿用 `App.tsx` 任务详情主区与四页签，`060_reports` 锁定与私有草稿隔离不变 | 新增权限态徽章与普通查询零审批标注 |
| 右栏三层权限与隔离卡 | 清楚分卡展示三层授权、`policyFingerprint`、工作方式（无死循环）、个人账号连接（禁用）vs Host 外派通道（仅 Host） | `TaskWorkModeCard.tsx` + `TaskServiceConnections.tsx` + 新增 `externalDispatchBinding` 状态读取（不再复用被禁用的 `serviceConnections.github` 字段判断是否可外派） | 新增个人账号工具与 Host 外派通道的显式解耦分区，根治 CE-06 死循环 |
| 540px 确认抽屉 `dialog.drawer` | `540px` 右侧滑出（`<=760px` 全宽）、`<dialog>` modal + `inert` + Tab trap + Escape 焦点还原；披露交集；展开态逐字节 Issue 预览 + SHA-256 + 不可追回声明 | `ExternalDispatchDrawer.tsx` + 后端 `disclosure-candidates`（三层交集）+ `renderExternalWorkIssue` 预览接口 + 可选 `allowlist` 禁预填与本地提醒 | 新增三层授权披露屏蔽项展示、逐字节完整出站正文与实时 SHA-256、`allowlist` 本地特征提示及建设主项目风险提醒 |
| 外部协作页（第 4 页签） | 一键手动拉取（零轮询）、云端快照 vs 本地保全/核验分离、撤权冻结态（`409`）+ 一键云端 `cancel` | `ExternalWorkPanel.tsx` + `ExternalResumeCoordinator` 撤权暂停状态 + `cancelWork` 显式入口 | 新增撤权指纹失效冻结横幅、撤权后拉取降级为只读审计与显式云端 `cancel` 演示 |
| `#compare` 与 `#setup` | 表格包于 `.table-wrap` 容器滚动；CE-01..06 卡片与 D01..07 决策试算；设置页双通道隔离说明 | `#compare` 为本轮设计审查专用辅助页；`#setup` 对应 `ExternalDispatchSettings.tsx` 通道隔离说明与（若选 D04-B/C）Studio `ResourceGrant` 外派开关 | 本轮设计审查新增，便于用户与 PM 在一处核对反例与 D01–D07 |

---

## 3. 四点产品原则映射核对

- **Host 管环境**：三层授权判定、通道隔离、披露交集、逐字节渲染锁死、指纹撤权联动均在 Host 层完成，Demo 明确展示 Host 拒绝与不可追回事实，绝不替 Agent 编造结论。
- **Agent 自主执行**：普通内部查询与分析（`studio_assets`、`read_semantic_context` 等）零审批、零强制顺序；交付保全后由原 Agent 自主核验并决定接受/补充/不接受。
- **优先复用 Pi**：沿用 `Interface v3`、`ProjectAgent`、官方 Pi `1.4.0` 与 MCP `1.32.2`，不建第二 Runtime、不建并行权限库。
- **减少人的操作**：日常查询零逐条审批；外派保持单抽屉一次确认 + 一键手动拉取；不可外派时直接给明确原因与内部完成入口，彻底消除死循环跳转，同时**绝不以减少点击为由省略逐字节预览或放开个人账号工具**。
