# Issue167 二审固定完整候选独立复核：不通过

复核者：Codex `/root/issue167_r2_final_review`，未参与本完整候选任何部分的实施。复核模式为非作者最终复核，源码/测试/规格/旧证据只读；新副本、脚本、缓存和本报告仅写 `/workspace/issue167-r2-independent`。2026-12-01。

**受验完整候选 `817851c221076579a324286b4cef8bb69128e4d9` 不通过，存在一个已证阻断 F1/P2。** 原首审可见性漏洞及旧失败误归属已修，但真实官方 Pi 的工具参数预校验失败没有进入新增结构化错误适配，界面仍可能漏报本轮失败，甚至用同轮先前成功背书。PM已收到反例并另建修正工作树；本报告不随未来修复追改为PASS。

## 固定身份与读取依据

- 源：`/workspace/OptraCall-167-pm`，开始及manifest检查均817851c、clean。原R1候选00f43d3与最新main52024598549d400f12a2d693ab17897dd76f7edb无冲突合并。完整main→817差异逐读，包含产品18文件、直接测试8文件及全部本变更记录/历史证据，不只看最后修复提交。
- 隔离源：`git archive 817851c`导出，1336个相关源码/测试/脚本/配置/规范文件逐blob比较均一致，详见[manifest](manifest.json)及[source-files](logs/source-files.json)。测试脚本另放副本`.local`，不计作产品变更。
- 实际浏览器运行：Node25.9.0；系统Chromium headless＋已装Playwright `/opt/codex/cua_node/lib/node_modules/playwright/index.mjs`。执行环境`ccarenv_b64_Y2NhcmVudl9iYjdlNzcyZjdlNzA4MTkxOTZiZjY0YzNmMjkzNmIwNg`。实际production前端由未改动`scripts/frontend.mjs build`构建，原`scripts/stamp-build.mjs`记录817851c、tree与各bundle hash，build原件在`source/dist/optracall-build.json`及manifest。
- 真产品入口是隔离 `createHost({staticUiRoot:.../dist})`，不是仿制页面或Demo替代。原HTTP/API、可信连接核验/任务绑定、RemoteServiceBackend/MCP schema/权限、Agent/官方Pi SDK、native持久化、原React组件全部实际运行。Github身份/元数据上游用回环HTTP合成服务；Provider用原公开测试夹具startToolProvider，绝无真实模型；所有非白名单外部请求拒绝。
- 云端receiver readiness在UI夹具中明确注入`ready:true`以隔离本题；这些截图**不证明真实接单器就绪**。#166实际读取/ready接缝另由目标suite核验，不安装workflow/改权限。
- 已读根AGENTS、工程规范v1.18完整适用部分、IN01–07和agent-session-integration说明、Issue167正文/7条最新评论、冻结v0.5 spec/tasks/Demo/demo-guide、本变更spec/tasks/result；再读完整差异、作者RED/GREEN/报告与首审原始反例。Issue原始读取保存[正文](issue.json)、[评论](issue-comments.json)。先据基准导出[预期](expectations.md)，再检查实现并形成[逐项矩阵](matrix.md)。R6明确优先于历史R1/C02“覆盖客户端值”的旧描述。
- 冻结输入7cc59ea57d16848667d3f743d37c743dfb5650d1摘要实算：spec `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`；tasks `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`；Demo `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`。冻结原件在`frozen/.../v0.5`，未改字节。

## F1/P2 阻断：真实 SDK 参数错误不归属本轮

位置：`src/agent/project-session.ts:628`的严格工具schema；`src/host/ui/external-proposal-state.ts:55–64`只从结构化payload提取requestId，无法处理SDK在Host port前产生的失败。

独立反例一：原ProjectAgent、官方Pi1.4.0、原外派port、合成Provider实际调用`external_work_propose`，提交goal/scope/forbidden/deliveryCriteria但不提交summary。SDK正常拒绝必填字段，portCalls=0；native实际保存`role=toolResult, toolName=external_work_propose, toolCallId=call_1_0, isError=true`，内容为SDK Validation failed，`details={}`。原run marker和lastRun均为`actual-sdk-missing`。helper因payload非JSON/无requestId跳过，返回`none`，应为本轮`failed`。

