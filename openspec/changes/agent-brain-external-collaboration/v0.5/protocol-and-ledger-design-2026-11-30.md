# v0.5 工单协议与台账迁移/回退最小设计 · 2026-11-30

依据：冻结 spec §5–§8、AB06–AB17、E03–E08/E12。本文只固定工程接缝，不是产品 Agent 的固定分析步骤，也不授权真实 workflow 安装、权限变更或运行数据 ref。

## 1. 现状与最小改造结论

- `external-work-types.ts` 的 WorkGrant 已有 goal/scope/forbidden/validFrom/Until/resourcePolicy/autoResume，但 `allowedExecutors` 是自由文本，`assetRefs` 被误当外部读取授权；没有 connection、可信 GitHub 账户、disclosures 或协议版本。
- `external-work-store.ts` 是单文件原子 `schema:1` 严格 JSON，缺省可选数组可向后读取；`ExternalInbox` 是 60 秒轮询，本地 claim 与云端未来 claim 权威必须分开。
- `ExternalPublisher` 已提供“先持久→单次出站→UNKNOWN 只读核定”，继续复用；`service-connection-manager.ts` 的 Host-only dispatch 不伪造前台 tool context。
- 采用 **schema:2 同文件迁移**：加载器同时接受 schema 1/2；旧记录按原字段读取，首次 v2 写入升 schema 并保留所有旧记录。回退使用带只读 schema:2 解析、禁用新出站的兼容代码；不要求旧二进制读新文件，也不允许用旧快照覆盖新工作。

## 2. 授权合同（E03）

新增字段而不改变旧字段含义：

| 字段 | 合同 |
| --- | --- |
| `protocol` | 新工作固定 `optracall-work/v2`；缺省为旧版工作，只读展示，不自动迁移/重发 |
| `enterprise` | `{ id, name }`；名称来自原企业目录/项目关联，ID 由 Host 绑定；客户端不能手填 UUID 充当身份 |
| `connection` | `{ stableId, accountId, repository }`；均来自原 ServiceConnection/binding，禁止 generic-agent 或自报名称 |
| `allowedGitHubAccounts` | 非空稳定数值/字符串账户 ID 集合；显示名仅辅助，正文 principal 无效 |
| `disclosures` | `[ { source: ExternalAssetRef|说明ref, text, sha256, mediaType? } ]`；是允许进入 Issue/评论的确切内容，不是资产读取资格；空数组合法 |
| `deliveryCriteria` | 验收原文固定；目标/片段/禁做同样非空，禁做空字符串仅 legacy 可读 |
| `validFrom/Until`、`resourcePolicy`、`autoResumeAllowed` | 沿现合同；autoResume 不授予轮询或上线自动拉取 |

校验：所有 disclosures 的 text 必须独立计算 sha256；建议内容由原 Agent 组织，实质新增来源/正文/对象须重新确认。发布器只能消费冻结 revision 的授权快照，不能另从原资产库补正文。

## 3. `optracall-work/v2` 机器段

每个新请求是一条**新建评论**中的一个 fenced block：

~~~text
```optracall-work/v2
{"protocol":"optracall-work/v2","action":"claim","workId":"…","revision":1,"requestId":"…","agentInstance":"仅审计声明"}
```
~~~

- JSON 只允许一个对象，禁止额外机器段、脚本/表达式/模板求值；UTF-8 评论正文 ≤64KiB，字段有界。
- 公共必填：protocol/action/workId/revision/requestId。action 为 claim/start/progress/renew/release/question/deliver/supplement/review/cancel。
- claim/start/progress/renew/release/deliver 另按动作要求 claimId/epoch；deliver 另要 deliveryId、facts(done/notDone/failed/unknown)、文件清单与来源声明。文件项只允许 `repo/commit(40hex)/path/bytes/sha256/mediaType`，评论正文来源则明确 `commentId`。
- 发布者控制（supplement/review/cancel）只接受已登记发布者稳定账户；执行者动作只接受 allowedGitHubAccounts 中账户。身份取 GitHub API envelope 的稳定 ID，`agentInstance` 仅审计。
- edited/deleted 评论只留痕/冲突，不授新权或撤销已确认事实；同 requestId 同完整内容回原回执，任一 facts/来源/文件/revision/claim/epoch/主体不同即冲突，不泄漏其他工作收据。

## 4. 云端权威与可信证明（E12）

