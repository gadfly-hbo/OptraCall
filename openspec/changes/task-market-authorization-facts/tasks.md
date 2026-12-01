# 任务清单 · Issue #167 任务市场授权事实修正

与 [spec](spec.md) 同步。完成条件未满足不得勾选；失败／UNKNOWN 如实记录。

## PM二审终审接手（2026-12-01）

- [x] PM01 从R1交回00f43d3续接，无冲突整合最新main5202459，固定817851c供非作者完整复核；原候选/首审证据保留。
- [x] PM02 独立实际官方SDK证实参数预校验失败漏归属、同轮先成功后失败仍current；保存817不通过及两条真实反例。
- [x] PM03 先补永久RED，再在原只读投影关联准确run/session/toolCall，helper复用原参数校验；14项目标回归及类型检查通过，原件不改写。
- [x] PM04 修正候选完整检查、原投影/引用消费者接缝检查与非作者受影响重核；保留全部FAIL/SKIP/UNKNOWN。固定clean592完整4429项/4228PASS/0FAIL/201条件SKIP、build与高危audit成功；非作者复核原F1已关闭，原8条旧失败原因UNKNOWN保留，详result末节。
- [ ] PM05 展示修正候选真实产品截图并取得用户明确确认；不沿用作者旧图替代。
- [ ] PM06 适用授权后PR实际head CI、squash合并、精确main push CI及工程结案；真实GitHub/设备采用继续分别记录。

## A · 输入与设计

- [x] A01 读根 AGENTS、工程规范 v1.18、Issue #167 最新正文与评论、总单 #165 裁定，核对最新 origin/main 与领取回执。
- [x] A02 固定 v0.5 冻结 spec/tasks/Demo 摘要，建立本变更目录与任务清单。
- [x] A03 用真实浏览器渲染并操作冻结 Demo，记录截图、DOM/CSS 骨架与生产映射；Issue 留阅读回执。
- [x] A04 判定可见性未知／建议失败／额度行是否属新增实质 UI 状态；属则补最小 Demo 并取得用户确认。（判定：额度行是对齐冻结 Demo 的缺失实现；其余为已有区域内事实/状态文字，无布局/交互变化，不另做增量 Demo。）

## B · 因果复现（RED）

- [x] B01 可见性：公开仓被写死 `private` 的因果反例；客户端伪填不能改 Host 事实。证据 `evidence/red-green/red-baseline-probe.log`（基线 07c038d 上 6 项断言失败：public 仍记 private、unknown 被拒、publish 不复核、正文不披露、propose 抛错）与 `red-01.log`（抽屉写死 `· private`）。
- [x] B02 建议状态：缺 summary／其它必填失败被过滤成旧成功的因果反例；本轮失败不得冒充成功。证据 `red-01.log`（卡片无失败/旧建议状态）与 `red-baseline-probe.log`（propose 缺 summary 直接抛错、无结构化 isError 结果）。
- [x] B03 连接刷新：连接源事实变化后设置卡仍显示旧值的因果反例。证据 `red-01.log`（连接变更事件后设置卡/抽屉读取次数仍为 1）。
- [x] B04 额度：授权界面无真实策略数值的反例。证据 `red-01.log`（抽屉只有「期限」，无 `1 个工作片段 / 24 小时窗口` 行）。

## C · 最小实现（GREEN）

- [x] C01 Host 事实源读取准入仓可见性（复用原 connector 只读能力，必要时最小扩展），`unknown` 不猜。实现：`dispatchHostRead` 增 `search_repositories`（绑定仓 + read scope + 精确 owner/name），`repositoryVisibilityFromMetadata` 精确映射；`ExternalDispatch.repositoryFact` seam 缺省/异常/形状不符一律 `unknown`。
- [x] C02 grant 固化 Host 可见性；客户端伪填无效；发布前复核，实质变化拒绝并要求重新确认。实现：v2 authorize 覆盖客户端声明；`publish` 前 `#assertRepositoryVisibility` 抛 `external_repository_visibility_changed`（零出站、零预留、不改冻结 grant）。
- [x] C03 proposal 结构化错误与 UI 状态区分（none/failed/current/stale）；工具说明补收尾要求。（结构化错误、port `isError`、`external-proposal-state.ts` 与卡片状态已完成；`src/agent/project-session.ts` 的工具说明已由主会话补入并扩入允许路径。）
- [x] C04 设置与授权事实订阅连接变更事件，仅本地 GET，错版／迟到响应不覆盖当前任务。实现：两处订阅 `optracall:service-connections-changed`，序号 + AbortController 保护。
- [x] C05 授权界面显示真实有效额度数值／范围。实现：抽屉「资源」行取 `DEFAULT_EXTERNAL_RESOURCE_POLICY`，费用未知、不猜剩余量；快照抽屉原有 resourcePolicy 行保留。

## D · 验证与交付

- [x] D01 受影响定向测试全绿，保留 RED 日志；公开／private／unknown／403／状态变化／旧 snapshot 正负例齐备。
- [x] D02 `npm run check` 与高危依赖审计如实记录（#171 另单，不改阈值）。
- [x] D03 冻结 Demo 与真实产品三宽亮暗、焦点／返回同视口对照截图。
- [x] D04 调用「SDD·TDD 独立复核者」做作者侧预检，阻断项修复后重验。（预检无阻断；I1 正向链路已补并重验。）
- [x] D05 推送完整候选、回读远端 SHA、Issue 回执并停止写入；不开 PR、不合并。

## R1 · 首审退回修正（2026-12-01）

- [x] R01 返工领取回执、从原候选 `eb013967` 续修、整合最新 `origin/main`（含 #171）。
- [x] R02 P1 因果复现：确认 private→事实 public 被改记并发布；unknown 可发布。证据 `evidence/red-green/r1/red-01.log`（8 项断言在新代码前失败：mismatch 未拒绝、unknown 授权未拒绝、不可核实仍发布）。
- [x] R03 P1 最小修正：authorize 不一致/unknown 拒绝；publish 仅已知且一致放行；零 grant/work/额度/transport。实现：`authorize` 事实门禁（`external_repository_visibility_changed`）+ 企业关联移到门禁之后；`#assertRepositoryVisibility` 对 v2 失败关闭（含无 seam/403/离线/形状不符）。
- [x] R04 P2 因果复现：旧失败被标为本轮失败。证据 `evidence/red-green/r1/red-01.log`（旧失败 + 本轮未准备仍返回 `failed`；失败结果无 `requestId`）。
- [x] R05 P2 最小修正：错误带 requestId；helper 按本轮身份判定，旧失败不冒充。实现：`external-agent-port.ts` 两处失败结果带 `context.requestId`；`external-proposal-state.ts` 只认 `requestId === lastRunRequestId` 的失败，未归属即继续向后查找。
- [x] R06 补正负例：预览→确认、确认→发布的 private/public/unknown；旧失败→新轮未准备、同轮成功后失败、失败后修正成功、跨任务/迟到。（`tests/external-repository-facts.test.ts`、`tests/external-proposal-state.test.ts`、`tests/external-dispatch-facts-ui.test.ts`；legacy 正例保持。）
- [x] R07 定向/完整检查、真实产品对照截图（错误/恢复/重新确认路径）、独立复核、推送回执并停写。
