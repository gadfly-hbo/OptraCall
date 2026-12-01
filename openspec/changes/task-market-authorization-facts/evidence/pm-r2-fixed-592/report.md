# Issue167 PM修正后独立复核：本次范围通过

最终受验候选：**59236f6e13d89fd56ed346326fd68ab1e6e7bf32**，源`/workspace/OptraCall-167-pm-sdk`，clean。非作者复核者Codex `/root/issue167_r2_final_review`，未参与本候选实现。2026-12-01。本报告结合817完整复核与新增量复验，**原F1已在新候选关闭，无新增阻断**；817的[原FAIL报告](../report.md)、两条SDK失败日志及原native完整保留，不改历史结论。

用户对最终候选真实截图的明确确认、PM592完整检查、PR实际head/main CI与工程结案仍各自待完成；本复核通过不替代这些步骤。

## 身份与影响范围

- 817→69cbac4增加通用只读`context-presentation.ts` run/call关联、UI可选nativeRequestId与helper的原参数parser映射、2个永久回归及spec/tasks澄清，共7文件。69c→592只把实际SDK回归原样移入既有核准`external-agent-port-host.test.ts`，生产/规格/构建/依赖无变化；测试body逐字相同，SHA256 `5b6c6ea94d1ee87ea5a983e68eb50fe46f7077e14231dc5fcd00f441922bad85`，见logs/moved-test-equivalence.json。
- 原69c标准boundary拒绝新增专用测试文件直接构造ProjectAgent，已独立重现并保留logs/boundary-69c.log/exit1。592纠正测试归属后标准boundary PASS；无新白名单、无门禁/断言削弱。这是测试归属失败，不混为产品F1。
- 隔离复验根`pm-fix-review/source`：从固定提交导出，普通目录node_modules（不是软链）。1334个源码/测试/脚本/依赖声明文件逐blob核对592全部一致；原source状态与build身份、各bundle hash见[manifest](manifest.json)和logs/source-files.json。
- 实际截图全部来自**新592 production构建**、真实`createHost` HTTP/API/React入口、原可信连接与官方Pi，Node25.9.0、已装Playwright与系统Chromium headless。原scripts/frontend/stamp构建，build commit=59236f6、clean，原件`source/dist/optracall-build.json`。回环合成GitHub MCP与合成Provider；非白名单外部请求拒绝。receiver readiness为UI夹具显式ready seam，不冒充真实接单器就绪。
- 固定输入仍为原Issue167最新读取及v0.5冻结7cc59ea5（spec/tasks/Demo摘要详原manifest）。本轮先读spec§8/tasks PM01–06与7文件delta，再独立核调用链/消费者/原反例；未修改源码、SDK、规格、旧证据或原native。详[对应矩阵](matrix.md)，原完整矩阵继续提供未变范围的条目。

## F1关闭证据

1. 原独立`sdk-missing-summary.mjs`不改变参数/schema/断言，换用修正代码后：官方SDK仍在port前拒绝，portCalls=0，native原错误保留；helper现在`failed`，code=`external_proposal_missing_summary`、field=`summary`。原`sdk-success-then-missing.mjs`同轮先成功后SDK失败现在同样`failed`，不再沿用先前current。两条实跑GREEN分别见logs/original-missing-green.log、original-success-then-missing-green.log；69c与592生产/输入字节等价，592迁移后的永久SDK测试又独立执行通过。
2. 592真实产品顺序操作：缺summary→本轮失败；关闭并重开Host→原失败及草稿保持；新轮不准备→none（旧失败不冒充）；同轮成功再缺summary→failed；后续纠正成功→current；新轮不准备→stale旧成功。均来自原Task/原native、真实Pi toolResult，而非人工注入UI数组。
3. 同一真实产品错误卡断言包含准确code/field；合成原参数加入`CANARY-SDK-RAW-PARAM-ONLY`，SDK原错误中含该原参数，但卡片没有canary或`Received arguments`。code/field由同nativeRequestId匹配的原assistant.toolCall参数经既有parseExternalWorkProposal得出，不解析/复制SDK原错误正文，也不补造业务内容。
4. Host重开前后Provider请求数2→2、原native bytes/mtime完全相同，草稿“592原任务未发送草稿：历史重开后仍保留”完整；读取没有新模型请求。后续所有提案/读取路径及旧能力拒绝后work始终空。原native消息未持久写入nativeRequestId，见logs/native-manifest.json与manifest。

