# 独立执行与日志索引

所有执行仅使用本证据根的合成资料。产品工作树 tracked 文件始终只读。Shell/Node 使用 Node25.9.0/npm11.12.1；后期原重型 check 由 PM 串行执行，独立不重复。浏览器用真实原 App/冻结 Demo、Playwright + `/usr/bin/chromium` headless；不注 CSS、不改 Demo、不静态仿制。Playwright浏览器在 finally 关闭，Host 用其原 close/SIGTERM 收口。graph不可用，以 rg/原调用链降级。

| 执行/身份 | 原日志/证据 | 范围与限制 |
| --- | --- | --- |
| 独立 detached worktree；`npm ci --ignore-scripts` | `raw/worktree-setup.log`、`raw/npm-ci.log` | 精确原锁标准安装；非原作者目录复用依赖，不改 SDK |
| `python scripts/official-integrity.py` | `raw/official-integrity.log`、`raw/official-packages/comparison.json` | 对首审已封存registry原归档只读逐文件/SRI比对，8包3231文件 |
| 各固定候选 `npm run build` | `raw/build.log`、`final-build.log`、`reviewed-build.log`、`final-candidate-build.log` | 独立 typecheck/构建；最后d424 clean build/stamp，不是整条check替代品 |
| `node scripts/audit-probe.mjs`、`audit-unknown-cancel.mjs`、`audit-race.mjs` | 同名 `raw/*.log` 与目录 observations | 原 cloud pull，合成可信证明上游；实际 get_comments/新正文/保全/resume/终端投影计数，不以更早缺工具拒绝当目标门禁 |
| `node scripts/preserve-commit-race-before-fix.mjs` | `raw/preserve-commit-race.log`、`raw/preserve-commit-race` | feac原Store锁等待撤权反例 FAIL，保留；无方法替换 |
| a6/9487/6df 同原锁反例 | `raw/final-preserve-commit-race`、`preserve-commit-race-final`、`reviewed-preserve-commit-race` | 修复后无delivery/body/file；源SHA/hashes在各observations及lineage |
| `node scripts/preserve-cancel-inside-policy-9487.mjs` / 修复后 `preserve-cancel-inside-policy.mjs` | `raw/preserve-cancel-inside-policy`、`reviewed-preserve-cancel-inside-policy` | 9487最后await内cancel反例FAIL原样保留；6df重验body第6/file第13次复核后无新落盘 |
| preview gates a6/9487/6df | `raw/preview-gates`、`final-preview-gates`、`reviewed-preview-gates` | 预览零Store版本变化/无work、必带精确确认/epoch、旧metadata failclosed、普通/建设owner原合同正例 |
| `node scripts/core-read-post-io.mjs` | `raw/reviewed-core-read-post-io` | 两次真实policy callback，原 facade读Store后再拒；callback沿用eligible字样，仅判readable=false |
| original verified cancel ACK 正/负例 | `raw/reviewed-audit-ack-*` 与 `raw/audit-ack-*.log` | 6df可确认停止但25h新槽仍永久阻断的原FAIL；publication UNKNOWN不改/0comments |
| `node scripts/d424-slot-{valid,window,wrong-hash,wrong-id,wrong-principal}.mjs` | `raw/d424-slot-*` | d424精确ACK25h可新建，24h仍429；错值pending；直接只读固定PM d424模块，独立树同SHA/源码hash核同源 |
| 各固定实际 Host + `sdk-ui-flow*.mjs` | `raw/sdk-ui-r4`、`final-sdk-ui`、`reviewed-sdk-ui`、`final-candidate-sdk-ui` | 原Pi/MCP五窄工具成功、固定发布/核验；最新d424 title/body真实Transport匹配。交付seed只证明消费/核验/control，不替代云端保全 |
| `python scripts/derive-byte-confirm.py` | `raw/byte-confirm-derive.log`、`raw/final-candidate-sdk-ui/byte-confirm-observations.json` | 由原DOM与renderer文件派生精确字节/hash比对，不重命名其它预览hash |
| `node scripts/migration-probe-a6.mjs` | `raw/migration-probe.log`、`raw/migration-r2` | 真高权read后生成旧work，再收窄；准确原窄工具拒绝，不缺工具。保存native两份是结束时副本，非两个时间点快照；由Provider请求切片证明前后 |
| `node scripts/summary-input-compare-fileurl-failure.mjs` / loopback重验 | `raw/summary-input-compare.log`（原浏览器file URL失败保留）、`summary-input-compare-http.log`、`summary-input` | 冻结Demo summary textarea本身未执行summary换行校验，不能称Demo拒绝；a6 input静默改字已证，Host合同决定textarea/原字保留 |
| `node scripts/ui-focus-epoch*.mjs` / invalid inputs / policy UI | `raw/final-ui-focus`、`reviewed-ui-focus`、`final-invalid-inputs`、`reviewed-invalid-inputs` | 六布局焦点/保稿/退役/390横宽，520+合法summary与非法换行/边缘空白、清旧预览、可恢复 |
| 原 Task SSE 打开中撤权/再授 | `raw/realtime-permission`、`reviewed-realtime-permission`、`final-candidate-realtime-permission` | 最新d424真实HTTP授撤权、原SSE推送清旧稿、无自动重载；仅本机options刷新，无模型/业务pull |
| `node scripts/representative-capture.mjs` / `masked-detail-shots.mjs` | `raw/representatives`、`raw/representative-capture.log`、`masked-detail-shots.log` | 最新d424 health/build身份；真实授权、常驻内部完成、Host绑定、完整title/正文、六布局、遮蔽；推荐图已实际查看 |
| `node scripts/binding-old-context-from-existing.mjs` | `raw/binding-old-context` | 从既有真实d424 Provider请求导出rev0→rev1旧proposal仍在；派生检查，不假称另开Host |
| CPU4 `node scripts/binding-epoch-product-host.mjs` + `binding-epoch-first-open.mjs` + `binding-epoch-sdk.mjs` | `raw/binding-epoch-product-host.log`、`binding-epoch-first-open.log`、`binding-epoch-sdk.log` 与两证据目录 | d424 full完成后才启动；首开旧建议/跨客户端不刷新/下一Pi仍含旧正文全部原FAIL；运行约几十秒后Host/Browser均停止，41079无监听 |
| PM固定d424 `taskset -c 0-3 npm run check`，独立核原日志及clean/tree身份 | `raw/pm-fullcheck-d424` | 4470tests/4268PASS/1FAIL/201SKIP/exit1，DA08固定10s Test Host启动超时；测试失败后该check build未执行 |
| PM同clean d424、原DA08单文件限定诊断 | 同上 `da08-diagnosis*` | 全部合成Host/Browser关闭后1PASS/0FAIL；未改源码/测试/原10s计时器。仅限定诊断，保留原fullFAIL，不宣称确定根因 |
| `python scripts/capture-inputs.py` / `capture-lineage.py` | `inputs.json`、`raw/lineage/source-identities.json` | read-only immutable git输入/hash/长度；lineage是现在派生的历史源码hash，非伪造原运行身份 |
| `python scripts/export-redacted.py` | `exports/redaction-index.json` | 仅必要HTTP/provider递归精确键脱敏导出；live runtime/config/auth/credentials不纳入payload |

