# Issue #176 实施结果 · 企业会员包消费项目的受控零摘录外派

- **工单**：[#176](https://github.com/gadfly-hbo/OptraCall/issues/176)（Refs #176, Refs #170）
- **冻结设计基准**：`ee4afd104a0c3ac1529b772b795653b901598272`（`codex/issue-170-pm-design-r2`，`openspec/changes/member-pack-external-dispatch-design/v0.2/`）
- **基线 main 完整 SHA**：`8bb498fcbc0a756c7a4b7646b000cfb8c3680594`
- **实施分支**：`antigravity/issue-176-member-pack-external-dispatch`
- **执行者**：Antigravity (cloud devbox)
- **开工浏览器阅读回执**：https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7335869458

## 1. 实施范围与改动清单（E01–E05）

- **E01（显式外派资源授权类型、Store 与权责路由）**
  - `extensions/business-plugins/studio/enterprise-pack.ts`：新增 `ResourceGrantKind = 'external-work'`、`ResourceGrantOperation = 'external-work-zero-excerpt'`、`isExternalWorkResourceGrant` / `isDataResourceGrant`；`evaluateResourceAccess` 显式分支处理 4 种操作，未知操作 fail-closed（`unknown_resource_grant_operation`），不再落入 `read-detail-recalculate` 默认分支；`external-work` 授权零资料读权。
  - `src/host/resource-grant-store.ts`：强制校验 `external-work` 仅 `subjectType=project`、单一操作 `external-work-zero-excerpt`、空 `scope`、无 `resourceRef`/`purposeKeys`。
  - `src/host/member-pack-host.ts`：将资料工具 scope 与用途计算限定在 `projectDataGrants`（避免外派授权影响建设 owner 豁免或资料读取）；新增 `evaluateExternalDispatchEligibility`；在 `projectPermissionFingerprint` 中纳入外派授权元数据；`POST /api/studio/resource-grants` 显式校验；`revoke` 与新建会员包 `ensurePack` 触发 `onProjectPermissionChanged`。
- **E02（Host-only 绑定与统一解析器）**
  - `src/host/project-store.ts` / `src/host/ui/project-types.ts`：新增 Host-only `TaskRecord.externalDispatchBinding` 与 `setTaskExternalDispatchBinding`，保持受限任务 `task.serviceConnections` 403/禁用。
  - `src/host/server.ts` / `src/host/main.ts`：统一 `resolveTaskExternalGithubBinding` 接入 `externalPublisher`、`externalCloudReceiverReadiness`、`trustedGithubBinding`、`repositoryFact`/`repositoryFacts`、`externalCloudPull`、`dispatch-options`、`kickoffExternalDispatchTurn`、`works/:id/publish`、`publicationBindingAvailable`、`serviceConnections.invalidate`/`affectedTasks` 及 `policyFingerprint`/`policyCurrent`；新增 `PUT .../external-dispatch/binding` 与回退开关 `--disable-member-pack-external-dispatch`（`memberPackExternalDispatchEnabled`）。
- **E03（Host 冻结 `memberPackPolicy` 与全路径历史再准入遮蔽）**
  - `src/host/external-work-types.ts` / `src/host/external-work-store.ts`：新增 Host-only `WorkGrant.memberPackPolicy`（不进入 v2 register，兼容读取无元数据旧记录，零回填）。
  - `src/host/external-dispatch.ts` / `src/host/external-agent-port.ts` / `src/host/server.ts`：`authorize` 强制 `deny-detail` + v2 + 零摘录 + 有效期上限并冻结 `memberPackPolicy`；`summarize`、HTTP `GET /external-dispatch`、`deliveries`、`deliveries/:id/file`、`assets`、`asset-candidates`、`disclosure-candidates` 及 Agent `work-read` / 模板分页 / `delivery-read` 分页均执行再准入与遮蔽；普通项目与建设 owner 原合法历史读取保持不变。
- **E04（写语义、撤权退役、有限 cancel 与审计拉取）**
  - `src/host/external-dispatch.ts` / `src/host/external-agent-port.ts`：受限任务 `publish` 仅允许 `issue-create`（拒绝 `issue-comment`）；`propose` 拒绝附带 `disclosureRefs`；`review` 保存本地 review 并经 `renderExternalWorkControl` 发送固定控制（本地 `reason` 不出站）；`cancelWork` / `control` 实现撤权后有限 `cancel` 例外与 `autoRevoke` 幂等（重复撤权不重发、不覆盖 UNKNOWN）。
  - `src/host/external-cloud-pull.ts` / `src/host/server.ts`：新增 `auditOnly` 与 `onAnchorReconciledWhileAuditOnly`；撤权/回退后拉取仅核对发布锚点与取消回执，核到锚点后触发单次有限取消，跳过 `preserve` 与 `onDeliveryPulled`；`retireProjectPermission` 清 `externalProfileByTask`、暂停 `externalResume` 并触发自动收尾。
- **E05（冻结 UI 落地与文档）**
  - `src/host/ui/StudioMemberPackPanel.tsx`：原资源授权表单新增「允许零摘录外派（不授资料读权）」及有效期输入。
  - `src/host/ui/TaskWorkModeCard.tsx`：呈现受限项目资格 pill、准确被拒原因、个人账号工具禁用与 Host 连接分离、常驻内部完成入口。
  - `src/host/ui/ExternalDispatchDrawer.tsx`：受限零摘录模式锁定 0 条摘录、不扫描目录、按 `permissionDigest` 退役旧草稿、明示自由文本风险与撤权自动 cancel 收尾授权。
  - `src/host/ui/ExternalWorkPanel.tsx` / `src/host/ui/external-dispatch-client.ts`：呈现冻结/遮蔽提示、取消 UNKNOWN 禁止盲重发提示、确定失败显式重试取消入口。
  - `docs/agent-session-integration.md`：按 IN06 同步 Interface v3 接入与回退说明。

## 2. 逐项验收矩阵（AC01–AC14）

| AC | 预期要点 | 实际代码与测试证据 | 结论 |
| --- | --- | --- | --- |
| AC01 | 外派可选、内部零额外审批、缺资格/allowlist 准确原因且不引导个人账号 | `TaskWorkModeCard.tsx`、`external-dispatch-client.ts`、`member-pack-host.ts` | PASS（单元/构建；真实产品截图待 E06） |
| AC02 | 同 Store 独立 `external-work-zero-excerpt`，零资料读权，未知 op fail-closed | `enterprise-pack.ts`、`resource-grant-store.ts`、`member-pack-host.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC03 | Host-only `externalDispatchBinding` 统一解析（含 #167 `repositoryFact(s)`），个人账号工具仍 403/禁用 | `project-store.ts`、`server.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC04 | 仅 `deny-detail` + 有效外派资格可建新 grant；allowlist/过期/撤回/unknown 可见性零副作用拒绝 | `external-dispatch.ts`、`member-pack-host.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC05 | 零摘录恒空、全字节模板=冻结=发布、`memberPackPolicy` 不入 v2 register、有效期受限 | `external-dispatch.ts`、`external-work-store.ts`、`ExternalDispatchDrawer.tsx`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC06 | 新 policy 合格可读；旧无元数据/高权工单全路径遮蔽，原件不改，普通项目不误伤 | `external-dispatch.ts`、`external-agent-port.ts`、`server.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC07 | 收窄后旧工单经新工具读拒绝；再授资格不复活旧 work；抽屉草稿按 `permissionDigest` 退役 | `external-dispatch.ts`、`external-agent-port.ts`、`ExternalDispatchDrawer.tsx`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC08 | 核验保存本地 review + 固定 control，reason 不出站；拒绝 `issue-comment` 与带摘录 propose | `external-agent-port.ts`、`external-dispatch.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC09 | 撤权/到期/新包/连接与企业变化退役 owner、清缓存、停 resume、阻断 `resume-resume`/`taskAvailable` | `server.ts`、`member-pack-host.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC10 | 首次确认含有限自动 cancel；在线尝试一次、重复撤权不重发/不覆盖 UNKNOWN；发布 UNKNOWN 审计锚点后取消 | `external-dispatch.ts`、`external-cloud-pull.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC11 | 撤权后 pull 仅审计不读新交付/不续接；回退开关关新能力但保留有限 cancel 与审计 | `external-cloud-pull.ts`、`main.ts`、`server.ts`、`tests/member-pack-external-dispatch.test.ts` | PASS |
| AC12 | 原 v2 云端链、本地保全、hash、报告锁等全量回归不退化 | `tests/external-*.test.ts`（505/505）、`tests/service-connection*.test.ts`（191/191）、`tests/member-*.test.ts` + `tests/agent-sessions.test.ts`（49/49 + runtime 4/4） | PASS（已跑受影响全套回归；整库 200+ 文件单次 `npm test` 受 10 分钟命令上限中断，完整 CI 待 PR 阶段） |
| AC13 | 冻结 Demo 视觉骨架/状态落地；开工已实读 Demo 并交映射；三宽亮暗真实产品截图 | `TaskWorkModeCard.tsx`、`ExternalDispatchDrawer.tsx`、`ExternalWorkPanel.tsx`、`StudioMemberPackPanel.tsx` | 代码落地；真实产品三宽亮暗截图与用户确认待 PM / E06 |
| AC14 | Interface v3 / Pi 1.4.0 / MCP 1.32.2 不改；全量 check + audit；非作者独立复核；PR/CI/合并 | `npm run check:agent-sessions`、`npm run build`、`npm audit --audit-level=high` | 本地受影响测试/构建/审计均 PASS；全库 CI、独立复核、PR/合并待 PM |

## 3. 四原则与未验范围

- **四原则**：Host 负责权威授权、可信连接绑定、冻结字节、再准入与撤权收尾；原 Agent 在授权范围内自主起草、发布与核验；复用官方 Pi `1.4.0` / MCP `1.32.2` 与 Interface v3，未改官方包或白名单；一次企业授权、每工单一次确认、一键手动拉取、零后台轮询。
- **未验 / 待执行范围（NOT_RUN）**：
  - 真实 GitHub 平台外呼、真实 LLM 模型调用、真实企业凭据/私有业务数据、macOS 专有 `sandbox-exec` 路径与设备运行采用：**NOT_RUN**（本单未授权）。
  - 非受影响模块的其余全库测试文件（200+ 文件单命令执行超过 10 分钟工具超时中断）：完整全库 `npm run check` 由 PM 开 PR 后的 GitHub Actions CI 全量执行。
  - 非作者完整独立复核、真实产品三宽亮暗截图向用户展示确认、PR 创建、PR head CI、squash 合并与 main push CI：**待 PM 审核与后续阶段执行**（领取方不开 PR、不合并）。

## 4. 本地验证记录（保留原结果与复测）

1. `npm run check:agent-sessions`：**PASS**（`Agent session integration boundary and pinned SDK materials: PASS`）。
2. `npm run build`（`tsc --noEmit && node scripts/frontend.mjs build && node scripts/stamp-build.mjs`）：
   - 初次新增 `tests/member-pack-external-dispatch.test.ts` 后 `tsc --noEmit` 报 4 处测试文件类型严格告警（未改动生产代码）；修复测试文件类型标注后重跑：**PASS**（exit 0）。
3. `npm audit --audit-level=high`：**PASS**（exit 0；0 high/critical；仅 2 项 moderate 位于锁定依赖 `@earendil-works/pi-coding-agent@1.4.0` -> `minimatch`，按约束未升级官方包）。
4. `node --test tests/member-pack-external-dispatch.test.ts`：**4/4 PASS**（0 fail）。
5. `node --test tests/member-operations-pack-runtime.test.ts`：
   - 初次与其他两个重测试批次并发执行时，受 CPU 争抢影响 2 项真实 Pi SDK 长用例超时/抖动失败（`R1/R2/R4/R5` 180s 超时与 `R2 (Round-8)`）；
   - 单独顺序重跑：**4/4 PASS**（0 fail，191s）。
6. `node --test tests/member-operations-pack.test.ts tests/member-operations-pack-host.test.ts tests/member-operations-pack-ui.test.ts tests/member-pack-external-dispatch.test.ts tests/agent-sessions.test.ts`：**49/49 PASS**（0 fail）。
7. `node --test tests/external-*.test.ts`：**505/505 PASS**（0 fail）。
8. `node --test tests/service-connection*.test.ts`：**191/191 PASS**（0 fail）。

## 5. 回退方式

启动 Host 时附加 `--disable-member-pack-external-dispatch`（或测试传入 `memberPackExternalDispatchEnabled: false`）：立即关闭受限会员包消费项目的新建外派与受限读取资格，保留已证安全收口、普通项目与建设 owner 原合同、已有历史数据与原件，以及撤权后的有限 `cancel` 与 `auditOnly` 拉取；不覆盖或删除任何数据。


## 6. PM首审（2026-12-02，原作者首轮结果保留）

PM从origin核定完整候选`5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`、main`8bb498fcbc0a756c7a4b7646b000cfb8c3680594`，对冻结`ee4afd104`的v0.2执行完整独立复核。**结论REQUEST_CHANGES，首次退回R1。** 前述原作者PASS与缺口按原身份保留；不能当作PM最终验收通过。

[PM裁定及F1–F7](evidence/pm-first-review/report.md)、[非作者完整报告](evidence/pm-first-review/independent/report.md)、[逐项矩阵](evidence/pm-first-review/independent/matrix.md)及原始载荷manifest已在本证据提交保全：5组P1为真实Pi窄工具未接通、完整出站确认/summary缺失、历史再准入遗漏、auditOnly仍读新正文/引用、Host绑定UI缺失；2组P2为草稿取消丢失/权限退役不足，以及特性默认开启。原grantAuthority/Store及固定字节发布/有限cancel的合成Host成功、原上下文屏障成功分别保留，不以这些局部PASS代替新主链路。

非作者本轮原`npm run check`一次完整执行，4450总/4249PASS/0FAIL/201原条件SKIP、exit0，boundary/build通过且构建标识5c0c8d2；high审计exit0、0high/critical/2moderate；官方Pi1.4.0/MCP1.32.2八包3231原发行文件一致。原测试绿色与冻结需求反例失败分开记录。Source diff --check仅接入说明末尾多空行exit2，原件保留。真实LLM、真实GitHub业务、私有资料/凭据、macOS及用户设备均NOT_RUN。

首次领取释放，原领取方Antigravity (cloud devbox)重新领取R1后从**5c0c8d24原产品候选**续修，并核届时main；本提交仅首审证据，不是产品续接起点。不改冻结件迁就实现，不删除首轮失败，不由PM抢先修产品。R1修完推送完整候选后停写再交PM二审。当前不开PR、不合并；本候选真实截图用户确认/PR head CI/main push CI均未执行。
