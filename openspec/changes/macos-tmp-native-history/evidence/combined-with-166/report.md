# #169 与待合入 #166 的组合候选独立复核

固定预验候选2096e38847e120e0c3cf6fc6be2fcdf73bd0f0c7；tree 3b7af18325f8a4e5f3a467236270528ad2747e54。复核者Codex /root/issue169_final_review，非全部源码/测试作者。2026-12-01，Linux/Node25.9.0。

**组合增量复核PASS，648既有Task截图确认可沿用其原范围。** 无需再询问已给的截图或合并许可。本结论有逐字差异、真实Host接缝、实际生产资源和新真实产品复跑的证据，不是因“后端文件”或“bundle整体更新”自动沿用。该SHA是组合预验身份，不冒充最终actual-main同步后的交付head或CI身份。Mac专项仍NOT_RUN，Issue保持Open。

## 范围与基准

重读#166 spec/tasks、原R1/PM终审及当前a9整合独立报告/workspace/issue166-resume-independent/review.md，结合此前#169完整报告、当前spec、工程规范§4变更后确认有效性及当前用户决定。a9的独立报告包含188接缝/依赖+Pi stdio1+并发1、官方五包字节与原Settings确认有效性核定，本轮不冒充自己重新执行了这些全部检查。

已实际从GitHub读回#169截图确认评论7312308483，保存在approval-record.json：用户在看到648正常恢复/坏原件不重发/窄屏草稿，及补充原Agent建议和原报告图后明确“确认截图，继续开PR（推荐）”。MacNOT_RUN/Open边界明确记录。原648报告/数据/PNG均未改；本轮全部新源投影/数据/构建/输出在本目录，不写共享SDK或作者源树，无GitHub写入/PR/合并/真实模型/账号/设备操作。

## 精确整合与完整性

2096的父提交为6480471dda0b62c8f1ad8012bfe4dc53357abf82和a9a0e97c50e39e65ca583c9899183f6b99e3a16b，无手工冲突。独立比较：
- git diff --binary 418e9f4e2a1451172d3b575dec84a13aeea437ba a9a0e97c50e39e65ca583c9899183f6b99e3a16b
- git diff --binary 6480471dda0b62c8f1ad8012bfe4dc53357abf82 2096e38847e120e0c3cf6fc6be2fcdf73bd0f0c7

两份patch逐字相同，SHA256 b5669a21947f16110b85858a2d4a1b9cfca7f57b04a296caa6b2a804174ee388，共158路径；完整patch及路径清单在integration.patch、integration-facts.json。新增量就是原#166，不含额外变更。

相对a9的所有#166生产/测试路径逐字相同；相对648的package/lock、src/agent、src/host/ui、native reader、project-history、task-analysis-delivery及#169直接测试/fixture均无差异。原SDK版本/override/白名单/会话owner/profile与native全部保护保持。原#171bundle风险与平台限制不变。

初检2096源树clean。全范围diff --check退出2的项目仅为原样保全的#166历史raw日志空行/空白，未重写这些FAIL证据；限制src/scripts/tests的diff --check退出0。无新生产源码格式错误。

## 新增接缝的实际影响

| 新增量 | 实际作用范围 | 对已确认#169 Task场景 |
| --- | --- | --- |
| receiver CLI的白名单诊断reason/stage/httpStatus | scripts独立Actions入口；不打印任意第三方文本 | 不参与Task前端或native读写 |
| REST/原connector对精确canonical空树404转空 | 固定云端genesis/可信历史核对；其它404/401/403仍拒绝 | 只改变显式receiver核对/外部手动pull中的云状态读取，不改本地Task历史/草稿/报告 |
| 外露既有mapRejection，并在server receiver-read callback复用 | 原service_evidence_missing精确typed映射，原保护/权限失败继续fail closed | 该callback仅context.check=true实际核对使用；context.check=false仍只读本地缓存，没有新增Task加载出站 |
| settings DTO补verified连接的真实repositories | GET /api/external-dispatch/settings，仅已有Settings候选/显式检查按钮可达；无已核验范围不猜 | TaskWorkModeCard读取的是本Task /external-dispatch summary，不是Settings DTO；准备建议仍原send、connected守卫；正常Task/草稿/报告不消费新增字段 |
| #166直接测试/说明/大量历史证据 | 原候选交接证据 | 不作为生产构建或新UI输入 |

代码核对server.ts的新增点只有mapRejection导入/调用及Settings DTO.repositories；没有改Task GET/SSE/send/draft/native/报告路由。external-cloud-pull.ts除export关键字外函数实现不变；server原来已经从同模块import unwrapToolResult，没有新增模块初始化副作用。原reader精确darwin系统别名与提前拒绝、O_NOFOLLOW/链接/元数据/预算/JSONL/父链校验均未变。

这不是宣称#166对整个产品“无UI影响”：Settings确有修复且由#166自己的截图确认覆盖。只是没有改变用户在#169确认的Task观察/建议/草稿/原报告状态。外部协作显式pull后的canonical云状态属于#166修复范围，不扩大为#169截图确认过的真实GitHub联调。

## 独立执行与真实产品复跑

使用固定2096 git archive新投影，独立.git以只读对象库准确stamp；复制648已经核验的稳定依赖，package/lock完全相同。TMPDIR、数据根、项目根全在combined-166-review，不触碰648原测试数据。

