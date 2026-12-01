# 独立复核报告 · 作者侧预检 01 · Issue #167 任务市场授权事实修正

- 复核模式：**作者侧预检**（非工程规范第 4 节最终独立复核；不替代 PM 复核、用户确认或 CI）。
- 复核档位：**全量档**（首轮）。含变异测试、定向与全量门禁、三个冻结基准逐项矩阵。
- 复核者：SDD·TDD 独立复核子代理（全程只读源码/测试/规格/固定证据；临时文件与变异副本只在 `.local/precheck-01/`）。
- 日期：2026-12-01。

## 1. 范围与候选身份

- 工作树：`/Users/bendandebaba/.qoder-cn/worktrees/issue-167-dispatch-facts`
- 分支：`work/qoder/issue-167-dispatch-facts`
- 基线：`07c038dd228deacb35d3be64e1e9dace0f92f959`
- 候选：`34ef3a616ee95ee90e756dcf601488c2fa3ff32e`（单提交，范围 `07c038dd..34ef3a6`）；复核开始时工作树 clean。
- 候选改动：18 个产品源文件 + 5 个测试文件 + 本变更目录（spec/tasks/result/evidence）。无 package.json/lock/SDK/`cloud-work-receiver/**`/会员包改动。
- 依据读取：根 `AGENTS.md`、`docs/engineering-workflow.md`（§3 TDD、§4 独立复核与冻结基准门禁、§7）、Issue #167 最新正文与评论、总单 #165 最新裁定（gh 实读）。

### 冻结基准核验（实算 sha256，全部匹配）

`openspec/changes/agent-brain-external-collaboration/v0.5` @ `7cc59ea57d16848667d3f743d37c743dfb5650d1`：

| 文件 | 期望 sha256 | 实算 | 结论 |
| --- | --- | --- | --- |
| spec.md | fe868a7f…e88e7c | 一致 | 通过 |
| tasks.md | c9b43e4b…44703 | 一致 | 通过 |
| ui-demo.html | 702fcc05…199c25 | 一致 | 通过 |
| demo-guide.md | 0c66e336…00585f | 一致 | 通过 |

## 2. 预期清单（打开实现前从验收导出）

- E1/R1：visibility 三值；store 接受 unknown、旧记录可读；Host `repositoryFact` seam 缺省/403/形状不符→unknown，绝不回退 private。
- E2/R1：`dispatch-options` 加法返回 `repositoryFacts`（保留 `repositories[]`）；抽屉/快照/Issue 正文同一事实；冻结显示映射。
- E3/R1：authorize 用 Host 事实覆盖客户端声明，伪填 private 无效。
- E4/R1：publish 前复核，实质变化（含 unknown↔已知）→`external_repository_visibility_changed`，零出站、零预留、不改冻结 grant。
- E5/R2：缺 summary→`external_proposal_missing_summary`(field=summary)；其它必填→`external_proposal_invalid`；`isError:true` 结构化 JSON；失败不产生成功状态、无副作用。
- E6/R2：UI `none|failed|current|stale` 由 native toolResult+`snapshot.lastRun.requestId` 判定；helper 纯函数可测；成功后再失败不冒充；只有 current 预填抽屉。
- E7/R2：工具说明含结构化错误自修与收尾如实陈述。
- E8/R3：设置+授权抽屉订阅连接变更事件，仅本地 GET；序号/Abort 防迟到错版；任务级与全局分开。
- E9/R4：额度行真实数值/范围（默认 1 片段/24h、较低策略优先、费用未知），不猜剩余。
- E10：会话/消息/草稿/owner 不换；失败无 work/授权/外发/额度副作用；忙/断线/UNKNOWN 不自动重发；取消零出站。
- E11：三宽亮暗、焦点/返回与冻结 Demo 相符（D03 未完成→待验证）；新增状态设计判定。
- E12：官方 SDK 原包、云接单门禁/会员包不动、允许路径内。
- E13：TDD 真实性（RED 因果、GREEN 最小、无断言削弱）+ 变异检查。

