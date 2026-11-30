# Issue155 v0.5 候选 3459 · 非作者独立 UI/交互初次复核

**结论：FAIL；不能沿本候选宣称冻结UI一致性、完整功能验收或PR前截图门禁通过。** 固定时间 2026-11-30T05:35:39.285830+00:00。本报告仅评价下列UI及合成实际Host切片，运行时/云端协议/全量测试由父任务合并其他独立复核。未借作者“UI视觉NOT_RUN”免验，也未把原型或作者测试当实际产品。

## 身份、基准与运行边界

- 源码 `/workspace/OptraCall-review-155-v05`，HEAD `3459f7650e98cc1336132b857416e6746d050055`；复核结束时工作树仍干净。源码、测试、规格、旧证据只读，所有输出/脚本/运行数据仅写本 `ui/` 根。未操作Git、Issue、PR、真实账号/模型/经营目录；无CSS/DOM临时美化。
- 冻结 `7cc59ea57d16848667d3f743d37c743dfb5650d1`：spec `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`；tasks `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`；Demo `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`。完整读取AGENTS、工程§3/§4/四原则、三冻结件及guide；Issue正文与后续决定来自父任务已取回的authority JSON。图谱工具不可用，发现后按授权使用rg。
- 先写 `pre-expectations.md`，后实际用 Chromium 156.0.8078.79 / Playwright 1.62.1 渲染操作。辅助脚本Node24.22.1，真正Host Node25.9.0。PM构建成功后复制dist到本根，构建 `2026-11-30T05:09:47.002Z`、tree `ec0cbf7a9aeadde6e3de44aa89d3b13cb9d6c474`、dirty=false；独立副本与hash在dist-manifest和dist/optracall-build.json，不受后续build替换影响。
- 初始默认实例 `host-fixture.mts` 走真正createHost默认receiver false/null，数据 `ui/data`、项目 `ui/projects`；已停止并保留原资料/原图。随后 `configured-fixture.mts` 在独立 `ui/configured/data` 和 `projects`，注入createHost受审receiver hooks、本地合成GitHub MCP structuredContent，走真实ServiceConnectionManager/原connector/Host拉取及文件保全。**这不是正常runHost可配置就绪，也不是真实GitHub部署/真实账号/模型/专业效果。** 所有外部fetch被阻断或映射到loopback，本地Provider无真实模型；手动拉取期间Provider请求0、connector写操作0。
- 当前可供PM复看：`http://127.0.0.1:51055/?project=77e33e05-4d77-413d-9586-eac5170d1808&task=8f996dc4-436e-4cac-b8c3-e33e2153e2b7` → 外部协作/交付/资产；第二任务为外派提案核对。Demo `http://127.0.0.1:51056/`。精确PID/路径/控制操作在 `configured/HOST_READY.json`。只读查看不会自动拉取；控制端点只是独立fixture更改合成上游，不能当产品功能。

## 发现

### UI-01 · P1 · 资产页仍为旧第三方远端资产页，冻结的内部本地资产页未实现

有工作时从外部协作→查看资产取用；无工作时任务保留卡没有内部资产入口。实际页为“外部读取的是获准依据”，依赖各work.grant.assetRefs并讲受保护对外入口。v2 assetRefs为空，因此无内部目录/准确正文/Skill同包参考/来源图/错误与重试入口。合成企业原资料已由真实披露候选接口读出正文，不能归因于所有资料均为空。

基准：spec §3.1/§4/§9，AB03/05/18，E02/E09，Demo #assets。代码：`src/host/ui/ExternalAssetAccessPanel.tsx:48/53/67/121；App.tsx:1145；server.ts:4313`。原图：[实际产品](screenshots/product-config-assets-1440-light.png) / [冻结Demo](screenshots/demo-assets-1440-light.png)。

### UI-02 · P2 · 默认文件栏压缩工作区，标题/来源/页签与主右栏不同边界

1440首次打开Task默认356px文件检视栏，Task工作区止于x1084；冻结要求无默认文件栏挤压。关闭文件栏后，Task标题/来源/页签仍居中820px，主列与310px右栏延伸到更宽区域。外部协作改为页签在标题上方；交付及资产页完全失去Task四页签/准确来源。1024从宽屏缩窄时文件检视器成为前台层并拦截主题按钮，需用户手动关闭后才能继续。

基准：spec §9，AB18，E09。代码：`src/host/ui/App.tsx:298/1123/1205；external-dispatch.css:181–193`。原图：[实际产品](screenshots/product-task-1440-light.png) / [冻结Demo](screenshots/demo-task-analysis-1440-light.png)。

