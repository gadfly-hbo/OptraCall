# 独立逐项矩阵

固定候选fd3ea1d017c2beaa8685345586838ebce1062460；原基线52024598549d400f12a2d693ab17897dd76f7edb；current-main c6372fcf1ea80d151ec98c5cd17cb216de7d3f92。判定仅适用设计交回：PASS=本阶段内容/实跑充分，FAIL=见report F项，UNKNOWN=尚未证明，NOT_RUN=未来产品实施，N/A=本阶段不适用。独立证据均相对本根目录。

## 从工单导出的完成条件

| 基准 | 独立预期 | 实际与证据 | 差异/结论 |
|---|---|---|---|
|170完成1|真实权限域/反例因果准确，未知不写安全|candidate-ce.log/current-main-ce-original.log/current-main-ce-adapted.log、ce02-ordinary-control.log、review-probes.log|F1/F3，FAIL|
|170完成2|原Runtime/权限权威，四原则不重复机制|spec§4/6、Interface v3、原Host/SDK接缝及限定实跑|复用方向PASS；历史读资格F1需补，整体FAIL|
|170完成3|可供决定的A/B/C及D01–07、spec/tasks/Demo一致|browser-review.json、decisions-probe.json、原图|F2/F4，FAIL；用户决定未取得|
|170完成4|纯设计不放权、不真实账号/模型/设备/PR|24文件diff及source manifest；只读源开尾干净|PASS|

## 当前规格逐条