- 云端状态记录是 work/revision/claim/epoch/lease 唯一权威；本地仅存 `CloudSnapshot` 投影，不调用本地 `recordClaim` 冒充云端裁定。
- 每个状态事件保存：repository、stateRef、stateCommit、seq、requestId/inputCommentId/inputHash、workflowPath、reviewedCodeSha、runId/eventId、writerId、createdAt/acceptedAt。
- 接单器基于**读到的旧 tip**构造单父提交，`force=false` 更新专用 ref；422/竞态时重读并核定，不能 force 覆盖。持久提交成功后才发含 commit/seq/request 的确认评论。
- 提交成功丢 ACK：只读核原提交与回执，补同一通知，不重新分配资格；评论 ACK 不明同样核定。补扫处理全部未处理合法评论，不只处理触发那一条。
- 信任适配器必须同时核 workflow 路径/固定代码版本/writer/ref 历史/run/event 关系；机器人名称或正文自报 commit 不够。证明缺失/保护撤销保持待核，产品不得显示就绪。
- 真实仓库保护、安装、权限、Actions 额度、数据 ref 实际验证均 `NOT_RUN`；隔离工程适配器只证明合成路径。

## 5. 本地投影与手动同步（E05）

新增 `CloudSnapshot`（每 work/revision）：可信状态、当前 claim、已接收交付、stateCommit/seq、事件水位、来源证明状态。新增 `SyncOperation`：owner/work、syncId、startedAt/finishedAt、状态(syncing/succeeded/failed/cancelled)、读取到的 commit/seq、错误、lastSuccessfulPullAt。

规则：

1. 只有显式点击创建一次有界同步；启动、打开页面、恢复网络/焦点、定时器均不创建。
2. 开始固定账号/connection epoch 与不可变云端 commit/seq；分页/限流有上限，AbortSignal 可取消。
3. 完整事件与必要字节保存后才推进水位；失败/取消/撤权保留旧快照与 lastSuccessfulPullAt。
4. 新 syncId 才可使旧响应失效；重复 commit/seq 只去重，不重复登记/核验/外发。
5. 云端 acceptedAt 决定按时，本地 pulledAt/preservedAt 只记实际读取/保存；晚拉不改迟到。
6. 本地“拉取”绝不 dispatch、写评论或重新 claim；UNKNOWN 发布/控制只读核定。

## 6. 交付与终止（E06–E08）

- `CloudDelivery` 保存云端最终接收身份与完整内容 hash；`ExternalDeliveryRef` 继续只表示本地字节保全，新增 cloudAcceptedAt/source entries/body storage，不混淆两者。
- 评论正文 UTF-8 ≤64KiB；固定 commit 文件单件 20MiB、总 50MiB、≤20 件；缺件/错 hash/可变 ref/任意外链/超限不假保全、不执行。
- 原 Agent 工具按 deliveryId＋当前 owner 返回真实正文/分段、continuation、截断与缺口；不给 Host 私有路径猜读。
- accepted/rejected/cancelled/expired/revoked 使旧 active claim、续租、新交付和遗留外部资产资格失效；内部 Task 本身的本地资产权限独立，不能误撤。
- 新 revision 只走合法 supplement；旧交付/失败/UNKNOWN/额度保留，rejected 不作为无历史的新机会。

## 7. schema:2 记录与迁移

- `grants/works/claims/publications/deliveries/reviews/inboxEvents/resumeReceipts/internalChoices/resumePauses/stopRequests/workbuddyConfigs/executorAttempts` 原数组保留，旧 WorkBuddy/远端 MCP 事实不删除、不启用。
- 新增可选字段/数组：`protocol`、授权扩展、`cloudSnapshots`、`syncOperations`、`controlRequests`、`cloudEvents`、`deliveryContent`；schema 1 缺省为空。
- 所有新旧数组仍受同一锁、原子 rename/fsync、容量和严格键校验；云端状态与本地状态键名/类型分开，禁止一个 `status` 合并成功。
- 启动不重发旧 submitted/UNKNOWN、不改写旧 work 协议，不把本地旧 claim 迁移成云端资格。
- 回退模式只读 schema 1/2、显示旧版/新版历史并禁用新出站；数据文件绝不恢复旧副本覆盖。

## 8. TDD 顺序与允许路径

1. 协议解析/序列化反例：非创建评论、伪造 principal、机器段脚本、变 facts/文件/epoch/revision、跨 owner 同键、编辑旧评论。
2. schema 1→2 迁移与回退反例：旧台账逐字段保留、坏 disclosure hash、云端/本地状态混写拒绝、回退零出站。
3. 原 publisher 正例保持唯一发布/UNKNOWN 核定；新增 connector 有界读与固定 commit blob 反例。
4. 手动同步/交付/续接再做真实 Host 入口，不用模块拼装冒充生产闭环。

允许修改仍限冻结 spec §12：上述 Host 类型/Store/发布/收件/交付/续接、原 Agent 窄工具、必要 connector 公共契约、相关 Task/设置/Case UI、受审工作流与隔离测试/记录。官方 Pi/MCP 包与版本不变。
