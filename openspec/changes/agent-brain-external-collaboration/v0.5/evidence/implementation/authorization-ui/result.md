# E03 准确授权单与披露候选实施结果 · 2026-11-30

状态：**作者侧工程候选完成，待 E04 发布模板、E09 其余 UI、完整候选独立复核与全量适用检查**。

## 1. 提交与实现

- `6b575b2`：v2 授权、可信 binding/企业目录/云端就绪、disclosure 候选 reader、授权抽屉与只读快照、设计文档。
- `2d76259`：候选正文先 trim 再 cap/hash，确保显示字节与授权 hash 一致。
- `80dda709aee2d13c987cd83855c16633e0cabc19`：主会话真实产品对照后的视觉修正（候选去长 UUID、默认验收标准、快照标题、body 背景滚动锁）。

实现：`ExternalDispatch` 固化 protocol/enterpriseId/connection/allowedGitHubAccounts/disclosures；v2 `assetRefs/inputs` 强制为空，forbidden 必填，disclosure UTF-8 hash 重算且≤64KiB，允许零摘录。企业名称由原目录回填，账户/仓库/connection 必须匹配任务可信 binding；默认云端未就绪阻断新 v2 外派，内部/本地 MCP 不受影响。候选读取复用原 SemanticContextService/Studio analysisOnly 与同一 qualifyAssets，不使用旧强制 claim 的 OriginalAssetReader。

## 2. TDD 与检查

- 初始 RED：32 个新测试断言失败（非导入/夹具）；GREEN：33 个文件 **310/310 PASS**，`check:agent-sessions` 与 build 通过。日志 [e03-red.log](logs/e03-red.log)、[e03-green.log](logs/e03-green.log)。
- 主会话最终复验：**67/67 PASS**，`check:agent-sessions` 与 build 通过。日志 [e03-final-visual-check.log](logs/e03-final-visual-check.log)。
- 提交后再次 build 退出 0，日志 [e03-committed-build.log](logs/e03-committed-build.log)。

## 3. 真实产品同视口对照（主会话亲自）

运行身份：真实 `createHost` 产品入口＋真实 EnterpriseScopeStore/EnterpriseMaterialsStore＋实际 dist；Node 25.9.0。构建标识 `2d76259+local-changes`（截图内容与随后提交 `80dda70` 一致），JS/CSS 原字节由构建日志保全。合成 GitHub binding 与隔离 readiness 文件仅用于切换云端就绪状态；没有真实 GitHub、模型、账号或业务数据调用。实例和浏览器已关闭。

| 原图 | 页面/状态与实测 |
| --- | --- |
| [1440 亮](screens/e03-final-001-auth-1440-light.png) | 授权抽屉 540px；四段字段、企业名、可信仓库/账户、确切候选、autoResume、默认验收标准；无 WB、无 UUID 输入 |
| [1024 暗](screens/e03-final-002-auth-1024-dark.png) | 540px 抽屉，页面 scrollWidth=1024，无横溢；内容可读 |
| [390 亮](screens/e03-final-003-auth-390-light.png) | 抽屉 390px 全宽，页面 scrollWidth=390，无横溢 |
| [390 暗](screens/e03-final-004-auth-390-dark.png) | 同上，暗色可读 |
| [云端未就绪](screens/e03-final-005-cloud-unready-1440-light.png) | 确认按钮 disabled，内部完成可用；显示未就绪原因，不假报成功 |
| [只读快照](screens/e03-final-006-grant-snapshot-1440-light.png) | 标题“本次授权快照”；0 个表单控件；完整 v2 授权、autoResume=false、零摘录 |

键盘/焦点实测：初始焦点 `#ed-goal`；Tab 到关闭按钮，Shift+Tab 回确认按钮；Escape 关闭并回“通过 GitHub 外派”。背景按钮均有 inert 祖先；打开时 `bodyOverflow=hidden`，关闭恢复 visible。

摘要索引：[SHA256SUMS](SHA256SUMS)。

## 4. 冻结 Demo 对照与差异处理

- 候选区原显示长服务器 UUID，与冻结 Demo 的名称/版本层级不符；已改为名称＋版本＋短 hash，完整 source ref 仍保留在数据与只读快照。
- 默认验收标准补齐“准确差异位置、依据版本、已做/未做/失败/未知、报告正文或固定提交文件”。
- 快照标题由“本次必要授权”改为冻结 Demo 的“本次授权快照”，同步修正测试断言。
- 当前实现默认选中全部合格候选，用户可缩小且零摘录有效；冻结 Demo 展示的是 Agent 提案子集（示例两项选中、一项未选）。这是**待最终复核确认的剩余行为差异**：所有出站仍须用户确认，未确认内容不会发布，但默认全选不等同于 Agent 已判断“必要摘录”。不得把这项写成完全一致。

## 5. 验收矩阵（作者侧，不是最终复核）

| 条目 | 结果与证据 | 未完成边界 |
| --- | --- | --- |
| E03 | v2 授权、企业/可信账户/仓库、disclosure 候选、抽屉与只读快照已实现并真实产品对照 | 默认全选与 Agent 提案子集差异待复核 |
| AB06 | goal/scope/forbidden/criteria/企业/账户/仓库/外发内容/期限额度真实固化；无 UUID 必填；取消零出站 | 完整独立复核待后续 |
| AB07 | 内读不等于外发；候选只读原端口，未选摘录不进入 grant；发布模板尚待 E04 在出站层再拦 | E04 未实现 |
| R2-03 | 不再固定整 Task 名称/generic-agent/空 forbidden，v2 明确可信身份与范围 | 最终安全复核 |
| R2-08 | 企业名默认/选择、候选失败可定位重试、不静默空目录 | 其余错误恢复 UI 随 E09 |
| AB18 | 授权抽屉与快照三宽亮暗、焦点/Escape/背景隔离已对照 | 其余页面与最终矩阵待后续 |

## 6. 后续

E04 固定 Issue 模板、唯一发布/修订、connector 单次有界读取；E05 移除默认轮询并接手动拉取；E09 清理 ExternalWorkPanel/Settings 的旧远端 MCP/WB 文案。`kickoffExternalDispatchTurn` 仍有旧“获准资产/MCP 入口”措辞，必须在 E04 随模板一并移除。未开 PR、未安装 workflow、未改真实权限/ref、未使用真实账号/模型/业务数据。
