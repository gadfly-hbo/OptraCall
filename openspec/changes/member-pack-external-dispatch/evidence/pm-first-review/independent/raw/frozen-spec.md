# 企业会员包项目的受控外派 · 产品规格 v0.2

状态：PM完成设计后的推荐确认包，**待用户确认，不是已实施能力**。本轮只设计；#170确认结案后另发实施Issue，由其他Agent领取。依据用户最新转派决定、工程规范v1.18及一期v0.5。基线main `c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`；续接原稿 `fd3ea1d017c2beaa8685345586838ebce1062460`。原稿、原作者PASS、首审REQUEST_CHANGES与证据 `f1a78c985ca1dbd8d89a6afffea60191f885e705` 均保留，不追改。

## 1. 产品目标与推荐范围

企业会员包消费项目可在准确授权内把抽象方法、模板、公开研究等工作片段交给外部Agent；任务方向、授权、成果核验和最终闭环留在OptraCall。外派可选，用户始终可在内部完成。默认不把任何企业正文、目录、资料引用或本机入口发出去，外部Agent仅依据经确认的工单干活。

**推荐本次一并确认的固定组合：**

| 原决定 | v0.2推荐规则 |
| --- | --- |
| D01 | B：个人账号工具保持禁用，复用Host冻结工单窄出口 |
| D02 | 仅当前deny-detail消费项目；allowlist明细项目本期不外派。当前无明细权不证明历史从未读过，历史另做再准入 |
| D03 | 仅零摘录，`disclosures: []`、`assetRefs: []`、不提供资产MCP。定义、汇总和明细均无可勾选项 |
| D04 | 原grantAuthority为项目一次授予“允许零摘录外派”，任务用户再确认每张工单；这不授予任何资料读取权 |
| D05 | 原Agent可起草、按冻结字节发布、读合格交付和核验；核验会保存本地记录并发送固定review/supplement控制，**明确不是只读工具面** |
| D06 | 权限撤回/到期立即本地冻结；首次工单确认明确授权Host在本机运行且原连接可用时自动发送该工单cancel。失败/UNKNOWN不自动重发，用户可一键核对/显式重试 |
| D07 | 建设owner维持既有合同与提醒，不把原有广泛能力伪装成已受窄出口保护；全面企业外派治理延期 |

这是待确认的推荐组合，未把旧稿D01–D07视为用户已选择。A（继续禁止外派并准确提示）可回退；B2（明细项目人工起草）、定义/汇总摘录、更严格仅Host发布、企业全域仓库白名单等本期均不实现，另提变更。Demo只演示本固定组合，不提供无效“决策试算”。

## 2. 原事实与证据边界

| 编号 | 可信结论 | 不能据此推导 |
| --- | --- | --- |
| CE01 | 零摘录仍允许确认的goal/summary等自由文本包含敏感内容；冻结后改字被原Publisher拒绝 | 零摘录或模型自律能机械证明零信息流 |
| CE02 | 原受限消费项目的外派候选路由返回了普通enabled企业资料；同资料经原semantic find/read也可合法读取 | 该fixture已证明绕过会员包cite-summary；正文“内部”不是权限字段 |
| CE03 | 主动授予个人账号port后可不经WorkGrant发任意内容，故不能仅删guard | 当前受限Host已经暴露该port或发生越权 |
| CE04 | 缓存早返回、未清Map、resume资格及cancel guard有需研究的接缝；组件seed与空inbox路由200已复现 | 已真实撤权后的同work经原Host/SDK继续执行。完整路径仍未证 |
| CE05/06 | allowlist过滤及授/撤明细HTTP闭环可复现；旧native/contextStartAt屏障原回归通过 | 当前deny-detail代表从未读过；旧native存在即泄漏 |
| F1 | 拟重新开放的原work-read会把旧同owner goal等作为新工具结果读回；新工具结果不由旧消息timestamp屏障代管 | 现状受限产品已开放该工具 |

