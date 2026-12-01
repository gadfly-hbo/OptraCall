# 独立复核报告 · 收口前全量档 · Issue #167 任务市场授权事实修正

- 复核模式：**作者侧独立复核（收口前全量档）**。非工程规范第 4 节 PM 组织的最终独立复核；不替代 PM 复核、用户 PR 前截图确认或 CI。
- 复核档位：**全量档**（派发方指定）。含变异测试、独立全量门禁、三个冻结基准逐项矩阵、亲自浏览器实跑冻结 Demo 与真实产品对照。无轻量档未做项。
- 复核者：SDD·TDD 独立复核子代理（未参与候选任何部分；源码/测试/规格/固定证据全程只读；临时文件与变异副本只在 `.local/final-full/`；本报告与配套截图/日志为派发方明确要求的交付工件，写入本证据目录，未做 git 写操作）。
- 日期：2026-12-01。

## 1. 候选身份与范围

- 工作树：`/Users/bendandebaba/.qoder-cn/worktrees/issue-167-dispatch-facts`（分支 `work/qoder/issue-167-dispatch-facts`）。
- 基线：`07c038dd228deacb35d3be64e1e9dace0f92f959`。
- 最终候选：`fb99a0ddf89af5ffd799143a412b76a14ec38d62`（范围 `07c038dd..fb99a0d`，三提交：`34ef3a6` 主体实现 → `92c3eea` 门禁修复与预检缺口 → `fb99a0d` 持久证据与门禁直测）。复核开始与结束工作树均 clean（结束时的唯一未跟踪项为本报告目录）。
- 产品/测试改动 22 文件（17 产品源 + 5 测试），其余为本变更目录 spec/tasks/result/evidence。**无 package.json/lock、官方 SDK、`cloud-work-receiver/**`、会员包改动**（diff 实核）。
- 最后一笔 `fb99a0d` 相对 `92c3eea`：仅 `tests/external-repository-facts.test.ts`（+17，门禁拒绝直测）＋证据/记录（`product-drawer-facts.json`、`product-drawer-facts-1440-light.png`、`pre-fix-observation.md`、`full-check-04.log`、预检 02 报告、result/report 更新）。**产品源码零变化**，故预检 01/02 对实现的核验结论可延续，但本轮仍按全量档独立重跑全部门禁与变异。
- 依据实读：根 `AGENTS.md`、`docs/engineering-workflow.md` §3/§4（含冻结基准逐项复核与 PR 前截图确认）、Issue #167 最新正文与评论（gh 实读）、总单 #165 最新评论（gh 实读，最新三条为 #166 结案/PR #172 进展，无改变 #167 范围的新裁定）、本变更 spec/tasks/result、预检 01/02 报告。

### 冻结基准核验（实算 sha256，4/4 匹配）

`openspec/changes/agent-brain-external-collaboration/v0.5` @ `7cc59ea57d16848667d3f743d37c743dfb5650d1`：

| 文件 | 期望 sha256 | 实算 | 结论 |
| --- | --- | --- | --- |
| spec.md | fe868a7f…e88e7c | 一致 | 通过 |
| tasks.md | c9b43e4b…44703 | 一致 | 通过 |
| ui-demo.html | 702fcc05…199c25 | 一致 | 通过 |
| demo-guide.md | 0c66e336…00585f | 一致 | 通过 |

## 2. 预期清单（打开实现前从验收导出）

