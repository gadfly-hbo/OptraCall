# E05 移除默认轮询 · 一键有界手动拉取 实施结果 · 2026-11-30

状态：**作者侧切片 GREEN，待独立复核**。本切片只有隔离工程证据（合成 connector 后端按官方 REST/MCP 语义返回＋真实 Host `createHost`），不构成 AB08/AB10/AB15/AB16 的最终通过；真实 GitHub MCP 输出形状、维护者 receiver 配置、字节保全与续接通知全部保持 **NOT_RUN / 未接线**。UI 改动属 E09，本切片零界面改动。

## 1. 范围与候选

- 任务：Issue #155 v0.5 E05（tasks.md 第 24 行）——移除本地默认状态轮询；一键有界拉取/取消/失败保旧快照/时间/去重，按时提交晚拉取不改迟到；账号撤权/旧响应与 UNKNOWN 只读核定。依据冻结 spec §6 第 113–135 行、AB10 第 189 行、cloud-receiver-design §3/§4/§7、E12a/E12b result.md。
- 起点 `f1c1f1c71bb3b23fa6c1889506f586355a3fa9ba`（E12b）；GREEN 代码提交 **`0d9b7c16a1051fbb588044ac658b4ea403c1623b`**（分支 `work/qoder/issue-155-task-market-v05`）。
- 实施方式：按工程规范由「SDD·TDD 实现者」子代理（任务工作树唯一写入者）先写测试取 RED 并实现；子代理在 Host 测试 (f) 处达 150 轮上限被截断（5/6），主会话接手：修复 (f) 的测试夹具未处理拒绝、**审出并修正两处产品缺陷**（见 §2 RED 2）、复跑全部检查、提交。
- 文件：
  - 删除 `src/host/external-inbox.ts`、`tests/external-inbox.test.ts`；`tests/external-inbox-resume-wiring.test.ts` 重命名为 `tests/external-pull-wiring.test.ts`（保留原 R-W3 AB13/AB14/暂停恢复/staging/UNKNOWN 用例，新增 E05 零轮询与编译期守卫用例）。
  - 新增 `src/host/external-cloud-pull.ts`：`ExternalCloudPull`（见 §3）。
  - `src/host/external-work-types.ts`/`external-work-store.ts`：schema 2 **加法**字段 `cloudPulls: CloudPullRecord[]`（每 workId 一条 `{ lastSuccess?, lastAttempt }`）与 `cloudEvents: CloudPullEvent[]`；`recordCloudEvent`（按 `workId+commentId+requestHash` 幂等）、`recordCloudPull`（失败/取消只更新 lastAttempt）、`getCloudPull`/`listCloudPulls`；schema 1 旧文件缺键读为空，首次写入新字段才升到 2。
  - `src/host/service-connection-manager.ts`：`HostReadRequest.tool` 白名单加 `list_branches`（page/perPage 有界）、`get_commit`（`sha` 40 位十六进制）、`get_workflow_run`（`runId` 正整数）；其余 epoch/currentness/字节上限/脱敏复核不变。
  - `src/host/server.ts`：`ready.then` 不再启动任何轮询；删除 `createHost` 的 `externalInbox` 选项，新增 `externalCloudReceiverConfig?`（默认 `async () => null`）；装配 `ExternalCloudPull`（read/resolveBinding 走 `pair → task.serviceConnections.github → dispatchHostRead`；UNKNOWN 核定用只携带本轮 probe、transport 恒抛 `external_cloud_pull_write_forbidden` 的临时 `ExternalPublisher.reconcile`；`onDeliveryPulled` 故意不接线）；路由 `GET/POST /api/projects/:p/tasks/:t/external-dispatch/works/:workId/pull`（POST 透传 `request.signal`，closing 时 `assertCurrent` 抛错；`sync_in_progress` → 409；GET 返回 `{ lastSuccess, lastAttempt }`）；摘要路由每 work 带 `cloudPull`，原 `inbox` 诊断改为 `pull: { mode: 'manual', polling: false }`。

## 2. TDD 证据

