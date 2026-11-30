# E12b 受审 GitHub Actions 接单器入口 / REST 适配器 / 就绪核定 实施结果 · 2026-11-30

状态：**作者侧切片 GREEN，待独立复核**。本切片只有隔离工程证据（假 fetch 按 GitHub REST 语义代理内存云＋workflow 文件静态验证），不构成 AB09/AB13/AB16/AB20 的最终通过；真实仓库 workflow 安装、触发、Actions 权限/额度、分支保护、状态 ref 创建全部保持 **NOT_RUN**。本地“拉取”不 dispatch；`workflow_dispatch` 仅作维护者显式补扫。

## 1. 范围与候选

- 任务：Issue #155 v0.5 E12b——把 E12a 可信核心接到受审 workflow 与 GitHub REST 适配器，并实现就绪核定。依据冻结三件（`7cc59ea57d16848667d3f743d37c743dfb5650d1`）§5/§6.1/§6.2、cloud-receiver-design-2026-11-30 §1/§2/§3/§7/§8 第 5 步、cloud-receiver-research。
- 起点 `3c15ce749555a280e7d79d2da4b9703f9c99c8ad`（E12a 补强提交）。
- 实施方式：按工程规范由「SDD·TDD 实现者」子代理（任务工作树唯一写入者）先写测试取得 RED 并实现；子代理在 GREEN 阶段被中断（入口 2 项、REST 集成 1 项未过，REST/workflow 测试尚未运行，tsc 未跑），主会话接手定位根因、修复、补 RED/GREEN 并提交。
- 新增文件（全部在冻结 spec §12 允许范围内，既有产品文件零改动）：
  - `.github/workflows/optracall-work-receiver.yml`：`on.issue_comment.types=[created,edited,deleted]`＋`workflow_dispatch(issueNumber 必填)`；job 级 `if` 明确排除 PR；`permissions: contents:write / issues:write / actions:read`；`concurrency.group=optracall-work-<repository_id>-<issue>`、`cancel-in-progress:false`、`queue:max`；`timeout-minutes:10`；`actions/checkout`/`actions/setup-node` 固定与 `check.yml` 相同的完整 commit SHA（不升级）；`persist-credentials:false`；Node 25.9.0；唯一 `run` 为固定入口 `node scripts/cloud-work-receiver/main.ts`，令牌只经 `env.GH_TOKEN`，不内联任何 `${{ }}` 表达式或评论/Issue 正文。
  - `scripts/cloud-work-receiver/main.ts`：入口。读取可信配置 `.github/optracall-work-receiver.json`（缺失/超限/非法/写者非稳定数值 ID → `config-missing`/`config-invalid` 失败关闭，绝不以默认值继续）；核对 `GITHUB_REPOSITORY`、`GITHUB_WORKFLOW_REF`（官方形状 `<owner>/<repo>/<path>@<ref>`）、`GITHUB_SHA === reviewedCodeSha`、令牌存在；读取 `GITHUB_EVENT_PATH`（1 MiB 上限＋严格结构）；PR 评论防御性跳过；`workflow_dispatch` 走 `rescanIssue`，输入非法失败关闭；调用 E12a `handleIssueCommentEvent`/`rescanIssue`；`run-identity-invalid` 非零退出；日志只输出 Issue/评论数字 ID、固定枚举与 SHA，绝不输出令牌、事件/评论正文、协议段或任意第三方错误消息；`now` 仅为测试注入点，生产为真实时钟。
  - `src/host/cloud-work-receiver/github-rest.ts`：`CloudWorkReceiverAdapter` 的 REST 实现。官方头 `Accept: application/vnd.github+json`、`X-GitHub-Api-Version: 2026-03-10`、`Bearer`、UA；每请求 `AbortSignal.timeout`＋外部 signal；响应流字节上限（超限立即取消）；评论分页有界（≤50 页×100，Link rel=next 只取页码重建本端点查询）；`updateRef` 对 `force!==false` 直接拒绝零请求，PATCH 恒 `force:false`，404→POST 初始化创建，422/409→`CloudRefConflictError` 交 CAS 重读重算；`readTree` 对 `truncated:true` 失败关闭；`readRun` 映射真实 run（repository/runId/event:attempt/path/head_sha），`writerId` 为显式配置或经 `GET /user` 解析并缓存，解析失败返回 null（机器人显示名不是身份）；`GitHubRestError` 只携带端点标签与状态码。另含 `createGitHubReadinessProbe`（只读：受审提交上 workflow 文件存在、状态 ref 存在、分支保护证据、固定 workflow 最近 run）。
  - `src/host/cloud-work-receiver/readiness.ts`：`assessCloudReceiverReadiness(config, probe)`：config=null（Host 默认未配置）→ `not-configured` 且零探针调用；逐项 checks（config/workflowFile/stateRef/protection/runRelationship）任一 fail/unproven 即 `ready:false`＋固定 reason；保护撤销（未强制/允许 force/未限制写者）与证明不可得分开；run 关系核对 repository/workflowPath/reviewedCodeSha/受信写者。