本次实施是新增受控外派合同及相应接缝收口，不把改变合法普通企业资料内读政策包装成“修漏洞”。完整源证据见首审包；原基线CE6/6、当前main原夹具5PASS/1FAIL及补合成准确仓库事实后的6PASS分别保留，门禁未放宽。

## 3. 正常产品流程

1. 企业权责维护人在原资源授权入口为消费项目开启“允许零摘录外派”，可设有效期；不新增连接库、权限库或运行时。
2. 项目内仍按原权限自主查询/分析。Agent提出可选外派建议，用户也可直接选择内部完成。当前allowlist、缺资格、连接未核定等状态给准确原因，不再循环引导到被禁用的个人账号连接。
3. 用户选本机已核验连接的目标仓和执行账户，Host读取真实public/private事实，展示目标、标题/工作片段、范围、禁做、验收、账户、期限、额度与**完整实际出站正文**。技术ID/机器段可展开，摘要不得隐藏任何自由文本字段。summary同样必须可见；所有必填项齐备才可确认。目标/范围/禁做/验收沿原v2各不超过4000字符、无换行/控制字符，校验失败给可改提示并保留原稿，不静默改字。
4. 默认零摘录且没有可选摘录列表；不扫描/附加内库目录。确认页明示：零摘录不保证自由文本无敏感信息，用户应检查抽象任务描述；已发布字节不能凭撤权追回。明确包含“撤权后自动发送此工单取消”的收尾授权。
5. 用户确认后生成Host冻结快照，原Agent可自主调用受限的publish。仅新optracall-work/v2记录可进入此通道，不回落legacy。只接受原模板字节及issue-create，不开放任意comment正文、个人GitHub/邮件/飞书工具或自由文本追加。public/private/unknown、确认与发布间变化沿#167规则拒绝并重新展示，不静默改记。
6. 外部Agent通过通用GitHub Issue领取/交回。OptraCall离线时按原云端CAS/lease运行；本地状态标明上次拉取时间，用户一键手动拉取，不后台轮询。内部资源/MCP不因此对外开放。
7. 合格交付按原精确版本/hash保全，原Agent自行核验并决定接受/拒绝/需补充。本地reason可能含内部资料，始终不出站；只允许原renderExternalWorkControl产生的固定review/supplement/cancel。需要扩大目标或披露时重新确认新授权，不让Host代作专业判断。

## 4. 权威、绑定与资格

### 4.1 单一权威复用

- 资料读取仍归原ResourceGrantStore与原member-pack语义/明细读取合同。新增项目外派资格也存同一Store，由原grantAuthority创建/撤回；新增resourceKind `external-work`，仅允许subjectType=project、scope为空、无resourceRef/purposeKeys，禁止混合资料读取操作。拟增加明确独立operation `external-work-zero-excerpt`，不隐含read-definition/cite-summary/read-detail权限。
- operation的解析、持久化、授权入口和查询须显式处理，未知operation fail-closed。不得落入既有detail默认分支，不能通过删除旧断言扩大读取权。普通内读的现行正例保留。新增kind不参与既有“有无资料subjectGrants”的建设owner豁免及scope计算；独立计算外派资格，避免仅授外派就改变原资料权限。旧版不认识新kind/operation时不得将其解释为明细授权。
- Host在同一项目资格判定中读取原有效grant、subject/authority/enterprise和有效期；不建并行权限Map为新权威。沿既有projectPermissionFingerprint加最小稳定派生比较，包含外派grant IDs/有效期/操作/authority、当前scope及Host连接绑定修订。派生摘要不是新的授权来源。
- 受限任务的`task.serviceConnections`继续禁用。新增Host-only `TaskRecord.externalDispatchBinding`仅保存可信连接ref/账户/获准仓库/修订，不保存凭据；Agent不取得Manager管理对象或个人账号port。
- 单一绑定解析器接入Publisher、publicationBindingAvailable、receiver readiness、trustedGithubBinding、cloudPull、dispatch-options、kickoff、publish及连接轮换/invalidate/affectedTasks、policyCurrent。**包括#167新增repositoryFact/repositoryFacts**，不能继续只列旧基线“10处”。准确可见性读取也使用该绑定及原只读capability；缺旧工具资格给重新核验提示，不自动扩权限。
- Interface v3、project-tasks原owner、原Pi 1.4.0/MCP 1.32.2、原AgentSessionDomain均保持。需要窄工具capability时按IN06同步统一接入说明，不另建会话/重试循环。

