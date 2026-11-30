# Issue155 二审运行时逐项矩阵

候选 `2f6907bd0becb7d72ad52187259f051c2e1875a3`；冻结三件 `2f6013fd759ebac5b37999c82817e3461a245107`；main `418a8f8a2d6c627cd1984a4e87924b1349228bb2`。新首审消解结论详 `report.md`。本复核仅运行时，不给UI视觉总PASS。

证据：**I**=`independent-chain.mjs/json/log`（独立Node25真实Host/Pi+loopbackGitHub+标准TLS/OAuth/MCP+原企业资产+真实分块/自动续接）；**N**=`tool-trace.json`及I所指真实native（仅合成）；**S**=候选源码；**P**=`../pm/receipt-consistency.ts/json/log`（含accepted旧claim仍新读资格）（父复核执行，本人交叉核源，非本人重复实跑）。FAIL为明确反证，NOT_RUN为本复核未完整验证，局部PASS不升格整条PASS。

| spec条目 | 完整预期 | 实际产品入口/状态、代码、证据 | 差异/结论 |
|---|---|---|---|
| §3内部/授权/核心就绪 | 内部不受外部阻断；一次范围授权；无WB完整核心 | I普通原Task→授权→自动原Pi发布成功；WB ready=false；正式CLI protectedMcp=false | 内部/授权推进局部PASS；正常核心初配缺失，**FAIL R2-RT1** |
| §4业务记录/owner/恢复 | 原owner、各事实分存、准确source/settled | I全链work/claim/delivery/review/native分存；R03 HTTP404；settled准确 | 分存/owner/settled局部PASS；原source/Case/nav/全部兼容未独立跑；**NOT_RUN（完整）** |
| §5 GitHub/发布/轮询 | 稳定一次发布/同Issue修订、UNKNOWN只读核定、精确授权受限持久收件 | I原Pi实际GitHubconnector1Issue/同#911追加r2；S main:48缺inbox/probe，server:4169无Issue订阅；cursor内存 | 发布补充正向PASS；正式poll/probe/失权/恢复不足，**FAIL R2-RT1** |
| §6通用工作/可选WB | 可信标准认证claim/read/renew/release/deliver；WB独立门槛 | I实际标准client OAuth→claim；WB禁用；triggerWorkBuddy无Host/Agent生产caller，transport全unconfigured | 通用claim/默认禁用局部PASS；可选触发工程未接，**FAIL（完整）**；E08实号另NOT_RUN |
| §7原资产/MCP/认证 | 原Store exact只读且前后当前资格交集、正式受保护入口 | I实际原EnterpriseMaterialsStore exact正文/hash通过；S original-reader/bootstrap | 原企业正向PASS；正式CLI不可配，SDK实例覆写；**FAIL R2-RT1/RT3** |
| §8文件/核验/经验 | 真实分块保全→原Agent读正文核验→review/补充/原报告保存；幂等全内容一致 | I 680030bytes两chunks真保全/live原Pi review/原报告；metadata-only及read ENOENT；P同key异facts/r2回r1 | 保全/review/补充/保存接缝PASS；正文/幂等合同 **FAIL R2-RT2/S03余项** |
| §9续接/停止/恢复 | live/busy/pause/stop/restart恰一次同native，旧请求及资格变化隔离 | I live自动续接同native/准确context/非用户/settled；显式恢复route已接；S taskAvailable:2192只归档/current config | 原live/settled局部PASS；完整busy/stop/restart/变化本轮NOT_RUN，正式生命周期差额仍在；**NOT_RUN（全部状态）** |

