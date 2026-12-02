# 冻结 v0.2 完整候选独立复核矩阵

冻结 `ee4afd104a0c3ac1529b772b795653b901598272`；最终受验产品 `a26e44dd51f96e6dec1552a2e1935250218e1c9a`，tree `bf47e18d8b79cdc0b0d79f2e9bba6e18e1c4f607`。复核者独立于 R1 与 PM 全部作者，tracked 源/测试/spec/冻结件只读。原 R1 REQUEST_CHANGES 已封存停写；以下只更新新候选，不追改旧 FAIL。

PASS 限列明的原模块/合成工程或真实 SDK 层。真实 GitHub/GLM/账号/macOS/设备、用户最终截图确认及实际 PR/main CI 分开。历史候选复用的证据用 `raw/lineage/source-identities.json` 核原受验源码及未受后续差异影响的接缝，不把历史 SHA 换成新 SHA。完整工作流结果见 AC14。

| 条目 | 冻结预期 | 独立证据与实际映射 | 结论/限制 |
| --- | --- | --- | --- |
| AC01 | 外派可选，内部完成常驻；无连接可内部完成，缺资格原因准确，无个人连接循环 | 原 App/原授权 HTTP、真实原 Pi 高权内部 read；最终 `raw/final-representatives/*-task.png`、`*-host-binding.png`，个人 service 工具0。生产 createHost/CLI 默认OFF、显式启用且资格满足才开放；合成正例明确传true | PASS，合成工程/原回归 |
| AC02 | 同原 authority/ResourceGrantStore 授独立操作，不授 data 读权；未知拒绝 | 原三层资源授权表/表单与真实授撤 HTTP，最终 authority-form.png；原 external-work operation 显式类型、deny-detail 与资料读权不扩张，未知操作原回归拒绝 | PASS，原 Store/HTTP/UI |
| AC03 | 单 Host binding 覆盖Publisher/Receiver/Pull/kickoff/port/options/invalidate/policy/repositoryFact；个人工具空/403、跨owner/账户/仓拒绝 | 源审 resolver 全消费者；最终 `raw/final-binding-sdk-v5` 原 Host→Pi1.4.0→MCP1.32.2 connector 五工具成功/service0；原管理HTTP disconnect触发真实invalidate回调；private来自合成metadata上游 | PASS，工程范围；真实receiver云端NOT_RUN |
| AC04 | 当前deny-detail且资格有效；visibility准确；预览/权限/绑定漂移零grant/work/预留/传输副作用，保稿 | `reviewed-preview-gates`：只读version0→0/works0，缺confirmed、改字节、旧permission/binding epoch精确拒且新work0；普通/建设owner旧合同成功。完整预览真实UI及非法输入保稿/恢复，受限输入不偷偷trim | PASS，原模块+实际UI；真实仓事实用合成上游 |
| AC05 | 独立summary/必填/零摘录，完整字节预览=冻结=实际发布，额外机器段拒绝 | 最终 `final-binding-sdk-v5/byte-context-observations.json`：3851B，SHA `9f1f85f80c164c1fcce7a0607326034cd8e176b91fa55f47e0002ede6db3ea77`，DOM全文=原renderer=Transport、title全同。summary textarea/max4000，520+合法文本原样/换行与边缘空白保留并拒；390 scroll/client390 | PASS，合成SDK/真实UI；各次preview不混hash |
| AC06 | 旧无policy/旧高权正文不经列表/分页/Agent/HTTP/UI/恢复重入；原件与普通合法历史不误伤 | `migration-r2` 真高权CSV→旧work→deny-detail，准确policy拒绝且新Provider无旧customer/goal/summary。最终重绑定/全局失效后原工具准确拒旧work/delivery；`final-api-dom-readback-v2` 11个GET整包及task/summary/options三路200、chat/history DOM均无旧goal/summary/review.reason，真实原话保留 | PASS，列明实跑与原回归；未冒称实平台历史全排列 |
| AC07 | 高权迁移反例及原contextStartAt/compact/tree/history屏障；重启/再授/归属或绑定变动不复活旧内容/草稿 | 原迁移真实Pi正反例；d424原绑定旧context FAIL、ba自动kickoff豁免 FAIL均保留。最终 `final-binding-first-open` 首挂不填旧建议、跨客户端options1→3清稿，numeric native时间>=原floor的新提案正常；SDK重绑新请求无旧goal/summary/reason，原native前缀保留。原floor机制复用，compact/tree原回归已在最终full计入AC14 | PASS，受影响关键路径/源审；未逐一现场穷尽所有恢复命令组合 |
| AC08 | 每项I/O前后/分页/并发资格复核；本地review理由不出站，固定control，自由comment拒绝 | `reviewed-core-read-post-io` 原facade两次policy读后拒；`audit-race`终端清投影；`reviewed-preserve-*`原锁与最后await取消零落盘。最终原SDK delivery-read/review与固定评论成功，local reason不在任何Transport写中；自由文本拒绝原回归 | PASS，原模块+合成SDK；synthetic callback retained eligible字样不当准确reason证明 |
| AC09 | 撤权/expiry/newpack/连接/企业变化退役对应owner/cache/resume，不停无关owner | 原生命周期回归与源审；d424打开中grant撤权SSE/再授不回填；最终跨客户端binding与原管理disconnect清旧稿/floor/context，原权责grant撤回+重复撤回resume403、旧reason不回流。复用原close owner/Task流/.policy；普通路径未改 | PASS，原回归+列明实跑；生命周期全部排列/实平台未穷尽 |
| AC10 | 首次确认有限cancel；在线一次，UNKNOWN不盲重发/不造publication证明，原owner/account/repo/bytes与幂等不放宽 | 最终真实合成Host已发work重绑→grant撤权/重复撤权，cancel总调用1；`d424-slot-*` verified receipt精确ID/hash/principal正例核停、publication仍UNKNOWN，24h仍429，25h新槽可用，错值仍pending | PASS，原模块+合成Host；真实ACK平台NOT_RUN |
| AC11 | 撤权/rollback仅取消receipt/状态审计；不读新交付正文/引用/保全/Agent；本地冻结/云端ACK/外部UNKNOWN分开 | `audit-unknown-cancel`/`audit-race`及ACK正负例：auditOnly含UNKNOWNcancel仍comments0/newbody0/preserve0/resume0/终端新filename0。原cloud模块后续未改、hash核同源。实际Host pull显示connector_failed仅算真实失败，不能把提前连接保护当准确审计门禁PASS | PASS，原模块+合成可信上游；实平台NOT_RUN |
| AC12 | 原v2 CAS/lease/保全/hash/Agent核验/报告锁/userQuote边界不退化；不启WorkBuddy/远端资产MCP | R1已封存213相关原回归；真实原Store锁等待撤权、原tmp提交guard、最后await中cancel均无新delivery/body/file；最终原SDK核验/control成功。原Hostrun既有userQuoteEligible仅作历史原话豁免，false/unknown不提升，不推断机器人身份 | PASS，相称原模块/协议工程；SDK合成交付seed不冒充cloud保全 |
| AC13 | 冻结task/policy/history/540drawer/三宽亮暗/默认/失败恢复/草稿/focus；原授权流无UUID；用户确认截图 | 原冻结与原产品真浏览器六布局，`reviewed-ui-focus` Tab/ShiftTab/inert/Escape/同epoch保稿，后续未改该焦点逻辑；最终六布局正常/确认/机器段末尾/原授权/Host绑定/撤权遮蔽新图，首挂/跨客户端/global实时退役、新提案和真人原话/自动通知正负例实际操作。gallery推荐图全部目视 | 主要骨架/交互工程PASS；按钮优先级存在继承差异，完整视觉接受PARTIAL/用户确认PENDING |
| AC14 | 原Interface3/owner/Runtime/精确官方包；完整check+audit+SDK+独立逐项复核；实际PR/mainCI分开 | 独立npm ci/build，8官方包3231文件对封存registry归档一致；最终npm audit exit0、0high/critical+2moderate。d424完整check4470tests/4268PASS/1FAIL/201SKIP/exit1，DA08原10s startup超时；未改原测试单文件1PASS仅诊断。最终a26 workflow_dispatch run46855974854/job143372505150已独立GET核精确head/tree/full，4473tests/4271PASS/0FAIL/202SKIP，完整boundary/test/typecheck/build与high audit success；log SHA46be6efba506e74aceebadf6bfbb2cb8e691b149ffb7244de5966d2f80c34003 | 完整适用工程检查PASS；用户截图/PR/head CI/main CI/合并待执行，实平台NOT_RUN |

