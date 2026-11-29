# Issue #155 runtime 独立逐项矩阵

固定基准 `2f6013fd759ebac5b37999c82817e3461a245107`；完整候选 `be15a589b8e099d3073bca3ae88094b22ceed135`；主线 `418a8f8a2d6c627cd1984a4e87924b1349228bb2`。本表仅覆盖运行时/后端真实装配，不替代 UI 复核。

证据简称：**R**=`report.md` 的 P1-R1/R2；**P**=`product-chain.mjs`、`product-chain.json`、`product-chain.log`（Node25.9.0 真实 Host/Pi、合成 Provider，白盒种交付另标）；**T**=`target-tests.log`（Node24，五个域测试62/62，仅局部）；**S**=所列候选源码行。无源文件写入。

`FAIL`表示已有反证/缺实现；`NOT_RUN`表示本复核未执行/分工外/后续阶段；局部 PASS 不抬升整条为 PASS。冻结 Demo 已读源码；本复核未执行视觉比较，没有截图证据。

| 冻结条目 | 独立预期 | 实际代码及产品入口/状态 | 证据 | 差异与结论 |
|---|---|---|---|---|
| spec §3.1/2，内部/一次授权 | 内部继续/取消零外部动作；用户明确一次精确外派授权 | `external-dispatch.ts:182–252`；真实 authorize HTTP201落grant/work；旧普通Task成功执行 | T、P.authorize、P.original | 记录与内部执行局部PASS；生产核心授权/装配尚无法闭环，UI路径另审；**FAIL（完整路径）** |
| spec §3.3，纯GitHub核心 | 无WorkBuddy时原Task→发布→通用认证领取/读MCP/回交→原Agent核验保存 | `server.ts:3297–3306` coreMcp固定false；Agent无外派工具，标准MCP入口404 | P.settings/endpointChecks/agentTools、R1 | 必需独立核心不存在；**FAIL** |
| spec §3.4–6，WB独立门槛/额度 | WB默认禁用，不阻断核心；真实联合测试才启用 | `server.ts:2211–2219` transport unconfigured；settings ready=false，quota=3 | P.settings.optional；workbuddy-adapter源码 | 默认禁用及不消耗WB调用局部PASS；完整可选模拟合同未独立跑，真实采用亦未做；**NOT_RUN（完整可选适配）** |
| spec §4，业务/来源/状态 | 原owner准确，各事实独立且可恢复，native accepted/settled事实准确 | 独立JSON台账；`server.ts:3937/4003`取消缺owner；`external-resume.ts:159/214` settled无接线 | T、P.crossOwnerCancel/startupResume、R2 | 越owner撤销；native已settled但外派receipt仍accepted；完整源合同/Case身份另审；**FAIL** |
| spec §5，发布/修订/UNKNOWN | 稳定操作身份，同Issue修订；只读核UNKNOWN；60秒受限持久收件 | `external-publish.ts:85–184`域逻辑；`server.ts:2239–2257`仅write transport；ExternalInbox生产无实例/probe无装配 | T；R1.1/3/4；S server:2240 | 域幂等/UNKNOWN局部PASS，Agent发布/核对/修订与真实轮询不存在；**FAIL** |
| spec §6，通用工作面 | 经可信OAuthprincipal原子claim/read/renew/release/deliver | MCP work tools只有定义/测试装配，产品无registerWorkTools调用 | R1.2；P.endpointChecks；T（store claim） | store claim局部PASS，通用客户端不可达；**FAIL** |
| spec §7，原资产与认证 | 原Store exact读取，前后资格相交；官方TLS/OAuth标准访问 | `asset-tools.ts:12–13/26–31`只有reader接口；server无MCP生命周期 | P.settings/endpointChecks；R1.2 | grant sourceAllowed不是OriginalAssetReader；协议独立负例本次NOT_RUN；产品能力**FAIL** |
| spec §8，保全/核验/补充/成果 | 实际字节、manifest、限额、清理；原Agent给核验理由/同work修订/原工具成果 | Preservation类可保存真实字节；`recordReview`仅定义；cleanup无caller；无Agent交付读取/核验port | P.liveDelivery/startupResume.reviews；T；R1 | 真实字节保存局部PASS；完整原Agent核验/修订/清理缺实现；**FAIL** |
| spec §9，正常/停止/恢复 | 新交付实时入原owner新turn；busy/pause/重启不重放；变更条件核对 | `server.ts:504`唯一扫描；`:3995`只清暂停；notifyEvent/markSettled无生产caller；gate无原目标/约定快照比较 | P.liveDelivery/afterExplicitResume/startupResume；R1.3；R2 | 启动同session/身份/非用户原话局部PASS；运行中及显式恢复无续接，跨owner取消；**FAIL** |
| AB02 一次范围授权 | 明确授权/零取消副作用，核心/WB额度分开、快照准确 | `external-dispatch.ts:191–252`，P真实授权持久化；WB transport零调用 | T；P.authorize/settings | 后端授权快照局部PASS；未完整检查UI/实际资源费用/增权确认，核心装配断开；**NOT_RUN（完整AB02）** |
| AB03 核心与可选门槛 | 完全无WB真实Host标准客户端闭环；WB未联合验证禁用 | 核心protectedMcp=false；WB ready=false | P；R1 | WB禁用PASS，核心闭环**FAIL** |
| AB04 唯一发布 | 跨turn/重启只发一次，UNKNOWN准确只读核定 | publisher模块幂等/UNKNOWN测试过；原Agent无port，Host未给probe或核对route | T；R1.1/4 | 域条件PASS；真实产品不能完成要求；**FAIL** |
| AB05 发布内容与目标 | 仓库稳定ID/可见性/账号/固定正文、敏感内容拦截 | Host-only dispatch接缝存在，但该复核未做真实模拟供应商经Host发布负例 | S service-connection-manager:439起；T仅publisher | 身份/正文完整安全由另一复核覆盖；**NOT_RUN** |
| AB06 有效领取 | 并发唯一claim，幂等renew，错epoch/过期/撤销拒绝 | store相关确定性用例PASS；MCP工作工具无生产注册 | T；P.endpointChecks；R1.2 | store局部PASS；产品经标准客户端领取**FAIL** |
| AB07 授权资产发现 | 可信principal∩原Studio当前资格等完整交集 | reader/qualifier只有测试注入，实际产品无可调用资产面 | S asset-tools:12–31；R1.2 | 没有原Store装配，非“实号未采用”；**FAIL** |
| AB08 准确读取 | exact版本/hash/位置，撤回/缺件无latest fallback | 原reader未实现；授权资格检查并未提供正文/来源读取 | R1.2；P.settings | 实际原资产读取不可达；**FAIL** |
| AB09 MCP网络边界 | 实际TLS/OAuth标准client，401/403/429/发现/PKCE正确 | 主Host三路径404，模块构造器只测试调用；正式Bootstrap缺失 | P.endpointChecks；R1.2 | 产品服务缺失**FAIL**；独立模块所有协议负例NOT_RUN |
| AB10 资产只读 | 只读allowlist、禁止脚本/SQL/reason/pack/写等 | registerAssetTools为白名单定义；实际产品未装配 | S asset-tools:81起；R1.2 | 生产合法读取也无入口，不能以全部不可达算只读验收；**FAIL** |
| AB11 交付/文件 | 身份/字节/hash精确保全、幂等分片/限额、外源不冒native | 实际Preservation生成preserved真实文件，ExternalDeliveryRef独立；产品无标准提交与Agent读取入口 | P.liveDelivery/startupResume；R1 | 类保全局部PASS；完整通用提交/核验不可达；**FAIL** |
| AB12 核验/业务闭环 | Agent接受/补充/拒绝及理由，原报告保存，Case/目标权威不动 | recordReview生产零caller；无对应Agent能力；测试直接store写accept | P.startupResume.reviews=0；R1；tests/e2e:198 | 不是原Agent核验，只是测试写账；**FAIL** |
| AB13 同owner续接 | 实时到达/忙后待处理/恰一次、准确fingerprint/context、变化不静默重跑 | 启动扫描真实同sessionFile/context通过；运行中与HTTP恢复不派；markSettled未接 | P.liveDelivery/afterExplicitResume/startupResume | 局部native路径PASS；正常收件与恢复链断开；**FAIL** |
| AB14 停止/未知 | 本轮stop只暂停同Task、取消撤资格但外部未知、旧请求不影响别owner | 持久pause/resume可用；B路径cancel A真实200；MCP/inbox close/revoke无装配 | P.afterExplicitResume/crossOwnerCancel；R2 | 跨owner撤权反例；完整停止链**FAIL** |
| AB15 持久兼容/保全 | 原记录不迁移改写，新账回读、UNKNOWN不重放 | 域旧schema/幂等/restart tests通过；真实原native续接后同文件追加 | T；P.startupResume | 新账/原native局部PASS；完整资产/草稿/Case字节兼容与实际回退未跑；**NOT_RUN（完整AB15）** |
| AB17 IN01–07/四原则 | 固定SDK/Interface，原owner唯一入口、真实消费者回归 | 新turn沿startProjectMessage/project-tasks，owner/session局部正确；无Agent外派port，取消跨owner | P.agentTools/startupResume/crossOwnerCancel；R1/R2 | 唯一SDK续接局部PASS；owner/Agent职责接缝缺失；**FAIL**。包逐文件完整性/全部消费者回归NOT_RUN |
| AB18 完整工程/实号边界 | 实际Host/Pi/标准MCP/TLS/OAuth/GitHub模拟供应商全核心闭环；非作者矩阵与后续门禁 | 标称E2E无Host/Pi/GitHub provider；fake reader/startMessage并直接recordReview | tests/e2e:108–129/176/198；R1 | 核心工程**FAIL**；E08真实采用及未来PR/CI/截图确认NOT_RUN，不自动阻塞可完成工程，也不掩盖缺实现 |

