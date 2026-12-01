# #166 整合 main 后的非作者独立复核

2026-12-01 · Codex `/root/issue166_r2_final_review`。固定完整候选：`a9a0e97c50e39e65ca583c9899183f6b99e3a16b`；父提交为原终审记录候选 `1f7a763efd083a3d9376f3c563f4083275fa3e76` 和 #171 squash main `418e9f4e2a1451172d3b575dec84a13aeea437ba`。

**整合增量复核 PASS：未发现新增产品实现／兼容阻断；旧实际截图与用户确认可沿用其原范围。可以推进 PR172 新实际 head 全量CI；须等该CI通过后才满足本轮代码合入的剩余技术条件。真实GitHub首次登记＋产品ready仍 NOT_RUN，工程验收／关单尚不满足。**

本复核只读原候选、官方包和固定证据；所有副本、运行数据、缓存、归档包及报告写入 `/workspace/issue166-resume-independent/`。未改源码、测试、官方包、白名单、门禁或既有记录，未做GitHub写入／评论／PR／合并／真实模型或设备操作。本轮没有新浏览器运行，不把旧图冒充新候选重新截图。

## 基准、精确差异和完整性

重新读取根AGENTS、工程规范（含官方组件、独立复核、截图变更有效性、Git/CI和工程关闭条件）、#166最新正文及全部评论、#171规格/结果和最新结案回执，及原#166 spec/tasks、冻结v0.5三件、原完整独立报告与最终记录增量核定。最新工单快照原文保存在 github-166*.md / github-171*.md。

从1f7到a9恰有42个路径变化。独立取得两份binary diff：

- `07c038dd228deacb35d3be64e1e9dace0f92f959..418e9f4e2a1451172d3b575dec84a13aeea437ba`
- `1f7a763efd083a3d9376f3c563f4083275fa3e76..a9a0e97c50e39e65ca583c9899183f6b99e3a16b`

两份字节完全相同，SHA256为 `0cedc5386ceec2e80c00c8ef21f2fcdb86df5fabc2ac1058dac2e1bf3c983850`，没有额外手工解冲突。42路径清单在integration-facts.json，完整patch在integration.patch。

实际生产输入只变更根package.json的cross-spawn精确7.1.0 override，以及lock同一node_modules/cross-spawn实例的version/resolved/integrity三字段；原undici覆盖保持。没有src、extensions、scripts、.github、tsconfig、index.html或UI资源变化。其它为新增公共spawn/stdio回归、Pi stdio测试、既有RCR03测试同步修正和#171证据文档。Pi/Pi-AI/Pi-MCP均1.4.0、MCP SDK1.32.2保持。

冻结三件与 `7cc59ea57d16848667d3f743d37c743dfb5650d1` 原字节一致，SHA256仍为spec `fe868a7f…e88e7c`、tasks `c9b43e4b…b44703`、Demo `702fcc05…9c25`（完整摘要在integration-facts.json）。#166旧spec/tasks/Demo和所有原终审文件相对1f7无变化。旧manifest的25记录/27图逐项验摘要无差异，原FAIL/UNKNOWN/干预未被改写；prior-review-identity.json列旧报告原字节身份。

## 依赖来源、实际解析与影响映射

等待PM fresh npm ci完成后才复制实际安装到独立副本；没有与PM共享安装写入。副本由固定a9 git archive生成，全部6816个tracked文件逐个按Git blob校验，差异0（copy-verification.json）。测试运行和输出均在独立根，不写原工作树。

实际npm ls显示Pi coding-agent、Pi-MCP和MCP SDK三条链均使用根cross-spawn7.1.0；递归扫描安装目录仅一个cross-spawn实例。Pi官方manifest仍声明原精确7.0.6，根override负责解析替换；这不是修改Pi包或悄改其声明。锁未发生其它依赖漂移。

从官方registry获取cross-spawn7.1.0、Pi-MCP1.4.0归档，另外复用此前已获取的官方Pi/Pi-AI/MCP精确归档；所有归档SHA512再次与当前lock核对。独立逐文件对比当前安装：

| 官方包 | 版本 | 核对文件数 | 差异／额外文件 |
| --- | --- | --- | --- |
| cross-spawn | 7.1.0 | 9 | 0／0 |
| Pi-MCP | 1.4.0 | 76 | 0／0 |
| Pi coding-agent | 1.4.0 | 1279 | 0／0 |
| Pi-AI | 1.4.0 | 845 | 0／0 |
| MCP SDK | 1.32.2 | 701 | 0／0 |

