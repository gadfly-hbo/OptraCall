# Issue #176：PM 接手候选的非作者完整复核（进行中）

当前不能判整体通过。已实跑候选 `d424e0cd8461f3ac0ac5068d66cd63dea0d3c970` 的旧绑定上下文仍会进入真实 Pi 下一轮，且首次打开/另一客户端更新绑定时的草稿退役未生效；PM 隔离补修尚待固定候选独立实跑。原完整 `npm run check` 为 4268 PASS / 1 FAIL / 201 SKIP、exit1，唯一失败栈是 DA08 的原 Test Host 10 秒启动窗口超时，不能改写为全库通过。

复核者 `/root/issue176_r1_independent` 独立于 R1 及 PM 全部作者。仅改独立证据根，不改 tracked 源码、测试、规格或冻结件，不做 GitHub 写入/PR/merge。原 R1 候选 `1d8ef0ddda33102fdca8c1bf57c73c80d0e36293` 的 REQUEST_CHANGES 已封存于 `/workspace/issue176-r1-independent`，manifest SHA256 `ffb436f971008612fd863d74b49b97ed02daae6b951ca658c0eded50cdb0c439`；原 FAIL 不追改。

独立先读候选 AGENTS、工程规范 v1.18、Interface v3 接入说明与冻结 `ee4afd104a0c3ac1529b772b795653b901598272` v0.2 的 spec/tasks/Demo，再对照作者自述。冻结 Demo 与原产品均实际浏览器渲染/操作，三宽六亮暗比照。原 Demo 证据沿用已封存根，受影响 PM 页面另实跑。graph 工具不可用，代码定位用 rg 降级并结合原调用链。完整逐条结论见 matrix.md。

独立已闭合的 R1/PM 关键反例：

- auditOnly+本地 UNKNOWN cancel 不再拉全量 comments/新交付正文；真实 verified 原 cancel receipt 可核定停止，但 publication UNKNOWN 保持原样。错 requestId/hash/principal 不确认；24 小时 quota 仍429，25小时后精确已证停止才释放执行槽。
- 原 Store 文件锁等待期间撤权、原 tmp/rename 提交窗口及最后 canPreserve await 中取消，均不再落新 delivery row/body/file；末端并发失权 DTO 不回新正文/文件名。没有改 SDK 或替换产品方法，使用原公开 Store transaction/原回调与真实文件锁。
- 缺完整确认、改一字节、旧 permission/binding epoch 精确拒绝且零新 work；preview 读前后 Store version0、新 work0。普通与建设 owner 沿原无新确认合同。
- 真实高权 CSV→旧普通 work→收窄 deny-detail，原 Pi 有 external_work_read 且准确拒绝旧 policy；新 Provider 请求无旧 customer/goal/summary，旧 grant 不回填 policy。不是因缺工具或更早 cancel 门禁而假通过。
- 原 Host→官方 Pi1.4.0→合成 Provider→官方 MCP1.32.2 connector→本地合成上游实际执行五窄工具。title=实际 Transport title=summary，显示完整 body=原 renderer 冻结=实际发布，3847 B，SHA256 `6d5e3ff0f6effb8fa3333ce1f903ee6eaa04728c288c0efd972e1cbf0b3fa6ea`；本地 review reason 不出站，个人 service 工具0。交付用原 Store API 合成 seed，此项不被当作 cloud 保全或真实平台证明。
- summary textarea/max4000、合法520+原样预览、非法换行/边缘空白保留并拒绝确认；同 epoch取消复开保稿，权限变化隐藏退役稿且提示不回显旧标题。390抽屉 scroll/client 均390，字段不再被切；focus/inert/Tab/ShiftTab/Escape返回均实操。原 Task SSE 撤权能实时清打开中的旧稿，再授不回填。

最新已证阻断是 AC07/09 的 task 绑定纪元遗漏。见 `raw/binding-epoch-first-open` 和 `raw/binding-epoch-sdk`：

- 原 Pi 在未绑定 revision0 生成建议；另一客户端真实 PUT 绑定 revision1 后首次打开抽屉，仍自动填原 summary/goal。
- 抽屉打开中另一客户端 PUT revision2，dispatch-options 请求数1→1，旧手填内容仍在，无退役提示。
- 原 work/delivery 已由 Pi 实际读过并核验后，再变同账户/仓绑定修订；下一真实 Pi turn 中工具确在且准确拒读旧 work/delivery，但 Provider 请求仍包含旧 goal/summary/本地 review reason。原 native 前缀未改，说明应退役派生上下文，不能删除原件来造通过。

PM 隔离树 `/workspace/OptraCall-176-binding-repair` 的补修复用原 `.policy`/retired/contextStartAt、原 Task SSE/观察重连与 native timestamp floor；已只读检查方向，尚未将 dirty diff 当固定候选 PASS。补修实跑须覆盖首次 mount、跨客户端打开中更新、合法新提案、下一 Pi 的旧 work/delivery 工具正文隔离和普通合同。

工程证据各层分开：独立标准 npm ci、独立固定 build 与实际 health/stamp 已核；官方 Pi 七包1.4.0+MCP1.32.2 实际安装共3231文件与首审已封存 registry 原归档逐件一致。R1 已封存213相关原回归；PM 后续定向回归由原日志逐项核对。d424 原完整 check 已独立导入 `raw/pm-fullcheck-d424`，4470 tests，4268 pass/1 fail/201 skip，log SHA256 `30d71f1936d739292bfa10a076f5f4c6d0fec9291c617e5a4419896f99ce6f75`；test失败使该次check build阶段未执行，不能用另行build0冒充整条check0。后续限定诊断保留独立身份，不覆盖原失败。

真实代表图见 `user-gallery.md`，均为实际 d424 产品。图中3931 B草稿预览是另一独立预览，和 SDK 3847 B冻结不同，不能混用 hash。新绑定补修若影响展示/交互，须补受影响截图并记候选身份。用户对最终候选的截图确认、PR、实际 head/main CI、合并尚未执行。真实 GLM/云端 GitHub业务/真实账号、macOS或设备验收均 NOT_RUN；未模拟声称完成。

补修 ba54055 的真实 Pi 新轮隔离、首次打开/跨客户端/合法新提案已通过；但 `raw/fixed-binding-epoch-sdk/host-auto-user-exemption.json` 与实际展开截图证实另一 P1：Host 自动 kickoff 的旧授权通知被 originalUserText 分支当用户原话，绑定后仍经 HTTP/UI 返回旧目标/summary。原 native receipt 明确 userQuoteEligible=false；须沿可信原来源元数据修正，不能按正文前缀猜测。该项仍阻断，不把 Pi 路径 PASS 扩大为 HTTP/UI PASS。

本根尚未 seal；待固定补修实跑和最终检查记录后生成最终结论、manifest并停写。