| 实施切片 | 结论 |
| --- | --- |
| E01 / AC01–02 | 原资格、原授权和内部可选能力工程PASS |
| E02 / AC03–04 | 原Host绑定、五窄工具、预览与确认门禁工程PASS |
| E03 / AC05–07 | 字节一致、旧work准确拒绝、绑定上下文/旧自动通知/新提案正反例工程PASS |
| E04 / AC08–11 | 固定control/cancel、审计、末端撤权/取消保全守卫工程PASS，实平台另列 |
| E05 / AC12–13 | 原协议/合成SDK/三宽亮暗主要骨架交互工程PASS；Task主次按钮差异及用户截图确认待接受 |
| E06 / AC14 | 独立逐项矩阵及最终完整workflow通过；用户截图确认/PR/head/mainCI/合并待执行 |

| 原问题 | 新候选结果与证据 |
| --- | --- |
| F1 Pi窄工具未接通 | 最终真实Host→原Pi五工具均执行成功，个人service0；PASS |
| F2 summary/完整outbound缺失 | 独立textarea、完整title/body/hash/bytes、DOM=冻结=Transport；PASS |
| F3 旧内容/并发policy/绑定revision | 真实旧work精准拒绝、core读后复核、旧bindingSelectionDigest缺失failclosed、原.Store提交guard；PASS |
| F4 auditOnly读新正文/引用 | UNKNOWN cancel条件与末端竞态原反例修复；verified精确cancel ACK仍正向可核停止，不捏造publicationHash；PASS |
| F5 Host绑定UI循环引导 | 原已verified连接在Drawer直选，未授个人port，无UUID；PASS |
| F6 草稿取消/权限epoch | 同epoch保稿；变epoch隐藏退役不回显；跨客户端与global实时清稿、新proposal合法；PASS |
| F7 默认开启 | createHost仅显式true启用，CLI需enable且不能disable；原实际Host omitted/false/true回归；正例fixture显式true，未误作默认；PASS |
| I1 auditOnly+UNKNOWNcancel新正文 | a6/同源后续audit独立反例0comments/body/preserve/resume；PASS |
| I2 末端失权新filename/保全 | DTO终端过滤、原锁/tmp/rename与最后await复核，源失败与修复正例均保留；PASS |
| I3 退役提示含旧summary | 通用notice、隐藏内存保全；最终跨客户端/global原图无旧内容；PASS |
| I4 同epoch取消复开丢稿 | 原App保留同owner实例，六布局复开保留；PASS |
| I5 390抽屉内540溢出 | minmax/min-width/hash折行，最终原UI390/390，全宽字段不切；PASS |
| PM阶段新证保全/输入/title/执行槽/绑定/自动通知 | 原Store锁/最后await取消、textarea改字、title事实、精确cancel槽、旧绑定context与Host假用户豁免均原FAIL留证后逐项修复；最终整包/API/DOM正例，见report；PASS列明范围 |

