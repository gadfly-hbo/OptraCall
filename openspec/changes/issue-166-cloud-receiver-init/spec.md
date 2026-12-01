# Issue #166 云接单初始化、首次核定及诊断入口 · spec

2026-12-01 · 领取方：QoderCN 主会话 · 分支 `work/qoder/issue-166-cloud-receiver-init`

## 1. 基准与目标

- 实施基线：`07c038dd228deacb35d3be64e1e9dace0f92f959`，与领取时最新 `origin/main` 一致。
- 一期固定输入：`7cc59ea57d16848667d3f743d37c743dfb5650d1` 上 v0.5 spec/tasks/Demo，SHA-256 分别为 `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c`、`c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703`、`702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25`。
- 当前决定：Issue #166 正文及总单 #165 最新裁定。原失败、历史合同与固定输入不修改。

目标是在不改变信任域的前提下，让固定 canonical 空树 genesis 能完成首次真实状态登记，并由既有产品核对入口取得可定位结果；同时让 Actions 失败日志区分安全前提、GitHub 阶段/类别和 HTTP 状态。

## 2. 设计决定与兼容／回退

1. **保留固定 genesis 和原信任域。** 唯一新增兼容是：已读取 commit 的树 SHA 精确等于 Git canonical 空树 `4b825dc642cb6eb9a060e54bf8d69288fbee4904`，且 GitHub tree GET 返回 404 时，REST/原连接读取适配器将其映射为空数组。`readVerifiedCloudCommit` 仍要求该 commit 是配置的固定 genesis、零父、空树；其它 SHA 的 404、占位树、错 genesis、非零父、损坏或不明响应继续失败关闭。
2. 不把任意 404 当空树，不允许“没有状态文件的任意树”，不引入物化占位文件，不创建/重置状态 ref，不改变 CAS、单父历史、C/W、签名、run/attempt/epoch、最终封口或 UNKNOWN 合同。
3. 配置结构、已有非 canonical 根及既有封口历史不变。回退代码不重置或覆盖状态；旧代码对 canonical 空树 404 会恢复为未就绪并阻断新外派，这是失败关闭而非数据回退。不得为解决旧代码回退另建根或改写历史。
4. 设置 DTO 只补当前已核验 GitHub 连接已有的 `repositories`。无已核验连接或无仓库范围时不显示核对控件、不猜仓库。既有 `ExternalDispatchSettings` 已有显式核对按钮和选择器，本次不新造页面、安装按钮或权限操作。
5. 页面加载仍只读本地设置和缓存诊断；只有显式点击才调用既有有界只读 `receiver-check`。不新增启动/页面/焦点/计时器 GitHub 请求，不新增仓库地址、机器 UUID、端口或证书日常必填。
6. Actions 入口对白名单错误映射固定 reason、已知 REST stage 和数字 HTTP 状态。未知异常仍为 `receiver-error`；任何第三方 message、URL、请求头、令牌、事件/业务正文均不输出。

## 3. 范围与不做事项

允许修改：

- `src/host/cloud-work-receiver/` 的读取适配器、必要常量及直接诊断接缝；`scripts/cloud-work-receiver/main.ts`；受审 workflow 仅确有必要时调整。
- `src/host/server.ts` 的设置 DTO；`src/host/ui/ExternalDispatchSettings.tsx`、`src/host/ui/external-dispatch-client.ts` 仅既有核对入口所需修正。
- v0.5 `receiver-installation.md`，直接测试及本变更记录。

不做：其它连接/MCP/会员包权限、模型或 SDK 升级/改包、真实 workflow 安装/权限或保护变更、真实发单/评论、设备启停部署、自动进度轮询、完整外派产品验收。#167–#170 的独立问题不纳入。

## 4. 验收与证据

