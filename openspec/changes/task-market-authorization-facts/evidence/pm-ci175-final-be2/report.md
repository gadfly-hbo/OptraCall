# Issue167 完整候选 be2406a 非作者终验复核

2026-12-01 UTC · 独立复核者 Codex `/root/issue167_ci_final_review`，未参与完整候选任何实现或前轮假设helper诊断。固定候选 **be2406a8a6a1806428176e8533073d43f402944d**，main基准 **52024598549d400f12a2d693ab17897dd76f7edb**；PM源 `/workspace/OptraCall-167-pm-sdk` 只读、初末clean。全部新增脚手架、隔离归档、日志及报告在本目录；无GitHub写入、真实模型/账号/业务或设备动作。

**结论：完整候选本次复核范围通过，无新增阻断。新等待是有精确阶段、错误和原期限边界的测试修正；没有弱化产品保护或最终业务断言。产品相对实际受验592/已确认74d零运行资产变化，原完整产品复核、原50图与用户7图及列明差异的确认继续有效。be2实际head全量CI仍运行，不提前记CI/合并/main成功。**

## 依据及完整差异

实际读Issue167正文及12条评论，特别是原首审/二审失败、PM接手、7316372804用户“确认截图，继续 PR、CI 和合并”和7317142681首次CI失败。读根AGENTS、工程规范v1.18、Interface v3 IN01–07及接入说明，固定原spec/tasks/Demo v0.5@7cc59ea57d16848667d3f743d37c743dfb5650d1（原件导出frozen，hash见source-map.json）、本次spec R6/§8及任务/结果。无可用代码图MCP，使用git对象、rg文本与源码fallback。预期见[expectations.md](expectations.md)，逐项结论见[matrix.md](matrix.md)。

本次检查完整main→be2差异，而非只读新增helper。完整原始diff在logs/complete-main-text.diff，19个src路径逐hunk阅读；关键链覆盖真实准入仓read scope→metadata→已知同值确认→发布前事实复核、建议原native请求投影及SDK前置校验错误、连接事件/序号/Abort防旧返回、默认真实1/24h额度。测试、文档与固定证据也纳入路径清单。

全量6957个tracked路径对比：74d→be2只有 `tests/case-project-declarations-runtime.test.ts` 和 `openspec/changes/task-market-authorization-facts/result.md` 两blob不同，无增删；592→be2再多tasks.md一份历史完成记录。src、CSS、扩展、依赖声明/锁、构建/CI、配置、工程规则、spec及冻结输入全部相同。机器列表及blob见[source-map.json](source-map.json)。完整592/74d差异另存logs/complete-592.diff、complete-74d.diff。

新增result只追加真实首轮CI FAIL、诊断边界、最小等待和11PASS，明确新CI/合并待定；未追改历史结论。tasks中PM05仍为旧检查点未勾选，但最新result及Issue明确记录后续用户确认，不以旧待办撤销实际授权；应在PM最终工程记录中按实际CI结果一并收口，不是本候选行为阻断。

## 新helper与原断言

`idle(changed, true)`仅用于第三轮凭据配置变更；普通完成与显式stop仍默认false。只有status===409且clone JSON.code精确为session_history_unavailable才计数、20ms暂停、继续原route的GET。无catch兜底：其它409/500/坏JSON/传输错误仍抛出。持续409不会返回idle，20秒原deadline到期抛原错误。

最后仍走原readJson(默认200)，匹配原task.lastRun.id、非running及snapshot idle才return；返回后原assert.notEqual(completed)、边/request revision=1、原Provider beforeConfig+1继续执行。最后线路变更仍核原native settled非completed、边/request不变、原Provider beforeRoute+1、替换Provider0次、provider.errors空。没有删除/跳过原断言、增加timeout、重发POST/messages/工具/模型或改变SDK/reader/lifecycle。唯一放开的中间观察是已经证明可出现的精确保护拒绝，并不将拒绝当成功。

## 独立实际执行

Node PATH固定 `/workspace/scratch/visual-ci-toolchain/bin:$PATH`，Node25.9.0；源来自git archive精确SHA。所有exit文件与原日志在logs，完整命令见[commands.md](commands.md)。不把这些次数相加冒充去重全量。

|运行|实际结果|意义|
|---|---|---|
|未改be2原样DW + native-session-readonly两文件|11 tests /11PASS/0FAIL/0SKIP，exit0|真实Host/Pi/回环Provider；原正常/stop/配置/线路与native保护，冲突自然0次|
|be2原样5文件产品关键链|46/46PASS，exit0|public/private/unknown/403/漂移零副作用、SDK前置校验、同run先成后败/纠正、原件、连接/迟到/额度|
|逐字抽取实际be2 helper的独立边界|最终14/14PASS，exit0|非授权阶段409、错码/缺码/后缀码/500/坏JSON/传输错误拒绝；409后其它错误拒绝；两409后原200成功；错request/运行状态拒绝；外层completed禁令仍有效|
|持续精确409实际原20秒期限|20016ms后预期reject，GET计数与冲突计数相同，writes0|不是加速的假超时；首轮11边界也曾20012ms预期reject，原日志保留|
|be2实际候选测试＋真实settled append确定性交错|1/1PASS，exit0；retiringHistoryConflicts=1；Provider5次|实际候选helper和全部原业务断言通过|
|74d原测试＋相同调度负对照|预期FAIL/exit1：409!==200，第三轮原idle栈|证明旧严格中间read会在该保护窗口失败；不改成PASS|
|标准check:agent-sessions，实体依赖副本|PASS/exit0|无规则、白名单或SDK改动|

