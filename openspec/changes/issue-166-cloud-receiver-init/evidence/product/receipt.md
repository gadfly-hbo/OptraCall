# 真实产品核对入口与同视口对照

2026-12-01T04:57–05:00Z · QoderCN 主会话亲自运行、操作并查看全部原图。

## 运行身份与隔离边界

- 源码：`02f12e42cd25cc08a5c550de15c1e89658bdca0a`；截图时所有产品代码与该提交一致，后续仅维护本变更记录。
- 实际入口：`npm run host -- --port=4185 --ui-port=4184 --data-root=<任务 .local>/host --projects-root=<任务 .local>/projects`，以及 `OPTRACALL_HOST_PORT=4185 npm run dev:ui -- --port 4184`。
- 浏览器：`http://127.0.0.1:4184/`，Playwright CLI headed Chromium；真实 OptraCall App、Host API 和 `ExternalDispatchSettings`，不是静态仿制页或注入样式。
- 数据：独立 `.local` 数据根。通过产品自己的 `ServiceConnectionStore.saveConfiguration/verifyConnection` 写入明确标注的合成账号 `synthetic-publisher` 和仓库 `synthetic-team/cloud-fixture`；这是合成 verified 记录，不是真实 GitHub 账号核验成绩。
- 未配置模型、云接单器或真实凭据；未调用真实模型/GitHub，未读取用户数据。验证后 Host、前端和浏览器均停止。

## 实际操作与网络结果

1. 从真实首页点击“设置”→“连接配置”，滚动到“外派与执行方式”。已核验合成账号和仓库正确显示，“核对云端接单器”按钮可见。
2. 点击前，[网络记录](requests.txt) 只有本地 GET，无 POST、无 GitHub 核对。
3. 显式点击一次按钮后，仅新增一次 `POST http://127.0.0.1:4184/api/external-dispatch/receiver-check`，HTTP 200。
4. [请求体](receiver-check-request.json) 仅为 `{"repositoryId":"synthetic-team/cloud-fixture"}`；[响应](receiver-check-response.json) 为 `{"cloudReceiver":{"ready":false,"configured":false,"reason":"cloud_receiver_not_configured"}}`，未把错误码当成功，也未出现敏感字段。
5. 390 视口实测 `innerWidth=document.scrollWidth=body.scrollWidth=390`；浏览器 error 级消息为 0。无仓库范围的隐藏行为由真实组件测试覆盖，真实 Host 已验证连接的正常路径由本记录覆盖。

## 已查看原图

| 视口 | 亮色 | 暗色 | 实际结果 |
| --- | --- | --- | --- |
| 1440×1000 | [查看](product-receiver-1440.png) | [查看](product-receiver-1440-dark.png) | 四区、状态、仓库 select、核对按钮和一次性接入说明清楚；无新增布局改动 |
| 1024×900 | [查看](product-receiver-1024.png) | [查看](product-receiver-1024-dark.png) | 单列表卡内操作完整，select 与按钮可读可点 |
| 390×844 | [查看](product-receiver-390.png) | [查看](product-receiver-390-dark.png) | 单列、导航折叠、无横向溢出；按钮与说明完整 |

## Demo ↔ 产品对照与保留差异

- 冻结基准和原图见[开工阅读回执](../reading/receipt.md)。本单要求的卡片层级、状态 pill、一次性接入说明、可信仓库 select、显式核对按钮在真实产品中均可找到，亮暗与三宽可读。
- **基线既有布局差异保留并公开记录**：冻结 Demo 为左列“GitHub→云端接单器→本地 MCP”加右侧“后续范围”；真实产品沿既有 `ed-settings-grid`，1440 为 2×2，1024/390 为单列。当前 Issue 只授权恢复 DTO/对应卡片入口，未授权整页重排，本候选没有修改网格、令牌或组件结构。
- 因而本记录只证明本单受影响入口及其同视口表现，不宣称整个设置页与冻结 Demo 逐像素一致。PM 的最终逐项矩阵须保留上述差异，不能用测试总 PASS 或本截图替代完整 UI 复核。
- PR 前向用户展示真实产品截图并取得明确确认是 PM 门禁；本领取方尚未开 PR，也未把本记录当作用户确认。
