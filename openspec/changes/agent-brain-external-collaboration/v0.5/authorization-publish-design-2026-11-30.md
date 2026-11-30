# E03/E04 准确授权与 GitHub 发布/读取实施设计（待纳入工作树）

## 1. E03 授权输入与 Host 校验

- `ExternalGrantInput` 增加 `protocol:'optracall-work/v2'`、`enterpriseId`、`connection:{stableId,accountId}`、`allowedGitHubAccounts`、`disclosures`。旧 protocol 缺省保持旧工作兼容，新 UI 只发 v2。
- `allowedExecutors` 与 `allowedGitHubAccounts` 在 v2 中必须一致；仓库仍来自原 binding.repositories。`assetRefs/inputs` 在 v2 置空，防止旧远端读取资格被复用。
- disclosure 为 `{source:ExternalAssetRef,text,sha256,mediaType?}`，允许零摘录；Host 重算 UTF-8 text sha256，并用原 `qualifyAssets(projectId, sources)` 校验来源。任何新增来源/正文在发布阶段拒绝。
- 企业名称由 `EnterpriseScopeStore.get(id).name` 回填，客户端只提交 enterpriseId；项目未关联时通过原 `associateProject` 入口关联，不同既有关联拒绝。
- 路由以 `dispatchOwner.task.serviceConnections.github` 核 connectionId/accountId/repository；账户集合只能取当前可信 binding 的账户，禁止 generic-agent/自报名称。
- v2 authorize 必须经 `cloudReceiverReady()`；默认 `ready:false, reason:cloud_receiver_not_configured`，未就绪阻断新外派但内部与本地 MCP 继续。隔离工程测试注入合成 ready adapter，不能据此宣称真实仓库就绪。
- autoResumeAllowed 缺省 true、可 false；期限/额度沿原策略。授权后 grant/work 原子入 schema:2。

## 2. Disclosure 候选读取

现有 `asset-candidates` 只返回 ref/title/scope，不够生成确切摘录。新增 Host-only disclosure candidate reader，复用原 `SemanticContextService.query` 和 `studio.port(projectId,taskId,{analysisOnly:true})` 的 find/read/read-source；不能使用旧强制 claim 的 OriginalAssetReader。返回 `{ref,title,text,source,limitations}`，候选资格与 authorize 同一 qualifyAssets 接缝。读取失败明确 fault，不静默空；真实空目录单独返回。每条候选文本≤64KiB，前端默认可取消，零摘录有效。

## 3. 授权 UI（E09 一并验收）

- `ExternalDispatchDrawer` 删除 WB mode 和企业文本框；四段 goal/scope/forbidden/criteria 可编辑，仓库/账户来自可信 binding，企业按原关联名称默认或选择已有名称。
- 披露候选显示确切正文/version/hash，可取消勾选并实时预览；autoResume 默认 true 可关；内部选择和取消零出站；错误保留输入并可重试。
- `ExternalGrantSnapshotDrawer` 显示同 revision 的完整授权/披露，只读无表单控件。

## 4. E04 固定 Issue 渲染与唯一发布

- 新增 `renderExternalWorkIssue(grant,work,revision,action)`，从冻结快照确定性生成 Issue 正文：goal/scope/forbidden/criteria、enterprise/repository/allowed accounts、validFrom/Until、resourcePolicy、每条 disclosure 的来源/版本/hash/确切正文、v2 register 元数据、领取/开工/交付规则和 claim 机器段。无 localhost MCP、无原库地址、无完整目录。
- `external_work_read` 返回当前 revision 的 publicationTemplate。`external_work_publish` 的 body 必须与该模板逐字节一致，否则 `external_publication_disclosure_conflict` 且 transport 0 次；原 Agent 决定是否发布，Host 只负责冻结合同，不代作业务判断。
- 首次 issue-create 和后续 supplement issue-comment 继续使用原 `ExternalPublisher` 的持久预留、单次出站、UNKNOWN 只读核定。修订沿原 Issue，旧失败/回执保留。
- Issue/机器段 register 只用于云端登记，外部执行者使用 claim/start/renew/release/deliver 等动作；register 的 publisherAccountId 来自已核验 binding，不是模型自报。

## 5. 原 connector Host-only 有界读取

- 在 `ServiceConnectionManager` 新增 `dispatchHostRead(binding, request)`，仅允许 `issue_read(method=get/get_comments)` 和 `get_file_contents(ref=40hex commit)`，以及核定所需的只读动作；必须核 service/tool read scope、repository、工具 schema、connection epoch、AbortSignal 和返回前 current。
- 不构造前台 sessionId/toolCallId，不写操作日志为“用户调用”；可写独立只读审计 receipt。参数/页大小/总字节/页数有硬上限，分页由显式 cursor 驱动，无默认循环。
- `issue_read get_comments` 使用官方 `method:'get_comments'`, `page/perPage≤100`；`get_file_contents` 的 `ref` 只接受完整 commit，不接受 branch/tag/URL。文件逐件≤20MiB、总≤50MiB、≤20件，正文评论≤64KiB。
- 读取结果由 v2 解析器验证 GitHub envelope 稳定 ID、created/updated、编辑/删除状态、机器段与 sha256；不得执行外部内容或访问任意 URL。

## 6. TDD 顺序

1. v2 authorize：企业/账户/仓库不匹配、未就绪、坏 disclosure hash、零摘录、取消零出站。
2. 候选正文：真实原 Store、失败/空/撤回与授权使用同一资格。
3. 模板：只含已确认摘录；夹带额外来源/localhost MCP/原库路径在发布前拒绝且零 transport。
4. 发布/修订：唯一 Issue、同文幂等、异文冲突、UNKNOWN 重启只读核定。
5. connector：实际工具名/args/ref/页界/取消/账号变化/迟到；评论正文和固定 SHA 字件真实字节可读。
6. 原 Agent 窄工具：read 返回模板，publish 只接受模板；跨 owner 拒绝。

## 7. 官方工具参数证据

- GitHub MCP `issue_read`：`owner/repo/issue_number/method=get|get_comments|get_sub_issues|get_parent|get_labels`，`page/perPage`，每页最多 100。
- `get_file_contents`：`owner/repo/path?/ref?`，ref 可为 refs/heads 或完整 SHA；本期调用方强制完整 40hex commit。
- 真实 Actions/账号未授权时全部保留 NOT_RUN；合成 transport 只证明工程接缝。