### 4.2 Host本地冻结资格与历史再准入

WorkGrant加法可选元数据`memberPackPolicy`拟至少包含contractVersion、准确enterprise/project/task、scopeMode、派生permissionDigest与有效grant IDs/期限、Host绑定identity/revision。它只由Host写入，**不入v2 register**；Agent/客户端JSON不能自证资格。

对受限项目，新授权、发布、每次读/分页/读取模板/交付正文/评语、核验、补充、拉取后的保全及自动续接都重验：同owner/enterprise、当前deny-detail、外派资格仍有效、绑定/账户/仓库仍获准、该work准确grantVersion/当前revision与冻结政策匹配。整个I/O前后保持原context.assertCurrent/取消检查，原授权有效期不得超过项目资格有效期。来源/权限变更不得用缓存旧true继续。

| 记录/当前情况 | Agent及自动续接 | 产品展示与原件 |
| --- | --- | --- |
| 新合同、同当前资格、有效grant/revision | 原授权内可读/核验，不增普通读取审批 | 可正常展示已核事实 |
| 旧work无memberPackPolicy、摘要未知或来自旧高权限 | 不返回goal/summary/criteria/模板/交付/评语/引用；列表仅给无正文的“历史工单，当前权限未核定”提示和本owner不含内容的opaque ID | 原台账/native/文件不改不删；不自动在UI展开原文 |
| 权限收窄、到期、撤回、企业归属/绑定变化 | 立即阻断上述读及副作用；旧tool结果/续接context不能复活 | 遮蔽未核历史正文，显示原因与安全收尾状态 |
| 用户要求历史审计 | 不因此向Agent重放或补grant元数据 | 仍须原权限权威能核定准确来源与当前读权；无法核定继续遮蔽。本期不提供一个勾选即可解锁不明历史的旁路；原件保全供另行获准审计 |
| 资格恢复/重新授予 | 不自动复活旧policy、旧claim或重放旧发布；只对准确新资格创建的新授权继续 | 旧记录继续按原身份保留 |

权限变化时旧草稿、已缓存UI正文、对话展示、已读工具结果及恢复上下文均退役/遮蔽；恢复资格不自动重新加载，只保全原件。旧记录不回填“安全”标记，不静默复制进新grant。原contextStartAt/compact/tree/history屏障继续保留，新增工具读/Host API/UI DTO也必须共用当前再准入，而非仅藏按钮。高权旧工单、冻结模板、外部交付甚至本地评语都可能含受限内容，不能以“只读”豁免。普通非会员包项目与建设owner按原合同，不能一刀切封掉它们的合法历史读取。

## 5. 撤权、取消与失败恢复

权限变化/到期先沿原公共生命周期关闭相关资源、清派生externalProfile缓存、暂停同任务externalResume，阻断新授权/发布/受限读取/核验和非cancel控制。新建会员包、grant变化、连接/账户/工具目录变化、项目归属变化均须覆盖，HTTP resume-resume及后台taskAvailable也检查同资格，跨owner不受影响。

已确认工单的cancel是唯一政策失效后的有限收尾例外：只允许原owner、原已发布work/revision、原账户和仓库、原确定性cancel控制体。不绕过本机连接有效性/真实GitHub权限、工作归属或完整字节校验；不得把本地reason放入正文。回退开关只关新能力，不阻断这一安全收尾。

本机运行且网络/连接可用时，按首次确认授权自动尝试一次cancel；失败/UNKNOWN记录stopRequest，禁止盲重发。同一冻结意图幂等。用户可手动核对已发生结果；仅确定可安全重试后沿原显式重试合同执行。若原发布为UNKNOWN，撤权后先只审计原operation/发布回执，未核到原工单锚点不得盲发cancel；核到锚点后才进行首次确认已授权的有限cancel，不获取旧正文/新交付或复活Agent。重复权限事件不能重发已尝试或UNKNOWN的取消，也不能清除其未知事实。撤权后pull仅做有界取消回执/状态审计，不交付新正文、不触发onDeliveryPulled或原Agent续接，不把“审计只读”扩大成旧敏感正文读取权。