### UI-03 · P2 · 从Case任务行打开任务丢失浏览来源及准确返回

真实Case→项目与任务→资料一致性核查任务。行中明确关联该Case/事项；打开后banner写“独立打开原任务”“未关联Case”，无返回原事项/范围按钮。只能另开“查看原关联Case”，无法沿此次浏览来源恢复原页签/范围/触发焦点。该行为不应与是否注入Case执行上下文混为一谈。

基准：spec §9，AB18，E09。代码：`src/host/ui/DailyCaseProjects.tsx:90/99；CaseBoard.tsx:236；App.tsx:887–900`。原图：[实际产品](screenshots/product-case-source-task-1440-dark.png) / [冻结Demo](screenshots/demo-case-source-task-1440-light.png)。

### UI-04 · P1 · 云端证明未取得时仍以有效领取语气显示

正常缺省receiverConfig=null的拉取逻辑，在隔离原connector上取得phase=claimed且proofStatus=unproven的投影。页面顶部仍写“已领取，待开工”“云端已确认唯一领取”；证明不可得仅在下方显示。可信资格未证明时不能把该数据当有效领取。构造器注入配置的verified正控另有截图，不据此宣称生产已部署。

基准：spec §6.1/§6.3/§6.4/§9，AB09/10/18。代码：`src/host/ui/ExternalWorkPanel.tsx:50/206/233/279；TaskWorkModeCard.tsx:79`。原图：[实际产品](screenshots/product-config-work-claimed-unproven-1440-light.png) / [冻结Demo](screenshots/demo-state-claimed.png)。

### UI-05 · P2 · 同页工作卡状态与云端状态矛盾

合成可信正控拉取后，顶部/云端卡显示“已领取，待开工”，片段卡仍显示“待领取”；running亦保留旧本地状态推导。工作主状态应来自同一受信快照，不能因本地无legacy claim产生相反提示。

基准：spec §6.4/§9，AB18，E09。代码：`src/host/ui/ExternalWorkPanel.tsx:26–36/203/245；externalWorkStatusView()`。原图：[实际产品](screenshots/product-config-work-claimed-verified-1440-light.png) / [冻结Demo](screenshots/demo-state-claimed.png)。

### UI-06 · P2 · “Agent的建议”是固定Task类型模板，授权仍让用户重填目标和禁做

Task卡suggestion直接取taskPurpose[type].deliverable。抽屉每次打开setGoal(空)/setForbidden(空)，scope为Task名称；Props无接入原Agent四段提案的字段。六组合实测目标及禁做均空，确认禁用。用户不能检查Agent已准备的准确提案，而需重新写必要业务段落。

基准：spec §2/§3.2/§5，AB06/19，E03/D03。代码：`src/host/ui/App.tsx:1278；ExternalDispatchDrawer.tsx:17–32/80/191/200`。原图：[实际产品](screenshots/product-config-authorization-1440-light.png) / [冻结Demo](screenshots/demo-authorization-1440-light.png)。

### UI-07 · P2 · 交付页没有冻结Demo的逐文件正文查看入口

真实固定SHA文件ui-report.md经原connector取得85字节并实际保全；页面仅有文件名/字节/hash，没有查看文件正文按钮。可展开的“交付正文”仅是评论正文，含COMMENT_BODY_9C33，而文件独有FILE_ONLY_8A92未在UI可读。此项是Demo交互缺失，不据此推断原Agent工具无法读取文件。

基准：spec §9/AB18，Demo #delivery/file modal。代码：`src/host/ui/ExternalDeliveryPanel.tsx:62–88/100–147`。原图：[实际产品](screenshots/product-config-delivery-390-light.png) / [冻结Demo](screenshots/demo-delivery-file-body-1440-light.png)。

## 已验证的有限通过项

六类原Task均实际点击内部继续，6个内部选择记录且work/publication/claim/delivery全0；唯一草稿保持。授权抽屉真实DOM尺寸1440/1024下540px，390下390px；企业名/可信仓库/稳定账户、准确资料正文/版本/hash、零摘录可选与auto默认true可取消均可见。三宽初始ed-goal、背景inert、30次Tab均未越界，Escape回原触发；只读授权快照无输入控件。披露候选网络故障明确失败，恢复后重试读取真实合成原材料，未静默为空。

