# #177 固定候选独立终审

**PASS（纯依赖维护独立复核）**，未发现需要修改候选的阻塞。此结论不表示工程结案或允许跳过后续 CI。

- 复核者：Codex `/root/issue177_final_review`，独立于候选全部作者；未参与实施，未改候选、依赖或 GitHub，未另派 Agent。
- 候选：`2493cbbc3b70a8d10cc33e5afcadc3b425099b73`；基线及复核时远端 main：`c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`。首尾 tracked/untracked 均干净。
- 基准：Issue #177 最新正文和领取评论 `7332566181`；候选 spec/result；远端 main 的 AGENTS、工程规范 v1.18、统一接入说明与本地字节一致。先保存 [独立预期](expectations.md)，再核候选。

结构化比较 482 个 lock packages 项：唯一运行依赖差异是 `node_modules/ws` 的 version/resolved/integrity 三字段，8.22.0→8.23.0。package.json、根锁声明、overrides、全部其他锁条目、官方 Pi/MCP 版本、产品源码、CI 与检查阈值均未变；23 个新增文件都在允许的维护记录目录。探索归档中的 8.23.1 不是最终锁或实际安装版本，临时根选择声明也未留在最终候选。

独立从 registry.npmjs.org 获取 9 个精确版本元数据和归档，逐一验证锁来源、SHA512 与安装文件；8 个 Pi/MCP 官方包共 **3231 个本包发行文件**、ws 19 个，全部一致，额外/缺失/字节变化均零。Pi 系列保持 1.4.0，MCP 保持 1.32.2。作者的 3698 是包含并重复计入嵌套依赖的安装树比较，不是发行文件数；本次未把它当作原包证明。这里只证明本次安装原包与无新增源码改写，不宣称整个既有适配层已全面合规。

父包实际解析都指向本候选的同一个 ws8.23.0：genai2.21.0 的 dependencies `^8.18.0`、openai7.19.0 的可选 peerDependencies `^8.21.0` 均兼容。node_modules 是物理安装目录；作者标准 npm ci 原输出已读取、原字节 hash 校验通过，独立实际安装/归档核验与运行验证互相印证。

独立重审计：基线 exit1，1 high/2 moderate；候选 exit0，0 high/0 critical/2 moderate。GHSA-37g9-w4hg-h9qr 的受影响范围为 `>=8.0.0 <8.23.0`，候选已排除。剩余两个 moderate 对象逐字段与基线相同，未削弱阈值或借此升级 Pi。

独立运行：真实 loopback WS 文本/二进制回显、客户端及服务端自动 pong、1000 正常关闭全部通过；原 Pi↔MCP 真实协议用例 16/16、ProjectAgent→本地 MCP→Host 的最小实跑路径 1/1 通过。作者 boundary/build 原输出与 92 总计（91 PASS/0 FAIL/1 SKIP）日志已校验并审阅；唯一 skip 是既有 `process.platform !== 'darwin'` 的受管 ordinary 测试。没有重复运行全量检查，也没有把本地 MCP in-memory 协议、合成 Provider 或 WS loopback 当作外部服务验证。

**UI Demo、产品截图及其用户确认门禁：有依据地不适用。** 根据实际完整 diff，未改变 UI、路由、产品配置、owner/profile、持久化、权限或用户操作；ws 的底层自动 pong 安全修复属于本单明确目标，正常消息/pong 路径独立实跑通过。不能仅凭“后端文件”免验，此处以三字段范围、源码零变化和运行证据共同核定。不影响 #168 自身的截图与产品验收门禁。

四原则专项通过（限本次变化）：Host 进行依赖环境治理；没有新增 Agent 步骤/专业判断控制；复用原 Pi/MCP Runtime 与公开 ws；没有新增用户步骤、确认流程或数据授权。Interface v3 及既有 owner/profile 不变，无新增内部接口例外或平行 Runtime。

回退可精确恢复基线的这三个锁字段，再在适当隔离/采用流程中执行标准 npm ci；无需业务数据回滚，不覆盖任何新增成果。回退将重新引入已知 high，只能作为有明确决定的故障处置，不能视作安全通过。本次未执行回退、部署、设备/服务切换或真实模型、账号、业务数据操作。

**后续门禁仍待执行：实际 PR head 的完整 Check（npm ci、npm run check、high audit）、授权合并、合并提交 main push Check、回填与关闭 Issue。** 本地检查或本报告均不替代这些步骤；不走纯文档 CI 快速路径。当前 Issue 保持 Open 是正确状态。

复核工具自身一次解析探针错误把 OpenAI 的 ws 当作 dependencies，exit1 原输出保留；随后按 dependencies/optionalDependencies/peerDependencies 查找重跑 exit0。它是检查脚本假设错误，不是候选失败或被抹去的产品 RED。

可追溯条目见 [matrix](matrix.md)，执行命令/退出码见 [commands](commands.md) 与 [原始记录](commands.jsonl)，摘要及文件完整性见 [manifest](manifest.json)。全部复核产物留于本目录，源码与固定证据只读；运行 fixture 和缓存位于本目录隔离根。复核完成后停止写入。
