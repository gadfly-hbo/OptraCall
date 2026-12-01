# #171 验证记录与交付索引

2026-12-01；PM/实施 Codex /root。本记录固定 PR 前验证，不提前宣称 CI、合并或结案。后续最终复核、PR actual head / main push CI、提交身份和逐项结案结果在同一 [Issue #171](https://github.com/gadfly-hbo/OptraCall/issues/171) 留下永久回执；不为补进度记录改动已经通过的 PR head。

## 固定范围与已完成验证

基线 `07c038dd228deacb35d3be64e1e9dace0f92f959`，验收基准为同目录 [spec](spec.md) 和 [tasks](tasks.md)。生产配置只新增显式 `cross-spawn: 7.1.0` 第三方 override，锁文件只改该实例的 version、resolved、integrity。没有 Pi/MCP SDK 升降级、原包修改、适配器/界面/CI 修改或新增 SDK 导入白名单。

原始输出压缩保存在 [evidence](evidence/manifest.json)，`gzip -dc <file.gz>` 可直接读取；manifest 列未压缩字节摘要。来源均为本单公开依赖、合成测试或静态检查，不含真实模型/账号/业务资料；原 `.local/issue171` 现场保留。保管/交接责任为 PM；独立复核须实际读这些内容并核对摘要，而非只接受作者总 PASS。

| 基准 | 实际路径、证据与当前结论 |
| --- | --- |
| D171-01 | 原 `npm audit --audit-level=high --json` exit1：3 critical + 1 moderate；三条消费链的同一 cross-spawn 公告不是三个独立漏洞。修后全新 `npm ci --ignore-scripts` exit0，实际 Pi/Pi-MCP/MCP 三链均解析7.1.0，无受影响的npm安装解析实例（不包含官方bundle内嵌代码）。`audit-before*`、`npm-ci*`、`resolved-after.log.gz`、`audit-after*`；PASS |
| D171-02 | cross-spawn7.1.0、Pi coding-agent1.4.0、Pi-MCP1.4.0、Pi-AI1.4.0、MCP SDK1.32.2分别从锁定官方 registry 归档验完整性，逐文件比较安装字节（9/1279/76/845/701文件），零差异/零额外包文件；`package-bytes.json.gz`。package/lock 差异只涉及上述第三方覆盖；PASS |
| D171-03 | 新公共spawn回归5/5，实际原Pi stdio工具调用回归1/1；7文件受影响组合88/88，0 FAIL/0 SKIP（含前述6项，不重复计数）。覆盖argv、错误、退出、取消、公共MCP和Pi原stdio、既有网络/会话/本地资产/服务连接消费者。`spawn-compat.log.gz`、`pi-stdio.log.gz`、`affected.log.gz`；typecheck及原check:agent-sessions exit0，`static-exits.json.gz`；PASS |
| D171-04 | 本地高危审计exit0，critical/high均0；moderate2个节点是minimatch同一公告及其Pi传播，不代表两个新漏洞。完整 `npm run check` 选择由 PR 实际head全量 Check 执行，创建PR前待执行；局部88项不冒充全量。CI定义未变 |
| D171-05 | 非作者完整候选复核、UI不适用核定待执行；PR实际head CI、获授权squash合并及main push CI待执行，均回填同一Issue，不提前勾选完成 |

## 兼容及平台界限

官方生产差异为 Windows 命令/批处理识别、转义和 shebang fd 清理；公开spawn API、包依赖和最低Node要求保持。原Pi stdio通过原`mcp.json`公开配置启动，未替换SDK加载器/对象/方法；公共MCP SDK也独立实跑stdio。macOS/Linux的cross-spawn参数解析不走Windows分支；当前Linux/Node25.9.0正常argv与工具接缝实测通过。

[官方上游 CI 与精确发行提交](evidence/upstream.json)记录 release `515dc55a97592a3d96745b8ed47d084baff00f1f` 的Ubuntu/Windows Node18/20/22及lint均成功。它只支持上游修复与平台兼容判断，不证明OptraCall/Node25已在Windows运行。当前OptraCall真实Windows批处理、Mac设备、真实模型/业务试用均 **NOT_RUN**。本单不改变平台承诺、不修改Windows命令授权、不宣称所有shell调用均安全。

## 四原则、UI适用性与风险

Host环境/权限职责和统一Pi入口不改；Agent工具选择/自主执行不改；复用原官方Pi/MCP子进程与会话机制；用户不增加操作。新fixture只是合成测试对端，不是第二产品Runtime。尚待非作者按实际调用链核定。

预计Demo/真实产品截图不适用：没有前端/布局/状态/API/默认值/权限变化，macOS正常用户路径沿原公开API，Windows变化为安全修复语义。须由独立复核核实这些事实；不能仅凭“只改依赖”免除实际影响分析。

中危minimatch公告保留，不在本单擅自升降Pi解决。移除override/回旧锁将恢复已知漏洞与审计阻塞，不能作为正常安全回退。后续若上游Pi采用修复版，须按用户指定版本流程重新核定并考虑移除override。设备运行采用由用户另行安排；其它Issue需整合修好后的main并各自重验，不能从本单推断已可合并。

非作者复核另发现官方Pi1.4.0 CLI/rpc-entry bundle中`dist/bundle/chunks/chunk-BSS6T6KQ.js`内嵌旧cross-spawn；npm override不会重写它，官方包保持原字节。当前产品必经链为`project-runtime.ts:329`的Node spawn → worker → `project-session.ts:25/747–749` → `sdk.ts`公开`.`入口 → 官方`dist/index.js`，Pi MCP调用独立`pi-mcp/dist/transports/stdio.js:84`；SDK自己的`utils/child-process.js`在Windows也解析独立npm依赖。现有产品src/scripts无上述bundle/CLI/rpc-entry调用，因而不阻断本单npm解析与公共审计目标；但Agent授权shell可主动运行Pi CLI等外部命令，仍有保留的Windows CLI/rpc风险，不能把审计绿色写成所有内嵌代码/外部命令已修。后续若需修官方bundle须用户指定官方SDK版本；本单不改包、不禁止Agent正常方法。

## 首轮 PR CI 失败与最小续修（D171-06）

前候选`f504a50030abb38247345e0442e9c85754b20887`经[非作者终审](https://github.com/gadfly-hbo/OptraCall/issues/171#issuecomment-7306656477)独立100/100、原包/四原则/UI N/A核定后创建[PR173](https://github.com/gadfly-hbo/OptraCall/pull/173)。[首轮Check46616190640](https://github.com/gadfly-hbo/OptraCall/actions/runs/46616190640)实际4361项：4160PASS、1FAIL、200SKIP，完整check失败导致audit步骤跳过。本轮不写成audit已过。完整CI原文`pr-first-failure.log.gz`已保全，原FAIL不被后续成功覆盖。

失败为既有`subagent-runtime.test.ts`的RCR03 simultaneous preparations：测试只等第一笔Host准备被hold就release，而第二笔调用还可能未到worker；到达时第一笔已进入委派状态，第二笔合法收到`report_calculation_already_attempted`。产品仍只执行一次review，旧测试却要求必须是`report_calculation_preparing`。该测试与原main相同，不是7.1.0在Linux产生的转义行为变化。

最小修正只在测试：第二笔实际拒绝时通过现有公开write工具写合成marker；测试观察到精确preparing拒绝后才释放第一笔，保留原“只准备首份材料、只派发一次review、精确preparing错误”断言。`finally`释放gate保证检查失败也能收尾；没有接受两种错误、加长timeout或修改产品逻辑/SDK/权限/CI。

| 检查 | 实际结果及证据 |
| --- | --- |
| 隔离旧测试，第二笔通过实际bash延迟0.2s再调用 | exit1，复现CI同一already_attempted与preparing不匹配；`race-old-late.log.gz` |
| 隔离修后测试，相同0.2s迟到 | exit0，marker同步保证第二笔在首笔hold期间被拒绝；`race-fixed-late.log.gz` |
| 隔离修后测试，故意移除自有产品worker的preparing guard | exit1，测试不能观察到preparing拒绝；变异被杀，`race-fixed-mutant.log.gz`。仅隔离副本变异，固定产品/官方包未改 |
| 对照身份与唯一修改 | `race-control-patches.diff.gz`、`race-controls.json.gz`；不把测试用延迟说成产品改动或生产timeout |
| 修后完整subagent-runtime及spawn/network三文件组合 | exit0，44项：38PASS、0FAIL、6SKIP（现有平台保护能力未具备）；`post-race-affected.log.gz`及exit |
| 新候选类型与边界检查 | 两者exit0，`post-race-typecheck*`、`post-race-boundary*` |

同[Issue回执](https://github.com/gadfly-hbo/OptraCall/issues/171#issuecomment-7307318754)已同步新增最小测试续修范围。前次独立复核不自动覆盖该测试修改；新完整候选需重新独立复核、PR actual-head全量Check、获授权合并及main push Check，仍待实际结果。
