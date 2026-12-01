# Issue #166 · 结果与证据索引

状态：实施中。固定验收见 [spec](spec.md)，进度见 [tasks](tasks.md)。

## 当前身份

- 基线：`07c038dd228deacb35d3be64e1e9dace0f92f959`
- 分支：`work/qoder/issue-166-cloud-receiver-init`
- 领取评论：`https://github.com/gadfly-hbo/OptraCall/issues/166#issuecomment-7300813176`
- 开工 UI 阅读：[回执](evidence/reading/receipt.md)

## 验证记录

环境：本机 macOS arm64，Node `v26.3.0`；依赖由 `npm ci` 按现有锁文件安装。全部平台请求均为 fake fetch、内存云或本地合成 Host，不访问真实 GitHub 写入。

| 阶段 | 实际命令/范围 | 结果 | 原始日志 |
| --- | --- | --- | --- |
| RED | `node --test tests/cloud-work-receiver-rest.test.ts tests/cloud-work-receiver-readiness.test.ts tests/cloud-work-receiver-entry.test.ts` | 45 项中 41 PASS、4 FAIL；canonical REST 404、原 connector、首次状态及 CLI 分类按预期失败 | [red-core.log](evidence/verification/red-core.log) |
| RED | `node --test --test-name-pattern='I166: settings exposes' tests/external-cloud-preserve-host.test.ts` | 1 FAIL：`core.github.repositories` 实际为 undefined | [red-settings-host.log](evidence/verification/red-settings-host.log) |
| GREEN | 同 core 三文件 | 45/45 PASS | [green-core.log](evidence/verification/green-core.log) |
| GREEN | `node --test tests/external-settings-v2-ui.test.ts` | 7/7 PASS；加载零 POST、点击一次才 POST、无仓库不显示 | [green-settings-ui.log](evidence/verification/green-settings-ui.log) |
| GREEN | 同 settings Host 定向测试 | 1/1 PASS；GET settings 零证据读取 | [green-settings-host.log](evidence/verification/green-settings-host.log) |
| 受影响回归 | `node --test tests/cloud-work-receiver-*.test.ts tests/external-cloud-preserve-host.test.ts tests/external-cloud-pull.test.ts tests/external-cloud-pull-host.test.ts tests/external-settings-v2-ui.test.ts tests/external-dispatch-ui.test.ts` | 177/177 PASS，0 skipped | [affected-regression.log](evidence/verification/affected-regression.log) |
| 类型 | `npm run typecheck` | PASS | 本记录命令与退出结果 |

组件 RED 首次运行还暴露既有测试遍历重复节点（16 个重复 select），已将计数改为存在性断言；该夹具现象不冒充产品 RED。有效 UI 缺陷 RED 来自真实 Host DTO。原始组件日志保留在 [red-settings-ui.log](evidence/verification/red-settings-ui.log)。

完整 `npm run check`、真实产品 UI、非作者预检及真实 GitHub 联调结论尚未取得，后续分别记录。

## 未授权／未验证

- 真实目标仓 workflow 安装、权限/保护变更、真实 Issue/评论写入：未授权，NOT_RUN。
- 真实模型、私有业务资料、设备启停部署及完整外派产品试用：未授权/未到阶段，NOT_RUN。
