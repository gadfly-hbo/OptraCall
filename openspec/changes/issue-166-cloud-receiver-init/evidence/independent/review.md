# Issue #166 · 非作者全量档预检

2026-12-01 · 实际复核者：`SDD·TDD 独立复核者`，独立于全部候选作者。本文是**作者侧全量档预检**，不是工程规范第4节的 PM 最终复核。

## 1. 固定范围与结论

- 候选：`0aab2a80e05964e1aa6f62db114b32f3fedc35cf`；base `07c038dd228deacb35d3be64e1e9dace0f92f959`。复核 HEAD、status 和 base..candidate 全差异：2 提交、37 文件；产品源/测试/规格/官方包/workflow/UI 组件无越界改动。
- 冻结三件：`7cc59ea57d16848667d3f743d37c743dfb5650d1` 上 v0.5 spec/tasks/ui-demo，三件 SHA-256 逐一匹配且未被候选修改。
- 主会话随后仅更新 result/tasks 和完整检查日志，复核者纳入核对；产品代码与受验候选一致。
- **结论：PASS，可交 PM（作者侧全量档预检）。阻断：无；应修：无。** 不替代 PM 最终矩阵、PR 前用户截图确认、实际 head/main CI 或真实平台验收。

## 2. 三基准与验收矩阵

| 基准/条目 | 预期 | 实际代码与真实入口 | 证据 | 差异与结论 |
| --- | --- | --- | --- | --- |
| v0.5 §6.1/E12/AB09 → I166-01 | canonical 404 兼容仍受固定 genesis、零父、空树约束 | `github-rest.ts:273` 仅精确 SHA；`verified-state.ts:47` 未改；CAS 基经 readVerifiedCloudCommit | core 45/45；RED 为产品行为；变异①②被杀 | 隔离工程 PASS |
| v0.5 §8/AB17 → I166-02 | 配置/封口/CAS/丢ACK/撤权/保护合同不变 | `connector-read.ts:43` 仅 canonical＋missing；verified-state/CAS 未改 | 受影响回归177/177、0 skipped；变异③被杀 | PASS |
| v0.5 §5/§9/AB10 → I166-03 | 已核验仓库候选可达、加载零自动读、点击一次有界读 | `server.ts:3619` 仅 verified＋非空返回 repositories；原组件门控未改 | Host 1/1、UI 7/7；独立重跑真实产品点击前零 POST、点击一次仅1 POST、390无溢出、console 0 error | 合成真实产品 PASS；S1见下 |
| v0.5 §9/AB18 设置区 | 三宽亮暗、状态/说明/核对控件可读 | 独立 headed Chromium 渲染冻结 Demo 与真实产品，1440/1024/390 亮暗 | [复核原图](browser/) | **既有布局差异公开保留**：Demo 左三卡＋右后续范围；产品1440 2×2、1024/390单列。候选未改网格/令牌/组件，属本单未授权重排而非本候选回归；PM最终矩阵须保留 |
| 云端诊断 → I166-04 | 白名单 reason/stage/数字HTTP，未知异常脱敏 | `main.ts:112-124` 固定映射；REST_STAGES与实际14个端点一致；HTTP限400–599整数 | entry 13/13；变异⑤被杀 | PASS |
| I166-05 | 接入模板可复制且不自动执行、不改权限 | 根建立/回读/v2 register+claim/C/W/签名/保护/run证明/诊断表与代码一致；原失败run链接保留 | 文档逐段核对 | 文档PASS；模板未执行 |
| v0.5 §2/AB19 四原则 | 无第二Runtime、不改包、零轮询、无新日常必填 | 仅适配器/DTO/CLI；复用原connector/readiness | Pi 1.4.0（pi-ai 1.4.0）/MCP SDK1.32.2，package/lock零差异；重跑网络零自动GitHub | PASS |
| I166-06 | 完整检查、四原则、同视口、预检、NOT_RUN披露 | 主会话完整检查日志独立核读 | 4362 tests/4249 PASS/0 FAIL/113 skipped；`Trial build 0.1.0-mvp.4 0aab2a8`；7条I166全过 | 工程范围PASS；审计FAIL和真实NOT_RUN单列 |
| 真实 issue_comment＋产品 ready | 只有获安装/写授权才执行，否则明确阻塞 | 未获授权；隔离重跑响应 `cloud_receiver_not_configured`，未用mock冒充真实 | 重跑请求/响应及本文 | **NOT_RUN**：目标仓workflow安装与Issue/评论写权限；完整外派另验 |

