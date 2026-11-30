# E01/E02 内部本地资产 MCP 实施结果 · 2026-11-30

状态：**作者侧工程候选完成，待完整候选独立复核、全量适用检查与 PM/用户验收**。本记录不把合成 Provider 工程闭环写成真实模型、业务采用或 AB21 通过。

## 1. 候选与实现范围

| 提交 | 内容 |
| --- | --- |
| `53cae2039acac6c1602a107fe2c2caf3fb66a125` | Pi↔SDK transport、worker 内 MCP、semantic find/read/trace/graph 首片 |
| `e3ffb5dd94cb202d5e4c0aa819f579135d5c3c28` | 桥失败显式 `local_asset_mcp_unavailable`，禁止直连回退 |
| `74449cc0d8a0eb77710930cd0048610ee8ee0808` | Studio/SAP source/固定 Skill、真实 Host/Store 证据 |
| `aa5ab1fc3e439acd82a15bc5b6fd4dc0e73f20ec` | managed ordinary graph-only 经 MCP |
| `1189b81f90828e442c0002a84e000b33f8e8d1c9` | 真实 Studio 正式正文与真实 SemanticGraphService 证据 |
| `97d554ec197877a448c2c78a97f5eccd10b76b90` | confirmed SAP issue 保留 governance 并返回 excluded |

实现使用现有 project-session worker 内的 Pi `McpClient` 与官方 SDK `McpServer`/`InMemoryTransport`；兼容工具实际发 `tools/call`，handler 复用原 `requestHostTool`→Host IPC。Host 独立复核 owner/current run/profile/取消/返回前资格，`_meta` 不是授权证明。没有第二 Runtime、第二资产库、全局服务或公网入口；官方 Pi 1.4.0/MCP SDK 1.32.2 未升级、未改包、未覆写实例/方法/原型。

## 2. 真实入口与证据

- 主验证命令：`OPTRACALL_S4_FIXTURE=<隔离S3 fixture> OPTRACALL_S4_PYTHON=<固定venv>/bin/python node --test tests/local-asset-mcp.test.ts tests/local-asset-mcp-runtime.test.ts tests/local-asset-mcp-host.test.ts tests/local-asset-mcp-graph-host.test.ts`
- 主验证结果：**32/32 PASS**，`check:agent-sessions` PASS，`npm run build` PASS。日志 [local-mcp-s2c-main-verify.log](logs/local-mcp-s2c-main-verify.log)。
- 原 Skill 执行与相邻 Runtime：**55/55 PASS**，日志 [local-mcp-skill-regression.log](logs/local-mcp-skill-regression.log)。
- 语义服务及图权威回归：**20/20 PASS**，图权威 **3/3 PASS**；日志 [sap-confirmed-issue-full-verify.log](logs/sap-confirmed-issue-full-verify.log)、[sap-confirmed-issue-green.log](logs/sap-confirmed-issue-green.log)。

### 2.1 原 Task / 原 Store 路径

真实 `startTestHost`/`createHost`＋真实 ProjectAgent worker＋合成 Provider：

1. metric-factory 发布 SAP 指标包、SAP 方法库发布方法、企业资料修订 enable、固定 `data-analysis` Skill 包；一次任务轮内 9 个兼容工具调用均经 MCP，唯一正文进入模型工具结果，准确 version/hash 进入 native source-delivery receipt。
2. 缺失版本 `9.9.9` 不回退 latest；包内路径逃逸、文件缺失、Host 拒绝和桥失败均显式错误，不静默为空。
3. 原 Studio 体系/来源 Store：真实上传来源→建设任务 MCP `read-source`→候选→`prepare-publication`→人经 HTTP 正式发布 formalRevision 1→另一普通分析任务经 MCP catalog/read/read-source 三次分页读取唯一正式正文；准确发布 sha256、range/continuation 和 native 回执保持。reason/save-asset/pack-read 未新增 MCP 权限，越权写零痕迹。
4. 真实 SemanticGraphService：本机原 Python worker＋固定 Semantica 0.7.0 venv＋真实 binding/authority/runToken/快照。definition/find 分页/source/impact 共 5 次真实 tools/call；节点/关系/来源/快照进入工具结果与 native receipt。旧 run 与跨 owner handle 拒绝，企业撤权后来源不可用且节点归零。
5. source-reader 的真实 SAP 提炼来源经 MCP catalog/read-session 读取绑定 Session，并沿原 Store 保存方法；未扩 graph/Studio/Skill。