- E1/R1：visibility 三值 `private|public|unknown`；store 接受 unknown、旧记录可读、非法值仍拒；Host `repositoryFact` seam 缺省/抛错/403/形状不符→unknown，绝不回退 private。
- E2/R1：`dispatch-options` 加法返回 `repositoryFacts`（保留 `repositories[]`）；抽屉预览、授权快照、Issue 正文、kickoff 同一事实；冻结显示映射 `public=public / private=private / unknown=可见性未知（Host 未能核实）`。
- E3/R1：v2 authorize 用 Host 事实覆盖客户端声明；伪填 private 不产生假事实、不解锁披露。
- E4/R1：publish 前复核当前可见性；实质变化（含 known↔unknown）→`external_repository_visibility_changed`，零出站、零预留、不改冻结 grant；legacy 旧契约保留。
- E5/R2：缺 summary→`external_proposal_missing_summary`(field=summary)；其它必填/格式→`external_proposal_invalid`(带 field)；`isError:true` 结构化 JSON `{type:'optracall.external-work-proposal-error',code,field?,message}`；失败不产生成功状态、无 work/grant/额度副作用。
- E6/R2：UI `none|failed|current|stale` 由原 native toolResult＋`snapshot.lastRun.requestId` 判定；helper 纯函数可测；成功后再失败不冒充；只有 current 预填抽屉；stale 如实标注。
- E7/R2：工具说明含结构化错误自修与收尾按真实结果陈述；publish 说明含可见性变化处理。
- E8/R3：设置卡＋授权抽屉订阅既有 `optracall:service-connections-changed`，仅本地 GET；序号/AbortController 防迟到错版；任务级绑定与全局连接分开。
- E9/R4：额度行真实数值/范围（默认 1 片段/24h、较低策略优先、费用未知），不猜剩余；UNKNOWN 已占额度语义由台账保留。
- E10：原会话/消息/草稿/owner 不换；失败无 work/授权/外发/额度副作用；忙/断线/UNKNOWN 不自动重发；取消零出站。
- E11：三宽（1440/1024/390）亮暗、初始焦点/Tab/Escape/关闭返回与冻结 Demo 相符；新增状态设计判定有据。
- E12：官方 SDK 原包（Pi 1.4.0 / MCP SDK 1.32.2）、云接单可信门禁/会员包不动、改动在允许路径内。
- E13：TDD 真实性（RED 因果对应本次测试、GREEN 最小、无断言削弱）＋变异检查。
- E14/R1（本轮新增重点）：`enforceGithubRepository(search_repositories)` 精确绑定仓 query 门禁 fail-closed；测试后端走同一生产门禁；正向 fact chain（绑定→connector→精确映射→authorize）有端到端用例；修复效果证据持久化进候选。

## 3. 三个冻结基准逐项矩阵

结论取值：通过 / 不通过 / 待验证 / 有依据的不适用。条目共享证据但不漏项。

### 基准 A · Issue #167 验收原文（2026-12-01T03:30:37Z）＋总单 #165 裁定

| 验收条目 | 预期 | 实际代码/测试 | 证据 | 差异 | 结论 |
| --- | --- | --- | --- | --- | --- |
| A1 public/private/读取未知/403/状态变化/旧 snapshot 正负例；公开仓准确披露；伪填 private 不产生假事实/未经确认内容 | E1–E4、E14 | `external-work-types.ts` 三值/映射/精确元数据映射；`external-work-store.ts:123` 接受 unknown；`external-dispatch.ts` seam/override/publish gate；`service-connection-manager.ts:601-606` 精确 query；`service-connection-mcp.ts:113-118` 门禁；`tests/external-repository-facts.test.ts` 12 例（含 403 正文、internal、非布尔 private、异仓、known↔unknown、legacy 正例、门禁直测、正向 chain） | 独立定向 80/80；变异 M1/M2/M3 检出；亲自实跑产品显示 `可见性：public` | 旧已核验连接需重新核验才含 `search_repositories`（I2 延续）；真实 GitHub 召回 NOT_RUN | 通过（代码/合成/实跑层）；真实平台读取**待验证** |
| A2 缺 summary/其它必填失败不产生成功状态；成功后再失败不冒充；历史保留；原 Agent 可据结构化错误修正 | E5–E7 | `external-work-proposal.ts` 结构化错误（field/message）；`external-agent-port.ts:395-419` isError 结果；`external-proposal-state.ts` 四态；`project-session.ts:628` 工具说明；`tests/external-proposal-state.test.ts` 6 例 | 80/80；变异 M4 检出；isError 经原 runtime→Pi 原生 toolResult | 无 | 通过 |
| A3 原会话/消息/草稿/owner 不换；失败无 work/授权/外发/额度副作用；忙/断线/UNKNOWN 不自动重发 | E10 | propose 失败只返回错误结果不写 store；publish gate 在 publisher 之前；helper 只读 messages；diff 未触及 resume/重试/重发逻辑 | port 测试失败后 listWorks/listGrants 空；publish 拒绝零出站零预留（`github.calls.length===0`、`listPublications===[]`）；diff 文件清单实核 | 无 | 通过 |
| A4 同页连接建立/核验/断开/账号变更后两张卡及时一致；刷新仅本地 GET；任务级与全局分开 | E8 | `ExternalDispatchSettings.tsx`/`ExternalDispatchDrawer.tsx` 订阅既有事件＋序号＋Abort；`ServiceConnections.tsx` 派发事件 | facts-ui R3 四例＋42/42 UI 回归；**亲自实跑**：UI 断开确认后两卡即变「尚未连接/未配置」、UI 核验后两卡即变「已核验」，均无刷新（§7） | UI 仅 GET；Host 侧事实读取经 connector 是 R1 要求（预检 01 已记录解释） | 通过 |
| A5 实际额度快照可读；三宽亮暗、焦点/返回与现有 Demo 相符；适用新增状态先确认设计 | E9/E11 | 抽屉资源行＋快照 resourcePolicy 行；A04 判定（额度行对齐冻结 Demo 缺失实现，其余为已有区域事实文字）；焦点/Escape 代码未改 | 亲自实跑产品额度行原文；三宽亮暗截图对照（§7）；Escape/焦点返回实测两产品一致；冻结 Demo 资源行原文实读 | 产品与 Demo 存在一期既有文案/footer 排布差异（S2，非本候选引入） | 通过（本候选范围）；用户 PR 前截图确认**待执行**（PM 门禁） |