official-bytes.json保留实际路径、版本、lock完整性和全部结果。未将此五包检查扩大为全部传递依赖逐文件验包。

另独立取得7.0.6官方归档，与原lock完整性吻合，再比较7.1.0（official-cross-spawn.diff）：执行变化集中Windows cmd/batch识别与转义，以及readShebang的finally关闭fd；公开入口index.js无变化，parseNonShell在非Windows直接返回parsed，不进入Windows shebang/转义分支。Linux不能证明真实Windows运行兼容，因此仍保留Windows/Node25、Mac与真实业务NOT_RUN。

| 接缝 | 实际影响与本轮证据 | 判定 |
| --- | --- | --- |
| #166 REST/原Host核对 | HTTP读取与原错误映射源码完全不变；副本重跑原Host seq0六对照、REST初始化/未知404/401/403、保护/封口/撤权/CAS/丢ACK等 | PASS |
| GitHub连接／本地MCP进程消费 | 原GitHub只读HTTP链不新增spawn；共享依赖的stdio消费以公共MCP及实际Pi原stdio工具调用、字面argv/错误/取消/回收验证 | PASS于已测Linux |
| RCR03同步测试 | 第二笔真实preparing拒绝写入唯一合成文件后才释放首笔，次数及精确错误断言保留，产品guard不变；本轮定向实跑 | PASS |
| SDK边界/类型 | 原扫描根、白名单和编译范围未改，本轮实际运行边界/类型检查 | PASS |
| UI/展示资源 | 生产源码和资源无增量，内存生产bundle无cross-spawn输入，JS/CSS/favicon逐字等于715构建清单 | PASS旧图/确认适用性 |

官方Pi1.4.0 CLI/rpc-entry bundle仍内嵌旧cross-spawn；override不重写官方bundle。原产品由Node worker和公开SDK入口使用独立npm解析，Agent授权shell仍可能运行CLI/外部命令。保留#171此限制，不称所有CLI/内嵌代码或shell已修，不改包也不限制正常Agent工具选择。

## 独立实跑与当前CI

Node25.9.0，原锁安装的官方包；没有真实模型/真实GitHub/私有业务数据。

| 本轮命令／范围 | 结果 | 证据 |
| --- | --- | --- |
| 原receiver全部直接测试＋external-cloud-preserve-host/pull/pull-host/settings UI/dispatch UI＋公共cross-spawn测试 | 188/188，0FAIL、0SKIP；含原Host首笔seq0六对照 | receiver-spawn.log/.exit |
| 原sdk-network-compat中D171实际Pi stdio | 1/1，原配置启动、工具结果、原JSONL和子进程回收通过 | pi-stdio.log/.exit、pi-stdio/ |
| 原subagent-runtime的RCR03 simultaneous preparations | 1/1，精确preparing和单次review断言通过 | race.log/.exit及副本.local |
| npm run check:agent-sessions | exit0 | boundary.log/.exit |
| npm run typecheck | exit0 | typecheck.log/.exit |
| npm audit --audit-level=high --json | exit0，high0/critical0，moderate2保留 | audit.json/.exit |

不同层合计190项测试，不重复宣称190个独立需求。本轮未另跑约25分钟完整suite；共享依赖所需完整适用检查由PR172当前实际head全量Check执行，局部PASS不替代它。

已通过GitHub读取PR172实际base为418e9f4、head为a9、Open/unmerged。对应新Check **46651983504**读取时in_progress，无success结论（pr172-ci-snapshot.json）。因此当前不能报告新head完整CI通过，也不能以#171已合入main的两轮成功CI替代#166当前head的CI。

#171最新工程结案回执7308870296列明PR173 head a05b6b7与squash main418e9f4两轮full CI成功、audit high/critical0；本轮重新在实际整合安装上audit exit0，确认原高危阻塞已不适用于a9。旧#166记录的audit FAIL原字节保留为历史，不追改为当时通过。

## 原UI与用户截图确认有效性

亲自读取#166评论7305356144：用户在展示1f7候选的未配置1440亮、缓存ready1440亮、权限失败390暗后明确“确认，可以开PR”，并已告知桌面2×2及窄屏长原因挤压标题差异；原三宽亮暗与完整状态矩阵属于715产品源码，1f7仅记录增量。

