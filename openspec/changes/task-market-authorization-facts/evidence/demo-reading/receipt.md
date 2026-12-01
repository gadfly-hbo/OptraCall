# 冻结 UI Demo 阅读回执 · Issue #167

日期：2026-12-01 · 阅读者：QoderCN（当前主会话） · 方式：Playwright 真实 Chromium

## 冻结输入

- 文件：`openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html`
- 提交：`7cc59ea57d16848667d3f743d37c743dfb5650d1`
- sha256：`702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`
- 本地读取入口：`http://127.0.0.1:8765/ui-demo.html`（临时静态服务，仅本机只读渲染；已实际打开、操作并截图）。

## 实际浏览与操作

- 工作台首页、项目/任务进入、任务四页签（任务对话/报告/草稿/外部协作）已实际点击。
- 工作方式卡的「通过 GitHub 外派」已实际打开授权抽屉；四段输入、企业、仓库、允许账户、披露候选、期限、自动核验、授权快照与外发预览均实际查看。
- 设置页 `#setup` 已实际进入，查看 GitHub 外派连接、GitHub 云端接单器、本地语义与分析资产 MCP、后续范围四区。
- 明暗主题切换、1440×1000 / 1024×900 / 390×844 三宽已实际切换并截图。
- 演示控制（场景、模拟云端领取/开工、重置）为原型控制，本次仅浏览，不作为产品流程。

## 视觉与交互骨架

### 授权抽屉

- `<dialog class="drawer">`，桌面固定右侧 540px、圆角 14px 0 0 14px、阴影 `0 25px 100px rgba(30,16,40,.3)`；390px 时全宽 390px。
- 结构：`dialog-head`（标题+关闭）→ `dialog-body`（滚动）→ `dialog-foot`（在 OptraCall 内完成 / 取消 / 确认外派）。
- 表单字段 `.form-field` grid gap 8px；预览 `.authorization-preview` 浅紫底、12px、圆角 9px。
- 预览含「将保存的授权快照」：业务目标、工作片段、禁做事项、验收要求、企业/仓库、允许账户、期限、原任务核验、资源。
- Demo 资源行：`1 work / 24h；较低原策略优先。GitHub 费用未知；无 WB 触发额度。`——本单 R4 的目标即把真实有效策略数值/范围呈现到这里，不是新增限额。

### 设置页

- 主区 `main` 约 844px（1440 视口），卡片 `.card` 白底/暗色底、1px 边框、12px 圆角。
- 四区按 Demo：GitHub 外派连接、GitHub 云端接单器、本地语义与分析资产 MCP、后续范围。
- GitHub 卡显示真实仓库范围与允许账户；云端接单器卡显示一次性安装说明，无安装/权限按钮；后续范围仅说明。

## 生产映射（冻结状态 → 要求 → 生产接缝）

| 冻结页面/状态 | 视觉与交互要求 | 生产组件/接缝 |
| --- | --- | --- |
| 授权抽屉·仓库行/快照 | 显示可信仓库及真实可见性；不写死 private | `ExternalDispatchDrawer`、`ExternalGrantSnapshotDrawer`、`external-work-issue.ts` |
| 授权抽屉·资源行 | 显示真实有效额度数值/范围，费用未知 | `ExternalDispatchDrawer` 预览区 |
| 工作方式卡·建议 | 区分本轮未准备/失败/成功/旧建议；失败可定位可重试 | `TaskWorkModeCard`、`App.tsx` activeProposal |
| 设置·GitHub/接单器卡 | 连接变化后两张卡随全局连接事件刷新；任务级绑定与全局连接分开 | `ExternalDispatchSettings` + `optracall:service-connections-changed` |
| 设置/授权事实 | 仅本地 GET；错版/迟到响应不覆盖当前任务 | `external-dispatch-client.ts`、server `dispatch-options` |

## 差异判断

本次修正不改变 Demo 的布局、导航、页签、焦点/Tab/Escape、默认选择和四段表单行为；新增内容限定为已有区域内的准确事实文字与状态文案（可见性、建议失败、额度）。未另造整页重排或新弹窗。

## 截图

见本目录 `drawer-*.png`、`settings-*.png`（三宽×亮暗，共 12 张）。原 Playwright 时间戳原件保留在 `.playwright-cli/`。
