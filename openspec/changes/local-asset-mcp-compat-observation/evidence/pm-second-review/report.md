# Issue #168 R1 二审独立复核

结论：**FAIL / 阻断**。固定候选 `ec141eceec0eb4433a479d086fcd3b3e1a8f9297` 修好了首审 F1/F2 的可复现反例；F3 的预算截断处理已改善，但未读/损坏历史仍会被当成没有记录，部分历史缓存也使手动刷新不能发现恢复后的记录。依赖 high 审计另外阻断，不能混称为三项修正失败。尚无 #168 PR 前真实产品截图用户确认。

复核者 Codex `/root/issue168_r1_second_review`，独立于完整候选全部作者；未实施、commit、写 GitHub、创建 PR 或合并。原作者 Antigravity (devbox)，交回 [7330252825](https://github.com/gadfly-hbo/OptraCall/issues/168#issuecomment-7330252825)。远端分支 `work/antigravity/issue-168-local-asset-mcp` 回读 SHA 一致；最新 main 为 `c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`，已包含在候选。源树 `2b47f5148291ad54ab90d64231f63b309d7a2358`，只读工作树 `/workspace/OptraCall-168-r1-second-review`；源码/测试/规范未改。仅新增忽略的依赖副本、构建及测试运行产物。所有复核证据在本目录。

已读根 AGENTS、工程规范 v1.18、统一接入说明 Interface v3、#168 全文/全部评论、#165 全文/评论、本单 spec/result、一期冻结 `7cc59ea57d16848667d3f743d37c743dfb5650d1` spec/tasks/Demo/guide、首审报告/矩阵/原反例。代码图工具不可用，使用 rg；完整当前产品及测试 diff 已核。输入/远端/源码身份见 `raw/input-hashes.txt`、`raw/remote-refs.txt`、`raw/source-identity.txt`。独立预期见 `expectations.md`；本轮不以作者 RED/GREEN/截图作为验收结论。

## F3a · P2 · 拒绝读取仍被算作完整扫描，返回 null

`src/host/local-asset-mcp-observation.ts` 的 catch 分支只为预算错误保留不完整；其他所有异常均 `scannedSessions += 1; continue`。因此文件尾部不完整、JSON/UTF-8 损坏、版本不支持、文件缺失、并发变化、路径/链接安全拒绝等均可使读取未完成却得到 `complete=true`，无命中时返回 null。安全读取拒绝本身正确，不能放松路径保护解决。

独立 `probes.ts` 用同一份合成 native 做三态：合法含观测时重建 `historical`、client/server=1；尾部追加未完成 JSON 后返回 **null**；恢复完整文件又读回同一观测。原记录正文未删，读取器拒绝是既定契约。`scan-errors.ts` 补查 missing/symlink/unsupported/malformed，均返回 null。证据 `raw/independent-probes.json` 的 scan、`raw/scan-errors.json` 与对应日志。midReadAbort 探针没有成功命中取消时序（signalAborted=false），不能冒充取消已实证；从源码看 catch 也不应吞取消，PM修复需覆盖。

影响：历史未知被设置页映射成“尚无会话记录”；有其他命中时也会丢失未读范围。20 文件/50 MiB 限制、原读保护应保留，无法核查的文件需单独计数/原因并返回 unknown 或 partial。该发现已交主 PM，从当前完整候选接手，不再第三次领取。

## F3b · P2 · 部分历史命中被无限缓存，显式刷新不能发现恢复

`src/host/server.ts` 的 `resolveLocalAssetMcpObservation` 缓存所有非 unknown 的 native-history 命中；下一次设置 GET 只查原目标任务存在与 live 状态，不重核 `scanCoverage.complete=false` 的历史来源。

`cache-probe.ts` 经真实 Host API 创建/open 两个零模型任务，再关闭 Host 并写明确标记的合成 native-history fixture：A 的已证计数1，B有更新的计数2。B暂设为50 MiB+1，安全拒读；首 GET 得 A + partial(1/2, byte_budget_exhausted)。仅将 B 恢复到原小文件后，同一手动 GET 仍得 A + 原 partial；重启 Host 后立即读 B，覆盖完整。证据 `raw/cache-probe.json`、`logs/cache-probe.log`。这些 fixture 只证明历史重建/缓存，不冒充真实 Agent 曾执行两次 MCP。

旧 A 带自身旧 observedAt 和 partial 说明，**没有冒充全局最近**；问题是明确“刷新状态”不能重核已知未完成的扫描/恢复。最小修复可在 partial 历史刷新时重新应用原预算并保留已证事实，不要求每次无条件重建所有历史或建立第二台账。

## F1/F2 独立实跑

- **F1 PASS（工程范围）**：真实 ProjectAgent → 官方 Pi → `before_provider_request` → 最终 loopback HTTP 请求保留 anyOf。最终 completions 广告的15个正反例与原注册 TypeBox/官方 validateToolArguments 一致；三个 schema 能力组合 × completions/responses/Anthropic 的135个投影比较无偏差。另实捕获原 SDK `/v1/responses`，缺 target 的 read 被 wire 拒绝。空/缺 target 的三次调用均在原 SDK 失败，MCP client/server=0；合法 direct/codemode 各一次精确 read，返回 `INDEPENDENT_EXACT_BODY_168`，client/server=2，direct/codemode=1/1，原 native 保留准确版本/hash。证据 `probes.ts`、`raw/independent-probes.json`；`response-wire.ts`、`raw/responses-wire.json`。
- **F2 PASS（工程范围）**：同一真实 run 两个 turn 重用同一 callId，两条独立错误累计2；下一 run 再重用同号累计3。真实 tool_result/message_end 多入口未重复计数；合法调用后仍3。三个真实 run/native 和各次 observation 在上述 JSON/native。未替换 SDK 事件、实例或原型。
- 根 anyOf 合法，strict fallback 只证明 SDK 序列化行为，不证明 GLM 为何生成 `{}`。当前 spec/R1说明已收窄；真实 `GLM-5.3-Flash[zai]`、原 Mac 私有 JSONL/设备仍 **NOT_RUN**。

## Host、UI 与冻结对照

使用 cloud-desktop 技能允许的项目 headless Chromium `/usr/bin/chromium` 和既有 Playwright，运行候选真实 `dist` + 隔离 loopback Host。构建 commit=ec141ec、tree=2b47f5、dirty=false；完整构建资产摘要在 `raw/ui-evidence.json`。没有账号、真实模型、GitHub写入、设备或平台联调。

`ui-probe.ts` 通过原 API 建/open **22** 个零调用任务，Host重启：settings显示 unknown，20/22，余2，file budget；随后 task0 原 Agent/官方 Pi/MCP 精确读取合成企业资料，显示 live 1/1；关闭显示 closed；重启显示 historical/native-history 1/1 与部分扫描说明。刷新前后合成 Provider 请求总数均2，无新增模型。另故意在22任务 fixture 损坏有记录文件，返回 unknown，但其中 scannedSessions=20 仍把不可读文件计进“已核查”；该场景因文件预算也不完整，不能用它掩盖 F3a 单文件 null 反例。

冻结 setup/assets 各6张，生产 unknown/live/closed/partial/incomplete 各6张，共42张，1440×1000 / 1024×900 / 390×844 × light/dark；DOM/CSS几何、可见文本、时间/API/实际 build 在 `raw/ui-evidence.json`。资产真实任务→“查看依据”→目录/故障/恢复三宽亮暗实跑；准确正文弹窗最终等待实际 `R1_INDEPENDENT_EXACT_ENTERPRISE_BODY`、Escape关闭、焦点回到“读取准确版本”见 `asset-exact.ts` / `raw/assets-exact-verified.json`。目录故障明确为合成 HTTP503，产品组件/页面是真实入口；不是MCP真实启动失败。

所有81张原图保留，10张联系表已实际查看，并查看关键原图。早期 `assets-normal-1440-light.png` 抓在加载阶段、早期 dialog JSON仍是loading，不作为完成证据；后续 `assets-verified-*` 等待目录，最终 `assets-exact-verified-1440-light.png` 等待准确正文。`settings-unknown-1440-light.png` 第一次内部滚动未完整展示第三卡，DOM范围/同宽dark及其他同视口图另证，不能单独把该图当第三卡完整对照。没有删改旧抓图。各已采样页面无整页横向溢出。

继承 **U01**：冻结设置为纵向三卡+约310px右栏，生产额外设置分类导航且四卡为2×2；该既有布局本单未改，但不能写“与冻结完全一致”。资产保留主区+右说明，生产有真实Task外壳及额外失败说明。继承 **U02**：第三卡缺失旧client/server数字仍用 `??0`，未知被显示0，本单未修；本轮源差异核对保持该限制，不复写成全面口径PASS。真实 #168截图用户确认尚未取得，#167批准不替代本单。

## 检查与官方包

`npm run check` 已过原边界，测试阶段按PM明确指令于2026-12-02T02:12:51Z停止：**PARTIAL / CANCELLED，退出1**。执行约15分钟，停止前原日志有2446个成功报告行、117个条件跳过行及4个失败行（含嵌套，不能当完整测试总数）。停在product-v13-version-exports、project-confirmation-quote-safety-v020、project-data-context-context/host/store五个在途文件；剩余测试及check内build未执行。原日志为 `logs/full-check.log`，停止前字节快照 `logs/full-check-pre-cancel.log`，仅本轮Node runner及其当时6个后代收到信号，记录 `raw/full-check-cancellation.json`；没有停止共享服务。

早期原FAIL为AV07设置变化、CD05/07选择、DW16 credential变更、DW-PI-SECOND-01，均约10–17秒；定向单并发复查为**3PASS/1既定Linux保护能力SKIP/0FAIL**，`logs/failure-isolation.log`。AV07未执行其业务断言，不能写成行为PASS。并发/资源可能有关，但本轮没有建立因果结论；原FAIL不消除。共享Agent/session、external-*、local-asset-*已完成的断言记录在原日志；`semantic-context-runtime.test.ts`等排序在中断点后的文件没有执行完整套件。因为固定候选已实证FAIL且PM已接手，新完整候选统一全量检查，本轮不继续跑退役候选。

官方 Pi1.4.0 七包+MCP SDK1.32.2共 **3231** 发行文件逐字节匹配官方 registry 归档，锁文件与发行 integrity一致，零改写；证据 `raw/official-pi.json`、`raw/official-mcp.json` 和归档。MCP使用首审保全的官方tar并独立重算锁完整性；Pi七包本轮重新从registry只读取得。实际依赖由已安装的 `/workspace/OptraCall-167-pm-sdk/node_modules` 物理复制，未新安装。首次整根 symlink 被边界检查拒绝，原exit1保留 `logs/full-check-symlink.*`；换成原包物理副本后边界通过，未修改检查、白名单或依赖。

`git diff --check` exit2，新增原始RED日志4处空白尾和3个测试EOF空行，原输出 `logs/diff-check.log`；不要改原日志取绿。UI完整build单独 exit0，`logs/ui-build.log`。

## 独立审计结论（与功能修正分开）

候选和固定 main 的 package-lock SHA256同为 `5cca0ffc156be1e0f1f74c3b7a38c0f9ead6f92520f95c25fb124ec60f54d6a8`，package.json/lock本单零改。候选实际安装审计、从精确main导出的manifest/lock的只读 `--package-lock-only` 审计均exit1且漏洞集合相同：**1 high / 2 moderate / 0 critical**。`ws@8.22.0` 命中 [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)：自动pong响应无界导致内存耗尽DoS，受影响 `>=8.0.0 <8.23.0`。这是共同既有锁的新增公告，不是#168引入。

实际链：`@earendil-works/pi-coding-agent@1.4.0` → `pi-ai@1.4.0` → `@google/genai@2.21.0` → `ws@8.22.0`；`openai@7.19.0` 的可选peer也解析同一个ws。父约束分别 `^8.18.0` / `^8.21.0`，均容纳最小修正叶子精确 **8.23.0**；官方registry确认该版存在、Node>=10。因此理论上仅更新叶子lock即可，无需改Pi/MCP版本、manifest或overrides；仍须检查实际锁差异、标准安装的官方来源、完整兼容/check/audit。**本轮没有修改锁、依赖、SDK或审计阈值，也未执行修复命令**。未经版本决定不采用audit建议的Pi1.7.0。

证据 `raw/audit-candidate.json`、`raw/audit-fixed-main.json`、`raw/ws-chain.json`、`raw/ws-fixed-metadata.json`、`main-audit/`。另早期在#170工作树运行的相同锁只读audit留作 `raw/audit-main.json`，它不是精确main源码运行，最终结论使用精确main导出的lock审计。

## 保留与移交

首审618 FAIL/证据专用1e1b9db原件、作者首轮RED原日志缺失、旧FAIL/NOT_RUN/U01/U02均保留。R1作者RED/GREEN作为其原记录，不回写为独立结论。完整逐项状态见 `matrix.md`，命令与失败见 `commands.md`，载荷清单见manifest。证据为获准合成材料；Host运行目录中的auth/settings等不进入公开证据manifest，不能把本地运行树直接全量上传。

PM应接手F3a/F3b并重核取消/安全拒绝/partial刷新，另处理high审计决定与必要格式问题；固定新的完整候选后由非作者重新终审。PR前需展示新候选真实截图并取得明确确认；真实模型/账号/平台/macOS设备与产品采用保持NOT_RUN，PR实际head与main push CI未发生，不提前称工程结案。