### 基准 B · 本变更 spec R1–R5 ＋ tasks

| 条目 | 预期 | 实际 | 证据 | 结论 |
| --- | --- | --- | --- | --- |
| R1 可见性事实 | E1–E4 | 同 A1；`repositoryVisibilityFromMetadata` 只按精确 full_name＋public/private 布尔映射，internal/缺字段/403 一律 unknown | 80/80＋变异 M1/M2/M3＋实跑 | 通过 |
| R2 建议状态与结构化错误 | E5–E7 | 同 A2；summary 必填不从 scope 推断；too_large 保留独立 code | 80/80＋变异 M4 | 通过 |
| R3 连接事实刷新 | E8 | 同 A4 | R3 四例＋42/42＋亲自实跑断开/核验 | 通过 |
| R4 额度呈现 | E9 | 抽屉 `DEFAULT_EXTERNAL_RESOURCE_POLICY`（{maxWorks:1,windowHours:24}，本入口不请求更低策略故为真实有效值）；快照读冻结 policy；不猜剩余 | facts-ui R1/R4 例；实跑额度行原文；冻结 spec §5 line 76 原文核对 | 通过（S4 延续） |
| R5 实现合同 | 类型/映射/seam 签名/兼容字段/错误 JSON/helper 位置 | 逐条对照冻结文本一致：`repositoryFact(projectId,taskId,repositoryId)`、`repositoryFacts` 行、错误 JSON type/code/field/message、helper 在 `src/host/ui/external-proposal-state.ts` | 代码逐行实读＋测试 | 通过 |
| tasks A01–A04 | 输入固定/Demo 阅读/新增状态判定 | 冻结哈希 4/4 实算匹配；receipt＋DOM/CSS＋12 截图；A04 判定有据（冻结 Demo 已含资源行） | §1 表；evidence/demo-reading；本轮亲自浏览器复核 | 通过 |
| tasks B01–B04 | 因果 RED | red-baseline-probe（基线导出树 6 断言失败，探针文本与日志一致）＋red-01（7 项行为失败＋2 项导入错误如实披露不计行为 RED） | 日志实读核对测试名与本轮测试一致 | 通过 |
| tasks C01–C05 | 最小 GREEN | 实现聚焦允许路径；green-02 23/23、targeted-02 263/263 与声称一致 | diff＋日志尾核实 | 通过 |
| tasks D01 | 定向全绿＋正负例 | 独立 80/80＋42/42 | logs/targeted.log、logs/ui-regression.log | 通过 |
| tasks D02 | 全量门禁＋审计如实 | 独立 `npm run check` exit 0（4381/4268/0/113，stamp fb99a0d clean）；审计 exit 1 命中已知 #171 | logs/full-check.log、logs/audit.log | 通过（审计为已知外部风险另单） |
| tasks D03 | 真实产品三宽亮暗对照 | 主会话执行（符合分工）＋本轮复核者亲自实跑对照 | product-comparison/＋本目录截图（§7） | 通过 |
| tasks D04 | 作者侧预检 | 预检 01 全量＋预检 02 轻量＋本报告全量 | 三份报告 | 通过 |
| tasks D05 | 推送/回读 SHA/回执/停写 | 未到执行阶段 | — | **待执行** |