| AB条目 | 预期与本次证据 | 状态 |
|---|---|---|
| AB02一次范围授权 | I真实grant→原Pi推进，WB无调用；取消前零动作/全部snapshot增权UI由其他复核 | **NOT_RUN（完整）；授权推进局部PASS** |
| AB03无WB核心闭环 | I构造器注入路径多段接通、WB保持未验证；正式CLI not_mounted，原Agent读交付正文失败 | **FAIL** |
| AB04唯一发布/UNKNOWN | I一Issue+同Issue补充，无手工seed；跨turn/restart/UNKNOWN冲突未独立跑，正式probe未加载 | **FAIL（完整产品核定）；唯一正向局部PASS** |
| AB05可信出站 | I原已验证connector仅映射授权synthetic-owner/independent-r2，bodyHash台账；换号/公开/secret/正文等负例未完整复现 | **NOT_RUN（完整）** |
| AB06原子领取 | I标准OAuthprincipal真实claim；S01/S02/S04测试与store原子边界本人源码/断言核对，执行由父复核另报 | **NOT_RUN（完整并发/负例）；正向claim PASS** |
| AB07资格资产发现 | I原企业/项目scope/exact ref→原reader正文；P accepted review后旧active claim仍可新authorize/recheck，S资格交集不看accepted | **FAIL（接受后应结束的资格未撤）；其他负例NOT_RUN** |
| AB08 exact版本/来源 | I企业正文和SHA与原Store完全一致，来源为原Store；sap-metric/method/studio/mapping/错版/撤回广覆盖未本复核跑 | **PASS（企业原文正向）/NOT_RUN（完整）** |
| AB09实际MCP/TLS/OAuth | I标准client真TLS/OAuth PKCE/Bearer通过、close端口关闭；CLI缺配置入口；401/403/429全负例未独立跑 | **FAIL（正式产品入口）；协议正向局部PASS** |
| AB10只读 | I只读原企业；S白名单无reason/pack/任意写；禁止项实际调用未本复核穷尽 | **NOT_RUN（完整）** |
| AB11交付/文件 | I真字节/hash、2chunks/preserved；P同work同key变facts/r2仍旧收据，S819–827匹配确认 | **FAIL（S03内容/修订一致性未闭）** |
| AB12原Agent核验/闭环 | I实际Pi metadata-read→提供路径read ENOENT→needs-supplement/r2/同Issue评论/write_report；真正文未入Provider | **FAIL（正文核验不可完成）；review/保存接缝PASS** |
| AB13同owner实时/恢复 | I实时原同native、准确work/revision/delivery/hash/grant、非用户及settled；busy/重启/目标/Case资格变化未本复核验证 | **NOT_RUN（完整）；正常live+settled PASS** |
| AB14停止/未知 | R03 I真实404、A仍authorized；S01/02/05/06原反例源码读核；S04新claim重领已关但P旧active claim接受后仍新读；完整stop/busy未独立跑 | **FAIL（接受生命周期）；R03原反例PASS，其他状态NOT_RUN** |
| AB15持久兼容 | I同native追加、原资产原位读，外delivery不伪native、旧交付保留；完整旧资料字节/回退/UNKNOWN重启未跑 | **NOT_RUN（完整）** |
| AB17官方SDK/IN/四原则 | I统一原Pi/profile，无另造runtime；S bootstrap:78改写官方McpServer.registerTool，冻结spec§12明确禁止 | **FAIL R2-RT3** |
| AB18完整工程边界 | I实际Host/Pi/loopback供应商/标准MCP真原资产正向多段；正式入口与原Agent字节读取仍未闭；UI/全部回归另报 | **FAIL**，E08与后续PR/CI/部署均NOT_RUN |

| E任务 | 二审范围与结果 | 状态 |
|---|---|---|
| E01选择/授权/身份 | 后端授权推进/准确owner R03已真实验证，UI由独立UI另报，完整范围未本人全验 | **NOT_RUN（完整）；对应正向/R03 PASS** |
| E02发布/修订/收件 | 原Pi实际发Issue与同Issue修订PASS，正式poll/probe没有默认受信适配/入口，状态读取不等完整恢复 | **FAIL** |
| E03原实例资产/工作MCP | 构造器真TLS/OAuth/原企业reader/工作claim PASS；正式main不提供装配配置且对象改写违规 | **FAIL** |
| E04保全/续接/核验/保存 | 真实分块/live/settled/review/补充/保存接缝PASS；正文不可读及幂等跨修订未闭；完整busy/stop/restart本轮NOT_RUN | **FAIL** |
| E05WB可选工程 | 实际settings仍integration_unverified/ready=false；triggerWorkBuddy无Host/Agent生产调用者，Host transport全unconfigured；mode持久化不能补触发 | **FAIL（产品可选触发工程）；默认禁用PASS，E08真实联合NOT_RUN** |
| E06UI/原消费者/SDK回归 | 本人不做视觉/全部公共消费者，UI独立另报，完整Check父复核另报；SDK对象覆写另为明确FAIL | **NOT_RUN（本复核完整E06）；AB17明确FAIL** |
| E07实际完整闭环/复核/门禁 | 本报告独立构造器多段PASS但RT1/RT2/RT3/S03余项阻断完整工程；禁止推进PR合并 | **FAIL**；后续Git/截图门禁NOT_RUN |
| E08真实采用 | 无真实账号/Provider/公网/设备/专业体验授权与执行，不用它解释工程缺口 | **NOT_RUN** |

全库Check/S01–S06永久回归由父复核执行，本表不把其日志冒成本人的独立实跑；本人只读交叉验证范围已明确。复核完成后所有自建服务已停止，无接修/指派返工/PR/合并/部署动作。
