# E06/E07 云端交付本地保全 · 原 Agent 真实正文 · 完整内容幂等与终止 实施结果 · 2026-11-30

状态：**作者侧切片 GREEN，待独立复核**。本切片只有隔离工程证据（单元假 read＋真实 `createHost`/`ServiceConnectionManager`＋合成 GitHub MCP 上游），不构成 AB11/AB12/AB13/AB16/AB17/AB20 的最终通过；真实 GitHub 文件内容形状、二进制内容交付、续接通知（E08）全部保持 **NOT_RUN / 未接线**。UI 改动属 E09，本切片零界面改动。

## 1. 范围与候选

- 任务：Issue #155 v0.5 E06（tasks.md 第 25 行）＋E07（第 26 行）。依据冻结 spec §6 第 113–151 行、AB11/AB12/AB13/AB16/AB17、E05/E12a/E12b result.md。
- 起点 `0e058d9a5d11cfda73aa67b456ee8b71ea0c6e35`（E05）；GREEN 代码提交 **`087e4606bf82caa88b6ed108ceff0fbc6ff817c3`**（分支 `work/qoder/issue-155-task-market-v05`）。
- 实施方式：按工程规范由「SDD·TDD 实现者」子代理（任务工作树唯一写入者）先写测试取 RED 并实现；子代理达 150 轮上限截断（Host 测试文件已写完但未跑通，E07 仅有 RED 日志），主会话接手：修 Host 夹具、**审出并修正两处产品缺陷**（§2 RED 2）、复跑全部检查、提交。
- 文件：
  - 新增 `src/host/external-cloud-preserve.ts`：`ExternalCloudPreserve.preserve(input)`（见 §3 第 1–6、10–11 条）；`cloudDeliveryRelativePath`。
  - `src/host/external-cloud-pull.ts`：可选 `preserve` 依赖，仅在快照 `finish` 成功后调用；保全报告随响应返回并经 `recordCloudPullPreserve` 持久化（仅仍是活动轮次）；`view()` 返回 `preserve`。
  - `src/host/external-work-types.ts`/`external-work-store.ts`（schema 2 加法）：`ExternalDeliveryRef.body?`、`.cloud?`、`.pulledAt?`；`CloudPreserveReport(Entry)`；`CloudPullRecord.preserve?`；`recordDelivery` 新增云端路径 `#recordCloudDelivery`（不要求本地 active claim、不复核当前 grant/lease、`createdAt`=云端 acceptedAt、`late` 复制云端），接受可选 `deliveryId`（云端身份锚，重复即冲突），同 idempotencyKey 全内容幂等、任一差异 `external_delivery_conflict` 且错误不携带原行字段；`recordCloudPullPreserve`；`revokeActiveClaimsForCloudEnd`；`findDeliveryByIdempotencyKey`。
  - `src/host/external-agent-port.ts`：`delivery-read` 新增正文分块（`bodyOffset`）与保全文件文本分块（`logicalPath`+`fileOffset`；二进制只回 hash/bytes）；`readPreservedFile` Host-only 接缝（入参 relativePath，Host 闭合 dataRoot 防穿越）。
  - `src/host/external-resume.ts`：`composeExternalResumeText` 取代原内联文本：删除 `storage.relativePath`，加云端坐标、`bodyChars`、`readVia:'delivery-read bodyOffset/fileOffset'`。
  - `src/host/external-dispatch.ts`：发布前若本地已拉取快照 `phase ∈ TERMINAL_CLOUD_WORK_PHASES` → `external_work_terminated`（409）；无快照不臆断。
  - `src/host/server.ts`：装配 `ExternalCloudPreserve`（`dataRoot/external-delivery`）、`readPreservedFile`、pull 路由 `preserve` 接线；摘要 `cloudPull.preserve`。

## 2. TDD 证据

- 子代理 单元 RED：**16/16 fail**，全部为行为桩 `cloud_preserve_not_implemented`（非导入错误）[logs/e06-unit-red.log](logs/e06-unit-red.log) → GREEN 16/16 [logs/e06-unit-green.log](logs/e06-unit-green.log)。
- 子代理 读取 RED：6 项中 **5 fail**（续接文本含私有路径、`delivery-read` 无正文）[logs/e06-read-red.log](logs/e06-read-red.log) → GREEN（含相邻 agent-port/resume 共 29/29）[logs/e06-read-green.log](logs/e06-read-green.log)。
- 子代理 E07 RED：15 项中 1 fail（终止 work 的发布仍走到 `external_publication_disclosure_conflict` 而非 `external_work_terminated`）[logs/e07-red.log](logs/e07-red.log)；未单独留 GREEN 日志，E07 用例包含在下方主会话全套 GREEN 中（如实记录）。
- 主会话接手时 Host 测试 110/113 [logs/e06-main-inspect1.log](logs/e06-main-inspect1.log)：三项均为拉取在第 9 个请求后 `connector_failed`。根因是**夹具不真实**：把交付放在 `seq 0`，而 seq 0 是 register 提交、交付不可能在 0，台账解析器 `externalRevision` 拒绝 `seq 0` 属正确失败关闭。改为两提交链（register seq 0 ← deliver seq 1）后 2/3 [logs/e06-host-green-attempt1.log](logs/e06-host-green-attempt1.log)。
- 主会话审阅 RED（因果反例）[logs/e06-main-review-red.log](logs/e06-main-review-red.log) **2 fail**：
  1. **交付身份二套 id**：`#recordCloudDelivery` 仍生成 UUID，磁盘目录却用云端 `deliveryId`，台账与磁盘/ACK/`delivery-read`/续接引用不一致。子代理的迟到交付测试甚至把"本地另生成 id"写成断言。修复：`recordDelivery` 接受可选 `deliveryId`，保全模块传云端 `deliveryId`；同一 `deliveryId` 在另一 idempotencyKey 下再落一行 → `external_delivery_conflict`。该测试断言按新合同改为"迟到历史同样沿用云端 id"（这是**改正错误的测试合同**，不是削弱断言）。
  2. **保全报告未持久化**：只随 HTTP 响应返回，页面刷新后"未保全/失败"不可见（spec §6.4 要求本地另记未保全/失败）。修复：`CloudPullRecord.preserve?`＋`recordCloudPullPreserve`，新快照落账时清空旧报告；GET 视图与摘要均带 `preserve`。
  GREEN 45/46（剩 1 项即上述被改正的旧断言）[logs/e06-main-review-green.log](logs/e06-main-review-green.log) → 改断言后全套 **115/115** [logs/e06-main-green3.log](logs/e06-main-green3.log)（中间 114/115 为 E05 接线测试严格 deepEqual 需加 `preserve:null`，见 e06-main-green2.log）。
