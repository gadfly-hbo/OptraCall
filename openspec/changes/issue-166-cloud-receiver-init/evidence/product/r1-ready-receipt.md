# R1 ready 状态真实产品回执

2026-12-01T06:47–06:56Z · QoderCN 主会话亲自操作并查看原图。

## 边界与身份

- 实际入口：真实 Host 4185／UI 4184，数据根沿用隔离合成 `synthetic-team/cloud-fixture` 连接，候选代码为 `a4a6dba` 加当时未提交的测试精确性修正（该修正后固定为 `a537c41`，产品源码相同）。
- ready 返回使用 Host 明确测试注入点；**只证明实际产品 ready UI 显示，不证明真实 GitHub 安装或 R1 connector 链**。R1 connector 链由真实 Host 六组测试独立证明。
- 未配置真实模型/凭据，无真实 GitHub 写入；结束后 Host、前端和浏览器均已停止。

## 实际操作与结果

1. 从真实首页进入 设置→连接配置，接收器卡显示绿色“已就绪”，仓库候选 `synthetic-team/cloud-fixture`、工作流路径和受审版本均显示。
2. 点击“核对云端接单器”一次，网络记录仅新增一次本地 `POST /api/external-dispatch/receiver-check`；[请求](r1-ready-request.json)仅含 repositoryId，[响应](r1-ready-response.json)为ready true及固定checks，不含凭据/URL/正文。
3. 390 实测 `innerWidth=document.scrollWidth=bodyWidth=390`；浏览器 error 级消息为0。

| 原图 | 视口/主题 | 观察 |
| --- | --- | --- |
| [1440](r1-ready-1440.png) | 1440×1000亮 | 已就绪pill、仓库、工作流/受审版本清楚 |
| [1024](r1-ready-1024.png) | 1024×900亮 | 单列可读，控件完整 |
| [390](r1-ready-390.png) | 390×844亮 | 单列、无横溢、按钮/说明可读 |
| [390暗](r1-ready-390-dark.png) | 390×844暗 | ready状态与令牌对比清楚 |

网络原图见 [r1-ready-requests.txt](r1-ready-requests.txt)。既有产品/Demo布局差异沿首轮公开记录保留，本回执不宣称整页一致；PR前用户截图确认仍待PM组织。