### 基准 C · 一期冻结 v0.5 spec §5/§9 ＋ ui-demo.html（@7cc59ea5）

| 冻结条目 | 预期 | 实际 | 证据 | 结论 |
| --- | --- | --- | --- | --- |
| §5 line 76 额度沿原确认（默认 1 work/24h、较低优先、费用未知、不申请 WB 额度） | 真实呈现 | 抽屉资源行＋快照行；文案语义一致 | 实跑产品额度行原文；冻结 spec 原文实读 | 通过 |
| §5 line 74 零摘录有效、披露 hash/来源资格不变、不搬 localhost MCP 链接 | 不破坏 | diff 未触及 disclosure 校验；v2-ui 零摘录例通过 | 42/42；diff 实核 | 通过 |
| §5 取消确认前零外部写入；变化停止新出站保留原因 | 零出站＋变化拒绝 | publish gate 先于 publisher；cancel 路径未改 | repository-facts publish 例（零出站零预留）；diff 实核 | 通过 |
| §9 line 157 抽屉桌面 540px/窄屏全宽、四段、企业名、可信仓库/账户、摘录预览、期限和资源 | 结构保留＋资源行 | 实跑测量：1440→540px、1024→540px、390→390px 全宽；四段/企业/仓库/账户/预览/期限/资源均在 | 本目录 product-drawer-*.png＋DOM 测量；demo-drawer-*.png 同视口对照 | 通过 |
| §9 line 157 初始焦点、Tab 圈定、背景不可操作、Escape、关闭返回原触发 | 不破坏 | 实跑：产品与 Demo 均初始焦点 TEXTAREA、Escape 关闭、焦点返回「通过 GitHub 外派」触发 | §7 交互实测；v2-ui Escape 例 | 通过 |
| §9 设置区 GitHub 状态/云端接单器/本地 MCP/后续范围 | 两卡随事件刷新、四区齐 | 实跑设置页四区齐；断开/核验两卡即时一致 | product-settings-390-dark.png（亲自）＋product-settings-1440-light.png（作者，已查看）；R3 实测 | 通过 |
| §9 可信身份、不手填 UUID、不静默选企业 | 不破坏 | diff 未触及；企业未关联时如实提示「不手填 UUID」 | 实跑 1024 抽屉企业提示截图；42/42 | 通过 |
| Demo 资源行原文 `1 work / 24h；较低原策略优先。GitHub 费用未知；无 WB 触发额度。` | R4 对齐该缺失实现 | 产品行语义一致（中文表述） | 亲自实读冻结 Demo DOM＋产品 DOM | 通过 |

## 4. TDD 真实性与变异测试

- **RED 因果**：`red-baseline-probe.log` 在基线 `07c038d` 的 `git archive` 导出树（`/private/tmp/oc167-baseline`，非工作树）上仅用既有导出运行探针，6 项断言失败逐条对应缺陷（public 记 private、unknown 记 private、store 拒 unknown、publish 不复核、正文不披露、propose 抛错）；探针文本与日志断言一致。`red-01.log` 7 项行为失败测试名与本轮 `external-dispatch-facts-ui.test.ts`/`external-proposal-state.test.ts` 完全对应；2 项导入错误已如实披露不计行为 RED。门禁修复（92c3eea）的因果复现由 `pre-fix-observation.md`（修复前真实产品 DOM `可见性未知`）承担，修复后 `product-drawer-facts.json` 显示 public——因果链真实且已持久化进候选（预检 02 F1 已闭合，本轮亲自查看截图与 JSON 确认）。
- **GREEN 最小**：实现聚焦允许路径，无无关重构；green-02 23/23、targeted-02 263/263 与声称一致。
- **无断言削弱**：既有测试改动仅为夹具补 `repositoryFacts`（Host 事实）＋新增断言（`external-dispatch-v2-ui.test.ts` 加 `repositoryFacts===[]` 正例）；`external-dispatch-ui.test.ts` 夹具补真实私有仓事实为已批准偏差，断言未弱化。
- **变异测试**（隔离副本 `.local/final-full/mutation`，`git archive fb99a0d`＋node_modules 符号链接；还原用文件备份，未用 git checkout；工作树未污染）：

