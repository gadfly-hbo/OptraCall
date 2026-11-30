# 9b4f719 增量运行时与远端证据独立复核

候选 `9b4f719344d21c8316f12c0a7726b8bea3fbd93e`，复核者 `/root/v05_3459_runtime_review`，仅本增量和归档范围 **PASS**。无必须修复发现。原3459/1098159 FAIL、9404/c506限定PASS及81a478图/旧版补验原报告均不改字节、只沿原实测范围适用；本次不宣称重跑未变化完整长链或浏览器验收。

此前已实际独立读取AGENTS、工程规范v1.18的四原则/官方包/IN01–07、统一会话说明及冻结7cc59ea v0.5 spec/tasks/Demo源码/指南；本轮Git核对这些输入和关键运行路径相对81a478无变化。固定detached源码、测试及冻结件只读，tracked零修改；唯一untracked为PM同版本依赖链接。无实现、Git/Issue/PR/远端写入，无产品真实账号/模型/业务/设备操作；工程GitHub只读回执按本次明确授权完成。

## 归档实物及远端实际接收

`runtime-graph-rollback-81a478/`在固定Git对象中48/48文件均实际读取，bytes/SHA256逐件匹配原公开白名单包和manifest。manifest自身SHA256为 `b0db05336612b53617416a60f148245598db838e6114d05ca5bf9bc94776c877`，原报告SHA256为 `c43423731db11092506a2dfacbe8056a84129cd1a1e6545de2aeb711f19706bb`。

另外实际调用GitHub插件 `fetch_file`，固定完整9b SHA并以base64读取远端9件：manifest、REPORT、result、matrix、正常graph事实、UNKNOWN回退事实、fixture原来源hash、70wheel官方来源hash、安装后491件完整性事实。解码后字节同时匹配远端Git blob SHA、本地固定对象及原公开导出。真实读取原报告限定与21条矩阵，实际解析图/权限负例、旧读0模型及UNKNOWN保全、70个官方来源与Semantica固定hash、491件安装保全，不以PR摘要或PM ls-remote代替。完整回执见archive-readback.json及remote-facts-part1/2.json，实际远端原文在本隔离根remote-canonical/。

这48件与本人构建的安全白名单完全相同，只含公开脱敏定义引用/合成探针、typedfacts、必要stdout和报告；不包含原始native/Provider请求、凭据配置、真实资料、wheel/venv或运行目录。原fixture失败、自有探针失败和启动超时原因NOT_PROVED均实际可读，原结论没有被总PASS覆盖。必要原文永久位置是仓库 `openspec/changes/agent-brain-external-collaboration/v0.5/evidence/pm-review/runtime-graph-rollback-81a478/`，非仅临时hash。

## 增量代码与实际验证

81→9b只有server的owner内delivery DTO、App本地刷新及交付/协作失败展示和相应测试。原Agent、Pi/MCP、公共会话、Store/semantic/graph/Skill、原交付文件读取、授权/外发/业务核验/续接、所有Extension及依赖不变。source-applicability.json记录实际差异和所有无变关键路径。

独立非作者owner-dto-probe.ts使用原ProjectStore/ExternalWorkStore在隔离根创建A/B/C三个Task，按原API记合成云快照、失败保全及各自停止记录；然后真实 `host-entry → runHost`启动，仅正常GET。A/B均只见自己的work/pull/stop，A无B的workId/stopRequestId/独有marker，空owner无任何work，缺失Task404。新delivery DTO的cloudPull与原summary逐字结构相等，保留delivered云阶段与content_hash_mismatch本地失败，0 DeliveryRef/0 ReviewDecision，不伪造成功；GET前后原ledger字节精确不变。没有配置Provider或外部连接器。此探针证明DTO权限/只读，不把预置的合成verified快照当真实云证明。

独立实际运行三文件：`tests/external-cloud-preserve-host.test.ts tests/external-delivery-ui.test.ts tests/external-work-panel-v2-ui.test.ts`，42/42 PASS、0SKIP、exit0。包括原连接器真实loopback读取、坏hash保全失败后0交付，以及前端失败原因/可信云阶段区分和显示失败时无pull/Agent操作。没有更改测试或断言；作者的RED历史不冒称本人重跑RED。

App的non-statusOnly snapshot、原native publish/review执行结束、run.settled和显式observe读回只递增dispatchNonce。实际消费者的refreshToken变化沿readTaskExternalDispatch等原GET重读已有本地账本；不会调用pullExternalWork或发起原Agent turn。run.settled兼顾嵌套工具及UNKNOWN/失败后的读回，原工具执行/本地持久化权威未变。真实浏览器原事件触发/网络检查由独立UI复核者负责；本人的App这部分是完整源码因果核查，没有冒称浏览器实测。

新DTO先按URL原Task准入，listWorks与listCloudPulls同时带projectId/taskId；后者按该owner所属work集合过滤，stopRequests逐该work取得。它只是把原summary已可读的同源状态用于交付页，不扩展owner、文件、资料、云写或Agent执行资格。失败卡按未保全delivery标示，现有交付和Agent专业结论不被清空；Host没有代Agent判断内容专业正确。

## 四原则、IN01–07及适用边界

Host提供当前状态/失败与权限环境，原Agent继续自主读取/判断/保存；复用原Pi/公共会话，没有新Runtime、SDK方法/原型覆写或安装包改动。自动更新本地显示减少导航，不增加人的普通读取审批，也不把手动云拉取变为轮询或自动调用。IN01输入已读；IN02/03原owner注入和生命周期；IN04业务差异/判断保留；IN05实际owner隔离和只读证明；IN06无公共Interface/新内部导入例外；IN07受影响实际Host与前端回归已跑，未变化消费者沿先前限定矩阵，非本轮全部重跑。

因此原9404的41条运行时矩阵、c506门禁/连接器、81a478图及旧版回退工程证据在原限制下适用于9b。macOS OS保护、真实模型/账号/公网云运行/业务图采用、真实设备、完整数据库回退、浏览器视觉及实时事件行为、CI/部署/用户产品体验仍分别按原NOT_RUN或其他实际执行者的范围登记，本报告不覆盖这些验收。
