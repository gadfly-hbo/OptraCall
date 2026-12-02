# Issue #176 · R1 二审与 PM 接手

**当前结论：R1 二审未通过后，PM 已接手修正；最终 A26 功能、安全边界、SDK 与四原则独立复核通过，云端完整 Check 通过。任务卡片按钮主次有已记录的继承差异，AC13/UI 接受等待用户明确确认；尚未开 PR、未合并、未工程结案。**

冻结确认基准：ee4afd104a0c3ac1529b772b795653b901598272，v0.2 原 spec / tasks / demo-guide / ui-demo 零改动。最新 main：8bb498fcbc0a756c7a4b7646b000cfb8c3680594。R1 原候选：1d8ef0ddda33102fdca8c1bf57c73c80d0e36293；原作者 Antigravity 已停写。

二审独立结论 REQUEST_CHANGES。独立 R1 report/matrix/raw 已封存（212 载荷，manifest ffb436f971008612fd863d74b49b97ed02daae6b951ca658c0eded50cdb0c439）。二审后 PM 按工程规范共享流程第5项接收当前候选继续修正，不再第三次退回领取；写入归属回执7339277161，UI浏览器实际阅读回执7339402321。

## 本轮事实与修正

| 范围 | 原始反例 | 最终实现 |
| --- | --- | --- |
| F4 撤权审计 | 存在 UNKNOWN cancel 时仍整页读取新交付评论；落快照期间撤权仍返回并保存新文件名 | audit-only 不扫描新评论、不盲重发 UNKNOWN；分页前后检查；快照写前/写后/返回前清交付引用；仅原取消回执 |
| F6 草稿与隐私 | App 关闭即卸载导致六布局丢稿；退役提示回显旧标题 | 保留同 owner Drawer 实例；本机事实核定前不挂旧表单；纪元变化原子清空活跃草稿，隐藏会话内退役保留且提示无旧内容 |
| AC13 窄屏 | 390 viewport 抽屉内容宽540，表单/hash被裁 | 原CSS grid minmax(0,1fr)、子项min-width:0与hash折行 |
| F2/F3 确认依据 | 可省略完整预览确认；旧预览缺权限/绑定纪元；缺selectionDigest的旧元数据仍被接受 | 受限新授权必带确认版原permissionDigest/bindingSelectionDigest；旧确认拒绝，旧未知记录遮蔽，普通合同不变 |
| AC11 保全提交 | canPreserve调用后等待原Store锁，期间撤权仍落新正文/文件 | 原Store可选提交guard在获锁后与原子rename前重核；原Preserve失败清理本轮文件，不建立新权限存储 |
| AC11 取消 | await canPreserve内部取消但返回true仍提交 | 同一检查在await前后均查原signal/isCurrentRound |
| AC07/09 绑定与旧上下文 | 真实Pi在重新绑定后仍收到旧proposal/work/delivery正文；原HTTP/UI还把自动授权通知当真实用户原话豁免 | 单Task原.policy缓存退役→原prepare产生新floor；原SSE清派生缓存后只恢复观察；native preparedAt对原floor核提案；原Hostrun SHA/quote资格核真实用户，false/unknown的自动注入不豁免，原native不改 |
| AC07 当前页面 | 已打开抽屉未接权限撤回/到期/新包变化 | 复用原Task SSE发送无正文permission.changed→原App dispatchNonce→本机options重读；无新增轮询/模型/用户步骤 |
| AC05 文字与标题 | 单行input静默改写粘贴换行并限500；preview标题有实际publisher不存在的前缀 | 恢复冻结textarea与原Host4000上限；受限授权保留原字段字节，非法内容由Host拒绝；preview title/body同原Transport逐字节对照 |
| AC11 取消后下一片段 | 精确verified cancel ACK已确认停止，但UNKNOWN发布记录永远阻塞下一片段 | 只解除该原cancel的未知执行槽，保留UNKNOWN原始字节状态；24h额度、create UNKNOWN、其他待核仍阻断 |
| AC06 准入末端 | 原核心可读性查策略后读Store仍沿用旧策略快照 | 读Store后再核原策略，前后均需可读 |

