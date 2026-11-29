# Issue #155 非作者独立复核：真实产品运行时装配

结论：**FAIL，存在两项 P1，不能把 E01–E07 记为完成。** 本报告仅为 PM 首次审核的独立技术复核；未改候选、未接修、未创建或修改 Issue、PR、Git 记录及设备服务。作者所谓“二审”不改变此次审核阶段。

## 身份、依据与范围

- 固定完整候选：`be15a589b8e099d3073bca3ae88094b22ceed135`。审查前后 `git status --short` 均空；HEAD 未变。
- 候选包含 main：`418a8f8a2d6c627cd1984a4e87924b1349228bb2`。
- 三冻结基准：`2f6013fd759ebac5b37999c82817e3461a245107`，同目录 `openspec/changes/agent-brain-external-collaboration/{spec.md,tasks.md,ui-demo.html}`。
- SHA-256：spec `56522ef4db656ed047864cd9cc897fec0544bb627dd5fcf8bf26af82a27d9375`；tasks `fe12198ab553abc388b74dc3dc94818d09b358b2e27bde527b0b9fed45fbd9bd`；Demo `9a5626d5efe69f2d5a4c22ee234919a4abd07e4c190a0fb996a9449cd062fcb4`。
- 已读候选 `AGENTS.md`、`docs/engineering-workflow.md` v1.18（尤其 IN01–IN07、真实路径、非作者复核、三基准矩阵）、`docs/agent-session-integration.md`、产品讨论稿 v0.4 相关边界。先读冻结 spec/tasks/Demo 源码，再写 `expectations.md`，之后才读作者实施/PASS记录。未亲自浏览 Demo 或做 UI 截图比较；UI 由另一独立复核负责，本报告不宣称 AB16/E06 视觉通过。
- 图检索工具在当前 ALL_TOOLS 中不可用，按可用工具限制回退 `rg`、源码读取及真实入口复现。
- 实跑：Linux、Node `v25.9.0`，真实产品 Host 启动入口、官方 Pi、loopback 合成 Provider。仅合成配置、企业名、仓库名、工作和文件；没有真实账号、真实 Provider、GitHub/WorkBuddy 外呼、公网/设备部署。
- 唯一验证写入根：`/workspace/OptraCall/.local/issue155-review/runtime/`。依赖仅使用父审查者按原锁安装的候选 node_modules；本复核未安装或修改包。

## P1-R1：核心产品链路没有装配，隔离域测试被当作完整 Host/Pi 闭环

**触发与影响：** 普通 Task 获得外派授权后，原 Agent 无法通过产品工具发布/跟进/核验；通用 MCP 客户端没有受支持的产品启动入口可领取/读原资产/回交；运行中的已保全交付也不会自动续接。仅重启扫描的一个局部续接分支可工作。冻结 spec §3/5/6/7/8/9、AB03/04/06–13/17/18、tasks E02–04/E07 要求的是同一原任务的实际工程闭环。

逐接缝证据：