- 子代理 单元 RED：**22/22 fail**，全部为行为桩 `cloud_pull_not_implemented`（非导入错误）。[logs/e05-unit-red.log](logs/e05-unit-red.log) → GREEN 22/22 [logs/e05-unit-green.log](logs/e05-unit-green.log)。
- 子代理 connector 白名单 RED：12 项中 **5 fail**（三个新工具被 `invalid_service_operation` 拒绝）。[logs/e05-scm-red.log](logs/e05-scm-red.log) → GREEN 12/12 [logs/e05-scm-green.log](logs/e05-scm-green.log)。
- 子代理 接线测试：6/6 GREEN [logs/e05-pull-wiring-green.log](logs/e05-pull-wiring-green.log)（该文件未单独留 RED 日志，如实记录）。
- 子代理 Host 测试：尝试 1 4/6 [logs/e05-host-green-attempt1.log](logs/e05-host-green-attempt1.log)，尝试 2 5/6 [logs/e05-host-green-attempt2.log](logs/e05-host-green-attempt2.log)（未留 RED 日志）。唯一失败 (f)「被取代轮次不覆盖新轮次」的原因是**测试夹具**：abort 后 fetch 立即 reject，而 `.catch` 要等 200 ms＋释放门控后才挂上，成为测试运行器的未处理拒绝 `AbortError`；按 (e) 的写法同 tick 挂 catch 即过。产品行为未改。
- 主会话审阅 RED（因果反例，先 RED 后修）：[logs/e05-main-review-red.log](logs/e05-main-review-red.log) **3 fail**：
  1. **写者身份来源错误**：`mapRun` 用 `get_workflow_run.actor.id` 当写者。真实 GitHub 的 `actor`/`triggering_actor` 是**触发评论的人**，不是运行 workflow 的 App 机器人——合成夹具把 actor 设成评论者后，本应 verified 的状态被判 `invalid/run-mismatch`；无回执时本应 `unproven` 却判 `invalid`。修复：写者 ID 只来自本轮 `optracall-work/v2-ack` 回执评论的**唯一 API 作者 ID**（信封身份，非显示名、非正文自报）；无回执或作者不唯一 → `readRun` 返回 null → `verifyStateProof` 记 pending `run-unverifiable`。`verifyStateProof` 仍交叉核对 state 声称的 writerId ∈ trustedWriterIds 且等于回执作者、run 的 repository/path/head_sha/event 与 state 一致。
  2. **换号窗口部分写入**：云端事件保存与 UNKNOWN 核定原来发生在最后一次绑定复核**之前**；原 item10 测试用零事件状态，"零部分写入"空泛通过。新反例：状态含 1 条事件＋1 条 UNKNOWN 发布，第二次解析绑定返回另一账户 → 修复前留下 1 条收件事实。修复：绑定复核前移到任何本地写入之前，并在其后加 checkpoint。
  3. 「fully proven」夹具按新合同补回执评论（原夹具依赖 actor 映射）。
  GREEN 25/25 [logs/e05-main-review-green.log](logs/e05-main-review-green.log)。
- 主会话全套：目标 7 文件 **75/75** [logs/e05-main-green2.log](logs/e05-main-green2.log)（审阅前 72/72 见 e05-main-green.log）；相邻回归 `tests/external-*.test.ts tests/service-connection-*.test.ts` **515/515** [logs/e05-adjacent-green.log](logs/e05-adjacent-green.log)。

## 3. 行为合同与覆盖矩阵