| 变异 | 破坏点 | 结果 | 检出测试 |
| --- | --- | --- | --- |
| 基线 | 无 | 26/26 绿 | — |
| M1-gate | 删除 `enforceGithubRepository` 的 search_repositories 精确 query 分支 | 3 失败，检出 | 门禁直测、正向 fact chain、绑定内只读扩展 |
| M2-fact-override | authorize 保留客户端声明、丢弃 Host 事实 | 3 失败，检出 | 伪填 private 正例、缺省/403→unknown、正向 chain |
| M3-publish-gate | 删除 publish 前 `#assertRepositoryVisibility` 调用 | 2 失败，检出 | 变化拒绝零出站、known↔unknown 拒绝 |
| M4-stale-current | stale 成功一律当 current | 1 失败，检出 | R5 四态判定 |
| 还原 | 恢复全部备份 | 26/26 绿 | — |

日志：`logs/mutation-*.log`。四个建议破坏点（门禁 query 校验、Host 事实覆盖、publish 变化 gate、stale/current 判定）全部被现有测试检出。

## 5. 实际命令与结果

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| `node --test`（8 定向文件） | exit 0，80 pass / 0 fail / 0 skip | logs/targeted.log |
| `node --test tests/external-dispatch-ui.test.ts tests/external-dispatch-v2-ui.test.ts` | exit 0，42 pass / 0 fail | logs/ui-regression.log |
| 变异副本 基线/M1/M2/M3/M4/还原 | 26 绿 / 3 失败 / 3 失败 / 2 失败 / 1 失败 / 26 绿 | logs/mutation-*.log |
| `npm run check`（独立全量） | exit 0：check:agent-sessions PASS；4381 项 / 4268 pass / 0 fail / 113 skip；tsc＋前端构建＋stamp 成功（`Trial build: 0.1.0-mvp.4 fb99a0d`，dirty:false） | logs/full-check.log |
| `npm audit --audit-level=high` | exit 1：3 critical（cross-spawn GHSA-ghv9-86vm-4v8m 经 Pi 链）＋1 moderate（minimatch GHSA-g3hv-75wg-m249）；与已知 #171 一致；未改阈值/SDK | logs/audit.log |
| 冻结哈希实算 | 4/4 匹配 | §1 |

作者 `full-check-04.log` 计数（4381/4268/0/113）与本轮独立运行一致；其 stamp 为 `92c3eea+local-changes`（提交前工作树），本轮独立运行 stamp 为最终候选 `fb99a0d` clean，补齐身份证据。

## 6. 项目硬约束

- **Host/Agent 边界**：Host 只核结构/权限/事实源；summary 必填且不从 scope 推断；不建 Host 分析循环、不强制模型；复用既有 connector 只读能力、既有连接事件、原 native toolResult 与 Pi 原生 isError。无平行机制。
- **SDK 原包**：实读 node_modules 安装版本 Pi 1.4.0、MCP SDK 1.32.2；package.json/lock 不在 diff；无包改写/升级/overrides 变更。
- **权限**：`search_repositories` 仅 read scope（manager 强制 `tool.scope==='read'` 且在绑定冻结工具表内）、精确绑定仓 owner/name、拒绝任何搜索语法与越界仓（manager 先拒＋mcp 门禁纵深防御，拒绝先于 connector，测试证实）；会员包/云接单可信门禁未改。
- **UNKNOWN 保全**：unknown 一等记录、绝不回退 private；publish 对 known↔unknown 均 fail-closed；丢回执/UNKNOWN 不盲重发逻辑未改。
- **零出站**：gate 在 publisher 之前，拒绝时零出站零预留（测试证实）；取消零出站未改。
- **允许路径**：22 个产品/测试文件全部在 spec §4 允许列表内（含已批准扩入的 `project-session.ts` 与夹具偏差）；无禁区改动。
- **“仅本地 GET”**：UI 刷新只对本机 Host 发 GET；Host 侧 `dispatch-options` 经原可信连接读仓库元数据是 R1 事实源要求，非 GitHub 进度读取、不触发模型（与预检 01 解释一致）。

