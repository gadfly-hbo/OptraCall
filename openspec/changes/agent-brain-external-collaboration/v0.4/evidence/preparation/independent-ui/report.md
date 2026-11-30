# v0.4 静态 Demo 独立 UI 准备复核

2026-11-29 UTC · 独立复核 Agent `/root/issue155_v04_ui_review` · 仓库全程只读。

结论：**限定 UI 准备通过，可将所列版本交用户确认。** 本轮发现的账户选择、Case 返回焦点、Skill 精确版本/参考与失败态、窄表可读性问题均已由作者修正并补验，当前所测 UI 无遗留阻塞。本结论仅覆盖合成静态 Demo 的设计准备，不是产品已实施、AB 工程验收、真实联调或用户确认。

## 输入、方法与证据

先读根 AGENTS.md、工程规范 v1.18 的 UI/独立复核/四原则/证据要求，再完整读 spec、tasks、demo-guide，从其导出 [独立预期](expected-before-browser.md)，然后实际浏览。修改后的文档增量与受影响 UI 另核，未编辑三件、产品代码、旧记录、Git 或 Issue；未委派子 Agent。

最终运行受验输入见 [固定身份](frozen-input-identity.json)，HEAD 为 `7dbfee3fd09915c9209aef3a720ac53ecee0f0ef`，三件尚未提交/确认：

| 文件 | SHA256 |
| --- | --- |
| spec.md | `f693c231bcff9e147c7d031abe553843af5e55a9ea5accb0f47b489b752a5d05` |
| tasks.md | `63a2d34e6bbd5102de0852611176fc0ab8ceadf5ec27285afd511102422f5a9c` |
| ui-demo.html | `f4c59835d735e6cdb2bbe17e14b0520fbb1ddbfd761826906e5aabb383e3d159` |
| demo-guide.md | `66a1c5d5b0a9772e6423c20565c2d9e73cfca896a5edb42605e088f269b433be` |

确认包收尾仅把 spec 的二审相对链接改为等价固定 permalink，并勾选 tasks P03/P04。已实际逐字 diff：不改验收要求、产品代码、构建、配置、输入或 UI；P05/P06 和所有工程项仍未完成。确认包 spec 为 `94735ea7d215957f5b1079605f903b3b825e6182664e158a41c23bc6d37abf06`，tasks 为 `10867947a30580b0199680b851e99cbac62e1f6c3f304acce03de25b328e4085`，Demo/guide 字节不变。对应关系与最终副本见 [元数据映射](package-metadata-identity.json)及 `raw/package-*`，原 UI 证据适用。

最终服务响应页面的运行脚本与源码脚本同为 `12bba280b9b520f5b3cc7efecc58e2308db42928f104e31865d9dce440691e00`。最终文件原副本在 `raw/frozen-*`；前序身份和脚本变更保留于 [初始身份](input-identity.json)、[中间身份](final-input-identity.json)及各 DOM 原件。新确认包摘要与原运行身份分别保留，未把元数据摘要冒充受验身份。

环境为 Node v24.22.1、Playwright、`/usr/bin/chromium`（Chromium 156.0.8078.79）、Linux，实际访问作者运行的 loopback 静态服务。路由仅放行 `http://127.0.0.1:4190/`，所有观测请求只有静态 GET，无外部请求/真实账号/模型/MCP。原图 139 份，实际通过 `view_image` 查看 58 份，清单见 [已查看图像](viewed-images.json)。DOM HTML、可见文本、computed style/矩形、视口、时间与 window scroll 均保留在 `dom/`；截图前正常回顶，窗口 scrollY=0，抽屉底部截图保留实际内部滚动。未将 fullPage 固定元素拼接偏移当成 UI 缺陷。

完整 [93 行矩阵](matrix.tsv)（另有 [JSON](matrix.json)）逐条映射 spec、全部 AB、全部 tasks、页面与演示状态，明确 UI 准备与工程待执行。运行器及原始输出均在本目录或 `raw/`，接收方可直接读取。

## 复核结果

