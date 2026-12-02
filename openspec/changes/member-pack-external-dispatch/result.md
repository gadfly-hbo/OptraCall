# Issue #176 实施结果 · 企业会员包消费项目的受控零摘录外派

> **最终交付记录。** 第1–7节及已封存报告中的待执行项为当时快照；本次最终工程状态见第8节和Issue最终回执，原FAIL/UNKNOWN/NOT_RUN及原复核结论不追改。

> **历史记录说明。** 第 1–6 节为领取方原候选与 R1 自述，保留原结论及首审记录；R1 二审仍发现问题，由 PM 接手修正。当前产品候选、完整独立矩阵、原始失败和 CI 身份以第 7 节及 [PM 二审记录](evidence/pm-second-review/report.md) 为准，不能将历史 PASS 自动用于新候选。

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

## 4. 历史候选与 R1 返工记录（保留原候选 `5c0c8d2` 与 PM 首审结论）

- **原候选 `5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`（PM 首审 REQUEST_CHANGES，[#issuecomment-7337860296](https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7337860296)）**：
  - PM 独立运行完整 `npm run check` 为 4450 总 / 4249 PASS / 0 FAIL / 201 条件 SKIP，构建与 high 审计通过，但独立复核发现 5 项 P1（F1–F5）与 2 项 P2（F6–F7）；同时指出原回执所写 `tests/member-operations-pack.test.ts` 文件名有误（仓库实际为 `tests/member-operations-pack-store.test.ts`，原命令 `node --test` 未匹配该不存在路径，特此更正并保留原记录）。
- **R1 返工逐项关闭（续接自 `5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`，基线 main 仍为 `8bb498fcbc0a756c7a4b7646b000cfb8c3680594`）**：
  - **F1（P1）**：`src/agent/project-runtime.ts` 新增显式 `memberPackExternalWorkAllowed?: boolean` 并在 `externalWorkEnabled` 放行 Host 显式授权的窄 port，同时保持未显式授权的受限 Runtime 仍 fail-closed 且 `serviceConnectionsEnabled` 保持禁用；`src/host/server.ts` 仅在受限任务启用且具备有效资格时传入 `memberPackExternalWorkAllowed: true`。已补真实 Pi `ProjectAgent` 测试验证 5 个工具注册与个人连接禁用。
  - **F2（P1）**：`ExternalDispatchDrawer.tsx` 新增独立工单标题/摘要输入（`id="ed-summary"`，不以 `scope` 覆盖 `summary`）；Host 新增只读 `POST .../external-dispatch/preview-outbound`（`ExternalDispatch.previewOutbound`）调用同一 `renderExternalWorkIssue` 返回完整出站标题、正文、UTF-8 字节数与 SHA-256；受限零摘录确认强制展示并回传 `confirmedOutbound`，`ExternalDispatch.authorize` 在落账前逐字节复算 SHA-256 核对，任何不一致以 `external_outbound_preview_mismatch`（409）零副作用拒绝。
  - **F3（P1）**：`src/host/server.ts` 新增 `maskCloudPullView`，在 `GET /external-dispatch`、`GET /external-dispatch/works/:id/pull`、`GET /external-dispatch/deliveries` 与 `assets` 中于 `contentMasked=true` 时彻底清空 `deliveryPreservation`/`files`/`cloudPull.lastSuccess.deliveries`/`preserve` 并在异步 I/O 后再次核对可读性；`ExternalDispatch.summarize()` 在全部异步 I/O 末端重核 `memberPackPolicy` 封堵并发撤权窗口；`ProjectStore` 新增递增 `externalDispatchBindingRevision`，`evaluateMemberPackDispatchPolicy` 计算 `bindingSelectionDigest` 并冻结入 `WorkGrant.memberPackPolicy` 及 `policyFingerprint`，任何绑定选择变更立即退役旧工单可读性。
  - **F4（P1）**：`src/host/external-cloud-pull.ts` 将 `auditOnly` 前置至读取评论与投影交付之前；`auditOnly` 模式下无 `unknown` 取消发布时零 `get_comments` 调用，绝不调用 `projectDeliveries` / `#saveCloudEvents` / `#preserve` / `#onDeliveryPulled`，快照与持久台账恒为 `deliveries: []`（仅保留原锚点核对、有限 `cancel` 触发与取消回执审计），并在并发撤权窗口再次复核。
  - **F5（P1）**：`GET .../dispatch-options` 为受限任务返回已核验的 `availableGithubConnections`（仅安全元信息，零凭据）；`ExternalDispatchDrawer.tsx` 提供抽屉内 Host 外派连接绑定/切换/解绑控件调用 `PUT .../external-dispatch/binding`（不手填 ID/凭据、不引导启用被禁的个人账号工具）；`memberPackPolicyReasonText` 与 `TaskWorkModeCard.tsx` 准确区分「已获外派资格 · 待绑定 Host 连接」（amber）与「资格齐备（零摘录外派）」（green）。
  - **F6（P2）**：`ExternalDispatchDrawer.tsx` 仅在切换 `(projectId, taskId)` 时重置草稿，同纪元取消重开保留草稿；当 `permissionDigest` 或 `bindingSelectionDigest` 变更时，显示退役保全提示 `ed-draft-retired-notice`、清空活跃表单且绝不自动重载旧 `proposal`。
  - **F7（P2）**：`src/host/server.ts` 将 `memberPackExternalDispatchEnabled` 默认改为 `false`（`=== true` 才启用）；`src/host/main.ts` 新增 `--enable-member-pack-external-dispatch` 显式启用开关并保留 `--disable-member-pack-external-dispatch` 显式关闭/回退；真实 Host 三对照测试（`omitted=false / false=false / true=true`）已通过。

## 5. R1 本地验证记录

1. `npm run check:agent-sessions`：**PASS**。
2. `npm run build`（`tsc --noEmit && node scripts/frontend.mjs build && node scripts/stamp-build.mjs`）：**PASS**。
3. `npm audit --audit-level=high`：**PASS**（0 high/critical；仅锁定 Pi `1.4.0` 依赖内 2 项 moderate）。
4. `node --test tests/member-pack-external-dispatch.test.ts`：**8/8 PASS**（覆盖原 AC02–AC11 与 R1 F1/F2/F3/F4/F5/F7 因果反例及正向闭环）。
5. `node --test tests/external-agent-port-host.test.ts tests/external-dispatch-facts-ui.test.ts tests/external-dispatch-ui.test.ts tests/external-dispatch-v2-ui.test.ts`：**59/59 PASS**。
6. `node --test tests/member-operations-pack-store.test.ts tests/member-operations-pack-host.test.ts tests/member-operations-pack-ui.test.ts tests/agent-sessions.test.ts`：**56/56 PASS**（0 fail）。

## 6. 启用与回退方式

- **默认状态（默认关闭）**：省略参数或未启用时，受限会员包消费项目不能新建零摘录外派（`member_pack_external_dispatch_disabled`），但保留普通项目与建设 owner 原合同，以及已有工单的有限 `cancel` 与 `auditOnly` 审计拉取。
- **显式启用**：启动 Host 时附加 `--enable-member-pack-external-dispatch`（或配置 `memberPackExternalDispatchEnabled: true`）。
- **显式回退**：去掉启用参数或附加 `--disable-member-pack-external-dispatch`（`memberPackExternalDispatchEnabled: false`），不覆盖或删除任何数据。


## 7. PM 二审接手与最终候选

- **身份与续接**：R1 `1d8ef0ddda33102fdca8c1bf57c73c80d0e36293` 经完整非作者二审仍为 REQUEST_CHANGES。按工程规范共享流程第 5 项，由 PM Codex 接手，不第三次退回；[写入归属](https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7339277161)、[UI 开工实际阅读](https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7339402321)。原作者 Antigravity 已停写，旧候选与原证据不改。
- **固定基准**：已确认设计 `ee4afd104a0c3ac1529b772b795653b901598272` v0.2 四件零改动；最新核实 main `8bb498fcbc0a756c7a4b7646b000cfb8c3680594`。实际产品源 `a26e44dd51f96e6dec1552a2e1935250218e1c9a`，后续仅证据及人读接入文档更新须经独立核定无运行影响。
- **修正**：UNKNOWN cancel 时的撤权审计新正文/文件名泄漏；保全等待 Store 锁、原子提交和最后异步权限检查中的撤权/取消竞态；受限授权必带完整字节及权限/绑定纪元确认；summary 原字节、实际 Transport title；同纪元取消保稿、新纪元退役不回显、390 抽屉不溢出；精确 verified cancel 回执只结算对应执行槽、不改 publication UNKNOWN 或额度；重绑/全局连接失效后原派生上下文退休、旧提案不回填；Host 自动通知不再冒充真实用户原话。原件、原 Runtime/Store/观察流及个人连接禁用保持。
- **完整证据**：[PM 报告](evidence/pm-second-review/report.md)、[独立 AC01–AC14/E01–E06/Demo/四原则矩阵](evidence/pm-second-review/final-independent/matrix.md)、[最终实际产品原图](evidence/pm-second-review/final-independent/user-gallery.md)；合成真实 Pi/MCP 链不等同真实模型或平台验收。
- **检查身份**：最终源码 A26 的既有 Check [workflow_dispatch 46855974854](https://github.com/gadfly-hbo/OptraCall/actions/runs/46855974854) 为全量档，标准锁文件安装、`npm run check` 与 high 审计；实际为 **4473 总 / 4271 PASS / 0 FAIL / 202 SKIP**，typecheck/构建/stamp 与 high 审计成功（0 high/critical、2 moderate）。它不替代后续实际 PR head 与 main push 各自 CI。
- **原失败保留**：A6 旧整库中断与 6 秒 IR 观察窗 FAIL、D424 4470 总 / 4268 PASS / 1 FAIL / 201 SKIP 的原 Test Host 10 秒启动超时，以及各独立反例原 FAIL 均在归档；同源码 DA08 单项 PASS 只作限定诊断，不回写完整通过。详细差异、源身份及夹具失败判别见报告与原日志。
- **视觉差异**：任务卡片沿原 main 以“在 OptraCall 内完成”为主按钮、外派入口为次按钮；Demo 的主次相反。功能与抽屉确认按钮正常，独立核为非功能/安全阻断，但 AC13 视觉项保留待用户接受，不声称完全一致。
- **后续门禁**：最终候选真实截图已展示，用户对截图及该主次差异的明确确认仍待取得；未开 PR、未合并，Issue 保持 Open。用户确认后再执行实际 PR head 全量 Check、获授权 squash 及 main push 全量 Check。真实 GitHub/LLM/企业资料、Mac 与设备部署为 NOT_RUN，无设备更新。
- **默认与回退**：沿第 6 节默认 OFF/显式 enable/disable；关闭新外派保留有限 cancel/审计、普通合同和所有原件，不覆盖数据。


## 8. 最终工程交付（2026-12-02）

- 用户确认最终实际产品截图及按钮主次差异，并授权PR/CI/合并：[7342743579](https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7342743579)。差异按用户明确接受记录，保留原AC13 PARTIAL，不写成完全视觉一致。
- [PR #180](https://github.com/gadfly-hbo/OptraCall/pull/180)已squash，产品main为 `9cb05ba732b55413fbdb3fff095860de95cb93d0`，tree与确认候选 `b5e622603081b9da1598ecadbce35d5e69695ad5` 完全相同。本地main已安全快进，GitHub实际合并文件已读回。
- [实际PR head Check](https://github.com/gadfly-hbo/OptraCall/actions/runs/46863084839)与[实际main push Check](https://github.com/gadfly-hbo/OptraCall/actions/runs/46868171192)均full档：4473总/4271PASS/0FAIL/202条件SKIP，typecheck/build/stamp和high审计通过（0high/critical、2moderate）。手动预检不替代两类CI，原失败不覆盖。
- [最终交付记录及原CI载荷](evidence/pm-delivery/report.md)与[清单](evidence/pm-delivery/manifest.json)仅追加人读结果及证据，无产品/测试/依赖/构建/配置/冻结输入变化；已合并源码身份仍为9cb。Issue实际关闭以[最终工程回执](https://github.com/gadfly-hbo/OptraCall/issues/176)为准。
- 四原则和官方Pi1.4.0/MCP1.32.2原件约束复核已完成；默认OFF/enable/disable与第6节一致。真实GitHub业务/模型/私有资料/Mac与设备采用未验，设备/运行服务未更新。
