# v0.5 独立准备文本复核 · 最终报告

2026-11-29 · 非作者复核者`issue155_v04_spec_review`，未参与v0.5确认包任何文件编写或修改。

**最终结论：准备文本与受影响Demo静态一致性复核通过；未发现尚需阻断用户确认的规格问题。** 此结论不表示云端已安装/可用、真实CAS/证明已通过、产品/浏览器已验收。三件仍待用户确认，本轮未写Issue、未推送、未实施产品、未安装workflow或改权限、未调用真实账号/模型/业务服务。

原始NEEDS_REVISION及首轮问题保存在[round1-report.md](round1-report.md)和[round1-input-manifest.json](round1-input-manifest.json)；第二轮原型缺口保存在[round2-static-findings.md](round2-static-findings.md)。原独立预期[expected-matrix.md](expected-matrix.md)不回改；最终全矩阵见[final-matrix.md](final-matrix.md)。

## 身份与核对范围

HEAD `7dbfee3fd09915c9209aef3a720ac53ecee0f0ef`不包含新增v0.5草案，不能代表输入；实际摘要如下，完整身份与官方来源见[final-input-manifest.json](final-input-manifest.json)。

| 输入 | SHA-256 |
| --- | --- |
| spec.md | `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c` |
| tasks.md | `584cc3075a7434c6216ad68f2896dbd9ea478157b25e56d6bb6dfda83af5e43e` |
| demo-guide.md | `0c66e3361289f38d1b59e27c0bd597e821d1eb213e6a4254c3d70b1c2700585f` |
| cloud-receiver-research.md | `0997440027b1f7caa0eaf10e68d76a07e752560bce1a47e1be16a1f30afb760f` |
| ui-demo.html | `f8e10296d1855ab479229085f0d38561daa761d4b3c87212831f6cfee177fb4d` |

已完整读spec/tasks/research/guide，从新用户决定及工程规则导出预期，再核受影响Demo静态结构/状态调用；修正后重读相关条款和清单对应。官方公开文档由本复核独立查读。未使用浏览器/启动产品或运行原型脚本，也未浏览原图/DOM证据；他路独立UI准备结果应按其实际版本引用，不转写为本人视觉PASS。唯一写入为本指定隔离报告目录。

## 发现、修正与最终对应

| 记录 | 首次缺口 | 当前合同/静态修正 | 最终结论 |
| --- | --- | --- | --- |
| F01 P1 | deliver清空占用后，同revision可能重领 | §6.2 claim明确仅待领取/明确核准可重派；已交付待核等不能因claim空而重领；Demo claimAndDeliver只允许waiting | 文本/静态关闭；真实CAS与跨离线反例待E12 |
| F02 P1 | 编辑正文换requestId可借原comment.user授新资格 | §6.2新资格/控制/交付必须新评论，编辑只留痕/冲突，明确原作者不证明编辑者 | 文本关闭；GitHub编辑/补扫攻击负例待工程 |
| F03 P2 | 取消本地处理与云端资格终止生效点不清 | §8先停本地，云端CAS接取消才终止外部资格；§6.4本地未拉取确认只待核；Demo paused/controlPending分开 | 文本/静态关闭 |
| F04 | 机器段仍旧v1 | Demo issuePreview现为optracall-work/v2，与spec一致 | 静态关闭 |
| F05 | 排队未置claim-pending，恢复分支不可达 | workflow-delay现置claim-pending，resume-cloud恢复waiting再裁定claimed；本地仍须拉取才看新状态 | 静态关闭；浏览器另验 |
| S01 | 按时接受时间口径不清 | §6.3以可信acceptedAt最终状态提交时刻为准，createdAt另记；Actions队列跨期限不冒称及时接受，本地晚取不重新判迟到 | 文本关闭 |
| S02 | AB13/E07跨期重核短句沿旧本地口径 | 明确云端最终接受跨期重核，本地晚取仅核当前读权/字节 | 文本关闭 |
| S03 | 安装/就绪与默认读取须分开 | 一次维护者显式安装/验证，未就绪阻外派；默认启动/页面/网络恢复零状态读取；syncWork静态仅pull按钮调用，恢复/渲染不调用 | 设计/静态成立；产品零网络读取反例待工程 |

## 核心合同与四原则

