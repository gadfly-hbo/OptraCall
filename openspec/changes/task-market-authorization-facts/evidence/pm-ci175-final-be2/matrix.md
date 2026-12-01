# be2406a 完整候选逐项终验矩阵

固定候选be2406a8a6a1806428176e8533073d43f402944d；基准固定v0.5三件@7cc59ea、Issue167全部12评论、现spec R6/§8；源初末clean。PASS限本题/受影响接缝，不扩大为原一期全部专业/平台验收。

|基准/条目|预期|实际代码/入口|实际证据|差异/复用依据|结论|
|---|---|---|---|---|---|
|R1/R5/R6.1，C01/C02/R02/R03|实际准入仓public/private/unknown，确认已知同值，漂移/未知拒绝，副作用为零|server.repositoryFact→原dispatchHostRead→metadata mapper；ExternalDispatch.authorize门禁在企业关联前，publish门禁在预留前|本轮product-key-paths 46PASS含14仓库例；原817独立8门禁、592真实public/旧能力图|19src完整main diff重读；592→be2 src零变更|PASS，真实平台NOT_RUN|
|R1旧连接/403|缺search_repositories不自动扩权，unknown/提示重核|原connection冻结tools/read scope和准确仓query，Drawer capabilityHint|46PASS含scope/query逃逸负例；亲看old-capability-refused390亮、sidecar；原真实旧能力零work|既有门禁不变|PASS|
|R2/R6.2/§8，C03/R04/R05|旧失败不当本轮，SDK在port前拒绝仍failed且定位|context-presentation准确session/run/call只读nativeRequestId；helper原parser定位code/field|本轮46PASS含真实Pi缺summary、portCalls0、同run成功再失败；原2真实SDK反例GREEN/原native已读|官方schema未放宽、不解析SDK参数错误正文、不回写JSONL|PASS；原817 F1历史FAIL不变|
|R2/R6.2/§8 同run/跨run|同run最后失败failed，纠正current，新run未准备none，旧成功stale|App only current预填；helper反向原toolResult，payload/native冲突跳过|本轮proposal/identity suite；592原浏览器40图/API、亲看同run先成后败及纠正图|仅展示投影，不新增运行身份|PASS|
|§8共享投影/原件|缺界/异session/错call/重复字节不得猜，原引用及用户文字保持|presentContextMessages原optional元数据，现history/live/战略消费者|本轮native identity/port suite；前轮42消费者+5独立边界+20迁移后日志实读，原重开bytes/mtime相同Provider2→2|投影3源码对592一致，非业务/授权权威|PASS本题影响范围|
|R3/C04|设置两卡同源及时、本地GET、错任务/迟到保护|Settings/Drawer既有事件、AbortController+sequence|本轮facts-ui目标例；592 settings-results实际断开两卡0模型0上游、10图原记录|无新增产品轮询；元数据有界读取与GitHub进度读取分开|PASS|
|R4/C05|真实1work/24h，费用未知，不猜剩余；UNKNOWN已占保留|Drawer DEFAULT策略与实际Host normalize一致、snapshot原策略|本轮facts-ui；亲看public-preview390暗原资源行；817 control/quota42例原矩阵|当前入口无更低策略输入；未来入口不可泛化|PASS本入口|
|v0.5§5/AB01/06/07/08/10/16/17/19|内部/取消零外派、零摘录、四段/409保留、UNKNOWN不重发/额度保全|原TaskWorkMode/Drawer/publisher/control/store|本轮UI/port目标例；592真实零work路径；817控制/额度42及独立privacy8证据|新等待只读GET不触及产品|PASS本次相关边界|
|v0.5AB02/03/04/05/09/11/12/13/14/15/20，E01/02/04/05/06/07/08/12|原本地MCP/云接单/交付/核验/权限权威不退化|完整diff不改这些业务算法；connector只扩准确准入仓只读metadata|817已核166/169接缝61例、原矩阵；本轮native保护11目标中的10例|有依据未变，不重复一期整包|未变接缝范围PASS；全平台未认证|
|169 N01–04/IN07|native路径/硬链/重复ID/字节/并发保护不降低|native-session-snapshot及history/lifecycle对592/main零变更|本轮原样native10PASS，真settled并发read仍409；74d负对照FAIL|SDK/保护判断无修改|PASS工程范围；Mac实机NOT_RUN|
|CI175 第三轮等待|仅配置退休精确409允许有限只读等待，其它错误保持fail|idle(changed,true)，其它idle默认false；原20s/20ms|原样DW PASS；实际helper14边界；两409后200正例，坏码/其它状态/坏JSON/transport/正常阶段409负例|仅中间保护拒绝不当终态|PASS|
|CI175 持续拒绝/错误终态|持续409不成功，错request/running不成功，completed仍被后置禁令拒绝|原deadline抛错，原request/nonrunning/idle，外层非completed|14边界：真实20018ms/963前轮或最终见log，零writes；时钟控制3种终态反例；completed后置assert负例|未扩timeout；精确源码提取见logs/extracted-helper.txt|PASS|
|CI175 真实交错|真SDK原settled追加跨beforestat，旧测试FAIL，新候选只读恢复且全部业务约束有效|自有replay/control调度barrier，实际原append/read/error/response保留|replay1PASS/1冲突/Provider5次；control原409!=200预期FAIL；前后+553B原native、同request cancelled|测试helper保持实际be2原码；调度/记录器与native原件明确区分|PASS，旧FAIL原样保全|
|v0.5§9/AB18/D03/E09/E11|布局/导航/默认/失败/恢复/焦点返回按冻结基准，真实产品原图用户确认|实际592 build原组件、40主链+10设置图，原DOM/CSS与API记录|本轮亲看已确认7图，50图hash/sidecar，原817三宽亮暗Demo/产品矩阵，592原焦点/Escape断言|src/CSS/构建/配置/冻结输入逐字不变，沿用准确592身份，未新拍|适用复核PASS；用户已确认两处继承差异|
|CI175新增Demo/UI?|无新增产品行为/交互时无需新Demo/截图|diff仅1测试+1追加结果，6957路径全比较|source-map完整blob清单，完整592/74d diff|原592图与74d确认继续对应be2|PASS，无新增确认需求|
|四原则/IN01–07/依赖|Host治理，Agent自主纠错，统一Pi原owner，无重放/第二Runtime/包升级/非必要用户动作|原project-tasks/Interface v3；新仅test GET轮询|19src diff；真实SDK关键链；标准boundary实体副本PASS；3231发行文件同前官方对照原件|Pi1.4.0/MCP1.32.2/crossspawn7.1不变，无白名单变化|PASS本题影响范围|
|A01–04/B01–04|输入固定、真实原反例、既有设计与读证据完整|冻结三件、Issue历史、原Demo阅读/DOM、现spec|frozen hash、完整原矩阵及首审/817 SDK FAIL原文、592修后日志|本轮不追改作者/前复核历史|PASS本轮核对|
|D01–05/R01–07/PM01–04|从原候选/main整合、RED/GREEN、非作者完整/增量复核可追溯|00f→817→69c→592→74d→be2；原FAIL保留|本报告/原817矩阵、592矩阵、74d映射、PM本地完整原身份结果|新目标结果不冒充完整本地check|本轮独立范围PASS；历史限制保留|
|PM05/AB21/E11|用户最终真实产品图及列明差异明确确认|Issue7316372804原话“确认截图，继续 PR、CI 和合并”|connector原评论已读回、7原图本轮已看|tasks旧检查点不覆写后续明确授权；运行资产无差异|已授权/继续有效，不重复索取|
|PM06/AB21/E11|实际head full Check及获授权squash/main push Check分别核|be2 Check46689548003运行中|本轮connector commit workflow reads|原74d46682367426 FAIL不改；本轮局部PASS不替代CI|待CI；未提前工程完成|
|L01–04/设备与平台|延期/未授权保持；真实平台/模型/业务/Mac/部署分别验证|无额外产品开关/远端MCP/WB动作|无这类调用/写入|合成Provider/MCP/receiver ready均明确标注|NOT_RUN/延期保持|
