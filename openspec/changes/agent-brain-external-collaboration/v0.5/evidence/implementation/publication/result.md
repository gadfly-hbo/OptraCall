# E04 固定 Issue 模板、发布/修订与 connector 读取实施结果 · 2026-11-30

状态：**作者侧工程候选完成；真实 GitHub 出站、完整手动拉取、云端接单器与最终独立复核尚未执行**。

## 1. 提交与执行说明

- 实现提交：`24a8e25c2615a0237209ed90835bc171e1f3971b`。
- 实现子代理在 150 轮上限处停止，报告尚有三处测试类型错误。主会话接手检查时实际 `npm run build` 已退出 0；其提到的独立 e2e 文件已不存在，相关用例已并入 `external-agent-port-host`。主会话没有重做整片，而是亲自跑目标集、复核源码并补一处协议示例修正后提交。
- 原始 RED：30 测试中 28 FAIL、2 PASS（stub 行为，不是导入/夹具失败）。子代理 GREEN：33/33。主会话最终目标集：**52/52 PASS**，`check:agent-sessions` 与 build 通过。日志：[e04-red.log](logs/e04-red.log)、[e04-green.log](logs/e04-green.log)、[e04-main-verify.log](logs/e04-main-verify.log)、[e04-final-verify.log](logs/e04-final-verify.log)。

## 2. 实现结果

1. `external-work-v2.ts` 新增严格 `register` 元数据解析/序列化：仅用于发布者登记，不是执行者动作；完整 project/task/work/revision、仓库、publisherAccountId、allowedGitHubAccounts、goal/scope/forbidden/criteria、disclosures/validFrom/Until/resourcePolicy。disclosure UTF-8 hash 重算，每条≤64KiB。
2. `external-work-issue.ts` 从冻结 grant/work/补充上下文确定性渲染 Issue 或修订正文：可读授权、每条确切摘录及来源/版本/hash、v2 领取/开工/交付规则、claim 示例与 register 机器段。模板≤200k 字符，超限拒绝；不含 localhost MCP、原库地址、完整目录或未确认内容。
3. `external_work_read` 返回 publicationTemplate；过大时只省略 body 并保留 sha256/chars，`workId+templateOffset` 可逐段读取。`external_work_publish` 对 v2 要求逐字节等于模板，否则 `external_publication_disclosure_conflict` 且 transport 0 次、reservation 0 条。legacy 无 protocol 的旧工作仍保留原自由 body。
4. 首次发布与 supplement 修订继续使用原 `ExternalPublisher` 的先持久→单次出站→UNKNOWN 只读核定；同文幂等、异文冲突、同 Issue 修订、旧失败保留。`kickoffExternalDispatchTurn` 改为指向模板与确切披露，移除旧“获准资产/MCP 入口”措辞。
5. `ServiceConnectionManager.dispatchHostRead` 新增 Host-only 有界读取：只允许 `issue_read(method=get|get_comments)` 与 `get_file_contents(ref=完整40hex commit)`；核原 tool read scope、仓库、schema、connection epoch、AbortSignal 与返回前 current，不伪造前台 sessionId/toolCallId。issue_read 使用官方 page/perPage≤100；固定 commit 不接受 branch/tag/短 SHA/URL；返回前脱敏和字节上限检查。
6. 主会话复核发现模板文字要求 `optracall-work/v2` 围栏而示例标为 `json`，先加反例得到 RED，再改为无错误标注的内联 JSON 示例；register 机器段仍严格只有一个。反例日志 [e04-claim-fence-red.log](logs/e04-claim-fence-red.log)。

## 3. 验证矩阵（作者侧，不是最终复核）

| 条目 | 结果与证据 | 未完成边界 |
| --- | --- | --- |
| E04 | 固定模板、唯一发布/修订、register 与 Host-only 读取已实现 | E05 手动拉取、E12 云端接单、E09 Issue 预览待后续 |
| AB07 | 未选摘录不进入模板；夹带额外来源/localhost MCP/原库路径在 reservation 与 transport 前拒绝 | 最终安全复核待后续 |
| AB08 | 真实 Pi 原 Agent＋合成 Provider＋原 connector 夹具完成唯一发布和同 Issue 修订；UNKNOWN 只读核定不盲重发 | 真实 GitHub 出站未执行 |
| AB09 | 仅 register/v2 协议与读取能力准备 | 云端持久 CAS/证明/离线领取尚未实现 |
| AB10 | 仅 connector 有界读取原语 | 默认零轮询、手动同步/取消/失败保旧快照尚未实现 |
| AB11/12 | 仅读取参数/字节上限/脱敏基础 | 评论正文与固定文件完整保全、原 Agent 正文分段待 E06 |
| AB20 | 本地 MCP 路径已有强证据，发布路径有真实 Pi 合成闭环 | 云端接单完整路径与真实采用待后续 |

## 4. 证据与未执行项

- 新测试：`external-work-issue`、`external-publish-v2-template`、`external-agent-port-v2`、`service-connection-host-read`，以及 `external-agent-port-host` 的真实 Pi v2 发布/修订闭环。
- 兼容回归：legacy 发布、旧 needs-supplement 追加和原 Agent 工具测试全部通过，未通过删断言取绿。
- 真实 Host/Pi 路径使用合成 Provider 与原 connector 传输夹具；没有真实 GitHub 账号、模型、公网、业务数据或 Actions 调用。
- `dispatchHostRead` 尚未接 E05 手动同步生产入口；此记录不声称手动拉取、云端台账、真实 GitHub 发布或 AB09–AB12 已完成。
- 最终非作者独立复核、全量适用 check、PR head/main push Check、用户真实产品截图确认均待后续；本记录不构成 PR 门禁通过。
