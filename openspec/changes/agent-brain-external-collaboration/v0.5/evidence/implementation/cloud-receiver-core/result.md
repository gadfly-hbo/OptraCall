# E12a 云端接单器可信核心（纯协议/状态/CAS/证明）实施结果 · 2026-11-30

状态：**作者侧切片 GREEN，待独立复核与后续切片接线**。本切片只有隔离工程证据（内存模拟适配器），不构成 AB09/AB13/AB16/AB20 的最终通过；真实 GitHub Actions/REST/仓库保护/状态 ref 安装全部保持 NOT_RUN。

## 1. 范围与候选

- 任务：Issue #155 v0.5 E12a——云端接单器**纯协议/状态/CAS/证明核心**。依据冻结三件（`7cc59ea57d16848667d3f743d37c743dfb5650d1` 上 spec/tasks/ui-demo）§6.1/§6.2/§8/AB09/AB13/AB16、cloud-receiver-design-2026-11-30、protocol-and-ledger-design-2026-11-30、cloud-receiver-research。
- 起点 `d1ef368a5757fe14fee42b5fe27fdde17c3a1f12`；GREEN 提交 `c1920d6874f8a0a666135a2202c50637fcc9eebe`（分支 `work/qoder/issue-155-task-market-v05`，含此前未跟踪的 cloud-receiver-design-2026-11-30.md 一并入库）。
- 新增文件（全部在冻结 spec §12 允许范围内）：
  - `src/host/cloud-work-receiver/types.ts`：`optracall-cloud-work/v1` 状态对象、只读/写入适配器接口（readRef/readCommit/readTree/readBlob/createBlob/createTree/createCommit/updateRef/readIssue/readComments/createComment/readRun）、`CloudRefConflictError`、证明结果类型。
  - `src/host/cloud-work-receiver/state.ts`：纯裁定内核（无 IO）。register 初始化；claim/start/progress/renew/release/question/deliver/supplement/review/cancel；claimed（已领取待开工）与 running（start 后）分开；默认 30min lease、封顶 grant；deliver 在最终状态提交时原子核身份/revision/claim/epoch/lease/grant 与完整幂等内容，记录 acceptedAt（状态提交时刻）与 comment createdAt 并结束 claim；迟到交付隔离入 history；accepted/rejected(reviewed)/cancelled/expired 终止后续资格，迟到另存历史；supplement 同 Issue 新 revision，旧失败/claim/交付保留。
  - `src/host/cloud-work-receiver/cas.ts`：状态 ref `refs/heads/optracall-work-state`；每次先读 old tip（404 初始化 0 parent），单 parent 提交，PATCH force=false；422 冲突重读重算绝不 force；提交消息含 workId/seq/requestId；状态含 seq、acceptedAt、parentCommit、runId/eventId、workflowPath、reviewedCodeSha、writerId；`findCommitBySeq` 供丢 ACK 恢复定位原提交。
  - `src/host/cloud-work-receiver/receiver.ts`：运行身份核验（repository/workflowPath/reviewedCodeSha/受信写者，空受信集合=未就绪即拒绝）；初始授权只从冻结 Issue 正文 `parseOptraCallWorkV2Register` 读取且 `issue.user.id` 必须等于 publisherAccountId（assignee/关单/机器人名/正文自报 principal 均不授权）；扫描按稳定评论 ID 升序处理**全部**未处理合法评论；幂等复用 `externalWorkV2RequestHash`（覆盖可信账户/work/revision/claim/epoch/全部 facts/文件/来源/正文 hash），同键同内容回原回执、实质差异冲突且不回任何收据字段；edited/deleted 只留痕不授新 requestId/action；先持久后 ACK，ACK 丢失只核原提交与回执并补同一通知（`optracall-work/v2-ack` 确定性正文），不重新分配资格；显式 `rescanIssue` 补扫同一幂等处理、不 dispatch；`verifyStateProof` 核 repository/workflowPath/reviewedCodeSha/runId/eventId/writerId/状态 ref 单父历史关系/seq 连续/acceptedAt，证明缺失或保护撤销保持 pending 不标 ready。
- 测试：`tests/cloud-work-receiver-{protocol,idempotency,cas,ack-proof}.test.ts`（33 用例）＋内存模拟适配器夹具 `tests/cloud-work-receiver-helpers.ts`（非 .test.ts，不进全量 glob 之外的运行）。

## 2. TDD 证据

- 顺序：先建类型合同与**行为桩**（所有入口抛 `cloud_receiver_not_implemented`），再写测试取得真实 RED（非导入/夹具失败），再实现转 GREEN。
- RED：**33 tests / 0 pass / 33 fail**，全部失败原因为桩的 `cloud_receiver_not_implemented` 行为错误。日志 [logs/e12a-red.log](logs/e12a-red.log)。
- GREEN 第 1 次：31/33（2 个失败均为**测试期望值错误**：默认 lease 30min<grant 截止时应为 30min 后；rejected 的 claim 回执也被计入 accepted 计数。修正断言，未削弱任何被测行为）。日志 [logs/e12a-green-attempt1.log](logs/e12a-green-attempt1.log)。
- GREEN 第 2 次：**33/33 PASS**。日志 [logs/e12a-green.log](logs/e12a-green.log)。
- 命令：`node --test tests/cloud-work-receiver-protocol.test.ts tests/cloud-work-receiver-idempotency.test.ts tests/cloud-work-receiver-cas.test.ts tests/cloud-work-receiver-ack-proof.test.ts`