- 云端台账唯一管理work/revision/claim/epoch/lease；本地是带commit/seq/时间的拉取投影，不在本机裁定另一份领取。先持久后回执、丢ACK核原提交、排队/溢出补扫、受信版本/写者/历史证明、缺证待核均有明确要求。
- 本机离线后，已配置GitHub云端可领取、确认后开工、登记交付。claim和start分开；云端收件、GitHub实际文件、本地字节、原Agent实际读取和专业判断分开。云端不会代专业核验，不持Pi/native或原资产库读权。
- 单次手动拉取有界、可取消、固定不可变快照、落元数据后水位、失败保旧、迟到响应隔离和去重；不暗中dispatch、补扫、控制云端或持续轮询。显式控制后不偷偷自动读取确认。
- 按时云端接受晚本地拉取继续保留事实；读取/核验核当前Task资格，不复活已过期外派。原Agent实际读内容后接受/补充/拒绝，经原工具保存；Case/目标/正式资产不随外部自报自动改。
- 内部MCP无外派claim/grant/GitHub或云端安装前提；原资产/Skill/本地其他合法目标权限保持。读取和确切外发正文分开，零摘录可行，超范围披露补必要决定。第三方仍无MCP；WB和远端资产服务延期。

| 原则 | 准备结论及实际待验 |
| --- | --- |
| Host管环境 | 云端短任务仅管理事件/结构/资格/状态，Host本地提供权限/读取/保存。真实实现不得把接受/方法/补算放云端或Host |
| Agent自主 | 原Agent按需查读/方法/核验/补充/保存，无固定工具顺序/先查MCP/先建库/全读门槛 |
| 优先复用Pi | 本地原统一会话/owner/native/原Skill加载执行；云端不是Agent或第二Runtime。公开MCP缺口最小切片待E01，固定官方原包版本不变 |
| 减少人操作 | 当前工作默认与一次范围授权；首次维护接入是必要环境准备。手动拉取来自当前用户明确选择，系统不让用户搬运回执/填技术身份/逐条审批普通读取 |

## 官方能力与仍待证明事项

独立查读[GitHub并发文档](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)、[Git ref更新](https://docs.github.com/en/rest/git/refs#update-a-reference)、[issue_comment](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#issue_comment)、[令牌/触发](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)及[分支保护](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)。研究没有把API存在写成目标仓库已就绪。并发队列不是持久CAS，非force快进API也不是任意业务CAS；单父旧tip更新加写者保护仍是需实测方案。GITHUB_TOKEN事件不递归触发的限制、PR评论排除、实际计划/权限/旁路保护和来源触发探针都已列入要求。

本复核不证明仅靠bot名/commit作者/contents权限即可把状态绑定某个受审workflow；规格已要求可信运行/事件/历史证明并在E12实测，缺证不标就绪。实际证明机制、无force/merge旁路、并发/队列丢事件/丢ACK恢复、离线本地端到端和用户仓库真实配置均NOT_RUN。一次性安装的实际目标权限和额度不能从设计确认推定已取得。

UI三宽亮暗、键盘/焦点/Case返回、整套场景实际操作由非作者UI准备另核。产品实际MCP/Store/GitHub连接、原native模型核验、持久字节、权限负例/兼容、完整Check/CI、真实产品截图确认、PR/合并/设备采用均未在此执行。完整候选仍须后续AB01–21及四原则实际证据复核；准备通过不能替代工程验收。

## 冻结前最后增量的静态对应

最终Demo冻结摘要`f8e10296d1855ab479229085f0d38561daa761d4b3c87212831f6cfee177fb4d`，guide为`0c66e3361289f38d1b59e27c0bd597e821d1eb213e6a4254c3d70b1c2700585f`。对晚于前次静态查读的增量重新读源码/指南：

- 顶部模拟拉取失败/恢复只改故障变量，不重置既有工作/快照，不调用syncWork；恢复仍需pull按钮，指南第8条对齐。
- 补充演示只在云端revision>1且waiting时走云端claim；不在本地增版。控制pending与lastControl.requestId匹配后才清除，不因无关新云端事件冒称确认。
- Issue预览明确云端可信确认后开工，机器段v2；about明确本地手动拉取；Task卡显示上次拉取且非实时，项目列称已保存记录。
- delivery固定独立acceptedAt和本地preservedAt，正文页面分别展示；同deliveryId且相同文件内容已有保全时沿用原preservedAt。云端和本地日志按各自记录的原事件时间合并，不把拉取时间当云端业务时间。

这些是合同已要求的原型状态与时间展示落实，未增加新产品权限、模型/服务入口或普通审批。本文仍仅静态核对，未复演浏览器、不证明真实云端时钟/CAS/字节/日志持久化。最终逐条矩阵增加对应行，旧缺口原文不改。

到此停止，只交回报告。
