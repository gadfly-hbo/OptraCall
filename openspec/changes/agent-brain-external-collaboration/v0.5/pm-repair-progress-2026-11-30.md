# Issue #155 · PM 接手修复进度

本记录是实现进度，**不是完成回执或新的验收基准**。冻结 spec、任务清单及 Demo 保持原字节。

- 用户在 2026-11-30 授权 PM 复核后直接修复，再独立复核、Git／CI／合并。
- 原作者停写的候选：`3459f7650e98cc1336132b857416e6746d050055`；原分支、原候选和三路初审 FAIL 保留。
- PM 归属与停领记录：[同一 Issue 的接手回执](https://github.com/gadfly-hbo/OptraCall/issues/155#issuecomment-7269720216)。修复分支 `codex/issue-155-v05-pm-fix`。
- 最新核对的 `origin/main`：`7f87aa8c1454a36e811c3a62929ac14050507ee6`，已在 PM 分支整合为 `e96580e27121bddc188c09038c57b2292c1a2713`。交付前再次核对。
- 用户确认的三件固定在 `7cc59ea57d16848667d3f743d37c743dfb5650d1`；SHA-256：spec `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`，清单 `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`，Demo `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`。旧版及二审记录保留。

## 原候选核验结果

三位非作者分别核 runtime／本地 MCP、云端协议／原连接手动拉取、实际 UI 对冻结三件，均为 FAIL。实际正常 Host → 原 Store／Skill → 标准本地 MCP → 官方 Pi → 原报告路径有正向证据，不能据此抹去外部控制、证明或 UI 的缺口。

原候选 `npm run check`：4238 项，4033 通过、6 失败、199 跳过，退出 1；因测试失败，其内置 build 未执行。另行 build 通过，审计 high／critical 均 0、moderate 2。6 项失败中，5 项 trial-update 使用窄 PATH 时找不到 Node 邻接 npm；完整同版本本地 Node／npm 工具链重跑这 5 项通过，未改动更新产品。另一项是受保护 profile 的 Linux 测试未按平台合同处理。原 FAIL、工具链诊断及后续结果分别保留，不改写成原候选 Check 通过。

官方 Pi `1.4.0` 和 MCP SDK `1.32.2` 的锁来源、完整性及实际安装，分别与官方归档 1279／701 文件逐字节一致。没有升级依赖或修改官方包。

## 阶段一修复与验证

| 冻结项／发现 | 当前修正 | 实际验证及边界 |
| --- | --- | --- |
| E06／runtime R2、R3 | 每次读保全文件重核长度和 SHA-256；大元数据独立续读，正文／文件仍可分块获取 | 已保留原失败探针；52 项保全／读取／Store 回归通过。UTF-16 返回偏移沿用原合同，二进制仍仅提供元数据 |
| E06／RC07 | 纯评论正文可以精确保全；正文含参考 URL 不再整篇误判为 link-only，纯链接仍单列且不下载 | 纯正文、正文加链接、纯链接及原负例通过；没有扩大到任意 URL 下载 |
| E07／RC04、RC12 | 云端 review 绑定同修订 delivery；cloud claim 清空或结束时撤销遗留 local active claim | 新旧修订正反例及真实 delivered/null 形状回归通过 |
| E04／E07／runtime R1、RC10、RC11 | 接受／不接受／补充／取消通过原发布台账和 connector 发送有效 v2 控制；本地业务理由不自动作为披露内容。补充仅引用原批准验收标准，新增资料仍须先获授权 | 原原文外泄及缺出站因果反例保留；控制通过。发布不等于云端确认；手动拉取精确匹配 requestId／hash／发布者并证明后才推进修订或确认取消。legacy 仍走原合同 |
| E05／RC05、RC06、RC14 | 外派执行期限不撤销原 Task 历史读取权；初发 UNKNOWN 无 anchor 时有界搜索准确仓库与工单，再核正文 hash／账户；支持标准 MCP embedded resource | 0／1／多匹配、晚拉取、账号改变、无重发、无模型调用回归通过；未证明或多匹配保持 UNKNOWN |
| E12／RC08、补充问题 | 按 REST 的 enabled 对象核保护，校验精确受信用户／App，未知团队不算已证明；读递归树；运行缺 state ref 不自动重建 | 原 REST 形状正反例通过；只有显式安装接缝允许初始化，正常入口未启用该选项。未操作真实仓库保护／ref |
| E04／E12／官方能力缺口 | 原 GitHub 连接补 Host-only、仓库受限的完整提交／签名、ref、树、run／attempt／job／日志及固定提交原字节读取 | 原账户／权限／epoch／取消／脱敏与零前台 journal 保留；日志短效 URL 不转发 OAuth；未新建连接或修改 MCP／Pi 实例。当前官方 MCP 的 actions_list／actions_get 精确名称纳入 read 策略 |

这一阶段 15 个相关文件的定向回归合计 **193 通过、0 失败、0 跳过**；类型检查通过。另以真实官方 Pi 及原 connector 重跑 5 项集成，全部通过：普通任务四个外派工具、fixed-draft／member-pack 不暴露这些工具、Linux protected profile 实际拒绝启动，以及原 Agent 发布／发送补充控制。macOS 保留正向受保护工具排除断言，本环境不冒称已运行。修订测试的两次中间失败保留：先误把 ordinary member-pack 也当 macOS 专属，后未按实际 worker cause 检查保护拒绝；均已纠正，未削弱产品保护。这不是修后完整 Check，也不是最终独立复核。

## 尚未达到完成条件

1. **E12 仍未完成**：真实提交与受审 run／workflow／签名／保护的完整绑定、共享 ref 多 Issue 历史、CAS 后最终时刻门闩、准确 ACK 恢复和生产入口配置。当前原始 proof 不能因此阶段其他测试通过而称为可信。
2. **E03／E09 仍未完成**：真实 Agent 提案、本地资产页面、Task 公共骨架／Case 来源返回、待核与确认状态一致性、文件正文入口及全部受影响 UI 的三宽亮暗对照。
3. **E08** 的正常原 Agent 路径已在初审实跑；目标／合法 fork 的观察仍列 NOT_PROVED，不因文字变化自造 Host 专业判断或禁用合法 fork。修后须再核受影响权限与生命周期。
4. **E10／E11** 尚待完整检查、固定完整候选的非作者复核、实际产品截图展示并由用户确认，再开 PR／实际 head CI／已授权合并／main push CI／同单结案。没有创建 PR 或合并，也没有操作设备更新。
5. **证据持久交付尚未完成**。原始日志、脚本、矩阵、原图和清单暂保留在本工程环境的 `.local/issue155-v05-review-3459`、`.local/issue155-v05-fix`；结案前须补可访问持久副本及接收核对，不能把临时路径当长期交付。

### 云端门闩的技术预审

已由原非作者复核者只读预审：CAS 后最终重核并输出绑定 exact commit／原状态字节 digest／run／attempt／受审代码的短 marker，须先于成功 ACK。缺 marker 的候选不得补造 accepted 证明、作为后续派生基底或触发本地核验。正常已有 marker、仅丢 ACK 可恢复同一通知；CAS 后越界或 marker 前进程消失时保留待核。该时刻是持久化的保守上界，不冒称 GitHub 精确 CAS 服务器时间。共享 ref 的未证 tip 可能阻塞其他 Issue，应明示维护恢复限制；不靠重建 ref、新 requestId 或自动重发解冻。

这是待实现设计约束及反例清单，未执行修后产品验证，不替代最终独立复核。
