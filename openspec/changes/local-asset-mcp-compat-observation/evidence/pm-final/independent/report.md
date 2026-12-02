# #168 PM候选非作者终审

**纯功能专项 PASS；工程交付尚未放行。** 固定完整候选 `a36040c460ee4e95e3837a5ef899da3cc466452d` 已关闭原二审F3a/F3b，F1/F2继续有效，未发现新增功能阻断。PM全量check仍运行；#168新候选截图用户确认尚未取得；现有ws high审计由#177另单处理，仍阻断交付。PR/head/main CI未发生，不能提前称工程结案或可合并。

复核者 Codex `/root/issue168_r1_second_review`，独立于原作者Antigravity和PM等全部作者。只读工作树 `/workspace/OptraCall-168-pm-final-review`，未实施、commit、写GitHub、开PR或合并；仅新增忽略的官方物理依赖副本、构建/测试产物。源码最终身份见 `raw/source-identity.txt`。初始远端未有PM分支，后续已独立回读远端图片归档候选a191989de772b106a60838e24f8df8c611f92cc1；本报告运行源仍固定a360，图片候选绑定见下文。

## 完整候选与继承依据

功能提交 `d11d21485689c168c622b3eb923df7413bbd736c` → a360只有原二审归档与结果进度，源码/测试/配置/构建输入等价。ec141 → a360新增4个Host/UI文件、2个测试文件及spec/result，完整差异 `raw/final-delta.diff` 已读。根AGENTS、工程规范v1.18、统一接入Interface v3、全部src/agent、package/lock、一期冻结7cc59ea三件等Git blob未变，沿原已读#168/#165/首审/冻结与完整独立矩阵解释不变部分。新增独立预期见expectations.md。

a360内 `openspec/changes/local-asset-mcp-compat-observation/evidence/pm-second-review/` 的原191载荷及manifest逐len/hash核对**191/191一致**，见 `raw/prior-archive-binding.json`。旧81图、原FAIL/NOT_RUN/U01/U02未改。本轮不重复这些不变图，也不把旧截图标成新a360截图。

## F3a：拒读/损坏/取消与预算

旧独立probes在新源重放：同一合法native读historical、client/server=1；追加不完整尾部返回**unknown，scanned0/total1/unscanned1/unreadable1**；恢复原字节后读回同一历史1。独立缺失、symlink、unsupported、malformed也均unknown，无伪造预算理由；安全读完的空session仍null。原字节不由读取器修补，证据 `raw/independent-probes.json`、`raw/scan-errors.json`。

新增永久测试独立实跑覆盖坏JSON/UTF8/缺文件/symlink/hardlink、部分成功，拒读保持原安全保护且不改文件。24次提前路径拒绝只尝试20个：scanned0/unreadable20/total24、file_budget_exhausted，50MiB上限和原安全reader未放宽。finally不双扣原reader已消耗槽，只补提前拒绝的尝试。

取消先传播：独立cancel-probe在深目录实际命中读取中取消，signalAborted=true、reject对象===原reason；预先取消也由永久测试覆盖。原scan-errors小文件计时未命中（signalAborted=false）仍保留，不把它当有效取消证明。

## F3b：partial刷新恢复

原cache-probe在新源经真实Host/API两个零模型任务，关闭后写明确合成native-history。更新B暂>50MiB时首GET为A=1+partial(1/2 byte budget)；恢复B小文件后同一GET立即为B=2/完整，与重启结果一致。新永久Host测试另覆盖不可读B恢复后直接GET更新。证据 `raw/cache-probe.json`；合成历史计数不冒充真实Agent曾执行两次。

server只让非live partial沿已有GET、同一有界reader重核；完整历史/live/closed原生命周期策略保持，无后台轮询/新Store/新Runtime/模型/GitHub调用。原22任务/lastRun优先、20文件/字节预算、close/restart/zero场景对应代码未变，沿原实际证据；新拒读和刷新另有当前实跑。

## F1/F2、共享接缝与原包

Agent/wire blob未变并重跑真实ProjectAgent→官方Pi→最终Provider/MCP探针：15个最终completions接受集合与三个schema×3API的135个投影比较无偏差；同run两turn重号累计2，下一run重号累计3且MCP0；合法direct/codemode各一次精确read，MCP2、模式1/1，固定正文及准确版本/hash。真实GLM及原Mac私有JSONL仍NOT_RUN，根anyOf/strict fallback不升级为线上根因。