- 测试：`tests/cloud-work-receiver-{entry,readiness,rest,workflow}.test.ts`（37 用例）。夹具复用 E12a `cloud-work-receiver-helpers.ts`。

## 2. TDD 证据

- 子代理 RED：**37 tests / 0 pass / 37 fail**，均为行为桩失败（入口桩恒 `receiver-error`、REST/readiness 桩抛 `ExternalWorkError`、workflow 桩缺 `jobs.receive`），非导入错误。日志 [logs/e12b-red.log](logs/e12b-red.log)。
- 子代理 GREEN 尝试 1（被中断）：34/37。日志 [logs/e12b-green-attempt1.log](logs/e12b-green-attempt1.log)。主会话复现并取到具体断言：[logs/e12b-main-inspect1.log](logs/e12b-main-inspect1.log)。
  - 入口 2 项：claim 被拒 `not-yet-valid`——入口与 REST 集成测试未注入固定时钟，真实时钟（UTC 2026-11-29 23:0x）早于夹具 `validFrom=2026-11-30T00:00Z`。这是**随运行时间翻转的测试缺陷**，不是产品逻辑问题；E12a 全部用 `now: () => clock.t`，E12b 漏了。
  - REST 集成 1 项：`cloud_receiver_state_corrupt`——假 REST 把 commit/tree/blob 路径写死 `[a-f0-9]{40}`，而内存夹具 SHA 是 64 位 sha256，`readCommit` 落到兜底 404。
- 主会话修复（均为测试/注入点，不改被测合同）：入口增加 `now` 测试注入点；入口与 REST 集成测试固定 `2026-11-30T10:00:00.000Z`；假 REST 接受 40–64 位十六进制并按内存适配器语义记录**每次** PATCH/POST 创建尝试（含被注入 422 的尝试）；修复 5 处 `tsc` 类型错误（`makeAdapter` 路由允许 `Promise<Response>`、`doc['true']`、`assert.ok` 收窄 checkout/setupNode）。
- 主会话 RED 2（真实环境形状）：复核发现入口按裸路径 `.github/workflows/...@` 校验 `GITHUB_WORKFLOW_REF`，而官方文档形状是 `octocat/hello-world/.github/workflows/my-workflow.yml@refs/heads/my_branch`（带 `<owner>/<repo>/` 前缀）——真实 Actions 运行会被自己的守卫拒掉，合成环境掩盖了它。先把测试改为真实文档形状：**8 项失败**（真实形状被拒 `failed`、裸路径反被接受 `processed`）。日志 [logs/e12b-workflow-ref-red.log](logs/e12b-workflow-ref-red.log)。修复：要求 `startsWith(\`${config.repository}/${config.workflowPath}@\`)`；错仓库前缀与裸路径均 `workflow-ref-mismatch`。
- GREEN：**37/37 PASS**（[logs/e12b-green-attempt3.log](logs/e12b-green-attempt3.log)）；E12 全量（E12a 36＋E12b 37）**73/73 PASS**（[logs/e12b-full-cloud-green.log](logs/e12b-full-cloud-green.log)）。
- 命令：`node --test tests/cloud-work-receiver-*.test.ts`

## 3. 外部事实核对（主会话亲自查官方文档，不以子代理回报代替）

- `GITHUB_WORKFLOW_REF`：docs「Variables reference」——"The ref path to the workflow. For example, `octocat/hello-world/.github/workflows/my-workflow.yml@refs/heads/my_branch`." → 入口校验已按此修正（见 RED 2）。
- `concurrency.queue`：docs「Workflow syntax」——`queue: max` 最多 100 个 pending，满时取消；`queue: max` 与 `cancel-in-progress: true` 组合是校验错误。本 workflow 用 `cancel-in-progress:false`＋`queue:max`，合法。
- REST 版本：docs「API Versions」——当前受支持 `2026-03-10`（下线未排期）与 `2022-11-28`（2028-03-10 下线）；未指定头默认 `2022-11-28`；不再支持的版本返回 `410 Gone`。适配器固定 `2026-03-10`。
- 第三方 action SHA：`actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1`（v7.0.1）、`actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1`（v7.1.0）与仓库现有 `check.yml` 逐字相同，未升级、未猜版本。

## 4. 覆盖矩阵（本切片）

