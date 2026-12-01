# Issue #166 R1 返工 · 非作者轻量档预检

2026-12-01 · 实际复核者：`SDD·TDD 独立复核者`，独立于全部候选作者。本文是 R1 差异范围内的作者侧轻量预检，不是 PM 最终复核。

## 固定范围

- 候选：`a4a6dba6e77ae4aad3636b639253a2cfd4a39cce`；返工起点 `9ef54c72c72ae61e38fbba3db490e93afaaab98a`；base/main `07c038dd228deacb35d3be64e1e9dace0f92f959`。
- 差异 9 文件：2 源码、1 测试、3 证据日志、spec/tasks/result。package/lock/CI、`verified-state.ts`、`github-host-read.ts` 零差异。
- 预期只沿 PM 首审 R1 与返工要求；未重跑首轮五组变异或全量冻结基准。
- 结论：**PASS，可二次交 PM；阻断 0，应修 0。** 条件为完整检查结果、ready UI 与最终 SHA 回执补齐。

## R1 矩阵

| 条目 | 预期 | 实际链路 | 独立证据 | 结论 |
| --- | --- | --- | --- | --- |
| 真实原连接 canonical404 | 首笔seq0 ready | `github-host-read` 404→`service_evidence_missing`→`server` `mapRejection`→`cloud_evidence_missing`→connector SHA门→`[]` | 6/6重跑＋变异①只杀canonical404 | PASS |
| canonical200 | ready | 空树200直读 | 重跑PASS | PASS |
| normal基线 | ready | 原fixture非canonical空树200 | 重跑PASS | PASS |
| other404 | 拒绝 | SHA≠canonical重抛→verified-state null | 重跑PASS＋变异②只杀other404 | PASS |
| canonical401/403 | 拒绝 | `service_oauth_expired`/`service_scope_missing`→非absence | 重跑PASS | PASS |
| seq0非绕过 | state.seq=0且读genesis | 测试断言seq===0；parent tree/previous为空强制seq0 | 代码链＋两变异 | PASS |
| 任意Error/404不放行 | 两道门承重 | mapRejection只转service missing，SHA门独立 | 变异①②均证明 | PASS |
| CAS/撤权/UNKNOWN | 不退化 | 183/183受影响回归 | 独立重跑183/183 | PASS（受影响范围） |
| RED真实性 | 仅canonical404失败 | `r1-host-red.log`位于本轮新增测试 | 变异①复现相同形状 | PASS |
| 历史不追改 | 首审FAIL/旧预检/NOT_RUN保留 | result标“历史”，R1未覆盖不改写 | diff核读 | PASS |

## 实测与变异

独立实跑，汇总日志均在本目录：

- R1真实Host六对照 **6/6 PASS**：[r1-host-rerun.log](r1-host-rerun.log)。
- pull回归 **37/37 PASS**：[pull-regression-rerun.log](pull-regression-rerun.log)。
- 受影响回归 **183/183、0 skipped**：[affected-rerun.log](affected-rerun.log)。
- `npm run typecheck` PASS：[typecheck-rerun.log](typecheck-rerun.log)。
- 变异①：server回调退回普通Error/code → 5P/1F，只杀canonical404：[mutation1-plain-error.log](mutation1-plain-error.log)。
- 变异②：connector去掉canonical SHA门 → 5P/1F，只杀other404，401/403仍拒绝：[mutation2-any-404-empty.log](mutation2-any-404-empty.log)。

隔离副本用文件备份还原并逐字节确认；候选源码工作树始终clean。

## 非阻断线索

1. `tests/external-cloud-preserve-host.test.ts:362` 原 `route.includes('/git/trees/')` 不够精确。主会话已按建议改为具体树SHA断言，单独提交 `a537c41aba599e7d1ac9e4208625e096bb76d6d7` 并重跑6/6。
2. 真实缺 ref/commit/blob 的诊断 reason 会从 `state-ref-unproven` 收敛为 `state-ref-missing`；仍 ready:false 且属固定枚举，与既有 `mapRejection` 合同一致。
3. `*.log` 被 `.gitignore` 忽略；主会话须对新日志显式 force-add。

## 边界

未执行全量 `npm run check`（主会话后台运行）、PR/CI/用户截图确认或真实平台验收。真实GitHub首登、模型/业务资料/设备仍NOT_RUN；依赖审计由#171独立跟踪。本结论不替代PM最终复核。
