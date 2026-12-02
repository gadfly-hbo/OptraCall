# PR182 首轮CI失败与测试合同更新

固定失败候选Q `78323d2430c1a50f0cc3d6ca67005136a87759d2`，实际PR Check [46899894041](https://github.com/gadfly-hbo/OptraCall/actions/runs/46899894041)，job143526281511。原全文[pr-ci-first-failed.log](pr-ci-first-failed.log)为GitHub插件读回的原UTF8字节；753400B、SHA256 c38038836fb71715a3e6013d6cbb8d630f9dd1e082891bc051bdfbce7b3c566a。实际4473 total／4270 PASS／1 FAIL／202 SKIP，npm run check exit1，构建及高危审计尚未执行；不能记为通过。

唯一失败为tests/external-task-layout.test.ts RU2-09：它断言“frozen v0.2 shell rail is 180px in task view”。本Issue用户已明确要求以战略公共252px统一全站，旧Demo保留但公共180例外被此次决定替代。不能为旧断言恢复已取消的路由差异；应按当前合同维护回归。本次只更新这份既有测试及人读记录，产品CSS/TS/TSX、构建脚本、依赖、配置、冻结件均不改。

- 保留原测试，改前在Q运行同一RU2-09得到真实AssertionError，[ru209-before.log](ru209-before.log)。
- 原RU2-09改为检查公共252px，同时新增禁止Task路由单独设置导航flex/width的反向保护；原四入口tab、归属横条和1024折叠步骤两列断言全部保留。文件头注明原180来源与Issue181更新依据，RU2-08的标记断言仅更新旧180说明文本。
- 原整文件10项全部通过，[ru209-after-full-file.log](ru209-after-full-file.log)。不是删掉测试或放宽成任意宽度。
- 隔离CWD复制更新后的同一测试（正常Node25、原锁esbuild，仅选择RU2-09），不改产品工作树；正常读取original main9cb的workspace-visual.css，保留旧Task180覆盖时命中反向断言而失败：[baseline-main-180.log](baseline-main-180.log)。把公共252改为200时命中正向断言而失败：[wrong-common-200.log](wrong-common-200.log)。两对照均实际AssertionError，非导入/fixture失败；两种错误仍被检出。

原用户确认[7348142661](https://github.com/gadfly-hbo/OptraCall/issues/181#issuecomment-7348142661)绑定C3产品与Q；产品与所有构建输入未变，实际产品截图/独立UI结论可沿用，须由非作者核定本次测试及记录更新后再合并。新PR head全量CI需重新成功；原失败永久保留，不用绿色重跑抹掉。本记录不提前写CI或合并已完成。