| spec条目 | 预期与真实入口 | 证据/实际 | 差异/结论 |
|---|---|---|---|
|§1.1|固定来源/官方版本/三件身份|inputs、source-manifest、v0.5三hash|原基线准确PASS；current-main另列，未沿用旧PASS|
|§1.2|本阶段范围收敛|新增24文件都在设计目录|PASS|
|§1.3|六类交付物可访问|spec/tasks/result/demo-guide/html/CE及evidence|PASS存在；内容F1–F4 FAIL|
|§2.1普通项目|无member pack/grants scope undefined|CE04beforePack真实HTTP400，原函数|PASS|
|§2.1建设owner|无subjectGrants有owner例外|CE02真实Host capabilities支持连接|PASS|
|§2.1deny-detail|无当前detail/路径为空拒010/020|CE02HTTP403；getProjectToolScope|PASS当前，绝不等于历史never|
|§2.1allowlist|准确路径/维度过滤|CE05过滤+CE06HTTP200/撤回403|PASS此合成范围|
|§2.2 LLM|Provider出站仍存在不能称零外传|原project-session传输；spec有局限|PASS描述；真实模型NOT_RUN|
|§2.2个人连接|受限HTTP和工具面禁用|CE02/06 403、原runtime guard|PASS；CE03能力示范≠现状绕过|
|§2.2外派工具|当前不注入受限|server/project-session原guard|PASS当前；未来窄读F1|
|§2.2FS/Shell/codemode|Linux禁native，mac默认拒网络|protected-tools/project-session/source|Linux源码及合成PASS；mac实机NOT_RUN|
|§2.2web/subagent/MCP/extensions|受限不获旁路出站工具|delegation/noExtensions/noMcp|PASS限定源码核对|
|§2.2db/simulation/geo/weather/model|受限关闭|server/profile及project-session准入|PASS限定源码核对|
|§2.2localAssetMcp|受限不挂，原直接工具|ordinaryUnmanagedSession及原语义端口|PASS；不能删普通内部读权|
|§2.2辅助HTTP|区分候选路由、内读权限、外发权及resume|CE02/04真实HTTP，普通semantic正控|F3，不能把200等同三层越权，FAIL归因|
|§3 CE01|零摘录自由文本可出站，冻结后改字拒|CE01原dispatch/publisher/renderer|PASS；无真实受限SDK读明细前因，局部能力例|
|§3 CE02|三层受控摘要负例 vs内部普通读|同资料普通semantic find/read均200|FAIL三层越权结论；真正受控摘要UNKNOWN|
|§3 CE03|任意账号port若暴露可绕grant|真实Manager合成backend/主动合法binding|PASS条件性风险；FAIL现状已绕过表述|
|§3 CE04|撤权真实因果/缓存/续接/claim/control分层|seededStore+alwaysTrue taskAvailable；真实Host空inbox200|源码线索PASS，完整Host→SDK撤权续接UNKNOWN；F3|
|§3 CE05|过滤边界及可读字节起点|真实buildAuthorizedDataView|PASS过滤；Agent实际收到该行此例NOT_PROVED|
|§3 CE06|真实grantAuthority授/撤detail|Host原Authority token HTTP闭环|PASS；UI死循环由源码核非该脚本浏览器实证|
|§4.1(1)|个人工具与Host绑定解耦|原Manager/Publisher/Read可复用|PASS设计方向；main新增repositoryFact映射待补|
|§4.1(2)|B1/B2资格前提真实|CE06状态可迁移；旧port读历史反例|F1 FAIL|
|§4.1(3)|内部可读/可外发、准确版本不同|ResourceGrant source域与普通EnterpriseStore|F3 FAIL因果；external-disclosable权威未具体化UNKNOWN|
|§4.1(4)|完整预览/窄工具面|真实原port emits review；Demo简化模板|F2/F4 FAIL|
|§4.1(5)|指纹与撤权、cancel例外、pull只审计|原closeAll/permission机制、原cancel受guard源码|设计方向PASS；历史读未涵盖F1；未来实施NOT_RUN|
|§4.2(1)|不能机械证明自由文本零信息流|CE01+人工确认局限明示|PASS局限；B1从未读取保证F1 FAIL|
|§4.2(2)|已发字节不可追回|spec及撤权原图|PASS|
|§4.2(3)|异步云端claim取消/进程UNKNOWN|Demo撤权/cancel与原协议|PASS限定设计，真实平台NOT_RUN|
|§4.2(4)|Provider/人复制边界不变|规格明确|PASS|
|§4.2(5)|平台保护不借外派扩权|原Profile/工具注册|PASS描述；mac实机NOT_RUN|
|§5 A/B/C|清楚需求满足、角色、代价、数据边界|对比表和compare实际渲染|方向PASS，B1理由/D05矛盾F1/F2 FAIL|
|§6.1|旧合同差异不偷偷放权|guard原合同保留；未来修改标待确认|PASS范围；历史及完整预览F1/F4 FAIL|
|§6.2 Host|只治理环境/权限不代专业判断|原接缝+设计映射|PASS方向|
|§6.2 Agent|内部自主方法/查询，无强制顺序|普通读零审批；B2禁propose有动机|PASS原则；B1先决条件F1|
|§6.2 Pi|原owner/runtime/SDK原包|agent boundary PASS，版本锁未变|PASS设计；官方归档完整比对未单跑UNKNOWN|
|§6.2人操作|一次确认/普通查询零审批|正常/内部/取消实走|PASS主链；D05/D06选择F2/F4需准确|
|§6.3 IN01–07|Interface3、owner/profile、精确改动范围|文档接入及原Host|PASS设计范围|
|§6.3回退1|A保留安全收口|spec加法开关|PASS概念；产品NOT_RUN|
|§6.3回退2|旧数据保全≠旧内容当前读权|原work-read返回旧goal|F1 FAIL|
|§6.3回退3|不撤回CE安全加固|spec方向|PASS设计；产品NOT_RUN|
|§7 D01|路线选择具体|A/B/C正常图/文字|待用户决定；B1依据F1|
|§7 D02|B1/B2真实边界|B1拒allowlist/B2空表实走|F1 FAIL资格；选择未取得|
|§7 D03|恒零/可外发定义/受批汇总区分|D03-1仍可勾定义并发布|F3/F4 FAIL；选择未取得|
|§7 D04|原authority开关且普通读不加审批|C关闭开关后B2仍可外派|F4 FAIL演示作用范围；选择未取得|
|§7 D05|只读/可控写工具语义准确|原review新增一次network control|F2 FAIL；选择未取得|
|§7 D06|显式/自动取消残余准确|D06-B仍需手动cancel|F4 FAIL演示；异步局限PASS；选择未取得|
|§7 D07|owner例外/统一纳入差异|建设owner警示实看，D项不驱动行为|F4限定演示范围；选择未取得|