关键原图（本人已查看并核DOM/层级）：

- [桌面缺summary失败](shots/sdk-missing-failed-1440-light.png)、[窄屏暗色失败](shots/sdk-missing-failed-390-dark.png)
- [同轮先成功后失败](shots/same-run-success-then-sdk-failed-1440-dark.png)、[纠正成功](shots/corrected-current-proposal-1440-light.png)
- [重开后失败与草稿](shots/sdk-failure-reopened-draft-1440-light.png)、[新轮旧建议](shots/old-success-stale-after-new-run-390-light.png)
- [正常public抽屉](shots/public-drawer-1440-light.png)、[窄屏public快照/额度](shots/public-preview-390-dark.png)
- [旧能力提示](shots/old-capability-hint-1440-dark.png)、[旧能力拒绝](shots/old-capability-refused-390-light.png)
- [新592设置四区](shots/settings-1440-light.png)、[窄屏连接卡](shots/connections-390-light.png)、[断开后设置卡刷新](shots/settings-disconnected-1440-light.png)

本轮50原图：六种建议/重开状态×1440/390亮暗24图、public Drawer/preview8图、旧连接提示/拒绝8图，另有新592设置/连接桌面窄屏亮暗8图及实际断开后两卡2图。每图旁JSON记录时间、URL、DOM/CSS/box与overflow；logs/browser-results.json及settings-results.json保存全过程/API/上游调用/模型计数，pageErrors=[]、无横向溢出。public打开初始焦点goal、Escape回原“通过GitHub外派”，旧能力确认仍拒绝且零work。

## 共享只读投影与边界

presentContextMessages只增加展示元数据，不向SDK对象/原消息/JSONL写回。归属依据是调用方已提供的准确branch、同session的原optracall.run started区间，以及实际assistant/toolResult的callID+toolName匹配；不依赖时间、错误自由文本或另建运行账。未知/异会话/新run/settled界断开关联，重复原字节多义结果不猜；原payload回执保持兼容，native与payload请求身份冲突跳过。

逐读全部消费者：project-session实时snapshot、project-history历史snapshot、strategy-discussion、strategy-candidate、strategy-initiative和无session参数的用户原文字恢复。原nativeEntryId/nativeSessionId/用户原文字逻辑保留；来源hash/正式引用仍从原native entry取，未改引用权威。除了外派展示helper，没有消费者把新增nativeRequestId当运行/授权资格。共享层不硬编码外派业务步骤。

独立5项边界补例覆盖新run/未知phase/异会话清理、错名结果消耗ID不向后借权、payload/native请求冲突、旧用户文字与assistant准确原引用保留，以及固定字段错误不回显原参数。永久负例另覆盖缺边界、错call、settled后、重复字节/重复活动callID。原样输入与entries均deepEqual保全。

## 独立检查及未变范围

