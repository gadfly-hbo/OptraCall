# Issue #176 首轮完整候选独立复核

结论：**REQUEST_CHANGES**。固定候选 `5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6` 存在 5 组 P1 和 2 组 P2。当前不能通过完整产品验收或进入 PR 前截图确认。已发现阻断后仍继续检查其余可独立验证范围；没有修改候选产品、测试、规格或冻结件。

复核者是独立于候选全部作者的 Codex 子实例 `/root/issue176_first_independent`，以不继承作者会话的聚焦任务开始。PM 提供的工单与候选身份是输入；先读取冻结 spec/tasks/demo-guide 并自行导出验收预期，再检查完整差异、实际 Host/Pi/界面。PM 后续提供的探针明确列作补充证据，已独立读回探针与原响应并核源代码，不冒充本实例执行。没有可用 codebase graph 工具，依 AGENTS 记录使用 `rg` 降级。

## 固定输入、环境与可复现入口

| 项目 | 核定值 |
| --- | --- |
| main 基线 | `8bb498fcbc0a756c7a4b7646b000cfb8c3680594`，也是候选 merge-base |
| 完整候选 | `5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`，独立 detached 树 `/workspace/OptraCall-176-independent` |
| 冻结设计 | `ee4afd104a0c3ac1529b772b795653b901598272`；实际冻结树 HEAD 已核相符 |
| 冻结文件 | `raw/frozen-spec.md`、`raw/frozen-tasks.md`、`raw/frozen-demo-guide.md`、`raw/frozen-demo.html`，摘要见 manifest |
| 规则 | 候选根 AGENTS、工程规范 v1.18 第2–4节/IN01–IN07、Interface v3 接入说明；按维护索引读 Pi 原包风险、会员包原合同、一期 v0.5 及 #167 可见性规则 |
| 工具链 | `/workspace/scratch/visual-ci-toolchain/bin`：Node `25.9.0` / npm `11.12.1`；Playwright 原安装与 `/usr/bin/chromium` headless |
| 产品运行 | 实际 `createHost` + 候选全产品 `dist`，回环 `41077`；实际产品构建 commit=候选、tree=`e70d03615bdf33bf81f298e49ca71997e0c2d91b`、dirty=false；见 `raw/product/ui-build-identity.json` |
| 数据与传输 | 全部合成企业、项目、文件、账号和上游；原 RemoteServiceBackend / Pi/MCP 传输，仅把 GitHub MCP 请求映射至回环上游。其他外网拒绝；没有真实账号、模型、业务资料或设备操作 |

冻结 Demo 已实际浏览器渲染并操作 task/drawer/policy/history/revoked，1440×1000、1024×900、390×844 各亮暗，共30张原图；亲自查看代表画面和后续对照。首次 file:// 被 Chromium 管理策略拒绝，原错误保留，改为回环 HTTP 发送同一原文件，没有修改 Demo。实际产品另走真实 App、Host 和原组件，未注入 CSS、未静态仿制，未把 Demo 截图当产品证据。

## 必须修复的发现

### F1 · P1 · 受限项目的五个外派工具仍被 worker 参数门禁关闭

冻结 D05/AC03/AC07/AC08 要求原 Agent 自主建议、读取新合格工单、发布和核验。`server.ts:901` 已向符合资格的受限任务注入 port，但 `src/agent/project-runtime.ts:372` 仍写成 `externalWorkEnabled = Boolean(externalWork && ordinary && !o.memberPackWorkspaceRoot && !o.memberPackExecutionScope)`。因此会员包工作区永远不会把该 port 传入 worker，`project-session.ts:672` 的五工具注册不生效。

`migration-probe.mjs` 经实际 Host→原 Pi→回环合成 Provider：普通任务原生 read 真读 `high-private.csv`，Provider 真收到 `SYNTHETIC_WITHHELD_OLD_CUSTOMER`，并经原 HTTP authorize 生成无 memberPackPolicy 的旧 work；再关联有会员包企业，经原 grantAuthority 获得有效零摘录资格并发起新 turn。两轮都 completed，普通轮有五个 external 工具，受限轮只有22个工具且五个 external 工具全缺。参见 `raw/migration-r2/{observations.json,provider-requests.sanitized.json,wide-state.json,narrow-state.json}`。

