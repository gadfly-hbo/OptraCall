# Issue #168 独立验收矩阵

候选 618786714696a65cdb1b834339efc4d9e4e50766；冻结 7cc59ea57d16848667d3f743d37c743dfb5650d1。结论 FAIL。详细问题、命令、身份和限制见 report.md；本表不以测试数代替范围。

## 本单 T1–T5 / 工单要求

| 基准 | 独立预期 | 实际入口/证据 | 差异与结论 |
|---|---|---|---|
| 任务1 / T1 原注册与最终广告 | 合法 Union、公开 hook、真实 API/request、strict 与非strict单独核对 | semantic-context.ts；probes.ts、zai-probes.ts、response-wire.ts；raw/*probes.json、responses-wire.json、model-official-catalog.json；Anthropic原SDK回归 | F1：新 OpenAI 广告允许 SDK 必拒绝的参数；FAIL。根anyOf/strict fallback不证明GLM因果 |
| 任务1 / 真实 GLM | 无授权/原私有证据则不下在线根因结论 | 仅本地合成Provider；真实目录配置+本地替身另标 | NOT_RUN。作者“根因已证”需收窄 |
| 任务2 / T2 合法能力 | find/read/trace/graph、exact target/version/hash、分页/撤权/current-run保留 | local-asset-mcp-runtime/host/test、semantic-context-runtime、graph-host 实跑；真实Host enterprise正文 | 适用工程路径 PASS；2个Python图环境SKIP不升级为PASS |
| 任务2 / T2 空{} | SDK验证失败、零MCP；原Pi错误反馈可自纠 | 目标永久测试；probes run1真实toolResult/bridge0；direct find与nested read原测试 | PASS；合成脚本纠正不证明真实模型质量 |
| 任务3 / Agent自治 | 直调与codemode都真实MCP，不猜action/target/latest、不扩权 | 目标测试 exact内容与元数据、项目原工具/SDK字节比对 | PASS；F1广告偏差不改变原授权校验 |
| 任务5 / T3 计数阶段 | validation不计server，失败/取消/往返分离 | bridge T3实跑、原MCP业务错误脱敏反证；probes/zai-probes | MCP分离基础PASS；F2跨run重用callId漏计FAIL |
| 任务4 / T4 close/restart/zero | 真实native留存、已关闭/历史/当前区分 | ui-host真Host服务、raw/ui-evidence.json api、原native、设置三宽亮暗 | 单任务正常 close/restart/zero PASS；不证明所有过期缓存 |
| 任务4 / T4 范围/过期 | 有界扫描不能假称全局无记录或全局最近 | budget-probe.ts原reader21/20对照；host-budget.ts真实Host新建/open20空任务→重启→GET观测从有历史变null | F3 FAIL；扫描部分/未知未呈现；PM另独立复现reader对照 |
| 任务4 / 历史隐私 | 仅脱敏来源身份/时间/计数，无正文/敏感路径/凭据 | 原新增custom entry审阅、native内容断言、raw/probes observationEntries | 适用 PASS；测试经营正文/密钥均synthetic |
| T5 设置第三卡 | lifecycle/source/计数/只读刷新、失败与未知分开 | 生产设置未知/live/closed/historical/reopened；组件refresh零写断言；失败DTO明确模拟 | 基础状态PASS；F3及U02使全面口径非PASS |
| T5 资产panel按任务 | 仅同(projectId,taskId)观测；正常/失败/恢复准确读 | ExternalAssetAccessPanel.tsx:99；真实任务→查看依据，raw/assets-evidence.json，18图+弹窗 | 适用PASS；不同task不继承作者Host测试通过 |
| T5 零外派/隐私边界 | 不因GET/refresh隐式发模型/GitHub | 新重建器/GET源码、组件只读断言、纯合成Host/provider | PASS于本轮范围；无真实外部服务访问 |
| 四原则/IN01–07/依赖 | Host治理、Agent自主、原PiRuntime、减少人操作、官方原包 | boundary/build；6包2993发行文件零差异；完整13文件diff | 路径合规PASS；F1–F3未解决，专项不能总PASS |
| 任务清单适用性 | 简洁修正可内嵌目标任务/验收，不重复造套件 | 本次spec自带T1–T5任务表+result映射；允许路径全覆盖 | 格式适用；完成状态须因F1–F3重记 |
| 原RED/FAIL/NOT_RUN | 不冒造/回写历史 | 作者spec/result/工单交接原文、独立raw所有失败 | 原RED文字保留，原始日志未交付因而未独立核验；NOT_RUN保留 |

## 冻结任务清单逐项适用性

| 项 | 本单适用范围/实际证据 | 结论 |
|---|---|---|
| P01–P04 | 固定候选/基准/工程规则；本轮亲自浏览、DOM/CSS和原图；当前实现无设计重做 | 本轮复核完成；不追认作者实施前阅读事实 |
| P05–P06 | 历史冻结用户确认与发布不由本修正重走；后续决定以工单为准 | 历史前提，未改冻结文件 |
| E01 | 原公开Pi/MCP实际贯通、失败/取消与观测 | 原正常路径PASS，F1/F2/F3 FAIL |
| E02 | 原Store/semantic/graph/Skill/参考/权限保持 | 适用回归PASS；Python图2项NOT_RUN |
| E03 | 授权提案/仓库/账号及默认值 | 本单未改；外派UI相关回归PASS，未做新功能验收 |
| E04–E08 | GitHub云端发布/唯一台账/拉取/保全/恢复/核验 | 未改且非#168范围；仅相关UI/公共会话回归，不称完整云端链PASS |
| E09 | 受影响第三卡/资产panel、四页签、状态/返回/三宽亮暗 | 真实入口与原图完成；U01既有布局差异、U02未知数字口径；非完全一致 |
| E10 | 反例/回归/固定官方包与原公共消费者 | 143项适用测试、字节比对、独立反例；作者原RED输出缺失；总体FAIL |
| E11 | 完整非作者复核、实际截图用户确认、CI/PR/main | 本轮非作者审查FAIL；截图用户确认/PR/CI/main尚未执行 |
| E12 | 云端接单器/工作流安装与真实CAS | 不适用本单；未写远端，未验证真实云端 |
| L01–L03 | WB/远端MCP/其他渠道/远程计算/正式资产写入延期 | 未启用，边界保留 |
| L04 | 真实账号/模型/业务/设备/专业体验 | NOT_RUN，无此授权 |
| D01 | 固定三件及实际映射 | 本轮固定并亲查；U01保留，作者实施前读取证据未提供 |
| D02 | 两条完整链 | 本地受影响链已跑；完整云端链非本单未跑，不标总PASS |
| D03 | 四原则 | 边界保留，F1–F3需修，专项整体FAIL |
| D04 | AB映射、未验证/截图/CI/采用分开 | 本表完成，门禁待执行 |

## 冻结 AB01–21 / spec章节映射

| 条目 | 本单实际范围与证据 | 结论 |
|---|---|---|
| AB01 / §3 | 内部继续/原owner，无新增强制外派 | 相关UI/Host回归PASS；六类全流程非本单新增验收 |
| AB02 / §4.1 | 真Host→Pi→MCP→原Store准确正文 | local-asset-mcp-host目标套与ui-host PASS |
| AB03 / §4.1 | 目录/版本/trace/图/Skill/参考 | 原目标套适用PASS；图Python2SKIP保留 |
| AB04 / §4.2 | owner/profile/current-run/取消/撤权/分页 | 原目标套适用PASS；观测身份去重F2 FAIL |
| AB05 / §4.2 | 故障可定位/可恢复/不串状态 | MCP失败取消单测和实际资产HTTP故障恢复PASS；全部历史范围F3 FAIL |
| AB06–AB07 / §5 | 外派授权和确切外发内容 | 源未改；相关UI回归PASS，未扩权/未外发 |
| AB08–AB10 / §6 | 唯一发布/云台账/有界手动同步 | 非本单范围，未宣称真实云端PASS |
| AB11–AB12 / §6–7 | GitHub实际字节保全/交付读正文 | 非本单范围；资产准确读取不是云端交付验收替代 |
| AB13–AB16 / §6–8 | 幂等/CAS/lease/原Agent核验/停止与迟到 | 共享公共会话适用回归PASS；完整云协议非本单未跑 |
| AB17 / §8 | 原native历史/回退保全 | 新entry追加兼容，原记录未改；F3重建覆盖FAIL |
| AB18 / §9 | Demo信息层级/布局/状态/三宽亮暗/键盘 | 73图/DOM矩阵与准确读Escape/焦点PASS；U01既有布局差异、用户确认待核 |
| AB19 / §2 | 四原则/固定官方包/公开hook/统一Runtime | 官方字节/接线PASS；适配可用性F1、观测F2/F3 FAIL |
| AB20 / §3–8 | 两条完整工程链 | 本地本次适用范围实跑；云端非本单；不能标全项PASS |
| AB21 / §11–12 | 完整复核、截图用户确认、PR/main Check | 当前独立FAIL；后续未执行/未授权部分保持待办 |
| §10旧问题去向 | 不以新结论覆盖旧FAIL/UNKNOWN | 原记录只读保留；无扩大范围 |

## UI 实际观察矩阵

原图命名均在 screenshots/；`{1440,1024,390}-{light,dark}` 代表逐一6张，不是挑选单图。所有尺寸均无整页横向溢出。原始截图已亲查（7张联系表+关键原图），不是仅生成未查看。

| ID / 基准页面与预期 | 生产入口和实跑状态 | 证据 | 差异 / 结论 |
|---|---|---|---|
| U01 #setup桌面三主卡+右侧后续区；移动堆叠 | 设置→连接配置→外派与执行方式；unknown/live-idle/closed/restart/history/reopen-zero | demo-settings-*；settings-{unknown,live-idle,closed,historical,reopened-zero}-*；ui-evidence geometry | 生产桌面2×2四卡+设置分类栏，属基线既有；不是完全同骨架。窄屏堆叠/文字折行通过，差异留PM/用户 |
| U02 未观测/缺旧计数保持未知 | actual unknown=null；兼容缺数字DTO | settings-unknown-*、settings-old-missing-counts-* | null说明无记录；部分扫描F3不准确；缺数字显示0是既有??0口径，未通过“未知不伪0” |
| U03 启动失败不假就绪/错误可定位/原任务重试 | actual组件+synthetic失败DTO，原Host无真启动失败 | settings-failure-*，ui-evidence captures kind字段 | 失败文案、原任务提示/刷新存在；仅组件/视觉证据，MCP真启动故障NOT_RUN |
| U04 #assets主目录+右侧读取/外发分离 | 原项目→合成任务→查看依据；实际enterprise目录/Skill未启用/历史到live | demo-assets-*；assets-normal-*、assets-recovery-*；assets-evidence geometry/text | 主区+约310px右栏保留；生产多失败依据说明和Task外壳，四页签保留。三宽亮暗适用PASS |
| U05 精确版读取与返回/焦点 | 实际Store准确revision读取→弹窗→Escape | assets-exact-read-1440.png；assets-evidence exactRead/escapeClosed/focusAfterEscape | 原文token准确；Escape关闭，焦点回读取按钮；PASS |
| U06 目录失败、原依据/输入保持、恢复 | HTTP503 synthetic故障注入到真实semantic-context请求，再撤故障重查 | assets-failure-*、assets-recovery-*；asset-ui.ts | 显示未读取成功、不冒称无资料，恢复真实条目；PASS于明确合成故障边界 |
| U07 主题/导航/控件默认/无新增审批 | 原主题按钮与实际导航操作；类型默认全部、显示当前任务、无技术必填 | 全部截图/DOM文字；源diff只有状态与refresh | 适用PASS；Case全导航未改未全面重跑，不由本次局部推定全产品PASS |
| U08 PR前截图用户确认 | 本轮73图可查，PM尚未向用户展示并取得本候选确认 | report.md | PENDING；不得以本轮审查或#167图确认替代 |

## 可复现命令索引

在本目录：`node probes.ts`、`node zai-probes.ts`、`node response-wire.ts`、`node budget-probe.ts`。在 `source/`：目标6套与补充4套 test 命令见 report/raw日志开头；`npm run check:agent-sessions`、`npm run build`、`npm audit --audit-level=high`。Node v25.9.0，PATH 指向 `/workspace/scratch/visual-ci-toolchain/bin`。UI：`TMPDIR=/workspace/issue168-first-independent/tmp node ui-host.ts`、`node asset-ui.ts`，仅本机4391/4392/4393及临时Host/Provider端口。完整失败日志保留，不在源树修复。
