# 任务清单 · Issue #167 任务市场授权事实修正

与 [spec](spec.md) 同步。完成条件未满足不得勾选；失败／UNKNOWN 如实记录。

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
