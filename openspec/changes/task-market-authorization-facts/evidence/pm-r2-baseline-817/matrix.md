# 817851c 独立逐项复核矩阵

基准：Issue167 正文及评论至7314587648（原始导出 issue.json / issue-comments.json）；冻结 v0.5 `7cc59ea57d16848667d3f743d37c743dfb5650d1`；本次spec/tasks/result取817851c。R6优先于历史R1/C02“覆盖客户端”的旧描述。预期先列于expectations.md，随后检查完整main→候选差异。以下PASS仅限本次修改及受影响接缝，未重做原一期所有未变特性。

|基准版本/条目|预期|实际代码及生产入口/状态|独立截图或实跑证据|差异|结论|
|---|---|---|---|---|---|
|167 R1、R5事实类型/旧记录|public/private/unknown准确，精确仓metadata，旧记录不改|external-work-types.ts mapper；external-work-store.ts parseRepository；server.ts repositoryFact|targeted.log；product-public/private/unknown/403-*.png|真实GitHub未授权，使用原RemoteServiceBackend+合成MCP|PASS工程范围；真实平台NOT_RUN|
|R1、C01可信能力|绑定repo/read工具，禁止任意query、跨仓、缺能力扩权|service-connection-manager.ts dispatchHostRead；service-connection-mcp.ts enforceGithubRepository|targeted.log metadata scope/query cases；browser-old-results.json|旧能力集缺search_repositories时拒绝并准确提示重核|PASS|
|R6.1、C02/R03 authorize|展示private→public、反向、known/unknown及unknown→unknown拒绝，零grant/work/企业关联/额度|external-dispatch.ts authorize事实门禁在associateProject/createGrant前|probes `.local/independent-privacy.test.ts`；independent-privacy-02.log 五种拒绝；product-drift-refused-reread-public.png|未覆盖/改记原确认|PASS|
|R6.1 authorize读失败|无seam/403/离线/空/错shape不猜，拒绝|#readRepositoryFact+#authorize|targeted.log R6.1不可核实矩阵；product-403/unknown-*.png；old-connection-refused-*.png|403界面统一明确未知，无伪private|PASS|
|R6.1 publish|已知同值才发布；unknown/读失败/漂移零reservation/transport|external-dispatch.ts publish→#assertRepositoryVisibility→publisher|targeted.log；independent-privacy-02.log public同值1次、private/unknown拒绝且publication空|legacy无protocol按冻结R6原合同保持|PASS|
|R1/R6.1真实恢复|拒绝后重读实际public，再由用户重确认，不自动重放|ExternalDispatchDrawer.tsx factsNonce + confirm catch|browser-results.json；product-drift-private-before / refused-reread-public / reconfirmed|第1次拒绝works=[]，第2次才1 authorized work；Provider未发布工单|PASS|
|R2/R5 Host结构错误|缺必填返回isError+code/field/message，Agent可自修，不补业务内容|external-work-proposal.ts；external-agent-port.ts|targeted.log direct port例；product-structured-failure-1440-light.png（summary=' '通过SDK schema后被Host拒绝）|仅证明已进入port的错误，不能覆盖SDK预校验|PASS子范围|
|R2/R5/R6.2 实际SDK必填错误|缺summary等本轮应failed，可定位，不让旧/先前成功背书|project-session.ts strict tool schema在port前校验；helper仅看JSON payload.requestId|sdk-missing-summary.log/json：portCalls0、native isError但view=none；product-sdk-missing-summary-1440-light.png显示stale|真实SDK错误缺payload requestId，被helper跳过|FAIL F1/P2 阻断|
|R2/R6.2 同run顺序|同run成功后失败为failed，失败后成功为current|helper反向遍历；SDK错误分支无归属|sdk-success-then-missing.log/json：真实Pi同run两次toolResult，最后失败，view仍current|先前成功冒充本轮最后一次结果|FAIL F1，同根因|
|R6.2旧失败/旧建议|previous-run失败，新run未准备应none；旧成功stale；Host结构错误同run正确|external-proposal-state.ts；App only current prefill|targeted.log 13个helper/port例；product-stale-proposal-1440-light.png|已修首审旧失败反例；不能推出上两行已修|PASS限定子范围|
|R2身份/原native|owner/project/task/native不换；无授权/外发副作用|原project-tasks profile/ProjectAgent/createExternalAgentPort|真实SDK两个反例原JSONL；browser-data-02原Task；targeted.log owner/cancel cases|无新Runtime/持久suggestion表；失败结果仅requestId，其他归属来自原task native|PASS归属架构；SDK失败归属FAIL F1|
|R3/C04设置两卡|连接建立/核验/断开/账号变更同源及时一致|ExternalDispatchSettings与ServiceConnections事件；/api/external-dispatch/settings取global list|browser-disconnect-results.json；browser-refresh-results.json；product-connection-event-actually-disconnected.png / verified-account-change.png|真实点击断开确认、显式核验后account label更新；0模型、0 tools/call；核验本身有6次身份/目录协议请求|PASS|
|R3/C04授权事实刷新|本地GET仅准确事实、不查GitHub进度/自动模型|Drawer connection event→dispatch-options→repositoryFact（bounded metadata）|targeted.log R3事件/迟到/错任务；browser-results remote工具仅search_repositories|前端GET会在Host读取repo元数据；不是GitHub工单进度拉取|PASS|
|R3迟到防护|旧fetch或错任务不得覆盖新事实|sequence refs+AbortController，两效应cleanup|targeted.log R3 drawer/settings迟到负例；service host-read账号中途撤权|真实浏览器无人工网络乱序注入，确定性组件/服务目标例覆盖|PASS工程范围|
|R4/C05真实额度|当前1 work/24h，费用未知，不伪造剩余；UNKNOWN历史额度保留|Drawer发送无自定resourcePolicy；Host normalize默认；store/authorize原窗口|product-preview-*.png；targeted.log；control-and-quota.log UNKNOWN/cancel历史|当前入口没有更低策略输入，常量等于本次真实输入默认；未来其他入口不可据此继承|PASS本入口|
|v0.5 §5/§6control/publish|新披露publish门禁；控制评论按原合同，不因取消动作被新gate阻塞|dispatch.control→publisher.control；renderExternalWorkControl保存真实Review/取消且body不可任意供给|control-and-quota.log 42/42；targeted.log agent-port-v2；完整diff未改control实现|control不调用可见性门禁是原已确认分权，不能因此认定泄露任意新增正文|PASS本次边界|
|166 I166-03接缝|设置真实repositories，加载不自动receiver-check，显式有界核对|server settings DTO保留main166字段；ExternalDispatchSettings相同消费|main166-169-seams.log；external-settings-v2-ui目标测试；browser设置加载/连接事件|browser readiness使用明确Host合成seam ready，不能证明真实receiver ready|PASS整合；真实平台NOT_RUN|
|166 I166-01/02/04保持|canonical空树404特例、其余失败关闭、诊断脱敏不退化|main→817不改receiver模块；server两个独立新增hunk|main166-169-seams.log 真实Host/REST目标例|未安装真实workflow、不变权限|PASS接缝|
|169 N01–04保持|只读native/原JSONL保护和精确Mac alias保留|native-session-snapshot.ts与main字节一致；原public parser/inMemory投影|targeted.log controlled alias 8例+2实机SKIP；main166-169-seams.log；浏览器原Task多次保存/重开|实际Linux，Mac路径与安装NOT_RUN|PASS工程分支；N05 NOT_RUN|
|v0.5§9/AB18 Drawer|桌面540px，390全宽，四段/企业/可信repo/account/材料/期限/自动核验/快照/固定footer|ExternalDispatchDrawer + external-dispatch.css，真实build原组件|demo-drawer/preview-三宽亮暗对product-四态/preview；DOM-CSS JSON每图随附|产品可信数据和零摘录不同于Demo合成固定资料；窄屏footer继承main两行，Demo一行（原CSS本次未改）|主要骨架PASS；像素/窄屏继承差异保留|
|v0.5§9/AB18导航/默认/返回|四入口、默认24h/auto true、内部/取消不外发，焦点/Tab/Escape/返回|App/TaskWorkModeCard/Drawer，原task URL|browser-results Escape24次回原触发；browser-old Tab6次首尾圈定；product-settings-return-draft.png|程序fill后焦点在criteria，打开时自动焦点在goal；窄屏无横向溢出|PASS受影响路径|
|v0.5 §9设置四区|GitHub/receiver/localMCP/后续只读信息，原设置导航|ExternalDispatchSettings，原global连接分类|demo-settings-* / product-settings-*三宽亮暗；actual disconnect screenshot|生产继承main的设置分类+2x2四卡，不是Demo3+1整页像素复制；本次未动CSS/导航|PASS新增状态；继承布局差异明示|
|AB01/06/07/08/10/16/17/19|内部仍可选，四段/409保留、零摘录、UNKNOWN不重发、原权限/额度/资料保留|相关代码完整main diff；原Host/port/publisher tests|targeted.log + control-and-quota.log；独立privacy 8例；真实UI零摘录/拒绝字段保留|未重复一期未变全量，不能声称所有AB总PASS|PASS本次触及行为|
|AB02/03/04/05/09/11/12/13/14/15/20|原本地资产/云接单/交付/核验权威保持|本次除repo读取工具白名单、参数说明文字外，不改这些业务算法/SDK生命周期|完整main diff＋目标agent-port/receiver/readscope回归|原一期全面专业/真实平台验收不在本次重做；不沿用作者总PASS代证|未变范围有依据不重复；相关接缝PASS|
|AB21/E11/D04截图确认与GitCI|独立复核、用户实际确认、PRhead/mainCI分列|本独立报告；用户确认未发生；未开PR/合并|report.md、原图/manifest；Issue最新评论|F1阻断且用户明确确认仍待|FAIL当前候选；后续步骤待执行|