- 相邻回归 `tests/external-*.test.ts tests/service-connection-*.test.ts` **548/548** [logs/e06-adjacent-green.log](logs/e06-adjacent-green.log)。

## 3. 覆盖矩阵（按简报编号）

| 要求 | 实现与用例 |
| --- | --- |
| 1 拉取后同一次点击内保全、状态分离 | preserve 仅在快照成功后调用；保全异常不影响快照（host (b)：快照 succeeded、交付 failed） |
| 2 仅 verified 快照保全 | unproven/invalid → `skipped:'unproven'` 零读零写（unit ×2、host (c)） |
| 3 评论正文核验 | 按 inputCommentId 定位→解析→requestHash/commentTextSha256 必须等于云端记录；缺失/被编辑 → `unknown`（unit ×2） |
| 4 固定提交文件字节 | 经 read seam `get_file_contents(path, ref=commit)`；size/sha256 校验；错 hash/缺件/超限 → `failed` 且清理半成品（unit ×3、host (b)）；空清单含 URL → `link-only`，无 URL → `failed:missing_pieces`（unit ×2） |
| 5 成功落账 | `preserved`＋storage(logicalPath/relativePath/sha256/bytes/mediaType)＋body(真实正文)＋cloud 坐标＋`createdAt`=acceptedAt＋`pulledAt`；**deliveryId=云端 id**（unit、host (a)） |
| 6 原 Agent 真实正文/分段 | `delivery-read` bodyOffset/fileOffset 分块，二进制只回 hash；响应与续接文本静态断言不含 `relativePath`/`dataRoot`/`external-delivery/`（read 测试、host (a)） |
| 7 续接文本去私有路径 | `composeExternalResumeText`（read 测试） |
| 8 完整内容幂等 | 同键同内容复用、不重写磁盘；同键异内容冲突且错误无字段；同 deliveryId 异键冲突（unit ×2＋审阅反例） |
| 9 跨主体隔离 | 另一 Task 用同 deliveryId → `external_delivery_not_found`（read 测试） |
| 10 晚拉取只核当前读权与字节 | 云端按时本地 5h 后 → `late:false`、`pulledAt` 另记；云端 late → `late:true` 仍保全为历史（unit ×2） |
| 11 终止旧 claim/遗留资格 | 终局 phase 或 claim 非 active → 本地 active claim `revoked(cloud_claim_ended)`（unit ×2）；终局后新发布 `external_work_terminated`（dispatch-v2）；迟到/UNKNOWN 历史不删除 |

## 4. 适用检查

- `npx tsc --noEmit`：PASS。`npm run check:agent-sessions`：PASS。`npm run build`：PASS，`Trial build: 0.1.0-mvp.4 0e058d9+local-changes`（[logs/e06-build.log](logs/e06-build.log)）。
- 全量 `npm test`：NOT_RUN（留 E10）。

## 5. 真实入口与缺口（如实）

- **生产入口**：pull 路由已接真实保全；`delivery-read` 已能读真实正文/文件块；`readPreservedFile` 由 Host 闭合 `dataRoot/external-delivery`。E09 之前无界面按钮。
- NOT_RUN：真实 GitHub `get_file_contents` 对文本/二进制/base64 的实际形状；大文件（接近 20 MiB）与 50 MiB 总量的真实耗时/限流；真实分支保护下的固定提交可用性。
- 已知限制：
  1. 保全报告只持久化最近一次成功快照的結果；再次拉取成功会清空旧报告后重算（交付台账本身按 deliveryId 幂等，不重复写盘）。
  2. failed/unknown 的保全不写交付台账（台账只记真实 preserved/link-only 事实），失败事实只在 `cloudPull.preserve` 与响应里。
  3. 二进制文件只给 `{binary:true, bytes, sha256}`，原 Agent 读不到二进制内容（本期按文本交付设计）。
  4. `external_work_terminated` 只依据本地已拉取快照的 phase；尚未拉取时不臆断终止（下一次拉取后生效）。
  5. `onDeliveryPulled`/续接通知仍未接线（E08）；`delivery-read` 对已过期 grant 的 work 仍可读历史（读权由 owner 绑定保证）。

## 6. 原始证据索引

- 日志（本目录 logs/，与 /tmp/oc155-v05/logs/ 同源同名；入库前扫描真实令牌模式 0 命中）：e06-unit-red/green、e06-read-red/green、e07-red、e06-main-inspect1、e06-host-green-attempt1、e06-main-review-red/green、e06-main-green2、e06-main-green3、e06-adjacent-green、e06-build。
