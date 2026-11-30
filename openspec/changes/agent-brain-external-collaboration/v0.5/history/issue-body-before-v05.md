**名称与范围（2026-11-29用户决定）：** 本Issue统一称“任务市场一期”，只对应一期开发；本会话持续跟进“任务市场”后续开发。已确认的行为/验收范围不变，原冻结目录名及SHA保留历史追溯。

> **任务市场一期 · PM二审完成，不通过，按用户要求暂停。** 修正候选 `2f6907bd0becb7d72ad52187259f051c2e1875a3` 已复核；[二审报告与证据](https://github.com/gadfly-hbo/OptraCall/blob/7dbfee3fd09915c9209aef3a720ac53ecee0f0ef/openspec/changes/agent-brain-external-collaboration/pm-review-2.md)。用户明确要求“复核完成后停住，如有问题，也不要马上接手修正”，本轮不接修、不安排第三次领取/返工、不创建PR、不合并、不关闭Issue。首审候选及旧结论保留；设计确认继续有效。
>
> 用户本会话原话：“确认这套完整方案”；随后补充：“Issue已经被领取了，不过没关系，我确认这套方案，你知晓下”。已核对[既有确认登记](https://github.com/gadfly-hbo/OptraCall/issues/155#issuecomment-7238712197)和[Qoder领取回执](https://github.com/gadfly-hbo/OptraCall/issues/155#issuecomment-7238712430)，均指向以下同一冻结提交/摘要。不重新发单、释放、转派或重复领取。

用户已确认的冻结完整提交：`2f6013fd759ebac5b37999c82817e3461a245107`（工作分支 `codex/agent-brain-external-collaboration`，main核对为 `74030911ade7a9e06ad1a0213d1fcb93ecbba6dd`）。本版整体设计确认已完成，P05已满足；冻结文件中的“待确认”及P05未勾选为当时快照，保留原字节，由本确认记录更新状态。

| 确认件 | SHA-256 |
| --- | --- |
| [spec.md](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/spec.md) | `56522ef4db656ed047864cd9cc897fec0544bb627dd5fcf8bf26af82a27d9375` |
| [tasks.md](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/tasks.md) | `fe12198ab553abc388b74dc3dc94818d09b358b2e27bde527b0b9fed45fbd9bd` |
| [ui-demo.html](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/ui-demo.html) | `9a5626d5efe69f2d5a4c22ee234919a4abd07e4c190a0fb996a9449cd062fcb4` |

已完成作者浏览器检查与[非作者准备复核](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/preparation-review.md)，仅证明设计/合成原型，不代表真实产品或WorkBuddy联调。

---

# Issue #155 · 任务市场一期（v0.3）

v0.3 · 2026-11-28 · PM Agent：Codex

**当前状态：用户已确认v0.3整包，领取方修正已交回，PM二审完成且不通过；暂停等待用户后续安排。** 受验候选为2f6907bd，最新main为418a8f8；仍以固定v0.3三件及用户决定为基准。已修项、未闭项和NOT_RUN分别保全，不改写原候选或历史PASS/FAIL。本轮不接修、不转派、不安排第三次领取，当前进度以本单最新PM回执为准。

## 目标与执行方式

OptraCall负责方向、目标、计划、任务与成果/反馈/资产闭环；外部Agent承担授权工作片段。原六类普通合格Task保留内部执行，外派不新增Task域。

1. **内部完成始终可选。** Agent推荐外派也可选择“在OptraCall内完成”；沿原工具/权限/会话继续，保留草稿、Task及准确Case来源。全部外部连接未配也可内部继续，零Issue发布、零外部触发、零外派授权/资产增权；能力不足如实说明，不假报已完成。
2. **GitHub Issue通用外派为基础。** 明确授权后在指定可信仓库发Issue；获准通用Agent认证领取、按任务调用受保护资产/工作MCP、交回材料，原Task Agent核验/保存/续接。无WorkBuddy账号、在线助手、OAuth、Connector或联合测试也须独立闭环；无人领取显示等待，不自动唤起其他执行器。GitHub评论/assignee/关单不代表认证、资产权或验收。
3. **WorkBuddy远程触发仅为可选适配。** 默认未验证禁用；具体配置真实API→同一MCP领取/查读→交付→原Task核验联合测试通过后，才可由用户主动选择。单项API/在线/Connector成功不足。可跨环境调用已在线授权助手，不承诺开机、唤醒睡眠MacBook、启动已退出应用或同账号多设备精确路由，不做WorkBuddy云任务。离线/未配/失败不阻断基础路径，不静默切换已发工作或重派。Demo启用状态仅模拟，真实联调未完成。

每份外派授权默认1work/24h、较低已批准策略优先；GitHub/MCP适用额度/未知费用与WorkBuddy分开。只有选用WorkBuddy才额外占最多3次API触发含修订，submitted/UNKNOWN占额，跨turn/revision不重置。内部和纯GitHub不申请或消耗WorkBuddy额度。

## 基线与本轮确认件

本轮origin/main：74030911ade7a9e06ad1a0213d1fcb93ecbba6dd，含#150–#153，准备分支已合入；领取/集成前重核最新main。分支codex/agent-brain-external-collaboration。确认版完整SHA/三个摘要已固定在本Issue顶部并读回，是本版实施基准。领取回执使用同一三件，工程实际进展以既有领取方后续回执核定。

- [spec v0.3](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/spec.md)、[任务清单v0.3](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/tasks.md)、[可点击UI Demo](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/ui-demo.html)，下载HTML后用浏览器打开，无真实外部调用。
- [Demo指南](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/demo-guide.md)、[本版取舍与覆盖](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/changes-v0.3.md)、[用户决定](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/decisions.md)、[UI骨架/生产映射](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/ui-mapping.md)。
- [main接缝](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/main-alignment.md)、[复用核对](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/reuse-audit.md)、[官方接入研究及未证明项](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/integration-research.md)、[准备结果](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/result.md)、[独立准备复核](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/preparation-review.md)。

原v0.2确认提交0ff60301fed16321b35f315f15329e415a178450及[原结果](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/result-v0.2.md)/[复核](https://github.com/gadfly-hbo/OptraCall/blob/2f6013fd759ebac5b37999c82817e3461a245107/openspec/changes/agent-brain-external-collaboration/preparation-review-v0.2.md)/evidence/v0.2原样保全；旧PASS不覆盖v0.3。旧Issue发布回执publication.md/published-issue.md仅为历史。

## 工程范围与验收

以spec全部条款/AB01–AB18、任务清单E01–E07及用户确认的Demo共同验收；E08真实采用单列。工程实际完成情况以交回候选及PM逐项复核为准；本次二审确认多项修复，同时仍有正式入口、正文读取、授权合同与状态一致性等未闭项，不能将E01–E07全部记为通过。

- E01内部/外派明确选择、授权、资源和原Task/Case/草稿保全；E02完全不依赖WorkBuddy的GitHub发布/修订/通用认证领取与UNKNOWN幂等。
- E03原实例资产/工作远端MCP：标准Streamable HTTP/OAuth/可信principal、显式企业、精确ref/version/hash与原资格相交；无claim不给资产，目录/trace/分页不泄漏，仅读不执行/写入。
- E04有效claim/epoch/租约/交付字节与manifest保全、修订和迟到历史；原Agent专业核验/原工具保存、同owner一次新turn续接，精确work/revision/delivery/hash/grant进原指纹/providedContext，外部输入非用户原话。busy/暂停/取消/重启/UNKNOWN不重放、不覆盖新稿。
- E05可选WorkBuddy工程合同/禁用与启用门槛独立验；跨环境限制、账号消息关联/同连接安全占用及触发额度不污染通用路径。真实联合验证另列E08，未做就不启用。
- E06沿最新Decision Case日常工作台，Task为主入口、准确原项目/Case行只读摘要；不新增首页收件，不把外部接受冒认Case回应/ProjectWork等待/目标实绩或资产发布。亮暗1440/1024/390、键盘/焦点/长内容、原消费者兼容。
- E07固定官方Pi1.4.0/MCP1.32.2、Interface v3、project-tasks普通合格owner/profile和统一Runtime；Host管权限/环境，Agent管方法。先有效RED/反例，再最小实现；实际Host/Pi/标准MCP/TLS/OAuth/模拟供应商与通用客户端核心闭环，可选适配另验。

允许修改范围按spec第12节；Codex负责Host/Agent/SDK接缝与整合，领取时明确实际唯一写入者。飞书/邮箱完整外派、WorkBuddy云任务、第二Runtime/正式资产库、远端计算/Skill分发/正式资产写入均不在本期。原项目/会话/native/草稿/文件/原始FAIL与UNKNOWN保全。真实账号/公网部署/设备服务/模型及业务动作另核有效授权。

## 领取、审核与交付门禁

**本版确认已完成；首次退回后的二次领取修正已交回，PM二审不通过并按用户要求暂停。** 历史领取身份、分支、基线及授权按实际回执核对；继续保留现有候选与工作树归属。本次复核不释放、转派或发起第三次领取，不自动接修；等待用户后续安排。

受影响UI编码前，领取者亲自在真实浏览器渲染/操作确认Demo、查看画面/截图、读DOM/CSS，回执页面/状态与生产组件/真实数据映射。切片/返工同视口对照。最终独立复核者须非完整候选任一作者，按每条spec/每项任务/Demo页面布局导航状态交互形成矩阵，不能只核innerText、hash或作者总PASS。

PM开PR（含draft）前必须实际向用户展示该候选真实产品截图及差异，记录源码/构建/环境/合成数据/页面状态/视口/原图与明确确认；静态Demo和本轮准备截图不替代。任务分支可按授权先提交推送回执。确认后main/代码/构建/配置/输入变化影响UI时补受影响复核/截图/用户确认。之后核实际PR head全量Check、有效合并授权、准确main push Check，再同Issue工程回填/关单。当前不创建PR、不合并。

通常流程为首次审核可退回一次；二审终审仍有问题时PM在同Issue直接接手修复—非作者复核—开PR—CI—合并，遵守相同截图和授权门禁。**本轮适用用户最新明确决定：二次复核完成后停住，即使有问题也不马上接手修正。因此暂不执行自动接修，不安排第三次领取/返工，不推进PR或合并。**回执列远端完整SHA、三基准/阅读映射、AB/E全矩阵、命令/截图/运行身份、FAIL/UNKNOWN/NOT_RUN/跳过、兼容/回退。提交/PR用Refs #155，不用合并自动关单关键字。工程CI、真实采用、专业质量和用户产品体验分别报告。
