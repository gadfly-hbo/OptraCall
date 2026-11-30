# 任务市场一期 · PM 收尾状态

此文件按后续结果追加，不能替代冻结确认件或提前作为完成回执。当前仍无 PR、合并或设备更新。

## 身份与授权

- 原交回：`3459f7650e98cc1336132b857416e6746d050055`。原作者已停写，PM 独占修复分支 `codex/issue-155-v05-pm-fix`。
- 用户于 2026-11-30 授权 PM 复核、修复、独立复核、Git／CI／合并。实际产品截图的 PR 前确认按工程规范单独执行。
- 当前受验产品及测试：`bde3de6cdcf4da38476a91068ae42921dff7d6b3`；已整合并再 fetch 核对 `origin/main` 为 `7f87aa8c1454a36e811c3a62929ac14050507ee6`。最终交付前再次核对 main。
- 三件确认基准仍为 `7cc59ea57d16848667d3f743d37c743dfb5650d1`；spec／tasks／Demo SHA256 分别为 `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`／`c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`／`702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`。旧版、二审与冻结清单未改写。

## 产品结果与实现边界

原 Task 可继续在本机完成，或由原 Agent 提议、用户确认准确披露后，经原 GitHub 连接发 Issue。云端接单器保存领取／开工／续租／交付；本机只在用户显式操作时有界拉取。云端回执、本机字节保全、原 Agent 业务接受和停止请求的云端确认分别记录。

本地资产 MCP 由正常 Host／原 Task 生命周期管理，复用原 Store、准确版本、Skill 原包与官方 Pi 公共客户端；第三方仍只接收已确认的任务说明、摘录和文件。WorkBuddy 自动触发、第三方远端资产 MCP、其它渠道完整外派均延期，不作为已启用能力。配置缺失、不能证明、UNKNOWN、未拉取和失败不会显示为已就绪／已验收。

真实 GitHub App 安装、仓库保护／ref／密钥配置、真实账号／模型／业务数据、macOS 专属保护和设备服务更新均未执行。一次性安装方法见 [receiver-installation](receiver-installation.md)。本地工程路径使用隔离合成 Provider、GitHub 上游及真实 Host／官方 SDK；不能据此声称真实平台已部署或专业结果质量已经验收。

## AB 与工程任务映射

下表引用独立证据原包中的精细矩阵；“工程子范围已验”有其明确限制，不等于最终整项 PASS。

| AB | 工程项 | 当前实际结果／限制 | 主要证据 |
| --- | --- | --- | --- |
| 01 | E03/E09 | 原内部选项、无外配正常 Task／原 native 与成果已验；六用途及最终 UI 由新矩阵核定 | runtime/matrix-9404.csv；新 UI 待回 |
| 02 | E01 | 正常 runHost→原 Task→标准本地 MCP→准确原资产→原报告已验 | runtime/9404/runhost-typed-facts.json；runtime-graph-rollback-81a478 |
| 03 | E02 | 语义／方法／企业／Studio／准确 Skill 与同包参考正反例已验；实际图 Host 补验完成；人读弹窗在最终 UI 重核 | runtime/matrix-9404.csv；runtime-graph-rollback-81a478；UI 待回 |
| 04 | E01/E02 | 原 owner/profile/current-run、撤回／取消／分页／图隔离已验；受管 macOS 正向路径本机不适用 | runtime/matrix-9404.csv；runtime-graph-rollback-81a478 |
| 05 | E01 | 本地桥失败、Skill HTTP typed 错误与恢复已验，不强制资产调用顺序 | runtime/REPORT-9404.md |
| 06 | E03/E09 | 原 Pi 提案只存 native 不授权；实际授权字段与企业合理选择已有工程证据；最终 UI 等复核 | runtime；ui-history；UI 待回 |
| 07 | E03 | 用户确认披露与内读资格分离；私有 reason 不进入控制评论，新增披露不能越过确认 | runtime/matrix-9404.csv；receiver-81a478 |
| 08 | E04/E05 | 原 connector 官方参数／原账户；唯一发布与 UNKNOWN 只读核定、无盲重发已验 | receiver-81a478/matrix.csv |
| 09 | E04/E12 | 正常 Host／原 connector／实际 receiver 与 bare Git CAS 合成完整链及并发／身份负例已验；真实平台安装未执行 | receiver-81a478/matrix.csv |
| 10 | E05 | 默认零轮询、显式有界 pull、取消／晚拉取／去重／旧快照及错误路径已验；最终页面时间／状态另核 | receiver-81a478；UI 待回 |
| 11 | E06 | 原连接固定提交与真实字节校验／本机保全，错 hash／仅链接／缺件不伪造成功 | runtime；receiver-81a478；receiver-9b4f719 |
| 12 | E06 | 原 Agent 真读分块正文／文件独有内容后保存原报告；大 metadata 可续读，不猜私有路径、不执行外部代码 | runtime/9404/runhost-typed-facts.json；receiver-81a478 |
| 13 | E07/E12 | 内容／修订／claim／epoch 幂等、CAS 后证明门闩与共享历史、跨主体负例已验 | receiver-81a478/matrix.csv |
| 14 | E08 | 原 Pi 接受／补充／不接受、同 Issue 修订及原业务权威分离已验；核验完成后当前交付页刷新另在 UI 核 | runtime；receiver-81a478；UI 待回 |
| 15 | E05/E08 | 原 owner/native 自动许可 true／false、busy／暂停／停止／重启／UNKNOWN 等工程范围已验；目标/fork 资格沿原限定证据，不自造禁止合法 fork | runtime/matrix-9404.csv；receiver-81a478 |
| 16 | E07 | 云端终态撤销旧 claim、本地已确认终态允许新内部选择／新授权，旧额度／迟到保留已验 | receiver-81a478/matrix.csv |
| 17 | E02/E07/E08 | 旧格式／native／UNKNOWN 不迁移重派；旧 main 隔离副本只读兼容已验。无 SQLite 夹具，数据库回退未证明 | runtime-graph-rollback-81a478/REPORT-81a478.md |
| 18 | E09 | 旧 UI 171 条及所有 FAIL 保留；最终弹窗、310px 栏／17px gap、三宽亮暗、焦点／取消等正由新候选实际浏览器复核 | ui-history；UI 待回 |
| 19 | E01/E02/E09/E10 | 四原则与 IN01–07 有限定独立结论；官方 Pi1.4.0／MCP1.32.2 原安装1279／701文件精确匹配，Semantica0.7.0官方491文件匹配，无版本升级或 SDK 方法覆写 | runtime；runtime-graph-rollback-81a478；PM checks；最终 delta 待回 |
| 20 | E01/E04/E06/E12 | 本地资产完整链已验；云端 receiver→手动 pull→原 Pi 真读／核验交付已验，另有保全交付→同 native 原报告切片。这是相邻组合证据，尚未证明同次 receiver 交付贯通最终报告，正在补验；不等于真实平台、真实模型或设备采用 | runtime-graph-rollback-81a478；receiver-81a478 |
| 21 | E10/E11 | 最终独立矩阵、完整检查、截图展示及用户确认、PR head／main push Check 与合并尚待完成；不能创建 PR 或结案 | 本页及各后续回执 |