## 3. 三个冻结基准逐项矩阵

结论取值：通过 / 不通过 / 待验证 / 有依据的不适用。条目可共享证据。

### 基准 A · Issue #167 验收（正文 2026-12-01T03:30:37Z）+ 总单 #165 裁定

| 验收条目 | 预期 | 实际代码/测试 | 证据 | 差异 | 结论 |
| --- | --- | --- | --- | --- | --- |
| A1 public/private/读取未知/403/状态变化/旧snapshot 正负例；公开仓准确披露；伪填 private 不产生假事实/未经确认内容 | E1–E4 | `external-work-types.ts` 映射；`external-dispatch.ts` seam/override/gate；`external-work-store.ts` parseRepository；`tests/external-repository-facts.test.ts`（10 例） | 独立 `node --test` 78/78；变异 A/B 被检出 | 见发现 I2（旧连接需重新核验、真实 GitHub 读取 NOT_RUN） | 通过（代码/合成层）；真实平台读取待验证 |
| A2 缺 summary/其它必填失败不产生成功状态；成功后再失败不冒充；历史保留；原 Agent 可据结构化错误修正 | E5–E7 | `external-work-proposal.ts`、`external-agent-port.ts` propose、`external-proposal-state.ts`、`project-session.ts` 工具说明；`tests/external-proposal-state.test.ts` | 78/78；变异 C 被检出；isError 经 runtime→Pi 原生 toolResult（既有机制复用） | 无 | 通过 |
| A3 原会话/消息/草稿/owner 不换；失败无 work/授权/外发/额度副作用；忙/断线/UNKNOWN 不自动重发 | E10 | propose 不写 store；publish gate 在 publisher 之前；helper 只读 messages；无新增重试/重发逻辑 | port 测试 listWorks/listGrants 空；publish 拒绝零出站零预留；diff 未触及 resume/publish 重试 | 无 | 通过 |
| A4 同页连接建立/核验/断开/账号变更后两张卡及时一致；刷新仅本地 GET；任务级与全局分开 | E8 | `ExternalDispatchSettings.tsx`/`ExternalDispatchDrawer.tsx` 订阅既有事件；序号+Abort；`ServiceConnections.tsx:62` 派发 | `tests/external-dispatch-facts-ui.test.ts` R3 四例；42/42 UI 回归 | UI 仅 GET；Host 侧事实读取经 connector（R1 要求，见 §5 说明） | 通过（组件层）；真实浏览器待 D03 |
| A5 实际额度快照可读；三宽亮暗、焦点/返回与现有 Demo 相符；适用新增状态先确认设计 | E9/E11 | 抽屉资源行 + 快照 `resourcePolicy` 行；A04 判定记录；焦点/Escape 代码未改 | 冻结 Demo 含资源行原文（实读 ui-demo.html）；receipt+12 截图；v2-ui Escape 测试通过 | D03 真实产品三宽对照未做 | 额度通过；三宽/焦点真实产品对照**待验证** |

### 基准 B · 本变更 spec R1–R5 + tasks