真实原connector的手动拉取切片覆盖尚未拉取、成功时间、claimed与running、故障保留旧快照/时间、取消一次hold读取、恢复后再次点击、合成可信固定SHA文件85字节保全与评论正文。云端正式接收、本地保存、尚未Agent核验以及done/notDone/unknown分开呈现，没有从保全推断专业接受。没有调用真实模型；没有把这条切片扩大为原Agent闭环。设置四区、默认未连接/未就绪、构造器合成就绪和本地尚无会话记录如实；后续WB/远端资产MCP均无启用开关。

1440×1000、1024×900、390×844亮暗均实际截图/操作；`theme-audit.json`逐一核10组正式页面的六个组合，全部actualTheme与请求一致。4张早期Case辅助图片文件名误带dark而DOM实际为light（含source-task图），原图保留且不计入正式暗色覆盖；这不是已证的产品主题切换失败。已保存DOM/CSS计算几何没有整页横向溢出。窄屏任务表/交付表在自身容器横向滚动。宽屏缩窄遗留文件检视器会遮盖控件，补图和实际关闭操作单独记录，未用force点击或注入样式绕过。

## 四原则专项（本UI范围）

| 原则 | 本轮结论 |
| --- | --- |
| Host管环境 | 状态/权限/字节保全与业务核验有分区；UI-04仍把未证明投影说成有效领取，FAIL |
| Agent自主执行 | 内部选择不强制查询/外派；UI未执行完整Agent核验；UI-06的固定Task模板冒称建议需修，不把本轮当完整RuntimePASS |
| 优先复用Pi | 使用实际Host/原connector；本UI轮没有官方包/全部Runtime消费者专项，NOT_RUN，交父任务合并 |
| 减少人的操作 | 一键拉取可用；准确提案未接原Agent、用户重填目标/禁做以及来源返回缺失，FAIL |

## 缺口、失败记录与证据索引

按PM在本轮后期指令停止扩充复杂云端夹具。busy/暂停/自动与手动Agent核验、三种ReviewDecision/同Issue补充、原工具存报告、原生会话/旧报告/旧远端工作兼容、身份变化/限流/重复领取/过期/迟到/同键冲突/完整离线Actions链均未在本UI轮完整实跑。它们在矩阵中为NOT_RUN；内部资产页缺失的对应页面状态为FAIL。真实GitHub输出形状、正常main可配置ready、控制请求等阻断由父任务其他独立复核保留，未由本fixture正控覆盖。

`demo-coverage.log`首轮在no-github场景误以闭合dialog中残留input存在作为打开判断而定位器超时；`demo-coverage-remaining.mjs`改为可见判断，只补剩余场景。`default-final*.log`先有精确定位器问题，随后通过真实task-name入口复现来源丢失；后续找不到返回入口/Case页签是该实际导航差异，另以独立Case脚本完成页面覆盖。`configured-coverage.log`末尾交付页“查看资产取用”实际按钮有额外说明，精确定位器超时；补脚本使用真实可访问名称完成三宽。`configured-final.log`主题按钮被文件检视器遮挡；保留失败，补图并由真实关闭控件关闭后继续。没有将这些脚本/定位器失败谎称产品回归，也未删除失败记录。

原图与DOM：`screenshots/`、`dom/`，全部原图SHA/尺寸/实际DOM主题/时间在 `screenshots-manifest.json`。少数文件名含dark但实际DOM为light，manifest以实际DOM为准，未改图或重命名掩盖。`theme-audit.json`保存全部正式主题核验与4项误标清单。`demo-extra.mjs`补操作Skill准确说明/同包参考/来源图/准确Case返回焦点/只读授权/Issue/文件正文/手动核验及控制pending→拉取确认，原型结果只证明设计。`viewed-originals.json`明确列本复核者实际通过view_image看过的必要原图，不把仅生成图片当全部已看。`screenshot-records.json`含几何/CSS/焦点；`default-keyboard.json`、`keyboard-final.json`、`authorization-checks.json`、`internal-six-results.json`、隔离ledger/网络/fixture状态及原脚本共同可复现。

完整逐项矩阵为 [matrix.md](matrix.md) / [matrix.json](matrix.json)。每个spec段落或表行、全部AB、P/E/L/D任务、Demo页面与25命名场景均有基准→预期→实际入口/代码→证据→差异→结论，不用测试数替代覆盖。报告与矩阵不表示用户已确认截图；向用户实际展示及明确确认、最终候选复验、PR/head CI/main push CI/合并/设备采用均尚未发生。

矩阵条目 171：PASS 38, FAIL 49, NOT_RUN 80, N/A 4。原图 231 张；实际view_image阅读 45 张。
