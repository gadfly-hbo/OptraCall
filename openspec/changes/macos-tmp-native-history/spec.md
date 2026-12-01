# macOS 系统别名下原生历史读取 · Issue #169

范围依据：[Issue #169](https://github.com/gadfly-hbo/OptraCall/issues/169)、总单 #165 及二审接收记录。原基线 `07c038dd228deacb35d3be64e1e9dace0f92f959`，原交付 `21cdfb85db9ea6668fb2fdd0bb0ed234059c309e`，返工续接 `caaa40790bd82575b91113e8dda798f4ba68268a`。旧首审/失败/返工和完整检查超时记录保留。

## 可观察结果与任务

- N01：仅真实 darwin 的精确 `/tmp`→`/private/tmp`、既有 `/var`→`/private/var`可作为系统链接祖先；普通物理目录正常。判别 helper 不接收产品用户身份或权限输入。
- N02：非 darwin 或不在两条精确路径内的链接先拒绝，不为判断拒绝而解析目标。精确系统路径仍核 realpath，不匹配不打开 native 文件。
- N03：原 O_NOFOLLOW、单链接、ino/dev/size/mtime/ctime、预算、JSONL/父链及不可变读取保持。继续复用原官方 Pi 公共解析和内存投影，不打开/迁移/修复 JSONL。
- N04：永久回归走真实 reader 的受控平台/文件系统分支；官方 SDK 函数与底层 FileHandle 保持原实现。单测/模拟不能替代 macOS 真实安装、Host 重启、Task 观察恢复和交付登记。
- N05：在获准 Mac 环境核两条系统别名及原 Task 的保存/重开/观察/准备建议/声明交付，记录运行身份；无授权时保持 NOT_RUN，不部署设备或调用真实模型。
- N06：Linux 对应回归、适用完整检查、非作者复核、Git/CI 与用户适用确认按工程规范完成；待执行不提前标 PASS。

## 范围与产品原则

允许仅原 native 历史适配、直接测试和本记录；必要原错误映射沿原 Task 路径。Interface v3 的 owner/profile、生命周期、工具与权限不变，不改 `agent-sessions.ts` 或新建会话机制。Host 管文件环境与保护；Agent 专业运行不变；原 SDK/MCP 版本和官方对象不改；用户不新增手工路径迁移或技术配置步骤。

不放开用户可控链接、软链家目录、硬链接，不以 realpath 全局归一替代安全检查；不改账号/会员包/云接单权限或业务原件。原生权限判断仅用进程平台和实际 fs 结果，测试使用专用 Node 子进程的公开 module mock：先按真实平台/fs加载原 reader 与 SDK，再以固定 literal query URL加载产品 reader 新实例；SDK缓存绑定与真实文件句柄不改，模拟平台仅该子进程可见，不修改共享进程或系统目录。

没有新增布局/样式/业务交互设计，设计 Demo 沿现有任务页，无需另拟。原 Task 观察/交付恢复是用户可见效果，真实路径并非“不适用”；PR 前截图是否适用仍由完整候选独立复核按实际影响核定。未获得 Mac 真实路径/适用确认前不以“纯后端”豁免。
