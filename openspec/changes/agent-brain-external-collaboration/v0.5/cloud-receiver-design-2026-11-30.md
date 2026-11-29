# E12 受审 GitHub Actions 接单器实施设计

## 1. 官方事实

- `issue_comment` 对 Issue 和 PR 评论均触发，必须以 `github.event.issue.pull_request` 明确排除 PR；workflow 必须位于默认分支。
- 同组并发默认只保留一个 pending；`queue:max` 最多 100 且满时取消。FIFO 按开始等待时间而非 dispatch 时间，不能当评论顺序或持久台账。
- Git ref `force=false`（默认）要求快进；非快进返回冲突，不能 force 覆盖。必须先读取旧 tip，再构造单父提交。
- Actions 对未信任输入优先环境变量而不是把表达式拼入脚本；第三方 action 固定完整 commit SHA；GITHUB_TOKEN 最小权限。

## 2. 文件与运行身份

- Workflow：`.github/workflows/optracall-work-receiver.yml`。`on.issue_comment.types=[created,edited,deleted]`，可选 `workflow_dispatch` 仅作维护者显式补扫（输入 issueNumber），本地拉取不 dispatch。
- 核心模块：`src/host/cloud-work-receiver/` 内的纯协议/状态/CAS/证明代码；Actions 入口：`scripts/cloud-work-receiver/`。不读取 OptraCall 数据根、令牌、资产库或 Pi 会话。
- Workflow 权限：`contents:write`、`issues:write`、`actions:read`；不申请无关权限。Action 依赖在实施时从官方来源核精确 SHA，不猜版本。
- 并发组：`optracall-work-${repositoryId}-${issueNumber}`，`cancel-in-progress:false`、`queue:max`。它只减少竞争，所有正确性仍由持久 CAS/去重保证。

## 3. 初始注册与控制权

- 初始 Issue 正文包含可读授权和 `optracall-work/v2` 的 `action=register` 元数据：project/task/work/revision、repository、publisherAccountId、allowedGitHubAccounts、goal/scope/forbidden/criteria、disclosures 内容/hash、validFrom/Until、resourcePolicy。register 只用于初始发布，不是外部执行者动作。
- 云端读取准确 Issue 的正文和 `issue.user.id`；仅当其属于 publisherAccounts 时登记工作。普通 assignee、关闭 Issue、机器人名称或评论自报字段不授予权限。
- 后续 supplement/review/cancel 只接受 publisherAccountId 的新建评论。执行者动作只接受 allowedGitHubAccounts 中的 GitHub API envelope ID。
- 本地 pull 只读相同 v2 评论、状态 ref 和固定文件；不写状态、不发控制请求、不重新 claim。

## 4. 持久状态与 CAS

- 状态 ref：`refs/heads/optracall-work-state`（可用现有分支保护/ruleset 的专用数据分支；不是产品开发分支）。真实创建/保护属于一次性维护者接入，本任务不执行。
- 状态对象：`optracall-cloud-work/v1`，含 repository/issue/work/revision/grant、seq、events、claim、deliveries、controls、receipts、history。
- 每次变更：GET ref oldTip（404 表示初始化）→构造单 parent（初始化为 0 parent）的 tree/commit→PATCH ref `force=false`。422/冲突时重读、重算；绝不 force。
- 提交消息包含 workId/seq/requestId；状态包含 acceptedAt、runId/eventId、workflowPath、reviewedCodeSha、writerId、parentCommit。单 Issue 串行只是辅助，不是 CAS 替代。
- 状态持久成功后才发布含 stateCommit/seq/requestId 的确认评论。评论 ACK 不明时只读核原提交与评论，补同一通知，不重新分配资格。

## 5. 动作语义

- claim：当前 revision/grant/账户/阶段有效且无 active claim；唯一登记后返回 claimId/epoch/leaseDeadline。领取确认不等于开工。
- start/progress：同主体/claim/epoch/lease；start 才将状态改为 running。progress 只记事实，不证明效果。
- renew/release：同主体/claim/epoch；默认 30 分钟、最长 grant；到期不复活。release 保留已发生/UNKNOWN，不自动重派。
- question：有界收件，云端不代答；本地拉取后由原 Agent 在原披露范围决定回复。
- deliver：最终接受落账时再次原子核身份/revision/claim/epoch/lease/grant与完整幂等内容；记录 acceptedAt=状态提交时刻、comment createdAt、facts、文件清单与 hash，结束 claim。本地晚拉不改判迟到。
- supplement：publisher 新建评论，同 Issue 新 revision，旧 claim/交付/失败保留。review/cancel：publisher 控制，结束相应资格；迟到另存历史。

## 6. 评论幂等与恢复

- `requestHash` 覆盖可信账户/work/revision/claim/epoch、全部 facts、文件/来源/内容 hash、正文。同键同内容回原回执；任何实质差异返回冲突，不泄露其他工作收据。
- 只处理新建评论。edited/deleted 只记录冲突/留痕，不授新 requestId/action，也不反写已确认事实。
- 每次运行扫描准确 Issue 的未处理评论并按稳定 comment ID 处理；不能只处理触发评论。分页有界，队列丢事件靠下一次事件或维护者显式补扫恢复。
- 本地 UNKNOWN 发布/控制只读核定，不盲重发；本地拉取失败保留旧快照/时间。

## 7. 证明与就绪

消费者核对：固定 repository、workflow path、reviewedCodeSha、runId/eventId、writer、state ref 与单父历史关系、acceptedAt/seq。仅机器人名称或正文自报 commit 不够。
- 真实保护、Actions 权限/额度、writer 限制、状态 ref 创建与安装均 `NOT_RUN`；证明不可得时产品不标就绪，新外派阻断，内部工作继续。
- 隔离测试使用内存/本地 Git 模拟 REST：同账户/跨账户并发、旧事件、编辑/删除、队列丢事件、提交成功丢 ACK、评论成功丢 ACK、错误 workflow/写者、保护撤销、按时接受后晚拉。

## 8. TDD 顺序

1. 协议 register 与各 action 正反例；云端与本地 claim 权威分离。
2. 内存状态 CAS：同批并发仅一胜、422 重读不覆盖、单父历史与 seq。
3. 先持久后 ACK：两类丢 ACK 均不双发；补扫去重和编辑/删除负例。
4. 固定字节/交付与本地晚拉分离；只链接/错 hash/过期不假保全。
5. workflow 只读静态验证与隔离运行；真实安装/权限/ref 保持 NOT_RUN。
