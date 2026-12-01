# Issue #171 非作者独立终审

结论：**PASS，允许进入 PR 阶段；不是工程完成或无条件安全结案。**

复核者：Codex `/root/issue171_final_review`，独立于完整候选作者；从独立聚焦上下文开始。日期：2026-12-01。最终完整候选 `f504a50030abb38247345e0442e9c85754b20887`，基线 `07c038dd228deacb35d3be64e1e9dace0f92f959`。最初实跑候选 `53990cea3e25a9ec984ee9e01eda9747a276c444`；到最终候选只有 spec/result 两份文档的 6 additions/2 deletions，生产依赖、源码、测试、固定证据完全相同，已逐行复核该增量，保留原运行证据有效性。

## 基准与只读范围

先读根 AGENTS、工程规范的四原则、官方 Pi 来源/第三方覆盖、IN01–IN07、SDD/TDD、独立复核/UI/工程完成、CI、GitHub、证据节及 agent-session-integration.md。图谱工具未提供，代码发现使用 rg 和直接读源。先从 spec/tasks 导出下表关键预期，再审完整 25 文件差异。最终源工作树 HEAD 等于候选且 git status --porcelain 无输出，git diff --check 通过。

Issue #171 最新正文经 GitHub connector 独立读回：Open；用户“你直接接受解决171”及 PM 领取 7305942502 将诊断阶段推进为实施；范围明确为第三方 cross-spawn7.1.0 override，未授权 Pi/MCP 升降级、改官方包、降低审计阈值。该方案适用工程规范“第三方依赖覆盖若影响 SDK，另记录实际解析版本、理由和兼容证据”，不是借 override 替换官方 Pi 版本。

源码、测试、spec 与固定证据保持只读。`git archive 53990ce` 建立 `/workspace/issue171-independent-review` 独立副本并独立 npm ci，未复用或修改作者 node_modules。报告、解压证据、归档下载、测试 `.local` 输出均在本复核目录。过程偏差：最初 npm 命令未设专用 npm cache，沿默认 `/home/agent/.npm` 写通用缓存/日志；未删除共享缓存。此点未完全满足自身缓存仅写专用目录的要求，已通知 PM；不影响固定源码只读或独立安装字节结论，不声称缓存层完全隔离。

最终 25 文件字节清单见 [final-candidate-manifest.json](review-output/final-candidate-manifest.json)。最终 spec SHA256 `cd25b5f1a89ead47128622cee49f2fd02ca760259fc4cd815d40511395bf4009`；tasks `97abc2aa60e7fb8ae862b43ba7316d91eb5ab015935177db303fa3564ea1e474`；result `100dc81b5bc47117952023674a228bd8a4974ed4035771874830c291e530d038`。Demo 无冻结文件，本次适用性另核如下。

## 逐项验收矩阵

| 基准版本与条目 | 独立导出的预期 | 实际代码/入口及证据 | 差异与结论 |
| --- | --- | --- | --- |
| 最终 spec D171-01 | 保留原 audit RED；新清洁安装后三消费链解析7.1.0，无受影响 npm 嵌套实例，声明/锁/安装一致 | 原 audit-before 解压为 exit1、critical3/moderate1，同一 GHSA 传播；基线锁确为7.0.6。独立 npm ci exit0；npm ls 显示 Pi1.4.0、pi-mcp1.4.0、MCP1.32.2均去重到7.1.0；扫描全部 package.json 仅一个 cross-spawn 安装目录且7.1.0。见 independent-npm-ci、independent-resolution、independent-cross-spawn-instances | PASS，仅限 npm 安装解析实例；官方 bundle 另列风险 |
| D171-02 | 官方版本/发行来源/integrity真实；官方 SDK 字节不改；依赖闭包无漂移 | package.json仅在原undici override旁增加cross-spawn7.1.0；lock仅同一实例version/resolved/integrity三字段。独立下载官方 registry 5包并校验SHA512与逐文件：cross-spawn9、coding-agent1279、pi-mcp76、pi-ai845、MCP701文件，零差异/零额外文件 | PASS；不是SDK升级，无新别名/fork/安装脚本/加载替换 |
| D171-03 | argv Unicode/空格/元字符/空串、stdio、错误、退出、取消，Pi/MCP真消费链保持 | 新公共spawn sync/async真实独立Node子进程，ENOENT、exit23、AbortError/SIGTERM/close；公共MCP Client真实stdio initialize/listTools/callTool/close。ProjectAgent打开原Pi1.4.0、原mcp.json→createMcpExtension→Pi-MCP真实stdio、工具回执/native与peer记录，close后原PID为ESRCH。独立精确7文件100/100，0fail/skip；typecheck、boundary exit0 | PASS；合成Provider只在127.0.0.1，无真实模型/账号。Linux不替代Windows批处理实测 |
| D171-04 | 完整npm run check及高危audit实际通过；未跑平台准确记录 | 独立 audit --audit-level=high --json exit0：critical/high0，moderate2来自minimatch及其Pi传播；原CI完全未改，实际head将安装并跑完整check+audit。独立只跑定向100项、类型和边界 | audit PASS；完整check待PR实际head全量Check，不提前勾完 |
| D171-05 | 非作者完整复核、四原则、UI适用性，随后PR head CI/授权合并/main CI齐备才结案 | 本报告覆盖最终完整候选及全部证据；下文核定四原则与UI N/A。PR/main CI和合并尚未到阶段 | 本次独立复核 PASS，可开PR；其余待执行，工程任务保持未完成 |

