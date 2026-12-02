# 冻结 v0.2 逐条复核矩阵

基准 ee4afd104a0c3ac1529b772b795653b901598272；候选1d8ef0ddda33102fdca8c1bf57c73c80d0e36293。PASS仅限列明隔离层；PARTIAL包含未验子项；FAIL足以阻断整项。所有路径相对本证据根。

| 条目 | 冻结预期 | 实际入口/代码 | 独立证据与差异 | 结论 |
| --- | --- | --- | --- | --- |
| AC01 / spec3.1–2 | 外派可选，无连接仍能内部完成；缺资格/allowlist原因准确，不循环个人连接 | TaskWorkModeCard、Host profile/member-pack | 六布局任务/抽屉、unbound UI，真实原SDK工具/迁移内部读及148原测试。绑定入口已可完成；撤权仍内部入口。未将普通分析改为审批流 | PASS（合成工程） |
| AC02 / spec4.1 | 原authority/ResourceGrantStore独立operation，零资料读权、未知拒绝 | resource-grant-store/member-pack-host/enterprise-pack原授权HTTP | exports/bootstrap-http、原8专项及store/host/ui测试；真实grant由原权责authority授出。原授权页六布局截图。外派grant不授read-definition/cite-summary/detail | PASS（合成HTTP+测试） |
| AC03 / spec4.1 | 单resolver覆盖Publisher/Receiver/Pull/Fact等，个人工具空/403，拒跨owner | server resolveTaskExternalGithubBinding、project-runtime371 | sdk-ui-r4 5窄工具且service0；绑定UI使用available verified安全元信息；真metadata沿MCP查询private；原port-host及相关测试148。receiver实平台未验 | PASS（工程范围） |
| AC04 / spec3.3/4.2 | deny-detail有效资格/准确visibility方授权；漂移零业务副作用并保稿 | ExternalDispatch.authorize、previewOutbound、Host选项 | 原专项拒allowlist/unknown/过期；真实UI绑定+private+授权+发布通过；PM另查confirmedOutbound省略/epoch问题，本报告未独立确认。I4使失败保稿不满足 | FAIL / 部分门禁通过 |
| AC05 / spec3.3–5/6 | 独立summary全部必填、零assetRefs/disclosures，完整字节预览=冻结=发布；篡改拒绝 | ExternalDispatchDrawer、previewOutbound、原renderer/Publisher | sdk-ui-r4 byte-confirm：展示全文=冻结=发布3847字节同SHA；8专项篡改1字节零work；I5窄屏裁切完整信息；API强制确认/epoch由PM另验 | FAIL（窄屏）；字节正例PASS |
| AC06 / spec4.2 | 旧无policy/高权正文不得经列表/API/UI/模板/交付/恢复重入；普通合法历史不误伤 | evaluateWorkMemberPackReadability、summarize、port、server mask | migration真实Pi准确拒旧work、grant不回填；revoke-settled 6布局遮蔽标题/评语；148原回归保持普通路径。I2末端DTO仍回新delivery文件名 | FAIL |
| AC07 / spec4.2 | 高权真实read→旧work→deny-detail准确拒；历史屏障保留，重启/恢复不复活，草稿退役 | 原memberPack contextStartAt及新port guard、UIepoch | migration-r2反例PASS，非工具缺失；原grant原样无policy，work仅正常cancel；I3退役提示回显旧summary。重启/compact/tree全部组合本轮未现场穷尽 | FAIL；迁移关键正例PASS |
| AC08 / spec3.7/4.2 | I/O前后资格；review本地reason+固定control；自由comment拒绝 | external-agent-port、dispatch.control、cloud-pull | sdk-ui-r4真实read/review成功、reason不出站；原14测试。I2并发失权终端响应错误 | FAIL |
| AC09 / spec5 | grant/expiry/newpack/连接/企业变化退役owner、清缓存、停resume；无关owner不停止 | retireProjectPermission、原AgentSessionDomain/Resume | 真撤权cancel1次、resume403、旧GET遮蔽；binding change退役notice。相关store/host/port/resume原回归PASS；全部expiry/newpack/重启实Host排列未穷尽 | PARTIAL |
| AC10 / spec3.4/5 | 首确认有限cancel；在线一次、UNKNOWN不重发、发布unknown先锚点、原owner/account/repo/bytes | cancelWork/autoRevoke、CloudPull reconcile | 真已发布撤权cancel1次且重复不重发，有限body见revoke。原测试含未知/幂等；I1 unknown取消审计获取新正文。发布unknown→真实Host锚点恢复本轮未完整实跑 | FAIL/部分PASS |
| AC11 / spec5/8 | 撤权/rollback只取消审计，无新正文/引用/保全/续接；外部进程UNKNOWN | ExternalCloudPull auditOnly、rollback flag | audit起点true无unknown cancel：0comments/0preserve/0resume/0新文件响应PASS；I1存在unknown cancel即取新body；I2最后失权仍存/回新文件名。实Host pull因夹具缺issue_read而connector_failed，不能当准确门禁PASS | FAIL |
| AC12 / spec3.6–7/5 | 原v2离线CAS/lease/保全/hash/核验/锁/userQuote边界不退化；不启WorkBuddy/MCP资产 | 原receiver/protocol/store/preserve/resume | 148长期回归+补65 v2/CAS/lease/协议PASS；真实Pi固定publish/review实际成功；交付seed不冒充cloud保全，真实平台NOT_RUN | PASS（合成协议+原回归） |
| AC13 / spec6/Demo | task/policy/history/540drawer六布局、正常失败恢复/focus、无UUID；真实截图用户确认 | 原App/Drawer/StudioMemberPack/ExternalWorkPanel | 冻结/产品实际六布局；focus/inert/Tab/Escape返回PASS、Host绑定UI成功。I3旧标题回显/I4取消丢稿/I5 390横溢。原授权/遮蔽已实跑；未逐张看遍全部状态照片不冒称。用户截图确认待执行 | FAIL |
| AC14 / spec4.1/7/8 | Interface3原owner/profile/官方固定包、全check+audit+SDK+独立复核+PR/mainCI | 原project-tasks domain、原包/边界/构建 | build/boundary、213相关原测试PASS；8包3231文件原归档一致；audit0high/critical+2moderate。完整check与PM协调留最终组合；真实平台/模型/设备及PR/CI未执行 | PARTIAL；不可结案 |