独立7文件**102PASS/0FAIL/0SKIP**：coverage/设置17、semantic-context-runtime、local-asset-mcp-host、agent-sessions、#167 external-proposal-native-identity及external-repository-facts。覆盖direct/nested撤权/取消/current-run/准确target和原请求/native身份、可信仓库事实，没有受影响回退。详见logs/target-tests.log。

boundary/build各exit0。新物理安装与原保全官方registry归档及当前lock sha512重新绑定：Pi1.4.0七包+MCP SDK1.32.2共**3231发行文件完全一致**，`raw/official-package-binding.json`。未新安装/升级/改包/覆写原型/扩大白名单。src/tests新增量diff-check exit0；完整diff含原证据空白exit2保留，不为格式改原件。

## 新真实产品状态与构建

当前实际build commit=a360、dirty=false，所有JS/CSS/HTML/favicon bytes/hash与PM d11 build一致（raw/build-binding.json）。Chromium/Playwright加载当前dist、隔离原Host/API三个零模型任务，再在自己的native fixture写明确合成历史后重启。没有真实模型/账号/设备/私有资料。

三文件不可读→unknown(0/3, unreadable3)；恢复一个→historical/partial(1/3, unreadable2)；再恢复两份、点击原“刷新状态”→最新合成3/完整，partial说明消失。unknown/partial各1440×1000、1024×900、390×844亮暗6组，每组viewport+完整卡片，加恢复1图，共**25张原图**。全部3联系表与代表原图已实际查看，文字/布局/API/时间/build见raw/ui-evidence.json；12组无横向溢出/页面错误。不虚报预算，partial只称已核查范围最近；历史未称运行中。

U01继续保留：冻结纵向三卡+右栏，生产全局/分类导航及2×2，不能称全UI与冻结完全一致。U02旧缺数字仍默认0，本轮未修。不变设置、Task→资产目录/准确正文/故障恢复/Escape按同blob原ec141证据映射，身份仍是旧截图；新增状态用本轮a360图。PM须展示新候选图并取得#168明确确认，Demo/#167批准不能替代。

## 尚未完成的门禁

本轮不重复全量。只读PM原npm run check（4CPU亲和性[0,1,2,3]），边界PASS、测试持续推进；截至raw/pm-full-check-observation.json仍无最终退出结果，**不能判全量PASS**。观察到的原字节prefix与len/hash保留，未覆盖PM日志；最终退出/build及范围仍需核定，局部102PASS不能替代。

独立当前audit exit1：1high/2moderate/0critical，ws8.22.0/GHSA-37g9-w4hg-h9qr，与原锁共基线。#177独立处理，本单没有改依赖/SDK/overrides或阈值，不混入功能判定。

四原则/IN01–07适用检查通过：Host只做只读事实与安全治理，Agent原直调/组合/自主纠错保留，原Pi统一入口复用，无新审批/技术必填。真实模型/账号/平台/macOS/设备采用/专业效果NOT_RUN，用户截图确认/全量/审计/PR两类CI分别待完成。

本报告为当前功能专项PASS和有明确门禁的完整候选复核，不是工程结案或PR/合并批准。manifest只列合成/公开必要证据，不含Host auth/settings/configuration运行根、安装树/dist/测试缓存。封存后不回写；后续全量最终证据另固定核定。


## 发布图片候选绑定

PM将25PNG及index纯图片归档为 **a191989de772b106a60838e24f8df8c611f92cc1**，远端`codex/issue-168-pm-final`已独立ls-remote回读一致。a360→a191只变`evidence/pm-final/screenshots/`内25PNG和index；src/tests/scripts/package/CI等运行输入完全等价。逐张从Git对象读出与本目录原PNG逐字节核 **25/25一致**，index的len/hash也复核一致，见raw/image-candidate-binding.json与published-image-index.json。故a191的展示图对应本报告a360真实build/UI，不需要重跑静态图；不把图片归档SHA冒充当时实际运行SHA。PM报告已向用户展示6代表图，尚未取得明确确认，视觉门禁仍待完成。