| 要求 | 用例与结果 |
| --- | --- |
| 缺配置/无效配置（错 SHA、空写者、写者用显示名、ref 非 refs/、缺字段）：失败关闭、零适配器调用 | entry 2 PASS |
| 错仓库/错 workflow ref（错路径、错仓库前缀、裸路径、缺省）/错代码版本/缺令牌：失败关闭且不触达 GitHub | entry 3 PASS |
| 事件文件超 1 MiB、结构非法、未知 action、缺路径：失败关闭 | entry 4 PASS |
| PR 评论：job 级 `if` 明确排除＋入口防御性跳过，零写入零确认 | entry 5、workflow 2 PASS |
| `workflow_dispatch` 仅维护者显式补扫：走 `rescanIssue` 处理全部未处理评论；输入非法/未知事件失败关闭 | entry 6 PASS |
| run 身份不可得：非零退出、零写入 | entry 7 PASS |
| 普通非工单 Issue：`register-invalid` 按 skipped 退出 0 | entry 8 PASS |
| 令牌、事件正文、协议段、任意第三方错误消息不进日志 | entry 1、9 PASS |
| 就绪：全部证明可得才 ready；Host 默认未配置零探针调用；配置非法/受审版本不可证/状态 ref 缺失或不可读/保护撤销或不可证/run 关系不可证（错仓库/错 workflow/错版本/不受信写者）分别不 ready | readiness 1–7 PASS |
| REST 头官方版本、Bearer、UA；HTTP 错误不含令牌/URL 查询/响应正文 | rest 1–2 PASS |
| `updateRef`：force=true 零请求拒绝、PATCH 恒 force:false、422/409→冲突；PATCH 404→POST 创建、创建冲突→冲突 | rest 3–4 PASS |
| git 数据面映射、truncated 失败关闭；写入面端点与请求体；Issue/评论字段映射与 PR 标记；分页合并有界 | rest 5–8 PASS |
| 每请求超时、外部 AbortSignal、响应字节上限 | rest 9–10 PASS |
| `readRun` 真实 run 映射与受信 writerId；`/user` 缓存；解析失败 null | rest 11–12 PASS |
| 集成：register＋claim 经 REST 桥先持久后 ACK；注入 422 后重读重算再试；force 恒 false；run 不可读/写者不受信失败关闭 | rest 13–14 PASS |
| workflow 静态：触发面无暗触发、PR 排除、最小权限、同 Issue 串行队列、固定 SHA/Node/超时/凭据不落盘、无脚本注入/不内联正文 | workflow 1–6 PASS |

## 5. 适用检查

- `npm run check:agent-sessions`：PASS。
- `npx tsc --noEmit`：PASS（修复子代理遗留的 5 处测试文件类型错误后）。
- `npm run build`：PASS，`Trial build: 0.1.0-mvp.4 3c15ce7+local-changes`（[logs/e12b-build.log](logs/e12b-build.log)）。
- 全量 `npm test`：NOT_RUN（留 E10）。

## 6. 真实入口与缺口（如实）

- **生产接线状态**：Host 侧 `externalCloudReceiverReady` 默认 `cloud_receiver_not_configured`（E03 已接：仅阻断新 v2 外派，内部工作与本地资产读取不受影响）；`assessCloudReceiverReadiness`/`createGitHubReadinessProbe` 已实现但**无生产调用方**——Host 没有被授权的 GitHub 令牌来源，接线属维护者一次性接入，NOT_RUN。
- NOT_RUN：真实仓库安装/触发 workflow、Actions 权限与额度、状态 ref 创建与分支保护、受信写者真实登记、真实并发/丢 ACK、`GET /branches/{branch}/protection`（需 `administration:read`，workflow 令牌未申请；缺权限时 403→unproven→不 ready，不降级）。
- 已知限制：
  1. `readComments` 由 `updated_at > created_at` 派生 `edited`；REST 列表看不到已删除评论，`deleted` 只经事件 envelope 留痕。
  2. `issue_comment` 事件的 `GITHUB_SHA` 是默认分支头提交；`reviewedCodeSha` 需随每次受审的默认分支提交更新，否则整体失败关闭（按设计，运维上严格）。
  3. 可信配置与代码同在受审提交内被 checkout 读取；`OPTRACALL_CONFIG_PATH` 仅供测试/维护者显式指定。
  4. 入口日志输出 `comment=<id> outcome=… action=… reason=…`，其中 `reason` 为固定枚举；`requestId` 不回显。
- UI：本切片无任何界面改动，冻结 Demo 阅读要求不适用。

## 7. 原始证据索引

- 日志（本目录 logs/，与 /tmp/oc155-v05/logs/ 同源同名；入库前已扫描真实令牌模式：0 命中）：e12b-red.log、e12b-green-attempt1.log、e12b-main-inspect1.log、e12b-workflow-ref-red.log、e12b-green-attempt3.log、e12b-full-cloud-green.log、e12b-build.log。