下表补最终A26固定候选实际执行；未运行的脚本/平台仍不计PASS。用户最终截图确认、实际PR head CI、main push CI、PR/合并、真实平台/模型/macOS/设备验收均未执行。


HTTP/provider 与原 native 必要来源回执的获准版本统一位于 `exports/`（见 `exports/index.md`、`redaction-index.json`、`native-provenance-index.json`）。同名 `raw/*/http.json`、`provider-requests.json`、live data/projects/config/cookie不属于归档载荷；正文提到 raw 目录时，观测/原图/字节文件保留，HTTP/provider请转到 exports 同目录名读取。


| 最终A26实际执行 | 日志/结果 |
| --- | --- |
| 独立clean checkout A26，CPU4 npm run build | raw/final-binding-build.log、final-binding-build-identity.json；0，实际health同commit/tree |
| final-binding-first-open.mjs | raw/final-binding-first-open：首挂旧建议不填、跨客户端SSE1→3清稿、合法numeric native新建议正例，exit0 |
| final-representative-capture.mjs | raw/final-representatives：最终六布局/原授权/Host绑定/完整预览及register末尾；已目视推荐图，按钮主次继承差异明示待用户确认 |
| final-binding-sdk.mjs / v2 / v3 / v4 | 原FAIL不删：旧任务无新授权入口、合成上游number/url错配→UNKNOWN、未等settled→409、跨work同seed幂等key→409。各fixture-failure-explanation说明后才调整夹具；不改产品/SDK/timeout，不重放原UNKNOWN |
| final-binding-product-host-v3.mjs + final-binding-sdk-v5.mjs | 新隔离数据根、一致合成标识/work专属seed key/原idle事实同步；raw/final-binding-sdk-v5整体0，五原工具/完整字节/title/旧context/真人原话/global disconnect全部实际通过 |
| final-api-dom-readback.mjs / v2 | 初版只读计数badge exact-name错误留原FAIL；v2只读按实际button前缀导航，raw/final-api-dom-readback-v2整包API与chat/history DOM正负例全部通过，0 |
| final-binding-revoke.mjs / masked-ui / masked-detail-shots | 原权责grant撤回/重复撤回，cancel总1/resume403/旧reason无；六布局最新遮蔽/真实connector_failed（不冒称准确审计门禁），0 |
| npm audit --json --audit-level=high / official-integrity.py | raw/final-audit.json：0high/critical+2moderate、exit0；8原包3231文件最终再次逐件一致，0 |
| GitHub官方连接GET run/jobs/decoded job log | raw/final-ci：run46855974854/job143372505150、head A26、full、Node25.9/npm11.12、标准npm ci/check完整build/high audit皆success；4473total/4271PASS/0FAIL/202SKIP。原decoded log SHA46be6efba506e74aceebadf6bfbb2cb8e691b149ffb7244de5966d2f80c34003；不是PR/mainCI |
| capture-inputs.py / capture-lineage.py / export-redacted.py / export-native-provenance.py / derive-final-sdk.py | 最终输入/历史源码hash、必要脱敏HTTP/provider/native原来源、title/body字节派生；不改原运行目录 |
| seal.py | 显式allowlist仅必要载荷；manifest/hash/长度/最大单件及SEALED控制件收口，之后停写。原live data/projects/config/cookie/credentials不归档 |