## 7. 亲自浏览器查看与对照（本轮复核者实跑）

- 环境：Playwright 真实 Chromium（playwright-cli）；冻结 Demo 经 `git show 7cc59ea5:…/ui-demo.html`（sha256 复核一致）于 `http://127.0.0.1:8791` 只读渲染；真实产品经既有隔离 harness `.local/issue-167-product-shots/shots.ts`（`createHost`＋合成 GitHub MCP 上游，仅回环，fetch 守卫拒绝任何非白名单外部请求，不访问真实 GitHub、不调用模型、合成数据 `synthetic-team/product-shots`）。
- 产品身份：dist 为本轮独立 `npm run check` 构建，stamp `fb99a0d` clean（`dist/optracall-build.json`）；运行入口 `http://127.0.0.1:50667`（随机端口），项目 `6fdc478e…`/任务 `7386cfc1…`；时间 2026-12-01T08:55–08:59Z。
- 亲自查看的截图（已持久化本目录）：

| 文件 | 内容 | 视口/主题 |
| --- | --- | --- |
| demo-drawer-1440-light.png | 冻结 Demo 授权抽屉（四段、初始焦点、底部三按钮） | 1440×1000 亮 |
| demo-settings-1440-light.png | 冻结 Demo 设置四区 | 1440×1000 亮 |
| demo-drawer-390-dark.png | 冻结 Demo 抽屉全宽暗色 | 390×844 暗 |
| product-drawer-1440-light.png | 真实产品抽屉（右侧 540px） | 1440×1000 亮 |
| product-drawer-1024-dark.png | 真实产品抽屉 540px＋企业未关联提示 | 1024×900 暗 |
| product-drawer-390-dark.png | 真实产品抽屉全宽 390px 暗色 | 390×844 暗 |
| product-settings-390-dark.png | 真实产品设置·外派与执行方式三卡 | 390×844 暗 |

- DOM 实测（真实产品，非截图推断）：`可见性：public（Host 按可信连接读取实际 repository 元数据；未能核实即未知，不猜 private）`；`1 个工作片段 / 24 小时窗口；较低已批准策略优先；GitHub 费用未知，不猜剩余量。`；抽屉宽度 1440→540 / 1024→540 / 390→390。与候选持久工件 `product-drawer-facts.json` 一致。
- 交互实测：产品与 Demo 均初始焦点落在第一个 TEXTAREA；Escape 关闭抽屉且焦点返回「通过 GitHub 外派」触发按钮。
- **R3 同页刷新实跑**：设置页 UI 点击「断开」→确认「断开连接」后，ServiceConnections 卡即变「尚未连接」、外派设置卡即变「未配置」，无页面刷新；重新保存后 UI 点击「核验连接」，两卡即变「已核验」。外部 curl 变更不触发浏览器内事件（事件由 UI 组件自身派发），与既有设计一致，不计缺陷。
- 对照结论：本候选新增的可见性/额度事实行在已有区域内准确呈现，布局/导航/页签/焦点/默认选择与冻结 Demo 一致；三宽亮暗覆盖（复核者 1440 亮/1024 暗/390 暗＋作者全 12 张已查看）。产品与 Demo 的既有差异见 S2（一期已接受映射，非本候选引入）。
- 运行结束：产品 harness 已 SIGTERM 停止、Demo 静态服务已关闭、浏览器已关闭；未触碰真实业务数据/凭据/设备。

## 8. 发现（分级）

### 阻断
无。