| 实施切片 | 映射与结果 |
| --- | --- |
| E01 | AC01–02：原授权/原Store/内部能力正例已验，合成工程PASS |
| E02 | AC03–04：真实窄SDK及绑定UI接通，确认门禁/失败保稿未闭合，PARTIAL/FAIL |
| E03 | AC05–07：真实旧高权拒读PASS；I2/I3/I5未闭合，FAIL |
| E04 | AC08–11：固定publish/review/cancel实际成功；I1/I2审计与末端仍FAIL |
| E05 | AC12–13：213原回归中协议链PASS；六布局草稿/390仍FAIL |
| E06 | AC14：R1独立REQUEST_CHANGES已完成；最终候选复核/完整check/用户截图/PR/headCI/mainCI/合并待执行 |

| 四原则 / 官方约束 | 观察与结论 |
| --- | --- |
| Host管环境 | 原Store、原authority、可信连接、policy元数据/生命周期治理合理；I1/I2/I3当前权限治理失败，不可PASS |
| Agent自主执行 | 真实Pi自主工具调用原循环执行5工具，发布/核验不加逐步骤用户审批；合成Provider只决定测试请求，不被当真实模型专业判断，PASS |
| 优先复用Pi | Interface v3、project-tasks原owner及统一Runtime，未新增SDK接入层/运行队列；本次8包文件一致，boundary PASS |
| 减少人的操作 | Host绑定UI直接选已核验连接，无UUID；完整工单一次确认，内部完成可选。I4丢稿迫使重填/I5窄屏额外横滚，FAIL |
| 精确官方包 | Pi全7包1.4.0、MCP1.32.2共3231文件与锁SRI匹配registry归档一致；本次原包PASS。没有改SDK方法/原型、alias、fork、overrides或白名单 |

| Demo逐项骨架/状态 | 实际映射与证据 |
| --- | --- |
| 180导航/58顶栏/真实原App壳 | 原App壳沿已有真实导航；Demo评审导航与模拟栏未搬进产品，task四页签保留。数据内容差异为合成fixture与真实任务空状态，非伪造Demo对话 |
| task主区+310右栏 | 桌面真实截图；窄屏右栏下移。实际新任务有额外原任务步骤/输入区为既有产品内容；未把相同文字当全面视觉一致 |
| 540右抽屉/390全宽/固定头尾滚动 | drawer边框宽度通过；I5内部540最小宽溢出为实质差异 |
| 独立summary/目标/范围/禁做/验收/账户/仓库/期限/额度/机器段 | 字段独立，Host私有事实与完整render预览出现；零摘录无候选框；全文/hash/字节已实比。I5窄屏裁切 |
| 取消/内部完成不登记，同epoch复开保留 | 取消未登记；I4复开丢稿。内部完成原入口存在，原测试覆盖 |
| Escape/inert/focus返回/圈定 | six-layout ui-focus原实操全部PASS |
| 企业资格嵌入原授权 | Studio原三层资源授权页六布局截图；同一原Store/authority，无新权限页面 |
| 历史遮蔽/撤权冻结/取消待核/失败恢复 | 原ExternalWorkPanel六布局settled；标题/评语遮蔽PASS；cancel请求一次，connector_failed夹具失败不伪装审核成功；I1/I2仍阻断审计 |
| 未知/过期/allowlist/离线等Demo场景 | 冻结Demo脚本操作确认/发布/撤权/历史拒读；原测试覆盖多数门禁。真实Host所有排列未穷尽，保留PARTIAL，无实平台通过结论 |
