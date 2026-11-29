# Issue #155 独立 UI 复核：不通过

复核者：Codex 子 Agent `/root/issue155_ui_review`，独立于候选作者。候选 `be15a589b8e099d3073bca3ae88094b22ceed135`；三个冻结基准为 `2f6013fd759ebac5b37999c82817e3461a245107` 的 `spec.md`、`tasks.md`、`ui-demo.html`，辅助读取同提交 `ui-mapping.md`。已读取三个基准并独立导出 [expectations.md](expectations.md)，随后用真实渲染与源码核对；过程顺序限制见末节。身份、输入SHA256、隔离构建资产hash见 [input-manifest.json](input-manifest.json)。本轮为PM首审，未采信作者“二审”的阶段说法。

## 结论及需返工项

**本候选的实际UI不能通过冻结方案验收。核心原因不是缺真实账号：真实产品在本地合成绑定下确认授权后停在“准备发布”；UI授权不可能包含任何资产，已验证的可选执行方式也没有接线。** 未对真实Provider、GitHub、WorkBuddy、业务API、设备或公网调用。浏览器仅访问4185真实Host和4186冻结Demo，其他源请求一律abort。

1. **P1：确认外派没有启动原Agent或发布流程，正常路径停在准备。** `ExternalDispatchDrawer.tsx:49–68` 只POST授权，`App.tsx:1333–1338`回调只切页/提示，没有原任务消息/外派Agent工作。实际点击“确认外派，范围内自主推进”只产生一个 `/external-dispatch/authorize` POST；1.5秒后真实Host回读 `status=authorized, publications=[], claim=null, deliveryCount=0`。工作页宣称“我正把已确认的目标…整理”，但仅有查看/取消/暂停入口，无推进/发布动作。证据：[authorize-checks.json](authorize-checks.json)、[authorize-network.json](authorize-network.json)、[授权后真实产品](screens/product-authorize-no-publication.png)。违反spec§1/3/10、AB03/AB12/AB16、E01/E02/E04/E06/E07。根Agent另核后端装配；本报告不把观察等待1.5秒当无限等待证明，源码无启动调用是决定依据。

2. **P1：所有真实Task授权资产恒为空。** `App.tsx:1328`固定`assets={[]}`，没有从真实项目/Studio合格目录读授权候选。真实抽屉没有一个资产控件，出站grant `assetRefs:[]`，后续资产页只能显示“本次未授权外部读取任何资产”。冻结Demo含可缩小的精确版本语义/指标/方法等资产，并以原实例MCP为核心。当前传参使任何有资格资产也无法通过实际UI选择，不能用本合成项目未设资产解释恒空实现。证据：[授权抽屉真实产品](screens/product-1440-light-authorize-bound.png)、[真实资产页](screens/product-1440-light-assets.png)、[冻结抽屉](screens/demo-1440-light-drawer.png)、[authorize-checks.json](authorize-checks.json)。违反spec§3/10、AB02/AB03/AB16、E01/E03/E06。

3. **P1：可选WorkBuddy“验证后主动选用”路径不存在。** `App.tsx:1321–1340`从未传`workbuddyReady`；`ExternalDispatchDrawer.tsx:89`固定`value="github"`且`onChange`空，即使补一个true也不能保留选择。grant类型/POST没有模式字段，实际抽屉永远显示WB禁用。正确的“未验证禁用”负例通过，不能覆盖验证后选用正例；本结论来自真实DOM加确定的静态接线，不伪称已做实号联调。证据：[authorize-checks.json](authorize-checks.json)的mode、[真实设置页](screens/product-1440-light-settings.png)、源码上述行。违反spec§3/10、AB03/AB16、E05/E06。

4. **P2：授权modal没有接管键盘焦点，Tab可操作遮罩后背景。** 打开后`activeElement`仍为背景“通过GitHub外派”；按一次Tab后是背景“打开报告↗”，两者`closest('[role=dialog]')=null`。真实modal虽然声明`aria-modal=true`，但只有Escape监听，无初始焦点/圈定/背景inert。关闭Escape能保留原按钮焦点，不能补足打开时键盘不可达。证据：[authorize-checks.json](authorize-checks.json) `focusOnOpen/focusAfterTab`；`ExternalDispatchDrawer.tsx:41–46/70–75`，只读快照也使用同类结构。违反spec§10、AB16、E06。

