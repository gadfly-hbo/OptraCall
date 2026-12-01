# Issue #169 恢复集成完整候选独立复核

候选：6480471dda0b62c8f1ad8012bfe4dc53357abf82。复核者：Codex /root/issue169_final_review，独立于Qoder及PM全部源码/测试作者。2026-12-01，Linux / Node25.9.0。

**技术范围结论：PASS。** 未发现整合引入的新代码或保护退化。独立相关回归23 PASS/0 FAIL/2真实Mac SKIP，跨spawn/stdio兼容5 PASS，边界检查通过，当前高危审计退出0。新增真实产品证据覆盖同一Linux合成Task的准备建议、原native交付保存、Host重启、读取失败保护及恢复。Mac专有链仍NOT_RUN；截图已准备、已独立查看，尚未由用户针对候选明确确认。不得把这份范围PASS写成Mac实机或工程结案PASS。

用户已经授权继续集成和合并，无须再问合并许可。当前明确PR前置是适用的真实产品截图用户确认；之后仍须实际交付head/main push CI。Mac未验继续保留为平台验收和工单关闭缺口，不另发明一条Mac-only代码合并禁令，详见门禁解释。

## 固定范围与只读隔离

已重读根AGENTS、工程规范§3/§4/§6、当前#169 spec及历史3份独立报告；实际回读Issue169恢复评论7312025199（用户“现在可以了”记录为集成/CI/合并授权，Mac回执尚无新证据）。原验收仍是N01–N06，不以新main替代原要求。代码图工具不可用，按已知文件/rg核对。

本次只读作者候选与固定证据。所有新文件、构建、合成数据、临时目录、截图和报告在/workspace/issue169-resume-independent。用git archive固定648源码投影，独立.git只读引用对象库以准确stamp原提交；没有修改共享源码/SDK/测试/固定证据或作者node_modules。依赖先复制自稳定的issue171独立安装，待PM fresh npmci结束后逐文件核对5个包（cross-spawn9、Pi coding1279、Pi MCP76、Pi AI845、MCP SDK701个普通文件），与PM fresh安装完全相同。详见output/dependency-copy-verification.json。没有访问真实账号/业务材料/Mac设备或调用真实模型；未写公开评论/PR/合并。测试用Host均为本复核独立数据的loopback服务，已关闭。

## 整合增量核对

- 648的两个父提交准确为原60140d7d87207042d36070164fbd2c0c6b66335a与新main418e9f4e2a1451172d3b575dec84a13aeea437ba，无冲突merge。
- 相对60140的42文件增量完全来自#171主线：根级cross-spawn7.1.0 override、锁中同包版本/registry/integrity、直接spawn及Pi stdio兼容夹具、新证据/文档，以及既有RCR03并发测试同步修正。该同步等第二笔实际preparing拒绝marker才release首笔gate，finally释放；未放宽精确错误和只执行一次断言，产品逻辑不变。
- 相对新main418只保留原#169的10文件；包声明/锁、scripts、src/agent和UI与main一致。相对60140的native实现及3个直接测试/fixture完全无差异。
- 精确darwin且current等于/tmp或/var的守卫仍在realpath之前；/tmp→/private/tmp、/var→/private/var逐字匹配。其他路径/平台不会解析链接目标。O_NOFOLLOW、单链接、ino/dev/size/mtime/ctime、文件/总预算、不可变读取、JSONL/父链及SDK公共投影段保持原状。
- Node子进程fixture预加载原reader/SDK后仅mock后续fs导入，literal query再加载reader；child平台模拟、真实FileHandle及SDK对象未改。原main/caaa因果RED与a8失败继续留在历史记录。
- Pi/Pi-MCP/Pi-AI仍1.4.0，MCP SDK仍1.32.2。独立npm ls实际三消费链都解析7.1.0；没有把第三方override描述成SDK版本升级或官方包补丁。原read-only MCP config内部入口例外和Interface v3/owner/profile未变。
- #171保留的官方CLI/rpc-entry bundle旧cross-spawn风险仍有效；override只修独立npm解析链，不重写原官方bundle。当前Host→Node worker→SDK公开入口及MCP stdio路径不经过该bundle；不能扩大为所有CLI/shell均已修。

已独立从GitHub读回PR173 merged、merge_commit418、最终head a05b6b753889266117a970d47ad4544d7123bdd0，以及PR Check46621154135与main push Check46626650386的check job均success，包含npmci/npmcheck/audit步骤；output/upstream-ci.json保存结果。它们证明新main底座，不能冒充#169新head CI。旧status接口返回statuses=[]，未将其当CI PASS。

## 实际执行

cwd除注明外为独立source目录；PATH优先/workspace/scratch/visual-ci-toolchain/bin，TMPDIR为独立tmp。所有退出码为实际子命令值，shell取证包装的最终退出不混用。

