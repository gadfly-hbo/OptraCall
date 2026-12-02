# #177 验证记录

当前本地验证完成，独立复核/PR/CI/main交付待执行。唯一产品差异是ws8.23.0锁叶子；正式候选SHA见工单回执。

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
| 独立/PR/main | PENDING，不提前PASS | 工单后续回执 |

兼容命令：`node --test --test-concurrency=2 tests/local-asset-mcp.test.ts tests/local-asset-mcp-runtime.test.ts tests/local-asset-mcp-host.test.ts tests/semantic-context-runtime.test.ts tests/agent-sessions.test.ts`。标准npm/boundary/build/audit原输出、原始字节hash见evidence/raw-index.json；gzip解压为原输出。用例的合成Provider/loopback不冒充真实模型/平台验证。

未运行真实模型/账号/用户设备，未改#168功能。完整全量验证由本PR的实际head Check执行，不能把本地92用例替代全量CI。
