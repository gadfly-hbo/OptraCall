# #170 PM接手设计结果 v0.2

日期：2026-12-02（Asia/Shanghai）。执行者/全部新增设计作者：PM Codex /root。当前是**设计候选，待用户确认**；不表示新权限已经上线。具体完整候选/独立复核以随后同单回执的固定SHA为准。

## 身份与保全

- 用户明确转派PM全部完成设计，确认结案#170后另发实施Issue，由其他Agent领取。[已发布并回读接手回执7329917206](https://github.com/gadfly-hbo/OptraCall/issues/170#issuecomment-7329917206)。未等待原作者R1，原作者未重新领取。
- 从原候选 `fd3ea1d017c2beaa8685345586838ebce1062460` 建分支 `codex/issue-170-pm-design`，整合最新main `c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`，整合提交 `a8af3eb`；首轮设计候选0a1d818固定保留于该工作树，复核修正另在`codex/issue-170-pm-design-r2`续接。根原24件不改，新稿独立 `v0.2/`，根README标明版本身份。
- [首审完整历史证据](https://github.com/gadfly-hbo/OptraCall/tree/f1a78c985ca1dbd8d89a6afffea60191f885e705/openspec/changes/member-pack-external-dispatch-design/evidence/pm-first-review)与原作者PASS/首审REQUEST_CHANGES保留。证据专用分支不作为产品实施起点。

## 首审问题的具体去向

| 首审问题 | v0.2设计修正 | 设计验证与实施后验证的区别 |
| --- | --- | --- |
| F1/P1 当前deny-detail不证明历史无敏感内容；新工具读旧work可作为新结果绕旧消息屏障 | spec4.2，AC06–09：全部读/分页/UI/模板/交付/评语/恢复再准入；缺元数据或旧高权遮蔽，原件不改；资格恢复不复活；保留原contextStartAt屏障 | Demo验证遮蔽/恢复的预期交互；真正高权读取→收窄→新工具读旧记录的原SDK路径必须在实施阶段做，当前NOT_RUN |
| F2/P2 零写却保留review实际写接口 | D05、spec3/5、AC08/10：明确本地review＋固定control是写；v2仅固定review/supplement/cancel，本地reason不出站，legacy不回落 | Demo真正导入原control renderer作Node/浏览器对照；不证明未来Host权限门禁已实施 |
| F3/P2 CE02普通enabled资料不能证明cite-summary越权；CE03人为授port；CE04 seed/空inbox不能证明真实撤权后继续 | spec2逐项限定原证据层级，保持合法内部资料正例，不把首审UNKNOWN写成漏洞已证或已修 | 复用已固定首审因果证据；本轮没有宣称实现权限安全GREEN |
| F4/P2 决策开关不生效、零摘录仍可选、手写预览不完整 | 只提供一套固定推荐；无摘录勾选/七项策略试算；原完整renderer含标题/全部授权/领取规则/register，新增故障/恢复模拟 | 自动检查完整字节、hash、原parser、必填/非法机器段、撤权/历史/失败/手动拉取与三宽亮暗 |

额外梳理：独立外派operation不授读取权，明确kind/subject/scope与旧owner判定；统一Host绑定覆盖最新#167 repositoryFact(s)；首次确认包含有限自动cancel授权，审计拉取不恢复正文/续接。

## 四原则核对

| 原则 | 当前设计落实 |
| --- | --- |
| Host管环境 | 原权威Store/绑定、当前资格、准确仓库事实、冻结字节、资源退役/取消；不代替专业核验 |
| Agent自主执行 | 在确认范围内决定内做/外派建议、发布及核验；原Agent完成报告闭环，不写固定分析步骤 |
| 复用官方Pi | 官方1.4.0/MCP1.32.2、Interface v3、原owner/session/port/lifecycle；无第二Runtime或SDK修改 |
| 减少人操作 | 企业权责方一次开启，每工单一次完整确认，手动一键拉取；普通内读不增审批，自动cancel在首次确认内明示 |

## 检查范围与原失败

本轮仅设计目录；Node v25.9.0，现有Chromium/Playwright与esbuild生成离线单文件Demo。正式结果为13组PASS、30项宽度检查通过、0页面错误/外呼请求；见[demo-verification.json](evidence/demo-verification.json)和[来源摘要](evidence/renderer-source-map.json)。所有截图是合成Demo，不是实际产品权限验收。

- Node实际原renderer与浏览器兼容层输出逐字节/hash对照；含中文/emoji/反引号、所有必填项、非法机器段拒绝；不止验证register能解析。
- 正常内部/外派、确认与发布间事实变化、交付手动拉取、review/supplement、历史读取、撤权后遮蔽及不复活、离线取消恢复、UNKNOWN禁止重发与确定失败显式恢复。
- 1440/1024/390 × 亮暗 × task/policy/history/compare/抽屉，30项文档宽度检查；12张原图。PM已实看全部12张原图；暗色主按钮对比修正后再生成。r2仅状态逻辑变化，初始截图字节未变。
- 第一、二次脚本用含换行的scope做成功夹具，被**原v2 registerText规则**拒绝；不是产品回归，不改解析器。保留[first failure](evidence/demo-first-failure.txt)，改为单行合法输入，另保留非法输入拒绝。
- 第三次脚本在Escape原生close事件尚未完成时立刻断言焦点，保留[原FAIL](evidence/demo-third-failure.txt)，改为等待实际焦点结果。第四次[原FAIL](evidence/demo-fourth-failure.txt)是脚本断言“内部完成”与文案“在OptraCall内完成”不匹配；改为核对无外派登记的实际说明。没有用这些脚本问题宣称产品RED。

## v0.2独立首轮及修正（不覆盖旧结论）

固定首轮`0a1d8182c9dc1e553f88d35a8601b65349729b5e`独立终判REQUEST_CHANGES，0 blocker/3 major；原始输入、复现及图保存在`evidence/independent-r1/`。PM另树修正，不让复核者边读边变。

- F1：抽屉旧草稿取消后→撤权→再授予仍自动加载。修正为按权限epoch退役保全原稿，新确认不读旧稿；追加标记串复现与反例检查。
- F2：取消UNKNOWN/确定失败后重复撤权会再发并改写事实。修正为work级自动收尾只尝试一次，重复权限事件保留原attempt/UNKNOWN；仅确定可安全重试才允许原显式入口。
- F3：发布UNKNOWN后撤权，pull仅走frozen而不能审计原发布锚点。修正为先有界审计原operation/回执，核到原work才有限取消；不恢复正文、交付读取或Agent续接。spec5/AC10及Demo同步。

作者修正后13组浏览器检查通过，含三条独立复现回归；独立终审另行通过原12组＋补充9组，共21组，F1–F3关闭。

终审M1归档Minor：首轮两份重复stdout `.log`因gitignore留在工作树未入cd509 Git树；原JSON及其余证据均已保全。最终归档提交强制纳入原日志，并以Git跟踪集合＋逐对象hash双重核对首轮84对象和终审120对象，保留原M1记录，元数据独立核定见#170最终回执。此后仅更新进度及归档，不改spec/Demo设计行为。

## 未验与完成边界

- 完整候选非作者独立复核：首轮REQUEST_CHANGES保留；设计核心`cd509277e078dcfc0e631e8bb07240fb23d95faa`已二次终审PASS，0 blocker/0未关闭major，独立21组/30布局通过、0错误/外呼。[完整终审](evidence/independent-r2/report.md)、[增量矩阵](evidence/independent-r2/matrix.md)。纯设计可提交用户确认，未把产品未验转为PASS。
- 用户确认完整推荐包：待执行。未确认前#170保持Open、新实施单只草稿；用户确认后按已授权的阶段拆分结清设计单并发布实施Issue。
- 所有产品AC01–AC14、真实高权迁移与并发撤权/重启/分页权限校验、实际产品UI/SDK链、真实GitHub/模型/macOS/设备均**NOT_RUN**。原证据CE04的真实撤权后续接仍UNKNOWN；本轮没有篡改其状态。
- PR、full Check、合并/main push及设备采用：本设计任务未进入这些阶段。新实施Issue单独验收，未来PR若含HTML/源码按全量规则，不能作为纯文档快速检查。
- 零摘录不机械证明自由文本无敏感信息，已发布字节不可凭撤权追回，云端ACK不证明外部进程停止；owner原合同并未被本窄出口全面治理。
