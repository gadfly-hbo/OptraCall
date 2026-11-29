# Issue #155 二审独立UI复核：不通过，复核后停住

候选：`2f6907bd0becb7d72ad52187259f051c2e1875a3`，工作树`/workspace/OptraCall-review-155-r2`。冻结：`2f6013fd759ebac5b37999c82817e3461a245107`的spec/tasks/ui-demo，辅助ui-mapping/demo-guide。身份与构建逐文件hash：[input-manifest.json](input-manifest.json)。源码/tests/spec只读，Git状态干净；仅写本目录。没有接修、第三次返工、PR、真实账号/Provider/GitHub/WorkBuddy/业务API/设备操作。

**本轮严格先完成冻结基准阅读与浏览器查看，再接触r2实现。** 先重读spec全部12节及AB01–18、完整tasks，再真实Chromium渲染冻结15页并保全DOM/computed CSS，跑三宽亮暗Task/Drawer与内部/正常授权/WB模拟选用，亲自`view_image`查看全页contact sheet及关键原图；`expectations.md`于2026-11-29 08:34:36 UTC固化，随后才读取r2源码/测试。原型读取证据在`baseline/`、`screens/baseline-*`。父Agent期间发送了待核接线线索，本轮预期仍逐项来自冻结基准，未用作者结果替代独立预期。

## 首审问题复核与仍存问题

**R-U1已修的部分：** 真实Host API从原生合成EnterpriseMaterialsStore/EnterpriseScopeStore取得2条启用、准确版本且合格的资料；真实Drawer默认勾选2条，可缩小至1条，真实POST仅带1条完整authority/id/version/hash。原“所有Task固定空资产”已修。WB未验证时disabled；以明确标注`SYNTHETIC_UI_GATE_ONLY_NOT_E08`的原生工程回执，在该具体connection正确configId下可选`workbuddy`且快照随选择变化，原“永远github/no-op”已修。没有把合成回执称作实号就绪。

**R-U1已修的焦点：** 1440/1024/390亮暗6组打开后焦点均在`#ed-goal`；ShiftTab/连续Tab仍在modal内，背景7/5处inert；Escape关闭并回到原“通过GitHub外派”按钮。抽屉桌面540px、390全宽，页面均无横向溢出。只读授权快照可查且无表单控件。

**R-U2已修的骨架：** Task实际侧栏180px、右栏310px，顶级用途/标题/归属横条和“任务对话／报告与成果／保留的草稿／外部协作”四入口已实际出现；四步任务流程折叠。草稿页用同一真实Task草稿，编辑保存后回任务对话保持新稿。报告与外部协作页也能看到四入口，未沿用上轮三tabs结论。证据：[product-checks.json](product-checks.json)、[1440实际Task](screens/product-1440-task-files-closed.png)、[报告](screens/product-report.png)、[外部协作](screens/product-work-after-authorize.png)。

仍有以下未闭项：

1. **P1 / R02未闭：真实授权仍不是准确的工作片段合同。** `App.tsx:1347`始终`piece={activeTask.name}`；`ExternalDispatchDrawer.tsx:125–138`固定`scope/summary=piece`、`forbidden:''`、允许执行者`['generic-agent']`或`['generic-agent','workbuddy']`、固定deliveryCriteria。实际UI输入“只核对第一份准则，保留跨店身份UNKNOWN；不改生产、不联系会员”，出站记录仍`scope=四店资料一致性核查, forbidden="", allowedExecutors=["generic-agent"]`。界面又陈述“不改生产、不联系客户、不扩范围、不发布正式资产”。没有原Agent提出的准确片段/禁做/真实可信principal集合接入，不能把select/资产可勾选修好当作一次范围授权完整通过。违反spec§2–3/4/10、AB02/AB16、E01/E06。证据：[positive-controls.json](positive-controls.json)、[实际POST](positive-controls-network.json)、[真实资产授权抽屉](screens/product-native-assets-authorize.png)。

2. **P1 / 正式首配主路径仍不可达。** 本轮从`start-host.mjs→host-entry.mjs→runHost`正式入口启动4187，真实设置显示`protected_mcp_endpoint_not_mounted`与`executor_closed_loop_not_exercised`；`main.ts:21–22/48`没有MCP/inbox/probe的配置传入路径。真实UI没有能把受保护入口/认证通用客户端/联合测试配置起来的入口。本轮原UI授权成功仅在本地fake配置下看到准备事实，不能把我们手动注入工程构造器当正式产品已就绪。此项与runtime独立正式CLI结论相同。**同时保留正向改进：** runtime reviewer的[独立合成链](../runtime/independent-chain.json)在明确注入`createHost`配置后，实际原Pi external_work_read/publish→loopback GitHub仅1Issue→原企业资料读→分片交付→续接/review/write_report/settled已通；因此本轮不重复声称“authorize之后没有任何kickoff代码”，也不把自己的loopback:1故意不可用Provider导致的准备态当新产品FAIL。违反spec§1–3/10、AB03/AB18、E02/E03/E07正式可用范围；构造器工程链局部PASS与正式入口FAIL分开。