表中路径均位于 [evidence/pm-review](evidence/pm-review/README.md)。最终 UI 原件收到后另记录固定身份和有效范围；不得用新表覆盖旧原报告或修改冻结勾选状态。

## 四原则与统一会话检查

| 要求 | 已核实际边界 | 最终状态 |
| --- | --- | --- |
| Host 管环境 | 原 owner／权限／hash／会话资源治理与可信回执；业务接受由原 Agent 决定，不以哈希或测试数量代判 | 运行时／receiver 限定通过；最终 delta 待回 |
| Agent 自主执行 | 可内部完成、可提议外派、可按需零／多次查资产；未把工程清单变成固定推理顺序；不强制先建资产 | 同上；UI 操作入口最终重核 |
| 复用 Pi | 原 project-tasks、原 native、统一 Interface3、官方公开 MCP 客户端薄桥；无第二 Runtime、原型／实例覆写或依赖改写 | 官方材料及限定复核通过；完整 Check 待完成 |
| 减少人的操作 | Host 管理本地 MCP；云端离线可接单；用户一键拉取，不常驻轮询；提案可编辑，原终态接回内部；阅读弹窗关闭返回原入口 | 后端已验；最终键盘／弹窗路径待回 |
| IN01–07 | 原统一域／配置快照／owner与取消／权限／差异能力／共同协议／正常及异常验收；旧资源 live／closing 均不会提前 ready | runtime-e53ddef；最终 delta 与完整边界检查待完成 |

## 检查、失败与后续门禁

- 原3459完整检查：4238项＝4033通过／6失败／199跳过，exit1。窄 PATH 的五项更新夹具及 Linux 保护预期分别诊断修复；原 FAIL 保留。
- 81a478完整检查：4349项＝4146通过／4失败／199跳过，exit1。原断言／时限不变串行4项通过；负载因果未证明，不能改为全量 PASS。
- ef8b3fa完整检查：4352项＝4150通过／3失败／199跳过，exit1；含已记录的失败测试文件 worker 清理，不是普通完整成功。原源串行3项通过仍不覆盖该 FAIL。
- ef 的 CNR409是具体会话就绪缺陷，不能归为超时；1544部分修复仍残留 live-idle 窗口，独立 FAIL 已保存。e53 读原 live／scoped closing 后，独立实际 waiting→waiting→ready、原首次 POST202 和65通过／4平台跳过，限定该缺陷关闭。
- MC01测试的 provider cleanup 登记移至首次 await Host 之前；原10秒失败仍准确失败，但同一受控启动故障修后自然退出、不泄漏监听。故障探针成功证明清理，不冒充 MC01 PASS；正常 MC01 另跑通过。未改生产代码或原断言／时限。
- d53完整检查：第一道会话域门禁FAIL，后续test/build未执行。关闭回归完整块已原样移入已有公共域测试属主，原checker／白名单／CI不改，边界通过；69项65通过／4原平台跳过，类型及构建通过。
- **bde3de6 的完整 npm run check 正在专用物理依赖工作树执行**，最终结果未到；未提前记绿。最终 GitHub Check 必须分别针对实际 PR head 与合并后的 main push 核验。普通分支 push 不会触发该工作流。
- 依赖未改；已执行审计 high0／critical0／moderate2。真实账号／业务／macOS／设备、真实云安装与 SQLite 回退分别保留 NOT_RUN／NOT_PROVED，不用局部 PASS 代替。

实际产品截图须覆盖受影响页及关键失败／恢复状态，连同逐项矩阵实际展示，取得针对受验候选的明确确认后才开 PR。当前测试、独立复核及用户设计确认均不替代该门禁。已授权的分支提交／推送继续，合并授权不再重复征询。

### AB20 证据范围更正

receiver 非作者在最终文档核对指出：81完整原链到原 Pi 读取／补充／拒绝，未调用 write_report；9404 的同 native 读取／接受／write_report 切片此前直接用 Store seed 合法保全交付。两份不能无说明合称同次 receiver→最终报告贯通。已收窄上表 AB20，原6856272文档结论保留在 Git 历史，不将组合当单链。现独立补验同 deliveryId／hash／native 的真实 receiver→pull→读取→原报告；结果未到不判该组合要求通过。