## 任务清单全部P/M及未来E

| 项目 | 本阶段完成条件/实际证据 | 结论 |
|---|---|---|
|P01|原领取/来源/环境/版本/固定三件，inputs/哈希|PASS原历史身份；latest main本轮另核|
|P02|权限/owner/全出站面准确，source+CE02对照|FAIL F1/F3|
|P03|反例因果与边界，原6/6和对照日志|FAIL F3；6/6不抹除证据限制|
|P04|可决策spec/tasks/四原则/回退|FAIL F1/F2|
|P05|适用可点Demo+三宽亮暗/权限/预览|布局PASS，F4内容/决策一致性FAIL|
|P06|独立复核/检查/完整候选/交接|本轮完成；结论REQUEST_CHANGES；原作者所记旧PASS保留不沿用|
|M01|所有结论准确且未知诚实|FAIL F1/F3；latest-main原CE另FAIL并已解释|
|M02|src/tests/锁/v0.5零修改|PASS|
|M03|浏览器三宽亮暗/焦点/无溢出|PASS实际基本视觉与键盘；不包含F4语义|
|M04|交回SHA/停写/检查|PASS身份/交回；完整设计通过FAIL|
|E01|当前未授权安全收口产品修改|NOT_RUN；F3先厘清保护域/预期|
|E02|当前未授权Host-only绑定|NOT_RUN；latest-main repositoryFact需纳入|
|E03|当前未授权准入/工具面|NOT_RUN；F1/F2阻断设计|
|E04|当前未授权指纹撤权|NOT_RUN；F1/F3澄清历史读与完整因果|
|E05|当前未授权生产UI|NOT_RUN；F4设计先齐|
|E06|当前未授权回退|NOT_RUN；保全不等于再准入|
|E07|当前未授权产品全回归|NOT_RUN；本轮只跑必要原合同与反例|
|E08|未来产品独立/截图/PR/CI|NOT_RUN阶段不适用，不是要求本轮实施|

## 未来MPD逐项设计可验性与当前边界

| ID | 正向/负向预期及本轮证据 | 本轮结论 |
|---|---|---|
|MPD01|合格外发候选/未授拒；普通内读不误伤|F3权限域须重写；产品NOT_RUN|
|MPD02|实时scope/缓存无旧true|源码线索明确；完整内部旧缓存利用UNKNOWN；产品NOT_RUN|
|MPD03|Host绑定不授个人工具，服务路由403|现guardCE02/06 PASS；新绑定NOT_RUN|
|MPD04|窄Host传输/越owner或未grant拒|CE03仅主动授port能力例；新模型NOT_RUN|
|MPD05|B1资格/B2人工/无自动填；历史迁移|F1缺失；产品NOT_RUN|
|MPD06|完整canonical预览/改字零出站|CE01改字拒PASS；Demo完整预览F4 FAIL；产品NOT_RUN|
|MPD07|撤权所有新副作用拒/cancel保留|F1读资格需补；完整真实Host因果UNKNOWN；产品NOT_RUN|
|MPD08|准确保全不执行/旧读重核|原端口10/10限定PASS，F1旧历史读缺口；新受限路径NOT_RUN|
|MPD09|普通/owner D07不退化|现owner例外PASS，未来选择NOT_RUN|
|MPD10|三宽亮暗/键盘/无死循环/用户产品图|合成基本布局PASS；F4语义FAIL；真实产品图本阶段N/A|
|MPD11|普通读零审批无连接仍内部可用|现普通语义read/CE02正控及Demo内部PASS；新产品NOT_RUN|
|MPD12|原SDK/Runtime/所有消费者兼容|boundary及选择原合同PASS；完整产品回归/官方归档逐文件NOT_RUN|
|MPD13|回退后历史保全/cancel可达，不重写|设计可选字段/开关方向PASS；F1再准入缺口；产品NOT_RUN|
|MPD14|不能以零摘录/当前deny证明无旧泄漏|F1/F2/F3 FAIL设计|
|MPD15|平台与真实未测诚实|NOT_RUN标记PASS；本文同样分列|
|MPD16|最终工程门禁齐全|NOT_RUN未来阶段；当前不PR/不合并|