5. **P2：冻结布局与导航差异未获本复核确认。** 冻结映射明确180px日常侧栏，实际Task页1440及1024均252px；冻结Task有顶级标题/原归属横条及“任务对话／报告与成果／保留的草稿／外部协作”四入口，实际是三tabs“任务对话／结论报告／外部协作”，任务标题处在主列内，草稿转右侧卡入口。原产品的四步TaskWorkflow也占据冻结Demo没有的主列上部；1024实际四步卡发生逐字狭窄换行。不是要求合成人名/固定回复相同，而是未按批准的同视口信息层级、区域和导航骨架实现。证据：[viewport-checks.json](viewport-checks.json)、[产品1440关闭文件栏](screens/product-1440-light-task-closed-files.png) 对 [Demo1440](screens/demo-1440-light-task.png)、[产品1024暗](screens/product-1024-dark-task.png) 对 [Demo1024暗](screens/demo-1024-dark-task.png)。违反spec§10/AB16、E06；应对齐冻结方案或提交明确差异决定，不能写成完全同构。

## 独立实跑与覆盖矩阵

以下都以冻结`2f6013f`为基准；“部分通过”只指已实测子项，不能作为整条PASS。

| 基准条目 | 预期 | 真实入口/代码 | 实跑证据 | 差异及结论 |
|---|---|---|---|---|
| spec§1–3、AB01、E01 | 六类Task保留内部选择、缺全部外配仍可用、零外派动作 | 六真实Task路由，TaskWorkModeCard→choose-internal | checks.json的5用途网络/原草稿；authorize-checks.json新增analysis内部Task回读works=[] | **选择/保留草稿子项通过**。五原任务+另一个未配外部analysis共六用途，仅本地choose-internal，未调用模型；实际内部模型执行由根Agent的合成Provider回归核，不能本报告冒PASS。 |
| spec§3、AB02、E01 | 默认GitHub、取消零动作、一次必要范围准确确认 | 实际授权Drawer、真实Hostauthorize | product-1440-light-drawer.png、authorize-checks.json | 默认GitHub/缺仓库禁用可见；确认只落账；资产恒空，执行者固定generic-agent、片段固定任务名、禁做字段为空，缺模式真实接线。**不通过**。 |
| spec§3、AB03、E02/E03/E05 | GitHub独立闭环，WB未验证禁用且验证后可选 | 实际授权/外派页/设置 | authorize-network.json、authorize-checks.json、product-1440-light-settings.png | WB未验证禁用正确；GitHub无自动推进，WB正例不可达，MCP未装配。**不通过**，与未做E08实号无关。 |
| spec§10、AB02 | 只读授权快照可回看，不重新授予 | 查看本次授权→ExternalGrantSnapshotDrawer | checks.json snapshot.editable=0；product-1440-light-snapshot.png | 真实grant基本字段可查、无可编辑控件，**子项通过**；mode资源字段硬编码且未完整资格/异常复核，整体不冒PASS。 |
| spec§10、AB12、E04 | 工作/资产/交付分开显示准确事实 | ExternalWorkPanel/ExternalAssetAccessPanel/ExternalDeliveryPanel真实Host读取 | product-1440-light-authorized-work.png、product-1440-light-assets.png、product-1440-light-delivery.png；checks.json | 三页可达、空事实不伪接受；资产为空且核心卡住。接受/需补充/迟到/UNKNOWN完整状态未在本轮产品逐项注入，**部分通过/其余待验证**。 |
| spec§2.1/4/10、AB01/AB12 | Case四页签/准确事项/手选范围、共享项目不串来源、返回保留草稿/焦点 | DailyCaseProjects.tsx、App.tsx CaseBoard接线，只读静态核 | 独立冻结Demo已渲染case/projects/current并留DOM/截图；实际Case合成链未搭建 | **待验证**。未用作者组件测试代替真实Case路径，不宣称准确来源/返回链PASS。 |
| spec§9/10、AB14 | 暂停/恢复/取消区分本机续接与外部未知 | 工作页按钮及原Task | product-1440-light-authorized-work.png、checks.json工作页 | 入口与真实词义可见；本轮未改变外部状态核完整取消/重启/迟到，**待验证**。 |
| spec§10、AB16、E06 | 1440/1024/390亮暗可读、抽屉窄屏全宽、无页面横溢出 | 六视口主题真实Task/Drawer、冻结Demo同视口 | screens/product-{1440,1024,390}-{light,dark}-{task,drawer}.png及对应demo；viewport-checks.json；真实DOM/CSS骨架json/html | 各实测页scrollWidth==viewport，Drawer540px/390px正确，**尺寸/横溢出子项通过**；冻结布局有上述P2差异，不能把截图集合写成一致性PASS。 |
| spec§10、AB16、E06 | 键盘、Escape、焦点与失败恢复 | 授权modal、Task草稿、外派摘要读取 | authorize-checks.json、recovery-checks.json、product-390-ledger-error.png、product-390-work-mode-lower.png | modal焦点**不通过**。单次读取abort后“重新读取”恢复真实Host、原草稿不变；Escape关闭、查看草稿聚焦原textarea，**这些恢复子项通过**。 |
| E06编码前阅读/官方包及公共消费者 | 作者编码前真实Demo阅读及正式依赖/消费者回归 | 本次仅独立复核，无作者实施 | expectations.md、demo/dom-*.html、css-skeleton.json、product-task-css.json等证明本复核实际阅读 | 作者开工时间/回执、官方包/公共消费者由根Agent证据核；本子任务**未核定**。 |
| E07/AB18 | 三冻结基准独立复核、真实核心集成、用户截图确认、PR/CI | 此报告及根Agent整体审核 | input-manifest.json、本报告、真实Host/浏览器截图 | UI复核**不通过**；用户截图确认/PR/head及main CI**未到执行/不在本子任务完成范围**。本报告不能授予开PR。 |
| E08 | 另授权真实账号/公网/设备及专业体验 | 无 | 网络只允许本地两端口 | **未执行**；不作为核心失败的借口、不标已联通。 |

