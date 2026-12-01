# 独立复核报告 · 作者侧预检 02 · Issue #167 任务市场授权事实修正

- 复核模式：**作者侧预检**（非工程规范第 4 节最终独立复核；不替代 PM 复核、用户确认或 CI）。
- 复核档位：**轻量档**（第 2 轮，派发方指定）。未做项：变异测试、独立全量门禁（`npm run check`）、三个冻结基准全量矩阵、亲自浏览器实跑对照（本轮仅核对既有工件一致性）。
- **档位警示**：本轮含 `enforceGithubRepository` 权限/范围门禁改动，且该改动超出上一轮发现清单（系 D03 真实产品对照新发现），按派发提速协议 §3 本应升回全量档。派发方限定了轻量档与可运行命令（仅 `node --test tests/external-repository-facts.test.ts`＋只读），故按限定范围执行，但**工程收口前必须补一次覆盖该门禁改动的全量档独立复核**（见发现 F2）。
- 复核者：SDD·TDD 独立复核子代理（只读源码/测试/规格/证据；临时日志仅写 `.local/precheck-02/`；本报告为派发方明确要求的交付工件）。
- 日期：2026-12-01。

## 1. 范围与候选身份

- 工作树：`/Users/bendandebaba/.qoder-cn/worktrees/issue-167-dispatch-facts`（复核开始与结束均 clean）。
- 本轮范围：`34ef3a616ee95ee90e756dcf601488c2fa3ff32e..92c3eea43fb51aa0b81de1e8bcba923f6a2fcc56`（单提交 `92c3eea`，2026-12-01T16:28:36+08:00）。
- 产品/测试改动仅 4 文件：`src/host/service-connection-mcp.ts`（+6）、`src/host/external-work-proposal.ts`（文末换行）、`src/host/ui/external-proposal-state.ts`（文末换行）、`tests/external-repository-facts.test.ts`（+41/-1）。其余为本变更目录内证据与记录。**`src/agent/project-session.ts` 在本范围内无差异**（工具说明修复属上一轮候选 34ef3a6，已在预检 01 核过；本轮实读确认说明文本仍在，`src/agent/project-session.ts:628`）。
- 依据：预检 01 报告（`evidence/independent-precheck-01/report.md`）＋派发简报；未重读全套规范/规格（轻量档）。定点核对了 spec §4 允许路径（`spec.md:70` 含 `service-connection-mcp.ts`）。

## 2. 差异逐项结论

### 2.1 `enforceGithubRepository` 对 `search_repositories` 的精确绑定门禁 —— 通过（合成层）

- 生产接线实读：`RemoteServiceBackend.invoke` 在 `src/host/service-connection-mcp.ts:295` 对 github 调用统一执行 `enforceGithubRepository`；新分支 `service-connection-mcp.ts:113-118` 要求 `args.query` 为字符串且（忽略大小写）精确等于某个绑定仓 full_name，否则 403 `service_repository_outside_scope`；空绑定仍先 403 `service_repository_required`。
- 与 Host 读取路径一致：`service-connection-manager.ts:601-606` 只接受 `searchText.toLowerCase() === repositoryId`（repositoryId 已校验为绑定内精确 owner/name），构造 `query: repositoryId`，必然通过门禁；任何搜索语法/越界仓在 manager 层先行拒绝。门禁为纵深防御，fail-closed，未放宽其它工具分支（`search_issues` 等原逻辑不变）。
- 修复前行为核实：旧代码中 `search_repositories` 落入通用 owner/repo 分支必然 403，与真实产品对照发现的「可见性 unknown」缺口因果一致（见 2.4 的修复前 DOM 快照）。
- 残余：门禁拒绝分支无直接单测（见 S1）；真实 GitHub 召回仍 NOT_RUN（预检 01 I2 遗留）。

### 2.2 测试后端覆盖生产门禁＋正向 fact chain 用例 —— 通过（独立复跑 11/11）

- 两个用例的 fake backend 均改为先调用**真实生产函数** `enforceGithubRepository`（`tests/external-repository-facts.test.ts:292-297、330-333`），再记录调用/返回合成元数据；旧 fake 绕过门禁的缺口已闭合。负例仍断言拒绝先于 connector（`calls.length === 1`）。
- 新增正向用例（`tests/external-repository-facts.test.ts:318-349`）：真实 `ServiceConnectionManager` save→verify→binding→`dispatchHostRead(search_repositories)`→`repositoryVisibilityFromMetadata`→authorize，断言客户端伪填 private 被 Host 事实 public 覆盖。预检 01 I1 在 manager＋门禁＋映射＋authorize 组合层已实质缓解。
- 残余：该用例复刻 `server.ts:2391-2405` 的 seam 组合而非调用真实路由（缺 `unwrapToolResult` 与 `hostContext`；对 structuredContent 形状两者等价，因映射函数自带 unwrap，`external-work-types.ts:364`），server 胶水仍仅靠逐行实读（见 S2）。
- 独立复跑：`node --test tests/external-repository-facts.test.ts` → exit 0，**11 pass / 0 fail / 0 skip**（`.local/precheck-02/repository-facts.log`），与 result.md 声称一致。

### 2.3 预检修复（工具说明/结构化错误/文末换行）—— 通过

- S1 换行：`external-work-proposal.ts`、`external-proposal-state.ts` 文末均已补 `\n`（diff 与字节级实读确认）。
- 工具说明/结构化错误（E5–E7）：本范围无 `project-session.ts` 差异；现行文本含「按 code/field 自行修正」「收尾只按真实工具结果陈述」（`src/agent/project-session.ts:628`），与预检 01 已核结论一致，本轮无回归。

### 2.4 证据与记录一致性 —— 部分通过（见 F1）