| 四原则与官方约束 | 独立核定 |
| --- | --- |
| Host管环境 | 原authority/grant/binding/生命周期、原Store可选提交guard与原Task SSE属于环境治理；原.policy/contextStartAt派生缓存退休、原run quote资格投影，不新建权限库 |
| Agent自主执行 | 官方Pi原工具循环自主发布/读取/核验，Host不代专业判断；合成Provider仅驱动测试请求，不称真实GLM或专业判断通过；不增逐步骤审批 |
| 优先复用Pi/既有Runtime | 原project-tasks owner、Interface3/统一Runtime、原native/floor/观察重连；未改SDK、替换方法/原型/alias/fork/overrides或扩import白名单；8包3231原件一致 |
| 减少人的操作 | 直接可信Host绑定、一次全字节确认、常驻内部完成、保稿和准确失败；无新增UUID/手工权限库/维护日记/额外人工审核流 |

| Demo映射/差异 | 实际核对 |
| --- | --- |
| 原App壳/task主区/右栏/四页签 | 保留真实原产品导航与实际任务空态；Demo模拟人物/固定回复/评审导航不搬入生产。原窗口与冻结1440/1024/390亮暗实际对照 |
| 540右抽屉/390全宽/固定头尾/正文滚动 | 最终六布局原图；字段宽度、hash折行、可滚正文及register末尾；原完整body另存txt，非截图假全文 |
| summary/目标/范围/禁做/验收/账户/仓/期限/额度/机器段 | 独立summary textarea/max4000，零摘录无资料选择；Host private事实、准确title及全文/hash/bytes，非法输入保稿/禁确认。冻结Demo的summary本身未校验换行，不伪称Demo拒绝；Host原合同明确拒控制字符 |
| 取消/内部完成/旧草稿/新建议 | 同epoch取消保稿，变epoch只隐藏退役；首开旧建议不回填，新numeric原native提案有效；跨客户端/全局连接失效SSE实时退役；普通合同不新增确认 |
| focus/失败/恢复/撤权/历史 | 六布局正常focus/Tab/inert/Escape、非法输入恢复、原授权撤回、历史/旧自动消息遮蔽；connector失败准确展示，云端ACK和本地冻结/外部UNKNOWN分开 |
| 真图与最终用户确认 | `user-gallery.md`全部推荐为a26真实产品图，源码/构建身份独立核；不同全合成实例及各次preview不同hash均说明。用户截图确认 PENDING；生成/查看图片不冒充用户已确认 |


| 需向用户明确的继承差异 | 核定依据与状态 |
| --- | --- |
| Task主次按钮优先级 | 冻结Demo主区/右栏“查看外派确认”为primary、内部完成次；A26沿main旧TaskWorkModeCard把内部完成primary、外派secondary。spec§6/guide要求可选及原任务接线，没有另一条优先级文字，功能/权限/底部确认未损失；不作为功能安全阻断。但这是可见层级差异，不能称完全视觉一致/不能因继承即豁免；AC13为PARTIAL待用户最终截图明确接受，当前未接受。如不接受再修。 |
| 最终full 202SKIP | raw/final-ci/skipped-tests.json保留所有名称；相比D424只多PPT渲染api能力项，原tests/ppt-refiner-api.test.ts:90以Python import pypdfium2返回status非0跳过，未降低本变更门禁或把跳过算PASS。 |