1. **原 Agent 未取得外派业务 port 或工具。** `src/agent/project-runtime.ts:39–41` 的 `ProjectAgentOptions`/wire options 无 external dispatch/read/review 能力；两处 agent 文件本次只加了 `providedContext.external` 白名单。`src/host/server.ts:745–862` 的原 `project-tasks` agentOptions 注入了旧 serviceConnections、projectFiles、Studio 等 port，但不注入外派业务 port。`src/agent/service-connection-tools.ts:33–61` 仍按旧绑定产生通用 GitHub 工具，其操作身份依 requestId/toolCallId，不会创建/关联外派 work 台账。真实 Provider 接收到的目录含 `service_github_issue_write`、`write_report`、`declare_analysis_delivery`，没有外派 publish/follow-up/read-delivery/review 工具。产品代码中 `recordReview` 仅在 `external-work-store.ts:818` 定义，没有生产调用者；补充版本晋升也没有 Agent/Host 正常入口。故“原 Agent 核验”并未实现为可持久回看的接受/补充/拒绝事实，旧通用 GitHub 工具不能代替这个接缝。
2. **远端 MCP/OAuth 与原资产 reader 未进入产品启动。** 全生产 `src`/`scripts` 检索中，`createExternalMcpServer`、`registerAssetTools/registerWorkTools/registerDeliveryTools` 只有定义，无生产装配调用。`createHost` options（`server.ts:222`）和实际启动脚本没有此装配入口；`server.ts:2214` 直接写 endpoint “not mounted”，设置路由 `:3297–3306` 永远返回 protectedMcp.available=false、executorClosedLoop.verified=false。`asset-tools.ts:12–13,26–31` 只是 `OriginalAssetReader` 接口，没有原 Studio/semantic reader 的实现；授权时的 `sourceAllowed` 检查（`server.ts:2225–2238`）不等于 MCP 资产读取装配。`external-mcp/README.md:42` 只描述手工构造函数调用，未提供能连接原 Store、资格和生命周期的实际产品 bootstrap；只按该构造器缺省启动还只有 `ping`（`external-mcp/server.ts:60–81`）。主 Host 的 `/mcp` 与两个 OAuth 发现路径实测均 404。
3. **收件器、交付事件与正常续接没有连接。** `external-inbox.ts:49` 的 ExternalInbox 在生产代码没有实例化/start/stop 调用；其 transport event 仅有 eventKey/issueNumber（`:20–24`），`pollOnce` 写入 InboxEvent 时也没有 deliveryId（`:132–137`），即使手工接上也不满足 coordinator `external-resume.ts:155` 的准确 delivery 绑定。`registerDeliveryTools` 的 commit（`:86–98`）只返回交付记录，不写 InboxEvent、不通知 coordinator；`externalResume.notifyEvent` 在生产没有调用者。主 Host 唯一扫描为启动后 `server.ts:504` 的 scanAll。显式恢复路由 `:3995–3996` 仅清暂停，无 resumeDue/scanAll。原 `run.settled` 也未调 `markSettled`，完成后续接收据保持 accepted；`external-resume.ts:159` 遇 accepted 直接跳过，并不会因重启再读 native 更新成 settled。
4. **其余生命周期仍停留在未接线接缝。** `external-delivery.ts:438` 的 24h staging 清理没有生产调用者；MCP/OAuth key/client 管理、资产/工作服务启动/关闭没有产品生命周期；`server.ts:4288–4304` 关闭原服务但没有这些新服务或 coordinator retry timer 的关闭入口。`ExternalPublisher.reconcile` 虽有模块实现，主 Host 构造 publisher 没有 probe，也无产品核对入口。以上是工程装配差额，不是需要真实账号才可做的验收。

**独立真实入口复现：** `product-chain.mjs` → `product-chain.json`/`product-chain.log`。

- 用真实 Host 的 HTTP 创建原项目/Task 并绑定合成已验证 GitHub 工具；原 Task 经过真实 Pi 和合成 Provider 完成一轮，记录原 sessionFile 和实际 tools。
- GET 设置确认 core MCP unavailable/closed-loop unverified；GET `/mcp`、`/.well-known/oauth-protected-resource`、`/.well-known/oauth-authorization-server` 均 404。没有 WorkBuddy 配置。
- HTTP authorize 返回 201。为**隔离验证已接收之后的接缝**，通过公开台账 API 写入合成已发布/领取事实，用真实 `ExternalDeliveryPreservation` 保存实际文件字节与 hash，再明确写 InboxEvent。该步骤是白盒播种，不冒充端到端通用客户端。
- 运行中无新 Provider 调用、无 ResumeReceipt；源码同时证明没有任何 live notify 或 inbox 定时装配（短观察时间不是单独的“永不触发”证明）。POST pause-resume/resume-resume 后 pause 已 null，但仍无新 Provider 调用、无 ResumeReceipt。
- 重启后启动扫描在**同一原 sessionFile** 发出一次实际 Pi turn：`providedContext.external` 的 work/revision/delivery/hash/grant 正确、`userQuoteEligible=false`。该局部分支 **PASS**，但运行结束后 reviews=0，resume receipt 仍 accepted。不能把未执行专业验收称为 Agent 接受/保存完成。

