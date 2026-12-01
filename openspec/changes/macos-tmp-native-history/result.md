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
