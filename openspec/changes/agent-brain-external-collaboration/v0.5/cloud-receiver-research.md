# GitHub 云端接单/收件核对 · v0.5

2026-11-29 · 本文是设计准备研究；未安装 workflow、未改仓库设置、未触发 Actions 或真实账号。用户已决定：OptraCall 离线也可在 GitHub 侧确认领取/开工，本地只手动拉取。

## 官方依据与本版采用

| 官方资料 | 已核公开能力/限制 | 设计采用，仍待工程实测 |
| --- | --- | --- |
| [issue_comment 事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#issue_comment) | 可响应评论创建/编辑/删除；工作流须在默认分支；事件也可能来自 PR | 只处理准确 Issue，排除 PR；可信固定版本处理器，不执行评论中的代码 |
| [Actions 并发](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) | 同组单个运行；默认待执行会被替换；可用 queue:max，但有队列上限，不能把运行顺序当评论顺序 | 同一 Issue 串行，扫描/去重全部未处理有效输入；不得只处理触发本次运行的一个评论；队列/重试不是持久台账 |
| [Git references](https://docs.github.com/en/rest/git/refs#update-a-reference) | 非 force 更新要求快进；冲突明确拒绝，需内容写权限 | 候选方案：专用受保护数据 ref，基于旧 tip 建单父新提交，force=false；冲突重读/核定，禁止 force 覆盖。需真实并发/丢 ACK 最小切片证明，不能以声明 CAS 代替实测 |
| [GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)、[权限](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions) | 权限受仓库/组织设置限制，可按工作流缩小；令牌限所在仓库 | 处理器仅所需的 issues:write/contents:write 等，范围/写入路径受代码约束；本地消费端仅读已授权仓库/记录，凭据不进评论/日志 |
| [触发递归限制](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow) | GITHUB_TOKEN 产生的大多数事件不再触发工作流；dispatch 有例外 | 不靠机器人确认评论继续触发下一段；同次处理完成事务/回执；业务 Agent 使用的接单来源也须在安装探针验证可触发，不能把没有触发写成没人领取 |
| [保护分支](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) | 推送主体/应用限制有仓库计划和配置要求 | 必须能约束状态 ref 与可信 workflow 的写入者/版本；不支持所需保护或可信证明则不标就绪，不自动放宽权限 |

以上能力不表示“任何已连 GitHub 的仓库都自动可用”。仓库维护者需要一次性安装/启用受审版本的云端接单器及状态存储/保护，核对必要权限和额度；产品提供清楚的设置入口与状态，不让普通用户每天维护运行器。不得未经授权修改用户仓库 workflow、分支保护或组织权限。

## 云端记账的最小可信合同

云端只处理范围、身份、唯一领取、租约、开工/进度/交付登记与回执。原 Agent 的专业核验仍在本地，外部仍不用资产 MCP。云端是 GitHub 按事件启动的短任务，不是本机常驻程序；Actions 排队/停用/限额时如实等待，不承诺即时启动或免费。

状态 ref 只是该私有工单仓库的运行数据存储，不是恢复旧长期开发分支制度。仅存本次已获准外发的策略/版本、工作与领取元数据、输入评论 hash、交付引用与事件回执；不上传原资产库、业务数据根或凭据。云端领取记录是唯一权威，本地只导入/投影，不另作互相竞争的领取裁定。

状态先以不可变提交持久化，再发可读评论，评论包含准确 commit/seq/request 引用；发评论 ACK 不明时只读核定、补投同一回执，不产生第二份领取。普通评论、机器人显示名称或 assignee 不够证明可信。消费者须验证预先登记的 repository/工作流路径与固定受审代码版本、可写主体/状态 ref、运行及事件来源与状态历史关联。若证明缺失/被篡改/保护被撤则显示待核，不接受外部自报身份，也不执行无关 workflow/分支代码。具体保护及证明机制须在 E12 最小切片证明，再冻结实现接缝；未证明不能作为云端就绪或放宽原门禁。

评论创建/编辑/删除及补扫均要按稳定事件身份处理；顺序以合法输入及已提交状态决定，不以 Actions 调度先后决定。确认的领取不能被编辑早期评论追溯替换。GITHUB_TOKEN 不触发/队列丢事件/失败恢复用可信维护者的显式补扫或下一次事件驱动补扫恢复；OptraCall 的“拉取”只读，不暗中 dispatch/改动云端。

真实切片须证明：离线本地零通信仍能单一领取、确认后开工、续租及交付；并发 CAS 冲突/队列丢事件补扫/提交成功丢回执/评论成功丢 ACK/重跑都不双发资格；伪造机器人/状态文件/错误 workflow 证明被拒绝。当前这些均 NOT_RUN，文档核对不是工程通过。
