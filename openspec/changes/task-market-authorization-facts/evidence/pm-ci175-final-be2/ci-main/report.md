# c6372fc 精确 main push CI 与工程记录独立终核

2026-12-01 UTC · 非作者 `/root/issue167_ci_final_review`，仅只读GitHub/原日志/工程回执和Git对象；未重跑产品、修改产品或既有证据、commit/push、关闭Issue或操作设备。

**精确 main c6372fcf1ea80d151ec98c5cd17cb216de7d3f92 的 push Check46693875809 / job142808389028 独立核验PASS。PR实际head full CI、同树授权squash及精确main push full CI均已有真实通过证据；原完整候选/产品/UI确认继续适用，无新增工程阻断。当前Issue167仍Open，工程结案回填/关闭为PM后续动作；Issue168仍Open，其R1不由本单关闭。**

## 独立实际读回

1. GitHub REST只读connector直接取run46693875809原对象：event=push，head_branch=main，head_sha完整c6372fc，attempt1，completed/success，created16:39:43Z、updated17:07:10Z。单独取main ref仍为精确c6372fc。
2. 按run取job142808389028及按job另取steps，两份独立响应均completed/success；10个实际setup/checkout/scope/Node/npmci/check/highaudit/post/cleanup步骤全部success，无check/build/audit跳过。
3. 独立下载该job decoded log，恢复原UTF-8 bytes后与PM `.local/pm-final/main-c637-ci.log` **逐字相同**：**737468 bytes / SHA256 2df04ab7ab0db06c95345863ccd25276375c2838e121ed73a51ae528587de9d8**。connector原响应0–4、decoded.log、PM原run/job JSON与verification.json在本增量目录保全。
4. 日志实际checkout/ref/HEAD为完整c6372fc，EVENT_NAME=push，`Validation scope: full`，Node25.9.0；实际npmci、标准boundary PASS和完整npmcheck存在。runner总计 **4429 tests / 4227 PASS / 0 FAIL / 202条件SKIP / 0 cancelled / 0 todo**，日志202条skip标记与汇总一致，SKIP不计执行PASS。
5. 测试后真实执行类型检查和前端build/stamp，输出 `Trial build: 0.1.0-mvp.4 c6372fc`。原stamp脚本仅dirty时追加`+local-changes`，本日志无该后缀，证明当时构建clean；未重建本地产品。高危audit步骤实际success，报告2 moderate、无high/critical，未执行其建议的SDK升级。

## 本次 CI 对原等待修正的新增证据

DW-FINAL-PROJECT-01实际PASS（10630.748939ms）；真实诊断为Provider请求5次、retiringHistoryConflicts=1。候选代码只有第三轮配置退休遇精确409 session_history_unavailable才计数，所以本次实际main CI确实观察到一次该保护拒绝并继续只读等待，最终通过原request/非running/idle、非completed、零迟到业务写入和全部原Provider次数断言。与PR head CI的conflicts0分别登记；不把两次次数混配，不以“重跑绿”代替原真实竞态因果证明。此前确定性交错be2 PASS、旧74d预期FAIL和14边界证据保持原样。

## 合并、规则、工程回执与确认适用性

已独立阅读PM更新的 `pm-ci175-integration.md`（3844 bytes，SHA256 00035adceac2464f7d18f66874c4a441ebbd6c9d8a722ce6da46c41f2e3ea9d5）及准确文件名 `pm-ci175-merge-readback.json`（86308 bytes，SHA256 f705cc188a55bda8fb6a984045fb41ee84dd481688d8f70e845b01499761c71e），本轮仅复制快照、不修改root所写原件。最初按简写merge-readback.json读取路径不存在，rg定位实际pm-ci175前缀后读全，无产品动作。

原merge读证记录merged=true/c6372fc，main_after_merge=c6372fc，PRhead=be2及PR CI成功，CAS本地main520→c637，以及当时main CI `in_progress_at_capture`；这是准确历史快照，不追改为success。本增量独立run/job/log/main ref证明其后成功。

Git对象再核c637与be2共用tree **be7c1bec4980e7cafd5ccdb56b2d3b49f95f193d**。原唯一父main520、完整diff0的映射已在PR CI增量实核；本轮规则blob仍workflow **4f397e875fc60f06387a4495d84b9b438b44ca41**、工程规范 **e86c4401d811564df962846d518c82b58a2ed438**（v1.18），与原读证完全一致。实际PR/head及main/push走full，未扩大纯文档快速检查范围或修改门禁。

PM工程回执准确列PM01–04非作者通过、PM05用户7316372804确认7张实际592图及窄屏footer两行/设置四卡2×2差异、PM06两类实际CI和授权squash。592→74d→be2产品/构建/配置/规格输入不变，c637又与be2全树一致，因此原完整复核、实际产品图及用户确认继续适用，无新UI、Demo或截图确认需求；原运行/截图身份仍592，不写成be2/c637重新拍摄。

该回执目前只称“工程交付条件齐备，待回填关闭Issue”，没有提前声称GitHub已关闭。本轮独立GitHub读取167与168均Open，与此表述一致；168首审R1、总反馈165的独立范围不被本单合并冲掉。回执内本ci-main/report链接在本次归档stage后可用；其后GitHub回填/关闭须由PM实际执行后另记。

## 原失败、限制与证据完整性

74d首次CI46682367426仍4429/4226PASS/1FAIL/202SKIP且audit未跑；原SDK817 FAIL、8旧失败/143中断与初因UNKNOWN、69c边界FAIL、目录软链接boundary与记录格式等脚手架失败继续保留，未被新CI改写。592本地4429/4228PASS/0FAIL/201SKIP、PR及main CI各4429/4227PASS/0FAIL/202SKIP按其真实环境分别记录。

固定旧report/matrix/measurement补充及ci-head/report的本轮前后hash均核同一，见prior-fixed-report-hashes.json。主报告的“CI待定”、merge读证的“当时in_progress”保留原时间点；本文件是后续事实增量，不覆盖旧原件。原74d两份log多一个末尾换行的差异仍按ci-head补充保留，未修日志迁就hash。

真实GitHub仓库召回/账号、真实模型/私有业务、Mac实机、双端安装与运行采用仍NOT_RUN；合成receiver ready不证明真实平台就绪；无设备启停/部署、第二Runtime或新产品轮询。原Pi1.4.0/MCP1.32.2/cross-spawn7.1.0及官方原包结论、Host治理/Agent自主/复用Pi/减少人操作边界均不受此纯CI/记录增量影响。

本目录只新增ci-main原读证/日志/记录快照及清单，按授权复制到证据仓同名subtree并限定stage；不修改旧manifest或root未暂存integration，不commit/push。PM可统一审查、提交/推送并实际读回后，按既有授权执行工程结案；本复核不代替后续GitHub动作或用户设备产品验收。