## 本单任务逐项追溯

|任务|独立判定与证据|
|---|---|
|A01|PASS：实际读取AGENTS、工程规范全适用段、IN01–07说明、Issue最新正文/7评论；无图MCP工具可用，文本定位fallback。|
|A02|PASS：冻结spec/tasks/Demo完整SHA256见manifest；本单spec/tasks/result读取817。|
|A03|PASS本复核：真实Chromium实际操作冻结Demo，24图与demo-results；作者开工历史回执仅作历史线索。|
|A04|既有区域事实文字与额度补齐，无新导航/授权模型；复核与Issue采用同解释；不另改冻结输入。|
|B01|原RED可读；首审private→public/unknown失守真实日志保留pm-review-r1；本次独立门禁8例GREEN。|
|B02|原RED可读，但只证明直接port；本次SDK预校验路径FAIL F1，原勾选不能覆盖。|
|B03|原RED可读；独立真断开/显式核验事件两卡一致GREEN。|
|B04|原RED可读；独立实际preview真1/24h/费用未知GREEN。|
|C01|PASS：原可信连接metadata/read scope/query，旧连接提示。|
|C02|按R6新规则PASS；历史文字覆盖客户端值不作现行规则。|
|C03|部分FAIL F1：Host结构错误/工具说明正确；SDK错误UI归属缺口。|
|C04|PASS：事件同源、局部GET、sequence/abort保护与真实断开/核验截图。|
|C05|PASS本入口实际默认额度，无剩余伪造。|
|D01|作者新增suite全绿不能替代SDK反例，故本候选验收FAIL。|
|D02|作者R1 full-check日志可读；本复核不重复无变化全量。独立目标237PASS/2SKIP；audit high0/critical0；PM817完整检查另记。|
|D03|本复核三宽亮暗与焦点/Tab/返回已独立实跑，存在明确继承视觉差异；非像素一致结论，用户未确认。|
|D04|作者侧预检历史存在，不替代本次最终独立结论。|
|D05|Issue交回00f43d3可读；PM817整合身份核定；领取方停写回执可读；未开PR/合并。|
|R01|PASS：从原候选续修、无冲突整合418e9f4，再PM合5202459；原候选/FAIL保留。|
|R02|首审F1真实反例保全；本次私密→公开等拒绝GREEN。|
|R03|PASS：新门禁/企业关联顺序及零副作用8例。|
|R04|首审旧失败反例保全；新一轮旧失败归属目标例PASS。|
|R05|部分FAIL F1：port错误带requestId正确，SDK拦截错误没有请求归属。|
|R06|可见性矩阵PASS、结构错误同run/跨任务例PASS；真实SDK同run成功后缺必填FAIL，不能勾整体完成。|
|R07|工程目标检查/实际UI对照/作者交接存在；完整候选独立复核FAIL，须修后重新固定与受影响重验；用户确认/PR/CI待执行。|

冻结v0.5任务P01–P06为当时准备状态，Issue167当前明确引用已确认冻结件，不拿历史“待确认”文本撤销后续授权。E01/E02/E04/E05/E06/E07/E08/E12及L01–L04未变业务/延期保持原任务权威；本次只核有关接缝，不重新认证原一期整包。E03/E09/E10/E11、D01–D04在上述相关行有映射；外部平台/真实模型/业务/设备仍NOT_RUN。