F1实际原Pi五工具、F5原Host绑定入口、F7默认关闭均由独立实跑继续复核，未靠作者总PASS代替。普通/建设owner保留原合同，个人连接工具仍禁用。

## 四原则

Host只管原权威授权、可信连接、准入、实际字节和收尾；Agent仍通过官方Pi自主propose/read/publish/delivery-read/review。复用原ResourceGrantStore、ExternalWorkStore、Task SSE、原connector与官方Pi1.4.0/MCP1.32.2，不改SDK、不新造Runtime或权限权威。一次范围确认、一键手动拉取、原自动有限cancel、原任务收成果；缺权限有准确原因，内部完成常驻，无新增人工审批或后台GitHub轮询。

## 保留的失败与限制

- A6中间候选整库run在标题字段后续修正时主动中断，不能报PASS。原日志保留一项analysis-delivery-native-v020的6秒IR观察窗失败：作者已完成，IR enabled decision在原native内，但后续完成未于窗内观察到；provider无错误。随后同一原文件与UI独立诊断34/34通过，未改原模块、断言或超时。最终完整check另以稳定候选执行，原失败不覆盖。
- 一批定向命令误写不存在的project-observation.test.ts；不计该不存在文件覆盖。已另跑真实task-observation/observation-request-model/feedback-observation-contract，28PASS。
- feac959构建npm退出文件为0、原log与stamp完整，工具session末端异常报1；不将该session本身视作全量通过。最终固定候选独立构建另验。
- 真实GitHub平台、真实LLM、真实企业/用户数据、Mac sandbox-exec与设备部署未授权，NOT_RUN。合成Provider/MCP/平台夹具不冒充这些真实验收。
- 用户最终截图确认、PR、实际head CI、合并与main push CI待后续门禁；本记录不提前声明通过。


## 最终固定源与验证身份

