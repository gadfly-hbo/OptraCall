# #166 / #169 授权集成结果

2026-12-01，PM Codex /root。两项代码修正均已按用户本轮授权 squash 合入 main，四份实际提交全量 Check 均成功。Issue166 与 Issue169 继续 Open，真实平台必需验收尚未完成；本记录不是工程关单或设备运行采用回执。

| 工单 / PR | 实际受审 head | squash main | PR 全量 Check | 精确 main push 全量 Check |
| --- | --- | --- | --- | --- |
| #166 / PR172 | a9a0e97c50e39e65ca583c9899183f6b99e3a16b | 09220f4120a50588cf2bf58c8a5873d74b05b862 | [46651983504](https://github.com/gadfly-hbo/OptraCall/actions/runs/46651983504)，4374 tests / 4174 PASS / 0 FAIL / 200 SKIP | [46657530364](https://github.com/gadfly-hbo/OptraCall/actions/runs/46657530364)，同计数 |
| #169 / PR174 | 1ce798fe1e959bd23b981d403f628542b945705e | 52024598549d400f12a2d693ab17897dd76f7edb | [46658168466](https://github.com/gadfly-hbo/OptraCall/actions/runs/46658168466)，4389 tests / 4187 PASS / 0 FAIL / 202 SKIP | [46662654450](https://github.com/gadfly-hbo/OptraCall/actions/runs/46662654450)，同计数 |

四个 job 均实际读回 completed/success，scope full；npm ci、npm run check（含构建）及 npm audit --audit-level=high 均 success。每份完整解码日志以确定性 gzip 保全，长度、SHA256、run/job/head/event 见 [166 manifest](issue-166-cloud-receiver-init/evidence/resume-ci/manifest.json) 和 [169 manifest](macos-tmp-native-history/evidence/resume-ci/manifest.json)。日志仅 CRLF→LF 与末尾换行规范化，无删节。2 个 moderate 审计节点及既有官方 Pi CLI/rpc bundle 内嵌旧 cross-spawn 的限制保留，不表述为零漏洞。

PR172 实际 head 已整合 #171 的 main418e9f4，合并09220与 head全树相同。PR174 已整合实际main09220，1ce与预验2096全树相同；合并5202459与1ce的全树也相同，tree 为 3b7af18325f8a4e5f3a467236270528ad2747e54。合并后安全快进本地 main 到5202459，未切换或覆盖任何已有任务工作树，候选工作树干净。

完整独立复核、逐项矩阵、真实路径及原图见 [恢复索引](issues-166-169-resume-evidence.md)。#166原截图确认7305356144经代码/API/DTO/构建字节影响分析核定有效。#169用户明确回复“确认截图，继续开 PR（推荐）”，[确认回执7312308483](https://github.com/gadfly-hbo/OptraCall/issues/169#issuecomment-7312308483)已读回；648→2096组合实际重跑、7张同场景PNG字节相同及2096→1ce→合并main全树映射支持原范围确认沿用，不将旧运行身份冒充新提交重新截图。记录归档886316的独立内容复核见 [报告](issues-166-169-resume-record-review/review-886316.md)。

PM 已从 GitHub 固定5202459读回 Check 工作流及工程规范，与本地 Git blob相同：check.yml 为4f397e875fc60f06387a4495d84b9b438b44ca41，engineering-workflow.md为e86c4401d811564df962846d518c82b58a2ed438。PR与main push均有Check；纯文档快速检查仍仅限列明四文件的现有普通Markdown编辑，代码/依赖/生成手册/CI/不明范围仍全量，本轮未修改门禁。

## 仍未完成

- #166：真实 GitHub issue_comment 首次可信登记→产品ready 仍 NOT_RUN，安装/权限/保护及真实平台副作用未发生。
- #169：真实 Mac /tmp、/var 系统别名及原 Task 恢复/交付专项仍 NOT_RUN；Linux合成Provider与受控平台分支不能代替Mac实机。
- 两单保持 Open；总反馈不因代码合入自动关闭。无真实模型/私有业务访问，无 Mac mini/MacBook部署、更新或服务切换。运行采用由用户另行安排。
- 原始 FAIL、启动超时根因 UNKNOWN、SKIP、辅助脚本失败与已接受视觉差异原样保留；新通过不追溯覆盖旧失败。

此证据分支仅记录副本，未修改产品代码、测试、规格、依赖、构建、配置或验收要求，不能作为新的产品版本或替代实际main身份。PM保管原件与归档，未清理任何工作树；本轮最终新增记录须经独立内容复核、推送及GitHub实际读回，结果由同Issue最终回执记录。
