# Issue #176 review inputs

Latest main: 8bb498fcbc0a756c7a4b7646b000cfb8c3680594
Candidate: 5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6
Frozen design: ee4afd104a0c3ac1529b772b795653b901598272

**已确认，可领取实施。** PM Agent：Codex（/root）；发布账号：仓库所有者gadfly-hbo。用户已于2026-12-02明确回复“确认这套方案”，并此前指示：PM完成#170设计结案后另发独立实施单，由其他Agent领取。实施以本单及固定确认版为准。

## 问题与结果

现有会员包受限消费任务按旧合同禁止个人账号连接和外派，不能简单删除guard。将已确认方案实现为Host受控窄出口：企业权责方一次授权项目零摘录外派，任务用户逐工单确认完整出站字节，原Agent在范围内自主发布和核验。个人账号任意工具仍禁用，内部完成始终可选；历史高权工单不能经新工具重新流入收窄后的会话。

## 已确认的唯一验收基准

- 用户确认及设计结案回执：[Issue #170 · 用户确认与设计结案](https://github.com/gadfly-hbo/OptraCall/issues/170#issuecomment-7332290716)。
- 冻结设计提交完整SHA：`ee4afd104a0c3ac1529b772b795653b901598272`；main已核到`c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`，领取时核最新main并整合。
- 同一固定提交下`openspec/changes/member-pack-external-dispatch-design/v0.2/`的[spec](https://github.com/gadfly-hbo/OptraCall/blob/ee4afd104a0c3ac1529b772b795653b901598272/openspec/changes/member-pack-external-dispatch-design/v0.2/spec.md)、[tasks AC01–AC14/E01–E06](https://github.com/gadfly-hbo/OptraCall/blob/ee4afd104a0c3ac1529b772b795653b901598272/openspec/changes/member-pack-external-dispatch-design/v0.2/tasks.md)、[可点击Demo](https://github.com/gadfly-hbo/OptraCall/blob/ee4afd104a0c3ac1529b772b795653b901598272/openspec/changes/member-pack-external-dispatch-design/v0.2/ui-demo.html)、[阅读/生产映射](https://github.com/gadfly-hbo/OptraCall/blob/ee4afd104a0c3ac1529b772b795653b901598272/openspec/changes/member-pack-external-dispatch-design/v0.2/demo-guide.md)和[result](https://github.com/gadfly-hbo/OptraCall/blob/ee4afd104a0c3ac1529b772b795653b901598272/openspec/changes/member-pack-external-dispatch-design/v0.2/result.md)。[Demo原始单文件下载](https://github.com/gadfly-hbo/OptraCall/raw/ee4afd104a0c3ac1529b772b795653b901598272/openspec/changes/member-pack-external-dispatch-design/v0.2/ui-demo.html)，下载后用浏览器打开。
- #170原稿`fd3ea1d017c2beaa8685345586838ebce1062460`、[首审](https://github.com/gadfly-hbo/OptraCall/issues/170#issuecomment-7329621251)、[证据f1a78](https://github.com/gadfly-hbo/OptraCall/tree/f1a78c985ca1dbd8d89a6afffea60191f885e705/openspec/changes/member-pack-external-dispatch-design/evidence/pm-first-review)保留；它们是因果/历史材料，发生冲突以用户确认v0.2为准。原一期冻结v0.5不修改。

冻结文件中“待用户确认/草稿/P05–P06待执行”是形成该版本时的进度；本单所引用户确认及#170结案回执将其推进为已确认、可领取实施，产品设计行为未变化。设计与证据保存在已推送工作分支`codex/issue-170-pm-design-r2`，无需等待其单独合入main。首次实施从届时最新main建立独立任务分支，按固定SHA读取设计；不得用证据分支作为产品续修起点，或改冻结设计迁就实现。

## 实施范围与完成条件

已由非作者完成设计独立终审21组/30布局，通过且无未关闭问题；[终审报告](https://github.com/gadfly-hbo/OptraCall/blob/ee4afd104a0c3ac1529b772b795653b901598272/openspec/changes/member-pack-external-dispatch-design/v0.2/evidence/independent-r2/report.md)，它不替代本单产品验收。完整实施AC01–AC14，不把“后续再做”替代本单历史/权限/撤权边界。共享文件由一个领取方串行闭合E01–E04，再集成UI。

1. 同一ResourceGrantStore加明确`external-work` kind及`external-work-zero-excerpt` operation，只对原权责方验证后的项目授权。新操作不暗授读权、不改变建设owner旧scope、不走detail默认分支。
2. Host-only可信连接绑定与统一resolver接入所有调用，包括#167准确repositoryFact(s)、选项/发布/收件/kickoff/pull/会话profile/轮换/invalidate/affectedTasks；受限个人账号port仍拒绝。
3. 新v2冻结policy＋所有新旧读取再准入：工具/列表/分页/HTTP/UI/模板/交付/评语/恢复上下文，权限收窄立即退役。缺元数据不返回正文、不得回填安全标记；普通项目合法历史保持。
4. 固定issue-create与review/supplement/cancel控制；任意issue-comment和本地review.reason出站拒绝。撤权有限cancel例外只豁免会员包资格，不豁免owner、原连接/仓库或字节门禁。离线/失败/UNKNOWN和幂等审计恢复分别验收，pull不再接收正文或续接。
5. 实现确认Demo的任务卡片/抽屉/授权条目/历史遮蔽与失败恢复，亮暗三宽；Demo评审导航/合成回复/模拟栏不进入产品。云端原CAS/lease/交付核验保持，不增加后台轮询。

优先修改既有接缝：

- `src/host/server.ts`、`member-pack-host.ts`、`resource-grant-store.ts`、`project-store.ts`；`extensions/business-plugins/studio/enterprise-pack.ts`的授权类型/显式判定及原授权路由。
- `src/host/external-agent-port.ts`、`external-dispatch.ts`、`external-work-{types,store,proposal,issue,control}.ts`以及原service-connection-manager接线；根据实际调用链补同源适配，不复制第二套运行时。
- 原ProjectAgent工具注册/profile、统一`agent-sessions`业务适配和原权限退役生命周期；受影响共享接缝按IN01–IN07/Interface v3记录。
- `src/host/ui/{external-dispatch-client.ts,external-dispatch.css,member-pack-client.ts,project-types.ts}`与实际所属页面；相应权限、历史、真实SDK、云端协议、UI回归；`docs/agent-session-integration.md`和本任务结果记录。

领取时先定位真实路径，列最小实际改动范围；发现必须扩大权限/公共合同先报PM，不借可改路径改变冻结产品设计。**不改官方Pi/MCP原包或import白名单、不升级依赖、不降审计标准、不改一期v0.5、不启用WorkBuddy/外部远端资产MCP，不做全企业DLP承诺。**

## 领取与交付

- 先读最新根AGENTS、工程规范、统一会话接入、本单和#170最新记录。留言“领取 · 实际Agent/实例 · 独立分支 · 最新main完整SHA”，回读确认唯一写入归属；本单由PM以外Agent领取。
- 开工前实际在浏览器阅读冻结Demo，提交DOM/CSS/生产入口映射；从AC导出正反例，保留因果RED/原FAIL/UNKNOWN及原件。普通内部合法读取正例不可删，不把旧fixture失配标产品漏洞。
- 沿四原则复用官方Pi1.4.0/MCP1.32.2和原会话。Mock的GREEN只证明对应隔离层；真实模型/平台/macOS/设备分别标明未验范围。
- 受影响全量检查、audit、真实SDK权限转换与历史读回归、v2链、实际UI三宽亮暗对照及非作者完整独立复核。必须针对完整候选逐条映射spec/tasks/Demo，不能仅交总PASS。
- 完成后推送、回读完整SHA并停止写入，交PM spec/tasks/result/证据/原图/失败和回退。**领取方不开PR、不合并**；PM审核后按工程规范完成用户真实截图确认、PR实际head全量Check、获授权squash及main push全量Check。用Refs，不自动关单。
- 原件与新成果保全，默认关闭新能力；回退关受限新外派但保留安全cancel/审计、普通合同和已证收口，不覆盖数据。
- 不授权读取凭据或私有业务资料、真实业务外派、目标仓工作流安装/权限修改、设备启停部署或未获准模型调用。需要真实环境时列具体范围交PM按现有用户授权处理。


与#168等工单共享server/project-session/设置UI时，使用独立分支与工作树，保留各自范围和写入归属；交付及PM集成时重核最新main并验证共享接缝，不混入其他单的未确认实现。


## https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7335652891

领取 · Antigravity (cloud devbox) · `antigravity/issue-176-member-pack-external-dispatch` · `8bb498fcbc0a756c7a4b7646b000cfb8c3680594`

已完成领取前核对：
- 已读最新根 `AGENTS.md`、`docs/engineering-workflow.md`（v1.18）、`docs/agent-session-integration.md`（Interface v3）、本单 #176 正文及 #170 最新确认与结案回执（冻结设计提交 `ee4afd104a0c3ac1529b772b795653b901598272`）。
- 已核对 `origin/main` 最新基线完整 SHA：`8bb498fcbc0a756c7a4b7646b000cfb8c3680594`，工作树干净，已从该基线建立独立任务分支 `antigravity/issue-176-member-pack-external-dispatch`。
- 接下来将按规范先读取冻结设计（spec/tasks/demo-guide）并在真实浏览器中阅读冻结 Demo、记录 DOM/CSS 骨架与生产实现映射，再按 E01–E06 / AC01–AC14 推进实施与验证。

## https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7335869458

## 冻结 UI Demo 开工浏览器阅读与生产映射回执

- **冻结基准提交**：`ee4afd104a0c3ac1529b772b795653b901598272`（远端分支 `codex/issue-170-pm-design-r2`）
- **文件与 SHA256 核对**：
  - `spec.md`: `a216fd6f5b55e485e45d1aadc2a9a33bcea5cc2fe1fd87313c483990fd617d5f`
  - `tasks.md`: `d1d4610457c3aa3bdc4dc189f0fbc98ef7e568cdbb24835ee016296d5026124f`
  - `demo-guide.md`: `d33b16049a7b8d2cb20ea442edd4f6b111dc16c5e7da6eb175eb54fbf308cf16`
  - `ui-demo.html`: `af797f1b33a673c4356341efb81d63e40344982f899a9d17bf368863ffb59e99`
- **实际浏览器渲染与视觉阅读**：使用 `/usr/bin/google-chrome` + Playwright 离线渲染冻结 `ui-demo.html`，实测操作并亲自逐张查看 9 张截图，覆盖：
  - 三视口：`1440×1000`、`1024×900`、`390×844`
  - 亮暗主题：light / dark（含紫灰主题令牌 `--bg/--card/--ink/--muted/--line/--soft/--accent/--good/--bad/--on-accent`）
  - 关键页面与状态：任务工作区（对话/外部协作页签 + 310px 右栏「当前工作方式」「这次会发生什么」）、540px 右抽屉（完整必填字段、零摘录、原 renderer 逐字节预览与 SHA256、自由文本提醒、撤权自动 cancel 收尾授权、Escape 关闭与背景 inert）、交付后一键手动拉取、在线撤权冻结与固定 cancel 控制体预览、企业项目资格授权页、历史工单遮蔽与拒绝读取反馈。

### DOM/CSS 骨架与生产实现映射

| 冻结 Demo 区域 / 状态 | 视觉与交互要求 | 现有生产差异 | 拟修改生产入口与真实数据接线 |
| --- | --- | --- | --- |
| 任务工作区 `.grid`（`minmax(0,1fr) 310px`）、四页签 `.tabs`、右栏「当前工作方式」「这次会发生什么」 | 受限消费项目清晰呈现外派资格 pill、准确被拒原因（缺企业资格/allowlist/仓库 unknown/到期/撤回/离线/建设 owner 沿原合同）、个人账号工具停用与 Host 已核验连接分离、内部完成入口常驻，不循环引导去启用个人账号连接 | 现有受限消费项目仍被统一 guard 封死并提示绑定个人账号或直接禁止 | `src/host/ui/TaskWorkModeCard.tsx`、`src/host/ui/external-dispatch-client.ts`、`src/host/ui/external-dispatch.css`、`src/host/external-dispatch.ts`（真实 `dispatch-options` + `policy` 投影） |
| 外派确认右抽屉 `#drawer`（540px，`<=760px` 全宽；`.dhead/.dbody/.dfoot` 固定头尾与滚动正文；Escape/inert/焦点返回） | 仅零摘录（无可选摘录 checkbox、`assetRefs: []`、`disclosures: []`）；标题/目标/范围/禁做/验收全必填且沿原 v2 4000 字无换行校验；展示真实仓库 public/private、发布/执行稳定 ID、有效期、额度、完整实际出站正文与 SHA256/字节数；明示自由文本风险与撤权自动 cancel 收尾授权；取消零登记并按权限 epoch 退役旧草稿 | 现有 `ExternalDispatchDrawer.tsx` 仍展示摘录选择区、缺受限消费项目零摘录锁定与撤权自动 cancel 收尾声明、草稿未按权限 epoch 退役 | `src/host/ui/ExternalDispatchDrawer.tsx`、`src/host/ui/external-dispatch-client.ts`、`src/host/external-dispatch.ts`、`src/host/external-work-issue.ts` |
| 外部协作卡片（`workCard`）与历史遮蔽（`history`） | 展示本地状态、云端快照、最后拉取时间（零后台轮询）、正文资格；冻结/撤权时显示红框提醒、遮蔽未核历史正文（不自动展开旧 goal/summary/criteria/模板/交付/评语）、保留一键手动拉取（仅审计取消回执/发布锚点）、区分取消 UNKNOWN/确定失败显式重试/连接不可用 | 现有 `ExternalWorkPanel.tsx` / `ExternalDeliveryPanel.tsx` / `ExternalGrantSnapshotDrawer.tsx` 与读取 API 未按 `memberPackPolicy` 做历史再准入与正文遮蔽，未区分撤权后有限 cancel 审计与恢复状态 | `src/host/ui/ExternalWorkPanel.tsx`、`src/host/ui/ExternalDeliveryPanel.tsx`、`src/host/ui/ExternalGrantSnapshotDrawer.tsx`、`src/host/external-work-store.ts`、`src/host/external-agent-port.ts`、`src/host/external-cloud-pull.ts` |
| 企业项目资格（`policy` 评审页） | 嵌入**原企业资源授权入口**，由原 `grantAuthority` 为消费项目授予/撤回独立 `external-work` / `external-work-zero-excerpt` 资格及有效期；明示不授予任何资料读取权，普通用户不可自授 | 现有 `StudioMemberPackPanel.tsx` 与 `ResourceGrantStore` 仅支持 `definition/summary/detail/pack-purpose` 与三项资料操作 | `extensions/business-plugins/studio/enterprise-pack.ts`、`src/host/resource-grant-store.ts`、`src/host/member-pack-host.ts`、`src/host/ui/StudioMemberPackPanel.tsx`、`src/host/ui/member-pack-client.ts` |
| Demo 评审导航、顶部模拟栏、方案取舍页 | 仅设计评审工具，**不进入生产代码**；沿用现有应用壳、紫灰亮暗主题与 1440/1024/390 响应式布局 | — | 不搬入产品 |

接下来将按任务单顺序串行闭合 **E01 → E02 → E03 → E04 → E05 → E06**。

## https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7336958778

## 候选交接回执（Issue #176 · E01–E05 实施完成）

### 1. 身份和续接起点
- **工单编号**：#176（Refs #170）
- **执行者 / 工具 / 工作区**：`Antigravity (cloud devbox)` · `/home/antigravity/gadfly-hbo/OptraCall`
- **冻结设计基准**：`ee4afd104a0c3ac1529b772b795653b901598272`（`codex/issue-170-pm-design-r2` · `openspec/changes/member-pack-external-dispatch-design/v0.2/`）
- **基线 `origin/main` 完整 SHA**：`8bb498fcbc0a756c7a4b7646b000cfb8c3680594`
- **远端分支**：`antigravity/issue-176-member-pack-external-dispatch`
- **远端候选完整 SHA**（`git ls-remote` 已回读核对）：`5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`

### 2. 写入归属
- 本方（Antigravity）已推送候选提交并**停止向分支写入**；按工单约束**未开 PR、未合并**。
- 下一唯一写入者 / 审核接手方：**PM（Codex `/root`）**，负责独立复核、E06 真实产品三宽亮暗截图向用户确认、PR 创建、CI 与 squash 合并。

### 3. 完成与缺口
- **已完成切片（E01–E05）**：
  - **E01**：`extensions/business-plugins/studio/enterprise-pack.ts`、`src/host/resource-grant-store.ts`、`src/host/member-pack-host.ts`（新增 `external-work` / `external-work-zero-excerpt` 独立授权，零资料读权；`evaluateResourceAccess` 显式 4 分支 + 未知 op fail-closed；`evaluateExternalDispatchEligibility`、`projectPermissionFingerprint`、`revoke`/`ensurePack` 触发变更）。
  - **E02**：`src/host/project-store.ts`、`src/host/ui/project-types.ts`、`src/host/server.ts`、`src/host/main.ts`（Host-only `externalDispatchBinding` 独立存储；统一 `resolveTaskExternalGithubBinding` 覆盖 Publisher、CloudReceiver、CloudPull、`dispatch-options`、`repositoryFact(s)`、`kickoff`、`publish`、`invalidate`/`affectedTasks`、`policyFingerprint`/`policyCurrent`；新增 `PUT .../external-dispatch/binding` 与回退开关 `--disable-member-pack-external-dispatch`；受限任务 `task.serviceConnections` 保持 403/禁用）。
  - **E03**：`src/host/external-work-types.ts`、`src/host/external-work-store.ts`、`src/host/external-dispatch.ts`、`src/host/external-agent-port.ts`、`src/host/server.ts`（Host-only `WorkGrant.memberPackPolicy` 冻结且不进入 v2 register，兼容无元数据旧记录；全路径历史读取再准入与遮蔽，不改原件，不误伤普通项目与建设 owner）。
  - **E04**：`src/host/external-dispatch.ts`、`src/host/external-agent-port.ts`、`src/host/external-cloud-pull.ts`、`src/host/server.ts`（拒绝受限任务 `issue-comment` 与带 `disclosureRefs` 的 `propose`；`review` 本地 reason 不出站；撤权/到期/新包/绑定或企业变更退役 owner、清 `externalProfileByTask`、停 `externalResume`；撤权后有限 `cancel` 例外与 `autoRevoke` 幂等；`auditOnly` 拉取仅核对锚点并触发单次有限取消，跳过 `preserve` 与 `onDeliveryPulled`）。
  - **E05**：`src/host/ui/StudioMemberPackPanel.tsx`、`src/host/ui/TaskWorkModeCard.tsx`、`src/host/ui/ExternalDispatchDrawer.tsx`、`src/host/ui/ExternalWorkPanel.tsx`、`src/host/ui/external-dispatch-client.ts`、`docs/agent-session-integration.md`、`openspec/changes/member-pack-external-dispatch/result.md`、`tests/member-pack-external-dispatch.test.ts`。
- **缺口 / 待 PM 接手（E06）**：
  - 真实产品三宽（1440 / 1024 / 390）亮暗两色截图逐项对照冻结 Demo 并向用户展示确认（AC13）。
  - 非作者完整独立复核、PR 创建、GitHub Actions 全库 CI、squash 合并与 main push CI（AC14）。

### 4. UI 与验证
- **开工冻结 Demo 实读回执**：https://github.com/gadfly-hbo/OptraCall/issues/176#issuecomment-7335869458
- **本地实跑通过记录**：
  - `npm run check:agent-sessions`：**PASS**
  - `npm run build`（`tsc --noEmit && frontend build && stamp-build`）：修复新增测试文件 4 处 TS 类型告警后重跑 **PASS**（exit 0）
  - `npm audit --audit-level=high`：**PASS**（exit 0；0 high/critical；仅 2 项 moderate 位于锁定依赖 `@earendil-works/pi-coding-agent@1.4.0` -> `minimatch`，未改动官方包）
  - `node --test tests/member-pack-external-dispatch.test.ts`：**4/4 PASS**
  - `node --test tests/member-operations-pack-runtime.test.ts`：此前多批次并行跑时受 CPU 争抢出现 2 项超时/抖动失败；单独顺序重跑 **4/4 PASS**（191s）
  - `node --test tests/member-operations-pack.test.ts tests/member-operations-pack-host.test.ts tests/member-operations-pack-ui.test.ts tests/member-pack-external-dispatch.test.ts tests/agent-sessions.test.ts`：**49/49 PASS**
  - `node --test tests/external-*.test.ts`：**505/505 PASS**
  - `node --test tests/service-connection*.test.ts`：**191/191 PASS**
- **未运行范围（NOT_RUN）**：
  - 真实 GitHub 外呼、真实 LLM 调用、真实企业凭据/私有业务数据、macOS `sandbox-exec` 与设备实跑（未授权）。
  - 其余非受影响模块的 200+ 文件单命令全库测试（受 10 分钟命令超时中断，留待 PR CI 全量跑）。

### 5. 证据与风险
- **仓库内持久证据**：
  - 验收与复测记录：`openspec/changes/member-pack-external-dispatch/result.md`
  - Interface v3 接入同步：`docs/agent-session-integration.md`
  - 专项单测/集成测试：`tests/member-pack-external-dispatch.test.ts`
- **边界核对**：未改官方 Pi SDK（`1.4.0`）、MCP SDK（`1.32.2`）、`scripts/check-agent-session-boundary.mjs` 白名单及 Phase 1 v0.5 冻结产物。
- **回退方式**：Host 启动加 `--disable-member-pack-external-dispatch`（或配置 `memberPackExternalDispatchEnabled: false`），立即关闭受限会员包消费项目新建外派与受限读取，保留普通项目/建设 owner 原合同及撤权后的有限 `cancel` 与 `auditOnly` 拉取，不删除或覆盖已有数据。