- 产品候选：`a26e44dd51f96e6dec1552a2e1935250218e1c9a`。
- PM 任务分支 `codex/issue-176-pm-final` 已快进并推送该候选，main仍为8bb498f。
- 绑定与提案82相关检查、共享接缝87检查、消息来源51检查及类型检查通过；批次存在重叠，不将这些数量相加当独立用例总数。
- D424完整检查4470总／4268PASS／1FAIL／201SKIP，唯一失败是原Test Host固定10秒启动计时器；当次npm check未进入build。停止其他合成实例后，同源码、不改断言/计时器的DA08单项PASS4789ms；不据此推断整库已通过或确定资源根因。
- 最终完整适用检查使用既有GitHub Check `workflow_dispatch`，精确head A26，run[46855974854](https://github.com/gadfly-hbo/OptraCall/actions/runs/46855974854)，强制full选择、标准锁文件安装、npm run check和high审计。它不替代后续PR实际head和main push各自的CI。
- 最终完整 Check 实际为 **4473 总 / 4271 PASS / 0 FAIL / 202 SKIP**；`npm run check:agent-sessions`、原全库测试、typecheck、构建与 stamp 均成功，高危审计成功（0 high/critical、2 moderate）。原日志见 [pm/manual-full-ci.log](pm/manual-full-ci.log)，SHA256 `46be6efba506e74aceebadf6bfbb2cb8e691b149ffb7244de5966d2f80c34003`；[run 元数据](pm/manual-full-ci-run.json)与[job 步骤](pm/manual-full-ci-jobs.json)核为 workflow_dispatch / head A26 / attempt1 / success。202 条为原条件跳过，不将跳过当已验。独立核定201条名称与旧本地检查一致；多出的1条为原 PPT render 用例的 `pypdfium2` 能力探针未满足（`tests/ppt-refiner-api.test.ts:90`），该模块源码未改。原 DA08 在最终全库中实际 PASS；旧 D424 启动超时 FAIL 仍保留。详细独立读回见 [final-independent/raw/final-ci/ci-readback.json](final-independent/raw/final-ci/ci-readback.json)。
- 最终独立完整报告及子 manifest 另附；尚未取得用户截图确认、尚无 PR 或合并。


## 接收索引与实际产品路径

最终独立逐条结论见 [final-independent/matrix.md](final-independent/matrix.md)，实际产品三宽亮暗原图见 [final-independent/user-gallery.md](final-independent/user-gallery.md)。R1 二审原 REQUEST_CHANGES 见 [r1-independent/report.md](r1-independent/report.md)，首审原结论仍在 [4f75f46 归档](https://github.com/gadfly-hbo/OptraCall/tree/4f75f46f3302fba3452088d2ef0345c648e0251d/openspec/changes/member-pack-external-dispatch/evidence/pm-first-review)。[archive-manifest.json](archive-manifest.json) 是本次批准载荷清单。

最终实际原 Host→官方 Pi1.4.0→合成 Provider→官方 MCP1.32.2 connector→合成平台五窄工具成功，个人 service 工具数0。一个实际成功发布的正文3851 UTF-8字节，SHA256 `9f1f85f80c164c1fcce7a0607326034cd8e176b91fa55f47e0002ede6db3ea77`，DOM=冻结=Transport、title也逐字相同。代表图另一个3931B草稿与各视口重预览各有自己的hash，不能混充同一工单。

重绑与原全局GitHub disconnect 后，原work/delivery工具准确拒绝、下一真实Pi请求无旧goal/summary/review.reason。11个原GET完整payload与task/summary/options均读回，实际chat/history DOM也无旧内容；原用户原话保留。原native前缀不改。原grant撤回与重复撤回仅一次cancel，resume403。实际产品出现connector_failed只证明该失败状态呈现，精确audit-only门禁另由原模块可信合成上游正负例证明，不借提前拒绝冒充目标验证。

独立驱动夹具的四次设置失败原样保留：错误按钮定位、模拟Issue编号/URL不一致导致正确UNKNOWN、原Pi未空闲时正确409、跨工单复用交付键正确409。修复测试驱动后在新隔离根v5通过，没有改产品/SDK/断言/超时、没有盲重试原UNKNOWN工单。原代码缺陷和驱动错误分别记录。

本轮可公开载荷均按子manifest逐项验证长度/hash并核实际Git对象，不只检查本机文件。原现场仍保留，未清理其他工作树或设备。本目录及人读接入说明、result当前状态的后续归档更新不改变已受验产品代码、冻结要求、构建/配置/输入，须由独立复核核定后才沿用A26产品证据；不得将归档提交冒充A26原运行身份。


## 最终截图的一处继承差异（用户尚未接受）

冻结 Demo 的任务卡片以“查看外派确认”为紫色主按钮，内部完成为次按钮；实际 A26 任务卡片沿用 main 原样，以“在 OptraCall 内完成”为主按钮，外派确认入口为次按钮。抽屉底部“确认外派，范围内自主推进”仍为主按钮，两条完成路径、权限及确认流程均正常。冻结 spec §6 / demo-guide 明确原任务接线与内部可选，但没有另写按钮优先级要求；独立复核核为非功能/安全阻断的可见继承差异，**AC13 不能写成完全视觉一致 PASS，保留待用户对最终截图明确接受**。继承自 main 不等于用户已批准；若不接受，须先修复、重验受影响截图与复核，再推进 PR。真实截图展示记录见 [pm/final-screenshot-display.json](pm/final-screenshot-display.json)。


最终独立证据已封存停写：399 载荷 / 48,078,332 字节，manifest SHA256 `0fdb2a5448e2afcdebfc2371502782392cf5f40ee577e0d693d85d88a40ed6c8`。R1 原封存212载荷与 PM136项日志/图/显示回执共同纳入总清单；三个子manifest保留原字节，控制件另列。所有本机唯一现场仍保留；复制只取批准载荷，排除540项独立现场文件及PM live根。