| 展示状态 | 含义与可做动作 |
| --- | --- |
| 本地已冻结，云端取消待核 | 原claim可能仍active；一键核对，原件保留 |
| 取消失败/连接不可用 | 显示失败范围；恢复原连接后显式处理，不自动换账户/仓库 |
| 出站UNKNOWN | 不断言没发；核对原operation/回执，不立即重试 |
| 云端已确认取消 | 只代表云端资格终止，外部进程是否停止仍UNKNOWN |
| 旧内容已发布 | 平台或外部已复制字节不能由本地撤权追回 |

本机离线/关闭时不能承诺即时发cancel；云端资格沿原有限grant/lease终止，用户下次打开后先核当前权限再恢复安全收尾。网络失败、可见性变化和取消均保留输入/草稿，不自动重发模型、授权或工单。

## 6. UI与操作量

任务四页签、原180px导航/310px右栏/540px抽屉、亮暗及1440/1024/390骨架沿一期。右栏只呈现业务事实：当前能否外派、企业资格/任务Host连接、被拒原因、内部完成入口。技术指纹/ID按需展开，不要求用户填写UUID。Demo评审导航/顶部模拟栏不进入生产；企业资格嵌入原授权入口、历史遮蔽落实原台账/页面，不新造全局导航。个人账号工具禁用与Host绑定清楚分开。

本期没有摘录checkbox或七项可点但不生效的策略开关。一次企业授权、每工单一次完整确认、一键拉取；普通内部查询/方法选择不增加审批。Demo的顶部“模拟场景”只是验证工具，不是产品用户必填。完整正文包括summary、企业/仓库可见性/发布账户/执行账户/期限/额度/授权ID、领取交付规则、claim示例及register；以原renderer为唯一生成源，Node与浏览器字节/hash对照，不手写缩略模板冒充原产物。

## 7. 四原则及限制

Host治理授权/环境/可信绑定/冻结字节/资源与日志；原Agent自主选方法、建议是否外派、纠错及专业核验。复用Pi/原Store/原控制协议与公共生命周期，不增加第二Runtime、并行权限库、固定分析步骤或逐条普通读取审批。撤权自动收尾在首次外派确认中明示，不等于后台状态轮询。

仅零摘录并不能机械证明自由文本无敏感信息：本期不做DLP安全保证，不通过模型自律、正则或“已人审”自造资料读取/披露权。LLM Provider接收获准上下文、人手复制、同机环境边界及Linux缺受管shell等原限制不变。旧权限与新权限之间的历史治理必须落实；不能靠此限制声明免掉4.2门禁。

## 8. 验收与实施边界

实施目标/正反验收详见[tasks.md](tasks.md)的AC01–AC14，独立复核逐条映射，不以总PASS替代UI及权限检查。未来允许修改Host/member-pack/ResourceGrant类型和授权UI、原连接/外派/会话业务适配、对应UI/测试/接入说明；不得改官方包、扩大import白名单、降低审计标准、改一期v0.5或另造运行时。准确文件/接缝清单见实施草稿。

特性默认关闭；启用需用户确认此包并由正式实施单落实。回退关闭受限新外派和Agent读资格，保留已证收口、普通项目合同、旧数据与有限cancel/审计，不用旧快照覆盖新成果。

#170设计完成条件：修正包齐备、四组首审问题有去向、相称证据及非作者复核通过、用户确认固定版本，再按用户指令结清设计单并发布独立实施Issue；产品实现、真实产品截图、PR/head CI/main CI和设备体验由后续实施单分别验收。本轮不把未来步骤记为通过，也不为了结清设计单先实施产品。用户确认前Issue170保持Open、实施Issue仅草稿。