- `result.md` 计数与日志一致：`full-check-03.log` 尾部实测 4380 项 / 4267 pass / 0 fail / 113 skip，与 result.md 声称一致（4380 = 4379 + 本轮新增 1 例，因果吻合）；`full-check-02.log` 为预检 01 S2 要求补存的完整日志（4266 pass，stamp `07c038d+local-changes`）；`audit-01.log` 与已知 #171（3 critical cross-spawn 经 Pi 链＋1 moderate minimatch）一致，未改阈值。
- `tasks.md` D03/D04 改 [x]：D03 有主会话执行的 `product-comparison/report.md`（执行者标注为主会话，符合分工规则）＋13 张截图；D04 注记与预检 01「待验证（无阻断）」一致。用户截图确认仍明确记为待 PM 在 PR 前展示，未冒充已确认。
- **缺口（F1）**：report.md 声称的「DOM 实测：可见性：public…」「资源额度行」及「修复后真实产品显示 public」在**已提交工件中不可核验**——抽查 `product-drawer-1440-light.png`、`product-drawer-390-light.png`，画面均止于可见性/资源行之前（抽屉滚动位在顶部）；`product-drawer-dom-css.json` 仅含布局无文本。关键文本证据实际存在于 git 忽略目录 `product-comparison/.playwright-cli/` 的原始快照中（实读确认：修复前 07:57–07:59Z 快照为「可见性未知（Host 未能核实）」，修复后 08:04–08:06Z 快照为「可见性：public…」＋额度行原文，因果链真实），但该目录不随候选交付，PM/用户无法从仓库核验。
- 身份记录（S3）：report.md 称「最终 SHA 见 result.md」，result.md 称「最终 SHA 见提交」，循环引用无具体 SHA；`full-check-03.log` 构建 stamp 为 `34ef3a6+local-changes`（提交前工作树），未指向 `92c3eea`。截图时间 16:13–16:18 早于提交 16:28，内容同一性 plausible 但未记录。

## 3. 实际命令与结果

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| `node --test tests/external-repository-facts.test.ts`（独立复跑） | exit 0，11 pass / 0 fail / 0 skip | `.local/precheck-02/repository-facts.log` |
| `git diff/status/show`、证据日志尾部与截图实读 | 见 §2 | — |

未运行（轻量档＋派发限定）：变异测试、`npm run check` 独立全量、全量矩阵、亲自浏览器实跑。

## 4. 发现（分级）

### 阻断
无。

### 重要（应修，收口/PM 终审前处理）
- **F1 · 修复效果的关键 DOM 证据未持久化进候选**（`evidence/product-comparison/report.md:18-19、25`）。可见性 public 与额度行的实测文本、修复前 unknown 的复现快照都只在忽略目录 `.playwright-cli/`；已提交截图未截到这两行。须把修复前/后 DOM 文本快照（或摘录）与滚动到可见性/资源行的抽屉截图补进 evidence 目录并提交，否则「修复后真实产品显示 public」对接收方不可核验——鉴于本项目严重验收事故史，此项不得以本地原件存在为由跳过。
- **F2 · 档位升级条件命中，全量档复验缺口**（`src/host/service-connection-mcp.ts:113-118`）。门禁改动属权限/范围执行且超出上一轮发现清单，按协议应全量档；本轮按派发限定执行轻量档。作者 `full-check-03.log` 覆盖了本轮内容但非独立复跑、stamp 非最终 SHA。**工程收口前须补一次覆盖该门禁改动的全量档独立复核（含变异测试），或由 PM 终审全量矩阵明确覆盖**；本报告不得被引用为门禁改动的全量 PASS。

### 建议
- **S1** 门禁 `search_repositories` 拒绝分支（非字符串 query、含搜索语法、越界仓、空绑定）无直接单测：manager 层先拒非法 searchText，测试中门禁只走放行分支。建议补 `enforceGithubRepository` 直测负例（`service-connection-mcp.ts:113-118`）。
- **S2** 正向用例仍复刻 server seam 组合，未调用 `server.ts:2391-2405` 真实路由（缺 `unwrapToolResult`/`hostContext`）；生产胶水仍仅逐行实读。I1 已实质缓解，残余风险低。
- **S3** 证据身份：在 report.md/result.md 写明候选 SHA `92c3eea`（或截图时内容摘要），消除循环引用；门禁修复无测试级 RED 日志（缺陷由真实产品对照发现，修复前 DOM unknown 快照可作复现证据，但建议补一条「新测试后端＋旧门禁→失败」的 RED 日志并随 F1 一并持久化）。
- 预检 01 的 S3（逐仓 search 速率）/S4（额度默认常量）维持原记录，本轮无新动作。

## 5. 结论

**待验证（无阻断）。**

- 派发限定的四项差异本身全部核验通过：门禁正确且 fail-closed、测试后端已接入真实生产门禁、正向链路用例独立复跑 11/11、换行修复属实、记录与日志计数一致。
- 不得记 PASS 的原因：F1（关键证据未持久化）、F2（门禁改动的全量档独立复验未做）须在收口/PM 终审前完成；下列未验证项延续预检 01。
- 本结论为作者侧预检（轻量档），不替代 PM 组织的最终独立复核、用户确认或 CI。

## 6. 未验证项清单

- 门禁改动的独立全量门禁、变异测试、全量矩阵（轻量档未做；F2）。
- 真实 GitHub 元数据读取与 public/private 召回（预检 01 I2，NOT_RUN；旧连接需重新核验的提示仍待 PM 终审前落实）。
- 用户对真实产品截图的明确确认（待 PM 在 PR 前展示）。
- D03 真实产品对照本轮未由复核者亲自实跑（仅工件一致性核对；执行者为主会话，符合分工）。
- 真实模型/业务数据、PR/CI、设备运行采用（本单不授权）。