## Demo与冻结v0.5逐项映射

| 页面/交互 | 冻结预期→候选实际 | 证据/差异/结论 |
|---|---|---|
|主壳|v0.5 180rail/58top/任务310右栏→候选沿用|两套实际截图/DOM CSS，PASS限定骨架|
|任务四页签|对话/报告/草稿/外部协作→候选四tab|browser-review脚本实际操作；PASS|
|普通内部|无连接也不外派可继续→A/B有直达按钮|A内部零work，PASS|
|抽屉|v0.5 540右抽屉/窄屏全宽→候选540/390|drawer各宽亮暗截图/inert/Escape还焦，PASS|
|披露|内读≠外发、零摘录可行→候选默认0可选定义|默认PASS；D03-1行为F4 FAIL|
|完整出站|原模板准确可看→候选手工精简正文|parser可过不等于renderer全体，F4a FAIL|
|账户/仓/额度/期限|v0.5授权清楚→候选精简表单/固定合成值|作为固定合成例可用；完整预览缺字段F4a|
|自动核验|v0.5 autoResume默认true可关→候选只有手动模拟核验，autoReview字段false未用|未来产品须沿原合同；未演示边界不清，不能声称该分支通过|
|进展|不轮询/显式pull，云端与本地分开→候选有|notAutoPulled检查+截图PASS合成|
|核验|读正文/接受补充/控制，非正式资产→候选模拟核验并reason剥离|原端口实跑/图PASS事实；D05只读F2 FAIL|
|撤权|冻结/不可追回/进程UNKNOWN/cancel异步→候选有|撤权/cancel确认图PASS固定D06-A；D06-B F4 FAIL|
|方案A/B1/B2/C|仅新设计适用→四scheme可操作|A/B1拒/ B2空人工提示/C权责开关PASS固定组合|
|建设owner|旧合同例外→新增警示|construction-owner图PASS固定D07-A；D07-B没有生效限定|
|compare/setup|新设计专用→三宽亮暗可看/移动菜单返回|正确实际nav重跑18图无整页溢出，PASS|
|失败/恢复|v0.5原FAIL/UNKNOWN保留、网络失败恢复→候选只明确拒绝态/模拟恢复绑定|没有新网络失败控件；原产品失败链本阶段NOT_RUN，不凭正常pull模拟声称完整失败回归|
|草稿/取消/返回|原草稿保留、取消零外发、不串状态→候选独立键/allowlist单独draft|作者脚本+独立取消零work/Escape，PASS限定；Case准确返回沿用冻结未新增，N/A|

v0.5 AB01–21本轮保持原字节，并按影响复核：AB01/06/07/15/16/17/18/19直接受新设计影响（以上F1/F2/F4，不宣称通过）；AB02–05内部MCP与资产读取原合同保留，原受限直接工具不因新外派扩权；AB08–14/20云端发布/传输/保全/原Agent真实业务工程链并未在本阶段重验，NOT_RUN；AB21完整产品截图/CI/合并是未来门禁，N/A本阶段。冻结tasks P01–P04的历史勾选不重新当本候选的通过；其P05/P06、E01–E12/L01–L04及最终D01–D04属于原一期/未来工程与延期范围，本单未扩大授权。
