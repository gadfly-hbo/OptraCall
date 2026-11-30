# E08 手动拉取续接通知 · 自动/手动核验闸门 · providedContext 非用户事实 · 原工具核验与权威不串改 实施结果 · 2026-11-30

状态：**作者侧切片 GREEN，待独立复核**。本切片只有隔离工程证据（真实 `createHost`＋真实 ProjectAgent worker＋合成 Provider＋合成 GitHub MCP 上游，绝不访问真实公网/GitHub/真实模型），不构成 AB12/AB14/AB15/AB17/AB20 的最终通过；真实模型核验质量保持 **NOT_RUN**。E09 之前无界面按钮（"请原 Agent 核验此交付"只能经 `POST …/external-dispatch/resume-resume` API 触发）。**新发现一处 E06 遗留阻断缺陷（真实工具 schema 拒绝分块续读参数），文件在本切片允许路径之外，未修，见 §5.3。**

## 1. 范围与候选

- 任务：Issue #155 v0.5 E08（tasks.md 第 27 行）。依据冻结 spec §5 第 78 行、§7 第 135/149 行、AB12/AB14/AB15/AB17/AB20（第 192–199 行）、E05 `manual-pull/result.md` 与 E06/E07 `delivery-preservation/result.md` 的接缝与缺口清单。
- 起点 HEAD `6c8473d3bfc3ad8f0c306905c1e84f6bc7eb594d`（E06/E07 已提交）；本切片为工作树未提交改动（实现者是唯一写入者，不执行 commit，由主会话审阅后提交）。
- 实施方式：按工程规范由「SDD·TDD 实现者」子代理先写测试取真实 RED，再最小实现转 GREEN。
- 文件：
  - `src/host/external-resume.ts`：
    - `ResumeMode`（'auto'|'manual'）；`resumeDue(projectId, taskId, { mode })`；`notifyEvent`/`scanAll` 保持 auto。
    - `gate()` mode-aware：manual **只**跳过 `autoResumeAllowed` 与授权窗口；work 归属/停止/取消、late、preserved、grant 匹配、未 review、未暂停、taskAvailable（归档/配置缺失）、非 busy 全部保留。
    - 新增 stop-request 闸门：该 work 存在任何未撤回 stop request（台账无撤回状态，任何记录都代表用户已要求停止）→ auto 与 manual 一律 `pending:{reason:'stopped'}`；置于 `work_cancelled` 之前。直接 `store.cancelWork`（无 stop request）仍是 `work_cancelled`，旧语义保留。
    - `ExternalResumeIdentity` 加法字段 `cloud?: { stateCommit; seq; acceptedAt; repository; issueNumber }`；`parseExternalResumeIdentity` 严格校验（stateCommit 40 位十六进制、seq/issueNumber ≥1、acceptedAt ISO、repository 非空、未知键拒绝），旧 6 字段身份仍合法。
    - `cloudIdentity()`：从 `delivery.cloud` ＋锚点发布（succeeded `issue-create` 的 repositoryId/issueId）构造；任一事实缺失不猜测，身份退回旧形状。
    - `composeExternalResumeText(delivery, work, grant, cloud?)`：续接文本的 cloud 坐标携带 GitHub 锚点（repository/issueNumber）；仍绝不含 Host 私有路径。
    - **移除 busy 等待空闲的重试定时器**（`scheduleRetry`/`timers`/`schedule`/`retryDelayMs` 全部删除）：spec §7 L135「忙或暂停保留待处理；没有后台重新拉取来等待空闲」。busy/暂停交付保留待处理，等下一次显式触发（新拉取登记、手动核验、重启 scanAll、新 delivery commit）。
  - `src/host/server.ts`：
    - `ExternalCloudPull` 接线 `onDeliveryPulled`（仅 preserved && !late 交付触发，模块内既有筛选）：幂等 `recordInboxEvent({ eventKey: 'cloud-delivery:<workId>:<deliveryId>', … })`；**仅当**本轮新登记（非重复）**且** `grant.autoResumeAllowed === true` 才 `externalResume.notifyEvent`；钩子内异常吞掉——通知失败绝不影响已保全交付与已成功快照（拉取与模型运行分开），事实留台账等下一次触发。
    - `resume-resume` 路由 → `resumeDue(projectId, taskId, { mode: 'manual' })`（该路由即"请原 Agent 核验此交付"的手动单次核验产品入口）；自动路径不变。
    - coordinator 装配去掉 `schedule` 注入（选项已删）；`externalResumeTimers` 仍服务 staging 清扫与 kickoff 重试。
    - providedContext/source 指纹**无需改动**：turn 侧 `external: { kind:'external-delivery', ...externalContext }` 与指纹 `['optracall_request_external_dispatch_v1', identity, externalContext]` 已透传/包含完整身份，cloud 字段自动覆盖。
  - `src/host/external-cloud-pull.ts`：仅注释更新（钩子语义未变；`external-work-types.ts`/`external-work-store.ts` 未改——续接身份不持久化）。
  - `tests/external-resume.test.ts`：新增 7 个 E08 coordinator 用例＋1 个编译期守卫；harness 去掉 `schedule: () => () => {}` 注入（选项已删，见 §2 既有测试改动清单）。
  - `tests/external-resume-v2.test.ts`（新增）：4 个 Host 级用例——真实 `createHost`＋真实 ProjectAgent worker＋合成 Provider；(1)(2)(3) 走真实一键拉取路径（真实 `ServiceConnectionManager`＋合成 GitHub MCP 上游，fetch 映射本地回环）。