|运行|实际结果|证据|
|---|---|---|
|原2条真实SDK反例，在修正产品代码上重跑|均GREEN/exit0；原817的2FAIL不变|logs/original-*-green.log；probes/脚本；原native|
|修正目标+共享来源/历史/战略消费者10文件（69c）|42/42PASS|logs/targeted-69c.log/exit；产品代码与592等价|
|独立额外投影/兼容/不回显边界|5/5PASS|logs/projection-edges.log/exit；probes/projection-edges.test.ts|
|592移后永久SDK＋native投影＋helper3文件|20/20PASS|logs/moved-tests-592.log/exit|
|592标准check:agent-sessions|PASS/exit0|logs/boundary-592.log/exit|
|592 typecheck＋真实production build|成功/exit0；build592|logs/typecheck-592.log；dist build原件/manifest|
|592实际产品浏览器|40主链状态原图，全部断言通过，pageErrors0|logs/browser-592-02.log/exit；browser-results.json|
|592设置/连接加载与实际断开|10原图；页面/主题/视口变化及断开事件均0上游/0模型|logs/settings-browser-592.log/exit；settings-results.json|
|当前安装8个官方Pi/MCP包再逐文件对照原registry归档|3231文件无差异，lock integrity全匹配|logs/official-compare-592.json|

这些为实际执行次数，不叠加成去重的“全量测试数”。未重复817已通过的未变全量。69c→592产品与输入零差异证明使消费者42项及原2反例结论可映射，测试迁移本身已在592另跑20项及标准boundary。

可见性Host门禁/企业关联顺序、service连接/settings事件与迟到防护、额度、control/publish、166receiver与169native reader均在817→592**零源码差异**。817完整非作者复核的相应通过范围（独立private/public/unknown零副作用8例、control/额度42例、166/169接缝61例及其真实设置事件截图）继续有效，不包含已被本轮关闭的原F1结论。592新public/旧能力及resourcePolicy预览又实际核对；本次CSS bundle字节与817完全相同。

已存在原型差异仍准确保留：窄屏footer生产两行（确认全宽）vs冻结Demo单行折字；设置生产分类导航/四卡2×2vsDemo3+1；生产主产品主题令牌与合成资料数量不同。没有把这些写成像素一致或用户已接受。592未改CSS/布局，错误文案只用既有失败卡；原817冻结Demo24图与DOM/CSS对照仍是该不变设计输入的实际浏览证据。

## 失败保全、限制与结论边界

- 817原F1、两条SDK真实FAIL、首审FAIL与旧原native不变；本轮GREEN新目录独立保存。PM已说明817全量3个issue-121-round2十秒FAIL，随后为释放资源中断exit143，同固定817该文件单跑6PASS；初因UNKNOWN，不能用本题修复或后续绿抹除。本报告不把817完整check或原R1全量当作592结果。592完整check由PM正常跑，需PM按实际完成日志另记。
- 69c标准boundary FAIL完整保留，592仅迁移同一testbody至原核准Host集成测试并转GREEN，无放宽门禁。
- 浏览器首跑`browser-592-01`为独立脚本重复声明`saved`导致解析失败，尚未执行产品动作；修正夹具变量名后02完整通过，原日志/exit仍在。初次创建复核根前误指定尚不存在cwd而工具未启动进程，是准备路径错误，无产品/文件变更。
- 四原则/IN01–07：沿原project-tasks owner/profile及统一Interface v3生命周期，Host只投影原记录与结构校验，Agent正常自主纠错；无新Runtime/模型循环/授权权威/用户必做动作。严格schema与官方SDK完全不变，官方Pi1.4.0/MCP1.32.2原包逐文件复核通过，cross-spawn7.1.0和高危审计阈值保持。锁文件与817字节相同，817独立audit high0/critical0/moderate2的输入依据有效；最终PM完整check及审计另列。
- 真实GitHub repository召回/账号、真实模型、私有业务、Mac实机、设备安装部署均NOT_RUN；无GitHub写入、PR或合并。用户对**最终候选592**实际产品截图的明确确认仍待，不能由本复核PASS代替。

**整体独立复核结论：592在本题及受影响接缝范围通过，原F1已关闭，无新增阻断。** 由PM继续完整检查、证据持久保全、实际展示新候选截图并取得用户确认，再按有效授权推进PR/CI；工程完成与产品/设备采用继续分别登记。本目录可由PM直接读取，报告、矩阵、manifest、脚本、logs、50原图与原native保留现场；不删除817任何旧材料。