收窄后的 Provider 未收到旧明细/旧 goal/summary，证明该场景原上下文屏障有效；**缺工具并不证明新工具历史再准入通过**。准确旧模板反例、Agent 发布和本地 review→固定 control 的真实新工具成功路径被本缺陷阻断。

### F2 · P1 · 确认前没有完整实际出站字节预览，summary 被 scope 覆盖

冻结 spec3.3/6、AC05 要求独立可见且必填的 summary/标题，以及原 renderer 生成的完整正文、SHA256和UTF-8长度。`ExternalDispatchDrawer.tsx:217`–`:237` 直接将编辑字段 trim 后提交，并把 `summary` 写成 `scope.trim()`；表单只有 goal/scope/forbidden/criteria 四段，未保留原建议的 summary。`:343` 的“确切外发内容预览”只显示 disclosures，零摘录时甚至说“本次授权不包含任何外发正文”，没有 Issue 完整授权、领取规则、claim 示例和 register；组件没有调用 `renderExternalWorkIssue`，没有全正文 hash/字节数。

六种实际布局均观测到4个 textarea、0个 summary字段、0个完整 renderer pre/hash。原图 `raw/product/screenshots/*-ready-drawer-{top,bottom}.png`，DOM及 `ui-observations-ready.json` 可回读。`product-states.mjs` 真从 UI 确认得到201，随后同一原 renderer 的完整 body 经真实 Host/Pi MCP 传输发布成功；确认时没有展示的正文实际存在于 `raw/product/outbound-body.txt`。用户只确认过摘要不能替代本冻结合同要求的完整字节确认。

### F3 · P1 · 历史再准入遗漏内容字段和 I/O 后复核，绑定变更不能可靠退役旧 policy

1. `server.ts:4570` 对 contentMasked work 仍返回 `deliveryPreservation.files[].logicalPath`。PM 原实际 Host探针（本实例独立读回）在summary已遮蔽、原台账hash不变时仍收到 `WITHHELD_CUSTOMER_SEGMENT.csv`。见 `raw/pm-supplement/host-dto-{probe.log,response.json}`。这违反冻结旧记录只给无正文提示与opaque ID的要求；不是已证明 Agent 收到整份旧文件。
2. `external-dispatch.ts:367`–`:400` 的 summarize只在开始捕获一次 policy，之后异步读取 grant、评语、交付，不在返回前再准入。PM 因果探针以原 Store 子类仅控制 I/O 调度：起始同policy正例PASS；getGrant I/O期间撤权后，返回仍带 `SYNTHETIC_CONFIRMED_SUMMARY`、contentMasked=false、policyMatched=true，原FAIL保留。见 `raw/pm-supplement/read-policy-probes.*`。这证明该 facade 的竞态；没有声称已复现真实业务并发泄露。
3. `external-dispatch.ts:95`–`:101` 只比连接ID/账户/连接revision与原仓库是否仍在列表；`memberPackPolicy.bindingRevision` 是 connection revision，没有任务绑定修订。保持原仓库并新增获准目标时，同连接revision的旧policy仍readable（同一补充探针第二原FAIL）。`server.ts:4535` 后虽调用退役函数，该函数只取消“不再readable”的work，不能按冻结合同让此绑定变化退役。此子项是已证合同遗漏，未宣称增加仓库已使旧字节发到新仓库。

### F4 · P1 · auditOnly直到保存快照后才检查，仍读新交付正文并返回新交付引用

`external-cloud-pull.ts:300` 读整份Issue，`:312` 开始取全部评论，`:365` 投影新deliveries，`:391`登记云端事件，`:415`先finish保存快照；到`:417`才第一次检查auditOnly，它只阻断后续preserve/onDeliveryPulled。

独立 `audit-probe.mjs` 对原 ExternalCloudPull 设置 auditOnly始终true，使用原 Store与原合成平台证明fixture：结果succeeded；在auditChecks=0时已调用issue_read/get及get_comments，真实返回合成 `WITHHELD_NEW_DELIVERY_BODY_SYNTHETIC`，并把新交付文件 `WITHHELD_NEW_CUSTOMER_SEGMENT.csv` 存入快照/返回调用方。`preserve=0`、`resume=0`，这两项确实正确。完整请求顺序/快照见 `raw/audit-probe/observations.json`，原命令日志见 `raw/audit-probe.log`。