## 2. TDD 证据

- Coordinator RED：**16 用例中 7 fail**，全部为行为失败（非导入/环境错误）[logs/e08-coordinator-red.log](logs/e08-coordinator-red.log)：manual mode 被忽略（autoResume=false → `auto_resume_disabled` 而非派发）；expired grant 手动被 `grant_not_valid` 拒绝；manual+busy/paused 报 `auto_resume_disabled` 而非 `busy`/`paused`；stop request 报 `work_cancelled` 而非 `stopped`；busy 时 schedule spy 记录到 1 次重试排程（旧实现确实在排定时器）；身份缺 `cloud`；parse 拒绝合法 cloud。→ GREEN **17/17** [logs/e08-coordinator-green.log](logs/e08-coordinator-green.log)。
  - 用例合同更正（如实记录）：「busy 无重试定时器」在 RED 阶段用 `schedule` spy 直接证明旧实现排程了重试；GREEN 阶段选项被删除后，改为行为断言（空闲后无任何自发派发，只有显式 `resumeDue` 派发）＋编译期守卫（`@ts-expect-error` 拒绝 `schedule`/`retryDelayMs`，同 E05 `externalInbox` 守卫模式，由 `npx tsc --noEmit` 强制）。这是断言机制转换，不是削弱。
- Host RED：**4/4 fail**，全部为行为失败 [logs/e08-host-red.log](logs/e08-host-red.log)：(1)(2)(3) 拉取成功后收件事实为 0（`onDeliveryPulled` 未接线，0 !== 1）；(4) `resume-resume` 走 auto 模式 → `pending:[auto_resume_disabled]`、dispatched 0。→ GREEN **4/4** [logs/e08-host-green.log](logs/e08-host-green.log)。
  - 中间尝试如实保留：attempt1 **3/4** [logs/e08-host-green-attempt1.log](logs/e08-host-green-attempt1.log)——真实 worker 调 `external_delivery_read {deliveryId, bodyOffset}` 被 Pi 工具 schema 校验拒绝（provider 收到 "Validation…is not valid JSON"×3，run `request_failed` retryCount 3），**暴露 E06 遗留缺陷**（§5.3）；attempt2 **3/4** [logs/e08-host-green-attempt2.log](logs/e08-host-green-attempt2.log)——测试自身断言缺陷（对 `JSON.stringify(messages)` 断言未转义的 `"issueNumber":4242`），修正测试断言后 attempt3 4/4。
- 首轮 Host RED 中用例 (4) 曾有一个**夹具**错误（expired grant 在 seed 期即拒绝 `recordPublication` → `external_grant_not_valid`）：改为"播种时窗口有效、核验前真实到期（短窗口＋等待）"，产品行为未改；最终 RED 日志为修正夹具后的 4/4 行为失败。
- 主会话接手（实现者回报后审阅）：把 host(1) 的工具脚本恢复为完整分块路径（首块 → `bodyOffset` 续块 → `logicalPath` 文件块 → `review`），先取 **RED** [logs/e08-schema-red.log](logs/e08-schema-red.log)（续块调用被 schema 拒绝，run `request_failed`）；扩 `src/agent/project-session.ts` 的 `externalDeliveryReadParameters`（三个可选有界参数）与描述后，[logs/e08-schema-green-attempt2.log](logs/e08-schema-green-attempt2.log) 显示首块与 `bodyOffset` 续块已通过注册工具，仅 `logicalPath` 一步被 port 以 `external_agent_input_invalid` 拒绝——原因是**测试步骤写错文件名**（请求 `diff-table.csv`，而本轮拉取保全的是 `report.md`；port 对未知 logicalPath 的拒绝是正确行为），改正后 **GREEN** [logs/e08-schema-green-attempt3.log](logs/e08-schema-green-attempt3.log)。全套：目标 13 文件 **133/133** [logs/e08-main-green.log](logs/e08-main-green.log)；相邻 `external-*`/`service-connection-*`/`local-asset-mcp*`/会话与工具测试 **804 项 0 失败（795 通过，9 跳过）** [logs/e08-adjacent-green.log](logs/e08-adjacent-green.log)；tsc/check:agent-sessions/build PASS（[logs/e08-build.log](logs/e08-build.log)）。

