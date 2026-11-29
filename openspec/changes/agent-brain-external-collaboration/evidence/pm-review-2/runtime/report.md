# Issue155 二次非作者复核：运行时装配

**结论：FAIL。首审 R01 部分消解，R03 已消解；仍有必须修复的工程差额及官方对象改写。** 本次仅审核固定候选；复核完成即停止，不接修、不指派下一轮返工、不发 Issue、不推进 PR、合并或部署。

## 固定身份与执行边界

- 新候选：`2f6907bd0becb7d72ad52187259f051c2e1875a3`，工作目录 `/workspace/OptraCall-review-155-r2`；main `418a8f8a2d6c627cd1984a4e87924b1349228bb2`。结束时 HEAD 未变，`git status --short` 空。
- 冻结三件仍为 `2f6013fd759ebac5b37999c82817e3461a245107`。本轮重新读冻结 spec/tasks/ui-demo 源码并先写 `expectations.md`，之后才读新实现、首审报告和旧 PoC。新旧三件 SHA256 一致：spec `56522ef4db656ed047864cd9cc897fec0544bb627dd5fcf8bf26af82a27d9375`；tasks `fe12198ab553abc388b74dc3dc94818d09b358b2e27bde527b0b9fed45fbd9bd`；Demo `9a5626d5efe69f2d5a4c22ee234919a4abd07e4c190a0fb996a9449cd062fcb4`。
- 已重新读 AGENTS、工程规范 v1.18 复核/IN/四原则入口及统一会话说明。图工具当前不可用，使用 rg/源码/真实入口。UI 视觉由独立 UI 复核另报；本人没有本轮浏览器截图一致性 PASS。
- 实跑 Node `v25.9.0`，真实 `createHost`、原 project-tasks/官方 Pi 与本地合成 Provider、标准 MCP 客户端、真实 TLS/OAuth、原 EnterpriseMaterialsStore。GitHub 的三个实际 connector URL 由隔离脚本严格映射到 loopback 合成供应商，其余非本机 URL 一律抛错；没有真实账户、外部业务网络、设备、公网部署。
- 独立写入全部在 `/workspace/OptraCall/.local/issue155-review-2/runtime/`。候选源码/tests/spec/官方包不改；依赖由父复核按原锁准备，本人未安装或改包。全库 Check 由父复核执行，未重复运行。

## 独立真实链路及已消解部分

证据：`independent-chain.mjs`（可复现脚本）、`independent-chain.json`、`independent-chain.log`、`tool-trace.json`。执行命令为：

```sh
TMPDIR=/workspace/OptraCall/.local/issue155-review-2/runtime /tmp/optracall-pr124-independent.wKeSnc/fixed/toolchain/node /workspace/OptraCall/.local/issue155-review-2/runtime/independent-chain.mjs
```

最终退出 0。原 Task 先完成普通合成一轮并产生真实 native，然后通过真实 Host HTTP 配置/验证 GitHub、本任务绑定、一次外派授权；原 Agent 在授权 kickoff turn 实际调用 `external_work_read`、`external_work_publish`，经原服务 connector 在合成供应商创建**仅一张 Issue #911**，台账 publication=succeeded。没有直接 store.recordPublication 或伪造外派成功。原资产通过原企业资料 Store 创建/启用并关联准确企业，grant 经真实 authorize 输入 exact ref。

标准 MCP Client 经实际 HTTPS→预注册 OAuth/PKCE→Bearer 取得工作 claim，再 `asset.read` 读回原企业资料正文与完全相同 SHA256（不是 fake reader）。随后通过 `delivery.begin/upload-chunk/commit` 上传 **680,030 字节、两个分片**，物理保存字节 SHA 与输入一致、preservation=preserved、inboxRecorded=true；没有手工写 InboxEvent。commit 的产品通知实时唤醒**同一原 native 文件**，准确 `providedContext.external`、`userQuoteEligible=false`，原 Pi 实际调用 `external_delivery_read`、`read`、`external_delivery_review(needs-supplement)`、`write_report`。同 work revision 1→2、原 Issue 追加补充评论、原 Task 自己的报告合法保存；native终态与 ResumeReceipt=settled 均有真实记录。这些改进不能被首审旧 FAIL 抹掉。

