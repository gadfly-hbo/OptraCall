# #168 R1 独立矩阵

固定候选 ec141eceec0eb4433a479d086fcd3b3e1a8f9297；main c6372fcf1ea80d151ec98c5cd17cb216de7d3f92；冻结三件7cc59ea57d16848667d3f743d37c743dfb5650d1。结论FAIL；所有PASS仅限注明范围。

| 本单项 | 独立预期 | 实际入口/证据 | 当前状态 |
|---|---|---|---|
| F1/T1 广告等价 | 最终Provider wire和原注册/SDK接受集合一致，strict不被改 | probes.ts→真实Pi completions HTTP；15例；三个schema×3API投影135例；responses-wire真实HTTP | PASS工程；GLM根因NOT_RUN |
| T2 非法参数 | 空/缺target原SDK拒绝，零MCP | independent-probes.json三次真实错误，client/server=0 | PASS |
| T2 合法direct/codemode | 精确target/version/hash/正文，原嵌套不限制 | 同JSON run3、native来源回执；direct/codemode各1，MCP2 | PASS |
| F2/T3调用身份 | 同run跨turn、跨run重号各计1，多入口同次只计1 | 两turn累计2、下一run累计3、合法后仍3 | PASS |
| T3失败/取消/真正往返 | 校验不伪造成MCP；桥失败取消分离 | local-asset-mcp永久测试；full-check和独立native | PASS适用Linux工程；平台条件另列 |
| F3预算/lastRun | 20文件/50MiB，只读、lastRun优先、unknown/partial不能冒充全局 | 真Host22零调用→unknown20/22；run1→重启partial；永久F3预算测试 | 预算修正PASS；F3a/F3b使专项FAIL |
| F3a未读/损坏/拒绝 | 未核查不能计scanned/complete/none | probes三态；scan-errors缺失/链接/格式/版本→null | FAIL P2 |
| F3b显式刷新 | 已知partial在恢复后按原预算重核，保留已证历史 | cache-probe真Host GET恢复前/后/重启对照 | FAIL P2；旧partial时间说明保留 |
| T4 close/restart/zero | 当前/已关/历史/未知来源准确，无隐式模型 | ui-probe真实Host22open、close、restart；refresh2→2 | PASS于已实跑路径；非全面缓存PASS |
| T4取消 | 取消不变none，不吞Abort；owner/current-run不回退 | 已执行取消/权限回归；semantic-context-runtime整套未跑；midReadAbort未命中时序 | 原回归适用；新reader取消需PM实证 |
| T5第三卡 | API/source/lifecycle/scanCoverage与文案一致 | UI42张/DOM/API；未知20/22、partial、live、closed | 正常预算状态PASS；未读及刷新FAIL |
| T5资产面板 | 按任务隔离；目录/失败/恢复；准确读与返回 | assets-verified*、assets-exact-verified.json；HTTP503为明确合成注入 | PASS适用工程；早抓loading不充完成证据 |
| T4/T5隐私 | 仅身份/工具/时间/计数，不保存正文/路径/key做计数 | 原custom entry diff与本轮native；Host GET零隐式外部调用 | PASS适用范围 |
| #167共享接缝 | 原请求/native身份及可信repo facts无回退 | main包含；完整diff；原external-*回归、source身份 | PASS于受影响回归范围；真实平台NOT_RUN |
| 官方/IN01–07 | 原Pi1.4/MCP1.32.2、Interface3、owner/profile/统一Runtime | boundary；7Pi+MCP3231发行文件匹配；未扩白名单 | PASS |
| 四原则 | Host治理、Agent自主、复用Pi、减少人操作 | 无新Runtime/资产库/强制直调/审批/必填；只读刷新 | 架构PASS；观测可靠性仍FAIL |
| 检查/审计 | 完整适用check及high audit均实际通过 | logs/full-check*；audit固定main与候选共同ws high | PARTIAL/CANCELLED，原4FAIL与隔离3PASS/1条件SKIP保留；audit BLOCKED |
| 用户截图/PR/CI | #168新候选实际展示确认，head/main CI分别通过 | 尚未取得确认/未开PR/未合并 | NOT_RUN/待完成 |

## 冻结spec AB逐项适用性

