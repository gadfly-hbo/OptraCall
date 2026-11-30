# e53ddef CNR-P2 两阶段收尾缺口独立复核

固定 `e53ddef8d5f8dcf554ccb0ef168d31cff97ccf62`，复核者 `/root/v05_3459_runtime_review`。**本CNR-P2修正子范围PASS，当前版本关闭所报active-close与pre-close缺口；不作总体产品/UI/fullcheck PASS。** 331原OPEN和1544局部FAIL不改字节。历史ef HTTP409事实及全量FAIL不追改。

此前已独立完整读根规则、工程规范v1.18/四原则/官方包/IN01–07、统一会话说明、冻结7cc59ea v0.5三件及CNR08；本轮直接核实际helper/原public domain/transition/guard。固定detached源码、测试、冻结输入tracked零修改，只有PM依赖链接untracked；所有脚本/夹具/输出在专用隔离根。未修产品、未Git/Issue/PR/远端写入，无产品真实账号/模型/业务/设备操作。

## 实际helper三阶段与负例

相对1544，本产品差异只有helper的受限domain Pick加入已有public live，legacy records的busy加入live(ref)；原mode/owner scopedclosing过滤、逐record状态/UNKNOWN及prepareReview原guard保持。source-applicability.json核对prepareReview全文字节不变，公共domain/SDK/依赖/Server无差异，无POST重试、新运行器或第二状态库。

本人把1544实际helper exit1反例复制为新版本，仍直接调用e53实际readVerificationLegacyState、原createAgentSessionDomain及真实createAnalysisReviewTransition；只在公共createAgent测试工厂提供显式synthetic runtime和关闭Promise barrier，没有改SDK/产品实现。先open并结束public withSession，在record completed、refBusy=false、scopedBusy=false但resource live=true的pre-close阶段，新helper busy=true、transition waiting/legacy_running。开始close后继续waiting，resolve且awaitclose后才ready。实测序列waiting→waiting→ready，没有纯旧收尾导致ready→waiting倒退。

另用其它task、其它project和current conclusion-review资源的关闭barrier验证不串入当前legacy；各自旧owner仍各自busy。stored UNKNOWN保留legacy_cleanup_unknown，空owner正常无busy。模型及command调用总数0。实际事实/helper-phases-probe.ts和stdout完整保留；1544原对应脚本/事实exit1仍在原目录及其安全包，未改为PASS。

## 原Host/Pi交接与回归

本人实际原封运行verification-legacy-close-state、conclusion-review-handoff、conclusion-review-transition、conclusion-review-sessions、agent-sessions五文件：69项=65PASS/4既有平台SKIP/0FAIL，exit0。原断言、超时和首POST规则不变。

还实际读了本轮原CNR自然完成夹具回执：4个合成模型请求，preview200后第一个新review POST202，最终completed；无先试新POST直到通过、无重放UNKNOWN。该交接使用原createHost legacy部署夹具、官方Pi及loopback合成Provider，原native/旧记录/文件/UNKNOWN/stop/new-mode等保全断言均执行。完整normal runHost的其它工程链沿先前限定证据，此处没有冒称重新运行全部启动路径。actual-cnr-first-post-facts.json仅导出原回执hash和必要HTTP/状态，不导出完整Provider/native。

## 四原则/接缝与保全

Host读取已有live及public occupancy完成环境准入事实，不代Agent判断、安排分析步骤或新增方法配额。Agent工具/专业合同、Pi SDK循环、owner/取消/UNKNOWN、原Store与模型选择不变。新增查询是现有public API，未改Interface或SDK方法/原型，不重复创建Runtime、队列、代际或持久标志；没有自动POST、自动重派、模型请求或新的确认步骤。它减少了ready后被旧关闭占用拒绝的操作，不扩权限。IN01–07受影响范围已核规则/owner/原公共生命周期/业务差异/权限/共同契约和正常、异常、隔离回归；未变化消费者只沿原限定证据适用。

1544局部FAIL已封存安全包：followup-1544fb1/public-evidence/，11文件+manifest，manifest SHA256 `9c16ce76b57a4294463b4be2ac27b5f9e28c45b6b4bd9fa451fb392113b149e1`。331原23件已从1544固定Git对象与其原public-export完整读回一致，原OPEN报告不改。后续永久复制应逐件保留原字节；本新报告只追加修后结论。

## 不覆盖的结论

旧ef完整check4352/4150PASS/3FAIL/199SKIP exit1及诊断worker清理仍为原FAIL，正常串行或本69项绿不覆盖它；旧Host10秒启动失败与nested六秒still-running原因不能由本CNR修正代判。当前UI另有冻结modal阅读容器偏离等报告，正在改，尚不在本子范围通过。最终UI源/171矩阵、完整固定check和PM证据/结果文档、真实浏览器/用户门禁、macOS/真实平台/模型/业务/设备、数据库回退/CI/部署均分别待实际版本验收。