## 3. 覆盖矩阵（按实现简报行为合同 1–8）

| 要求 | 实现与用例 |
| --- | --- |
| 1 拉取后通知原 owner；拉取与模型运行分开 | server `onDeliveryPulled` 接线；host(1)(2)(3)：pull HTTP 内 provider 请求数 0（autoResume=false／暂停／busy 三情形各自独立宿主）、零收据；等待 2–2.5 s 后连接器读取数（state.reads）不增、模型运行仍 0；host(3) 任务由 busy 转 idle 后 1.5 s 内**无自发运行**（无等待空闲定时器）；coordinator busy-no-timer＋编译期守卫 |
| 2 autoResumeAllowed=false | host(1)：拉取后收件事件 `cloud-delivery:<workId>:dl-1` 已登记、零模型运行；`resume-resume` → dispatched 1（真实 worker 完成核验）；再次点击 → skipped 1、provider 请求数不增（不双跑）；`grant.autoResumeAllowed` 仍 false。coordinator：manual 单次派发、重复 manual skipped、grant 不被翻转 |
| 3 手动模式闸门 | coordinator：manual 跳过 autoResume 与窗口（expired grant：auto `grant_not_valid`、manual 派发一次）；manual 保留 busy/paused/configuration_required/already_reviewed/late/not_preserved 各因果反例；暂停恢复后 manual 可核验。到期授权不复活外派动作：host(4) 核验运行中 `external_work_publish` → `external_grant_not_valid`、零新 publication。路由传 `mode:'manual'`；`notifyEvent`/`scanAll` 保持 auto |
| 4 停止 | coordinator：`dispatch.cancelWork`（记录 stop request，含 unsupported 状态）后 auto 与 manual 均 `pending:{reason:'stopped'}`、零收据；对照组直接 `store.cancelWork`（无 stop request）仍 `work_cancelled`。未发明新状态：任何未撤回 stop request 记录即拦截 |
| 5 暂停/归档/配置/重启 | coordinator：paused → pending，`resumeResume` 后 manual 派发；taskAvailable 原因原样透传（configuration_required；归档走同一 seam 返回 archived）；重启（同 dataRoot 新 store＋新协调器）：accepted 收据 skipped 不重跑、reserved＋native `completed` → settled 不换 requestId。host(2)：暂停期拉取零模型运行，`resume-resume` 后核验一次并 settled |
| 6 providedContext/指纹/非用户事实 | 身份加法 `cloud{stateCommit,seq,acceptedAt,repository,issueNumber}`；parse 严格（7 组非法 cloud 全拒、旧 6 字段身份与无 cloud 交付保持旧形状）；host(1)(4)：native 会话 `optracall.run` started 条目 `providedContext.external.cloud` 与交付云端坐标＋锚点逐字段一致、`userQuoteEligible===false`、`external.kind='external-delivery'`；模型可见文本无 `relativePath`/`external-delivery/`、含 GitHub 锚点；source 指纹（server ~2155 行）因包含 externalContext 自动覆盖 cloud，无需改动 |
| 7 真实 worker 读正文后核验并用原工具保存 | host(1) accepted：真实拉取保全 → 手动核验 → `external_delivery_read {deliveryId}` 工具结果含**真实正文首块**（8000 字符逐字相等、textChars、nextBodyOffset、文件清单 sha256、无 relativePath）→ `external_delivery_review` accepted，台账 `listReviews` decision/deliveryHash 准确，收据 settled。host(4) needs-supplement（revision 1→2、旧交付保留、无 GitHub 绑定时 append 如实 deferred、零新 publication）与 rejected（理由入台账）。权威不串改：strategy-goals/metric-assets/decision-cases* 逐字节 sha 快照、task（name/assignment/archivedAt/configuration）、project.goalOrigin、全部 grants、works（summary/criteria/status）前后 deepEqual |
| 8 不串改权威 | host(4)：核验运行中 publish → `external_grant_not_valid`，`listPublications` 无新 attempt（只剩原锚点）；works=2、grants=2 不新增；claimCount=0。host(1)：grant 记录前后一致、autoResumeAllowed 不被手动核验翻转 |

