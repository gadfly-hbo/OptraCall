# Issue #176 PM 首审裁定

结论：**REQUEST_CHANGES，首次退回R1**。非作者完整复核确认5组P1、2组P2；完整npm run check为4450总/4249PASS/0FAIL/201条件SKIP、exit0，build标识5c0c8d2，high audit exit0。需求反例和原绿测试分层记录。候选源码只读，无产品修复、无PR/合并。

候选 `5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`，最新已核 main `8bb498fcbc0a756c7a4b7646b000cfb8c3680594`。唯一冻结设计为 `ee4afd104a0c3ac1529b772b795653b901598272` 下 v0.2 spec/tasks/Demo；身份和四文件实际 SHA256 见 candidate-identity.json。20 个改动路径在允许范围，package/lock/CI/脚本/import 白名单及一期 v0.5 未变；候选工作树干净。

## 必须修复的问题

### F1 · P1 · 新窄工具未进入真实Pi，主链路不可执行

非作者真实Host→官方Pi迁移：普通高权任务实际read合成CSV并创建旧work成功；收窄为有有效零摘录资格的会员包消费任务后，新turn完成但五个external工具全缺。project-runtime.ts:372仍要求 !o.memberPackWorkspaceRoot && !o.memberPackExecutionScope 才将externalWorkEnabled传给worker，候选虽在Host注入port，却未修改该旧guard。宽权限真实读取成功、旧客户/goal/summary未进入新Provider的原上下文屏障正例均分别保留；缺工具不能证明新工具可用或其旧work拒读已通过。需在原统一Runtime接通受控窄port，保留全部个人账号/原生高权工具保护，不另建Runtime或整体删guard。固定证据见非作者raw/migration-r2/observations.json、provider请求及真实states；Root已实际读回并核原源码。

### F2 · P1 · 用户没有确认完整实际出站字节

AC05/AC13、spec §3.3/§3.4/§6要求独立summary/标题及原renderExternalWorkIssue完整正文、SHA256/UTF-8字节数，确认=冻结=发布。实际抽屉只有goal/scope/forbidden/criteria，ExternalDispatchDrawer.tsx:227将summary补为scope.trim()，340–347的“确切外发内容预览”只列disclosures，零摘录时更称“不包含任何外发正文”。这不能覆盖工单目标/标题等实际会发出去的文本、账户/期限/领取规则和机器段。Root已亲自对照冻结1440-light-drawer与真实产品1440-light-drawer-bottom，非作者另有三宽亮暗交互证据。不是差一个文案，也不能改Demo迁就。应落实单独summary、全字节确认与最终冻结绑定，保留验证失败/取消零正式授权与零传输副作用。

### F3 · P1 · 历史再准入和I/O末端检查仍不完整

AC06–AC09、spec §4.2要求旧无元数据历史仅给不含内容的提示/opaque ID，并在I/O前后核当前资格。真实Host GET /external-dispatch已经contentMasked=true且隐藏summary，但server.ts:4570仍返回旧delivery.storage.logicalPath。host-dto-probe.ts在原Store生成全合成旧work及保全文件，再经真实Host读取，HTTP200返回WITHHELD_CUSTOMER_SEGMENT.csv；台账前后hash相同，模型/GitHub调用0。

另read-policy-probes.test.ts的正向同资格工作可读PASS；受控原Store getGrant I/O期间撤权后，ExternalDispatch.summarize仍用365–401起点捕获的policyCtx返回SYNTHETIC_CONFIRMED_SUMMARY/contentMasked=false（FAIL）。这是实际业务类的隔离调度反例，不冒称真实经营材料外泄或完整Host并发路径已实测。还发现同连接revision下task binding仓库选择变化不会改变旧policy判定；该单位级反例FAIL，Host绑定变更/停用再启用应补端到端永久回归，不能用缓存或相同连接revision复活旧政策。

### F4 · P1 · 撤权后的auditOnly仍是完整正文拉取

AC10/AC11、spec §5要求只核原发布/取消锚点和回执，不读新交付正文或复活Agent。原ExternalCloudPull仅到快照finish后才检查auditOnly。非作者原类/原平台夹具探针中auditOnly始终true，先issue_read/get及get_comments取得WITHHELD_NEW_DELIVERY_BODY_SYNTHETIC，且将新交付文件名保存到快照并返回。preserve=0、resume=0是正确的，但不能因此将此流程称为零正文审计。仅证明Host拉取与投影层，不声称Agent已收到该正文。需真正区分有界审计分支，维持原锚点、原owner/账户/仓库/字节、UNKNOWN及有限cancel幂等。

### F5 · P1 · 用户无法从产品界面建立Host专用绑定