| 要求（spec §6/AB10） | 实现与用例 |
| --- | --- |
| 零默认轮询：启动/打开页面/聚焦/计时到期均不读 | 删除 `ExternalInbox`；host (a)、wiring「summary 报告 manual/零轮询」、`createHost` 编译期无 `externalInbox` |
| 一次点击有界、可取消 | Issue 1 次；评论 ≤5 页×100；分支 ≤5 页×100；历史行走沿 E12a `MAX_ACK_HISTORY_WALK=1000`；总请求硬上限 4000；报告含 `counts.requests`；单测「评论分页 5 页有界」；`request.signal` 透传 |
| 只经原 connector，不新建客户端 | 全部读取走 `dispatchHostRead`；单测断言只出现 5 个只读工具；写方法抛 `cloud_receiver_write_forbidden` |
| 前置核对零读取 | 非 v2/已取消/grant 版本不符/过期/未发布/绑定缺失或仓库不在范围/账户≠授权冻结账户/PR/Issue 正文 hash≠发布 bodyHash/作者≠publisher → 固定 reason；单测 item5×5、item10、host (d) |
| 可信状态与证明 | 复用 E12a `readCloudStateBase`＋`verifyStateProof`；receiver config 默认 null → `unproven/receiver-config-missing`；写者来自回执作者；单测 item4×6（verified/无回执 unproven/他人回执不 verified/不受信写者/状态缺失/形状非法） |
| 去重保存 | `(workId, commentId, requestHash)` 幂等＋`recordInboxEvent`（`cloud:<work>:<comment>:<seq>`，不带 deliveryId）；单测 item6 重复拉取零新增 |
| 失败/取消保旧快照与时间 | 只更新 `lastAttempt`；单测 item7、host (e) |
| 不重叠；迟到响应不覆盖 | 同步中 409；取消后新一轮接管；被接管轮次任何 await 后静默丢弃；单测 item8×3、host (c)(f) |
| 晚拉取不改判迟到 | `late` 直接复制云端（deliveries→false，history late-delivery→true），`pulledAt` 另记；单测 item9×2 |
| 账号/授权变化阻断 | 读前核对；epoch 变化→`binding_changed` 零部分写入；**任何本地写入前**再核 accountId/connectionId→`account_changed`；单测 item10×2 |
| UNKNOWN 只读核定 | 本轮 Issue/评论 sha256 构造 probe → 现有 `reconcile`；找不到保持 unknown；transport 恒抛；单测 item11、审阅反例（换号下不核定） |
| 拉取不调模型、不通知 | `onDeliveryPulled` 不接线；仅对本地已 `preserved && !late` 交付触发（E05 结构性为空）；单测 item12 |

## 4. 适用检查

- `npx tsc --noEmit`：PASS。`npm run check:agent-sessions`：PASS。`npm run build`：PASS，`Trial build: 0.1.0-mvp.4 f1c1f1c+local-changes`（[logs/e05-build.log](logs/e05-build.log)）。
- 全量 `npm test`：NOT_RUN（留 E10）。

## 5. 真实入口与缺口（如实）

- **生产入口**：`POST …/external-dispatch/works/:workId/pull` 已接真实 Host 路由与 `dispatchHostRead`；E09 之前无界面按钮，只能经 API 触发。
- NOT_RUN：真实 GitHub MCP `issue_read/get_comments/list_branches/get_commit/get_file_contents/get_workflow_run` 的实际输出形状（映射按官方 REST/MCP 语义，形状不符一律 `cloud_read_shape_invalid` 失败关闭，绝不猜）；真实限流/退避；维护者 receiver 配置（`externalCloudReceiverConfig` 默认 null → 产品里所有快照 `unproven`）。
- 已知限制：
  1. 写者身份依赖回执评论作者唯一；写者轮换（多个受信机器人）会使 proof 停在 `unproven`，需后续以 run 的 App 身份字段或维护者登记解决。
  2. 完整单父历史证明需沿 `MAX_ACK_HISTORY_WALK` 逐提交 `get_commit`，长历史下一次点击的请求数很大（有界但重）；真实成本 NOT_RUN，前缀缓存属后续优化。
  3. `readTree` 以固定 commit 下的 `get_file_contents` 读取状态文件条目（白名单无 tree 接口），只服务 E12a 证明链所需单条目。
  4. 云端交付仅投影进快照（文件清单/commit/sha256），本地 `deliveries` 不创建记录、不保全字节；`onDeliveryPulled` 不接线——均为 E06/E08 职责。
  5. 失败原因 `work_cancelled`/`grant_expired`/`budget_exceeded` 为本切片新增枚举（在 `CloudPullFailureReason` 内固定，不回显任意文本）。

## 6. 原始证据索引

- 日志（本目录 logs/，与 /tmp/oc155-v05/logs/ 同源同名；入库前扫描真实令牌模式 0 命中）：e05-unit-red/green、e05-scm-red/green、e05-pull-wiring-green、e05-host-green-attempt1/2、e05-main-green、e05-main-review-red/green、e05-main-green2、e05-adjacent-green、e05-build。