独立反例二：同一个真实run，先提交完整参数成功，再提交缺summary参数失败。两条真实toolResult先后保存在同一native；portCalls=1，第二条为SDK错误。helper跳过最后错误，返回第一条建议的`current`。这直接违反“成功后再失败不得冒充新成功”，不是人工数组、跨task或不可达迟到序列。

- 可复现源码：[sdk-missing-summary.mjs](source/.local/sdk-missing-summary.mjs)、[sdk-success-then-missing.mjs](source/.local/sdk-success-then-missing.mjs)。在隔离副本根运行`node .local/<脚本>`，两个断言均exit1。
- 原输出：[缺summary日志](logs/sdk-missing-summary.log)、[同run先成后败日志](logs/sdk-success-then-missing.log)，对应JSON保存snapshot消息与原lastRun。
- 原native分别在`sdk-missing-summary/sessions`、`sdk-success-then-missing/sessions`；原字节/hash/mtime见[native-manifest](logs/native-manifest.json)，未修改SDK、schema或原JSONL。
- 真实生产入口同样复现：先成功建议→新轮不准备→缺summary，右侧卡仍显示旧建议stale，没有本轮失败code/field，见[实际图](shots/product-sdk-missing-summary-1440-light.png)及[DOM](shots/product-sdk-missing-summary-1440-light.json)。同入口summary单空格（通过SDK minLength后被Host拒绝）能够显示结构化失败，见[对照图](shots/product-structured-failure-1440-light.png)，证明是预校验接缝漏覆盖。
- 现有tests/external-proposal-state.test.ts缺summary测试直接调用port，证明不了真实SDK必填校验路径。作者总PASS及既有变异检出不覆盖这个反例。

最小修正建议已交PM：复用已有`presentContextMessages(messages, branchEntries, sessionId)`只读投影，从同一native准确branch中的原optracall.run started/settled和匹配assistant.toolCallId/name为toolResult提供可信run归属；当前缺字段错误可由原匹配调用参数定位。无界/错会话/settled后/缺匹配不能猜，不解析SDK错误正文中的参数全文作为可展示文案。保持严格schema、官方原包、原native不写回。修后须重新固定完整候选，重跑真实SDK的缺必填/先成后败/失败后自修成功与旧run/错task/历史重开边界，再独立受影响复核。

## 已通过的本次范围

1. **准确可见性门禁**：authorize拒绝private↔public、known↔unknown、unknown↔unknown、缺seam/403/离线/空/错shape；门禁先于企业关联、grant/work创建。独立8项探针额外核企业关联写入0、grants/works空、transport0，以及public稳定发布一次、public→private/unknown发布拒绝且publication空。详见[independent-privacy-02.log](logs/independent-privacy-02.log)。publish前复核与旧legacy合同、精确绑定仓元数据scope/query保护均通过目标验证。
2. **真实拒绝与恢复UI**：private预览→确认时public→409→同抽屉自动重读展示public→用户再次明确确认后才创建1条authorized work。拒绝阶段works=[]，字段保留，没有自动发布/重放；[拒绝后图](shots/product-drift-refused-reread-public.png)。unknown/403如实未知，旧连接缺search_repositories给明确重新核验提示，六宽亮暗拒绝均零work。
3. **连接刷新**：实际点击ServiceConnections断开、确认断开，两张卡同页变未配置；事件后无MCP tools/call及模型。显式核验时合成身份label变更，两张卡同页都更新；核验本身进行6个身份/目录协议请求，0进度工具/0模型。截图[断开](shots/product-connection-event-actually-disconnected.png)、[核验账号变化](shots/product-connection-event-verified-account-change.png)，日志browser-disconnect-results/browser-refresh-results。Drawer的本地GET按Host读取有限repo元数据，并非GitHub工单进度查询；迟到/任务切换由sequence＋Abort与真实服务返回前资格复核覆盖。
4. **额度及控制边界**：本入口没有自定更低策略输入，显示默认1 work/24h即实际提交策略，费用未知、未伪造剩余；UNKNOWN及已取消历史额度回归通过。control沿原确定性renderExternalWorkControl，不接收任意body/新披露，不发送本地review原reason全文；其取消/补充/核验控制与新披露publish分权保持原合同，本题没有擅自把可见性gate扩展到取消安全动作。
5. **main166/169接缝**：整合保留settings真实repository范围、显式receiver-check、canonical空树精确404特例及其余错误失败关闭；未发生冲突丢改。native reader与main字节一致，原O_NOFOLLOW/元数据/预算/只读parser与精确Mac系统别名约束保留。Linux实际Task保存/重开/准备建议，原native身份保持；Mac实机2项SKIP明确NOT_RUN。