| 命令 | 实际结果 | 输出 |
| --- | --- | --- |
| node --test tests/native-session-readonly.test.ts tests/native-system-alias-readonly.test.ts tests/project-native-poll.test.ts tests/analysis-delivery-native-v020.test.ts | exit0；25项=23 PASS/0 FAIL/2 Mac SKIP；原Pi直调/嵌套声明交付合成路径及Task竞态/损坏已执行 | output/targeted.log |
| node scripts/check-agent-session-boundary.mjs | exit0；批准入口/钉定SDK材料PASS，非官方归档的重新独立全审计 | output/boundary.log |
| node --test tests/cross-spawn-compatibility.test.ts | exit0；5 PASS/0 FAIL/0 SKIP | output/spawn-compat.log |
| npm ls cross-spawn @earendil-works/pi-coding-agent @earendil-works/pi-mcp @modelcontextprotocol/sdk --all | exit0；实际版本一致 | output/resolved-dependencies.log |
| npm audit --audit-level=high --json | exit0；high0/critical0；2个moderate节点来自minimatch及Pi传播 | output/audit-resume.json |
| node scripts/frontend.mjs build；node scripts/stamp-build.mjs | 分别exit0；真实生产UI构建，0.1.0-mvp.4 6480471，dirty=false | output/ui-build.log、source/dist/optracall-build.json |
| node ../ui-probe.mjs（使用绝对路径执行） | exit0；真实Host/SDK/Task 3组完整断言、7图、5个本地合成Provider请求、pageErrors=[]、external=[] | output/ui-probe.log、ui-results.json、ui-observations.json |
| node ../ui-theme-probe.mjs | exit0；真实产品与单独标记Demo三宽暗色 | output/ui-theme-probe.log、ui-theme-results.json |
| node ../demo-probe.mjs | exit0；原冻结Demo三宽亮色、DOM/CSS骨架 | output/demo-probe.log、demo-structure.json |
| diff-check/原实现无变化/投影tracked状态 | exit0；source tracked clean | 工具取证 |

没有重复完整suite。原173d全量4370/4169/0/201是历史受验身份，已由原报告核过压缩原文；新main依赖发生实际变化，不能仅靠它声称648完整套件全跑。当前独立针对受影响接缝重跑，最终PR actual-head仍按规范做全量CI。

## 真实产品路径与证据

实际运行原生产UI资源和createHost，health.commit为6480471、tree eadc26d03c087ebdbabcaf7f2ca64ccb3bd54a07、dirty=false、SDK1.4.0，codeRoot为独立source；完整运行身份、时间/URL/viewport、同一project/task/native路径及SHA见output/ui-results.json。Provider仅127.0.0.1，虚拟synthetic密钥；所有对话、草稿、报告均为明确合成材料，没有真实模型请求。

1. 经真实Host API创建一个原Task；实际UI发送普通问题，SDK持久化原native，页面显示历史。UI填入并持久化草稿。
2. 实际点击“请原Agent准备建议”，沿App.tsx onPrepare→原send→原Host/SDK调用external_work_propose，生成准确本Task提案，草稿不变；没有云端发布。
3. 实际UI发送明确结束整理，原declare_analysis_delivery工具保存060_reports/linux-synthetic-original-report.md，原native有optracall.analysis-delivery，读readTaskAnalysisDelivery得到绑定同Task的原回执。实际“报告与成果”页显示准确报告路径/正文/SHA429072715e06…。
4. 关闭并重建独立Host，同一Task重开后历史、提案、未发草稿、原native与原报告字节保留，观察恢复未触发任何Provider重放。
5. 关闭Host后，仅对本复核自造native追加坏JSON，再开Host：真实TaskGET409 session_history_unavailable；UI显示“任务状态仍未知；不会重发消息（首帧记录读取失败）”，草稿仍在，建议/发送的连接保护没有被取消，报告字节不变。
6. 关闭Host后只恢复该自造native的原准确字节，再开Host，同一Task恢复观察/提案/草稿，Provider请求数仍5，没有新会话掩盖失败。此为明确的合成故障控制，不是对用户历史进行修复。

真实产品截图已全部亲自查看。推荐PM直接展示以下4图（均为真实产品，不是Demo）：
- output/01-original-connected-suggestion-1440.png：原Agent建议及工作方式。
- output/08-restored-draft-connected-1440.png：原草稿及“任务和历史已保存在本机”。
- output/06-invalid-native-fail-closed-1440.png：失败仍保草稿、未知/不重发保护。
- output/11-original-report-workspace-1440.png：准确原报告登记和正文。

另有03/07分别重启与准确字节恢复、09（1024×900）/10（390×844）草稿、12-restored-task-dark-{1440,1024,390}暗色。20张PNG中14张actual-product、6张frozen-demo，output/screenshot-manifest.json给出分类/摘要；切勿把frozen-demo图当产品图。

原先ui-detail-probe.mjs实际采到08–11并打开真实报告后，在file://读取Demo时被浏览器管理策略阻断，进程exit1；原失败log保留，不算产品RED。随后仅把同一个未修改Demo以专用loopback HTTP预览服务渲染，demo-probe exit0。正文截图未改、未注入样式；不把失败过的辅助脚本整体写PASS。