但该链是**手工向 createHost 注入配置的隔离构造器路径**，不是已支持的正式 CLI 初配；外派报告正文未被 Agent 读到，因此没有宣称内容核验/接受通过。合成 Provider 的 publication body 中 MCP endpoint 由脚本已知的 origin 提供，这不能证明产品已把 endpoint 自动提供给真实 Agent。该限制在总结果中保留。

## 首审 R01 仍未关闭的必须修复项

### R2-RT1（P1）：正式启动仍没有 MCP/收件/UNKNOWN 读核定的配置与装配入口

`src/host/main.ts:21–22` 的严格参数白名单没有 external MCP/inbox/probe 配置；`:48` 调 createHost 时也从不传新 options。`src/host/server.ts:226` 新增的 `externalMcp`、`externalInbox`、`externalPublicationProbe` 都是构造参数，`protectedMcp` 仅在 `:2403` options.externalMcp 存在时建立，inbox 仅 `:2238` options.externalInbox 存在时建立，probe 仅 `:2290–2294` 注入。生产 `src/scripts` 中没有另一个可加载这些受信配置的入口。`external-mcp/README.md:43–52` 把 `createHost({ externalMcp })` 称为产品路径，却未交付可从正常产品启动加载的配置；需再写一段定制启动代码才可启用。

独立另用仓库实际 `tests/fixtures/host-process.ts`→`scripts/host-entry.mjs`→`runHost` 运行本候选，GET settings 仍明确 `protected_mcp_endpoint_not_mounted`、`executor_closed_loop_not_exercised`，`/mcp` 为404。构造器装配是实质进展、局部 PASS；它不能替代任务 E03/E07 要求的原实例实际服务入口。公网/真实账号 E08 不影响隔离配置加载代码能否存在，这项不能归入 E08 未授权。

实际 GitHub 轮询仍需另注入 InboxReadTransport，没有原已验证连接器的 read 适配；默认是 reject-unconfigured。即使构造器注入，subscription 在 authorize 时按 work+repository 加入，缺 issueNumber（`server.ts:4169`），发布成功后不会把精确 Issue 锚点补入当前订阅；初始订阅仅启动时 `syncExternalInboxSubscriptions` 读锚点。失权/换号没有 service connection invalidate→inbox revoke 接线，pollOnce 也只看自己的 revoked 标记，不重读当前授权。其 cursor 仍是内存 ActiveSubscription.cursor（`external-inbox.ts:29–37,172`），并未持久化。故新增 poller 的定义/注入测试不能称完整 §5 精确范围、换号/失权停止、恢复与游标工程已验收。

可选 WorkBuddy 工程正向亦未接：`external-dispatch.ts:363–371` 的 triggerWorkBuddy 只有定义与内部委托，全生产 Host/agent-port 无调用；发布仅委托 publisher。`server.ts:2280–2288` 的 WorkBuddy transport 仍全部返回 unconfigured。模式持久化与默认禁用可局部通过，但用户即使日后完成具体配置验证也没有当前产品触发链。该缺实现不等于 E08 实号尚未验证，两者分别记录。

### R2-RT2（P1）：Agent 仍没有获准读取已保全交付正文的路径

`src/host/external-agent-port.ts:161–184` 的 `delivery-read` 只返 manifest/hash/facts/逻辑文件名等元信息，并在 `:174–175` 明确去掉 Host 内部存储路径；不读文件、不返正文、无文件或分页选择。`src/agent/project-session.ts:63` 的工具 schema 只有 deliveryId。`external-resume.ts:131` 发送的 storage 仍为 `d/<commit>/<file>`，相对 `dataRoot/external-delivery`；原 Agent 的文件 cwd 是原项目 `020_clean`，没有这个映射。

