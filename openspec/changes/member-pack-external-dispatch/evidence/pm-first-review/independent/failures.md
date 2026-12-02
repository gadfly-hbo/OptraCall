# 原失败、未知与未验边界

| 原记录 | 分类与后续处理 |
| --- | --- |
| `raw/demo-review.log` / `.exit=1` | Chromium策略禁止file://。改以回环HTTP发送同一冻结HTML；原内容不变，`demo-review-http.exit=0`。环境问题，不算产品RED |
| `raw/product-host-attempt1.log` | 探针ServiceTool.action错误填write，原schema拒绝invalid_service_tools；改探针为collaborate。原产品源码未变 |
| `raw/product-host-attempt2.log` + `product-attempt2-bootstrap.sanitized.json` | 探针自定义可信operator未标verified，原建设权限正确403。改探针verified后建立真实原权责链。不是普通用户取得授权 |
| `raw/product/ui-observations.json` / `fixture-refresh.json` | 初始合成预核工具遗漏metadataFingerprint，原SDK工具目录漂移检查拒绝，repo事实unknown。使用原catalogServiceTools后private可核；unknown图片保留，不报为#167回归 |
| `raw/official-integrity-attempt1.log` | 原包内容逐文件0差异，但校验脚本误把npm安装的嵌套node_modules/.bin/yaml算入归档，AssertionError。原脚本副本保留；排除依赖安装结构后8官方包3231文件完全一致 |
| `raw/migration-probe-attempt1.log` / `migration-probe.exit=1` | 首试在只有1企业时被正常自动关联成受限项目；并错用lastRun.requestId轮询，completed仍等到timeout。原HTTP完整原件`raw/migration/http.json.gz`。第二试新建空企业消除默认关联，并用真实lastRun.id核终态 |
| `raw/migration-probe-r2.log` / `.exit=0` | 探针取得完整真实观测，不代表合同PASS：高权read成功、收窄原历史屏障有效，但五个新外派工具缺失，F1产品FAIL |
| `raw/ui-details-attempt1.log` / `.exit=1` | 补充截图在App重绘时locator detached；等待实际DOM稳定后第二轮完成exit0，未改产品或注入样式 |
| `raw/audit-probe.log` / `.exit=0` | 观测采集成功；auditOnly先读正文并返回新交付引用，F4产品FAIL，preserve/resume确为0 |
| `raw/pm-supplement/*probe*.log` | PM补充原因果FAIL与同policy正例PASS保持，见报告F3/F7；没有把作者/PM执行写成本实例重跑 |
| `raw/diff-check.log` / `.exit=2` | 接入说明EOF多一个空行，非功能格式问题，未改候选 |
| `raw/check/full-check.log` / `.exit=0` | 全量原脚本4450总/4249PASS/0FAIL/201原条件SKIP。SKIP不计PASS，测试全绿不替代本次产品合同FAIL |
| `raw/product/states-http.sanitized.json` | 正常pull缺合成平台工具而connector_failed，旧快照/时间保留。发布和在线固定cancel走通，但未把pull200 HTTP或取消提交当云端ACK |
| 未授权/未到阶段 | 真实GitHub业务、真实LLM/账号/企业资料、macOS sandbox-exec、用户设备启停部署、真实外进程停止、PR head/main CI、用户本候选真实截图确认均NOT_RUN/待执行 |

未“修复候选后重跑到绿”；所有调整限隔离探针/定位/官方归档校验，原件不追改。没有把尚未复现的真实越权或外部副作用说成已发生。
