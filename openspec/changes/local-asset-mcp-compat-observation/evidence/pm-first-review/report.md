# Issue #168 首轮完整候选独立复核

结论：**FAIL，退回修正后重验**。3 个可复现 P2 问题分别影响模型工具广告契约、跨 run 失败计数和重启历史重建。原权限/原 SDK 执行校验没有被绕过；不能把这次发现写成权限绕过或 GLM 线上根因已证。

复核者：Codex `/root/issue168_first_review`，不是候选作者。候选作者 Antigravity (devbox)，交接评论 [7315658289](https://github.com/gadfly-hbo/OptraCall/issues/168#issuecomment-7315658289)。源码候选固定 `618786714696a65cdb1b834339efc4d9e4e50766`，基线 `52024598549d400f12a2d693ab17897dd76f7edb`，13 文件全部差异已读。原候选 checkout 始终 detached、clean；最终回读仍为同一 SHA。仅在本目录 `source/` 的 git archive 副本执行安装/测试/构建，未修产品源码、测试、规格、SDK 或白名单，未写 GitHub/PR/合并。远端回读见 `raw/remote-heads.txt`；#167 未来合入/整合不属于本轮结论。

依据：AGENTS、工程规范 v1.18、统一会话 Interface v3、Issue #168/#165 正文及最新评论、本次 spec/result、冻结 `7cc59ea57d16848667d3f743d37c743dfb5650d1` v0.5 spec/tasks/ui-demo/demo-guide。冻结摘要在 `raw/frozen-hashes.txt`；预期在动态探针前写入 `expectations.md`。未发现可调用代码图工具，按工单允许使用 rg。使用 cloud-environment-runtime/packages 与 cloud-desktop 技能指引，项目 headless Chromium/Playwright，无账号会话、真实模型或设备操作。

## F1 · P2 · OpenAI 广告丢失分支约束，广告允许而原 SDK 必拒绝

位置：`src/agent/semantic-context-wire.ts:65`（尤其 67–73）；`tests/local-asset-mcp-runtime.test.ts:401` 把根 anyOf 必须消失固化成了断言。

`projectOpenAIParameters` 删除完整 anyOf、合并所有分支的 properties、只保留 required 交集。实际广告因而接受 `{action:'read'}`、`{action:'trace'}`，但原 read/trace 必须提供准确 target。合成 Provider 经**真实 ProjectAgent → Pi before_provider_request → 原官方 SDK 最终 HTTP 请求**捕获广告后，以 TypeBox Value.Check 验证前两例为 true；原注册 Union 的 Check 为 false，官方 `validateToolArguments` 报 `target: must have required properties target`。真实执行 `{action:'read'}` 也得到同样 Pi 错误，clientCalls/serverHandlerCalls 都为 0。`find` 携带只属于 read 的 target 也形成广告/注册不一致。

证据/复现：`probes.ts` → `raw/probes.json`、`raw/probes-rerun.log`；`zai-probes.ts` → `raw/zai-probes.json`；`response-wire.ts` → `raw/responses-wire.json`。执行均为 `PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH node <script>`，从本目录运行。JSON 保存最终请求、原注册 schema、合法性比较、官方错误和桥计数，真实 native 在 `probe-native/`、`zai-probe-native/`。

额外对照：zai 探针选择官方内置 `zai/glm-5.3-flash`，保留官方 compat/thinking 配置，**仅将 baseUrl 指向本机合成 Provider，密钥为 synthetic 替身**。实际请求中 read/bash/edit/write 为 strict:true，read_semantic_context 为 strict:false；说明 semantic Union 的 strict fallback 确实发生。`response-wire.ts` 真实捕获 `/v1/responses`，同样生成丢分支约束的新广告。原 Anthropic 双能力回归实际通过，Anthropic 投影保留 anyOf，和新 OpenAI 路径不同。strict:true 的 semantic helper 输入保持不改也由原永久测试及独立探针核对。

影响是新增可用性/契约偏差：模型按广告可合法生成、执行必失败，抵消本单降低参数生成失败的目标。原 SDK 校验保留，**不是放权**。修正应保留 action→target/operation 等分支关联，并补真实最终请求与 SDK 接受集合的正反例；不能仅再要求“根 type/object 存在”。

根 anyOf 本身是合法 JSON Schema。strict fallback 或缺少冗余根 properties 只能证明序列化形状，不证明任何 Provider 损坏或 GLM 为何生成空对象。作者 spec/result 与交接把此称为“已证自有适配缺口/已证根因”证据不足；现有 RED 测试直接假定目标形状。真实 GLM 服务、原 Mac JSONL、实际模型自纠质量依然 **NOT_RUN**。应收窄结论并保留这一边界。

## F2 · P2 · 去重只绑定 toolCallId，合法跨 run 复用漏计

位置：`src/agent/project-session.ts:140`、`:159`、`:166`。

`localAssetMcpCountedValidationIds` 持续整个 worker 生命周期，没有 run/session/tool 复合身份。独立探针在同一真实 Pi 会话的 `review-run-0` 和 `review-run-1` 各执行一个非法调用，第二次合法复用 `call_1_0`。两轮均已正常完成，不是迟到/重放；两条不同请求的真实原生 toolResult 均明确记载 Pi 参数校验失败。统计和各自 native observation 却分别都是 validationFailures=1，第二次漏计；两轮 MCP 客户端/服务端都为 0。

复现：`probes.ts` / `zai-probes.ts`，输出 `raw/probes.json` 的 run0/run1 与 observationEntries（requestId 分别 review-run-0/1）；原 native 保留 toolResult 与 request started/settled。合成 Provider fixture 用请求编号生成 callId，探针仅清空自有请求捕获数组使下一轮复用 ID；没有改 SDK、执行结果或产品对象。应以实际 run/session 身份去重并保留 tool_result/message_end 同次回执防重，不能假设 Provider callId 在整个会话永久唯一。

反证也保留：合法 MCP 调用的 Host 业务错误故意含 `Validation failed for tool ...`，经原 Host 脱敏成为 host_tool_failed，实际累计 clientCalls=2/serverHandlerCalls=2/failedCalls=2，validationFailures 未因此增加（run2/run3）。因此本轮**不报告**自由业务错误文本已导致双算。迟到跨 replacement worker 的串账未复现，不由漏计结论推定。

## F3 · P2 · 重建预算耗尽和真实无记录共用 null，已有历史可被隐藏

位置：`src/host/local-asset-mcp-observation.ts:155`、`:160`、`:181`；`src/host/server.ts:2586`；`src/host/ui/ExternalDispatchSettings.tsx:149`。

重建按任务最近活动排序，用原公共文件预算最多读 20 个 native；有界读取本身应保留。但读到第 20 份后直接结束、返回 latest/null，不携带范围或扫描不完整事实。较新但无新型 MCP 记录的正常旧任务可消耗预算，遮住真正已证观测。

`budget-probe.ts` 生成 21 份合法 synthetic native 文件，经原 `readNativeSessionSnapshot` 真正读取：20 份较新只有合法 session header，最旧唯一含本单合法 MCP observation。21 份时结果 null；删去 1 份无观测 native 后（20 份）立即读出同一历史 client/server=1。`raw/budget-probe.json` 保留两对照及输入文件 `budget/`。这是实际 reader+重建器反例，不是用 stub 伪造预算耗尽。UI 将同一 null 显示“尚无会话记录”，无法区分没有证据与未扫描到；同理局部找到的条目也不能无条件称全局最近。

补充完整产品入口证据：`host-budget.ts` 在前述真实合成 Host 数据上先 GET 读到历史 client/server=1，再经普通 HTTP POST 新建并 open 20 条空任务（每条实际启动原 Pi，但不发模型），关闭并重启 Host，**同一 GET `/api/external-dispatch/settings` 的 localMcp 从有历史变为 null**。原来准确读取的 native 和 observation 都仍在，未删除/改写。`raw/host-budget.json`、`raw/host-budget.log` 和实际任务/native 保留，脚本 exit0 表示取证完成，不代表该反例 PASS。PM 随后在自己的隔离根复制并独立实跑 reader 21/20 对照，也确认该问题；本复核未改 PM 原件。

修正需要保留有界和可信读取，同时提供可靠重建/续扫或明确部分范围/未知。不能把上限任意加大、全部扫描或把 budget exhausted 当“从未使用”解决此问题。需增加 Host 重启、20+ 新旧任务及字节预算的永久反例。

## 已通过的实跑与边界

- 目标 6 套测试：70 项，69 PASS / 0 FAIL / 1 macOS 条件 SKIP，`raw/target-tests.log`。
- 受影响公共会话、外派 UI、graph Host 回归：73 项，71 PASS / 0 FAIL / 2 S3/S2 Python 条件 SKIP，`raw/regression-tests.log`。合计 **143 项，140 PASS / 0 FAIL / 3 SKIP**。既有准确版本/hash、find/read/trace/graph、合法 direct/codemode、Skill/同包参考、权限收窄/撤权/取消/分页、原 Store 和公共生命周期回归在该范围通过；不能替代未执行平台/专业测试。
- `npm run check:agent-sessions` exit0；未扩白名单。`npm run build` 最终 exit0。archive 首次构建在 stamp 阶段因没有 .git 失败，保留 `raw/build.log`；只读指定原候选 GIT_DIR/GIT_WORK_TREE 供原 stamp 读取身份后完整重跑成功，`raw/build-retry.log`，未伪造源码 SHA。实际 dist build commit=6187867、dirty=false，详见 `raw/ui-evidence.json` build。
- `npm audit --audit-level=high` exit0：2 moderate / 0 high/critical，原输出 `raw/audit.log`。未自动升 SDK/改依赖。
- 自有安装从锁文件 npm ci exit0。官方 Pi coding-agent/ai/agent-core/codemode/mcp 1.4.0 与 MCP SDK 1.32.2 共 **2993 个发行文件**逐字节对比 registry tar，零差异：`raw/official-archive-compare.json`、`raw/npm-ls.log`、`raw/npm-pack.log`。源码/lock/package 无此单依赖改动，无原型、实例、loader、官方包或 Runtime 替换。
- 真 Host 设置：初次未知、真实准确 enterprise 读取、live、close、Host restart historical、重新 open 的新桥零调用均实跑，原 API/native 及输入在 `ui-host.ts`、`raw/ui-evidence.json`、`ui-data/`、`ui-projects/`。closed/history 没有消失或被显示成当前运行。`observedAt` live 为真实快照采样时刻，不冒充调用发生时刻；重启用 native settle 时刻。重开同 native sessionId 的新 worker 计数重置 0，requestId 仍来自 task.lastRun；本轮如实记录范围，没有把新 worker 可用等同原 run 成功。
- actual production 资产入口（任务→查看依据）真实目录/准确版本正文弹窗、Escape 关闭及焦点回到“读取准确版本”通过；目录 HTTP503 及恢复场景由合成 HTTP 故障注入、实际组件处理，原依据保持，恢复后准确条目回到目录：`asset-ui.ts`、`raw/assets-evidence.json`。

## UI、冻结差异与门禁

亲自用 `/usr/bin/chromium`、`/opt/codex/cua_node/lib/node_modules/playwright/index.mjs` 渲染冻结 Demo 和候选生产构建，1440×1000 / 1024×900 / 390×844、light/dark；**73 张可访问原图**在 `screenshots/`。已查看所有 7 张联系表以及关键原图，DOM/CSS 几何和可见文字在 `raw/ui-evidence.json`、`raw/assets-evidence.json`。三宽亮暗均未见整页横向溢出。冻结 #setup/#assets 各 6 图；生产设置未知、live-idle、closed、重启历史、重开零调用、失败、缺旧数字各 6 图；资产正常/目录失败/恢复共 18 图和准确读弹窗 1 图。截图 UTC 时刻/数据边界/实际 build 完整身份记录在 JSON 中。失败设置与缺旧数字两场景明确使用 synthetic HTTP DTO，**不是 MCP 真启动失败或历史真实设备证据**。

可追溯视觉差异：冻结设置在桌面是主区纵向三卡＋约310px右侧后续范围；候选生产设置多一列设置分类导航，四卡使用 2×2 网格。该 CSS/结构是基线既有，本单没有新增布局修改，但不能把实际视觉核对写“完全符合冻结”。资产主区＋右侧说明骨架保留，生产多一张失败依据说明和真实 Task 外壳；窄屏正常折行。见 `matrix.md` U01。是否采用既有差异应由 PM 对照已取得的具体用户决定确认；#167 的截图确认不自动替代 #168 本候选状态确认。

兼容口径观察 U02：DTO 缺失 clientCalls/serverHandlerCalls（解析器允许保留 unknown）时，生产卡仍显示 0 次，见 `settings-old-missing-counts-*`。这段基础 `??0` 为既有行为，不单列为本单新增代码回归；但不能声称缺失旧数字的“未知”展示验收通过。

本轮**没有取得用户针对 #168 实际截图的明确确认**，没有开 PR。审查 FAIL 与用户截图门禁分别成立。完整 `npm run test` / PR actual-head CI / main push CI / #167 整合 / 设备采用与真实专业验收均未在本轮执行。真实 GLM 服务和原 Mac 私有日志仍 NOT_RUN；原作者 S3/S2/macOS 跳过、旧失败均不改写。

作者报告修前 3 项行为 RED 仅有 spec/result/交接文字，本候选无当时原命令日志或中间 test 版本，故保留为 **作者声明，原始输出不可独立核验**。当前测试导入本单新增 helper，不能直接放到基线跑出的模块导入错误冒充当时行为 RED。本轮独立新增反例和对应真实输出在本目录，不回写旧历史。

临时失败均保全：file:// 被浏览器策略阻断，改用本机 HTTP 正常服务冻结文件；窄屏隐去 sidebar 的旧 locator、资产按钮旧 locator、错误故障路由、model 探针导出接口错误，以及 archive stamp 失败均保存在 raw 对应日志/JSON。它们不是产品 RED。未关闭或更改系统服务、浏览器策略、沙箱/权限。

四原则/IN01–07：Host 继续管环境和脱敏事实，原 Agent 可自主直调/嵌套及纠错，无新增强制步骤/逐条审批；官方 Pi/MCP 原包和公开 hook 复用、原公共生命周期/profile/owner 未绕过；新增只读派生非第二 Runtime/资产库。F1/F2/F3 尚未解决，故观测/适配专项整体不能标通过。允许原作者在同 Issue 首次 R1 修正后固定新完整候选，再重验相关路径；本复核者不实施修复。
