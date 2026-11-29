# v0.5 独立准备复核 · 首次文本发现

2026-11-29 · 非作者复核。首次结论：**NEEDS_REVISION（文本准备，不是产品验收）**。本记录保留初读结果，修正后另出结论，不改写首次发现。

## 输入、范围与当前决定

已完整读取v0.5 spec/tasks/cloud-receiver-research，按此前已读AGENTS/工程规范第2/3/4/6节核对。独立打开并阅读GitHub官方的issue_comment、Actions并发/queue、Git ref非force更新、GITHUB_TOKEN及触发限制、保护分支和workflow permissions。只读访问公共文档，不访问真实账号或操作服务。输入身份见round1-input-manifest.json。

当前决定采用云端GitHub接单/持久权威，OptraCall离线可获有效领取并开工；本地只有用户一键手动拉取，取消默认轮询。v0.4原样保留，其旧轮询及领取裁定合同不继承。本地MCP仍只供内部，第三方无MCP，WB自动触发和独立远端资产服务延期。

本轮不改三件/产品/Git，不写Issue，不推送，不运行或安装workflow/账号/模型/服务。Demo尚在作者修改，未对当前旧稿作最终结论。唯一写入本隔离报告目录。

## 必须补清的规格问题

### F01 · P1 · 已交付等待本地核验不能重新满足claim

§6.2 deliver写“结束执行占用并等待本地核验”，claim仅写有效work/revision/grant且“无有效占用”。本地可离线数小时，交付清空claim后仍在grant内；另一个允许账户可能在同revision再次领走同一工作。持久CAS只保证一瞬间单claim，不能阻止这一合法状态路径造成重复执行。

应明确claim准入是云端“待领取”或经过明确安全再派决定的状态，而不是active claim为空；已领取待开工、执行中、已交付待核验、专业决定/取消控制待核等均不可因占用结束而新领。同work补充由授权控制产生新revision；释放/超时不自动重派。AB09/E12加入“交付后本地离线未拉取，同revision第二claim拒绝”的负例。无需让云端做专业判断。

### F02 · P1 · 编辑后的原作者字段不能证明新增协议动作

§6.2从API envelope取主体，创建/编辑/删除留commentId/updatedAt/bodyHash，并仅声明同键不同内容冲突。但补扫API取得已编辑评论时，评论原作者字段不能证明当前变化由原作者提出；若编辑改requestId/action，单纯同键冲突也不覆盖。

可采用最小、可复核策略：改变协议内容的编辑仅留痕/冲突，新增领取、续租、控制或交付使用新的评论；或者先取得并持久保存可信编辑者/事件证明，才允许按新事件处理。不得仅凭当前正文+原comment.user为新内容授予资格；编辑也不能追溯替换已确认领取。将编辑变requestId/改动作为负例。此规则可不增加普通用户操作，针对机器协议事实的不可变性。

### F03 · P2 · 取消本地处理与云端资格终止须采用一致生效点

§6.4已写显式出站控制为“请求已提交/待云端确认”，只有拉取可信确认后更新云端投影。§8仍写“取消外派结束后续有效外派资格并发取消通知”，容易被实施成按钮一按即本地宣布云端已取消。

应明确：本地立即停本轮处理/后续自动核验；云端资格以可信控制请求持久CAS生效为准，用户未拉取确认时本地只显示待确认。请求排队/失败/UNKNOWN期间不得声称云端已停或自动重派。已发生/同时到达动作按云端权威顺序记账。

## 建议

- S01：明确“按时提交”的权威时间口径。GitHub收到评论时间、Actions实际处理落账时间、本地几小时后读取时间应区分；Actions排队可能跨lease期限。不能一边宣称评论及时就有效，一边要求落账当前lease有效。可选最小保守口径，但需向执行者说明，且本地晚拉取不得重新按现在过期判迟到。
- S02：AB13/E07“保存跨期最终原子重核”明确指云端接受落账；本地保全按当前Task读取权限/真实字节，不重新构造现在的claim提交，避免旧文案导致回归。
- S03：云端就绪探针、安装验证、显式发布/控制和本地“拉取”应划清操作边界。默认打开页面/恢复网络不能借就绪检查产生隐藏状态读取；拉取不能暗中dispatch或帮云端补扫。现文字主要已覆盖，UI需保持同样约束。

## 官方资料独立核对与导出预期

| 官方来源 | 独立核到的限制 | 导出预期/评价 |
| --- | --- | --- |
| [Actions并发](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) | 默认pending会替换；queue:max最多100待运行，按进入等待先后且不保证dispatch/评论顺序 | 不能把concurrency当持久CAS或原输入顺序。需扫描未处理输入/幂等/溢出恢复；研究已正确列为待实测 |
| [Git references](https://docs.github.com/en/rest/git/refs#update-a-reference) | force=false只保证快进，冲突/验证失败可返回 | 基于同旧tip单父提交的排他更新是方案推论，并非API自带任意业务CAS。必须验证受保护写者、无force/无merge旁路、丢ACK核定；研究以候选/NOT_RUN描述准确 |
| [issue_comment](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#issue_comment) | 创建/编辑/删除可触发，workflow在默认分支；PR评论也属于事件 | 排除PR，固定受审处理器，处理正文为数据，恢复与编辑身份需补F02 |
| [触发工作流](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow) | GITHUB_TOKEN生成的多数事件不递归触发；workflow/repository dispatch是例外 | 不能靠机器人回执触发后续事务；来源触发探针重要。可显式维护补扫，本地拉取只读不偷偷dispatch；研究已区分 |
| [GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)和[权限](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions) | 每job令牌、权限限仓库，可按workflow/job缩小 | 有contents写权不等于只写数据ref的底层安全能力，写路径还靠受审代码/保护；不能仅凭bot名称或commit作者证明可信workflow |
| [保护分支](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) | 保护可禁force/delete，计划和仓库类型有条件，管理员/旁路是否受限需配置 | 一次安装需核实际保护/可信证明可行；不支持时不标就绪。不能将公开文档支持泛化为目标仓库已安装/可用 |

研究对官方能力与未证明项总体分得清；未把公开API存在当成云端CAS/证明已通过。可信运行到状态提交的具体证明、版本保护、同名机器人或其他workflow伪造的拒绝，仍必须E12实跑；本复核没有替它证明可部署或已就绪。

## 已成立的方向与四原则

云端唯一台账、本地投影/单次不可变快照、本地晚拉取保留云端及时提交事实、拉取与专业核验分开、默认无状态轮询/无隐式dispatch、一次性维护者安装和权限/额度透明，均符合新方向。云端是Host事件处理器，不持Pi/native/资产读取权，不执行外部代码或作专业判断；方法、实际读交付和接受/补充/拒绝继续由原本地Agent自主执行。内部MCP无claim依赖、原Skill加载/执行复用Pi、普通读取无审批和当前默认也继续保留。

最终Demo/指南/逐条矩阵尚待冻结输入后核对。实际Actions/CAS/证明、离线端到端、网络零读取、原native及字节保全、产品视觉/真实采用均未运行。