3. **P2 / R02最少操作未闭：已明确关联企业仍要求手填内部企业UUID。** 原生fixture已经把项目关联到真实合成企业，candidate API正确按该企业返回2条，但响应没有单独企业字段、Drawer读取后只setCandidates/setSelectedAssets；App未传`enterprise`。真实`enterpriseDefault=""`，确认按钮依赖该空字段，界面没有企业名称选择器；我必须把fixture中的`89dbda97-c244-435c-bc8c-73603b46079b`手工填入后才能确认。候选标签也显示此UUID，不显示关联企业名称。不能用复核脚本代用户补内部ID而将正常路径标PASS。违反spec§3/10、AB02/AB16（合理默认、明确企业、无机器ID日常必填）。证据：positive-controls.json的enterpriseDefault、asset-fixture.json、真实授权图；代码`ExternalDispatchDrawer.tsx:77/84/120/132`与`server.ts:4109–4121`。

4. **P2 / R-U1失败路径：资产候选读取失败被静默当成“未提供资产”。** 在原生实际有2条候选的同一项目，仅把本地`/asset-candidates` GET abort；真实Drawer显示“本轮未提供可授资产…不读取任何资产正文”，无alert/重读入口（failureAlerts=0），代码83–85catch直接清空列表。关闭再打开且解除故障后2条候选恢复、草稿不变。应区分真实空目录与读取未知/失败；当前不能定位失败事实。违反spec§10资产问题可定位、AB16/E06失败恢复。证据：[candidate-failure.json](candidate-failure.json)、[失败实际图](screens/product-candidate-read-failure.png)。

5. **P2 / R-U2仍有冻结视觉差异，不认定完全一致。** 1440关闭356px默认项目文件栏后，标题/归属/tabs仍限制820px居中，下面工作区grid却跨整个剩余区；冻结Demo这三个区域与下方grid同边界。默认打开文件栏时主区再次被挤窄。180px侧栏采用了宽度但品牌slogan最后一个“策”独占一行，工作区副标题也换行，冻结同宽没有此断裂；暗色Task使用原普通主题配色而非冻结日常主题。正确记录为“180/310/四tabs/层级已修，若干布局样式仍差异”，不能把尺寸断言PASS扩大为冻结UI全部PASS。证据：product-checks.json及normalized-layout.json的rect；[1440关闭文件](screens/product-1440-task-files-closed.png) vs [冻结1440](screens/baseline-1440-light-task.png)；[1024暗实际](screens/product-1024-dark-task.png) vs [冻结1024暗](screens/baseline-1024-dark-task.png)。

## 三基准逐项矩阵

以下全以冻结`2f6013f`为基准；条目可共享证据。未做的真实Case/全部状态链不以作者测试或冻结Demo冒充实际产品通过。

