# PM候选终审矩阵

固定a36040c460ee4e95e3837a5ef899da3cc466452d；功能d11d21485689c168c622b3eb923df7413bbd736c；冻结7cc59ea。纯功能PASS；工程/用户/审计/PR门禁分别待完成。

| 验收/原问题 | 当前独立证据与范围 | 状态 |
|---|---|---|
| F1/T1 wire契约 | Agent/wire blob未变；真实Pi最终15例+135投影例重放零偏差 | PASS工程；GLM NOT_RUN |
| T2 direct/codemode | 原精确target/version/hash/正文，MCP2、模式1/1 | PASS |
| F2/T3重号与防重 | 同run2turn重号累计2、下run再1，多入口未重复，非法MCP0 | PASS |
| F3a坏尾 | 同native1→unknown0/1/unreadable1→恢复1；原文件不修 | PASS关闭原P2 |
| 缺失/格式/UTF8/版本 | 独立missing/malformed/unsupported及永久JSON/UTF8 | PASS unknown |
| 安全拒绝/预算 | symlink/hardlink仍拒绝；24早拒只20attempt，50MiB不变 | PASS |
| 取消 | 预取消与独立mid-IO，实际reject原reason且aborted=true | PASS |
| 部分覆盖 | 一合法/两拒读：historical1/3 unreadable2，最新仅核查范围 | PASS |
| F3b恢复刷新 | 同Host GET byte budget B恢复后1→2，无需重启；永久坏尾恢复同理 | PASS关闭原P2 |
| 旧lastRun/20+/close/restart/zero | 对应代码未变，沿原22任务真实Host证据；新增拒读另实跑 | PASS适用原范围 |
| owner/current-run/撤权/取消 | 当前agent/semantic direct/nested及102目标测试 | PASS |
| #167原请求/native与repo facts | 当前external-proposal-native-identity及external-repository-facts | PASS |
| UI unreadable unknown | 当前真实dist/Host合成native0/3 unreadable3，无虚构预算；3宽亮暗 | PASS |
| UI partial unreadable | 当前真实dist/Host1/3 unreadable2，historical来源/范围说明；3宽亮暗 | PASS |
| UI同页恢复 | 点击刷新后最新3/完整，partial说明消失 | PASS |
| 冻结U01骨架差异 | 分类/全局导航、2×2与冻结纵向三卡不同；本轮未改 | 保留，非全UI完全一致 |
| U02未知数字 | 旧缺数字仍默认0 | 保留，未称修好 |
| 其他设置/原资产UI | blob未变，原81图/准确正文/Escape/故障恢复映射 | 原身份继承，非新截图 |
| 旧191载荷 | 候选归档len/hash191/191及manifest字节相同 | PASS保全 |
| 官方/Interface3/四原则 | 8包3231发行文件匹配、boundary0；无新Runtime/审批/必填 | PASS适用范围 |
| 目标检查 | 7文件102PASS/0FAIL/0SKIP | PASS |
| build | 当前a360 clean build0；PM d11所有bundle hash等价 | PASS |
| 格式 | src/tests新差异0；完整diff原证据空白2保留 | 源PASS/原件保留 |
| 全量npm check | PM原脚本4CPU运行；观察时无exit，无已见✖，prefix不是最终结果 | RUNNING/待完成 |
| 审计#177 | 独立audit1，ws8.22.0 high，锁未混改 | 独立BLOCKED |
| 纯图归档a191 | 与a360运行输入等价，Git25PNG和原件25/25字节一致，index hash复核 | PASS身份绑定 |
| #168用户截图确认 | 新状态25原图已生成，尚无明确确认 | 待展示/确认 |
| PR/head/main CI | 未开PR/未合并/两类实际CI未发生 | 待完成 |
| 真模型/账号/平台/设备/专业 | 无此调用/采用 | NOT_RUN |

原完整AB01–AB21、P01–P06、E01–E12、L01–L04、D01–D04逐项矩阵位于候选`openspec/changes/local-asset-mcp-compat-observation/evidence/pm-second-review/matrix.md`，191原件已核，沿其范围不扩大。

| 冻结条目 | 新候选映射/变化 |
|---|---|
| AB02–05，E01/02/10，T1–T5 | 当前102测试/真实SDK/MCP及F3原反例重放；F3a/F3b在新候选PASS，旧FAIL保留 |
| AB10/17，E09 | 新unknown/partial/显式刷新与原安全限制当前实跑 |
| AB18，P03/04，D01 | 新状态25图，冻结与未变UI沿原证据；U01/U02如实保留 |
| AB19，D03 | 当前官方包/Interface/四原则绑定PASS |
| AB20，D02 | 本地工程链证据继承并重放，真实云链仍NOT_RUN |
| AB21，E11，D04 | 当前非作者功能通过；全量/审计/用户确认/CI仍待完成 |
| AB01/06–09/11–16，E03–08/12、Demo其他页面 | 未改相应产品行为，沿原限定，相关共享回归通过，不称平台全验 |
| P01/02/05/06，L01–04 | 规则/冻结/归属/延期/授权不变，真实采用NOT_RUN |

618首审FAIL、ec141二审FAIL、旧全量PARTIAL/CANCELLED及4原失败/隔离3PASS1SKIP保留，不追溯改写。当前全量最终证据后续另固定核定。
