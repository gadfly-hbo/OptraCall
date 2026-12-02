# #170 v0.2 修正完整候选独立终审

结论：**PASS，可作为提交用户确认的纯设计包**。固定完整候选 `cd509277e078dcfc0e631e8bb07240fb23d95faa`，0 Blocker、0未关闭 Major、1归档元数据 Minor（下述M1）。首轮三项Major均已在Demo及相应合同中修正并独立重验；原 `0a1d8182…` 的REQUEST_CHANGES仍保留，不追改为PASS。

本结论不等于用户已确认新的权限模型，也不等于产品已实施或权限安全验收通过。用户确认固定spec/tasks/Demo后，才按当前授权结清#170设计单并发布供其他Agent领取的独立实施Issue。

## 固定范围与身份

- 非作者复核者：Codex `/root/issue170_design_final_review`，沿同一独立聚焦复核上下文；未参与任何候选设计/修正。
- 只读源 `/workspace/OptraCall-170-pm-design-r2`，分支 `codex/issue-170-pm-design-r2`，HEAD如上，起止工作树均干净。旧工作树仍固定 `0a1d8182c9dc1e553f88d35a8601b65349729b5e`。main仍为 `c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`。
- 对首轮94对象变化，全部限v0.2；其中83个是首轮独立报告/清单/证据原样归档，另外11个为app/生成HTML、spec/tasks/guide/result及验证/manifest。首轮独立manifest列出的84对象与manifest自身在工作树逐字节吻合，归档无额外对象；其中两份重复stdout日志尚未跟踪进Git，见M1。见[归档核对](inputs/r1-archive-check.json)。
- 原fd3的24件仍原字节；产品src/tests/extensions、依赖、统一接入说明、CI和一期v0.5均无差异。116个作者manifest对象逐个hash全部匹配；原renderer源hash和HTML hash一致，HTML确实包含所审app/CSS。renderer bundle除构建路径注释外原字节一致，CSS未变。见[完整差异身份](inputs/candidate-check.json)。
- 未变部分采用首轮从原Issue/会员包/一期/工程规范导出的预期和[完整基准矩阵](inputs/r1-matrix.md)，本轮核全diff后逐项确认其适用；变化及重新验收见[matrix.md](matrix.md)。没有用作者13组PASS代替独立结果。

## 首轮三项关闭证据

| 项 | 修正及独立反例/正例 | 本轮结论 |
|---|---|---|
| F1 旧草稿恢复 | `draftEpoch/retiredDrafts`按资格退役保全；模拟撤权再ready、原权责入口撤回再授予两种路径，旧summary/goal/scope/forbidden/criteria标记均不回表单或预览。同资格取消/Escape仍保稿并还焦 | CLOSED；设计PASS |
| F2 重复取消 | work级`autoCancelAttempted/cancelBody`保留原尝试与字节；UNKNOWN/failed/sent分别遭重复撤回及expired/unknown事件后状态/控制体不变；UNKNOWN拉取仍未知且不可重试。确定失败只有显式重试才推进，原确定性控制字节相同 | CLOSED；设计PASS |
| F3 冻结后发布UNKNOWN | 未核锚点时只审原operation并保留未知、不生成cancel；核到原发布回执后才出现原固定cancel。offline时不能核定，恢复原连接后须显式拉取再核；全程无冻结正文/交付核验或历史读回，后续ACK与进程UNKNOWN分开 | CLOSED；设计PASS |

证据：[原12组复验](logs/browser-review.json)、[补9组边界](logs/boundary-review.json)及[scripts/boundaries.mjs](scripts/boundaries.mjs)。`spec §5`/AC07/AC10/guide同步说明旧稿退役、重复事件不重发、发布UNKNOWN先核原锚点，不改变原owner/account/repo/bytes有限cancel门禁。

## 整体设计与界面复验

独立有效结果 **21组PASS、30布局PASS、0页面错误、0外呼请求**。Node v25.9.0，真实headless Chromium，临时loopback、纯合成数据。重新核了完整Node原renderer与浏览器preview/frozen全字节、Unicode/hash、必填和非法机器段、内部完成、资格拒绝、可见性漂移、手动拉取、review/supplement固定写且reason不出站、旧work/已读结果退役不复活及失败恢复。

三宽亮暗task/policy/history/compare/抽屉均重新实际导航/渲染。原与本轮独立生成的12张初始task/drawer图逐字节相同，因此沿用首轮已实看布局结论；本轮另实际查看旧稿退役、UNKNOWN保留、冻结锚点取消、offline恢复、报告/草稿页签及390暗抽屉/完整正文收尾授权原图。见[视觉连续性](inputs/visual-continuity.json)。没有把DOM文字断言当唯一视觉证据。

四原则及未变安全边界继续成立：Host治理权威/绑定/字节/资源，原Agent自主方法与专业核验；同ResourceGrantStore独立外派operation不暗授读权/改变建设owner旧豁免；单一Host绑定含#167 repositoryFact(s)；Pi/Interface v3原owner/profile与生命周期复用；普通内读无额外审批、外派每单一次确认。历史再准入和原Pi timestamp/history屏障都仍是明确实施要求。CE02/03/04的因果层级及零摘录自由文本残余风险仍诚实。

一次额外观测脚本试图给esbuild导出对象的只读getter赋值来统计control renderer调用，赋值未生效，产生7个无效计数断言FAIL。已保留首试脚本/原日志并明确归类为观测器错误，未当产品RED；修正为实际UI状态/控制字节与源码门闩核对后9组通过。**未声称测得真实传输次数或真实GitHub幂等**。详情见[commands.md](commands.md)。

## M1 · Minor：两份重复stdout未进固定提交

工作树归档85对象（84个manifest条目+manifest本身）均可读且hash正确，但固定HEAD仅跟踪83对象；`logs/browser-run.log`、`logs/supplement-run.log`被忽略规则留在本地。它们是有效JSON结论的重复stdout，关键原JSON、脚本、截图、首轮FAIL报告均已入提交，因此不阻断本包的设计确认PASS；应在下一份纯归档/进度提交中强制纳入原字节，避免manifest链接在远端缺件。见[Git树核对](inputs/archive-git-tree-check.json)。本轮不把“本地可读”写成“远端已完整保全”。

## 适用限度与下一阶段

产品AC01–AC14均 **P-NOT_RUN**：真实Store/Host/SDK权限转换、旧高权任务迁移、并发/分页/重启、实际UI与PR前真实截图、真实GitHub/模型/macOS/设备、PR head CI/main push CI仍由独立实施单分别验收。CE04完整真实撤权后续接仍UNKNOWN。当前设计PASS不改变上述事实，也不要求为设计结案提前实施产品。

用户具体确认仍待执行；#170保持Open、实施单仍草稿。作者接下来若仅归档本报告、更新P04进度及固定版本索引，应单独核定这些元数据与受验候选的对应及无运行影响；产品/设计行为变化不得自动沿用本PASS。

独立输出仅在本目录，无候选写入、commit、GitHub写入或真实业务动作。完成后停写，供父PM原样保全。
