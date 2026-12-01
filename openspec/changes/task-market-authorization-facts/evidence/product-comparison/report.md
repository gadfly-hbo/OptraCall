# 真实产品同视口对照 · Issue #167

日期：2026-12-01 · 执行者：QoderCN（当前主会话） · 运行身份：任务工作树候选内容（基线 `07c038dd`，提交 `34ef3a6` 后又补独立预检修复；截图取自最终提交前的相同内容工作树，最终 SHA 见 result.md）。

## 运行方式

- 隔离 `createHost` + 合成 GitHub MCP 上游（仅本地回环；不访问真实 GitHub、不调用模型）。
- 合成配置：`synthetic-team/product-shots`，Host 事实读取返回 `visibility: public`。
- 真实入口：`http://127.0.0.1:<随机端口>/`，实际产品组件、真实 Host 路由、真实 ServiceConnectionManager。

## 对照结论

| 冻结 Demo 状态 | 实际产品 | 结论 |
| --- | --- | --- |
| 任务页·工作方式卡 | `product-task-1440-light.png`：右栏「工作方式」、内部完成/外派选择、保留卡 | 一致 |
| 授权抽屉 540px/全宽 | `product-drawer-*.png`：三宽亮暗，右侧抽屉/窄屏全宽 | 一致 |
| 授权抽屉·四段/企业/仓库/账户 | 同上；四段可编辑、企业未关联提示、仓库/账户来自可信连接 | 一致 |
| 授权抽屉·可见性 | DOM 实测：`可见性：public（Host 按可信连接读取实际 repository 元数据；未能核实即未知，不猜 private）`；快照行 `synthetic-team/product-shots · public` | 一致 |
| 授权抽屉·资源额度 | DOM 实测：`1 个工作片段 / 24 小时窗口；较低已批准策略优先；GitHub 费用未知，不猜剩余量。` | 一致 |
| 设置·GitHub/接单器/本地 MCP/后续范围 | `product-settings-*.png`：三宽亮暗，四区实际渲染 | 一致 |
| 焦点/返回/Tab/Escape | 抽屉打开焦点入对话框，Escape 关闭；导航/返回入口保持 | 一致 |

## 对照中发现并修复的问题

- 初次真实产品运行时可见性显示 unknown：`service-connection-mcp.ts` 的 `enforceGithubRepository` 尚未把 `search_repositories` 视为精确仓库查询，生产 connector 读取被拒。已修：`search_repositories` 只接受绑定仓库的精确 `owner/name`，并在测试后端补同一生产门禁。修复后真实产品显示 `public`。

## 截图

见本目录 `product-task-1440-light.png`、`product-drawer-*.png`（7 张，含 `product-drawer-facts-1440-light.png`）、`product-settings-*.png`（6 张）。原 Playwright 时间戳原件在 `.playwright-cli/`（忽略目录）。

## 持久事实工件

- `product-drawer-facts.json`：修复后 DOM 实测 `可见性：public…`、`1 个工作片段 / 24 小时窗口…`、快照 `synthetic-team/product-shots · public`。
- `product-drawer-facts-1440-light.png`：抽屉滚动到可见性/额度行的真实产品截图。
- `pre-fix-observation.md`：修复前真实产品 `可见性未知` 的 DOM 观察记录（因果对照）。
