# 冻结 UI Demo 开工阅读回执

2026-12-01 · QoderCN 主会话亲自执行，未由子代理代替。

## 固定输入与实际阅读

- 固定提交：`7cc59ea57d16848667d3f743d37c743dfb5650d1`；三件 SHA-256 与发布记录逐项一致。
- 实施基线：`07c038dd228deacb35d3be64e1e9dace0f92f959`。
- 入口：本地 HTTP 服务上的 `openspec/changes/agent-brain-external-collaboration/v0.5/ui-demo.html#setup`，文件来自固定内容。
- 工具：Playwright CLI，真实 headed Chromium。已查看页面和下列原图，不是只下载、读文字或生成未看截图。
- 操作：打开设置导航；点击“查看连接检查说明”，看到“GitHub 连接检查”原生对话框；Escape 关闭；切换“仓库云端接单未启用”，核对状态 pill、说明和仅演示用的维护者按钮；随后恢复桌面视口读取接收器卡片 DOM/CSS。

| 原图 | 视口/状态 | 实际观察 |
| --- | --- | --- |
| [1440](frozen-setup-1440.png) | 1440×1000，普通已连接/合成就绪，full page | 180px 侧栏；左列 GitHub→云端接单器→本地 MCP，右列后续范围；卡片层级和间距清楚 |
| [1024](frozen-setup-not-enabled-1024.png) | 1024×900，仓库未启用，full page | 保持侧栏和主/右列；接收器卡显示 amber“尚未启用”及一次性接入说明 |
| [390](frozen-setup-not-enabled-390.png) | 390×844，仓库未启用，full page | 导航折叠为汉堡；四卡单列，后续范围置底；无整页横向溢出 |

## DOM/CSS 骨架

实际 DOM：接收器卡为 `section.card`，子级依次为 `.card-head`（`h2`＋状态 `.pill`）和 `.pad`（两段说明、场景限定的演示按钮、底部小字）。1440 下卡片父级 `.stack` 为单列 grid，gap 16px；卡片计算样式为白色背景、`1px solid rgb(233, 226, 243)`、圆角 12px、正文 `rgb(41, 38, 54)`、卡片自身 padding 0（内容由内层承载）。

页面骨架沿冻结映射：亮色画布、白色卡片、紫色主操作仅用于真实可用动作；桌面保持主次双区，1024 不挤成移动布局，390 改单列。演示“维护者完成接入验证”和合成状态不是生产规则，不能搬入产品。

## 冻结要求 → 现有差异 → 生产映射

| 冻结页面/状态 | 要求 | 当前生产差异 | 本单映射 |
| --- | --- | --- | --- |
| 设置四区 | GitHub、云端接单器、本地 MCP、后续范围；保持既有卡片和响应式骨架 | 四区及样式已经存在 | 不重排、不改令牌、不新增首页/队列 |
| 云端接单器普通/未就绪 | 状态 pill、一次性接入说明、失败可定位；不得提供安装/权限按钮 | `ExternalDispatchSettings.tsx` 已有状态、说明和“核对云端接单器”选择器/按钮，但仅 `core.github.repositories` 非空时可达；Host 不返回该字段 | `server.ts` 只补已核验连接的 repositories；无范围继续隐藏，不新增地址输入 |
| 显式核对 | 用户主动操作才读 GitHub；结果仅代表该次记录 | 既有 `checkExternalCloudReceiver` → POST `/api/external-dispatch/receiver-check` → Host 有界只读 readiness 已具备 | 保持原调用链；组件测试证明加载零 POST、点击一次才 POST；Host 测试证明 GET settings 不触发证据读取 |
| 失败诊断 | 失败类别可定位且不泄露敏感内容 | Actions 非入口异常统一 `receiver-error` | 只对白名单 reason/stage/数字状态格式化；未知异常维持受控兜底 |

## 设计确认适用性

本单恢复已实现的核对入口并修复已证适配/诊断缺陷，不新增实质 UI、权限或关键交互设计；沿用 v0.5 已确认设置区，无需另做 Demo 或再次前置设计确认。真实产品实现后仍须同视口对照，PR 前真实截图确认由 PM 按工程规范另行完成。
