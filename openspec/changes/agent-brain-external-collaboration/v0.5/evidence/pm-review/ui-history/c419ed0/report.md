# Issue155 v0.5 · c419ed0 非作者 UI/交互独立复核

**结论：FAIL。** 当前准确资产/Skill/参考/图预览及逐交付文件正文采用内联ed-card，偏离冻结Demo的modal交互，用户未授权此设计偏离；工程规范不允许以原组件复用免除。下列已证功能及边界仍仅为各自PASS_SCOPED，不能据此关闭AB18或AB21。最终产品 `c419ed0bafb573926015d1cccf25097c6d8764cc`。171 行预期保持原身份，`matrix.json/csv/md`逐行区分本人真实浏览器、同伴独立后端、受影响代码等价、延期及未来门禁。真实用户产品截图确认、适用完整检查、PR/head/main CI 和合并分别登记，未在这里提前通过。

## 固定输入与方法

完整读取 AGENTS、工程规范 v1.18 §3/§4、四原则及相关统一接入要求，先从冻结 `7cc59ea57d16848667d3f743d37c743dfb5650d1` 的 spec/tasks/ui-demo/demo-guide 导出预期，再实际操作冻结 Demo 与真正产品。三件摘要为 spec `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`、tasks `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`、Demo `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`；guide `0c66e3361289f38d1b59e27c0bd597e821d1eb213e6a4254c3d70b1c2700585f`。最终与冻结四件逐字节一致，身份见 inputs/evidence-applicability。

作者总 PASS、单个 HTTP200、innerText 或测试没有替代实际渲染。本人与候选实现独立，只读源码/测试/规格，未委派，无 GitHub/Issue/PR 写入。所有夹具、合成运行数据及脚本只在本人 `.local/issue155-v05-*` 隔离根；未改产品、注入 CSS/DOM 美化、触碰真实业务/模型/账号。浏览器和 Host 外网被阻断或明确映射到 loopback 合成平台。真实 Chromium156.0.8078.79/Playwright1.62.1；产品 Node25.9.0，辅助 Node24.22.1。图谱工具不可用后使用 rg。原 PNG 经 view_image 亲自查看，完整名单见 viewed-originals。

最终独立 build PASS，tree `bf41225345bce6ccc0945be7208e61b196feb5c6`、builtAt `2026-11-30T10:49:21.397Z`、dirty=false。静态文件复制到自身不可变 dist；manifest 记录实际 JS/CSS 文件及 SHA256。源码最后仍 clean，无官方包/依赖/冻结输入变化。相对 52aea80，运行源仅 external-dispatch.css 的边界变量改变；测试清理另有提交，不改断言或业务。未把 52 完整功能实跑伪称全部在 c419 重新运行。

## 本人实际验证

- **原六 Task、Case、原成果。** 无 GitHub/WB/云端 MCP的正常 runHost，六类逐一选内部，work0→0、原六草稿和项目用户保存报告 hash 保持。Case 当前事项/全部范围、四页签、准确来源沿 Task 四页签/报告/资产保持，返回原任务行焦点，未因浏览注入执行上下文。默认文件栏不再压缩页面；180px侧栏、310px保留栏。报告实际固定来源附件和准确报告 hash，桌面按需展开、390 原生 drawer；Tab不进入页面背景，Escape回原引用。
- **准确建议与授权。** 原 Pi/native external_work_propose 产生实际 owner 对应提案，不再固定推荐。准备前按原事件连接就绪禁用，连接延迟2200ms时仅此按钮禁用、内部继续可用；恢复后明确点击恰好1条消息及真实提案，业务措辞无工具名。540px/窄全宽抽屉、企业名/可信账户仓库、目标/片段/禁做/验收、确切摘录、零披露、期限/额度及 auto 许可；候选读取故障后编辑值/许可保持并可重试。初焦点 ed-goal、inert背景、32次Tab不逸出，Escape回触发。只读授权快照没有 editable 控件。
- **正常云工程链。** 使用正常 runHost 默认0600私有配置发现，未注入 fake-ready。原 Pi发布工具→原 GitHub connector/官方 MCP schema与最小ACK→原receiver入口/REST/真实本地Git CAS→显式UI pull→真实固定SHA文件与评论字节保全→原Pi实际读正文和 result.txt→accepted/needs-supplement/rejected。平台签名、Actions、rulesets、App/run/job 等事实明确合成，不声称真实部署或权限已获批。云工作、文件保全、原Agent判断及控制pending/后续可信确认分区；claimed是待开工，start后才running。
- **新失败与保全。** 真实坏hash两页明确“交付未保全，不能验收/文件内容与清单不一致”，无失败DeliveryRef/核验按钮；旧r1保全及不足与r2坏hash并存。本人真实只链接、丢ACK UNKNOWN只读核定、两个实例重复claim单胜者、平台clock31分钟后真正lease失效/迟到、连接revision改变拒绝且保留旧快照。实际拉取故障/证明不可得/取消/恢复不抹旧成功时间；默认不后台轮询。自动许可false保持待手动，暂停本地与云取消分开；已核终态有内部继续/新片段授权，历史与额度不重置。
- **本机刷新与无隐式副作用。** 52中延迟3.5秒真实原Agent review，Delivery页面保持挂载，完成后无需切页显示接受。SSE离线/恢复后同页发布回执可见；Provider20→20、RPC14→14、REST1835→1835，随后3秒本地API0。另一只读页/文件预览窗口Provider30→30、RPC18→18、REST2219→2219；显式proof失败→恢复完成后3秒 Provider30/RPC22/REST2314均不再增，本地API0。最终c419三页18次浏览及准确资产/Skill预览 Provider5→5、RPC1→1、REST179→179。这里的计数是实际隔离服务，不是生产公网统计。
- **资产/Skill/图。** 当前项目原Store准确企业正文、固定 Skill SKILL.md/同包reference、准确包hash，不依赖外派claim；网络失败/重试、成功空目录/无图记录分开。实际原API发布并企业绑定12个方法，类型在服务端筛选后分页10→2，语义首页不会假空。本人另一独立正常Host实际Semantica→标准MCP→Pi/native存3图：准确definition/source、2edges/1path、可展开snapshot；页面没有可激活过期handle。图正控来源及采纳限制由runtime同伴独立复核。
- **主题/布局。** 最终c419工作/交付/资产三页×1440/1024/390×亮暗18组均重新真实操作、截图并亲看原图。共同标题/来源/tabs/主标题/grid分别全为1440的213..1407、1024的213..991、390的16..374；18/18实际主题正确，0整页横向溢出，返回按钮nowrap/shrink0。最终真实坏hash的390亮暗再次操作，红色提示与0Delivery/0Review/0失败核验按钮均成立。其它原Task/报告/草稿/Case/设置/授权三宽亮暗沿明确无变路径适用，未把旧外部页整体布局当最终布局。
- **设置四区。** 已实际滚动到GitHub、云接单器、本地MCP及后续范围四区，原图能看到未配/真实会话自动管理状态、一次性维护者要求、WB/远端MCP延期且无启用开关；没有用设置顶部旧连接卡替代四区证据。

