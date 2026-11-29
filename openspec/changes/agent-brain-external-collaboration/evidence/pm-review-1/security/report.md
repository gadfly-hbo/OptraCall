# Issue #155 PM 首审：独立安全复核

结论：**FAIL，6 项独立可复现缺陷需要返工**。这是固定候选的非作者首审，不承接作者预检的 PASS 或“首/二审”结论。没有修改候选源码、测试或规格，没有 Git 写入、真实账户、Provider、设备或外部业务动作。

## 输入、范围与证据

- 候选：`be15a589b8e099d3073bca3ae88094b22ceed135`，复核前后 `HEAD` 一致，`git status --short` 为空。
- 依据：根 `AGENTS.md`、`docs/engineering-workflow.md`，先读冻结提交 `2f6013fd759ebac5b37999c82817e3461a245107` 的 `spec.md`、`tasks.md`，并读冻结 Demo 中授权/取消/续接/资产约束的源内容，独立预期见 [expectations.md](expectations.md)。本复核不声称完成 Demo 的浏览器视觉验收。
- 三冻结文件当前 blob 与冻结提交完全一致：spec=`44b525b771cccfebe8a31bcb8c118b34239f149f`，tasks=`7e162546675222088dae550dc87d1a3a1c6a36e4`，Demo=`b0db1a0f5415e9a7c8414d4fa6dc766d4959b08b`。
- 独立脚本：[repro-security.ts](repro-security.ts)。Node 24.22.1 原始运行：[repro-node24.log](repro-node24.log)、[repro-results-node24.json](repro-results-node24.json)。按 CI 同版本 Node 25.9.0 再执行的结果：[repro-node25.log](repro-node25.log)、[repro-results-node25.json](repro-results-node25.json)。两次 6/6 均复现，进程 exit 0 表示脚本对缺陷当前行为的断言成立，**不是产品 PASS**。
- 业务 PoC 的 work 工具经真实 `registerWorkTools` 注册回调调用，注入固定服务端认证上下文 `authInfo.clientId`；没有通过 HTTP/TLS/OAuth 换令牌，因此不能据此宣称已独立验证真实 token、TLS 或 SDK 网络闭环。合成认证上下文保持有效，推进的是业务 claim/grant 时钟。交付保全调用真实 `ExternalDeliveryPreservation`，使用隔离合成 GitHub blob 接缝并实际读回本地保存字节；没有连接 GitHub。
- 实际命令：`node repro-security.ts`（24.22.1），以及 `/tmp/optracall-pr124-independent.wKeSnc/fixed/toolchain/node repro-security.ts`（25.9.0）。所有文件写入本 security 目录及其 `run-*` 合成 dataRoot。主候选 node_modules 由 PM 按锁安装，复核未安装或改官方包。

## S01 · P2 · work.deliver 接受过期领取为当前交付

位置：`src/host/external-mcp/work-tools.ts:185–191`，`src/host/external-work-store.ts:801–812`。

条件与复现：已发布 work，允许 principal A，15 分钟 lease，grant 仍有效。不开重启、不调用 renew 让 store 标准化状态，直接把时钟从 12:00 推到 12:16；A 用真实旧 claimId/epoch 调 `work.deliver`。工具仅核静态 `claim.status==='active'`、epoch、revision 和 cancelled；store 也没有检查 leaseDeadline 或 grant 窗口。

实际：收据与持久 ledger 均为 `late:false, preservation:'pending'`，createdAt=12:16，leaseDeadline=12:15。预期：拒绝当前有效交付，或以明确的迟到隔离证据保留，不能把过期资格当作当前资格。影响：外部工作有效性由曾写入的 active 字样决定；授权到期同样没有在该路径核验，业务状态和后续处理可以消费错误的“当前交付”事实。AB06/AB11/AB14 未满足。

## S02 · P1 · 异步保全跨租约到期后仍落 preserved

位置：`src/host/external-work-store.ts:995–1005`；调用点 `src/host/external-delivery.ts:413–423`。

条件与复现：A 的 claim 开始时有效，grant 48 小时有效，manifest 指向允许仓库、完整 commit 的合成 blob。`commit` 初始授权在 12:00 通过；注入的真实异步读取接缝返回合成字节前推进时钟 16 分钟。其余输入完全合法，不修改 claim/ledger。

实际：字节被实际保存且 hash 读回一致，ledger 在 12:16 记录 `preservation:'preserved', late:false`，lease 在 12:15 已到期。原子落账只检查 active/epoch/grant，遗漏 leaseDeadline。预期：异步保存后、落账前复核全部当前资格；不得在过期领取下标完整。影响：规格明确要求的“异步保存后提交前”保护无效，长 I/O 足以越过租约边界。AB06/AB11/AB14 未满足。

## S03 · P1 · 全局幂等键泄露其他 Task 的交付事实

位置：`src/host/external-work-store.ts:806–809`、`959–963`、`990–993`；保全入口另见 `src/host/external-delivery.ts:339–342`。

条件与复现：work-a/grant-a 只允许 A，work-b/grant-b 只允许 B，两个 Task 相互无授权。A 先提交通用 manifest（`result.txt`、4 字节、已知 hash），幂等键 `shared-client-key`，`facts.done=['SYNTHETIC-PRIVATE-A-RESULT']`。B 用自己的合法 work-b/claim-b/epoch、相同 manifest 与相同客户端键提交；B 没有 A 的 work/claim 读取资格。

实际：B 收到 A 的 `deliveryId`、`workId:'work-a'`、`idempotent:true` 和 A 的私有合成 `facts.done` 正文。因为幂等查找仅按全局键，内容相等仅比较 manifestHash，未核 work/revision/claim/owner 或完整事实。`delivery.commit` 也直接返回该全局查询结果，存在同类收据混用边界。