## 环境、复现、保全及限制

真实入口`http://127.0.0.1:4185`，冻结Demo`http://127.0.0.1:4186`。Node25.9.0，Chromium真实headless浏览器。`build-ui.mjs`复用候选esbuild，以绝对entry/absWorkingDir读取候选源，输出全部写本目录dist，并按原`static-ui.ts`要求stamp真实commit/tree/每资产hash。未调用生产构建脚本覆盖候选dist。Host命令见host.log对应启动：

`node scripts/start-host.mjs --data-root=<本目录>/host --projects-root=<本目录>/projects --ui-root=<本目录>/dist --port=4185 --ui-port=4185`

数据均为本目录合成根。经真实Host HTTP创建项目、六类Task及草稿；两个授权复现场景以`bind-synthetic.mjs`/`check-authorize.mjs`只在隔离project.json种入格式正确的合成GitHub任务绑定，没有配置真实凭据/假称远端已核验。其目的在完全无外部调用下观察真实组件的本地授权和后续调用；全部`/authorize`、摘要和页面仍走真实Host。源码、测试、spec、冻结证据只读。

已实际查看原图：1440亮Task/Demo/授权、产品授权后work；1024暗Task双方；390亮Task双方及390暗Drawer双方；另查看各新页与恢复图。DOM/CSS不靠innerText替代：保全冻结和产品实际page.content、实际computed grid/rect/colors、并直接读取相关源码CSS。截图来自真正候选组件和Host，无注入样式/临时仿制页面。

保留脚本早期失败：seed.mjs初次误用PUT draft404（已按真实PATCH/text纠正）；ui-check.mjs初次等待错误资产页class/设置按钮，继续脚本Demo主题label改变后locator失败、APIRequest GET缺管理header被拒。对应ui-check.log/ui-check-continued.log/checks.json原失败未删；定向`check-authorize.mjs`使用正确管理headers重新核summary，定向viewports/recovery脚本用已观察真实DOM重新跑，独立正确输出见authorize-checks/viewport-checks/recovery-checks.json。上述是验证脚本错误，未当产品FAIL。

过程顺序限制：spec/tasks先读，准备隔离构建时已阅读构建入口和部分Task接线，随后才完成冻结Demo浏览器/DOM-CSS阅读和预期文档固化。因此不宣称严格满足“全部三基准读完并先固化预期，再接触实现”的顺序；本报告保留这一限制。全部P1结论仍有冻结基准、候选源码、独立真实Host/浏览器证据，不基于作者PASS或作者截图。

本目录证据由根Agent接收/保全；根Agent已在协作消息确认实际看过主要1440截图。全部文件均在共享workspace可读，不把作者截图或仅路径当访问完成。未关闭Host/未清理唯一副本；后续由根Agent按保全安排处理。