## 差异、权限与限制

3459七项、109五项、81发布本地回执与坏hash两项、9b挂载Delivery刷新、ef未拉取标签及未就绪准备按钮、52手机14px边界FAIL均原图/原事实保留。后续修正不回写旧报告，历史复制白名单和字节hash见 historical/COPY-INDEX。

人看准确原文沿原 human-fixed-preview 合同：本人52停用企业资料后读取明确state=disabled但仍能看准确旧正文；这不是原Agent当前读取许可。SemanticContextService对agent/requirement另拒绝停用，runtime真实工具负控已证。不能把human历史预览当MCP绕过，也不能把仅disable误称所有人权限撤回。此前人看恢复探针把原人看合同误当应报alert及漏了版本再准入，失败脚本/日志保留，不冒充产品失败或已完成恢复。

资产/Skill/图的人看说明在冻结Demo是说明modal，生产采用准确内联ed-card预览与收起；报告引用仍原生dialog/drawer。该容器差异是本候选UI-C419-01/02的确定FAIL，需按已确认设计修复，不能用未来截图确认追认既有PASS；不声称不存在的Skill modal已经实测。准确读取/版本/无执行/关闭返回的功能事实与原产品专业能力分别有证据。

现批准固定Skill的SKILL80行、同包最长reference133行，实际未达到分页截断。Agent读Skill/交付分块由runtime实际证明；人看Skill预览无续页按钮对未来更长approved包的适用性未实证，不改包hash或造未批准包来取绿。

真实GitHub安装/Actions排队和签名创建、真实账户/模型/经营数据/专业效果、macOS普通分析OS保护/真设备、SQLite全版本回退未由本人验证。runtime的旧main固定副本回退仅其11文件/Provider0范围；Linux不替代macOS。完整check由PM另留原时限FAIL与重跑；本报告不冒认CI或全量执行。AB21/E10/E11/D04/S12-L212/L04仍NOT_RUN，P05/P06等原准备历史及延期共7项N/A。

## 同伴独立证据与四原则

runtime的9404正常runHost→原Store/Skill→标准localMCP→原Pi→write_report、8000+2012交付分块/文件→原review→原report、版本/撤权/profile/cancel/close/UNKNOWN等41项，c506终态/typed404门禁，81真实图与旧main隔离回退，9b owner-scoped DTO为同伴本人实际执行。receiver的81 personal默认配置完整链、CAS/终态/25h时钟负控、4320GET/1800原子写与6个严格HTTP拒绝、79定向项亦属同伴。其永久公开包位置及逐文件身份在 references.json；本矩阵明确没有冒认为本人实跑。

Host仅治理owner/权限/额度/字节/可信状态，不据文件数判业务正确；方法/查读/外派建议与专业review留原Pi自主决定。原SDK1.4.0/MCP1.32.2/统一native和公开注册复用，未改官方包或造第二Runtime；正常读取不逐项审批，授权围绕具体外发。短合成Provider固定响应仅为工程夹具，不构成Agent专业自主性或业务效果证明。

## 入口、证据与可公开范围

当前最终Host：`http://127.0.0.1:52557/?project=431e8984-f459-43c3-86f7-8c020088fada&task=e38bced3-21f7-4e47-a5e9-8f5a5fb2e3ea`。目前实际坏hash，Task→外部协作/交付或查看依据；数据根为本人c419/cloud2，静态根为c419/dist。52558只是本地合成上游控制，不是产品功能。52的52535/52537保留给PM复看完整其它场景，原9b/ef/e295旧服务已停止；旧原图及静态数据未删除。

公开包仅白名单原图、computed DOM/CSS几何、合成typedfacts、必要验证脚本、报告/171矩阵、源码/构建身份和实际查看清单。排除原生JSONL、原Provider请求/steps、私有配置/凭据、真实业务、运行根、裸Git/venv。图和旧报告保持原字节，不修图/改旧结论。manifest及COPY-INDEX用相对路径，后端永久引用有完整仓库路径/候选及hash；临时绝对路径不是唯一证据。PM持久化后仍须实际读回核对，未复制/远端收回前不称交接完成。

最终c419计数：153 PASS_SCOPED、5 FAIL、7 N/A、6 NOT_RUN。两项modal反例均已实际view冻结与产品原图；初稿错误的158限定PASS保留在draft-before-modal-triage-*，本冻结结论为FAIL。