独立实跑中，真实外部上传文件含唯一 `REPORT_BYTES_ONLY_R2_SENTINEL`。标准 MCP 字节保全成功且物理字节回读 SHA一致。原 Pi 先调用真实 external_delivery_read，再用 Host 提供的 storage reference 调原 `read`：实际报 `ENOENT ... /projects/<project>/020_clean/d/<commit>/synthetic-large-report.md`；真正文件位于 `host/external-delivery/d/<commit>/...`。Provider 全部输入从未含该报告正文 sentinel。原 Agent 因此记录需补充，未假装接受。详见 JSON `deliveryToolEvidence.readResult`。

这不是认定 Agent 永远不能猜本机路径或用 bash 寻找；是产品没有给原授权内核验提供准确、受限、可追溯的正文读取契约。只读保全元信息不能满足 spec §8/AB12 的业务核验，且不应把找 Host 私有数据根推给用户或模型。四工具“有名字并能记录 review”已经 PASS，但正文核验/接受闭环仍 FAIL。

### R2-RT3（P1）：新 bootstrap 直接改写官方 MCP 实例的方法

`src/host/external-mcp/bootstrap.ts:76–87`：先绑定原 `server.registerTool`，再在 `:78` 直接赋值 `(server as ...).registerTool = (...) => ...`；`:97` 对每个实际 McpServer 实例执行。这是官方 SDK 运行时实例方法覆写，不是仅调用公开 registerTool 注册自有 handler。冻结 spec §12 明确“不得改官方源码、补丁、运行时对象”，AB17固定官方 Pi/MCP及公开接缝；未见本任务获准例外。

合成功能 PASS、官方包文件未变、AST import检查通过都不能使该对象覆写合规。本复核仅记录违规事实，不修改代码或安排修复。

## R03 独立消解：PASS

`external-dispatch.ts:307–313` 的 owner 参数核对与 `server.ts:4195` 的实际 URL owner 传递已连接。独立同 Host A/B 两 Task，通过 B 路径取消 A work：返回404 `external_work_not_found`，A work仍 authorized，没有错误取消。原复现反例已关；该结论只限原 R03，不替其他取消/停止路径作全量保证。

## S01–S06 权限回归的独立源码/断言核对

本轮未重复运行父复核正在执行的11项永久套件，以下为本人源码及测试前置/断言审查；父复核执行结果另报，不能冒本人的独立实跑。

- S01：`recordDelivery` 原子变体核 grant窗口与lease；work.deliver把已跨租约的旧领取持久标expired后走late。永久测试真实时钟推进16分钟、late/pending/expired断言及当前claim正控，足以覆盖原反例。
- S02：commit异步 blob 接缝返回前推进时钟；最终store原子边界重核lease，helper将失效转换late并回滚storage。测试核late/pending/no storage/d树为空/expired，正控保持preserved，覆盖原反例。
- S03：跨work/principal私有收据泄漏已在 `#idempotencyHit` 原子变体拒绝，新测试有 A/B 不同 allowedExecutors、B合法own claim、不同键正控、禁止泄漏A id/facts。**但完整幂等内容合同仍未关闭**：`external-work-store.ts:819–827` 只比work、claim的principal和manifestHash，未比revision/claimId/facts/assetsUsed。本人只读了父复核 `pm/receipt-consistency.ts/json/log` 并与源码交叉核对：同work同key/manifest改变facts仍回旧成功；正常release后升revision2并new claim，同key提交r2回r1的delivery/claim/facts。无需再次执行即可从代码确认，完整AB11仍FAIL。该反例由父复核执行，归属明确。
- S04：recordClaim原子变体核当前revision accepted review；原测试先deliver→review→release再另一principal重领拒绝，并有revision2发布后新claim正控，覆盖原“新领取”反例。**接受后的旧active claim资产新读仍未关闭**：冻结Demo的activeAuth在accepted时为false（frozen-ui-demo:104），授权期限取有效期与工作结束先到；store.recordReview只追加review不结束work/claim，intersection.checkEligibility只核authorized/active/grant/lease而不看accepted review。本人只读父复核最新P结果，acceptedReview=true后同旧active claim调用authorize并recheck仍成功；其只核资格、不获取任何真实正文。与源码吻合，应明确为“新claim重领已关，接受后旧claim新读未闭”，不能把S04全生命周期抬为PASS。
- S05：authorize先阻未核publication/trigger/stop动作，再保留cancelled已出站history占额；测试UNKNOWN＋unsupported→409，reconcile后同窗429，窗口后允许，零历史取消正控。覆盖原反例；不是对所有第三方真实停止状态作额外证明。
- S06：recordPublication新预留与transitionPublication进入submitted均在store原子变体核grant有效窗口；测试49h后新comment拒绝、零新transport调用、终态回看正控，覆盖原反例。