## E01–E07 任务状态（不能由模块测试数替代）

| 冻结任务 | 本复核覆盖与实际证据 | 状态 |
|---|---|---|
| E01 选择/授权/身份持久化 | 普通内部Pi与后端授权/新账局部通过；完整UI未由本报告验，取消不绑定原owner（R2），原Agent无窄业务port（R1） | **FAIL（完整任务）** |
| E02 发布/修订/领取/UNKNOWN | publisher/claim域用例通过；无原Agent发布/跟进/修订、UNKNOWN核定probe和实际收件装配 | **FAIL** |
| E03 原实例受保护资产/工作MCP | 主Host/启动无入口、原Store reader未实现，三公开发现/工作路径404 | **FAIL** |
| E04 保全/原owner续接/核验保存 | 真实保全类及启动同native续接局部通过；实时收件/显式恢复/Agent核验/修订/清理断开；跨owner取消 | **FAIL** |
| E05 WB工程合同 | 默认未验证禁用实际通过，无WB不发生触发；完整模拟启用门槛/适配未由本人复跑，真实联合采用不在授权 | **NOT_RUN（完整任务；默认禁用PASS）** |
| E06 Demo/UI/三视口主题键盘/公共消费者 | 本复核只读Demo源与运行时，不执行浏览器视觉和全面公共消费者回归；由UI独立复核另报 | **NOT_RUN（本复核）** |
| E07 实际Host/Pi/标准MCP/TLS/OAuth/GitHub模拟供应商闭环与工程门禁 | 作者测试替换Host/Pi/资产/核验，实际产品链断开；本报告为非作者FAIL；后续截图用户确认/PR Check/授权合并/main Check尚未执行 | **FAIL（核心工程）；后续Git门禁NOT_RUN** |
| E08 授权另行真实账号/公网/设备/体验 | 未运行也未授权。本报告无真实网络/账号；不将E03/E04/E07缺实现归入E08 | **NOT_RUN** |