## 4. 适用检查

- `npx tsc --noEmit`：PASS（空输出）[logs/e08-tsc.log](logs/e08-tsc.log)。
- 简报指定 12 文件：**124/124 PASS** [logs/e08-targeted-green.log](logs/e08-targeted-green.log)。
- `node --test tests/external-*.test.ts`：**385/385 PASS** [logs/e08-external-all-green.log](logs/e08-external-all-green.log)。
- 相邻回归 `tests/service-connection-*.test.ts`：**175/175 PASS** [logs/e08-scm-green.log](logs/e08-scm-green.log)。
- `npm run check:agent-sessions`：PASS [logs/e08-check-agent-sessions.log](logs/e08-check-agent-sessions.log)。`npm run build`：PASS，`Trial build: 0.1.0-mvp.4 6c8473d+local-changes` [logs/e08-build.log](logs/e08-build.log)。
- 全量 `npm test`：NOT_RUN（留 E10）。

## 5. 真实入口与缺口（如实）

1. **生产入口**：pull 路由 → 保全 → `onDeliveryPulled` → 收件事实＋（仅 autoResume=true）`notifyEvent` 已接真实 Host 装配；`resume-resume` 路由是手动单次核验入口。真实模型 NOT_RUN——全部运行是合成 Provider，只证明接线、闸门与台账语义，不证明专业核验质量。E09 之前无界面按钮。
2. **有意行为变化**：移除 S4b/R-W2 时代 busy 的 30 s 单次空闲重试定时器（spec §7 L135）。busy/暂停交付保留待处理，等下一次显式触发。`src/host/external-mcp/README.md` 第 47 行"取消 external-resume 的全部 retry timer"措辞因此过时（该 README 不在本切片允许路径，未改，此处如实记录；timer registry 仍服务 staging 清扫与 kickoff 重试并由 host.close 取消）。
3. **新发现阻断缺陷（E06 遗留）——已由主会话在 E08 内修复**：`src/agent/project-session.ts` 的 `external_delivery_read` Pi 工具 schema 只放行 `deliveryId`（`additionalProperties:false`），真实 Agent 传 `bodyOffset`/`logicalPath`/`fileOffset` 的分块续读在到达 port 之前即被 SDK 校验拒绝（因果证据：[logs/e08-host-green-attempt1.log](logs/e08-host-green-attempt1.log)，工具结果为 "Validation…" 文本、run `request_failed`）。E06 的分块读取此前只经**直接调 port** 的测试证明，从未经真实工具链路——AB12「分段实际进入原 Agent 工具结果」对续块/文件块在真实工具路径不成立。实现者按规则未越权修改（文件在其允许路径之外）并如实上报；主会话审阅后按 TDD 修复（见 §2「主会话接手」）：schema 新增三个可选有界参数（`bodyOffset`/`fileOffset` ≥0 整数，`logicalPath` 1–300 字符，组合由 port 校验），工具描述同步说明分块读取。该文件属冻结 spec §12 的共享接缝，受影响公共消费者（external-*、service-connection-*、会话/工具测试共 804 项）已复跑 0 失败。
4. host(3) 的 busy 由门控合成 Provider 挂起真实轮次制造；"推进定时器零动作"的观察窗口为 2–3.5 s（in-process Host 无 mock timer 注入点），并以"零轮询构造＋无任何排程代码路径＋转 idle 后不自发运行"作为结构性佐证。归档情形未在 Host 级单测（taskAvailable seam 在 coordinator 级以原因透传覆盖）。
5. 重复拉取同一交付：收件事件按 eventKey 幂等，不再触发 notify；该交付的核验只能由手动入口/重启扫描接手（与"仅本轮新保全才通知"的合同一致）。

## 6. 原始证据索引

- 日志（本目录 logs/，与 /tmp/oc155-v05/logs/ 同源同名；入库前扫描真实令牌模式 ghp_/github_pat_/xox*/AKIA/PRIVATE KEY 均 0 命中）：e08-coordinator-red/green、e08-host-red、e08-host-green-attempt1/2/3、e08-host-green、e08-targeted-green、e08-external-all-green、e08-scm-green、e08-check-agent-sessions、e08-tsc、e08-build；主会话接手后追加：e08-schema-red、e08-schema-green-attempt2/attempt3、e08-main-green、e08-adjacent-green（build 日志以主会话复跑的 e08-build.log 为准）。
- 主会话额外改动文件：`src/agent/project-session.ts`（`externalDeliveryReadParameters` 三个可选分块参数＋工具描述）。