本轮不是仅因“后端／依赖更新”便自动沿用。已分别核：

1. #166 UI组件、CSS、路由、Host settings DTO、receiver-check及失败原因映射、冻结三件与合成输入均逐字未变；旧图/矩阵摘要未变。
2. 用与原frontend脚本相同选项进行**只写内存**生产bundle，metafile没有cross-spawn输入。JS `70f750004a72cf5de088c4dbea326a467a9970516250aa903af8d79f7b2e3f15`、CSS `f5ea77ab1e2ae4104a905638ee1863e5c61ac40f2a859d653ee9f3550e2874a8`、favicon `95a5a1b4a7f74b683e11655f73fece2a7920dfb0615859cad802513f9acf69c5`与715 tested-build清单逐字一致；未写dist/stamp。
3. 原Host正负核对、设置可信候选与零自动POST回归，以及可能受spawn影响的原Pi/MCP接缝本轮通过；没有新UI状态或显示输入变化。

依工程规范“变更后重核有效性”第5款的“无影响须留下核对依据”，可沿用715→1f7的实际截图及7305356144用户确认到a9的原范围，**无需为本次整合重新展示或请求重复截图确认**。这不表示a9已重新截图／部署，不消除既有Demo左三卡右后续范围与产品1440 2×2、1024/390单列等差异，也不把UI确认当真实GitHub首次联调。

## 合并代码、真实平台验收与关单的准确边界

本轮用户要求恢复#166/#169合并，由PM记录为有效代码合并授权；它不是成功运行证据，也不自动授予真实安装/权限/业务写入。

依据分别是：

- 工程规范第5节Git及第6节集成与交付：整合最新main、重验受影响路径、有效独立复核及UI确认、**实际交付head CI通过且获授权后squash合并**。本报告核定整合/兼容/UI复用，当前新head CI仍待成功，故此时不能执行合并。
- Issue166“验收”第4项仍明确：在获授权真实GitHub测试仓完成真实issue_comment登记并经产品核对ready；缺真实安装／写权限时明确阻塞，不能用mock冒充。#166 spec I166-06及§6也规定未授权时NOT_RUN。这没有被#171修复或此次合并指令删去。
- 工程规范“工程关闭条件”明确：**“必需验证、复核或适用用户确认失败、缺失、待完成时保持 Open。”** 因而不能在没有上述真实平台回执时把该验收勾PASS、工程关单或关闭关联反馈。

未发现规范把“未授权且准确保留NOT_RUN的真实平台首次联调”另列为禁止提前合入已验证修复代码的绝对门禁；代码合入与最终工程结案/平台验收须区分。按本轮有效授权，**新actual-head全量CI通过后，本复核对代码合入没有新增技术阻断；Issue166仍应Open，真实平台验收继续待完成**。这不是豁免验收要求，不代用户接受未经测试的真实联调。

PM已询问是否存在真实平台回执／测试环境；“不确定，应该已经有了”不能证明真实register或产品ready。当前材料只有原两次失败运行的保留事实，没有已核定的后续成功回执；本报告保持NOT_RUN，不自行推断豁免。若之后获实际成功证据，须按固定受审版本、真实run/attempt/保护/封口与产品核对结果验证后才能更新结论。

PR172正文读取时仍列旧head及“#171仍阻塞”的历史状态。PM应在恢复回执／PR正文注明当前a9、审计已解除、新head CI及仍Open的真实平台余项，避免把已消失的审计阻塞与未完成验收混淆；不改原历史失败记录。main push CI须在实际合并后另行核验，未发生不预报通过。

## 收尾与证据

原源工作树HEAD仍a9、clean；本轮不启动UI/长期Host或真实服务，定向测试自己的子进程均已按原fixture关闭，检查时无本独立根残留运行进程。原工作树、旧FAIL/UNKNOWN/数据及本独立根均未清理。

关键证据索引：integration-facts.json / integration.patch、copy-verification.json、prior-review-identity.json、resolution.log / cross-spawn-instances.json、official-bytes.json / official-cross-spawn.diff、receiver-spawn.log / pi-stdio.log / race.log及exit、boundary/typecheck/audit、ui-bundle-impact.json / ui-metafile.json、GitHub工单与PR/CI快照。报告与原输出保留在本独立根，后续由PM按实际访问和持久化结果归档；本地路径不自行等同远端永久保全。