| tasks 条目 | 复核结果 |
| --- | --- |
| S01 | PASS：基线、用户实施授权、唯一PM归属、规范入口与原RED均可追溯；Issue仍Open |
| S02 | PASS：两个Pi包exact7.0.6，MCP SDK范围^7.0.5，单刷新MCP不足；已显式记录根override理由 |
| S03 | PASS：独立fresh install/解析/官方字节/audit；闭包只改cross-spawn |
| S04 | PASS：公共spawn、两类MCP stdio和既有消费者回归；不改生产适配 |
| S05 | 仍待完整check；audit部分PASS，不将定向100项记全量 |
| S06 | 本报告满足非作者复核与UI/四原则核定；风险已在最终文档修正 |
| S07 | 推送旧候选证据可远端读取；最终候选推送/回读、PR actual-head全量Check、获授权squash、main push Check、回执/结案须PM按实际完成，不能推定 |

## 官方公告、兼容与真实调用链

独立读取 [GitHub公告](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)：7.x受影响范围>=7.0.0 <7.1.0，修复7.1.0；Windows经cmd.exe执行批处理时的参数转义问题。shell:true自身不执行该库的自动转义，不能宣称全shell安全。官方新README仍列批处理再解析、未加引号%~1、call/延迟展开、非CRT参数解析及ANSI/WorstFit等限制。

独立从npm取7.0.6和7.1.0官方归档，前后integrity均验证。实际生产差异只有 `lib/parse.js`、`lib/util/escape.js`、`lib/util/readShebang.js`：Windows识别全部bat/cmd及末尾点/空格、转义与百分号处理、/e:on /v:off、cmd分支拒绝CR/LF，以及shebang读取失败finally关闭fd。index.js/public API、依赖及Node最低要求保持。Linux/macOS parseNonShell直接返回，不进入Windows转义分支。归档差异另有README/package发布/测试配置，非额外产品代码。