本结论是失权审计仍读取新正文及引用，违反AC11；没有声称读取了真实业务正文、保全了新文件或Agent已经续接。

### F5 · P1 · 正常产品没有 Host绑定操作，缺绑定时反而引导启用被禁止的个人连接

新增 `external-dispatch-client.ts:315` 的 `setTaskExternalDispatchBinding` 没有任何产品消费者（独立 `rg` 已核）。受限任务原个人账号连接仍正确禁用；产品中没有替代的Host外派连接绑定控件。新任务即使有企业外派资格，也不能通过正常界面建立所需绑定。

`unbound-ui.mjs` 真创建当前deny-detail、有有效资格但无Host绑定的新task，实际任务卡显示“资格齐备”；打开抽屉后 `ExternalDispatchDrawer.tsx:281` 提示“先在右栏任务账号连接开启”，原账号区域却明确“当前任务使用企业会员包的受限资源，个人账号连接不可用”。1440/390亮暗原图和DOM见 `raw/product/*unbound*`。这不仅是技术ID文案差异，而是正常业务路径不可完成及AC01明确禁止的循环引导。任务用户选择本机已核验连接本来获准；**无grantAuthority token的binding PUT200本身不是越权发现**。

### F6 · P2 · 普通取消丢稿；所谓权限退役仍重新装载旧proposal

六种实际布局中输入 `SYNTHETIC_DRAFT_CANCEL`，Escape取消再打开，goal均变空，scope回退piece。见 `raw/product/ui-observations{,-ready}.json`。`ExternalDispatchDrawer.tsx:88` 的open effect每次重开从props重置，违反冻结Demo同epoch取消保留草稿与失败恢复要求。

另`:110`–`:123` 的digest变化“退役”仍从同一proposal重填旧goal/scope/forbidden/criteria，不能证明旧高权proposal已退役。此后半点为代码核定缺口，完整权限变化旧proposal浏览器反例本轮未执行，不将其写成已发生泄露。

### F7 · P2 · 新特性默认开启，违背冻结默认关闭

冻结spec8明示默认关闭。`server.ts:238` 用 `!== false`，`main.ts:57` 只提供 `--disable-member-pack-external-dispatch`，默认启动即开启。本实例实际Host未传开关，符合项目policy.allowed=true；PM三对照原Host探针（独立读回）进一步证明 omitted=true / false=false-disabled / true=true。见 `raw/pm-supplement/default-flag-probe.*`。资格与字节门禁仍存在，本项不等于任意用户已获外派资格。

## 已通过的范围与保留限制

实际原资源授权入口能由原权责方创建独立 external-work / external-work-zero-excerpt；Store混合操作、资料scope、principal、未知operation拒绝，外派操作不授定义/汇总/明细权。原建设owner不因只授外派而改变数据scope。Host统一绑定resolver已接Publisher、Receiver、CloudPull、准确repositoryFact(s)、options、kickoff与失效接缝；受限个人连接仍禁用。新policy由Host写、未进v2 register；普通原合同读取仍有保留的正例。

真实产品经原UI确认→原Host authorize→原renderer精确body→原MCP传输合成发布成功；撤回原项目资格后，原Host自动发一次固定cancel，保留stopRequest=requested，不把提交成功写成云端ACK；summary遮蔽，publicationTemplate=null，原工作自动续接pause。正常pull的合成上游没有提供该平台读取工具，实际失败connector_failed；保留失败与恢复入口，未冒充已验证云端交付。见 `raw/product/{ui-authorize.json,states-http.sanitized.json,revoked-summary.json,outbound-body.txt,upstream.json}`。在线取消幂等/UNKNOWN及发布UNKNOWN审计锚点的模块回归还由候选原测试覆盖；真实外平台、真实离线、403及设备重启仍单列NOT_RUN。另经真实enterprise-associations尝试重归属不同企业得到409 `enterprise_assignment_conflict`，旧内容仍masked（`raw/product/enterprise-change.json`）；未把不可达的早返静态疑点扩大为已发生跨企业越权。