可执行路径已保留：ui-probe.mjs为完整同Task/故障/恢复验证，使用独立真实数据根（再次执行会新建合成Task）；ui-theme-probe.mjs基于ui-results.json只读重开既有Task采暗色；ui-detail-probe.mjs采草稿和真实报告页，Demo应使用独立demo-probe.mjs而非file://。当前所有临时服务均已关闭，PM可按同Node/PATH运行所需脚本。测试输出不需真实账号/Mac或源码修改。

## Demo适用性与视觉核定范围

#169没有新增或修改UI布局、样式、文案、权限或业务交互合同，仍无需另拟Demo；但恢复历史/观察/准备建议/报告登记确有可见效果，不能据此把实际产品截图N/A。旧报告这个判断不撤销。

Issue引用的v0.5原三件与当前文件逐字一致（git diff 7cc59ea…648 exit0）：spec SHAfe868a7f…、tasks c9b43e4b…、ui-demo702fcc05…。已读任务E03/E08/E09、demo-guide/映射，并实际浏览渲染冻结#task/analysis。对照范围仅当前受影响原Task/草稿/报告及观察正常/失败/恢复，不重做一期全部外派交付/账号设置验收。
- Demo和真实产品都保留180侧栏、四页签、桌面双栏、右侧工作方式/本任务保留；1024仍双栏，390单列；三宽亮暗均已实际查看，未见本次新增的横向溢出或新增结构退化。
- 实际产品包含原有用途/步骤/工具/结果折叠区、真实多turn transcript、报告版本/SHA；Demo是简化合成对话且有演示控制。内容高度、滚动位置和颜色令牌有既有差异，不作整页像素一致或原所有Demo项全PASS的承诺。本次对比不借更改Demo迁就实现；UI源码相对原60140和新main都无变。
- 暗色及小屏真实截图表明草稿/已保存状态可读，bodyWidth=viewport；报告页来自原实际服务准确字节，不是静态仿制或历史图。

## 门禁依据、原报告关系与当前状态

### A. 明确PR前置：尚缺用户针对真实截图的确认

工程规范§4“开PR前由用户确认”明确要求：“实际向用户展示截图，取得针对该候选的明确确认”；“待确认、被拒绝或证据缺失时，不得创建PR（含draft）”。这是实际PR前置，独立复核、CI和一般合并授权均不能冒充已经展示/确认。现在真实产品原图已可展示；PM应展示该候选及已知边界，请用户确认截图范围，不需重复询问已授予的合并许可。在此确认尚未发生时，仍保持该明确前置未满足。

### B. Mac专项仍必需验证，不造通过或自行豁免

Issue169验收明确要求获准Mac上/tmp、/var、Host重启及同一原Task观察/准备建议原send/交付登记/原件保全；spec N04/N05又明确模拟不能替代、无授权时NOT_RUN。这是保留Mac要求的直接来源，不是本复核因后端文件自行加出的要求。本轮只能确认Linux的通用真实链，Mac两条件测试仍SKIP，没有新的实机证据，用户“我不确定，应该已经有了”不证明实际通过。

工程规范§6“工程关闭条件”要求必需验证缺失/待完成时保持Open；因此Mac未验不能写工程全部完成或关闭原反馈。没有找到一个额外明确条款把“无Mac回执”本身一律列为独立的代码合并禁令；不能把原报告在审计FAIL、截图缺失、CI未做的综合“当前不可合并”机械扩张成新的Mac-only veto。当前有效用户已经授权代码集成/合并。PM可按该决定准确区分授权内代码集成与仍未完的平台验收，记录限定范围并保留Issue Open；若要撤销Mac验收或把它改成PASS，仍需真实证据或用户对该范围的明确决定，不能推测。

### C. 当前矩阵

| 项 | 本轮结果 | 仍需 |
| --- | --- | --- |
| N01/N02精确别名与提前拒绝 | 受控真实reader PASS，原生产保护保持 | 真实Mac确认具体系统路径 |
| N03原件/预算/JSONL/父链保护 | 变更范围PASS；原只读/硬链/坏JSON/竞态及新真实UI故障恢复通过 | 不声称全安全情形穷举 |
| N04SDK/reader真实测试 | PASS；新main版本/override整合无冲突，公共SDK/FileHandle未覆写 | 保留官方bundle风险 |
| N05Linux通用原Task链 | 本轮真实产品合成场景PASS | Mac专有链NOT_RUN |
| N06独立检查与审计 | 本轮范围PASS；audit high/critical0 | #169实际head和merge main CI待 |
| Demo与截图 | 免新Demo有依据；实际截图适用并已采/已查看 | 用户针对648截图明确确认PENDING |
| 合并与结案 | 用户合并授权已有；技术范围可接受 | PR前截图门禁和实际CI按规则完成；平台缺口使结案保持待 |

原a8FAIL、173d/60140限定结论与当时缺口原样保留；这份新报告只追加648的新main整合、已解除高危审计阻塞和新Linux真实产品证据，未追溯改写旧NOT_RUN。供PM按当前授权继续推进，不发明新的权限问题，也不把未知Mac事实当通过。

