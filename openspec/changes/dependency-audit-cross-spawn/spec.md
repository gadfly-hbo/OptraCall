# #171 · cross-spawn 公共审计阻塞修复

2026-12-01 · PM/实施：Codex /root。基线 main `07c038dd228deacb35d3be64e1e9dace0f92f959`。

## 授权与目标

用户本会话明确指令“你直接接受解决171”，授权PM直接接手修复，替代工单最初“只读诊断”阶段。原诊断/失败保留，不以安全提醒自行升降官方SDK。

目标是在保持官方 Pi1.4.0、pi-ai1.4.0、pi-mcp1.4.0、MCP SDK1.32.2的情况下，清除GHSA-ghv9-86vm-4v8m对应的已知受影响cross-spawn解析，恢复既有高危审计门禁。非本公告的moderate项单列，不用降阈值放行。

## 最小决定与范围

- 官方修复版本为cross-spawn **7.1.0**，来源https://registry.npmjs.org/cross-spawn/-/cross-spawn-7.1.0.tgz，integrity `sha512-/PHUIV1x/hZLpJN8KmyV2aYkT8pll4RjQ59TmhwkL/9B4HdOtlBQ2pos6iB2cfVRzpGHk3HXlRa8sdVYrPjIYw==`。
- Pi coding-agent与pi-mcp实际将cross-spawn精确钉在7.0.6；仅更新MCP SDK允许的^7.0.5分支不能消除另两条链。采用显式根级npm override `cross-spawn: 7.1.0`并更新锁闭包，覆盖三条实际消费链。保留原undici override，不新增SDK/官方Pi包替代、私有fork、运行时改写或加载替换。
- 只允许package.json/package-lock.json、直接兼容性回归、下述首轮CI发现的既有回归测试同步修正及本单规格/任务/结果/证据。没有产品流程、UI/样式、会话接口、权限、数据/状态格式或CI规则变更。
- 官方7.1.0主要修正Windows cmd.exe/batch转义与shebang读取失败时关闭fd。macOS/Linux不走Windows解析分支；仍须实跑字面argv、stdio、ENOENT/退出/取消及Pi/MCP原接缝。
- 第三方覆盖由本次直接修复授权实施，精确版本/来源/覆盖范围和兼容风险公开记录。Pi/MCP自己的版本与原包文件保持，不能把“未改包”误写为“没有覆盖第三方依赖”。

依据：[GitHub公告](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)、[官方7.1.0差异](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.6...v7.1.0)、[npm overrides](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#overrides)。Windows批处理转义仍有上游说明的限制，不能宣称所有shell调用均安全；本单不改变用户命令授权。

## 验收与目标清单

| ID | 完成条件 |
| --- | --- |
| D171-01 | 原锁文件实际高危审计exit1及三消费链7.0.6 RED保留；修后清洁npm ci、三链实际解析7.1.0，无受影响的npm安装解析实例，声明/锁/安装一致；不将此结论扩大为官方bundle内嵌实现已修 |
| D171-02 | 官方发行来源及integrity核验，Pi/Pi-MCP/Pi-AI/MCP原包逐文件保持官方字节；package/lock差异闭合且无不相关依赖漂移 |
| D171-03 | 公共spawn argv/Unicode/空格/元字符、stdio、错误/非零退出/取消及现有Pi/MCP会话与工具接缝回归通过，未改SDK对象/方法/加载器 |
| D171-04 | 完整npm run check和npm audit --audit-level=high实际通过；跳过/平台未验证范围如实列出，不能用Linux证明真实Windows批处理已运行 |
| D171-05 | 非作者完整独立复核核定四原则、覆盖兼容及UI截图不适用/适用性；工程PR actual head Check、获授权合并、main push Check均通过才结案 |
| D171-06 | 首轮CI的RCR03测试FAIL原文保留；测试须等待第二笔实际preparing拒绝再释放第一笔gate，仍断言一次材料准备/一次review；隔离迟到对照旧FAIL/新PASS及去保护变异FAIL，产品逻辑/SDK/阈值不改；新候选重新独立复核与全量CI |

不调用真实模型/账号/业务数据，不操作Mac设备，不修改其它任务分支。先修好独立main基线，再由其它任务按各自授权整合新main；本单不自动代其它任务完成剩余验收或合并。

首轮PR173 actual head `f504a50030abb38247345e0442e9c85754b20887` 的完整Check4361项中1FAIL：既有`subagent-runtime.test.ts`仅观察第一笔Host准备即释放gate，第二笔工具调用可能晚于release才到worker，合法返回already_attempted却被测试要求preparing。该测试同步修正作为解除本单实际CI阻塞的最小必要续修，已在同Issue记录；不将测试失败擅自改为产品并发缺陷，不接受两种错误码来弱化preparing覆盖。

## UI、职责与回退

不新增用户界面或关键交互，预计Demo/截图不适用，须由独立复核依据实际差异核定。Host权限、原Agent自主执行与统一Pi Runtime均不改，用户不增加操作。此为第三方子进程依赖安全覆盖，不构建第二运行机制。

独立复核确认官方Pi1.4.0的`dist/bundle/chunks/chunk-BSS6T6KQ.js`仍内嵌旧cross-spawn实现，供官方CLI/rpc-entry bundle使用；根级override不重写官方bundle。本单产品集成由`project-runtime.ts`启动原Node worker，经`project-session.ts`/`sdk.ts`导入包公开`.`入口`dist/index.js`，Pi MCP使用独立`pi-mcp/dist/transports/stdio.js`的npm解析依赖；不是上述bundle。现有src/scripts无CLI/rpc-entry调用，但Agent授权shell仍可能主动运行Pi CLI等外部命令，不能断言旧bundle绝对不可达、CLI已修或所有shell安全。保留此Windows CLI/rpc风险；若今后需要采用修复bundle的官方SDK版本，须另按用户指定精确版本流程决定，不在本单修改官方包或收窄Agent正常工具选择。

回退须保留已有数据/历史；移除override并回旧锁会恢复已知受影响7.0.6及高危审计失败，不能作为正常放行方案。兼容失败时保持候选隔离，修正或记录替代方案，不改包/降SDK/放宽审计。未来上游Pi自行采用官方修复版时，另核其用户指定版本与移除override条件。
