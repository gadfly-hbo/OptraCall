# Issue #170 首轮完整候选独立复核

结论：**REQUEST_CHANGES，设计阶段首审不通过**。建议 PM 按同一 Issue 首退 R1。以下四组问题影响方案决策及证据可信度；没有实施产品修复、修改原候选或写 GitHub。本报告不要求产品实现、PR、设备或真实账号权限。

## 身份、依据与范围

- 非作者复核者：Codex `/root/issue170_first_review`，独立聚焦上下文；未参与 `fd3ea1d017c2beaa8685345586838ebce1062460` 的任何文件创作。
- 固定源：`/workspace/OptraCall-170-review`，detached、开头与结尾均干净，HEAD 完整 SHA 如上。原作者 Antigravity 交回 #7317052405 后停写。
- 原基线：`52024598549d400f12a2d693ab17897dd76f7edb`。本次另核最新 main `c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`，不把原基线验证当 current-main 验证。
- 已读取根 AGENTS、工程规范 v1.18、Interface v3 接入说明、产品讨论稿相关职责、Issue170 与165最新正文及评论。在线快照在 `inputs/issue170.json`、`inputs/issue165.json`。
- 先从 Issue 的四项完成条件独立导出：准确合同/因果反例；可审查安全方案及不能证明边界；四原则及原Runtime/权限权威；具体用户选择与可点击Demo；严格仅设计。后读作者结果核对，未以作者6/6或旧独立PASS代替本轮判断。
- 一期输入固定在 `7cc59ea57d16848667d3f743d37c743dfb5650d1`。v0.5 spec/tasks/Demo SHA256分别 `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`、`c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`、`702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`，与候选原字节一致。
- 完整新增24文件，均限 `openspec/changes/member-pack-external-dispatch-design/`。全部文本、脚本、日志、JSON及12张作者原图均纳入；12图以联系表和关键原图实际查看。产品源码、测试、锁文件、正式资产、冻结v0.5无差异。
- 无代码图工具可调用，代码发现采用rg。验证只在自有git archive副本；依赖从允许的167隔离安装目录实体复制，锁文件相同，未安装或修改源worktree。

## F1 · P1：B1以当前 deny-detail 代替历史资料再准入，遗漏新开放外派读工具

定位：候选 `spec.md:84`、`:86`、`:87`、`:146`、`:162`；`src/host/external-agent-port.ts:158–202,232–306`。

B1以 `scope.mode==='deny-detail'` 推导“任务从未具备明细读取权”“从源头消除明细进入上下文”，同时开放原 `external_work_read` / `external_delivery_read`，并承诺旧台账/会话/工单原字节只读兼容。当前scope只表达此刻权限，实际可由allowlist撤回或新建会员包转来（CE06真实HTTP已证allowlist→deny-detail）。新字段 `memberPackPolicy` 又是可选，只有 authorize/publish/非cancel control明确要求指纹检查；历史读工具的当前再准入没有写进方案、验收或迁移规则。

独立能力探针用真实ExternalWorkStore/原ExternalAgentPort，在旧同owner grant.goal保存合成标记 `HISTORICAL_DETAIL_MEMBER_M99812_GMV_12800`；发布profile设为false以后，原 `work-read` 仍把该旧字节作为**新的工具结果**返回。`review-probes.log` 已记录读到旧标记，且明确该port是人为授予的能力探针，**不是当前受限Host产品绕过**。当前Host本来不注入外派port。

反证也实核：member-pack-host `prepareRestrictedTaskWorkspace` 更换policy并推进contextStartAt，project-session `context`/compact/tree hooks过滤旧消息；历史UI亦投影遮蔽。最新main原官方Pi合成Provider测试 `Round-8` 1/1 PASS，明确检查下一轮Provider没有宽授权S02；R1/R2/R4/R5综合1/1 PASS。**旧native保留本身不是泄漏证明**。这些屏障不能把新工具重新读取的旧台账自动变成旧timestamp消息。

影响：按推荐B1直接复用原读port时，旧敏感目标/criteria/模板/交付/本地评语可能被作为当前读结果重新交给Agent，再进入新起草或已确认自由文本。仅“现在020不可读”和零摘录不足以支撑“从未读过”推荐理由。

