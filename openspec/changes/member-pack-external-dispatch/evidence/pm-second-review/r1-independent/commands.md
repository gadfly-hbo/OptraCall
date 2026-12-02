# 执行记录

工作树：`git -C /workspace/OptraCall worktree add --detach /workspace/OptraCall-176-r1-independent 1d8ef0ddda33102fdca8c1bf57c73c80d0e36293`。原仓库、冻结树、首审证据只读。

统一 Node/npm PATH：`/workspace/scratch/visual-ci-toolchain/bin`（Node25.9.0/npm11.12.1），浏览器 `/usr/bin/chromium`，Playwright `/opt/codex/cua_node/lib/node_modules/playwright/index.mjs`。所有 mjs 探针从独立树 cwd 执行，以完整路径引用候选原组件。运行日期2026-12-02 UTC，主要行为08:13–08:27Z；截图文件mtime与日志时间可复核。

| 命令/脚本 | 结果/原输出 |
| --- | --- |
| npm ci --ignore-scripts | exit0；npm-ci.log |
| npm run build | exit0；build.log，实际stamp候选1d8ef0d |
| node scripts/product-host.mjs（证据根scripts目录的同名脚本） | 41079独立真实Host，局部fetch仅将GitHub MCP映射本地合成上游，其余外部地址拒绝；raw/product-host.log |
| node scripts/demo-review.mjs | exit0，冻结HTML直接只读渲染+操作，raw/demo/30原图及observations |
| node scripts/product-review.mjs | exit0，六布局App取消重开实证；首轮catalog无metadataFingerprint导致visibility unknown，不能当private正例；raw/product/截图/DOM/ui-observations |
| node scripts/audit-probe.mjs | exit0；起点audit恒true无unknown cancel，0新comment/body，raw/audit-probe/observations.json |
| node scripts/audit-unknown-cancel.mjs | exit0；原类取新comment/body，产品FAIL，raw/audit-unknown-cancel |
| node scripts/audit-race.mjs | exit0；第5次失权仍回/存新delivery文件名，产品FAIL，raw/audit-race |
| node scripts/migration-probe.mjs | exit0；真实Pi高权→deny-detail准确旧work拒读，raw/migration-r2 |
| node scripts/sdk-ui-flow-attempt1.mjs | exit1，用错绑定按钮名，fixture错误，raw/sdk-ui-flow.log和raw/sdk-ui保留 |
| node scripts/sdk-ui-flow-attempt2.mjs | exit1，合成catalog缺metadataFingerprint，正确命中visibility drift保护；raw/sdk-ui-flow-r2.log、raw/sdk-ui-r2保留 |
| node scripts/refresh-fixture.mjs | exit0，原公开catalogServiceTools生成准确信任目录并经Host重绑，raw/fixture-refresh.log；无改包/改方法 |
| node scripts/sdk-ui-flow-attempt3.mjs | exit1，新task继承原project固定旧配置未命中Provider，后claim正确拒绝未发布工单；raw/sdk-ui-flow-r3.log、raw/sdk-ui-r3保留 |
| node scripts/sdk-ui-flow.mjs（最终第4轮） | exit0，显式configurationId，真实Pi五工具成功；raw/sdk-ui-flow-r4.log、raw/sdk-ui-r4 |
| node scripts/ui-focus-epoch.mjs | exit0，6布局focus/inert/tab/Escape PASS；取消丢稿/旧标题退役提示/390溢出FAIL，raw/ui-focus |
| node scripts/policy-ui.mjs | exit0，原授权UI6布局，raw/product/*policy* |
| node scripts/revoke-capture.mjs | exit0，Host有限cancel1次及403 resume；第一批图抓中loading，原图保留；raw/revoke |
| node scripts/revoked-settled-ui.mjs | exit0，明确等遮蔽标题后6布局截图/DOM；raw/revoke-settled |
| taskset -c 0-3 node --test tests/member-pack-external-dispatch.test.ts tests/member-operations-pack-store.test.ts tests/member-operations-pack-host.test.ts tests/member-operations-pack-ui.test.ts tests/external-agent-port.test.ts tests/external-agent-port-v2.test.ts tests/external-agent-port-host.test.ts tests/external-cloud-pull.test.ts tests/external-cloud-pull-host.test.ts tests/external-cloud-preserve.test.ts tests/external-cloud-preserve-host.test.ts tests/external-resume.test.ts tests/external-resume-v2.test.ts tests/external-resume-host.test.ts | exit0，148PASS/0FAIL/0SKIP；raw/focused-tests.log |
| taskset -c 0-3 node --test tests/external-dispatch-v2.test.ts tests/external-work-v2-protocol.test.ts tests/external-work-v2-ledger.test.ts tests/cloud-work-receiver-cas.test.ts tests/cloud-work-receiver-protocol.test.ts tests/cloud-work-receiver-idempotency.test.ts | exit0，65PASS/0FAIL/0SKIP；raw/v2-protocol-tests.log，补齐AC12非重复跑148 |
| npm run check:agent-sessions | exit0，raw/check-agent-sessions.log |
| npm audit --audit-level=high --json | exit0，raw/npm-audit.json，0high/critical+2moderate；未改包 |
| official-integrity（只读首审封存registry归档） | 8包3231文件SRI/逐文件一致；raw/official-packages/comparison.json |
| git diff --check base...HEAD | exit2，新增tests/member-pack-external-dispatch.test.ts:933尾空行；非功能项 |
| git status --short | 空，tracked源/测试/spec未变 |
| npm run check | NOT_RUN，已与PM协调留修正后最终组合一次执行；不沿用首审完整PASS |

仅14份长期测试和6份协议测试两组顺序执行；未与完整check重叠。无工具可用性阻塞被误记成目标门禁PASS。HTTP导出已移除合成cookie/authorityToken/密钥；live运行根不入manifest。除本目录外未写报告、日志、截图或探针。工作树安装缓存与忽略构建产物是运行必要文件，不改tracked产品。
