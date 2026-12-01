# Issue #169 · PM 接收检查点

本记录是二审接收后的工程检查点，不是已合并或真实 Mac 验收结论。

PM 从返工候选 caaa407 独立分支续接，原 Qoder 分支/工作树和首审记录保留。返工把别名判断提成纯函数且增加6项单测，但尚无入口级证明；重构还使非darwin/普通链接也先 realpath。PM 接收后不再第三次退回。

修正仅恢复 realpath 前的进程平台与精确系统路径守卫；原 helper 与所有文件/JSONL保护保持。新增测试运行实际 reader 转译的产品模块，仅控制该模块的平台/fs输入；SDK公共函数和实际文件句柄未替换。真实 Mac 用例单列条件执行。

## 已执行

- 在受控 darwin 文件系统上执行原 main reader：目标 `/tmp`成功读取失败；相关/tmp调用/预算到达断言也失败。此是确定性分支反例，不是 Mac 实机失败。原输出/命令及输入摘要见 evidence/pm-checks.json。
- 在 caaa407 执行 reader 用例：4 PASS/2 FAIL/2 Mac SKIP，两个 FAIL 分别检出拒绝平台/用户路径仍解析链接目标。修后 GREEN。
- 修后四文件定向：25项，23 PASS/0 FAIL/2 SKIP；两项为真实 macOS `/tmp`、`/var`，不是已验证。普通 Task native 追加/损坏、原 Pi 声明交付的合成 Provider/文件路径在该组内通过，不冒称 Mac 的真实Task路径。
- tracked 实现与 evidence 中 sourceSha256 对应；公开输出只含合成材料，不含用户报告原会话/凭据/私有业务资料。图工具不可用，以已知文件及 rg 核对。

## 待执行与限定

- 完整 npm run check、非作者完整候选复核及固定候选远端读回随后补记；原 Qoder 完整检查超时保留，不写成通过。
- Mac 两条真实系统别名、Host重启后的原Task观察/交付链仍 NOT_RUN；未启动/部署 Mac 服务，未调用真实模型或使用真实业务数据。单元传入 darwin 不是 Mac 验收。
- PR/实际head CI/main push CI/合并和工程结案尚未执行；不创建第三次领取。
- 回退沿当前任务提交 revert；无数据格式迁移，不恢复旧业务副本覆盖新增成果。

## 后续：初始PM检查点的边界门禁失败与测试接缝修正

上节及pm-checks.json属于固定a8c4bee的初始VM检查点。该候选完整check在check:agent-sessions即FAIL：新增测试的createRequire与SDK直接import不是批准入口，tests/build未执行。原完整失败输出和独立报告保留，不能将定向GREEN冒称完整通过。

不改checker、不加白名单；最终测试改为标准Node隔离子进程。先literal import批准的原native reader，真实平台/fs下加载并缓存官方SDK；再用公开mock.module替换该子进程后续fs导入，以固定literal query URL加载同一产品reader新实例。预加载reader仍从真实fs得到ENOENT、受控实例读取准确合成native并验证未改字节，证明已有缓存绑定未被替换。平台模拟仅该子进程、SDK对象与真实文件句柄不改。没有新增SDK reader/Runtime或模块loader能力。

最终子进程夹具对原main再次实跑：3 PASS/3 FAIL/2真实Mac SKIP；对caaa：4 PASS/2 FAIL/2 SKIP；修后6 PASS/0 FAIL/2 SKIP。原main目标/tmp的失败来自真实reader的session_history_unavailable，不是缺export/import错误；另外两失败为无法经过/tmp接受路径的realpath/预算断言。caaa两失败准确为拒绝平台/用户路径时多解析目标。原输出及最终源摘要见evidence/pm-child-checks.json。原基线和caaa诊断只在.local副本调整导入相对路径/fixture reader literal路径，业务函数与断言不改。

新的check:agent-sessions通过；产品修正相对a8不变。新固定候选的完整check和非作者测试delta重验继续，Mac原Task/适用截图/PR/CI/合并仍待，不能以平台模拟关闭这些项。
