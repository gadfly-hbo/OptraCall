# 冻结 v0.2 完整候选独立复核矩阵（收口中，未封存）

基准 `ee4afd104a0c3ac1529b772b795653b901598272`；R1 原候选 `1d8ef0ddda33102fdca8c1bf57c73c80d0e36293` 已独立 REQUEST_CHANGES 并封存。当前已实跑 PM 候选 `d424e0cd8461f3ac0ac5068d66cd63dea0d3c970`，绑定退役补修尚未固定实跑。PASS 仅指列明的合成工程/原模块层，不代表真实平台、专业模型、用户产品验收或 CI。

| 条目 | 冻结预期 | 独立检查与证据（相对此根） | 当前结论 |
| --- | --- | --- | --- |
| AC01 | 外派可选，内部完成常驻，缺资格原因准确，无连接不循环引导个人工具 | 真实原 App/企业授权/Host 绑定抽屉；`raw/representatives/*-task.png`、`*-host-binding.png`；原高权 CSV 实际读取后迁移，窄 profile 的个人工具 0 | PASS，合成工程 |
| AC02 | 原 authority/ResourceGrantStore 独立 external-work 操作；未知拒绝，不授资料读权 | 原授权 HTTP/三层授权 UI，冻结基准与 R1 原专项沿用；`raw/representatives/1440-light-authority-form.png`；使用原权责 grant 授出，deny-detail 不被外派 grant 扩大 | PASS，合成 HTTP/原回归 |
| AC03 | 单 Host binding 覆盖原外派消费者，跨 owner/账户/仓拒绝，个人 port 仍空/403 | 原 resolver/profile 源审；`raw/final-candidate-sdk-ui` 实际 Host→官方 Pi→官方 MCP connector 五窄工具成功、`personalTools=[]`；真实连接 metadata 合成 private 上游 | PASS，合成 SDK；真实云端另列 |
| AC04 | 现 deny-detail+有效资格；public/private 事实准确；漂移零业务副作用/保稿 | `raw/reviewed-preview-gates`：只读预览 storeVersion 0→0/works0；缺确认、改一字节、旧 permission/binding epoch 精确拒且新 work0；普通/建设 owner 原合同仍成功；UI 非法输入保留/修复 | PASS，模块+真实 UI |
| AC05 | 独立 summary/各必填项/零摘录；完整出站字节=冻结=发布，篡改拒绝 | d424 `raw/final-candidate-sdk-ui/byte-confirm-observations.json`：3847 B、SHA `6d5e3ff0f6effb8fa3333ce1f903ee6eaa04728c288c0efd972e1cbf0b3fa6ea`，DOM全文=原renderer=Transport，title 全同；520+summary/非法换行/边缘空白原样校验；390 横宽390/390 | PASS，合成 SDK/真实 UI |
| AC06 | 旧无 policy/旧高权正文不经列表、分页、API、工具、UI、恢复重入；普通合法历史不误伤 | `raw/migration-r2` 真 CSV→旧 work→deny-detail，准确 `external_work_policy_unverified`，新 Provider 无旧 customer/goal/summary，旧 grant 不补 metadata；`reviewed-core-read-post-io` 读后重核；并发末端 DTO 清正文/文件投影 | 部分 PASS；绑定旧上下文见 AC07 |
| AC07 | 原历史屏障/compact/tree 保留；收窄、绑定、重启、再授不复活旧上下文/草稿 | 高权迁移准确拒读已 PASS；旧 summary notice、同 epoch 丢稿已修并实跑；**`raw/binding-old-context` 已证 d424 rev0提案→真实绑定rev1→下一原Pi请求仍带完全相同旧提案**。首次 mount自动填旧建议、跨客户端打开中不刷新也已现场证实（`raw/binding-epoch-first-open`）；`binding-epoch-sdk`新Provider带旧goal/summary/review.reason；补修待实跑 | FAIL，补修待核 |
| AC08 | 每项 I/O 前后/分页重核，review 本地 reason+固定 control，不开放自由 comment | `raw/final-candidate-sdk-ui` 实际 delivery-read/review 成功、reason 不出站；原分页/末端资格 source 与专项；`reviewed-core-read-post-io` 前后两次 policy 读拒绝（仅 allowed false，不冒称 callback reason 精确） | PASS，原模块+合成 SDK |
| AC09 | 权限/expiry/newpack/连接/企业变化退役 owner/cache/resume，不影响其他 owner | d424 `final-candidate-realtime-permission` 原 Task SSE 实时清打开中旧草稿、再授不自动回填；原锁保全竞态零写；原生命周期回归。**绑定变化未退役 task.policy/未刷新跨客户端上下文** | FAIL，绑定补修待核；其他列明范围 PASS |
| AC10 | 首确认有限 cancel，在线一次，UNKNOWN 不盲重发，原锚点/owner/principal/字节不放宽 | 真实合成 Host 撤权一次 cancel、重复撤权不重发；`d424-slot-valid` 精确 verified receipt→stop confirmed，而 publication UNKNOWN 保持；错 id/hash/principal 不确认，窗口内仍429，25h后准新片段 | PASS，模块+合成 Host；真实平台 NOT_RUN |
| AC11 | 撤权/rollback 仅取消状态与 receipt 审计，零新交付正文/引用/保全/Agent | `audit-unknown-cancel`、`audit-race`、`d424-slot-*`：auditOnly+UNKNOWN cancel 的 get_comments0、正文0、preserve0、resume0、终端新文件名0；正 ACK 能核停而不捏造 publication hash | PASS，原模块/合成上游；实 Host pull 夹具缺 issue_read 的失败仅为真实失败，不算门禁 PASS |
| AC12 | 原 v2 CAS/lease/保全/hash/Agent核验/报告锁/userQuote 边界不退化 | R1 已封存213相关原回归；`reviewed-preserve-commit-race` 原 Store 文件锁窗口撤权无 body/row/file；`reviewed-preserve-cancel-inside-policy` 最后 await 内 cancel 无新增 body/file；原 SDK 核验成功，交付 seed 不冒充 cloud 保全 | PASS，原模块+合成协议 |
| AC13 | 冻结 Demo task/policy/history/540drawer、三宽亮暗、失败恢复/草稿/focus；用户真实图确认 | 六布局原 App 与冻结 Demo 真浏览器；`reviewed-ui-focus` Tab/ShiftTab/inert/Escape返回/同 epoch保稿；最新真实 d424 图 `raw/representatives` 和 `user-gallery.md`；summary textarea/max4000恢复；**绑定旧提案补修 UI 待核** | 部分 PASS；用户截图确认待执行 |
| AC14 | 原 Interface3/Runtime/owner，精确官方 Pi/MCP，完整 check/audit/SDK/独立矩阵/实际 PR&main CI | 独立标准安装/构建、八官方包3231文件逐件比对；固定 d424 完整 check由PM串行执行，独立核最终原日志（4470 tests/4268 PASS/1 FAIL/201 SKIP/exit1：DA08原10s Host启动超时；同源码未改测试单文件1PASS不覆盖原FAIL）；不重复重型套件 | PARTIAL；完整检查/新补修/用户确认/CI未闭合 |