## 3. 独立实跑与变异证据

实际命令均 exit 0，汇总见 [ind-summary.txt](ind-summary.txt)：

- core 三文件 **45/45**：[ind-core.log](ind-core.log)。
- settings UI **7/7**：[ind-settings-ui.log](ind-settings-ui.log)。
- Host settings 定向 **1/1**：[ind-settings-host.log](ind-settings-host.log)。
- 受影响回归 **177/177、0 skipped**：[ind-affected.log](ind-affected.log)。
- `npm run typecheck` PASS：[ind-typecheck.log](ind-typecheck.log)。
- 官方依赖版本：[ind-npm-ls.log](ind-npm-ls.log)。

| 隔离变异 | 实际结果 | 杀死的测试/日志 |
| --- | --- | --- |
| ① 去掉 REST canonical 特判 | rest 2 FAIL | [mut1-rest.log](mut1-rest.log) |
| ② 任意 tree 404 都转空 | rest 1 FAIL | [mut2-rest.log](mut2-rest.log) |
| ③ 去掉 connector 特判 | readiness 1 FAIL | [mut3-readiness.log](mut3-readiness.log) |
| ④ 去掉 settings repositories | Host 1 FAIL，与原 RED 同断言 | [mut4-settings-host.log](mut4-settings-host.log) |
| ⑤ CLI 输出未白名单 endpoint | entry 1 FAIL，捕获 URL 泄露 | [mut5-entry.log](mut5-entry.log) |

变异副本在完成后还原并与候选逐文件一致。**5/5 变异被杀**。

独立浏览器证据：[冻结 Demo](browser/frozen-1440-review.png)、[产品点击前](browser/product-rerun-1440-before-click.png)、[产品点击后](browser/product-rerun-1440-after-click.png)、[1024](browser/product-rerun-1024.png)、[390](browser/product-rerun-390.png)、[1440暗](browser/product-rerun-1440-dark.png)、[390暗](browser/product-rerun-390-dark.png)。隔离 seed/运行日志在 [rerun/](rerun/)；端口4194/4195、服务器和浏览器均已停止。

## 4. 分级发现与保留风险

- **S1（非阻断，范围外线索）**：`src/host/server.ts:2299` 未配置路径显式 check 提前返回，不带 checkedAt；`ExternalDispatchSettings.tsx` 的核对时间行因此不显示，未配置态点击后只有按钮瞬态和既有未配置 pill。候选未改此行为；状态诚实、零读失败关闭正确。建议另单评估，不在本单扩范围。
- **S2（非阻断，测试证据说明）**：`red-settings-ui.log` 是既有遍历重复节点的夹具计数失败（16!==1）；有效 UI RED 是 Host DTO undefined。result 已如实披露，未把夹具失败冒充产品 RED。
- 全量 113 skipped 经复核为 PostgreSQL/macOS 私有环境/隔离根等环境条件跳过，与本单无关；不得写成全环境验证。
- `npm audit` 基线4项FAIL仍在；建议修复会擅自改变 Pi 版本，未执行。完整 `npm run check` PASS 不等于完整 CI 全绿。
- 真实 GitHub 安装/写/首次 issue_comment 与 ready、真实模型/私有业务数据/设备启停：NOT_RUN。PM最终复核和PR前用户确认尚未发生。

## 5. 证据保全与清理

必要日志、变异结果和截图已从隔离目录复制到本目录，供 PM 通过候选远端固定SHA读取。候选源文件未被复核者修改；变异副本还原、服务器/浏览器停止、端口释放。原始隔离目录仅作现场保留，不是长期证据唯一副本。