通过 GitHub connector 独立回读 [上游compare](https://github.com/moxystudio/node-cross-spawn/compare/v7.0.6...v7.1.0)及[固定release CI](https://github.com/moxystudio/node-cross-spawn/actions/runs/46177600444)：head `515dc55a97592a3d96745b8ed47d084baff00f1f`，run completed/success；Ubuntu/Windows Node18/20/22六unit jobs及lint均success，与固定upstream.json相符。它不能证明OptraCall/Node25的Windows运行。原直接HTTP访问api.github.com被网络代理403，随后使用可用GitHub connector成功完成核验，原受限访问不伪写成功。

实际产品链：Host公共会话域→ProjectAgent→`src/agent/project-runtime.ts:329`使用Node原生spawn启动`scripts/project-entry.mjs`→`project-session.ts:25/747–749`→统一`sdk.ts`→Pi package公开`.` export `dist/index.js`。SDK自有`dist/utils/child-process.js`仅在win32调用其npm cross-spawn；其他平台用Node spawn。MCP扩展经独立`@earendil-works/pi-mcp/dist/transports/stdio.js`调用cross-spawn，公共MCP SDK `dist/esm/client/stdio.js`独立消费同一解析实例。三个消费者均实际7.1.0，无嵌套安装残留；SDK原包逐文件相同。现有src/scripts没有官方bundle、rpc-entry或.bin/pi集成调用。

## 发现分级与保留风险

没有发现最终候选引入的P0/P1/P2阻断缺陷。初候选范围表述存在P2文档准确性问题：未区分npm安装实例与官方预打包内嵌代码。PM在f504a50修正，已逐行接受，该文档问题关闭。

明确保留的既有安全风险：官方Pi1.4.0 `dist/bundle/chunks/chunk-BSS6T6KQ.js`含旧cross-spawn的cmd-shim识别、旧转义与旧readShebang；根override不会替换内嵌实现。官方CLI `dist/bundle/cli.js`及rpc-entry bundle仍带该代码。当前OptraCall既有集成链不使用该入口，故不阻断本单npm解析/公共审计目标；但Agent获准shell可以主动运行Pi CLI或外部安装命令，不能称绝对不可达，不能称所有CLI/内嵌代码均已修。Windows批处理风险仍需保留，今后若采用修复bundle的官方SDK版本须用户指定目标，不能自行改包或通过收窄Agent正常方法掩盖它。该风险的后果仍是原公告的命令注入级别，不能因本次PASS而降级或认为已修。

真实Windows批处理、macOS设备、真实模型/账号、真实业务产品试用均NOT_RUN。当前独立Linux Node25.9.0/npm11.12.1与上游跨平台CI互为有限支持，不能互相代替。moderate minimatch不在本单擅自升降Pi范围。移除override/恢复旧lock将恢复已知审计失败，不是安全正常回退；兼容异常应保留候选隔离，保护历史/新数据，不自动降级或覆盖资料。

## UI适用性和四原则

**Demo、真实产品截图、PR前截图用户确认：有依据N/A。** 依据并非依赖文件所在目录，而是完整运行影响：唯一生产差异为子进程库解析替换，现有ProjectAgent、公共会话域、mcp.json加载、请求/事件投影、Host API及前端组件/状态/默认值/权限/导航均未变；公开spawn API和工具响应形状保持，实际Pi/MCP工具回执和关闭接缝已实测。Windows安全修复会拒绝原本危险的换行批处理参数，属于低层错误/转义语义改变，仍沿原错误投影，不新增或调整UI合同；并不声称所有命令结果字节完全相同。无需虚构Demo或截图证明依赖字节；也未运行产品浏览器视觉验收。

| 原则 | 独立核定 |
| --- | --- |
| Host管环境 | 仍仅提供原配置/环境、权限、资源取消和日志；未新增业务裁判/流程/全局队列；PASS |
| Agent自主执行 | 无方法配额、额外确认、工具白名单扩充/收窄或脚本安排；cmd转义修复不替Agent选工具；PASS |
| 优先Pi复用 | 原统一Pi1.4.0和Interface v3业务子集、owner/profile不变；没有新Runtime、SDK对象/方法覆写、加载器替换、包补丁或导入白名单变化；测试peer只是合成外部协议对端；PASS |
| 减少人的操作 | 用户正常使用不新增安装操作/机器身份/逐项普通读取审批；维护中npm override不成为产品流程；PASS |

## 命令、证据与可访问性

独立执行根为本目录，工具链 `export PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH`，Node25.9.0/npm11.12.1。

| 命令/检查 | 结果及本地可访问证据 |
| --- | --- |
| git archive固定候选；git diff基线..候选；git diff --check；status | 源无写入、最终干净；最终字节清单final-candidate-manifest.json |
| 解压全部15个.gz，逐一SHA256和长度比较manifest | 全匹配；[manifest-verification.json](review-output/manifest-verification.json)，解压原文均在review-output/ |
| npm ci --ignore-scripts | exit0，413包；[日志](review-output/independent-npm-ci.log)、对应.exit |
| npm ls cross-spawn及Pi/Pi-AI/Pi-MCP/MCP；扫描所有包清单 | 仅一个cross-spawn7.1.0；[解析](review-output/independent-resolution.log)、[实例扫描](review-output/independent-cross-spawn-instances.json) |
| 官方tar SHA512+全部文件/额外文件比对 | 5包全部一致；[independent-package-bytes.json](review-output/independent-package-bytes.json)，官方tgz和上游源码diff保留 |
| node --test tests/cross-spawn-compatibility.test.ts tests/sdk-network-compat.test.ts tests/agent-sessions.test.ts tests/service-connection-google.test.ts tests/local-asset-mcp.test.ts tests/service-connection-mcp.test.ts tests/sdk-mcp-loader.test.ts | exit0，100/100，0fail/cancelled/skip；[精确七文件日志](review-output/independent-exact-seven.log)，相关真实peer/native/events保留副本.local。此前探索命令含三个不存在路径，实际64项另保留，补跑36项另保留；最终精确七文件100项是本报告计数依据 |
| npm run typecheck；npm run check:agent-sessions | 均exit0；independent-typecheck.log/exit、independent-boundary.log/exit |
| npm audit --audit-level=high --json | exit0；[independent-audit.json](review-output/independent-audit.json)及.exit，critical/high0/moderate2 |
| GitHub/read official advisory及upstream compare/run/jobs | 全部独立成功读取；online-source-0..3.json及npm元数据归档；官方URL见上文 |
| GitHub读取远端53990ce manifest及affected.log.gz | manifest逐内容一致；通用fetch对gzip报非UTF8后使用fetch_file encoding:base64成功，解压9394字节，与本地逐字一致，SHA256 dc997d44e35537a8a0320a3c751dbfd7b7b432e6ed00178859b6e5a074226281；remote-*证据保留 |

固定证据本地全部可读，关键远端持久副本也由复核者亲自读取，不只依赖PM访问断言。最终文档增量未改压缩证据，因此旧远端固定证据仍有身份对应关系。本报告和独立新增实跑证据目前保留本专用目录，PM接收后须按工程规范确认报告/必要证据的持久副本及访问；不得销毁唯一副本后称交接完成。本复核不写GitHub评论、不提交/合并、不修改固定源码。

## 尚未到阶段的检查

完整 `npm run check`/构建尚未在本次独立复核执行；由PR实际head的既有全量Check执行。PR actual-head Check、按授权squash合并、main push Check、OpenSpec归档/回执/结案均待PM取得实际证据。当前独立PASS仅表示本候选可进入PR，不替代这些步骤。运行服务/设备采用、真实模型质量和用户业务验收未发生，也不从本单工程验证推导。