| 条目 | 预期 | 实际 | 证据 | 结论 |
| --- | --- | --- | --- | --- |
| R1 可见性事实 | E1–E4 | 同 A1 | 78/78 + 变异 A/B | 通过 |
| R2 建议状态与结构化错误 | E5–E7 | 同 A2 | 78/78 + 变异 C | 通过 |
| R3 连接事实刷新 | E8 | 同 A4 | R3 四例 + 42/42 | 通过 |
| R4 额度呈现 | E9 | 抽屉 `DEFAULT_EXTERNAL_RESOURCE_POLICY`（本入口不请求更低策略，故为真实有效值）；快照读冻结 policy；不猜剩余 | facts-ui R1/R4 例；快照行代码 | 通过（见建议 S4） |
| R5 实现合同 | 类型/映射/seam/兼容字段/错误 JSON/helper 位置 | 全部按冻结文本实现 | 代码逐条核对 + 测试 | 通过 |
| tasks A01–A04 | 输入固定/Demo 阅读/新增状态判定 | 冻结哈希实算匹配；receipt+DOM/CSS+12 截图；A04 判定有据 | §1 表；evidence/demo-reading | 通过 |
| tasks B01–B04 | 因果 RED | red-baseline-probe（6 断言失败）+ red-01（UI 行为失败） | §4 | 通过 |
| tasks C01–C05 | 最小 GREEN | 实现聚焦允许路径 | diff + 78/78 | 通过 |
| tasks D01 | 定向全绿+正负例 | 独立 78/78 + 42/42 | .local/precheck-01/targeted.log、ui-regression.log | 通过 |
| tasks D02 | 全量门禁+审计如实 | 独立 `npm run check` exit 0（4379/4266/0/113，构建 stamp 34ef3a6）；审计 exit 1 命中已知 #171 | full-check.log、audit.log | 通过（审计为已知外部风险另单） |
| tasks D03 | 真实产品三宽亮暗对照 | 未做（主会话负责） | — | **待验证** |
| tasks D04 | 作者侧预检 | 本报告 | — | 通过（本预检） |
| tasks D05 | 推送/回执/停写 | 未到执行阶段 | — | 待执行 |

### 基准 C · 一期冻结 v0.5 spec §5/§9 + ui-demo.html

| 冻结条目 | 预期 | 实际 | 证据 | 结论 |
| --- | --- | --- | --- | --- |
| §5 额度沿原确认（默认 1 work/24h、较低优先、费用未知） | 真实呈现 | 抽屉+快照资源行 | facts-ui R4；快照行 | 通过 |
| §5 取消确认前零外部写入；绑定/授权变化停止新出站并保留原因 | 零出站+变化拒绝 | publish gate；cancel 未改 | repository-facts publish 例（零出站零预留） | 通过 |
| §5 零摘录有效、披露 hash/来源资格不变 | 不破坏 | diff 未触及 disclosure 校验；v2-ui 零摘录例通过 | 42/42 | 通过 |
| §9 授权抽屉 540px/窄屏全宽、四段、企业名、可信仓库/账户、摘录预览、期限和资源 | 结构保留+资源行 | 抽屉仅加可见性/资源行于既有区域 | drawer-dom-css.json；截图；diff 无布局改动 | 通过（骨架）；真实产品待 D03 |
| §9 初始焦点、Tab 圈定、Escape、关闭返回原触发 | 不破坏 | diff 无焦点/Escape 改动；v2-ui Escape 例通过 | 42/42 | 通过（组件）；真实产品待 D03 |
| §9 设置区 GitHub 状态/云端接单器就绪/本地 MCP/失败重试 | 两卡随事件刷新 | settings 订阅+序号 | facts-ui R3 settings 例 | 通过 |
| §9 可信身份、不手填 UUID、不静默选企业 | 不破坏 | diff 未触及 | 42/42 | 通过 |
| Demo 资源行原文 `1 work / 24h；较低原策略优先。GitHub 费用未知…` | R4 对齐该缺失实现 | 抽屉资源行语义一致 | 实读冻结 ui-demo.html | 通过 |

## 4. TDD 真实性

