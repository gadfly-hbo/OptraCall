# Issue #155 · 任务市场一期 PM 二次复核

**结论：不通过；复核完成后暂停，未接手修正。** 本记录只评价固定候选，不构成返工派单、产品验收或交付放行。

用户本次明确要求：“Issue #155 领取agent修正返回，请二次复核，复核完成后停住，如有问题，也不要马上接手修正。”本轮依此覆盖通常的二审后 PM 自动接修安排：不接管实施、不安排第三次领取、不改产品源码、不创建 PR、不合并、不关闭 Issue，不操作真实账号、设备或部署。只固化复核证据并同步同一 Issue。

## 固定身份与证据

| 对象 | 固定身份 |
| --- | --- |
| 修正后候选 | `2f6907bd0becb7d72ad52187259f051c2e1875a3`，`work/qoder/issue-155-agent-brain-external-collaboration` |
| 本轮最新 origin/main | `418a8f8a2d6c627cd1984a4e87924b1349228bb2`；候选包含该 main；发布复核前重读远端未变 |
| 首轮候选 | `be15a589b8e099d3073bca3ae88094b22ceed135`，原候选及首审 FAIL 保留 |
| 用户确认的 spec、任务清单、Demo | `2f6013fd759ebac5b37999c82817e3461a245107`；三个文件摘要与 Issue 登记一致，字节未变 |
| 规则 | 候选/最新 main 的 AGENTS 与工程规范 v1.18；Interface v3；官方 Pi 1.4.0、MCP 1.32.2 |
| 实跑环境 | 云端 Linux、Node 25.9.0、真实 Chromium；隔离合成数据、loopback 供应商，无真实账户/业务网络 |

