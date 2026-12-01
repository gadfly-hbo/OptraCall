# Issue #166 · PM 二审终审与证据索引

2026-12-01 · PM：Codex /root。本记录区分实现复核、工程检查、用户截图确认、平台联调和 Git/CI，不以其中一项代替另一项。

## 候选与确认依据

- 实际受验产品/测试提交：`715a9c406a38b1b5ceec0b02d8eea3d4076e5469`；main 基线：`07c038dd228deacb35d3be64e1e9dace0f92f959`。
- 冻结输入：`7cc59ea57d16848667d3f743d37c743dfb5650d1` 上 v0.5 spec/tasks/Demo，摘要已由 PM 与非作者复核者分别核对；本轮未更改其验收要求。
- [二次交回](https://github.com/gadfly-hbo/OptraCall/issues/166#issuecomment-7303563040)、[PM 接收与终审归属](https://github.com/gadfly-hbo/OptraCall/issues/166#issuecomment-7303627355)。领取方停写，PM 负责后续集成；不再第三次外发。
- [首审 FAIL](https://github.com/gadfly-hbo/OptraCall/issues/166#issuecomment-7302767611) 与原候选/分支/工作树/证据保留。PM 本轮未修改产品源码、测试、依赖、构建配置或 CI。

## 终审结论

**本单隔离工程范围的实现复核 PASS，R1 已修正；工程尚未结案。** 非作者完整复核、矩阵及原始输出见 [独立报告](evidence/pm-final/independent/review.md)。本记录新增文件不构成新的产品实现，最终提交身份与受验源码的对应关系须由最终增量复核核定。

| 验收 | 终审结果与证据 | 边界 |
| --- | --- | --- |
| I166-01 Actions 初始化 | 仅精确 canonical 空树404兼容；固定 genesis/零父/非空占位/其它404等负例及原 REST register+claim→readiness 通过 | 合成平台，不是真实 GitHub 安装 |
| I166-02 / R1 原 Host 接缝 | server 复用既有 mapRejection，原连接的 service_evidence_missing 恢复为 typed cloud_evidence_missing；首笔已封口 seq0 六对照6/6、具体树路径断言通过 | 未放宽401/403/未知错误/其它树404，未改变证明、CAS或状态格式 |
| I166-03 核对入口 | verified真实仓库范围可达；原Host/原连接/平台替身经实际按钮得到ready，401/403、缺seal、保护缺证拒绝，恢复后再次ready；打开/重开页面零自动上游读取 | 连接与事实均为合成，未核验真实账号 |
| I166-04 诊断 | reason/stage/数字HTTP受控，未知错误脱敏；敏感message/URL/header/正文不回显 | 错误码不是就绪证明 |
| I166-05 说明 | 固定根与远端回读、独立测试Issue/v2、C/W/签名/保护/run/封口、回退及原失败链接均已读验 | 模板未执行，不授予真实写/安装权限 |
| 四原则与官方依赖 | 复用原connector/readiness/error mapper；未增加Runtime/专业步骤/轮询/日常技术必填；Pi1.4.0/pi-ai1.4.0/MCP1.32.2实际安装与官方归档逐文件一致 | 未替代依赖审计，也未对全部传递依赖逐文件验包 |

PM 受影响回归183/183通过、0跳过。非作者独立145项检查通过（有不同层次重复覆盖，不当作145个独立需求）；覆盖实际Host六对照、REST/CAS/entry/readiness/pull、封口/幂等/协议/配置、真实producer未知响应等。

Linux / Node25.9.0 原命令完整重跑 `npm run check` 实际 exit0：4368项、4169通过、0失败、0取消、199条件跳过；会话边界检查、类型检查及构建通过。构建为 `0.1.0-mvp.4 715a9c4`，源码树 `45f6f7749573b263bdcc7b64a92fc43093dd0633`、dirty=false，2026-12-01T07:56:24.047Z。见[完整原日志gzip](evidence/pm-final/full-check-repeat-715a9c4.log.gz)、[退出记录](evidence/pm-final/full-check-repeat-exit.json)与[构建身份](evidence/pm-final/tested-build.json)。199条件跳过的原因保留在原输出，不能写成所有平台和真实模型均已验证。

## 原始失败、重跑与未解决线索

首轮 Linux 完整检查为4368项/4168通过/1失败/199条件跳过、exit1。唯一失败是测试夹具等待Host的10秒启动就绪超时，未进入Case业务；具体启动延迟原因 UNKNOWN。失败后该文件进程未退出，PM定点SIGTERM自有测试文件子进程使其余收集继续，干预也保留，原运行不得计PASS。夹具先启动合成Provider、Host成功后才注册清理，存在启动失败绕过清理的源码线索；本次未证明它是唯一活动句柄，也未修正此共有测试基础设施。

首次原日志、退出结果、干预、单项复现及非作者[失败分类报告](evidence/pm-final/independent/full-check-failure-review.md)并列保留。额外UI验证服务关闭后，以原源码、原命令、原超时/断言完整重跑；重跑结果不追改首次FAIL，也不证明启动延迟根因已修复。详细身份、计数和原始字节摘要见 [verification-summary.json](evidence/pm-final/verification-summary.json)。

`npm audit --audit-level=high`实际exit1、3 critical+1 moderate，与既有锁定依赖相同，另由[#171](https://github.com/gadfly-hbo/OptraCall/issues/171)跟踪。没有升级/降级Pi、改lock、overrides或审计阈值。当前没有PR CI结果，不把本地审计写成已经发生的GitHub CI失败。

## 真实产品截图及已知差异

所有本轮真实产品截图来自715源码的真实产品dev入口、隔离合成连接、原Host/原连接和本地HTTP平台替身，未注入页面样式。ready截图不使用直接ready回调替代原读取链；浏览器消费的是预置seq0封口事实，并未在真实GitHub生成register。页面/状态、视口、时间、DOM/CSS、请求和实际响应见[矩阵](evidence/pm-final/independent/browser-matrix.json)、[缓存重开](evidence/pm-final/independent/browser-cached-ready.json)和[公开清单](evidence/pm-final/independent/public-evidence-manifest.json)。

- [1440亮色：缓存就绪与工作流](evidence/pm-final/independent/screens/product-cached-ready-receiver-1440-light.png)
- [1024亮色](evidence/pm-final/independent/screens/product-cached-ready-receiver-1024-light.png)
- [390亮色](evidence/pm-final/independent/screens/product-cached-ready-receiver-390-light.png) / [390暗色](evidence/pm-final/independent/screens/product-cached-ready-receiver-390-dark.png)
- [未配置](evidence/pm-final/independent/screens/product-unconfigured-1440-light.png)、[未核对](evidence/pm-final/independent/screens/product-not-checked-1440-light.png)、[权限失败](evidence/pm-final/independent/screens/product-canonical403-390-dark.png)、[保护失败](evidence/pm-final/independent/screens/product-protection403-390-dark.png)、[恢复](evidence/pm-final/independent/screens/product-canonical404-390-dark.png)

保留以下既有差异，不宣称整个设置页与冻结Demo一致：Demo1440/1024左三卡+右后续范围，产品1440为2×2、1024/390单列，含原设置子导航；未配置核对无时间行；即时ready POST显示checkedAt但无workflow，重开GET补workflow却不保留checkedAt；部分原因无中文映射，窄屏长原因会挤压标题换行。以上本轮未新增，未擅自重排；逐项判定见独立矩阵。三宽亮暗无横向溢出，所测页面console/page错误为0。

## 门禁、后续与保全

PR前用户针对本候选的真实截图明确确认：待完成。真实GitHub安装/权限/保护变更、真实issue_comment首登与产品ready：NOT_RUN，未获所需授权。真实模型/私有经营资料/Mac设备操作均未执行。PR、实际head全量Check、获授权squash、main push全量Check和工程结案均未发生。

实现复核PASS不能越过上述门禁。Issue保持Open；用户自行安排双端更新和服务切换，本次未部署。源码/状态结构不变，旧代码回退对canonical404失败关闭，不重建/强推ref或覆盖新状态。

本目录仅归档公开代码、合成身份/资料、受控日志和未修图原图，排除运行存储/凭据文件、缓存、归档包和浏览器profile。复现脚本保持原始字节，需按报告还原到仓库`.local/independent-final/`路径后运行，不能从归档深层路径直接运行冒充复现。原`.local`及所有工作树继续保留。固定提交上的必要证据推送后由PM实际读回，最终记录增量由独立复核者核定；截图展示与用户结论另在Issue记录。
