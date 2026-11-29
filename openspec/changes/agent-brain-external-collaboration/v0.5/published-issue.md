# Issue #155 · 任务市场一期 v0.5

**当前状态：用户已确认 v0.5 完整包，已按用户新指令更新同一 Issue，开放其他 Agent 领取实施。** PM Agent：Codex（本会话 `/root`），发单账号：仓库所有者 `gadfly-hbo`。当前尚无 v0.5 有效领取；以本单发布后的实际领取／交回评论更新归属。

用户最新原话：“明白了，上述**v0.5 完整确认包，确认，可以更新发布到同一issue供其他agent领取**”。本指令解除旧二审后暂停，覆盖旧正文及 v0.5 准备快照中“由 PM 接手、不再外发”的实施归属；产品目标与验收以此次确认的三件为准。**旧 v0.3 二审仍为 FAIL，没有被改成通过。** 本次是用户批准范围变更后的 v0.5 实施交接，旧审次和失败证据保留；交回后余下问题按现行终审规则由 PM 接手，不自行安排后续再次转派。

## 1. 固定确认件与续接基线

确认包完整提交：`7cc59ea57d16848667d3f743d37c743dfb5650d1`，准备分支 `codex/issue-155-v05-confirmed`。**固定提交上的三件是本轮共同验收基准；不可只读原 Issue 摘要、旧 v0.3 文件或原作者测试。**

| 确认件 | SHA-256 |
| --- | --- |
| [spec v0.5](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/spec.md) | `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c` |
| [任务清单 v0.5](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/tasks.md) | `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703` |
| [可点击 UI Demo](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html) | `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25` |