### 重要（收口/PM 终审前处理）
- **I2（延续预检 01）· 旧已核验连接需重新核验；真实 GitHub 召回 NOT_RUN**（`service-connection-manager.ts:590` 要求工具在绑定冻结工具表内）。既有已核验连接不含 `search_repositories` → 事实读取被拒 → 可见性记 unknown，直到用户重新核验。行为 fail-safe、与冻结权限模型一致，但「公开仓准确披露」在旧连接上需重新核验才生效；result.md/UI 仍未提示此点。真实 public/private 仓精确 full_name 召回未做真实平台验证（本单不授权）。**须在 PM 终审前补真实平台验证并记录/提示重新核验要求**；不阻断本轮（合成层＋实跑全部通过、行为安全）。

### 建议
- **S1 · 记录身份与计数引用**：result.md「检查结果」仍引 full-check-03（4380/4267），未引 full-check-04（4381/4268）与最终 SHA fb99a0d；product-comparison/report.md 身份仍为循环引用（「最终 SHA 见 result.md」/「见提交」）。本轮独立全量已 stamp fb99a0d 补齐证据，建议作者收口时把计数/SHA 引用补直。
- **S2 · 一期既有产品/Demo 差异（范围外线索）**：产品抽屉段标签「工作片段（scope）」「验收标准」vs Demo「工作片段」「验收要求」；390  footer 产品为 2+1 排布 vs Demo 三按钮一行。均为 #162 一期既有映射，本候选 diff 未触及布局/标签/footer；按范围管理留线索，不改旧确认件，不阻断本单。
- **S3（延续）· 逐仓 search 速率**：`dispatch-options` 每次刷新对每个准入仓发一次 GitHub search，频繁刷新可能触及速率限制；可考虑 checkedAt/短缓存。非规格违反。
- **S4（延续）· 额度行默认常量**：本入口不请求更低策略故为真实有效值；未来新增更低策略入口应改读有效策略。快照行已读冻结 policy。
- **S5 · 状态 helper 错误分支防御一致性**：`external-proposal-state.ts` 成功分支按 project/task 过滤跨任务载荷，错误分支不过滤（错误 JSON 本身不含 project/task 字段，且 messages 已按任务会话隔离，实际风险极低）。建议后续统一防御口径，非缺陷。

## 9. 结论

**本轮全量档复核范围：通过（无阻断）。整体交付结论：待验证。**

- 规格符合性（R1–R5 逐条）、TDD 真实性、变异测试（4/4 检出）、项目硬约束、独立定向 80/80＋UI 回归 42/42＋全量门禁 exit 0（4381/4268/0/113，stamp fb99a0d）、三个冻结基准逐项矩阵、亲自浏览器三宽亮暗与焦点/返回/R3 实跑对照——全部通过，未发现阻断项。预检 02 F1（证据持久化）已闭合、F2（门禁全量档复验）由本报告完成。
- 整体交付保持**待验证**，因下列必需项尚未执行/完成，按规范不得记 PASS：
  1. 真实 GitHub repository 元数据读取与 public/private 召回 NOT_RUN（本单不授权真实平台；I2 重新核验提示须落实）；
  2. 用户对真实产品截图的明确确认（PM 在 PR 前展示，门禁未执行）；
  3. tasks D05 推送/回读 SHA/Issue 回执/停写待执行；PR/CI、合并、设备运行采用未到执行阶段。
- 已知外部风险 #171（cross-spawn critical / minimatch moderate）另单跟踪，不要求本候选修复，未改审计阈值。
- 本结论为作者侧收口前全量复核，不替代 PM 组织的最终独立复核、用户确认或 CI。

## 10. 未验证项清单

- 真实 GitHub 元数据读取与公开/私有仓召回（I2，NOT_RUN）；旧连接重新核验要求的用户提示。
- 真实模型/业务数据、PR/CI、设备运行采用（本单不授权）。
- 用户 PR 前截图明确确认（PM 门禁，待执行）。
- D05 推送与回执（待执行）。

## 11. 复核档位声明

全量档，无未做项：变异测试已做（§4）、独立全量门禁已做（§5）、三个冻结基准全量矩阵已做（§3）、亲自浏览器实跑对照已做（§7）。