- **RED 因果**：`red-baseline-probe.log` 在基线导出树 `/private/tmp/oc167-baseline`（git archive，非工作树）上仅用既有导出运行探针，6 项断言全部失败，逐条对应真实缺陷（public 记 private、unknown 记 private、store 拒 unknown、publish 不复核、正文不披露、propose 抛错）。探针文本 `red-baseline-probe.test.ts.txt` 与日志断言一致。`red-01.log` 为新增组件/状态测试在未改产品代码上的真实行为失败（抽屉写死 `· private`、无事实/额度行、事件不重读、卡片无 failed/stale）；其中 2 项导入错误已如实披露不计行为 RED。
- **GREEN 最小**：实现聚焦允许路径，无无关重构。`green-02.log` 23/23；`targeted-02.log` 263/263。`green-01.log` 为含失败的中间快照，未被当作最终 GREEN。
- **无断言削弱**：既有测试改动仅为夹具补 `repositoryFacts`（Host 事实）+ 新增断言；`targeted-01.log` 的 2 项失败定位为夹具缺事实导致回传 unknown，补真实事实后重跑 42/42，未改断言。无既有 `external_proposal_too_large` 断言被弱化（refs>20 改判 invalid 属 R5 合同，原 too_large 仍保留于超大 payload）。
- **独立复跑**：定向 8 文件 78/78（`.local/precheck-01/targeted.log`）；既有 UI 合同 42/42（`ui-regression.log`）。
- **变异测试**（隔离副本 `.local/precheck-01/mutation`，git archive HEAD + node_modules 符号链接；还原用文件备份，未用 git checkout）：
  - 基线副本 24/24 绿。
  - 变异 A（authorize 保留客户端声明、丢弃 Host 事实）→ 2 项 R1 失败，检出。
  - 变异 B（删除 publish 前 `#assertRepositoryVisibility`）→ 2 项 publish 拒绝失败，检出。
  - 变异 C（stale 成功一律当 current）→ 1 项 R5 状态失败，检出。
  - 还原后 24/24 绿。工作树未被污染（git status clean）。

## 5. 项目硬约束

- **Host/Agent 边界**：Host 只核结构/权限/事实源；summary 必填且不从 scope 推断；不建 Host 分析循环、不强制模型；复用既有 connector 只读能力、既有连接事件、原 native toolResult 与 Pi 原生 isError 机制。无平行机制。
- **SDK 原包**：`@earendil-works/pi-coding-agent` 安装与锁定均 1.4.0；`@modelcontextprotocol/sdk` 1.32.2；无包改写/升级/overrides 变更（undici override 为既有，不在本 diff）。
- **权限**：`search_repositories` 仅 read scope、精确绑定仓 owner/name、拒绝任何搜索语法与越界仓（manager 测试证实拒绝先于 connector）；会员包/云接单可信门禁未改。
- **UNKNOWN 保全**：unknown 一等记录、绝不回退 private；publish 对 known↔unknown 均 fail-closed 拒绝；丢回执/UNKNOWN 不盲重发逻辑未改。
- **零出站**：gate 在 publisher 之前，拒绝时零出站零预留（测试证实）；取消零出站未改。
- **允许路径**：全部改动文件在 spec §4 允许列表内；`project-session.ts` 扩入允许路径已由主会话记录并批准；`external-dispatch-ui.test.ts` 夹具补充为已批准偏差。
- **“仅本地 GET”说明**：UI 刷新只对本机 Host 发 GET；Host 侧 `dispatch-options` 经原可信连接读取仓库元数据是 R1 的事实源要求，非 GitHub 进度读取、不触发模型。此解释与 spec R1/R3 一致，记录备查。

## 6. 实际命令与结果

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| `node --test`（8 定向文件） | exit 0，78 pass / 0 fail / 0 skip | .local/precheck-01/targeted.log |
| `node --test tests/external-dispatch-ui.test.ts tests/external-dispatch-v2-ui.test.ts` | exit 0，42 pass / 0 fail | .local/precheck-01/ui-regression.log |
| 变异副本基线 / A / B / C / 还原 | 24 绿 / 2 失败 / 2 失败 / 1 失败 / 24 绿 | .local/precheck-01/mutation-*.log |
| `npm audit --audit-level=high` | exit 1：3 critical（cross-spawn GHSA-ghv9-86vm-4v8m 经 Pi 链）+ 1 moderate（minimatch GHSA-g3hv-75wg-m249）；与已知 #171 一致；未改阈值/SDK | .local/precheck-01/audit.log |
| `npm run check`（全量门禁，独立运行） | exit 0：`check:agent-sessions` PASS；`npm test` 4379 项 / 4266 pass / 0 fail / 113 skip（与 result.md 声称一致）；`tsc --noEmit` + 前端构建 + stamp 成功（`Trial build: 0.1.0-mvp.4 34ef3a6`） | .local/precheck-01/full-check.log |