## 3. 覆盖矩阵（本切片）

| 要求 | 用例与结果 |
| --- | --- |
| register 身份：仅 issue.user.id∈publisherAccounts；assignee/关单/机器人名/自报 principal 不授权 | protocol 1–2 PASS（身份不符零写入） |
| 同账户/跨账户并发唯一 claim；同账户另一实例不能接管；claimed≠running | protocol 3、idempotency 5、cas 4（并发 CAS 恰一胜者）PASS |
| 旧事件/旧 revision/编辑/删除/重放不追溯替换已确认结果 | protocol 3/4/7/9、idempotency 6 PASS |
| 完整内容幂等：同键同内容回原回执；facts/文件/来源/正文/epoch/主体任一差异冲突且不泄漏 | idempotency 1/2/3/4/7 PASS |
| CAS：404 初始化 0 parent、单父历史、force 恒 false、422 重读重算不覆盖、seq 连续、tree 保留其他工单文件 | cas 1/2/3/4/5/6 PASS |
| 先持久后 ACK；提交成功丢 ACK 补同一通知不重新分配资格；评论成功响应丢失不双发 | cas 7、ack-proof 1/2 PASS |
| 补扫按稳定 comment ID 处理全部未处理评论、去重、不 dispatch | ack-proof 3 PASS |
| 按时接受（acceptedAt=状态提交时刻）与晚拉分离；迟到交付隔离 history | ack-proof 4 PASS |
| verifyProof：错误 workflow/写者/代码版本/合并历史/seq 断链 invalid；ref 缺失/自报 commit pending 不 ready；run/event 关系核对 | ack-proof 5/6/7 PASS |
| 离线零本地通信领取/开工/交付；模块静态边界（无本地 service/fs/网络/子进程依赖） | protocol 11 PASS |
| lease 默认 30min、renew 封顶 grant、到期不复活、release 结束占用可再领、epoch 递增 | protocol 4/5 PASS |

## 4. 适用检查

- `npm run check:agent-sessions`：PASS（[logs/e12a-green-adjacent.log](logs/e12a-green-adjacent.log)）。
- 相邻既有回归 `node --test tests/external-work-v2-{protocol,ledger}.test.ts tests/external-work-issue.test.ts tests/external-publish-v2-template.test.ts tests/external-publish.test.ts`：**35/35 PASS**（同日志）。既有产品文件零改动。
- `npm run build`（tsc --noEmit + frontend + stamp）：PASS，`Trial build: 0.1.0-mvp.4 c1920d6`（[logs/e12a-green-build.log](logs/e12a-green-build.log)）。
- 全量 `npm test`：NOT_RUN（按本轮任务指令不跑全量）。

## 5. 真实入口与缺口（如实）

- **无生产调用方**：本切片是纯核心模块，未接 GitHub Actions YAML、未实现真实 REST 适配器、未接本地手动拉取（CloudSnapshot/SyncOperation 属 E05）。当前唯一真实运行入口是隔离测试＋内存模拟适配器。
- NOT_RUN（保持，不标就绪）：真实仓库 Actions 权限/额度、状态 ref 实际创建与分支保护、受信写者真实登记、真实并发/丢 ACK 实测、workflow 静态验证与隔离运行（cloud-receiver-design §8 第 5 步）。
- 已知限制：
  1. conflict 回执（同 requestId 实质差异）即时发布 ACK，但不入 receipts，若该 ACK 丢失，事后恢复补投不覆盖 conflict 事件（留痕在 events，可审计）。
  2. 状态对象 events/receipts/history 数组暂无容量上限/归档，长期运行需在后续切片加界。
  3. review 控制只登记发布者请求并终止外部资格（phase=reviewed）；accepted/rejected 的专业语义仍由本地原 Agent 判断后经 supplement/新外派表达——v2 机器段（冻结协议）无 decision 字段，云端不解析自由文本。
  4. 交接指令将模块放在 `src/host/cloud-work-receiver/`，cloud-receiver-design §2 写的是 `scripts/cloud-work-receiver/`；按本轮任务指令执行，交主 Agent 确认是否需要同步设计文档措辞。
- UI：本切片无任何界面改动，冻结 Demo 阅读要求不适用（工程规范 §3：纯后端无界面影响）。

## 6. 原始证据索引

- 日志（本目录 logs/，与 /tmp/oc155-v05/logs/ 同源同名）：e12a-red.log、e12a-green-attempt1.log、e12a-green.log、e12a-green-adjacent.log、e12a-green-build.log。/tmp 副本为临时位置，本目录为持久副本。
- 候选：`c1920d6874f8a0a666135a2202c50637fcc9eebe`（基于 `d1ef368`）。实现备份 `/tmp/oc155-v05/e12a-impl-backup/`（临时，含 RED 用桩 stub-*.ts）。