**作者“E2E”为什么不能覆盖：** `tests/external-e2e-closed-loop.test.ts:108–115` 直接建 grant/work 并把 publication 变成 succeeded，完全没有实际 Host 或 GitHub 模拟供应商；`:116–122` 伪造 reader 与恒 ok 的资格；`:123–132` 在测试自行装配 MCP；`:172` 直接写收件；`:176` startMessage 只是 push 数组并返回 completed，无 Host、Pi、native；`:198` 测试直接调用 store.recordReview 并提供固定接受理由，没有 Agent 核验或原工具保存。它能证明局部标准 MCP/TLS/OAuth/保全模块组合，不能证明 spec AB18/tasks E07 的实际 Host/Pi 核心闭环。作者 `implementation.md:250–254` 将它称为完整闭环并把整包 E01–E07 记完成，与运行事实不一致；既有作者 PASS 保留，本报告另列新 FAIL，不改写历史。

**E08 边界：** E08 可以保持真实账号、公网、设备与专业体验 NOT_RUN；E03 明确要求原实例受保护 MCP，E04 要求原 owner 自动续接与 Agent 核验/保存，E07 明确允许合成 GitHub/Provider 后从实际 Host/Pi/标准客户端跑通。这些接缝可以且必须在隔离环境实现/验证，不能用“未授权真实部署”将缺少生产入口改成完成。

## P1-R2：跨 Task URL 可以取消另一 owner 的外派工作

- `src/host/server.ts:3937` 只核 URL 所在 project/task 可写；`:4000–4003` 取消分支把任意 workId 交给 `externalDispatch.cancelWork(workId, reason)`。
- `src/host/external-dispatch.ts:262–269` 不接 projectId/taskId，也不核 work owner，直接调用全局 store.cancelWork。对照 publish `:289–297`、trigger `:306–314` 有明确 owner 交叉核验。
- 同一真实 Host 中创建 A、B 两 Task；A 授权并领取一个 work；POST **B** 的 `/external-dispatch/works/<A-workId>/cancel` 返回 **200**，返回对象 taskId 仍 A、status=cancelled、stopRequest.status=unsupported。原 A 的 work/claim 权限因此被撤。精确合成身份见 `product-chain.json.crossOwnerCancel`。
- 违反冻结 spec §4/9、AB14/17 的原 owner 约束；原 URL Task 的权限不能作为管理别的工作资格。复现未发送任何外部取消请求，仍足以证明本机台账越 owner 变更。

## 验证与限制

- 独立执行 `TMPDIR=<本隔离根> node --test tests/external-work-store.test.ts tests/external-dispatch.test.ts tests/external-publish.test.ts tests/external-inbox.test.ts tests/external-resume.test.ts`：**62 tests / 62 PASS / 0 FAIL**，日志 `target-tests.log`。该轮 Node v24.22.1，只覆盖确定性域/台账模块；不作为项目 Node25 门禁通过。真实 Host/Pi 复现改用 Node25.9.0，脚本退出0，所有反例断言及局部正例通过。
- 首次运行自写复现脚本时，合成 GitHub fixture 的 action 误填 write 而非 collaborate，被严格 schema 拒绝；更正**隔离脚本**后成功。原错误保留 `product-chain-fixture-error.log`，属于复现 fixture 错误，不计产品 RED/FAIL。
- 本人未独立执行完整 CI、构建、MCP/OAuth 所有协议负例、官方包逐文件完整性核对、三视口/主题/键盘 UI、真实账号/Provider/设备/部署。相应项 NOT_RUN；不借作者日志或其他复核总 PASS 补填。
- 无自动接修。建议 PM 首审按两个 P1 退回同一固定候选，补齐接缝及实际产品闭环后重新非作者复核。真实截图确认、实际 PR/main push Check、有效合并及结案仍是后续独立门禁。