实际UI保留原应用壳与四任务页签、主列/约310px右栏、540px固定头尾抽屉和窄屏全宽、亮暗主题；零摘录提示、自由文本风险、首次有限cancel声明、Escape和背景inert已存在。三宽功能探针证实初始焦点进入ed-goal、背景inert计数7/7/5，Escape后计数0且返回原“查看外派确认”触发按钮，见 `raw/product/focus-observations.json`。企业资格确实嵌入原授权页，使用项目名称与明确独立操作，无新增全局权限页。外派可选、内部路径仍在。与Demo的完整确认/标题/失败恢复/绑定入口差异见F2/F5/F6，右栏第二卡还沿用“本任务保留”而非Demo的“这次会发生什么”，相关说明被合并为首卡底部文字，不能称全部视觉/层级一致。

四原则：本变更复用原Store、原project-tasks域和owner/profile、Interface v3、原Pi/MCP与控制协议；没有引入第二Runtime、独立权限库、固定专业分析流水线或普通内读逐条审批。Host治理授权/字节/有限cancel的分工符合设计意图；但F1使原Agent自主执行的新能力不能实际使用，F5把缺失的Host绑定步骤交回不可用的个人连接操作，产品结果不满足原则。源码20个变更路径均在工单允许接缝；package/lock、统一导入白名单、CI脚本及一期v0.5冻结产物未变。

## 工程验证与证据分层

| 检查 | 独立实际结果/原日志 |
| --- | --- |
| 标准安装 | `npm ci --ignore-scripts` exit0，413包，`raw/npm-ci.log` |
| 官方原包 | registry归档先核锁定SHA512，再逐文件比安装：Pi7包1.4.0共2530文件，加MCP1.32.2的701文件，共3231文件0缺失/额外/改变；见 `raw/official-integrity.log`、`raw/official-packages/comparison.json`。包未修改；不外推旧SDK运行时适配整体合规 |
| 依赖解析/audit | npm ls确切Pi1.4.0/MCP1.32.2；audit high门禁exit0，0high/critical，2moderate；`raw/npm-{resolved,audit}.json` |
| 完整适用check | **exit0**，同一次原 `npm run check`（taskset4可用CPU），边界检查→4450总/4249PASS/0FAIL/201SKIP/0cancelled→完整typecheck+build+stamp均通过；测试时长1603690.865098ms，构建标识 `0.1.0-mvp.4 5c0c8d2`。原日志/exit与最终build身份在 `raw/check/`。201项原条件skip不计通过，没有重跑整套 |
| 原真实SDK回归 | 全量日志含会员包建设/明细收窄/同CSV并存grant到期、原普通外派/云CAS/lease/hash/恢复与公共会话消费者；这些范围的PASS不替代本次新工具接线与实际UI |
| 差异格式 | `git diff --check` exit2，仅接入说明尾部新增空行，原 `raw/diff-check.log`；非功能问题 |
| Git/用户门禁 | 不开PR、不推送、不合并；实际PR head/main push CI、用户针对本候选的截图确认均NOT_RUN；设计确认不是产品截图确认 |

完整逐条映射见 [matrix.md](matrix.md)。原始观测脚本以命令exit与业务预期分别表述：例如审计探针exit0代表取得观测，业务合同仍FAIL；不是把脚本正常退出写成产品PASS。

环境/夹具失败已保留：file://策略拒绝；首个产品fixture的ServiceTool.action填成write（应为collaborate）、第二次缺verified operator导致真实权限403；首次官方对照误把npm安装的嵌套.bin/yaml symlink算入归档；首次迁移fixture在单企业时被产品正常自动关联为受限、且轮询错用lastRun.requestId导致timeout；补充UI定位首次碰到真实重绘导致locator detached，等待稳定DOM后完成，原FAIL保留。修正均仅在隔离探针内，分别保留原脚本/日志及原因。不是候选源码修复，不伪造产品RED。

本轮未调用真实商业Provider、真实GitHub业务写入、真实账号/企业凭据、私人业务数据，未运行macOS sandbox-exec、未启停/部署用户设备。真实生产分析质量、外部进程确已停止和发布字节撤回能力不作保证。运行根、配置、连接凭据与认证cookie不纳入交接manifest；必要公开合成响应另做脱敏副本，原日志/截图及相关native证据可回读。候选全量测试自身会生成ignored `.local`/临时缓存，未改tracked源；不打包整份运行根冒充证据。