## UI实际查看及差异

本人以真实Chromium实际操作冻结Demo与817产品。Demo24张（task/drawer/preview/settings三宽亮暗）；产品包含四态public/private/unknown/403×三宽亮暗24张、preview6张、settings6张、current/stale/Host失败/SDK失败、drift拒绝/重读/再确认、旧连接提示/拒绝12张、实际断开/核验/草稿返回。每图旁JSON记录URL、视口、时间、DOM、box/CSS与overflow；[截图hash清单](logs/screenshot-manifest.json)，独立运行记录browser-results、browser-old-results、browser-disconnect-results、browser-refresh-results、demo-results。

已实际查看原图，重点并排核1440亮/1024暗/390亮暗的Drawer/preview/settings、unknown/403/旧连接、失败及drift图。桌面540px、390全宽，固定头脚及正文独立滚动，四段/企业/仓库/账户/材料/期限/自动核验/快照层级保留。24次Escape都返回原“通过GitHub外派”触发；六宽亮暗Tab末→首、ShiftTab首→末圈定；设置返回原Task保留未发送草稿。所有测量无整页横向溢出。

差异不藏为“完全一致”：生产主题沿当前main产品令牌；Drawer窄屏footer继承main的两行（主要确认全宽），冻结Demo为单行且按钮内折行；生产设置继承main分类导航与四卡2×2，Demo是3+1页布局。生产CSS/导航在本题main→817无变化，内容数据为真实可信合成绑定与零摘录，不搬Demo虚构资料。以上作已存在差异明示，不能以本复核宣称逐像素一致或用户已接受。R6拒绝错误仍在正文下方，页面可能需滚到折叠线后才看到，本次图是实际滚动后的原产品，不注入样式；此为既有可用性建议，未单独升级为本题阻断。

## 命令结果与失败分类

|独立运行|结果|证据|
|---|---|---|
|11个事实/状态/port/设置/服务/alias目标文件|128 tests /126PASS/0FAIL/2真实MacSKIP|logs/targeted.log、exit|
|5个control/disclosure/security/Host dispatch/resume文件|42/42PASS|logs/control-and-quota.log、exit|
|166/169直接接缝5文件|61/61PASS|logs/main166-169-seams.log、exit|
|独立可见性/企业零副作用/public发布探针|8/8PASS|logs/independent-privacy-02.log、exit|
|真实官方SDK缺summary、同run成功后缺summary|2/2预期失败检出，均exit1|logs/sdk-*.log/json/exit，原native|
|check:agent-sessions|PASS，exit0|logs/session-boundary-02.log、exit|
|production frontend build +原stamp|成功，817851c|source/dist/optracall-build.json，manifest|
|npm audit --audit-level=high --json|exit0；high0/critical0/moderate2|logs/audit.json、exit|
|8个官方Pi/MCP包逐文件与registry归档对照|3231文件无差异，lock integrity全匹配|logs/official-package-compare.json、official-pi-compare.json；official原tgz|