| 基准项 | 本单适用范围/证据 | 结论 |
|---|---|---|
| AB01 | 六类内部可选/零外派，本单未改；相关UI回归 | 受影响回归，非六类真实平台全验 |
| AB02 | 原Host→官方Pi→MCP→原企业Store精确正文，ui-probe实际run | PASS工程 |
| AB03 | 已执行原目录/精确版本/图/Skill/参考回归，独立精确native；semantic-context-runtime整套未跑 | 适用工程PASS；Python图环境条件SKIP保留 |
| AB04 | owner/profile/current-run/撤权/取消/分页原回归与共享session | PASS适用工程 |
| AB05 | 原MCP错误/恢复；新增历史观测与显式刷新 | F3a/F3b FAIL；原读取恢复适用PASS |
| AB06 | 授权事实本单未改，#167既有检查/共享UI回归 | 不作新平台全验 |
| AB07 | 无新增外发；GET/刷新/本地读取零隐式GitHub/模型 | PASS本单范围 |
| AB08 | Issue发布/修订未改 | 回归限定，不作真实发布验收 |
| AB09 | 云端身份/CAS/离线接单未改 | 非本单新验收，真实平台NOT_RUN |
| AB10 | 本地状态无新增轮询，显式刷新 | 零模型/外派PASS；F3b刷新事实FAIL |
| AB11 | 固定SHA材料保全未改 | 原回归限定 |
| AB12 | 外部交付进入Agent未改 | 原回归限定，非新真实外派 |
| AB13 | 云端claim/revision幂等未改 | 原回归限定 |
| AB14 | Agent接受/补充/保存未改 | 原回归限定，不证明专业理解 |
| AB15 | 原owner/native通知/UNKNOWN/current-run原共享路径 | 适用回归，非真实业务验收 |
| AB16 | 取消/迟到/UNKNOWN本单不改云端协议 | 原回归限定 |
| AB17 | 原native/旧失败/草稿/回退保全；新增custom向后兼容 | 源合同保留；未读被none的F3a FAIL |
| AB18 | 冻结setup/assets与产品三宽亮暗、目录故障恢复/准确弹窗/Escape | 已实查，继承U01布局/U02未知数字未消除，非完全一致 |
| AB19 | 四原则/官方来源/Runtime/共享生命周期 | 适用PASS，3231发行文件一致 |
| AB20 | 本地完整Host/Pi/MCP/Store一条工程链 | 本地PASS；GitHub云链不在本单新范围/真实NOT_RUN |
| AB21 | 本轮非作者全候选；截图用户确认、检查、CI | FAIL/阻断；用户确认/PR/CI待完成 |

## 冻结tasks及Demo映射

| 任务/界面 | 预期与本轮实际 | 状态/证据 |
|---|---|---|
| P01 | 最新main/固定候选/工作归属/工程规则 | 已核；remote-refs/source-identity |
| P02 | spec任务同源/四原则/范围 | 已读；本单spec内T1–T5适用，不另造任务文件 |
| P03 | 冻结Demo正常失败恢复与实现映射 | setup/assets亲渲染；其他页面本单未改 |
| P04 | 三宽亮暗/DOM/交互/焦点 | 原图81+JSON；部分早抓loading不充完成 |
| P05 | 原设计确认 | 历史确认前提，不以本轮代替 |
| P06 | 原冻结发布/领取归属 | 原冻结SHA与工单；本轮只读无Git写 |
| E01 | 原公开MCP实际贯通 | F1/F2正常链PASS；F3观测FAIL |
| E02 | 原Store/精确资格/Skill参考 | 原回归适用PASS；平台条件单列 |
| E03 | 原授权提案/默认/快照 | #167共享回归限定，本单不扩 |
| E04 | 云端发布/claim协议 | 未改，非本单新增平台验收 |
| E05 | 拉取/取消/保旧快照 | 未改，相关回归限定 |
| E06 | 实际交付字节/保全 | 未改，相关回归限定 |
| E07 | CAS/幂等/终止claim | 未改，相关回归限定 |
| E08 | 原owner/native续接 | 共享回归限定，无新Runtime |
| E09 | 设置③/资产panel/真实Task四页签 | source/lifecycle预算场景PASS；F3a/F3b FAIL；U01/U02保留 |
| E10 | 独立反例/官方原包/完整检查 | 本轮反例/原始日志/3231字节比较；full check另列 |
| E11 | 非作者复核/用户截图确认/CI | 本轮FAIL；确认与CI未完成 |
| E12 | 云端接单安装/工作流/真实CAS | 非本单授权，不执行 |
| L01 | WorkBuddy | 未启用/延期 |
| L02 | 第三方本地/远程资产MCP | 未启用/延期 |
| L03 | 其他渠道/远程Skill/正式资产写入 | 未引入 |
| L04 | 真账号/模型/数据/设备/专业体验 | NOT_RUN |
| D01 | 固定三件/生产映射/旧原件保全 | 已核；不能追认作者编码前阅读 |
| D02 | 本地与云端两链分列 | 本地适用PASS；云端不是本单新全验 |
| D03 | 四原则 | 架构适用PASS；F3可靠性FAIL |
| D04 | AB矩阵/非作者/截图/CI/采用分列 | 本矩阵完成；未执行层保持待完成 |
| Demo setup | 纵向三卡+右栏；生产分类导航+2×2；第三卡状态 | U01继承差异；API/实际状态见UI JSON |
| Demo assets | 主目录+右说明、准确读、返回、键盘 | verified正常/503/恢复三宽亮暗、exact正文/Escape；真实Task外壳额外说明继承 |
| Demo原Task/Case/首页/外派抽屉 | 本单未改相应布局/流程 | 原回归限定，不以设置截图代替全产品验收 |

首审FAIL、NOT_RUN、旧作者RED缺原输出、U01/U02均保留。完整解释及证据边界见report.md。