| ID | 可观察通过条件 |
| --- | --- |
| I166-01 | 修前真实形状反例失败：固定零父 commit 指向 canonical 空树而 tree GET 404；修后经真实 REST 适配器完成 register+claim 第一笔状态，且产品 readiness 可验证。其它 404、错根、占位根、不明响应保持拒绝。 |
| I166-02 | 原连接读取侧同样识别精确 canonical 空树 404；新旧配置、既有封口历史、CAS 竞争、丢 ACK、旧 revision/账户/权限撤回与保护缺证回归保持原合同。 |
| I166-03 | 已核验连接 settings DTO 返回真实仓库候选；无范围不猜。组件加载零 POST，显式点击仅一次 receiver-check 并展示本次结果；页面无自动 GitHub 核对。 |
| I166-04 | 缺配置、无权限、错误树、运行读取失败具有可区别诊断；白名单 stage/HTTP 状态可定位，敏感文本和任意第三方内容不进入日志。 |
| I166-05 | 接入说明给出可复制但需替换实际身份的根建立/校验、维护者测试 Issue、v2 register/claim、C/W/签名/保护证明检查及故障排查；模板不自动执行或修改权限。 |
| I166-06 | 完整适用测试、四原则/官方依赖检查、真实产品同视口对照及非作者预检完成；真实 GitHub issue_comment 仅在另有安装/写授权时执行，否则明确 NOT_RUN 和阻塞范围。 |

## 5. UI 与四原则适用性

- 本单是已确认设置区“云端接单器就绪/一次性接入/失败”的缺陷修正；生产核对按钮已存在，只是 Host DTO 使其不可达。无实质新 UI/关键交互设计，故不新增 Demo，也不改变冻结三件。冻结 Demo 阅读、DOM/CSS 骨架及生产映射见[开工阅读回执](evidence/reading/receipt.md)。
- 交付仍按 1440×1000、1024×900、390×844 对冻结设置区和真实产品作同视口对照；PR 前真实截图用户确认、最终独立复核、PR/合并由 PM 组织，本领取方不开 PR。
- Host 只提供可信配置、连接、权限证明、状态与诊断，不作专业判断；原 Agent/统一 Pi 不变；复用既有 GitHub connector、receiver readiness 和官方依赖；维护者一次性接入外，用户不增加日常技术操作。

## 6. 检查与未授权边界

先运行直接测试取得真实 RED，再最小 GREEN；随后运行 cloud receiver、external dispatch/settings、Host 保留/CAS/ACK 回归及完整 `npm run check`。原始日志保存于 `evidence/verification/`。

本单不授权真实模型、读取凭据/私有业务资料、目标仓 workflow 安装或权限/保护变更、真实 Issue/评论写入、设备部署。真实 GitHub 首次登记和产品 ready 联调在未有另行授权时记 `NOT_RUN`；隔离 fake fetch、内存云和真实 Host 合成连接不冒充真实平台验收。完整外派链由后续产品试用复验。

## 7. 首审 R1 返工（2026-12-01）

续接 `9ef54c72c72ae61e38fbba3db490e93afaaab98a` 和 [PM 首审 R1](https://github.com/gadfly-hbo/OptraCall/issues/166#issuecomment-7302767611)，不重做、不改变原验收。

- 真实 producer 是 `service_evidence_missing`，首轮测试只覆盖映射后的 `cloud_evidence_missing`。在 Host readiness 回调复用原 `mapRejection`，精确恢复 `ExternalWorkError('cloud_evidence_missing',404)`；其它拒绝码沿原映射，不能把任意 Error、401/403 或其它树404转空。
- 永久回归必须走真实 `POST /api/external-dispatch/receiver-check`、原 ServiceConnectionManager 和本地HTTP上游，并固定首笔已封口 `seq=0`。对照为 normal、canonical200、canonical404 ready；other404、canonical401、canonical403拒绝。
- 新候选重跑受影响回归、完整适用检查和独立预检；首轮 PASS/FAIL/超时/NOT_RUN 全保留，首审 R1 失败不以新 GREEN 追改。真实 GitHub 与 UI 门禁仍按原边界分别记录。