冻结哈希实算：4 文件全部匹配（§1）。

## 7. 发现（分级）

### 阻断
无。

### 重要
- **I1 · server.ts 事实 seam 正向路径缺端到端测试**（`src/host/server.ts:2388-2405`）。真实绑定→`dispatchHostRead(search_repositories)`→`repositoryVisibilityFromMetadata`→`repositoryFacts` 经真实路由的正向链路无测试；现有路由测试仅覆盖无绑定→`[]`。各组件已单独测试、胶水代码经逐行核对正确，但建议补一个合成 connector 后端的 host-route 正向用例，锁定生产接线。
- **I2 · 旧已核验连接需重新核验才能取得可见性事实；真实 GitHub 读取 NOT_RUN**（`service-connection-store.ts:createBinding` 用持久化 `current.tools`；`service-connection-manager.ts:590` 要求工具在绑定内）。本候选把 `search_repositories` 加入策略，但既有已核验连接的冻结工具表不含它→事实读取被拒→可见性记 unknown，直到用户重新核验。行为 fail-safe、与冻结权限模型一致（不静默扩大工具面），但 Issue 的“公开仓准确披露”场景在旧连接上需重新核验才生效；result.md/UI 未提示此点。且 `search_repositories` 作为元数据读取路径对 public/private 仓的真实召回（精确 full_name 命中）未做真实平台验证（本单不授权真实 GitHub）。**须在 PM 终审前补真实平台验证并记录/提示重新核验要求**；不阻断本预检（合成层全部通过、行为安全）。

### 建议
- **S1** `src/host/external-work-proposal.ts`、`src/host/ui/external-proposal-state.ts` 文末缺换行符，与仓库其余文件不一致。
- **S2** 作者保存的 `full-check-01.log` 不完整（止于告警、无最终汇总/构建输出），其声称的 4379/4266/0/113 无法从该工件核验；本预检独立全量运行已确认该计数属实（exit 0，构建 stamp 34ef3a6），建议作者补存完整日志。
- **S3** `dispatch-options` 每次 GET/刷新对每个准入仓发一次 GitHub search；频繁刷新可能触及 search 速率限制。可考虑复用 `checkedAt`/短缓存。非规格违反。
- **S4** 抽屉资源行用 `DEFAULT_EXTERNAL_RESOURCE_POLICY` 常量。本入口不请求更低策略，故为真实有效值；若未来新增更低策略入口，应改读有效策略。快照行已读冻结 policy，无此问题。

## 8. 结论

**待验证（无阻断）。**

- 本预检范围内（规格符合性、TDD 真实性、项目硬约束、变异检查、定向与既有回归）全部通过，未发现阻断项。
- 整体交付结论保持**待验证**，因下列必需项尚未执行/完成，按规范不得记 PASS：
  1. D03 真实产品三宽亮暗、焦点/返回同视口对照与 PR 前用户确认（主会话负责，本预检不启动真实产品）；
  2. 真实 GitHub repository 元数据读取（public/private 召回）NOT_RUN（本单不授权真实平台）；
  3. 重要项 I1/I2 须在 PM 终审前处理/验证。
- 全量 `npm run check` 已独立运行通过（exit 0，4379/4266/0/113，构建 stamp 34ef3a6），不再列为待验证。
- 已知外部风险 #171（cross-spawn critical / minimatch moderate）另单跟踪，不要求本候选修复，未改审计阈值。
- 本结论为作者侧预检，不替代 PM 组织的最终独立复核、用户确认或 CI。

## 9. 未验证项清单

- 真实产品三宽亮暗/焦点/返回对照（D03）与用户截图确认。
- 真实 GitHub 元数据读取与公开/私有仓召回（I2）。
- 真实模型/业务数据、PR/CI、设备运行采用（本单不授权）。