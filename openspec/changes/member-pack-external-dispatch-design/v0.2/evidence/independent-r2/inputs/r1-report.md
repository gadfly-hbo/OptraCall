# #170 v0.2 完整设计候选独立复核

结论：**REQUEST_CHANGES**。0 Blocker、3 Major、0新增 Minor。推荐权限模型的文字合同已足够具体，可作为修正 Demo 后的确认包；当前 Demo 在旧草稿退役、重复撤权及发布 UNKNOWN 后撤权恢复三处与该合同不一致，尚不适合冻结给用户确认。此结论只针对设计候选，不要求先实施产品。

## 身份与固定范围

- 非作者复核者：Codex `/root/issue170_design_final_review`；独立聚焦上下文，未参与候选创作，无候选写入、GitHub写入或提交。
- 只读工作树 `/workspace/OptraCall-170-pm-design`，分支 `codex/issue-170-pm-design`，固定完整 HEAD `0a1d8182c9dc1e553f88d35a8601b65349729b5e`，main `c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`。起止均无未提交变更。
- 对 main 共57文件，均在本设计目录；原 `fd3ea1d017c2beaa8685345586838ebce1062460` 的24文件逐字节不变。v0.2作者manifest中31个被列对象hash全部实核匹配；新manifest自身另列在独立完整清单。产品代码、原一期v0.5、依赖和权限配置无改动。
- 输出仅在 `/workspace/issue170-v02-independent/`；输入身份见 [inputs/candidate-manifest.json](inputs/candidate-manifest.json)。源码发现无可用 graph MCP，按已允许回退使用 `rg`。
- 实读根AGENTS、工程规范v1.18（四原则、IN01–IN07、设计确认、只读独立复核、证据及阶段边界）、统一接入说明的Interface v3/owner/lifecycle/历史/副作用合同、产品讨论稿职责条款；另读会员包原 engineering/spec、一期v0.5 spec/授权发布设计、原 #170 Issue快照和首审。先据原Issue交付条件与原合同导出预期，再对照v0.2；未把作者10组PASS当验收依据。
- 用户最新授权为PM完成全部设计，确认结案后另发独立实施Issue；这覆盖旧Issue中“同单追加实施”的安排。用户尚未确认具体新权限组合，本轮只评价待确认推荐包。

## 独立导出的关键预期

1. 允许会员包消费项目的准确外派授权，与原内部读取权和个人账号任意工具分离；保留正常内部工作，建设owner原豁免不能被新grant误改。
2. 真正的资料/权限权威、Host连接绑定和Pi Runtime各保持单一；新出口不能通过旧work、工具结果、模板、历史、UI或恢复上下文重新输入已收窄内容。
3. 自由文本披露风险和旧反例的证明层级必须诚实；review是写、内部reason不出站；固定v2字节及原owner/account/repo门禁可实现。
4. 撤权先本地冻结，自动cancel是首次确认内的有限治理动作；一次意图不因重复事件重发，UNKNOWN先核原operation。离线、确定失败、发布UNKNOWN、云端ACK和进程UNKNOWN均有可操作且不扩权的恢复。
5. Demo须表达固定推荐，正常路径不强迫额外审批；spec/tasks/Demo一致，完整renderer字节/hash真实，设计与未来产品权限验收分开。

## F1 · Major：撤权后旧草稿会被自动重新加载

定位：`v0.2/spec.md:71`、AC06–07/AC13；`demo-src/app.js:5,25,43–46`。

浏览器复现：打开确认抽屉 → 将业务目标改为合成标记 `OLD_HIGH_PERMISSION_DRAFT_MARKER` → 取消 → 场景“权限撤回” → “资格齐备” → 再开抽屉。原标记直接回到目标框及完整出站预览。`freeze`只处理state/work，独立的`draft`未退役；`openDrawer`无条件读取它。

这与“权限变化时旧草稿…均退役/遮蔽；恢复资格不自动重新加载，只保全原件”相反。它不是已证产品泄漏，而是确认包中直接影响安全含义的Demo差异。相同资格内取消保留草稿应继续成立；跨资格退役后的旧稿应保全但不自动装载或复制进新grant。

证据：[logs/regrant-draft.json](logs/regrant-draft.json)、[screenshots/failure-7.png](screenshots/failure-7.png)，独立脚本第7组FAIL。

## F2 · Major：重复撤权绕过UNKNOWN禁止重试

定位：`v0.2/spec.md:79,85`、AC10；`demo-src/app.js:25–26,29,35`。

浏览器复现：确认并模拟发布 → 出站结果设UNKNOWN → 点击模拟撤回 → 显示“取消出站UNKNOWN，不可重试”，显式重试被禁用 → 出站结果改成功 → 再点击模拟撤回。状态变“已尝试自动取消，云端待核”，一键拉取变“云端已确认取消”。没有先核清原UNKNOWN，也没有走获准显式重试。

`freeze`对已发布work每次都调用`cancelAttempt`，覆盖已有`cancelAttempt/cancelSent`。重复政策事件必须复用同一工单冻结意图与原结果，不能借新事件获得传输重试资格。相同确定性requestId有助服务端幂等，但不能据此把UNKNOWN盲重发或覆盖为成功。

