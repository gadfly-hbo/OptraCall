## PM首次审核：不通过，退回一次 · 任务市场一期

PM Agent：Codex。固定候选 `be15a589b8e099d3073bca3ae88094b22ceed135`；最新main `418a8f8a2d6c627cd1984a4e87924b1349228bb2` 已包含。冻结spec/任务清单/Demo仍为用户确认的 `2f6013fd759ebac5b37999c82817e3461a245107`，三件摘要一致。

按用户最新决定，名称统一为**任务市场一期**，本Issue只对应一期开发；本会话继续跟进任务市场后续开发，不扩大本单已确认范围。

[完整PM报告、逐项矩阵和返工验收](https://github.com/gadfly-hbo/OptraCall/blob/699d8502f59a09741d28b33c2f6222005c0f488d/openspec/changes/agent-brain-external-collaboration/pm-review-1.md) · [运行时独立报告](https://github.com/gadfly-hbo/OptraCall/blob/699d8502f59a09741d28b33c2f6222005c0f488d/openspec/changes/agent-brain-external-collaboration/evidence/pm-review-1/runtime/report.md) · [权限/状态独立报告](https://github.com/gadfly-hbo/OptraCall/blob/699d8502f59a09741d28b33c2f6222005c0f488d/openspec/changes/agent-brain-external-collaboration/evidence/pm-review-1/security/report.md) · [真实UI独立报告](https://github.com/gadfly-hbo/OptraCall/blob/699d8502f59a09741d28b33c2f6222005c0f488d/openspec/changes/agent-brain-external-collaboration/evidence/pm-review-1/ui/report.md)

### 必须返工

- **R01/P1：核心产品链未装配。** 原Task Agent没有外派/交付核验port；MCP/OAuth和原资产reader、Inbox及实时续接无生产装配。真实Host相应入口404；已保全结果运行中/显式恢复后不续接，重启才同native续接一次，核验reviews仍0。测试手工拼装模块、fake reader/假的startMessage及直接recordReview不能代替E07实际Host/Pi闭环。这是E03/E04/E07工程缺口，不能归入E08真实账号/部署。
- **R02/P1：真实授权路径停在准备发布。** 确认后仅POST authorize，publications=[]；资产候选固定空数组，已验证WB模式也无选择/持久接线。需按授权由原Agent推进，接真实合格资产、准确执行者/企业及模式快照。
- **R03/P1：跨Task取消。** 真实HTTP可经Task B的URL取消Task A的work，返回200；必须在port/路由核准确owner。
- **S01–S06：权限/状态反例。** 过期租约仍作当前交付；异步保存跨到期仍preserved；全局幂等键返回另一Task/principal交付事实；已接受work释放后可重领；取消UNKNOWN工作丢弃历史额度/忽略未核操作；过期grant仍发新GitHub写入。六项均用Node25.9.0和合成上下文独立复现，具体前提/优先级/代码行/正确拒绝条件在报告。
- **U01/U02：冻结交互与骨架。** modal焦点留背景且Tab可操作背景；180px冻结侧栏变252px，Task标题/归属/四入口与实际层级导航不同。修正到冻结Demo，确需实质变更先提交具体取舍决定，不能改Demo迁就实现。

边界检查及build在Node25.9.0通过。六用途内部选择/草稿、无横溢出、只读快照、重启同native续接等有局部正证据。全库npm test启动后在首审阻断确认时由PM中止，记录**未完成，不是全量PASS**；原始日志、脚本失败及纠正保留。真实账号/公网/设备/专业采用未跑；真实Case完整返回链、全部异常状态仍待完整验收。UI复核的三基准阅读顺序偏差已如实记载，不声称流程全面合规。这里是定位返工的FAIL结论，不是开PR截图确认。

### 二次领取与交回

**本次为PM第1次退回，释放首次领取。** 领取方此前所谓“首/二审”是作者侧预检，不计PM审核次数。返工责任方：原领取方Qoder；从上面固定候选续修，在本单回执二次领取的实际Agent/实例、分支、完整基线与写入归属。沿用原分支时先安全释放工作树占用，保留WIP；不要从新main另起重做或漏带现有候选。

一次性补齐报告各项，按原AB01–AB18/E清单保留真实结果、永久反例、实际原Task闭环、同视口Demo/产品逐项矩阵；推送新完整SHA并停止写入后交回PM。**下一次为PM二审终审**，其后发现问题由PM接收候选直接修复，不再安排第三次领取。

本轮PM未修改产品实现、未开PR/合并/关单，未切设备服务。