合计目标行为检查239项：237PASS/2SKIP；SDK新增真实验收反例另外2FAIL。未因定向PASS宣称全量或产品验收通过。不重复作者原R1未变的全量；PM另在817跑完整check，须由PM按其实际日志/退出码单列，不冒充本复核独立全量。

所有失败原样保留：

- `sdk-missing-summary`、`sdk-success-then-missing`为产品已证FAIL F1，不是夹具故障。
- boundary首跑因隔离副本借用node_modules软链触发项目实际解析目录检查，exit1；复制原干净模块为副本内普通目录后重跑PASS。无改包/削弱边界；初始失败日志保留。包逐文件对照另证原实现。
- `browser-01`夹具申请collaborate但只发现read工具，真实权限门禁拒绝；改夹具所需read范围后继续，未放宽产品权限。
- `browser-02`全部产品路径完成，最后记录metadata误请求Host未支持`/optracall-build.json`得404；已从真实dist原build读取身份，partial与原FAIL保留。文件名`product-connection-event-disconnected`实际上只打开断开确认框，不能作为断开完成证据，正确完成另图`...actually-disconnected`。
- `browser-supplement-01`已完成真实断开及草稿返回，随后误用`GET /api/service-connections/github`得404；原合法status/store读取修正后old能力场景完成。原FAIL保留。
- `demo-01`选择器误写`dialog[open] .drawer`超时，实际class在dialog自身；改正确选择器后真实Demo24图完成。不是产品FAIL。
- `independent-privacy`首跑错误使用.mjs承载TypeScript导致解析失败；保留后用.ts原生strip types执行8例PASS，无改断言。

## 四原则、IN01–07及官方依赖

Host新增内容仅可信仓事实/权限/额度/状态治理，业务提案文本仍由原Agent准备；没有新增专业流程或Host模型循环。外派不是前置强制，内部、零摘录、取消保留；正常连接变更用原事件自动刷新，旧能力需要显式重新核验是权限边界，不暗增权限。实际Pi工具、同project-tasks/ordinary owner/native及统一生命周期沿用，未增加会话域/队列/并行Runtime。

本完整差异只改SDK工具说明文字，不改SDK源码/对象/方法/原型；Pi1.4.0与MCP1.32.2 pin和官方registry/完整性保持，所有7个Pi包及MCP原发布文件实际对照一致，cross-spawn7.1.0来自#171主线修复，审计阈值不降。边界脚本PASS不替代原包/调用链检查，两者分别执行。

IN01文档/版本已读；IN02 owner/Host能力注入原样；IN03生命周期经原入口；IN04结构/保存与业务差异留原adapter；IN05凭据/连接权限由Host取原可信绑定；IN06新增有限metadata读取是现connector公开read能力，非内部SDK接口；IN07边界脚本和受影响真实Host/Pi/原native路径均核。**符合性专项的生命周期/原包范围通过，但业务结果状态准确性F1不通过，整体不通过。** 对旧run成功晚append的纯人工helper排序序列，未找到正常入口可达证据；真实run在waitForIdle/retireChildren后settle，公共forward按operation.requestId拒绝错代际，因此未将该人工序列另立缺陷。

## 后续及授权边界

817候选保留FAIL。PM可在已授权范围接手修正，不第三次退回；新候选须另给完整SHA、影响分析和独立受影响复验，不能沿用本报告为PASS。所有旧首审FAIL、作者PASS、此次新FAIL及夹具/环境失败分开保全。

真实GitHub账户/实际repo召回、真实模型、私有业务、设备服务/安装/部署、Mac实机均NOT_RUN；未写GitHub、未发消息/Issue/PR、未合并。**用户对最终候选真实产品截图的明确确认仍待**，独立复核、截图文件存在、作者自测或CI均不能替代工程规范第4节开PR前用户确认。此次没有开PR/合并授权动作。

产物由PM可直接读取本目录；报告与matrix为索引，原图/原log/原native/官方归档均保持现场。建议PM保全本目录的报告/矩阵/manifest/logs/shots/probes与原native（不需带node_modules），再按仓库证据规则保存其持久副本；本子代理没有删除或销毁唯一现场。