完成条件：在设计中明确高权→deny-detail迁移、旧外派台账/模板/交付/评论与缺memberPackPolicy记录的当前再准入及UNKNOWN/fail-closed；区分人可审计原件保全与Agent可读，不重写历史。加入真实权限变化后新读旧外派数据的正反验收，保留现有native屏障正例。修正B1的“从未/源头消除”及Demo同类保证；若需用户接受残余风险，应在选择中准确呈现。此处只列完成条件，不代作者设计实现。

## F2 · P2：D05-B“零写类工具”与保留review的真实出站不一致

定位：`spec.md:165`、`tasks.md D05/E03`、Demo D05；原 `external-agent-port.ts:321–350`。

D05-B称Agent仅只读与核验、零写类外派工具，却保留 `external_delivery_review`。原port会先保存业务review，再调用 `dispatch.control`，实际发 `review` 或 `supplement` 评论；并非仅本地判断。独立真实port/publisher探针在没有调用publish工具的该次review操作后捕获一次control出站，正文含 `action:'review'`，reason确实剥离；原端口v2长期测试10/10亦PASS。

剥离reason保护正文自由文本，不会把状态控制写变为只读。用户选择更严格工具面时必须知道接受/拒绝/需补充仍可改变云端资格。完成条件：准确区分首发、核验本地保存、云端control的资格与触发主体，统一D05文案、工具面、任务与Demo，并给零写/允许控制两种实际承诺对应负例。无需为普通查询增审批或造第二Runtime。

## F3 · P2：CE02/03/04把权限域、能力风险和局部探针写成完整既有越权因果

定位：`spec.md §2.2/§3`、`tasks.md P02/P03/M01`、`result.md §2/§6`，counterexamples CE02/03/04及Demo反例卡。

- **CE02**：HTTP200和返回正文/目录事实复现成立，但fixture只是创建enabled普通EnterpriseMaterial并关联企业；未建立受控会员包summary/ref/授权。独立在同受限consumer/task用原 `semantic-context` 的find/read读取同一准确material，**均200且正文完全相同**。日志 `ce02-ordinary-control.log` 包含target、原治理enabled和完整合成标记。原企业sourceAllowed按企业归属核读；会员包cite-summary另由qualifySummaryGrants要求准确resourceRef、summaryAssetId/version等。正文写“仅总部内部引用”不是Host权限字段。故本例不能证明“无cite-summary仍越过三层权限读取企业原件”。已证的是受限任务外派候选路由未按整体external profile拒绝，且普通内部可读资料进入候选；内部可读≠获准外发仍需治理。真正三层摘要/定义越权范围当前UNKNOWN。
- **CE03**：真实ServiceConnectionManager可用，但测试主动提供binding、`assertOwner`空实现、合成backend，再调用port；有效证明**若删guard后任意账号工具的出口风险**，不证明现状受限Host已经绕过。当前guard真实HTTP403与原工具注册保护均有效。
- **CE04**：手工seed store/claim/inbox，`taskAvailable=always true`、startMessage计数器；没有实际撤回任何会员grant来驱动这一半探针。真实Host半段只验证ordinary→member-pack后authorize403、空外派inbox的resume-resume200。它不证明真实撤权后同work经Host→原SDK→Provider已续接。缓存早return/未清Map、taskAvailable不核权限、control禁用后拒cancel是可定位源码线索，应与完整利用路径分开。claim未变在“未执行任何撤权动作”的store读回不能独立证明撤权因果。

完成条件：保留原PASS/输出，纠正已证/源码线索/能力风险/UNKNOWN各栏及“全部真实源码复现”的语义；若继续作三层越权/撤权完整因果断言，补受原权限权威管的负例与普通读正控、真实Host撤权后的同work路径证据。不要仅因测试6/6通过宣布这些安全根因已证。

## F4 · P2：Demo未呈现所宣称完整出站，决策选择又不驱动演示边界

定位：`spec.md:86,163–167`、`demo-guide.md §1`、`ui-demo.html:796–857,702–784,1319,1749,1910–1950`；作者 `verify-demo.py`。

**F4a完整预览**：Demo手写 `renderFrozenIssueText` 只生成简化授权/摘录/register。独立以真实parseOptraCallWorkV2Register回读成功，但相较原renderExternalWorkIssue缺 `work.summary`、企业、仓库visibility、授权ID、可读期限额度、领取交付规则/claim模板等整段，不能称“renderExternalWorkIssue完整出站逐字节预览”。尤其summary是CE01自列自由文本面，却未出现在Demo表单/预览。作者测试只查围栏、若干键和hash变化，不能证明完整renderer字节一致。SHA前缀显示及字节长度本身未发现错误。