演示入口：[下载固定版单文件 HTML](https://raw.githubusercontent.com/gadfly-hbo/OptraCall/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html)，下载后在浏览器打开，或从本地静态服务器打开。全部为显著标记的合成原型，不连接真实 GitHub／MCP／账号／模型；真正关闭浏览器后不运行云端接单服务。[体验指南与实现映射](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/demo-guide.md)。

- 最新已核 `origin/main`：`418a8f8a2d6c627cd1984a4e87924b1349228bb2`；领取和最终集成前须重新 fetch 核对。
- 原产品续接候选：`2f6907bd0becb7d72ad52187259f051c2e1875a3`；旧分支 `work/qoder/issue-155-agent-brain-external-collaboration` 不改写。
- 二审记录基线：`7dbfee3fd09915c9209aef3a720ac53ecee0f0ef`。本确认包在该提交上只新增文档／原型／原始证据，产品代码仍与原候选一致，并已包含上述 main。
- **领取方从本固定确认包提交另建独立任务分支／工作树，续接已有实现。不要只从 main 重做，也不要抢写旧 Qoder 分支。** 最新 main 若前进，保留续接身份，再整合并重验受影响范围。

三件和原 manifest 中“待确认／未推送／不写 Issue”、P05/P06 未勾选等保留确认时原字节；P05 现已满足，P06 以本次发布及远端回读登记为准。不是要求用户再次确认。E01–E12 与全部 AB 工程验收仍待执行。[本次确认、归属和边界登记](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/publication.md)。

## 2. 目标和本期范围

OptraCall 管好战略、目标、项目及成果反馈和资产经验闭环；原六类合格 Task 可自行完成，也可把获准工作片段交给外部 Agent。名称统一为“任务市场一期”。

1. **内部完成始终可选。** 即使 Agent 推荐外派，用户仍可在 OptraCall 内完成；保留原 owner/native、工具、Task/Case 来源、原报告和草稿。外部连接未配也可内部继续，不能强迫发 Issue 或虚报完成。
2. **内部本地资产 MCP。** 标准 MCP 查询／准确正文／来源／语义图／分析 Skill 同包参考，复用原 Store／准入／Pi 公开机制，Host 自动管理服务，Agent 按需自主调用；不强制先查资产、不另建资产库／Runtime、不改官方包。读取与 Skill 执行分开，执行仍走原 Pi。本期第三方不访问资产 MCP。
3. **GitHub Issue 通用外派。** 原 Agent 准备准确目标、片段、禁做、验收、可信账户、确切外发材料、期限和额度；用户确认后发布。外部 Agent 仅用 Issue 说明和获准摘录／文件执行，无 WorkBuddy 或云资产 MCP 也能闭环。内部可读不等于可外发，允许零摘录。
4. **GitHub 侧云端自动确认领取和收件。** 已就绪的受审 GitHub Actions 接单器在 OptraCall 离线时仍能裁定唯一有效领取、登记明确开工和交付。领取与开工分开；云端是 work/revision/claim/epoch/lease 唯一权威，先可信持久登记再回执；不执行外部提交代码、不跑模型、不上传原资产库、不作业务验收。正式就绪前必须证明 CAS／写者控制／受审来源及恢复，不凭机器人名字或一条评论认定有效。
5. **本地手动一键拉取。** 默认启动、打开页面、焦点／网络恢复、计时器均不自动查进展。点击一次做有界读取，可取消、去重；显示上次成功时间和非实时快照，失败保留原状态／时间。恢复后再点击；本地关闭不影响云端接单，晚拉取不把云端按时正式接受的交付改判迟到。
6. **交回原 Task 闭环。** 云端登记、本地真实字节保全、原 Agent 专业核验分开。原 Agent 必须真实读取交付正文，按接受／补充／不接受使用原工具保存并续接；外部自报完成、关 Issue 或文件保存不等于业务通过。拉取本身不调模型；明确许可后，拉取新交付才可另启原 Agent 核验，仍受 busy／暂停／当前资格约束。本地控制请求也须与云端确认分开，后续手动拉取匹配确认，不暗中轮询。

**延期：** WorkBuddy 从产品自动触发、第三方调用本地／远端资产 MCP、独立云端资产库／同步、飞书邮箱完整外派、远程 Skill 计算及正式资产写入。延期项不冒称已修复；不因本期改动启用旧外部资产权限。

## 3. 工程任务、修改边界和旧问题

完整工程任务为 [tasks E01–E12](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/tasks.md)，全部验收为 [spec AB01–AB21](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/spec.md#11-验收清单全部为后续工程要求)，按 spec 所有条款和 Demo 页面／导航／状态／交互共同验收。不得只把旧问题文字补齐或用模块存在／HTTP200／总 PASS 代替完整路径。

- E01/E02：正常启动实际调用本地 MCP、原资产／Skill／图精确身份及权限，保留原工具兼容。
- E03–E05/E12：准确授权、原 GitHub connector、云端接单／可信持久台账／真实 CAS 与证明、事件恢复、有界手动拉取、撤权／UNKNOWN／旧响应保护。GitHub 研究及真实未证明项见[官方核对](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/cloud-receiver-research.md)；并发队列不等于持久 CAS，真实最小切片未验证就不能标就绪。
- E06–E08：交付正文真实进入原 Agent，完整内容／修订／主体幂等、按时／迟到、旧 claim 终止、独立核验与原 owner/native 续接、取消／重启／原报告草稿及 Case 兼容。
- E09/E10/E11：UI 与准确企业／错误恢复、移除官方 MCP 实例方法覆写、因果反例与永久回归、四原则和完整候选非作者矩阵、真实产品截图用户确认及之后 CI／交付。

旧二审问题去向按 spec §10：R2-01 本地正式接线＋云端接单／手动拉取；R2-02 真实正文；R2-03 准确授权；R2-04/05 幂等和资格终止；R2-06 官方 SDK 不覆写；R2-08/09 企业默认／错误恢复／UI；R2-07 WB 触发延期。旧 FAIL／UNKNOWN／NOT_RUN 保留，不写成产品已通过。

允许改动限 spec §12：本功能 Host MCP／资产适配、原 GitHub 连接与外派台账／收件／交付／续接、原 Agent 窄工具及必要公共契约、Task／设置／Case 来源 UI、受审云端接单工作流及安装／状态存储／证明的最小接缝、必要测试与记录。共享接缝遵守 IN01–IN07 并验受影响消费者。固定官方 Pi 1.4.0／MCP SDK 1.32.2，不升级或改包；分析资产本体、经营数据、CI 放宽和设备部署不在本次范围。

本次授权开发受审工作流及隔离工程验证；**不自动授权**在实际仓库安装工作流、修改权限／保护／运行数据 ref，或操作真实账号／模型／业务数据／公网／设备服务。缺少有效授权的实际验证明确 NOT_RUN，继续不依赖该项的工程工作；不能暗中扩权或弱化资格证明。

## 4. 领取与交回

先读根 AGENTS、最新工程规范、本 Issue 最新正文和全部后续评论，核对有效领取及工作树归属。留言并回读：

> 领取 · 实际 Agent／实例 · 新任务分支及独立工作树 · 续接提交 `7cc59ea57d16848667d3f743d37c743dfb5650d1` · 当时最新 main 完整 SHA · 已核本版三件摘要及当前唯一写入归属。

最早且未释放的有效领取生效；同时领取按评论 ID 排序。旧 Qoder 已在[原交回回执](https://github.com/gadfly-hbo/OptraCall/issues/155#issuecomment-7253079400)停止写入；此单不因此授权强占其旧工作树。

受影响 UI 编码前，执行者必须亲自在真实浏览器渲染／操作固定 Demo、查看画面和截图、读 DOM/CSS，并在本单回执“固定版本＋页面／状态＋原图＋骨架／生产组件和真实数据映射”。1440×1000、1024×900、390×844，亮暗及键盘／焦点／准确返回均按 Demo 覆盖；不能仅核文字或复制模拟业务规则。切片完成即同视口比较真实产品，保留差异和因果反例。

完工推送并回读实际完整候选，停止写入后向 PM 回执：实际 Agent／实例、分支／完整 SHA／main 整合点、三基准及逐项 AB/E/Demo 矩阵、实际运行身份与入口、命令／原图／日志、权限／取消／恢复／兼容负例、四原则及官方来源、FAIL／UNKNOWN／NOT_RUN／跳过、回退与证据位置／接收方可访问性。不要只回“完成”或作者侧总 PASS。

## 5. 复核、PR 与结案门禁

完整候选复核者须独立于所有作者，包括参与实现的 PM；从三基准导出预期，逐项核对真实路径、实际产品和原图。**PM 开 PR（含 draft）前，须向用户展示该候选的真实产品截图及差异并取得明确确认。** 本次设计 Demo 确认和准备复核不能替代该门禁。领取方可在授权内先提交／推送并交回 PM。

PR 实际 head 全量 Check、有效合并授权、合并提交 main push Check 和工程回填分别完成；不把局部／合成 PASS 当成全量或产品效果通过。提交／PR 用 `Refs #155`，不使用自动关闭关键字。设备更新／服务切换／完整体验由用户另行安排；本轮发单不创建 PR、不合并、不关闭 Issue。

## 6. 历史与准备证据

- [此次更新前的原 Issue 正文](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/history/issue-body-before-v05.md)，旧评论原样保留。
- v0.3 固定三件：`2f6013fd759ebac5b37999c82817e3461a245107`；[首审](https://github.com/gadfly-hbo/OptraCall/blob/699d8502f59a09741d28b33c2f6222005c0f488d/openspec/changes/agent-brain-external-collaboration/pm-review-1.md)、[二审 FAIL](https://github.com/gadfly-hbo/OptraCall/blob/7dbfee3fd09915c9209aef3a720ac53ecee0f0ef/openspec/changes/agent-brain-external-collaboration/pm-review-2.md)保持原身份与边界。
- [v0.4 草案及原准备证据](https://github.com/gadfly-hbo/OptraCall/tree/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.4)原样保留。
- [v0.5 准备证据索引](https://github.com/gadfly-hbo/OptraCall/blob/7cc59ea57d16848667d3f743d37c743dfb5650d1/openspec/changes/agent-brain-external-collaboration/v0.5/evidence/preparation/README.md)：PM 最终原型 18 项通过，非作者文本／109 行 UI 准备矩阵通过，原发现及修后证据分开。**这些只证明合成设计准备，不证明真实 GitHub Actions／CAS／MCP／模型／产品已实施或验收。**