| 实际命令/检查 | 结果 | 输出 |
| --- | --- | --- |
| node --test tests/external-cloud-preserve-host.test.ts tests/external-settings-v2-ui.test.ts tests/project-native-poll.test.ts tests/native-system-alias-readonly.test.ts tests/native-session-readonly.test.ts | exit0；38 tests/36PASS/0FAIL/2真实Mac SKIP；含原Host首笔sealed seq0六对照、Settings真实候选/零自动核对、原Task竞态/损坏/native保护 | output/seams.log |
| node scripts/check-agent-session-boundary.mjs | exit0 | output/boundary.log |
| node scripts/frontend.mjs build；node scripts/stamp-build.mjs | 分别exit0，2096 clean构建 | output/ui-build.log |
| node combined-166-review/ui-probe.mjs（按绝对路径） | 实际复跑exit0；同Task准备建议/交付、Host重启、坏JSON拒绝/不重发、准确原字节恢复，7张真实产品图 | output/ui-probe-rerun.log、ui-results.json、ui-observations.json |

未重复全量suite。最终实际交付head的全量CI仍必须实际运行，不拿#166正在跑的CI或本预验代替它。

新真实产品使用原production UI、原Host/官方SDK和loopback合成Provider。health记录commit2096、tree3b7af183…、dirty=false，新project/task/native身份；Provider共5笔本地请求、无pageerror/外站请求、原报告和草稿保全。原Agent准备建议仍经原send和external_work_propose；原declare_analysis_delivery存准确原报告并读回绑定原receipt。重启/错误读取均不重放Provider，恢复只对本复核自造文件恢复准确测试字节，未修用户历史或新建会话掩盖失败。所有临时Host已关闭。

## 截图确认沿用的直接依据

工程规范§4“变更后重核有效性”允许无影响时留下核对依据；不是每次merge机械重问。此次核定证据：
1. UI/样式/Task共享状态源逐字无改；三件冻结输入、原Task场景与用户展示范围无改变。新Settings DTO不被这些Task场景消费，actual Host负向/正向回归均通过。
2. 新2096生产构建的JS/CSS/favicon字节与648准确相等：
   - JS 70f750004a72cf5de088c4dbea326a467a9970516250aa903af8d79f7b2e3f15
   - CSS f5ea77ab1e2ae4104a905638ee1863e5c61ac40f2a859d653ee9f3550e2874a8
   - favicon 95a5a1b4a7f74b683e11655f73fece2a7920dfb0615859cad802513f9acf69c5
   esbuild在不同源投影生成的JS资源名不同（648 main-J3XRLRNB.js；2096 main-A7R5O6ZG.js），index.html恰只改对应script URL，加载字节一致。output/ui-build-comparison.json保留两完整manifest，未虚称所有文件名/HTML字节完全相同。
3. 新实际browser在2096上重新完成同场景7张PNG，全部与648相应PNG逐字节相同（output/screenshot-comparison.json）。不是复制旧图充作新图：运行日志与新health/task/native身份来自2096，截图由本轮Chromium实际生成。复核者亲自看了新建议、失败保护、恢复3图，状态与原图一致。原648确认的08/10/11及完整三宽亮暗仍保留其原受验身份；不声称2096重新展示给用户或已重新取得确认。

因此可以把评论7312308483对648的**原Task/草稿/原报告/失败保护/建议与展示范围**有效确认，沿用至2096组合候选。无需重复询问截图或合并许可。不自动扩展到#166新Settings场景、真实GitHub首次ready或Mac专有链；#166已有确认有效性由其独立复核另核。

初次构建对照用了过强的完整files数组相等断言，因仅资源文件名变化而失败，导致本地ui-probe脚本尚未创建、首次启动MODULE_NOT_FOUND。两个验证设置失败均保留在output/build-compare-first-failure.txt和原output/ui-probe.log；随后按实际字节及index唯一URL变化核定并正常真实复跑。未把这类导入/设置失败当产品RED，也未篡改产品让断言变绿。

## 最终actual-main同步的引用条件

本报告仅固定2096/tree3b7af183…。#166实际squash main产生后，PM应：
1. 从原组合候选同步真实main并记录最终完整head、父图及真实main SHA。
2. git rev-parse FINAL^{tree}必须仍等于3b7af18325f8a4e5f3a467236270528ad2747e54，且git diff --exit-code 2096 FINAL --退出0、工作树clean；检查无staged/unstaged/新增生产输入。
3. 记录2096为预验、FINAL为实际PR head。树相同仅改变commit图/元数据，产品代码/包/构建输入及UI行为相同，可以引用本范围检查与648→2096截图确认映射，不要求重复全量本地或重复用户确认。
4. 实际PR head的全量Check及获授权合并后的main push Check仍分别执行；不能把2096预验SHA、#166的CI或旧648检查冒称FINAL CI。若tree不同，则本等价映射不成立，须先复核真实差异及其确认影响。

当前代码合入授权和截图确认均已有，本报告对组合技术及原确认有效性没有新增阻断。Mac/tmp、/var及真实Mac Host/同Task链继续NOT_RUN；#166真实GitHub首次登记/ready也不由本Linux合成验证补造。按当前已明确边界，平台验证/工程关闭未齐保持Open，不把用户允许开PR和代码合并写成Mac通过。

