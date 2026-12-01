# Issue #166 · 结果与证据索引

状态：PM 二审实现复核 PASS；工程未结案，截图确认、#171 审计及真实平台/CI 门禁单列。最新结果见 [PM 终审与证据](pm-final-review.md)。固定验收见 [spec](spec.md)，进度见 [tasks](tasks.md)。

## 首审 R1 返工（当前候选）

- 首审：[PM R1 与返工要求](https://github.com/gadfly-hbo/OptraCall/issues/166#issuecomment-7302767611)；续接 `9ef54c72c72ae61e38fbba3db490e93afaaab98a`。首轮 PASS/预检是历史，不覆盖本次 R1。
- 因果 RED：真实 Host 首笔 seq0 六对照 **5 PASS／1 FAIL**，仅 canonical404 失败：[r1-host-red.log](evidence/verification/r1-host-red.log)。
- 最小修复：`external-cloud-pull.ts` 导出原 `mapRejection`，`server.ts` readiness 回调复用它把精确 `service_evidence_missing` 转为既有 `cloud_evidence_missing`；没有接受任意 Error/任意404，没有改 verified-state。
- GREEN：同一真实 Host 六对照 **6/6 PASS**：[r1-host-green.log](evidence/verification/r1-host-green.log)。受影响回归 **183/183、0 skipped**：[r1-affected-regression.log](evidence/verification/r1-affected-regression.log)；`npm run typecheck` PASS。
- [R1 轻量档非作者预检](evidence/r1-independent/review.md)：**PASS，阻断/应修 0**；独立重跑 R1 六对照/pull回归/受影响183，对应变异①只杀canonical404、②只杀other404。复核者建议的具体树SHA断言已固定在 `a537c41aba599e7d1ac9e4208625e096bb76d6d7` 并重跑6/6。
- 新候选 `npm run check`：**PASS**，4368 tests／4255 PASS／0 FAIL／113 skipped：[r1-full-check.log](evidence/verification/r1-full-check.log)。运行工作树包含 `a537c41` 的测试精确性修正，之后仅新增记录/证据；[精确构建](evidence/verification/r1-exact-build.log)为 `Trial build: 0.1.0-mvp.4 a537c41`。
- [ready UI 真实产品回执](evidence/product/r1-ready-receipt.md)：1440/1024/390亮及390暗均已实际查看，一次点击仅一次本地POST；ready注入点与R1真实connector链分别记录。
- 真实 GitHub 首登仍 NOT_RUN，审计沿 #171；PR前用户截图确认和PM最终复核仍待执行。


## 当前身份

- 基线：`07c038dd228deacb35d3be64e1e9dace0f92f959`
- 分支：`work/qoder/issue-166-cloud-receiver-init`
- 领取评论：`https://github.com/gadfly-hbo/OptraCall/issues/166#issuecomment-7300813176`
- 开工 UI 阅读：[回执](evidence/reading/receipt.md)

## 验证记录

环境：本机 macOS arm64，Node `v26.3.0`；依赖由 `npm ci` 按现有锁文件安装。全部平台请求均为 fake fetch、内存云或本地合成 Host，不访问真实 GitHub 写入。

| 阶段 | 实际命令/范围 | 结果 | 原始日志 |
| --- | --- | --- | --- |
| RED | `node --test tests/cloud-work-receiver-rest.test.ts tests/cloud-work-receiver-readiness.test.ts tests/cloud-work-receiver-entry.test.ts` | 45 项中 41 PASS、4 FAIL；canonical REST 404、原 connector、首次状态及 CLI 分类按预期失败 | [red-core.log](evidence/verification/red-core.log) |
| RED | `node --test --test-name-pattern='I166: settings exposes' tests/external-cloud-preserve-host.test.ts` | 1 FAIL：`core.github.repositories` 实际为 undefined | [red-settings-host.log](evidence/verification/red-settings-host.log) |
| GREEN | 同 core 三文件 | 45/45 PASS | [green-core.log](evidence/verification/green-core.log) |
| GREEN | `node --test tests/external-settings-v2-ui.test.ts` | 7/7 PASS；加载零 POST、点击一次才 POST、无仓库不显示 | [green-settings-ui.log](evidence/verification/green-settings-ui.log) |
| GREEN | 同 settings Host 定向测试 | 1/1 PASS；GET settings 零证据读取 | [green-settings-host.log](evidence/verification/green-settings-host.log) |
| 受影响回归 | `node --test tests/cloud-work-receiver-*.test.ts tests/external-cloud-preserve-host.test.ts tests/external-cloud-pull.test.ts tests/external-cloud-pull-host.test.ts tests/external-settings-v2-ui.test.ts tests/external-dispatch-ui.test.ts` | 177/177 PASS，0 skipped | [affected-regression.log](evidence/verification/affected-regression.log) |
| 类型 | `npm run typecheck` | PASS | 本记录命令与退出结果 |
| 首轮完整检查（历史） | `npm run check` | PASS：agent-sessions PASS；4362 tests／4249 PASS／0 FAIL／113 skipped；build PASS，`Trial build: 0.1.0-mvp.4 0aab2a8`。首次 600s 超时后同命令延长重跑，实际 872150ms | [full-check.log](evidence/verification/full-check.log)；[首次超时现场](evidence/verification/full-check-timeout-600s.log) |
| 依赖审计 | `npm audit --audit-level=high` | **FAIL（基线既有锁定依赖）**：4 项（1 moderate、3 critical），cross-spawn/minimatch；审计建议会未经批准把 Pi 改为 `0.75.3`，未执行 | [npm-audit.log](evidence/verification/npm-audit.log) |

组件 RED 首次运行还暴露既有测试遍历重复节点（16 个重复 select），已将计数改为存在性断言；该夹具现象不冒充产品 RED。有效 UI 缺陷 RED 来自真实 Host DTO。原始组件日志保留在 [red-settings-ui.log](evidence/verification/red-settings-ui.log)。

真实产品 UI 已完成：[运行身份、显式点击、网络记录、亮暗三宽原图及基线布局差异](evidence/product/receipt.md)。按钮在真实 App 可见；点击前零 POST，点击一次仅新增一次本地 receiver-check POST，响应如实未配置。真实产品沿既有网格，与冻结 Demo 的既有布局差异已单列，未擅自重排。

[首轮非作者全量档预检（历史）](evidence/independent/review.md)：**PASS，可交 PM；阻断/应修均为 0；变异 5/5 被杀**。复核者独立运行 core 45/45、settings UI 7/7、Host 1/1、受影响回归177/177和 typecheck，重跑真实产品并查看三宽亮暗原图。真实 GitHub 联调按授权边界为 NOT_RUN。首轮 `npm run check` 已通过，但独立 `npm audit` 为上述基线 FAIL，因此不得表述为完整 CI/Check 已通过；首审 R1 已另行推翻首轮技术交付结论，见本文件顶部返工记录。

## 验收矩阵（作者侧，非最终独立复核）

| ID | 当前结论 | 实现与证据 | 保留边界 |
| --- | --- | --- | --- |
| I166-01 | PASS（隔离工程） | REST 精确空树、其它 404、负根/占位/非零父；REST register+claim→readiness | 真实 GitHub 首次登记 NOT_RUN |
| I166-02 | R1修复后PASS（真实Host） | 首笔seq0实际入口 canonical404 ready；other404/401/403拒绝；183项回归 | 真实平台全部兼容不扩大；首审R1历史保留 |
| I166-03 | PASS（合成真实产品） | Host DTO、组件零自动 POST/单次点击；真实 App 三宽亮暗和一次 POST；首笔ready由R1 Host测试补足 | 无真实 ready 账号联调；既有网格差异单列 |
| I166-04 | PASS | CLI 白名单 reason/stage/HTTP、未知端点与任意异常脱敏测试 | 原真实失败 run 保留；真实新 run NOT_RUN |
| I166-05 | PASS（文档） | 根建立/远端校验、register/claim、C/W/签名/保护/run 证明和诊断表 | 模板未执行，不自动改权限/发单 |
| I166-06 | PASS（R1轻量预检） | 新候选完整检查、ready UI、依赖版本、四原则和R1独立预检均有证据 | 首轮历史PASS不覆盖R1；审计FAIL、真实平台/模型/设备NOT_RUN不改写 |

## 独立预检的非阻断线索

- S1：`server.ts:2299` 未配置路径不返回 checkedAt，未配置态点击后只有按钮瞬态和既有未配置 pill。属于候选外既有行为，本单未扩范围；另单评估。
- S2：组件 RED 首次日志为夹具计数失败，真实 UI RED 以 Host DTO undefined 为准，未伪造。
- 基线布局差异、113 个环境条件 skipped、audit 4 项 FAIL 均公开保留，不能写成全环境或完整 CI 通过。

## 四原则、依赖与回退

- Host 管环境：固定根、真实连接、保护/签名/run 证明、受控诊断和设置 DTO 仍由 Host 管理；没有代 Agent 作专业判断或新增分析步骤。
- Agent 自主执行与 Pi 复用：本单不触达 Agent 会话、模型、工具编排或 Runtime；IN01–IN07 无受影响接缝。继续复用原 GitHub connector/readiness，不建第二 Runtime。
- 减少人的操作：正常设置页沿已核验仓库候选，无地址/UUID/证书必填、无自动轮询；只有显式核对产生一次有界读取。维护者初始化命令仅为一次性可复制模板，本次未执行。
- 官方依赖：`npm ls @earendil-works/pi-coding-agent @modelcontextprotocol/sdk` 实际为 Pi `1.4.0`（pi-ai 同为 `1.4.0`）和 MCP SDK `1.32.2`；`package.json/package-lock.json` 无差异，未改包、覆写或升级。
- 回退：配置与状态格式未变。旧代码对 canonical 空树 404 会失败关闭为未就绪；不得重建/强推 ref 或覆盖新状态。原真实失败 run 链接保留在接入说明，原 FAIL/UNKNOWN 未改写。

## 未授权／未验证

- 真实目标仓 workflow 安装、权限/保护变更、真实 Issue/评论写入：未授权，NOT_RUN。
- 真实模型、私有业务资料、设备启停部署及完整外派产品试用：未授权/未到阶段，NOT_RUN。