边界测试的helper从原测试 `let retiringHistoryConflicts` 到 `const start` 之间逐字提取，只加函数壳和原readJson import；没有重写另一个相似helper。三个终态拒绝例仅为避免额外60秒使用本地Date时钟控制，持续409例真实等待原20秒。外层completed禁止测试明确证明helper原来允许non-running completed，而原后置断言仍拒绝它；本轮没有把该业务约束错误移进或移出helper。

## 确定性真实SDK交错与保全

replay/source为be2 archive，control/source为74d archive。独立调度仅在自有副本原settled append前等待、原native reader before-lstat后等待，并在第三轮releaseConfig前写armed原requestId；未改SDK、原append语句/内容、read保护判断或响应。HTTP记录器clone真实响应、无替换。完整注入差异logs/replay-scheduling.diff、control-scheduling.diff和生成脚本probes/prepare.py可核。

be2真实顺序：原request running/200 → `409 session_history_unavailable` → 同request cancelled/idle/200，见logs/replay-http-summary.json；原native started与settled request/session相同，settled outcome=cancelled。before size115656→after116209，真实追加553字节；74d负对照115662→116215，同样553字节。原reader在opened.size!=before.size处仍必须native_snapshot_changed，随后原历史adapter映射409；新测试只等待下次原只读read。native终态/hash及gate元数据见logs/*-native-summary.json，原native和真实Host数据已复制runs保全，不写原/tmp资料。

未新增内部错误日志来冒充实际CI瞬时底码；本轮确定性交错由原保护代码、前后真实stat、真实409和原终态共同证明。原CI机器当时内部元数据仍不可追认，旧诊断的限定归因与UNKNOWN保持。

## 原产品复核与截图继续适用

不只读摘要：实读817原矩阵/report、592完整/增量矩阵/report、74d无影响映射，检查其真实SDK反例GREEN日志、42消费者、20迁移后SDK/投影、额外5边界原日志、browser-results.json与settings-results.json内实际API/Provider计数、重开bytes/mtime保全、DOM/CSS和原构建manifest。50张PNG及逐图JSON的本轮sha256清单见logs/inherited-shot-manifest.json。

本轮亲自查看7张已展示原图：同run先成后败1440亮、原历史重开390暗、纠正成功1440亮、public授权1440亮、public快照/额度390暗、旧能力unknown拒绝390亮、设置1440亮。图确为592 production build，main JS8162be99…/CSSf5ea77ab…；浏览器记录40主链+10设置图，pageErrors=[]。缺summary card定位code/field、原草稿重开Provider2→2且bytes/mtime不变；连接断开两卡刷新0模型/0上游；旧能力拒绝零work。数据/receiver ready为明确隔离合成seam，非真实平台就绪。

产品/输入/构建资产不变，因此这些真实592运行证据与已核817未变门禁、control/额度、166/169接缝范围继续对应be2。没有在本轮重建或重拍、没有把历史截图写成be2新执行。窄屏footer两行/主确认全宽、设置分类导航及四卡2×2与冻结Demo单行折字/3+1的差异继续存在；用户7316372804已明确确认这7张及两处列明差异。新测试不触及用户界面或交互，无新增Demo/截图确认需求。

## SDK、职责与依赖

Interface v3、原project-tasks owner/profile与统一生命周期不变；Host只治理连接、准入、只读事实和原native展示，原Agent正常自行修参数，无第二Runtime、Host专业分析循环、业务重放或额外用户操作。本轮GET测试轮询不是产品新增轮询。

8个Pi/MCP包3231个发行文件与592前轮已逐文件对官方registry/integrity核验的原副本再次逐字一致；本轮隔离实体副本与PM实际安装也相同。Pi1.4.0/MCP1.32.2、cross-spawn7.1.0与锁文件不变。见logs/prior-official-package-map.json、copied-packages.json及前轮official-compare-592.json；本轮未再次下载registry，不能说做了新的官方归档网络比对。

初次标准boundary使用node_modules目录软链接，被原包位置保护正确拒绝，完整FAIL日志/exit保留boundary-symlink-fail；仅自有环境改实体cp副本后标准boundary-copy通过。产品目标/重放使用同一字节包，映射已核；未放宽门禁。audit.py初版循环中提前查product造成KeyError，改脚本次序后运行成功；无产品变化。GitHub两次只读connector参数名验证错误后按repo_full_name/commit_sha重读成功，无写入。上述脚手架错误不藏为产品PASS。

## CI、旧失败与限制

原74d CI46682367426：4429/4226PASS/1FAIL/202SKIP，audit未运行，保持FAIL；PM未改74d第5次单跑FAIL与本次旧测试调度FAIL均保留。817原SDK F1、旧8FAIL/143中断、仅issue121六PASS不覆盖原初因UNKNOWN；69c边界FAIL历史不变。592 PM本地完整4429/4228PASS/0FAIL/201条件SKIP及build/audit成功仅作为原准确身份的事实，不写成be2本地完整检查。

本轮没有重复约30分钟完整npmcheck，采用已闭合差异映射+目标/负对照/边界，最终仍要求实际head完整CI。只读GitHub核be2 Check **46689548003** 状态in_progress/conclusion null；CI最终增量由后续只读复核记录，不据目标PASS合并。main push CI尚未发生。

真实GitHub repository召回/账号、真实模型/私有业务、Mac实机、设备安装/运行采用、专业收益继续NOT_RUN。没有包升级、保护/权限扩大或设备部署。本报告不替代实际CI、合并授权执行或设备产品验收。报告和原始证据已在父PM可读的共享绝对路径保全。