### 2.2 数据与模拟边界

- 图数据是隔离合成 S3 fixture；Python worker 是本机既有固定 venv，不是新安装/升级。图证据证明真实服务与 MCP 传输，不证明 Semantica 采用或专业正确。
- 模型为合成 Provider；真实模型选择、业务采用、设备运行与专业效果均未验证。
- Studio `reason/pack-read` 和所有写 action 保持原直连路径；本 MCP 只读面未授予其新权。若最终复核要求把这些读取也纳入 MCP，需另按冻结范围核定，不能静默扩大。

## 3. 既有问题与修复

子代理报告 `tests/s4-graph-authority.test.ts:53` 的 `markIssue` 期望 excluded 实得 disabled。主会话补齐环境后复现：**0/3 首次因缺 fixture env 失败不算产品证据；完整环境后 2 PASS/1 FAIL**。根因是 `SemanticContextService` 对 agent 提前返回 disabled 且丢 governance。新增永久回归先得到真实 `disabled≠excluded` RED，再最小修复为 excluded 并保留 governance。最终语义服务/图权威与真实 MCP 图均通过，原断言未删除或弱化。

## 4. 验收矩阵（作者侧，不是最终复核）

| 条目 | 结果与证据 | 未完成边界 |
| --- | --- | --- |
| E01 | 工程候选通过：正式启动创建桥，普通原 Task 实际 MCP 调用与失败恢复 | 最终独立复核、全量 check |
| E02 | 工程候选通过：原 Store/semantic/graph/Studio/Skill 精确身份与 profile 白名单 | 同上；最终复核确认 reason/pack-read 边界 |
| AB02 | 真实 Host/原 Store/原 Task 的准确正文用于受控合成任务 | 非真实模型采用 |
| AB03 | 目录/原文/来源/图/Skill 同包参考正反例；缺失/撤回/空/失败分开；原 Skill 执行 55/55 | Linux/真实模型另核 |
| AB04 | owner/profile/current run、跨 owner/旧 run/撤权/分页/取消与返回前复核；managed ordinary graph-only、source-reader scoped、fixed profile 无桥 | 最终安全复核 |
| AB05 | 桥失败 typed unavailable 且零直连，其他工具继续；重试不串状态 | 设置 UI 与完整恢复矩阵待 E09 |
| R2-06 | 官方 registerTool 实例覆写移除；静态反例＋原 MCP 行为 47/47 | 最终复核 |
| AB19/AB20 | 本地 MCP 工程路径已有强证据；官方包/版本未改 | 云端接单完整路径、四原则专项和最终独立复核待后续 |
| AB21 | 未执行：最终矩阵、作者侧预检、真实产品截图确认、PR/CI/合并/结案 | 由 PM/用户后续组织 |

## 5. 原始证据索引

- [v2 协议 RED/GREEN](logs/)、[schema/R2-06](logs/)、[E01 首片](logs/)、[E02 主体与 managed 修正](logs/)、[Studio/graph/SAP 修复](logs/)。
- Demo/生产 UI 开工阅读与映射见 [receipt-2026-11-29.md](../reading/receipt-2026-11-29.md) 和 [ui-implementation-mapping](../../../ui-implementation-mapping-2026-11-29.md)。
- 全量 `npm run check`、Linux unsupported_protection、真实账号/模型/公网/设备、workflow 安装/权限/ref 均尚未在本记录中执行，保持各自 NOT_RUN/待复核状态。