AC03/AC04/AC13、spec §3.3要求在既有可信连接上选择目标仓/账户，不要求用户手填技术ID或API。候选有PUT /external-dispatch/binding和export setTaskExternalDispatchBinding，但src/host/ui无消费者，原task.serviceConnections仍拒绝受限项目。已核验全局连接并不自动生成新TaskRecord字段，因而正常首次流程无法得到dispatch-options.github。不能以审核夹具手动PUT建立绑定证明用户流程完成。修正应复用原已核验连接入口及窄出口，不恢复个人账号任意工具或自授企业资格。

### F6 · P2 · 抽屉草稿保留/退役行为不符合冻结交互

AC07/AC13、Demo-guide要求同轮取消/Escape再打开保留草稿，资格变更则旧高权稿退役且不自动重载。实际ExternalDispatchDrawer.tsx:85–89每次open重置字段；非作者三宽亮暗真实产品取消→重开均丢失SYNTHETIC_DRAFT_CANCEL。110–123的资格变化分支还重新从原proposal赋值，不能单靠此代码声明“旧稿已退役”。应区分正常取消保留与资格epoch变化后保全但不重载，并覆盖失败/恢复与焦点归还。

### F7 · P2 · 新能力默认开启

Issue正文、spec §8均明确默认关闭。server.ts:238以options.memberPackExternalDispatchEnabled !== false开启，正式main.ts只提供disable开关。default-flag-probe.ts在同一个全合成真实Host三对照中，省略flag→allowed=true；显式false→disabled/false；显式true→eligible/true。未执行发布或真实连接。需落实明确默认关闭与显式启用，回退仍允许有限cancel和审计，不扩大普通项目合同。

## 已跑验证及边界

- 标准npm ci --ignore-scripts，Node25.9.0/npm11.12.1；原输出保留。
- 作者新增4项测试实际4PASS/0FAIL/0SKIP；它们不覆盖上述完整产品/并发/字节确认要求，不能以名称“End-to-end”代替真实接缝。
- Root真实Host历史DTO、默认flag三对照及原业务类I/O/绑定探针原FAIL与正例分别保全。
- 作者回执提及tests/member-operations-pack.test.ts，但固定候选实际是member-operations-pack-store.test.ts；无法把这一命令文字当成可重放的49PASS原证据。作者早期TS/超时失败仅有总结，原日志访问缺口待补。非作者本轮完整check另记真实结果，不追改旧声称。
- source diff --check exit2仅docs/agent-session-integration.md:209末尾多空行，非功能反例，原输出保留。
- 真实GLM/其他LLM、真实GitHub业务外派、私有企业资料/凭据、macOS及设备均未运行。隔离原Pi路径、合成上游/权限夹具和真实平台验收分层记录。

## 首次返工归属与完成条件

这是首次PM审核，在同一Issue第一次退回原领取方Antigravity (cloud devbox) 续修R1，释放首次领取，须重新留言并回读唯一归属。**产品续接点是5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6，不是本证据提交，也不是从main重做。** 核届时最新main后保留续接点再整合。冻结设计仍为ee4afd104，不能改Demo迁就实现；R1逐项关闭F1–F7，补真实Host→Pi受限五工具的成功与旧记录拒绝、完整确认字节、仅审计分支、绑定更改/撤权/恢复与全部UI正反回归。对无法执行或未授权的路径保留NOT_RUN，不以缺工具或总PASS当作安全通过。原4项测试、所有首轮FAIL/UNKNOWN/夹具失败、原候选及证据均保留。

R1交回须提供完整候选与逐项矩阵、固定版本UI对照/原图、实际命令原输出和失败/未验范围；原回执中不存在的文件名命令及不可访问失败日志应纠正来源或如实标缺，不造历史证据。接入说明末尾空行属顺手格式修正。仍按同一正式工单/工程规范，不开PR或合并；二次交回后由PM终审。

## 可访问证据与保管

本目录report.md为PM裁定，[independent/report.md](independent/report.md)与[matrix.md](independent/matrix.md)是完整非作者报告及AC01–AC14/E01–E06/四原则矩阵。上文PM文件名均相对[pm/](pm/)，非作者文件相对[independent/](independent/)。各自manifest及顶层归档清单核对原载荷长度/SHA256，未把运行Host的auth/settings/config或凭据根复制进来。所有公开资料为合成或已公开源码/官方发行信息，真实模型/业务账号/私有数据/设备NOT_RUN。固定候选源和冻结版本未改，GitHub首审回执引用本证据提交作长期入口；保全责任为PM Codex /root。

终稿只将F3的字段定位从相邻4569行纠正为4570行，采用独立metadata-review.md已指出的定位提示；产品、输入、结论和原证据不变，独立核定的原PM文档副本亦保留。