领取方修正回执：[7253079400](https://github.com/gadfly-hbo/OptraCall/issues/155#issuecomment-7253079400)。首审：[PM 首审回执](https://github.com/gadfly-hbo/OptraCall/issues/155#issuecomment-7250472913)、[固定首审报告](https://github.com/gadfly-hbo/OptraCall/blob/699d8502f59a09741d28b33c2f6222005c0f488d/openspec/changes/agent-brain-external-collaboration/pm-review-1.md)。

本轮非作者复核：

- [运行时独立报告](evidence/pm-review-2/runtime/report.md)、[逐项矩阵](evidence/pm-review-2/runtime/matrix.md)、[真实链路结果](evidence/pm-review-2/runtime/independent-chain.json)。复核者先从冻结三件建立预期，再查候选；实际 Host/官方 Pi、TLS/OAuth/标准 MCP、原企业资料 Store 和分片交付均有隔离实跑。
- [UI 独立报告及逐项矩阵](evidence/pm-review-2/ui/report.md)、[输入/构建身份](evidence/pm-review-2/ui/input-manifest.json)、[实际交互结果](evidence/pm-review-2/ui/product-checks.json)。本轮先完整读取冻结三件并真实浏览冻结 15 页、三宽亮暗/DOM/CSS，再检查候选；原图与 DOM 随证据保留。PM 已实际查看主要产品截图。
- [PM 验证身份](evidence/pm-review-2/pm/identity.json)、[权限回归日志](evidence/pm-review-2/pm/permission-regression.log)、[附加收据/接受状态反例](evidence/pm-review-2/pm/receipt-consistency.json)。运行时复核者另对权限回归源码、断言及 PM 反例作只读交叉核对，未冒称其本人重跑。

独立权限子复核未完成，工具返回错误；没有据此给权限面独立总 PASS。权限 11 项实际执行归属为 PM，独立运行时审查的范围单列。未通过的独立门禁不由作者自测替代。

## 首审中已修复或部分修复的内容

| 原问题 | 二审取得的证据 | 本轮结论 |
| --- | --- | --- |
| R01 无原 Agent/生产接缝 | 四个真实 Pi 工具、授权后同原 native kickoff、原 connector 唯一发 Issue、标准 MCP 原企业资料读取、真实 commit 自动记 InboxEvent 并实时通知、原 native 续接/review/补充/原工具保存/settled | **多项接缝已修**；仅构造器注入路径成立，正式入口及正文读取仍未闭，见下表 |
| R03 跨任务取消 | 真 Host 的 B Task 取消 A work 得 404，A 仍 authorized；永久回归也通过 | **原反例关闭** |
| S01/S02 过期 lease/保存后重核 | 过期交付转 late，异步保存跨 lease 后原子重核并回滚；正控保留 | **对应原反例通过** |
| S03 跨工作/主体收据泄漏 | 不同 work/principal 的同键拒绝，合法自身键正控 | **原跨工作泄漏关闭**；同 work 内容/修订一致性仍失败 |
| S04 accepted 后再领取 | accepted 修订不可新领取，新修订正控可领 | **原“新领取”反例关闭**；旧 active claim 新读取资格仍未终止 |
| S05 UNKNOWN/额度、S06 过期新发布 | 未核出站阻再派、取消历史仍占额；过期授权新出站拒绝且零调用，终态可回看 | **对应原反例通过** |
| R02 资产候选及 WorkBuddy 选择 | 原 Store 两项实际候选可缩小到一项，POST 精确 ref；合成工程回执下 WB 选择/模式快照改变 | **这两个固定空值/no-op 缺口已修**；准确授权合同仍失败；不是实号联调 |
| U01 焦点及背景 | 三宽亮暗 6 组初始焦点、Tab 圈定、背景 inert、Escape 回原触发均实跑 | **本轮覆盖通过** |
| U02 骨架 | 180px 侧栏、310px 右栏、Task 标题/来源/四页签、折叠任务流程、原草稿保存 | **基础骨架已修**；仍有布局/主题差异 |

独立合成链实际保存 **680,030 字节、2 个分片**，物理回读 hash 相同；同一原 native 自动续接，外部事实正确标为非用户原话，需补充产生同 work 新修订、同一 Issue 追加评论，并由原工具保存 Task 报告。上述真实进展单列保留，不沿用首审“没有任何接线”的旧结论。

## 尚未通过的项

以下 P1/P2 是复核优先级，不代表已接修或分派。

| 编号 | 优先级、问题与影响 | 直接证据/定位 |
| --- | --- | --- |
| R2-01 | **P1：正式启动配置及收件工程未闭。** 正常 `start-host → host-entry → runHost` 不加载 `externalMcp/externalInbox/externalPublicationProbe`，设置报告入口未挂载且 `/mcp` 为 404；目前须写定制启动代码给 createHost 注入。收件 read transport 未接原 connector，订阅发布后未补准确 Issue，游标只在内存，换号/失权停止未接。 | 运行时 R2-RT1、UI 第 2 项；`src/host/main.ts:21–22,48`，`server.ts:2238,2290,2403,4169`。构造器实跑正向与正式启动失败分开，不能归为 E08 公网未部署。 |
| R2-02 | **P1：原任务 Agent 不能沿给定契约读取交付正文。** delivery-read 仅返回元数据，提供的 `d/<commit>/<file>` 引用相对 Host 私有目录；原 Agent 的 read 在项目 `020_clean` 下得 ENOENT。保全成功，但正文 sentinel 没进入实际 Provider 输入，未完成专业核验/接受。 | 运行时 R2-RT2；`external-agent-port.ts:161–184`、`external-resume.ts:131`，真实链 `deliveryToolEvidence` 和随附 native。原 Agent 如实请求补充，没有假装接受。 |
| R2-03 | **P1：一次授权未准确固化工作范围。** UI 的 scope/summary 仍为整 Task 名称，forbidden 为空，allowedExecutors 为固定标签；用户输入的收窄片段/禁做事项没有成为对应授权合同，真实可信 principal 集合未接入。 | UI 第 1 项；`App.tsx:1347`，`ExternalDispatchDrawer.tsx:125–138`；[实际 POST](evidence/pm-review-2/ui/positive-controls-network.json)、[实际授权图](evidence/pm-review-2/ui/screens/product-native-assets-authorize.png)。 |
| R2-04 | **P1：交付幂等内容/修订不一致。** 同 work、同 key/manifest 改 facts 仍回旧成功收据；释放旧 claim、构造合法新修订/新 claim 后复用 key，仍返回 revision 1 的 delivery/claim/facts。原跨工作泄漏虽已修，完整内容身份仍不通过。 | [PM 脚本/结果](evidence/pm-review-2/pm/receipt-consistency.ts)、[独立保留的首次复现](evidence/pm-review-2/pm/receipt-consistency-v1.json)；`external-work-store.ts:819–827`。此为原 Store API/白盒合成状态反例，revision 通过隔离 mutate 设置，**不是**完整 HTTP 修订端到端复现。 |
| R2-05 | **P1：accepted 后旧领取的资产新读资格仍有效。** 实际记录 accepted review 后，旧 active claim 还能新 authorize 并 recheck；与工作结束即终止授权的冻结合同不符。新 claim 禁止重领不能覆盖旧 claim。 | [PM 资格反例](evidence/pm-review-2/pm/receipt-consistency.json)的 acceptedReadAuthorization；运行时 S04 交叉核源。仅调用资格层，qualify 为合成正控，没有读取真实资产正文，也未宣称完整 MCP 读出。 |
| R2-06 | **P1：直接覆写官方 MCP 实例方法。** bootstrap 给实际 McpServer 的 registerTool 重新赋值，违反冻结 spec §12 及当前工程规范的官方运行时对象约束。官方包文件未变和功能可跑不能代替该约束。 | 运行时 R2-RT3；`src/host/external-mcp/bootstrap.ts:76–87,97`。 |
| R2-07 | **P1：可选 WB 的产品触发工程未接。** triggerWorkBuddy 没有 Host/Agent 生产调用者，Host transport 仍统一 unconfigured；模式可选和默认禁用已修，仍不是已交付的可选触发链。 | 运行时 R2-RT1/E05；`external-dispatch.ts:363–371`、`server.ts:2280–2288`。E08 真实联合验证另外 NOT_RUN，仍保持默认禁用。 |
| R2-08 | **P2：常规操作和失败呈现未闭。** 已绑定企业仍需手填内部 UUID；资产候选 GET 失败被静默当成无资产，没有定位/重读提示。 | UI 第 3、4 项；[失败结果](evidence/pm-review-2/ui/candidate-failure.json)、[失败截图](evidence/pm-review-2/ui/screens/product-candidate-read-failure.png)。正常两候选正控与关闭重开恢复均保留。 |
| R2-09 | **P2：冻结视觉仍有差异。** 标题/归属/页签与下方工作区边界不齐，默认文件栏挤压主区，侧栏品牌断行、暗色主题仍有差异。 | UI 第 5 项；[实际 1440](evidence/pm-review-2/ui/screens/product-1440-task-files-closed.png)与[冻结 1440](evidence/pm-review-2/ui/screens/baseline-1440-light-task.png)，其余三宽亮暗原图与 rect 在 UI 证据中。 |

## 检查结果及限制

| 检查 | 本轮实际结果 |
| --- | --- |
| Node 25.9.0，按原锁 `npm ci --ignore-scripts` | 完成；未改锁文件/官方包源码。初始缺依赖错误单列为环境错误，未作为产品 FAIL |
| `node --test tests/external-security-rework.test.ts` | **11/11 PASS**；覆盖对应首审反例，不能扩为全部权限生命周期 PASS |
| `npm run build` | **PASS**；真实 stamp 为 `2f6907b` |
| `npm run check` | **未完成，不通过全量门禁**。出现 restricted-profile 项 `sdk_operation_failed` / `unsupported_protection`，单项重跑同样失败；复核问题已确认后中止尚未结束的全库 runner。没有改测试取绿，没有宣称全量 Check 通过 |
| restricted-profile 失败性质 | Linux 保护能力/适用路径阻塞；**没有据此证明受限 profile 实际拿到外派工具**。该完整负例本地未验证通过，作者 Mac PASS 另属作者证据 |
| 独立运行时/独立 UI | 均 **FAIL**；局部正例、明确反例与 NOT_RUN 分列 |
| 其他未完整独立覆盖 | busy/idle、暂停待交付、停止/重启/目标和配置变化、全部资产 authority/OAuth 负例、真实 Case 全链、完整兼容回退；不以作者测试或原型状态冒充本轮 PASS |
| E08、PR/CI/合并/运行采用 | 本轮均未执行；没有真实账户、公网服务、设备或专业产品验收 |

复现脚本遇到的 fixture/定位错误及早期加载态截图均原样保留，报告注明纠正点，没有把它们当成产品缺陷。脚本 exit 0 表示其预期正/反例断言成立，**不等于产品验收 PASS**。UI 单项联调回执明确为合成工程正控，不构成真实 WorkBuddy 就绪。

## 记录范围与停止状态

本分支仅新增本报告及 `evidence/pm-review-2/` 的审核报告、日志、脚本、原图/DOM、合成 native/交付字节与校验清单。没有更改产品源码、tests、官方依赖、构建/CI 配置、运行配置、已确认 spec/tasks/Demo，也没有把此记录分支冒充受验产品候选。临时脚本仅作证据，不接入产品。生成的私钥、认证库、实际运行配置及构建目录不发布。

证据清单：[manifest.json](evidence/pm-review-2/manifest.json)；文件含原临时绝对路径作为运行身份，不承诺该临时目录永久存在，持久副本按此目录相对路径及 manifest 查验。冻结原文副本中的旧目录/名称是历史证据，不改写；本轮名称统一为“任务市场一期”。

**状态：PM 二审不通过，Issue 保持打开并暂停等待用户后续安排。已停止复核后的实施推进，未接修、未要求第三次领取/返工、未开 PR、未合并、未关闭 Issue。**
