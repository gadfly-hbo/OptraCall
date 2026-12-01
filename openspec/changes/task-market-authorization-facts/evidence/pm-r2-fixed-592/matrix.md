# 59236f6 增量及整体结论对应矩阵

最终候选59236f6e13d89fd56ed346326fd68ab1e6e7bf32；父链817851c→69cbac4→59236f6。继承范围依据前次完整[矩阵](../matrix.md)，817原FAIL不追改。新spec §8明确落实原R2/R6.2，不改变授权/状态目标。69c→592仅测试迁移，产品/规格/构建/依赖逐字相同。

|基准/原矩阵条目|预期|实际新入口/代码|独立证据|差异/复用依据|结论|
|---|---|---|---|---|---|
|F1 / R2/R6.2 SDK缺必填|原生校验失败仍归属本轮failed，不伪成功|context-presentation按准确session/run/call投影nativeRequestId；helper用投影识别|原sdk-missing-summary.mjs在69c产品实跑GREEN，logs/original-missing-green.log；592实际UI sdk-missing-failed-1440/390-亮暗图|SDK仍先于port拒绝（portCalls0），不放宽schema|PASS，F1关闭于新候选|
|F1同run成→败|同run最后失败覆盖先前成功|准确toolCallId/name关联，helper反向最近结果|原sdk-success-then-missing.mjs实跑GREEN，logs/original-success-then-missing-green.log；592 same-run-success-then-sdk-failed四图|69c与592三生产文件/构建/输入字节无差异，随后592永久SDK测试再跑|PASS|
|错误可定位/不回显|错误码/field来自原参数parser，卡片不复制SDK参数全文|nativeProposalError查同nativeRequestId前序匹配assistant call，复用parseExternalWorkProposal|projection-edges5/5；592 browser card断言missing_summary/summary且无CANARY/Received arguments|工具原错误仍留原native给原Agent，卡片仅固定文案|PASS|
|R6.2错误→自修成功|原Agent正常后续调用成功显示current，无Host补循环|同原任务/SDK/原工具；helper原payload兼容|592 corrected-current-proposal四图；moved-tests-59220/20|没有Host重试模型，只执行显式合成测试消息|PASS|
|旧错误/新轮未准备/旧成功|旧失败不标当前failed，新轮未准备none，旧成功stale|nativeRequestId与lastRun核对，旧payload兼容|592 new-run-no-proposal-after-old-failure四图；old-success-stale-after-new-run四图；targeted-69c/helper suite|不更换owner/task/native|PASS|
|准确边界/负例|缺界、异会话、错call、重复字节/并发重复ID、settled后/新run不得猜|只在started同session区间关联实际call/result；多义序列不投影|tests/external-proposal-native-identity在59220项内；独立projection-edges5/5补新run/未知phase/错误结果消耗ID/payload与native冲突|不依赖timestamp/错误正文/运行代际Map，不新增授权身份|PASS|
|旧引用/其他消费者|原用户文字/assistant nativeSessionId/nativeEntryId及来源hash不变|公共presentContextMessages加optional字段；原用户与assistant引用逻辑保留|strategy-history-host/candidate-host/initiative-session-host/output-evidence-context/semantic-context-history/personal-source-governance-consumers，含新目标共42/42|source-body权威仍读原native entry；无业务步骤进入公共层|PASS|
|重开/只读原件|失败重开保持原身份，读取不写JSONL、不发模型，草稿保留|真实createHost关闭重启→原Task URL/GET/SSE/组件|592 sdk-failure-reopened-draft四图；browser-results providerBefore2/after2、bytes/mtime不变；moved永久SDK回归|最终raw native所有message均无nativeRequestId持久字段|PASS|
|R1/R6.1可见性/确认/发布/企业关联|已知同值才确认/发布，unknown拒绝零副作用|Host代码与817字节一致；helper仅修改建议展示|继承817独立privacy8例/目标suite；592 public-drawer/preview八图、old-capability-hint/refused八图，零work|本轮未改Host门禁、connector、store；新build实际原UI再次核|PASS，原通过范围有效|
|R3连接/settings/迟到|两卡同源、GET无进度/模型，序号/Abort防旧返回|原组件/Host/settings字段与817一致|继承817真实核验account变更/草稿返回原图及目标例；本轮592设置/连接10图且实际断开两卡刷新0上游/0模型；原facts-ui亦在42/42|全delta不含ServiceConnections/settings/server，CSS字节同817|PASS本次范围；真实平台NOT_RUN|
|R4额度/控制边界|真实默认1/24，费用未知，无剩余伪造，控制与发布分权原合同|相关source零差异|592 public-preview四图资源行；817 control/quota42例及privacy拒绝零副作用继续有效|不改变publish/control、额度、授权格式|PASS|
|166/169/统一入口|原接单器/只读native保护及owner/profile保持|原server、reader、session lifecycle均未改|817直接61+其他相关目标例有效；本轮592真实重开/原JSONL保存|实际Mac实机/真实GitHub仍NOT_RUN|PASS工程接缝|
|官方Pi/MCP/四原则|不改官方包/方法/schema；不新增Runtime、Host模型、额外用户动作|新改仅只读投影/UI parser/DTO与测试/spec说明|8包3231文件再对照0差异；boundary592PASS；typecheck0；原lock/audit输入不变|69c测试归属门禁失败已保留，592仅原样迁移入已有核准测试，不增白名单|PASS|
|PM01–03|原817固定FAIL/RED保留；最小适配目标明确|spec§8/tasks PM记录|原report/log/native保留；PM sdk-red01 3FAIL可读；本次2原探针GREEN|无追改历史FAIL|PASS|
|PM04 / D01/D04/R05–07|完整候选非作者受影响复核和检查分别如实|本报告+前次完整矩阵+本增量矩阵|42/42、20/20、独立5/5、原探针2GREEN、592browser40主链+10设置图；PM592full-check另行中|独立复核通过不代表未完成的PM全量/CI通过|本复核范围PASS；完整check待PM实际结果|
|D03/AB18/PM05|真实新候选截图/冻结对照、焦点、窄屏，用户明确确认分列|592实际production build+Host|本次40原图及DOM-CSS/time；同一冻结Demo前次24图；public打开goal焦点/Escape回原触发|592 CSS与817完全相同；旧窄屏footer两行vsDemo单行、设置分类+2x2vsDemo3+1差异保留|受影响展示PASS；用户确认待执行|
|PM06/AB21|PRhead CI/合并/mainCI及用户验收分开|尚未发生|无GitHub写入/PR/合并；真实平台/模型/业务/设备未授权|817全量3个issue12110秒FAIL、后143中断/单跑6PASS不关闭未知根因，不当新候选结果|待执行；旧FAIL/UNKNOWN保留|