**F4b选择作用**：独立通过真实compare按钮选D03-1/D05-B/D06-B，再回任务，定义checkbox仍enabled，勾选后确认发布的work.frozenBody确含definition；选择D06-B后模拟撤权仍 `published_unpulled`，需显式点cancel。独立C关闭grantAuthority开关再切B2，外派抽屉仍可打开，虽默认D04-B。详见 `decisions-probe.json`、`browser-review.json`和对应原图。D面板只更新summary；任务实际行为只按scheme/scope走固定子集。面板名“试算”可以是文案辅助，但当前指南没有明确哪些决定仅生成摘要、不生效，不能用该Demo证明这些分支已一致。

完成条件：使声称的完整预览与原完整模板范围一致；对于未决定方案，可清楚标注哪些分支仅摘要及哪个固定演示组合有效，或补具体可操作分支，避免选择“恒零摘录/自动取消/权责前置”后演示相反。保存三宽亮暗及失败/恢复/撤权/键盘回归，不能改冻结v0.5迁就新Demo。

## 实跑结果与最新main影响

- 候选原CE01–06：6/6 PASS，约3.04s；仅对应上述分解后的覆盖。
- 最新main原CE：5 PASS/1 FAIL。CE01在新增#167仓库可见性门禁处报 `external_repository_visibility_changed`，因为旧fixture未注入repositoryFact。保留 `current-main-ce-original.log`，不是“侧信道已修复”。
- 仅在自有副本补一个合成已知private repositoryFact callback、**不改产品源码/断言**：最新main CE6/6 PASS，约3.03s。适配原文在repro/current-main-adapted.ts。
- 当前main `repositoryFact`新读也使用task.serviceConnections.github。未来Host-only binding设计的“全部10处”清单必须连此接缝及public/private/unknown门禁一起更新；本报告不把旧base行号清单宣称当前完整。
- 官方Pi原会员包R1/R2/R4/R5综合1/1 PASS、Round8权限收窄上下文屏障1/1 PASS；原外派v2端口10/10 PASS。均隔离合成Provider/传输，不是真实模型/GitHub。
- 独立新增能力/模板探针2/2 PASS；CE02普通read正控1/1 PASS。candidate check:agent-sessions PASS；官方归档逐文件完整性未单独重跑，不能凭该脚本自证原包完整。
- Chromium实际渲染并操作1440×1000、1024×900、390×844亮暗的task/compare/setup及drawer，18个主视图无整页横溢出；drawer实际540/540/390；背景inert、Escape还焦6组成立。另走取消零登记、A内部继续、B1 allowlist拒、B2人工空表/告警、C开关、建设owner风险提醒、发布/云端交付/显式拉取/核验/撤权/cancel/只读审计。0 pageerror，0外部网络请求。查看作者12原图与自有关键原图/联系表。冻结v0.5任务及抽屉另独立打开查看。
- 浏览器首试file URL被环境策略拒，改用回环HTTP静态服务；不是Demo产品FAIL。首版自有sweep错误用hash替代新Demo内部导航，未视为有效三视图证据，完整保留在first-pass-misnavigation，修为实际按钮/移动菜单后重跑；一次自有decision脚本字段名错误也保留并修正后重跑。最终有效证据只引用logs/browser-review.json与decisions-probe.json。

## 职责与范围结论

A/B/C基本取舍、个人连接与Host窄出口分离、原ResourceGrant/ExternalWork权威及Interface v3/Pi1.4.0复用方向合理；没有新增第二Runtime、官方包覆写、普通查询逐条审批或真实业务副作用。B2强制人起草与B1允许Agent起草有明确安全动机，但其历史读取/当前权限前提须F1补齐；D03-2可外发标记/授权主体、精确版本失效规则仍应在R1说明，不能用正文标签等同权限字段。D06一键显式/自动取消是待用户决定，不把自动取消一律误判违反零轮询；异步生效、已发字节不可追回、进程UNKNOWN均正确保留。

本轮产品实现、全量产品check、产品真实截图门禁、真实模型/GitHub/Actions/macOS/设备/PR/CI/合并：**NOT_RUN或阶段不适用**，不因这些尚未发生额外退回产品实施。用户D01–D07及正式实施授权尚未取得。完成设计R1后仍需PM/用户针对固定三件确认，不提前开PR或关闭工单。

详细覆盖见matrix.md；命令与失败原始记录见commands.md；输入、候选24文件和独立输出hash见evidence-manifest.json。