## 首审 R01/R03 分项消解矩阵

| 首审接缝 | 新候选实际证据 | 二审结论 |
|---|---|---|
| 原Agent没有port/工具 | agentOptions→IPC→四个真实Pi工具；真实read/publish/review工具调用 | **PASS（该缺口）** |
| 发布/授权不自动推进 | 真实HTTP authorize→同原Pi kickoff→GitHub模拟供应商1Issue | **PASS（合成构造器路径）** |
| MCP没有Host装配调用 | createHost现有bootstrap、TLS/OAuth/原reader和工具注册；实际原企业正文exact读回 | **PASS（构造器装配）**；正式启动仍 **FAIL R2-RT1** |
| 原资产reader未实现 | exact原EnterpriseMaterialsStore/范围匹配实跑；其他authority广覆盖未独立跑 | **PASS（企业原文正向）**，全资产面 **NOT_RUN** |
| 交付无live InboxEvent/notify | MCP真实2chunks commit→产品记录event→实时原Pi新turn，无手工seed | **PASS（该缺口）** |
| pause/resume只清标记 | resume route现调resumeDue；本链settled后清暂停实跑；有待交付pause/busy/stop重启场景未独立跑 | **PASS（接线）/NOT_RUN（完整状态覆盖）** |
| native settled未接线 | server:2474–2479实际native完成→ResumeReceipt settled | **PASS** |
| Agent不能记录review/补充 | 实际Pi needs-supplement理由/hash、同work r2、同Issue评论及原write_report | **PASS（记录/补充/保存接缝）** |
| 原Agent核验字节/接受闭环 | delivery-read无正文；提供引用read实际ENOENT，真实报告正文未进Provider | **FAIL R2-RT2** |
| 周期清理/关闭 | startup+timer清理有生产caller；实际host.close后TLS端口拒绝连接；TTL删除/在途poll收尾未独立跑 | **PASS（存在/端口关闭）/NOT_RUN（完整）** |
| 收件器/UNKNOWN probe实际服务 | options仍须手工注入，无正式CLI读适配/信任配置；游标内存、当前订阅无补Issue/失权钩子 | **FAIL R2-RT1** |
| R03跨Task取消 | 独立真实HTTP404＋A仍authorized | **PASS，原反例关闭** |

## 验证限制和停止状态

三次复现 fixture 错误分别为合成GitHub catalog缺read tool、误断言asset.body而非公开text字段、Provider错误选中Host前置企业目录JSON行；相关日志均保留为 `fixture-error-*.log`，仅改隔离脚本，均非产品RED。最终脚本的缺正文/正式CLI反例和局部正例全部断言通过并退出0。

未独立跑：忙转空闲计时、stop/恢复有待交付、重启不重放/配置目标Case变化、全部MCP/OAuth负例、实际GitHub周期读适配、真实账户与WB联合、全库Check及UI截图。相应项 NOT_RUN，不以作者新测试补PASS。原任务目标/约定/config快照变化门禁仍只见taskAvailable核归档与当前配置可用（server:2192–2195），未取得完整冻结合同验证，AB13不能整条PASS。

全部自建Host/MCP/Provider/供应商服务已关闭。报告/矩阵固化后停止；无接修、无第三次退回指派、无Git写、无Issue/PR/合并/部署动作。