预期：键由授权主体和工作身份限定，或者跨工作同键明确冲突；重复请求只能返回调用者有权访问的原收据。至少不能返回别的 Task 的 facts/storage/links。这里无需攻破或借用 A 的 claim；客户端键碰撞或可猜的固定键即可触发。影响：跨 principal/Task 信息泄露并把别的工作交付错报成本工作提交。AB07/AB11 未满足。

## S04 · P2 · 已接受工作释放后可直接重新领取

位置：`src/host/external-mcp/work-tools.ts:106–115`，`src/host/external-work-store.ts:724–745`。

条件与复现：A/B 同在准确 grant 的 allowedExecutors；A 提交 delivery，原 Agent 以准确 delivery hash 记录 accepted review。A 正常 release，B 随即调 `work.claim` 领取同一个 work/revision。

实际：B 成功取得新 claim、epoch=2 和新租约。recordClaim 从不检查 reviews；工具也仅核 current revision、cancelled、publication UNKNOWN。预期：冻结 spec §6 明示“已接受均不能直接重新领取”；新工作/修订必须有准确业务生命周期，不能复活同一完成版本。影响：已接受 work 的资产资格与执行权限重新开放，外部执行者可能重复已完成业务。AB06/AB14 未满足。

## S05 · P2 · 取消后丢弃历史额度及未核外部操作门禁

位置：`src/host/external-dispatch.ts:203–214`；取消未确认事实见 `262–269`。

条件与复现：同 Task 用默认 `{maxWorks:1,windowHours:24}` 创建 work1；首次发布提交后丢回执，publication=UNKNOWN；取消 work1，实际装配未配置远端 stop 接缝，stopRequest=`unsupported`，不能证明远端已停。保持同时间、同目标/范围/执行者/仓库，再调用一次 authorize。

实际：work2 被创建，仍显示默认 1work/24h；旧 UNKNOWN 与 unsupported 都保留，但 authorize 完全不读取它们。其额度统计从一开始过滤所有 cancelled work，取消即可反复腾出 24h 名额。

预期：取消不消除已占用/可能已执行的外部动作；同目标的再委派须核旧工作无在途未知动作，并按真实历史计数或取得明确扩额依据。影响：用户/调用方在没有旧动作核定和额度变更的情况下可重新准备重复外派。**本 PoC 证明的是新的显式 authorize 调用被接受，不声称已经观察到后台自动重派或第二次真实供应商调用。** AB04/AB14、spec §3 的资源合同未满足。

## S06 · P1 · 授权到期后仍可发起新 GitHub 写入

位置：`src/host/external-publish.ts:90–129`；ledger 发布预留 `src/host/external-work-store.ts:680–695` 也不核 grant 有效期。

条件与复现：work 已有唯一成功 Issue-create 锚点，grant 在 48h 到期。时钟推进 49h，仍由原 owner 调 publisher，为该 work/revision 发起尚未存在的 issue-comment 操作；注入合成供应商 transport 只计调用，不对外联网。

实际：`dispatch` 被调用 1 次，新的 publication=succeeded，createdAt 晚于 grant.validUntil 1 小时。构造器虽然接受 now，但实现没有使用该时钟，也没有调用 Date.now 核授权窗口。

预期：新外部写入必须受当前有效任务授权约束；已有终态收据可以只读回看，但不能因旧 work/connection 存在而扩大授权有效期。影响：实际 Host 的 publish route 委托此 publisher；服务连接仅证明服务/仓库权限，不能补充已经过期的任务业务授权。AB05/AB14 未满足。

## 范围内静态核对与未验证项

权限交集 `intersection.ts` 明确核 principal/claim/epoch/work/grant/enterprise qualification 回调，资产工具对异步 read/read-source/catalog/trace 调 recheck；精确 ref 不 fallback latest；资产 tool allowlist 未注册 reason/写图/任意 SQL。manifest 校验包含 20/100MiB/50MiB、路径分段拒 `.`/`..`/绝对路径，上传片段和本地保存使用 Host 路径、NOFOLLOW、hash 回读。OAuth 源码包含预注册、S256、精确 redirect/resource/issuer/audience、每请求 token 验证及本地管理令牌门槛。WorkBuddy 默认未验证且三次尝试跨 revision 计数、submitted/UNKNOWN 占额。上述仅为独立静态核对，不是完整标准客户端真实路径 PASS。

生产 Host 没有找到 createExternalMcpServer、registerAssetTools/registerWorkTools/registerDeliveryTools 的实际装配，`server.ts:2214` 明示受保护 MCP 未挂载。此完整闭环阻塞已同步给 PM 的运行时复核者，由其统一出具，避免重复编号。Host cancel 路由缺 owner 核验（`server.ts:4000–4003`）也已交运行时复核者合并核实。

未独立执行全量 npm check（PM 正在执行），未运行真实 TLS/OAuth 标准客户端测试、第三合成会话接入、官方包归档逐文件比对、历史业务副本回退/崩溃恢复测试、真实账号/设备/公网部署。不能由本报告推导 AB09/AB15/AB17 完整 PASS。

## 返工验收建议

在单一原子台账边界补齐有效期/当前 revision/review 资格与身份域内幂等；将 pending 交付、保存后落账、发布前门禁、取消后额度和未知副作用统一覆盖。补回归应保留本文六个独立前置状态，断言正确拒绝/隔离与零错误外部调用；跨 Task 用例必须让 A/B 不共享 allowedExecutors。复核新的固定完整候选，不能用现有作者测试的通过记录关闭这些反例。