证据：[logs/repeat-revoke.json](logs/repeat-revoke.json)、[screenshots/failure-8.png](screenshots/failure-8.png)，独立脚本第8组FAIL。没有真实网络/平台动作。

## F3 · Major：发布UNKNOWN后撤权的原operation核对路径被截断

定位：`v0.2/spec.md:77–85`、AC10–11；`demo-src/app.js:25,38,40`。

浏览器复现：确认 → 发布结果UNKNOWN → 撤权 → 原连接仍可用并将模拟可查结果设成功 → 一键手动拉取。状态始终“本地已冻结，原发布结果UNKNOWN，须先核对”，快照却笼统写“原连接不可用或尚未提交”。显式取消还因`!w.published`拒绝。

`pull`优先进入`w.frozen`，永远到不了`w.publicationUnknown`的原发布回执核对。未撤权时同一核对可找到原回执；撤权后没有安全恢复到取消的通路。应明确并演示：有界只核原发布operation/原回执，未核定保留UNKNOWN；核到准确原发布锚点后只允许原owner/account/repo/bytes范围有限cancel；不读交付正文、不恢复Agent。也应避免“连接不可用或尚未提交”被误当已证事实。

证据：[logs/unknown-publish-revoked.json](logs/unknown-publish-revoked.json)、[screenshots/unknown-publish-revoked.png](screenshots/unknown-publish-revoked.png)、[scripts/supplement.mjs](scripts/supplement.mjs)。这是组合失败恢复缺口，不据此宣称现产品发生了该问题。

## 已通过的设计检查

- 文字方案修正了首审四组问题：历史再准入包括旧高权/缺metadata、全部新读/列表/分页/模板/交付/评语/UI/恢复；保留原timestamp/contextStartAt/compact/tree屏障。review写语义与固定control明确；CE02普通可读资料、CE03人为授port、CE04组件/空inbox与完整撤权因果的边界诚实。
- 新`external-work` kind及独立operation写明同ResourceGrantStore/原grantAuthority、project主体/空scope、不混读权、未知fail-closed，且不改变建设owner有无资料grant的旧判断。需在实施验收其真实分支，当前不是权限GREEN。
- 单一Host-only绑定明确覆盖#167新增repositoryFact/repositoryFacts与连接轮换、失效、readiness/publish/pull等接缝；个人工具继续拒绝。准确可见性unknown/漂移重新展示，冻结正文不静默改字。
- 取消资格仅豁免会员包政策失效，仍核原owner、原已发布work/revision、原连接/账户/仓库/完整字节。自动收尾在首次确认内明示；离线、失败、UNKNOWN、云端ACK/外部进程UNKNOWN、已发不可追回分列。F2/F3修正后需独立重验组合。
- 真正Node原renderer与浏览器完整预览/冻结正文逐字节一致，包括summary、企业、仓库事实、授权身份、领取交付规则、claim示例及register。中文/emoji/反引号样例hash与Node `crypto`一致，空必填/非法机器段拒绝，零摘录无checkbox。
- 正常内部、缺资格/allowlist/历史未知/unknown/drift/expired/revoked/offline/owner拒绝、确认后可见性变化拒发布、手动拉取才核验、原固定review/supplement且reason不出站、旧work/已读结果遮蔽不复活、离线取消显式恢复、未撤权发布UNKNOWN核原回执均独立通过。
- Chromium实跑12组中10 PASS、2 FAIL；另F3组合探针复现。30项布局通过；1440×1000、1024×900、390×844各亮暗的task/policy/history/compare/540或390抽屉均实际浏览。查看三宽两主题task/drawer共12张原图、2张失败原图及窄屏正文/首次收尾授权滚动原图。主题文字可读、窄屏侧栏下移/移动菜单、固定抽屉头尾/内滚、焦点圈与Escape返回成立。0页面错误、0外呼请求。见 [logs/browser-review.json](logs/browser-review.json)。
- 四原则：Host只治理、原Agent决定建议/方法/发布/专业核验；Pi1.4.0/MCP1.32.2、Interface v3/project-tasks原owner/profile复用；无第二Runtime或权限库；一次企业资格、每单一次确认、一键拉取，普通内读不增审批。Demo顶部工具与评审导航明确不进入生产。

## 阶段及保全

逐项映射见 [matrix.md](matrix.md)；命令/限制见 [commands.md](commands.md)。原首审REQUEST_CHANGES、CE04完整撤权链UNKNOWN、作者原PASS及新发现全部保留，不追改。

产品AC01–AC14的实际门禁、真实高权→收窄SDK迁移、并发/分页/重启、实际产品UI/截图、真实GitHub/模型/macOS/设备、PR及CI均本轮**NOT_RUN/未到阶段**；这些不是本次REQUEST_CHANGES的原因。设计单不得为补这些而先实施产品。修正三项Demo/恢复合同并固定新完整SHA后复核；通过后仍须用户明确确认固定spec/tasks/Demo，才按授权结清#170并发布独立实施Issue。
