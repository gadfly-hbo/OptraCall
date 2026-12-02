# 冻结验收逐条独立矩阵

基准 `ee4afd104a0c3ac1529b772b795653b901598272` 的v0.2 spec/tasks/Demo；完整候选 `5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`。结论是本候选范围，不继承作者总PASS。PASS限定表中实际层；NOT_RUN不得转PASS。未授权平台与未到阶段均记NOT_RUN/待执行；N/A只在有明确不适用依据时使用，不免除产品合同。

| 冻结条目 | 独立导出预期 | 实际代码/产品入口 | 可回读证据 | 差异与结论 |
| --- | --- | --- | --- | --- |
| AC01 | 外派可选；原内部查询/分析零逐条审批；缺资格/allowlist/缺Host连接准确解释，不引导开启个人工具 | TaskWorkModeCard、ExternalDispatchDrawer、原TaskServiceConnections；实际新无绑定任务 | product/*unbound*、screenshots/*unbound*；migration-r2普通read成功；完整check原内部合法正例 | 内部路径保留PASS；无绑定仍称资格齐备，抽屉转向禁用个人账号入口。**FAIL F5** |
| AC02 | 原grantAuthority在同一ResourceGrantStore按enterprise/project/期限授撤独立external-work；无data权；未知op fail-closed，owner旧scope不变 | resource-grant-store.ts125、enterprise-pack.ts805、member-pack-host.ts3654/3793/3855/743；原enterprise-packs→authority→resource-grants HTTP | product/bootstrap-http脱敏副本；product/states-http脱敏副本；原候选AC02及member-pack Host/Store回归完整日志 | 实际创建/撤回成功；混合kind/op、principal、scope、unknown反例与三项读权否例通过。**PASS（Store/Host层）**；普通用户原authority拒绝回归保留 |
| AC03 | Host-only引用不含凭据，单resolver覆盖全部旧新入口，个人连接403/空工具；原Agent只得窄port | server.ts2269/2376/2424/2501/2539/4665；project-store.ts外派独立字段；project-runtime.ts372；client315 | product真实options/发布/上游；unbound界面；migration-r2五工具前后；全量service/external回归 | resolver/个人工具隔离代码与回归PASS；实际窄port传不到worker，UI无绑定消费者。**FAIL F1/F5**；无token binding200并非越权证据 |
| AC04 | 仅当前deny-detail且有效资格可建新v2，allowlist/过期/撤回/无法核对拒绝；可见性unknown/漂移拒绝且零grant/work/预留/发送；草稿保留 | ExternalDispatch.authorize初末policy和准确repositoryFact；发布前#assertRepositoryVisibility | 原member-pack新增模块测试、external-dispatch-v2/publication/授权事实全量测试；product/ui-authorize201、fixture-refresh.private；unknown首批UI | Host资格/可见性/无副作用拒绝**PASS（模块/受测Host）**；unknown首批是metadata夹具缺项，产品正确fail-closed；正常UI草稿重开丢失**FAIL F6** |
| AC05 | 无摘录列表，所有新grant refs恒空；summary独立可看必填；完整renderer预览=冻结=发布，hash/bytes可见；改一字节拒绝 | ExternalDispatchDrawer217/237/343；ExternalDispatch.authorize；原renderer/publisher | product/ui-observations-ready.json、六布局drawer图/DOM；ui-authorize/outbound-body/upstream；全量publisher字节冲突反例 | 零摘录/原Publisher字节门禁PASS；确认前无全正文/hash/bytes，summary=scope且trim。**FAIL F2** |
| AC06 | 新当前policy合法work可读；未知旧work正文/评语/模板/交付/引用不得从列表/分页/HTTP/UI/新工具流入；原件不改；普通历史合法正例 | evaluateWorkMemberPackReadability；server summary/deliveries/file；ExternalAgentPort；ExternalWorkPanel | PM补充host-dto原响应与ledger hash；read-policy正例；product/revoked-summary及legacy-history图；原候选普通历史模块正例 | 正文/模板多处遮蔽与原件保留PASS；masked HTTP仍出内容型文件名，竞态summary失效。**FAIL F3**；真实新工具分页被F1阻断 |
| AC07 | 真实高权read→旧work→deny-detail→新工具准确读旧记录拒绝；旧context/compact/tree/history屏障不失效；重启/恢复不补安全标记，不复活旧draft | 原Host配置/项目/任务/消息→真实Pi；新HTTP关联及grantAuthority；project-runtime wire | migration-r2/provider-requests、wide/narrow-state、observations及native；原全量member-runtime四路径；drawer源码 | 高权read真交付、旧work真创建、新Provider旧明细/goal/summary未出现，屏障**PASS**；五工具缺失使准确旧模板/分页真实反例**NOT_RUN（产品F1阻断）**；旧proposal退役代码缺口，**总体FAIL F1/F6** |
| AC08 | 各I/O前后与分页/并发重验；Agent可保存本地review并发固定review/supplement，reason不出站；任意issue-comment拒绝 | ExternalAgentPort前后assertReadable；ExternalDispatch.summarize；control/renderExternalWorkControl | read-policy原1PASS/2FAIL；原新增模块review/comment拒绝；全量外派控制/真实普通SDK测试 | 固定control/reason隔离/自由comment拒绝**PASS（模块）**；summary I/O后未核返回旧true。**FAIL F3**；真实受限Agent review成功被F1阻断 |
| AC09 | 撤权/自然到期/新包/连接/企业变化退役对应owner、缓存、resume；resume-resume/taskAvailable新准入；不伤其他owner | retireProjectPermission/ExternalDispatch，projectGrantExpiry，invalidate，assignment hooks，profile，taskAvailable | migration-r2真实权限收窄；product/revoked-summary pause与固定cancel；全量原expiry/owner生命周期；PM绑定选择变更探针 | 撤权和原权限expiry/公共owner隔离已测范围PASS；任务绑定revision未形成稳定身份，旧policy可继续readable；所有新组合未逐一真实SDK执行。**FAIL F3；部分NOT_RUN** |
| AC10 | 初次确认有限cancel；在线一次、原owner/account/repo/bytes仍核；离线/403/失败/UNKNOWN不盲发；重复事件不重置，发布UNKNOWN先审计锚点 | Drawer收尾声明；cancelWork autoRevoke/stopRequest；publisher/transport；onAnchorReconciled | product/ui-authorize→publish→revoke，上游原固定cancel+requested；新增模块UNKNOWN/重复/锚点测试在全量日志 | 实际合成Host在线自动固定cancel**PASS**；模块UNKNOWN/幂等/owner门禁**PASS**；真实外平台离线/403/进程关闭与重启**NOT_RUN**；审计内容边界F4使完整恢复不通过 |
| AC11 | 失权pull仅取消回执/状态审计，无新正文/引用、preserve或resume；ACK/进程UNKNOWN/已发不可追回分开；rollback保安全收尾 | ExternalCloudPull300/312/365/391/415/417，server2556；原回退flag | audit-probe/observations.json与原请求顺序；product撤权图/summary；模块rollback/UNKNOWN锚点回归 | preserve=0/resume=0、UNKNOWN文案与有限cancel保留PASS；审计前读整Issue/所有评论，存并返回新delivery引用。**FAIL F4** |
| AC12 | 原v2云端离线领取/lease/CAS/交付hash保全/原Agent专业核验/报告锁/userQuoteEligible不退化；WorkBuddy/资产MCP不开放 | 原cloud-work-receiver、external-cloud-preserve、external-publish、external-resume；未新增运行时 | 完整check原external/lease/CAS/hash/SDK/用户引用测试；原代码差异与UI | 原协议/Store测试受测范围**PASS**；受限Agent新核验无法走通F1；真实GitHub/外执行者效果NOT_RUN，WorkBuddy和远端资产MCP仍延期 |
| AC13 | task/policy/history/540px抽屉、三宽亮暗、完整字段/字节、默认与失败恢复、Escape/inert/focus；无UUID维护；PR前用户真实图确认 | 实际App/TaskWorkModeCard/Drawer/WorkPanel/StudioMemberPackPanel | 冻结30图+Demo操作；产品三宽亮暗ready/unknown/task/drawer/external/policy/legacy/revoked原图；product ui-observations | 原壳/四页签/布局与亮暗有基础，真实原授权页有独立操作；F2/F5/F6导致内容/交互不一致，右栏层级也有差异。**FAIL**；用户本候选截图确认**NOT_RUN** |
| AC14 | Interface v3原owner/profile/官方Pi1.4.0/MCP1.32.2与原包不改；完整check/audit/受影响真实SDK/独立矩阵、PR与main CI分别交证 | 原project-tasks公共域；source20文件；package/lock/whitelist/一期冻结无差异 | 官方8包3231文件比对、audit/resolved、完整check原日志；本报告与矩阵；ui-build-identity | 原包/Interface/授权路径范围PASS；同次完整check exit0，4450总/4249PASS/0FAIL/201原条件SKIP，完整构建stamp5c0c8d2；真实新SDK路径F1失败；PR/head/main CI/用户确认阶段均NOT_RUN。**整体FAIL（产品阻断与未到交付门禁）** |

| 切片 | 冻结目标 → 当前实际 | 证据与结论 |
| --- | --- | --- |
| E01 | 同权威Store/独立operation/明确grantAuthority与期限，普通内读不改 | AC02受测层PASS，AC01缺连接引导FAIL，**切片部分通过** |
| E02 | 统一Host绑定、事实、连接失效、新窄profile | resolver已接，实际worker wire仍旧禁用，产品无绑定操作；**FAIL F1/F5** |
| E03 | policy冻结、历史再准入/遮蔽/原件兼容、真实迁移 | 多数mask已做；DTO字段和竞态遗漏，准确新工具迁移被阻断；**FAIL F2/F3/F6** |
| E04 | Agent写控制语义、退役/取消/审计/恢复/回退 | 在线有限cancel有真实成功；auditOnly仍取正文；**FAIL F1/F3/F4** |
| E05 | 原云链保全回归、UI按冻结落地 | 原协议测试与部分实际Host成功；完整字节确认/绑定/草稿不符；**FAIL F2/F5/F6** |
| E06 | 完整独立复核、真实图用户确认、PR/CI/获准合并/结案 | 本轮独立复核已执行并发现阻断；图已生成/实际查看但用户确认、PR/head/main CI/合并均未做；**未完成**，未到阶段不伪记PASS |

| 规则轴 | 预期 → 实际证据 | 结论 |
| --- | --- | --- |
| Host管环境 | 原权威授权、连接引用/字节/资源管理沿Host；无凭据交给Agent | 结构PASS；历史/审计/确认门禁实效FAIL F2/F3/F4 |
| Agent自主执行 | 原Agent建议、发布和专业核验；Host不代作判断 | 无新增固定专业流程；新受限工具无法抵达原Pi，**FAIL F1** |
| 复用Pi/原组件 | 原SDK、Interface v3、project-tasks域、Store与协议，不造平行Runtime/权限库 | 差异与原包比对**PASS（本增量范围）**；不外推旧原位SDK适配风险整体合规 |
| 减少人的操作 | 一次企业授权/逐工单一次完整确认/一键拉取；原普通内读零逐条审批 | 原路径保留；绑定缺失/循环引导与取消丢稿，**FAIL F5/F6** |
| 允许修改范围 | 限现有Host/member-pack/外派/会话/UI/测试/文档；一期冻结/锁/官方包/白名单不动 | 源码20文件差异均允许，tracked树干净，**PASS**；接入说明EOF空行另列格式问题 |

证据路径均相对本报告根的 `raw/`。`product/data`、`product/projects`及调试运行根不是交接payload；用去认证字段的合成响应、相关native、原日志、截图和源码定位形成可复核证据。真实模型/平台/macOS/设备未授权项均NOT_RUN，既有测试中的条件skip保留原意。