- 1440×1000、1024×900、390×844 亮暗下，Task/Case/项目/资产/设置/协作/交付均操作并截图；未见整页横溢。实测桌面侧栏 180px、Task 右栏 310px；标题、来源、四入口与主区同边界，无默认文件栏挤压。窄屏主区先对话/草稿，再工作方式与保留项；修正后的 560px 任务表在 `.table-wrap` 局部滚动。
- 授权抽屉桌面 540px、390px 全宽，header/footer 固定在抽屉壳体，body 自身滚动。六组合初始焦点、Tab 圈定、Escape/关闭返回触发均通过；另核 Shift+Tab 环回及真实鼠标点背景不可操作。目标/片段/禁做/验收、期限、账户、零摘录、实时预览与只读授权快照一致。
- Case 四页签、两事项/两范围、六类 Task 独立打开、四入口往返、每 Task 草稿和原报告 UNKNOWN 均保留。Case 返回事项/范围及触发焦点已修复；原报告按当前事项进入正确 Task；直接 hash 另一 Task 清掉旧 Case 浏览来源。
- 无 GitHub 可内部查资产；本地 MCP 离线可继续原内部工作并查看 GitHub 授权，恢复后可查。目录失败/查询成功的空结果/准确版本缺失/原资格撤回分开；失败态点击只显示准确状态，不返正文/参考或记录读取成功。Skill 合成 v1.0.0、包身份、说明、同包 reference 和语义图来源可查。
- 正常等待/闭环、UNKNOWN 只读核定及重开不重发、重复领取、仅链接/错摘要、补充 r2 保留旧不足、忙/暂停/恢复、账号变化、到期、取消/迟到、同键冲突、超范围补充均按指南操作。所选 b-only 账户贯穿授权/Issue/领取回执；零披露交付不冒称采用未发资料。
- autoResumeAllowed 默认 true；false 保全后保持 pending、未读/未判，手动单次处理不把授权改 true。手动接受/不接受仍受 busy/paused guard；未保全无核验/不接受入口。空闲后不接受结束该 work/claim并保留历史。已接受不自动更新 Case/目标实绩/正式资产。
- 最新企业未关联场景支持按已有企业名称关联，不填技术 ID，不创建企业；空选择不推进；取消/内部及进入授权后取消均零 work、草稿保留、返回原触发。1440亮/390暗实看，正常已关联授权与闭环烟验仍通过。设置没有 WB/云端启用入口，顶部显著注明全部合成。

设计层四原则符合所测范围：Host 回执与原 Agent 模拟判断分开，内部查读为可选能力，Skill 执行职责仍声明归 Pi，正常已有企业合理默认，仅缺归属才需要名称关联。实际 Runtime 复用/官方包无覆写等仍属工程待验证。

## 发现与保留的失败

| ID | 首轮事实 | 修正后证据 | 当前结论 |
| --- | --- | --- | --- |
| UI-01 | 仅允许 b，领取详情和回执却写 a 有效领取 | `work-b-only-snapshot-1440-light.png`、`work-b-only-claim-1440-light.png` → `final-b-only-claim.png`；`fixed-allowed-account-b-only` | 已修，补验通过 |
| UI-02 | Skill 只写“固定包版本”，无可读同包参考；缺准确版/撤回分支 | `asset-skill-1440-light.png` → `confirmed-skill-version-package-identity.png`、`final-skill-reference.png`、`confirmed-asset-revoked-status.png` | 已补，补验通过 |
| UI-03 | 返回 Case 恢复事项/范围，却没回原触发焦点 | `case-return-exact=false` → `fixed-case-return-focus`、`fixed-case-report-return-focus`、`finalnav-report-return-focus` | 已修，补验通过 |
| UI-04 | 390px 任务表压成单字竖排，没有按指南形成局部滚动 | `case-projects-390-light.png` → `final-case-390-light.png`；`final-table-local-scroll-*` | 已修，补验通过 |

作者另补的自动核验授权、交付来源、拒绝生命周期、来源绑定和企业缺失入口，均以独立操作补验，未用作者 PASS 代替本复核。

`raw/results.json` 保留 111 条检查中的上述两条实跑失败。`raw/final-results.json` 的 4 条 false 属验证器假设/文字匹配问题：把语义相同文案作精确匹配、未展开来源详情便找 SKILL.md、错误要求不可用态完全没有“查看状态”按钮。其真实 UI 不构成新缺陷；`supplement-review.cjs` 改为实际展开、点读失败态、核无正文/无读取记录，14 项补验通过。`finalnav` 8 项、企业分支 13 项均通过。首个未完成运行及旧脚本/输出也保留，不将验证器失败包装成产品 RED 或抹除原始结果。

## 未覆盖项和交接边界

1. 真实产品组件、原 Host/Pi/本地 MCP/原资产 Store、GitHub API/后台收件、真实字节保全和原 native/模型判断均 **NOT_RUN**；AB01–AB21 的工程结果全部待实施验收。未运行代码质量/产品回归/CI/发布/设备采用，也未取得用户对三件或未来产品截图确认。
2. question/renew/release 的逐动作 UI、真实稳定账户 ID/CAS/租约/重放/恶意同账号实例、持久游标/分页/限流/评论编辑删除、跨期最终原子核验仅核文档合同，未做实际协议验证。旧远端工作只读/迁移/回退、停止/归档/配置/目标变化及模型终态 UNKNOWN 未逐一模拟。
3. 企业选择仅合成单候选；真实多企业歧义、重复名称、企业准入权限/稳定身份未验证。操作系统/屏幕阅读器、跨浏览器、缩放及完整 WCAG 审计未做；本轮为实际 Chromium 三宽亮暗可读与明确键盘路径核对。
4. 本证据目录属于获准 `.local` 准备存放点。PM 应按工程规范 §8 实际读取并维护持久证据索引；本 Agent 不负责上传、提交、推送或销毁环境。确认 Demo 不替代未来实际产品截图及用户明确确认。
