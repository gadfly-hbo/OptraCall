# Issue155 独立 receiver/原 connector 复核证据

固定候选1098159e61035c0c80eb6e7c3b313932792c5b58：FAIL。正常Host personal classic404丢码阻断NR02；可信rejected终局仍阻止原Task内部工作NR23。273项定向测试为局部验证，不能覆盖这两个真实工程反例。

后续固定32aefd06ad9f898917620fbeb64840ee249a5857：NR02修正后，正常personal完整链贯通；NR23仍FAIL。后续终态guard修复不包含在本报告中。旧3459与6d67 FAIL不变。

所有运行只使用合成账号/本地Provider/MCP/HTTP及真实本地Git objects/CAS。签名、ruleset、App安装、run/job/log等平台事实是合成；真实账号/模型、Actions安装/权限/保护/ref设置、额度及本产品专用App自动签名均NOT_RUN。公开App签名实例只证明平台身份形状，不替代实际安装。

`checkpoint-1098159`含report/matrix/独立probe/必要原始输出；`followup-32aefd/typedfacts.json`给出不含native transcript的正常主链事实。`original-3459`、`original-6d67`保留旧失败；platform目录保留官方公共资料、固定源码和公开commit API。没有auth.json、privatekey、应用native、Provider完整消息或真实业务数据。源码fixture内的SYNTHETIC字面量只为本地协议占位。

复现：在各probe目录内把对应候选detached checkout置于`worktree`，只读复用该候选标准npm安装（node_modules位于checkout自身，Pi1.4.0只读内部loader依赖该安装布局）；Node25.9.0。先核spec/tasks/Demo冻结身份。执行`node receiver-cases.ts`、`node pull-cases.ts`、`node receiver-concurrent.ts`。正常主链执行`REVIEW_PROTECTION_MODE=classic node normal-host-chain.ts`（109）或`node normal-host-chain.ts`（32personal）。fixture只创建自身`tmp`并限制到本地HTTP；不得将SYNTHETIC token替换为真实凭据运行本包。它不会访问真实GitHub。主链对NR23故意期待实际409以继续验证取消链，report/matrix仍将它判FAIL。

完整原始路径与公开副本映射保留在父任务指定私有证据根的`public-export-map.json`。本包清单与SHA256见manifest.json。原始初次probe错误与完整合成本地现场由父任务指定私有证据根保留；未伪装成产品失败。
