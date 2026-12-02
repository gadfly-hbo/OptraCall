# #177 验证记录

当前本地验证及独立复核PASS，PR实际head全量CI/main交付待执行。唯一产品差异是ws8.23.0锁叶子；正式候选SHA见工单回执。

| 检查 | 实际结果 | 原证据 |
| --- | --- | --- |
| 原锁审计 | exit1，1high/2moderate | evidence/audit-before.json |
| 最小锁变化 | 仅node_modules/ws三字段，8.23.0精确 | evidence/lock-diff.json |
| 标准采用 | npm ci --ignore-scripts --no-audit exit0，实际ws8.23.0 | evidence/npm-ci.txt.gz、installed-ws.json |
| 原SDK | 原安装目录含嵌套依赖比较3698对象全部字节相同（非官方发行文件计数） | evidence/sdk-unchanged.json |
| 受影响既有用例 | 92总，91PASS/0FAIL/1原条件SKIP | evidence/compatibility.txt.gz |
| 边界/完整构建 | exit0，不改检查或白名单 | evidence/boundary.txt.gz、build.txt.gz |
| ws真实本地API | echo/自动pong PASS，无外部服务 | evidence/ws-smoke.mjs、ws-smoke.json |
| 新审计 | exit0，0high/critical，保留2moderate | evidence/audit-after.json |
| 独立/PR/main | 独立复核PASS；PR/main CI待执行 | 工单后续回执 |

兼容命令：`node --test --test-concurrency=2 tests/local-asset-mcp.test.ts tests/local-asset-mcp-runtime.test.ts tests/local-asset-mcp-host.test.ts tests/semantic-context-runtime.test.ts tests/agent-sessions.test.ts`。标准npm/boundary/build/audit原输出、原始字节hash见evidence/raw-index.json；gzip解压为原输出。用例的合成Provider/loopback不冒充真实模型/平台验证。

未运行真实模型/账号/用户设备，未改#168功能。完整全量验证由本PR的实际head Check执行，不能把本地92用例替代全量CI。


## 固定2493候选非作者终审PASS

[独立报告](evidence/independent/report.md)/[矩阵](evidence/independent/matrix.md)通过，复核者未参与实现。直接registry核8个Pi/MCP+ws9归档与实际安装逐文件一致（官方Pi/MCP3231文件，ws19），父依赖/可选peer范围兼容；独立WS文本/二进制/双方pong/1000关闭、原Pi↔MCP16/16及原ProjectAgent→本地MCP→Host1/1均通过，high0且2moderate与基线相同。实际完整差异核定UI/Demo/用户截图不适用，四原则/统一Runtime不变。

独立原件按manifest.reviewArtifacts逐对象len/hash保全，原探针假设错误及修正重跑保留。此后仅归档/进度更改，与2493运行锁/代码无差异；最终元数据核定见工单。PR实际head全量Check、合并及main push CI待执行，不以这些本地结果替代。