| 切片 | 当前结论 |
| --- | --- |
| E01 / AC01–02 | 原授权与内部可选能力合成工程 PASS |
| E02 / AC03–04 | 原 Host binding/五窄工具/确认门禁合成工程 PASS |
| E03 / AC05–07 | 字节一致/真实高权拒读 PASS；绑定旧上下文 FAIL，补修待核 |
| E04 / AC08–11 | review/cancel/audit/保全竞态相应层 PASS；binding生命周期仍待核 |
| E05 / AC12–13 | 原协议及六布局受影响正常/失败/恢复已验；新绑定UI补修、用户图确认待闭合 |
| E06 / AC14 | 当前独立复核进行中；完整 check 原失败待末端；PR/head CI/main CI/合并 NOT_RUN |

| 四原则/官方约束 | 独立检查 |
| --- | --- |
| Host 管环境 | 原 authority/grant/binding/生命周期及保存 guard 属治理职责；仅用已有 Store锁/Task SSE/上下文 floor。绑定旧上下文待修前不作整体 PASS |
| Agent 自主执行 | 真实 Pi 运行原工具循环五工具，合成 Provider 只给测试请求；发布/核验无逐步审批；不宣称专业模型判断或真实 GLM |
| 优先复用 Pi | 原 project-tasks owner、Interface3/统一 Runtime；八原官方包无替换方法/别名/fork/overrides/白名单扩张；binding补修复用原.policy/contextStartAt/observe机制，仍待实跑 |
| 减少人的操作 | 原 verified Host连接可直接绑定，常驻内部完成，一次全文确认；修复丢稿/390裁切；不新增权限库、用户UUID或额外审核工作流 |
| 官方原包 | Pi 七包1.4.0+MCP1.32.2，独立实际安装3231文件对首审封存registry原归档一致；`raw/official-packages/comparison.json` 保留实际路径和hash |

| 冻结 Demo 结构/交互 | 真实产品映射与差异 |
| --- | --- |
| 原 App壳、task四页签、主区与右栏 | 沿真实App导航，task/外部协作原页面；Demo模拟对话/人物/评审导航不搬入产品。空状态来自真实合成fixture，非静态仿制 |
| 540右抽屉/390全宽/头尾固定/正文滚动 | 六布局实拍/实际操作；390 client/scroll390/390，字段346，hash换行，正文可滚到底；完整原body另存txt |
| summary/目标/范围/禁做/验收/账户/仓/额度/期限/机器段 | summary textarea rows2/max4000；零摘录无资料选择，Host准确private；独立标题与完整body/hash/字节可看，非法输入Host拒绝并保稿/禁确认 |
| 取消/内部完成/草稿/权限变化 | 同epoch取消复开保留；变epoch旧稿只隐藏内存保全，通用提示不回显标题；实际grant撤权实时清稿；binding首次打开/远端改绑定待补修实跑 |
| focus/inert/Escape/Tab | 原浏览器操作六布局通过，触发器返回与背景inert有记录，不仅截图 |
| 原企业资源授权/遮蔽/本地冻结/云端取消待核/失败恢复 | 真实原授权页/历史详情/一次取消/缺fixture能力的明确connector_failed；云端未ACK不冒称已停，publication UNKNOWN与本地冻结分开 |
| 截图身份/用户确认 | 最新代表图全部d424真实health/stamp，详见gallery；后续binding补修需受影响重拍/身份说明；用户针对最终候选的截图确认尚未取得 |
