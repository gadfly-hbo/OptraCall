# Issue #155 · 任务市场一期 · PM 首次审核：不通过，退回一次

2026-11-29 · PM Agent：Codex。按用户最新决定，本Issue名称统一为“任务市场一期”，只对应一期开发；本会话继续跟进“任务市场”后续开发。当前一期沿已确认的外派、资产依据调用、交回及原任务核验范围，运营闭环留在OptraCall。名称更新不改冻结行为/验收范围；原目录名和历史确认件保留追溯。

## 固定输入与结论

- 候选：`be15a589b8e099d3073bca3ae88094b22ceed135`，远端分支 `work/qoder/issue-155-agent-brain-external-collaboration`；审查过程中没有修改候选源码、测试或设计。
- 最新main：`418a8f8a2d6c627cd1984a4e87924b1349228bb2`，已包含在候选中。
- 用户确认的spec、任务清单、Demo：提交 `2f6013fd759ebac5b37999c82817e3461a245107`。三份SHA256实测仍为56522ef4…9375、fe12198a…d9bd、9a5626d5…fcb4，完整身份见[记录](evidence/pm-review-1/pm/identity.json)。
- 领取方交回回执：[7250161704](https://github.com/gadfly-hbo/OptraCall/issues/155#issuecomment-7250161704)。领取方自己的首审/二审是作者侧预检，不替代本次PM首审，也不提前触发PM二审接手规则。

**结论：FAIL，不能按E01–E07完成验收。** 未接通的核心链、可复现的权限/状态缺陷及冻结交互差异均在原范围内，需要返工。真实GitHub/WorkBuddy账号、公网与设备采用仍可保留E08未执行，但不能把产品没有装配服务、Agent工具和事件链归为E08。

非作者分别独立检查了[运行时](evidence/pm-review-1/runtime/report.md)、[权限与状态](evidence/pm-review-1/security/report.md)、[真实UI](evidence/pm-review-1/ui/report.md)，运行时与权限复核先读基准导出预期；UI复核先读spec/tasks、接触部分Task接线后才完成Demo浏览器阅读及预期固化，顺序偏差保留，不能写成完整流程合规。独立实跑反例仍可定位缺陷，不宣称UI验收通过。PM已阅读报告/实际代码、检查原始复现结果，并实际查看同视口Demo与真实产品截图，未把作者PASS扩大为闭环通过。

## 必须处理的返工项

| ID/优先级 | 证据与影响 | 修正及完成条件 |
| --- | --- | --- |
| R01 / P1 核心产品装配缺失 | `server.ts:2178–2260,3297–3306`仅装部分dispatch/resume；受保护MCP恒未挂载，原资产reader、通用工作服务、Inbox定时收件、实时交付通知和Agent核验port没有生产装配。实际原Pi工具目录没有外派/核验工具。已保全交付在运行中或显式恢复后不续接；重启才同native续接一次，但reviews仍0、收据停accepted。见[runtime复现](evidence/pm-review-1/runtime/product-chain.json)。 | 连接实际Host启动/关闭/恢复、原资产Store与资格、原Task Agent发布/查交付/接受/需补充/拒绝/修订及保存工具。结果到达和busy→idle/恢复均能仅一次同owner续接、准确settled，UNKNOWN只读核定与清理有实际入口。从产品Host/Pi/标准MCP客户端及合成GitHub供应商跑通核心闭环；不能直接播种成功台账、fake reader或测试直接recordReview代替。覆盖AB03–13/17/18、E02–04/E07。 |
| R02 / P1 授权后不推进、资产恒空、可选执行方式无接线 | 真实UI确认只发authorize POST，状态停authorized/publications=[]，无发布入口；`App.tsx:1328`固定assets=[]；Drawer的mode固定github/onChange空，App未传ready，grant也不记录模式。见[UI复现](evidence/pm-review-1/ui/authorize-checks.json)。 | 按一次必要授权驱动原Agent在范围内推进；从原项目合格目录取得准确资产及企业/允许执行者，保留缩小权限；验证后可选WB的模式/资源/执行者快照与调用保持一致，未验证仍禁用且不阻断GitHub。不要要求用户抄工单/填写机器身份来补装配。覆盖AB02/03/16、E01/03/05/06。 |
| R03 / P1 跨owner取消 | `server.ts:4000–4003`验证URL任务后直接按workId取消，`external-dispatch.ts:262–269`无owner核对。真实HTTP从Task B取消Task A的work返回200且A被取消。 | 在业务port及HTTP入口绑定准确project/task/work，错owner明确拒绝，且原grant/claim/work/停止请求均不变；补两个独立Task的实际HTTP反例。覆盖AB14/17。 |
| S01 / P2 过期领取仍作当前交付 | `work-tools.ts:185–191`、store `:801–812`未核leaseDeadline/grant窗口；15min租约到16min调用deliver，得到late=false/pending。 | 原子校验当前租约/授权/epoch/revision；到期只拒绝或明确隔离迟到证据，不冒当前交付。覆盖AB06/11/14。 |
| S02 / P1 异步保存跨租约到期仍preserved | store `:995–1005`与delivery `:413–423`落账未重核leaseDeadline。真实异步读取过程中推进业务时钟后，保存字节仍标preserved/late=false。 | 保存后提交前重核完整资格，过期不得标完整，不删除旧成果；补跨I/O到期和撤回/换epoch反例。覆盖AB06/11/14。 |
| S03 / P1 幂等键跨Task泄漏收据 | store `:806–809,959–963,990–993`及delivery `:339–342`按全局key/hash返回旧交付。互不共享执行者的A/B任务同key/manifest，B取得A的workId/deliveryId及facts.done合成私有正文。 | 幂等身份包含授权主体和工作/版本等准确上下文，重复回读前仍核访问资格；跨Task或同key不同事实返回明确冲突，绝不交出别的任务facts/storage/links。覆盖AB07/11。 |
| S04 / P2 已验收工作可再次领取 | `work-tools.ts:106–115`、store `:724–745`不核已接受review；A接受后释放，B可领取同work/revision新epoch。 | 已接受版本不能重新领取或重开资产资格；新修订按明确生命周期，旧交付/核验保留。覆盖AB06/14。 |
| S05 / P2 取消释放历史额度且忽略UNKNOWN | dispatch `:203–214`额度过滤cancelled；旧publication=UNKNOWN且stop=unsupported后，同一时刻/Task/目标仍可authorize新work。此复现仅证明新显式authorize被接受，未声称第二次真实外部派发。 | 取消不抹占用，旧在途未知未核不得为相同工作重新委派；按已用额度和明确增权依据核对，submitted/UNKNOWN不得用取消腾额。覆盖AB04/14及§3资源合同。 |
| S06 / P1 过期grant仍发新外部写入 | publisher `:90–129`和store `:680–695`无有效期门禁；grant到期后1小时新issue-comment仍调用供应商transport并记succeeded。 | 新写入前核当前有效授权/原owner及精确目标；异步窗口、取消与改绑同样重核；旧终态只读回看不等于可发新操作。覆盖AB05/14。 |
| U01 / P2 modal键盘可操作背景 | Drawer打开后焦点仍在背景外派按钮，Tab到背景报告入口；aria-modal没有初始焦点/圈定/背景inert。见UI focusOnOpen/focusAfterTab。 | 授权及快照抽屉焦点进入、圈定、Escape/关闭恢复，窄屏底部操作可达；按冻结键盘要求实测。覆盖AB16/E06。 |
| U02 / P2 冻结骨架/导航差异 | 冻结侧栏180px，实际252px；Task顶级标题/归属横条/四入口变为主列内标题/三tabs/卡片草稿入口；1024四步卡狭窄换行。不是合成内容差异。见[视口证据](evidence/pm-review-1/ui/viewport-checks.json)与[UI报告](evidence/pm-review-1/ui/report.md)。 | 对齐冻结Demo同视口布局/导航/状态，或先把确需变更的具体差异交PM组织用户决定；不得事后改Demo迁就实现，也不得继续称完全同构。覆盖AB16/E06。 |

安全六项的脚本、真实结果和认证边界说明见[独立报告](evidence/pm-review-1/security/report.md)。其Node25复现使用真实业务工具注册回调与有效合成principal上下文，推进的是业务租约/grant时钟，不冒充真实token/TLS验证。所有合成信息仅用于本地回归，无真实外部调用。

## 逐项覆盖与验证边界

| 冻结基准 | 本轮证据/结论 |
| --- | --- |
| spec§1–3/AB01–03/E01–03 | 六用途内部选择/草稿保全子项通过；真实授权后核心不推进、资产恒空和模式门槛正例不通，整体不通过。 |
| §4–6/AB04–06/E02/E05 | 发布幂等等模块已有局部测试；生产Agent/Inbox链缺失，S04/S05/S06反例成立；完整通过未证明。可选WB实号不跑仍可接受，但工程选择和接线不能缺失。 |
| §7/AB07–10/E03 | 有OAuth/MCP模块及资产交集代码，标准客户端生产装配/原资产reader缺失、S03跨Task收据泄漏，不通过；未将静态核对写成全套协议PASS。 |
| §8–9/AB11–15/E04 | 文件保全和重启同native续接局部成立；S01/S02/S03、R03及原Agent核验/实时续接缺口阻断；Case/目标权威和全部历史兼容未穷尽，保留待验证。 |
| §10/AB16/E06/冻结Demo页面状态 | 已实看Demo与真实Task/授权/工作/资产/交付/设置、三视口亮暗/草稿和错误恢复，见UI矩阵；内部按钮、无横溢出、只读快照等子项成立。正常路径、modal、骨架未通过，真实Case完整返回/全部迟到异常状态待验证。 |
| §11–12/AB17–18/E07 | 三基准固定、原owner部分字段/同native/不冒用户原话成立；核心Host/Pi闭环未实现，E07不通过。构建与边界检查不能替代它。 |
| P01–P05/E08/后续门禁 | 设计确认与历史证据保留；本轮不是重开设计。E08真实账号/公网/设备/专业采用未跑。真实产品截图用户确认、PR、CI、合并与关单均未到完成阶段。 |

完整分域矩阵：[runtime/matrix](evidence/pm-review-1/runtime/matrix.md)、[security/coverage](evidence/pm-review-1/security/coverage.csv)、[UI逐项矩阵](evidence/pm-review-1/ui/report.md)。未通过或未跑项不借作者日志补成PASS。

- Node25.9.0（与CI一致）、原锁npm ci；`check:agent-sessions`和`npm run build`通过，build标记be15a58。源码和锁文件无变化，官方包逐文件归档检查未另跑。
- 全库`npm test`已启动；在首审阻断确认后由PM中止，记录为**未完成，不是全量PASS**。原始输出及[中止说明](evidence/pm-review-1/pm/full-test-status.json)保留。后续修复候选仍须完整适用检查。最初Node24/依赖缺失的边界检查失败单独保留，不算产品失败。
- runtime的62项域测试为Node24局部证据，不作Node25完整门禁；真实Host/Pi与安全六反例均在Node25再现。UI隔离build取真实源码/构建身份，未注入样式、未拿静态Demo冒产品。
- PM实际查看了冻结1440Task、真实1440Task关闭文件栏、真实授权后work截图；UI复核者还查看三视口亮暗及抽屉/恢复截图。这里用于首审定位，未向用户申请产品截图通过或授予开PR。

## 处理与返工交接

本次为**PM首次审核，第1次退回**。释放原首次领取；返工责任方为原领取方Qoder，可按工程规范从`be15a589b8e099d3073bca3ae88094b22ceed135`二次领取续修，回执实际分支/基线/写入归属；若沿原分支先安全释放原工作树占用，不丢WIP，也不从新main另起重做。PM没有在本轮接修或抢占产品分支。

一次性修正以上范围内问题，补能检出这些反例的永久回归、原Task真实闭环及完整冻结UI矩阵，推送新的完整候选并停止写入后交回。E01–E07按真实结果逐项更新，缺项保持未完成；保留作者预检原FAIL/PASS和本次反例。二次交回是PM二审终审，其后问题由PM接收候选直接修复，不安排第三次领取。

本报告仅审查记录；未创建PR、合并main、调用真实账号/业务Provider、访问设备或切换服务。证据清单见[manifest](evidence/pm-review-1/manifest.json)，原始临时数据仍保留在隔离根，脚本/JSON/日志/所需原图已持久复制至本目录。
