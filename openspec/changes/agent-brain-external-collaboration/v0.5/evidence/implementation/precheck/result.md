# E11 作者侧预检（缩小范围版）结果 · 2026-11-30

**结论：有阻断项**（唯一阻断 = E09 Demo↔产品同视口视觉对照 NOT_RUN；其余抽查全部通过）。
复核模式：**作者侧预检**（按工程规范在交回 PM 前由「SDD·TDD 独立复核者」执行的作者侧复核，**不是** PM 组织的最终独立复核）。

## 复核过程与限额记录

- 第一次调用（完整规格矩阵版）：因子代理侧限额 **429** 失败（提示 2026-12-04 22:34:04 重置），未产出结论。
- 第二次调用（缩小范围版，≤40 次工具调用）：完成。实际 16 次工具调用。复核者全程只读，未写工作树。
- 未核实项（复核者自述）：变异测试、浏览器/产品实跑、其余 8 个切片证据、E10 全量回归。E10 全量回归由主会话亲自执行（[full-regression/result.md](../full-regression/result.md)：4238 项 4125 过、0 败、build PASS）。

## 候选身份

- HEAD `582165a32ba774c43ae7d12611b328574cb57aff`（远端与本地一致），范围 `7cc59ea57d16848667d3f743d37c743dfb5650d1..582165a3`（33 提交），工作树干净。

## 复核结果（复核者原文要点）

1. **一致性 PASS**：HEAD=`582165a3…`；`git status --short` 空；三件冻结基准（spec/tasks/ui-demo.html）与 `package.json`/`package-lock.json` 相对基线 diff 均为空。
2. **硬约束抽查 PASS**：
   - 不覆写官方 `registerTool`：`src/host/external-mcp/bootstrap.ts:76-84` 的 `callScopeRegistrar` 仅包装 handler 后调用官方 `server.registerTool`，无赋值/原型改写；`tests/external-mcp-no-override.test.ts` 静态守卫在。
   - 无外派轮询：`externalInbox` 0 命中；唯一 `setInterval` 是既有 SSE heartbeat（`src/host/server.ts:220`，`timer.unref()`），与外派无关。
   - 新 UI 文件无 `dangerouslySetInnerHTML`/`relativePath` 泄漏（仅 `ExternalDeliveryPanel.tsx:14` 注释提及"Host 私有 relativePath"）。
   - `src/agent/project-session.ts:69-74` `external_delivery_read` 的 `bodyOffset/logicalPath/fileOffset` 均为 Optional 有界、`additionalProperties:false`。
3. **TDD 真实性 PASS**（RED 均为行为失败，四份日志导入错误 0 命中，计数与 result.md 一致）：
   | 切片 | RED（亲核） | 失败性质 | GREEN |
   | --- | --- | --- | --- |
   | manual-pull e05-unit | 22/22 fail | 桩 `cloud_pull_not_implemented`(501)×23 | 22/22 |
   | delivery-preservation e06-unit | 16/16 fail | 桩 `cloud_preserve_not_implemented`(501)×16 | 16/16 |
   | resume-verification e08-coordinator | 16 中 7 fail | 断言失败（deepStrictEqual 等） | 17/17 |
   | resume-verification e08-host | 4/4 fail | 断言失败（0!==1 等） | 4/4 |
4. **阻断项处理（复核者原文）**：`ui-alignment/result.md §7` 如实记录主会话模型无视觉能力（Read 图片两次均拒），1440/1024/390 亮暗同视口对照及浏览器实测均 NOT_RUN，未宣称视觉一致。交回 PM 时应：**作为未关闭阻断项显式移交**——按仓库 2026-11-28 事故警示与工程规范，测试/CI/复核总 PASS 不能替代冻结 UI 一致性证据；须由具视觉能力的主会话亲自完成同视口对照并在开 PR（含 draft）前向用户展示真实产品截图取得确认，之前**不得将 E09 记 PASS、不得开 PR**。其余抽查未发现新阻断项。

## 主会话处理

- 唯一阻断项不修复于本候选内（主会话当前无视觉能力，不能委派或用 DOM/未查看截图替代），按复核者建议作为未关闭阻断项移交 PM；E09 不记 PASS。
- 无新增代码改动：预检后候选代码与预检对象逐字节相同，本记录为 docs 提交。
