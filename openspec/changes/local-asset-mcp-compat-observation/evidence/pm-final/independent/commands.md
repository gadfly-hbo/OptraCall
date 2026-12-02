# 终审命令与原证据

Node25.9.0/npm11.12.1，PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH。cwd为新只读候选树/workspace/OptraCall-168-pm-final-review。所有运行只用获准合成输入、loopback、synthetic keys；没有真实模型/账号/设备。

| 命令/动作 | 结果 |
|---|---|
| git worktree add --detach ... a36040c | 新固定树；不改PM工作树；raw/source-identity.txt |
| ec141→a360完整产品diff、d11→a360归档diff、规则/agent/lock等价核 | raw/final-delta.diff/changed-files/archive-only-files；全产品增量已读 |
| git ls-remote origin main PM分支 | 初次仅main；后续PM分支远端a191989一致，raw/remote-image-candidate.txt |
| cp -a --reflink=auto 原已核物理node_modules到新树 | 原包复用，未新安装/修改原安装 |
| npm run check:agent-sessions | 0；logs/boundary.log/exit |
| npm run build | 0；logs/build.log/exit；a360 clean；raw/build-binding.json |
| node probes.ts / scan-errors.ts / cache-probe.ts | 旧独立脚本只换新源/输出/候选身份重放，raw相应JSON与logs；旧证据不改 |
| node cancel-probe.ts | 0；实际mid-IO Abort及原reason对象；raw/cancel-probe.json |
| node --test --test-concurrency=2 tests/local-asset-mcp-observation-coverage.test.ts tests/external-settings-v2-ui.test.ts tests/local-asset-mcp-host.test.ts tests/semantic-context-runtime.test.ts tests/external-proposal-native-identity.test.ts tests/external-repository-facts.test.ts tests/agent-sessions.test.ts | 0；102PASS/0FAIL/0SKIP；logs/target-tests.log/exit |
| node ui-probe.ts | 0；真实dist/Host/API+明确synthetic native-history；25PNG/3联系表；raw/ui-evidence.json |
| 官方compare_archive+当前lock sha512+新安装逐字节 | 0；8包3231文件一致；raw/official-package-binding.json；原保全registry tar重用，不新安装 |
| a360归档原191载荷逐len/hash及manifest字节核 | 191/191；raw/prior-archive-binding.json；不复制不变81图 |
| npm audit --audit-level=high --json | 1；1high/2moderate；raw/audit.json/exit；#177独立阻断 |
| git diff --check ec141 HEAD -- src tests | 0；logs/source-diff-check.* |
| git diff --check ec141 HEAD | 2；logs/full-diff-check.*，原日志空白保全 |
| 只读PM full-check.txt | 原npm run check，4CPU[0,1,2,3]；观察时未结束，不是PASS；raw/pm-full-check-observation.json及原字节prefix |

本轮不重复全量，未改SDK/锁/阈值/断言或白名单。Host auth/settings/config运行根、node_modules、dist、测试缓存不在公开manifest中。旧失败/NOT_RUN保留，封存后不回写；全量最终结果后续另固定。

纯图a191归档：git diff a360 a191只25PNG+index；运行输入diff exit0；git show每张PNG对原件25/25字节一致，index len/hash一致。raw/image-candidate-binding.json为读回结果。