| 基准条目 | 预期 | 实际代码/产品入口 | 证据 | 差异/结论 |
|---|---|---|---|---|
| spec§1–3、AB01、E01 | 六原Task内部可选，外配缺失零外派动作/草稿保留 | 4187六真实Task→choose-internal | product-checks.json internal6、product-network.json | 只读UI/选择/原草稿子项**PASS**；未发真实模型，不宣称专业内部执行验收。 |
| spec§3/4/7/10、AB02、E01/03 | 准确片段/禁做/执行者/企业/仓库/资产/期限一次确认 | 真Drawer→Hostauthorize | positive-controls.json/network、native资产图 | 真实候选/缩小refs**PASS**；scope/principal硬编码及企业手填**FAIL**，整条不通过。 |
| spec§3、AB03、E02/03/05 | GitHub独立核心、WB默认禁用且正确验证后主动选用 | 正式4187设置/Drawer；工程原生WB回执 | product-checks.json、wb-control.json、settings截图 | 未验证禁用与合成选择正例**PASS**；正式MCP/通用首配无入口**FAIL**；WB实际API未做、不假联通。 |
| spec§4/8/10、AB02/12 | 同版只读快照、工作/资产/交付事实分开 | 真工作→查看本次授权→资产/交付 | positive-controls.json snapshotEditable=0；product-snapshot/assets/delivery.png | 快照/资产入口与真实grant/ref回看**PASS**；delivery截图为加载态，交付内容及完整接受/需补充/迟到/UNKNOWN多状态未由本UI轮实跑，**待验证**；runtime局部链另证。 |
| spec§2.1/4/9/10、AB01/12/13 | Case四页签、准确事项/手选范围、返回草稿焦点、不串Case/native/轮次 | CaseBoard/DailyCaseProjects及Task来源接线 | 冻结15页DOM与图；本轮未搭真实Case数据链 | **待验证**。独立项目Task明确未关联Case，不猜来源；不能据此宣称完整Case返回链PASS。 |
| spec§10、AB16、E06、R-U2 | Task顶级标题/归属/四tabs、180侧栏/310右栏、三宽亮暗 | TaskViewChrome/App、workspace-visual/external-dispatch.css | product-checks.json、6组实际Task/Drawer图及对应baseline图 | 基础骨架/尺寸/无横溢出**PASS**；上述对齐/品牌断行/主题等差异**FAIL（P2）**。 |
| spec§10、AB16、E06、R-U1 | modal初始焦点、inert、Tab圈定、Escape回原触发 | 真授权Drawer | product-checks.json每组openFocus/shiftFocus/tabFocus/inert/escapeFocus | 六宽主题组**PASS**；快照只读可回看，未把所有modal状态自动扩为通过。 |
| spec§10、AB16、E06 | 原草稿跨页保留与正常/失败恢复 | TaskDraftDesk→Task；asset-candidates失败→关闭重开 | product-checks.json草稿前后；candidate-failure.json | 同草稿权威及恢复后保留**PASS**；读取失败无可定位信息**FAIL（P2）**。 |
| spec§9/10、AB14、E04 | 暂停/取消区分本机续接与外部未知、旧请求不伤新轮 | 外协页暂停/取消入口；runtime担当集成 | product-work-after-authorize.png；runtime独立结果 | 本UI轮仅入口呈现，完整取消/重启/迟到场景**待验证**。 |
| E06/AB17 | 编码前Demo实际阅读、官方依赖及公共消费者 | 本轮独立先读证据；root全量check | expectations.md、baseline/browser-reading.json/path-reading.json；源码git状态 | 本UI独立阅读顺序**满足**；作者开工阅读/官方包/公共消费者最终结论由root核，本子任务不冒PASS。 |
| E07/AB18 | 三基准独立复核、真实核心链、截图确认/PR/CI分开 | 本报告+runtime/root审核 | input-manifest.json、runtime/independent-chain.json | 本轮UI**FAIL**；PR/用户截图确认/CI/工程结案未在本子任务完成，本轮无授权继续。 |
| E08 | 真实账号/公网/设备/专业体验另授权 | 无 | 合成本地根和请求拦截 | **NOT_RUN**；不阻断工程合成核验，也不作为正式入口缺接线借口。 |

## 环境、证据、定位失败保全

实际产品由本目录`build-ui.mjs`读取固定r2入口/源码，esbuild生产bundle与真实SHA/tree/文件hash全输出本目录`dist`；没有与root共写r2/dist。正式Host在4187，以`--data-root=<本目录>/host --projects-root=<本目录>/projects --ui-root=<本目录>/dist --port=4187 --ui-port=4187`启动，Node25.9.0。冻结静态4188。Playwright真实`/usr/bin/chromium`，所有浏览器非当前本地产品/冻结端口请求拦截；无真实凭据，Provider为loopback:1合成不可用目标，授权后的完整可用Provider链由runtime独立fixture另核。两者运行身份不可混写。

数据经正式Host HTTP建项目/六用途Task/草稿；原生EnterpriseMaterialsStore/EnterpriseScopeStore种2条启用合成资料及项目真实关联，真实API/真实组件读取它们。GitHub任务绑定只在隔离project.json放合成格式，不假称已核远端账号。WB选择只用原生Store工程合成回执，绝非E08；该回执让本地UI读到ready的选择机制可验，不代表正式配置或供应商可用。

本轮已亲自view_image查看冻结15页contact sheet与关键原图、实际1440/1024/390代表亮暗/授权/原生资产/报告/外协/快照/交付/资产失败图，且保全真实DOM与computed CSS。没有以innerText、作者截图、静态仿制或注入样式代替实际产品。

保留验证脚本原失败：冻结reset回首页后误等Task按钮、模拟单项检查弹出dialog后未关闭导致下一按钮被遮挡；已保留`baseline/path-reading-first-locator-failure.json`及`path-reading-overlay-locator-failure.json`，纠正后正常/WB选择读取完成。positive-controls首次WB回执误用随机configId，使正式Adapter查不到同connection的稳定ID，保留原失败在positive-controls.json；`wb-control.mjs`改用产品公开`workBuddyConfigId`并在隔离数据中纠正后真实UI可选成功，见wb-control.json。前一脚本workTabs用旧aria label所得[]为定位错误，实际截图和新DOM均有四tabs，没有当作产品FAIL。最初normalized关闭文件截图过早拍到启动加载页，原图另存product-1440-task-files-closed-startup-capture.png；normalized-capture.mjs在真实按钮加载完成并关闭文件栏后重截，normalized-layout.json与稳定原图可核。报告/交付早期截图中加载文字仅作已达入口证据，不据此宣称内容状态通过。

本报告和全部原图/JSON/脚本位于共享指定目录，root已实际看过主要产品图。正式Host4187及冻结4188暂保留供接收方回读；没有删除唯一证据。**二审复核已完成，到此停住；未修源码、未安排第三次返工、未开PR。**
