# #166 Linux 完整检查首次失败分类与原样重跑核定

2026-12-01 · 非作者独立复核者 `/root/issue166_r2_final_review`。本文件只补充已固定review.md，不修改该报告、public-evidence-manifest.json、源码、测试、超时值、门禁或原日志。

**已证：首次完整检查失败在测试 Host 启动等待阶段，尚未进入该 Case 测试的业务创建／上传／Agent发送。未证：为何该次启动未在10秒内发出host-ready。完整检查仍为未通过，原样重跑当前仅具备有效执行条件，结果待验证。**

## 首次失败与实际阶段

直接读取 `.local/pm-final/full-check.log`、full-check-exit.json、full-check-intervention.json及相关源码，而非仅采用PM摘要：

| 事实 | 证据／结论 |
| --- | --- |
| 固定候选与环境 | 715a9c406a38b1b5ceec0b02d8eea3d4076e5469；Node25.9.0；源码工作树clean |
| 原命令 | npm run check → check:agent-sessions → node --test tests/*.test.ts → build；SDK门禁PASS |
| 原测试末尾 | 4368 tests／4168 pass／1 fail／199 skipped，cancelled0；1572239ms，npm check exit1 |
| 唯一显示失败 | tests/case-relations-runtime-host.test.ts:67，SM04/SM07 real Host artifact sources…，duration10267.451718ms |
| 实际异常 | `Error: Test Host startup timed out.`，栈为 tests/fixtures/host-process.ts:24:68 的定时器；不是业务断言、分页文本不符，也不是send内20秒等待错误 |
| 超时实现 | host-process.ts启动子进程，等待stdout的JSON `kind:'host-ready'`；固定10_000ms到时发送SIGTERM并reject；超时错误不包含已收集的stdout/stderr |
| 失败fixture现场 | aac4a8d8-f725-410d-89d0-af7f379b9aea目录仍存在，独立rglob结果为空，符合Host尚未完成初始化、还未创建project/task/file的阶段 |
| 测试执行顺序 | fixture先mkdir、startToolProvider，再await startTestHost；成功后才注册t.after，并随后配置模型、创建project/task/Case。业务test先await fixture才开始创建证据Case及上传 |
| 挂起与干预 | PM在07:13:17.910790Z对自有测试文件子进程68603发SIGTERM使原runner继续；intervention明确本次run不能计PASS；最后仍如实exit1 |
| 构建 | 因npm check串联`&&`且测试exit1，该首次运行未执行其build阶段；不能以其他单独build/作者旧build补写本次完整通过 |

从源码可以确认一个清理缺口：若startTestHost启动reject，fixture还未注册清理provider的t.after，之前已启动的合成Provider没有进入该清理回调。它足以解释为什么该失败会留下活动监听并使测试文件进程挂住这一机制；但本次没有进程句柄／Provider端口的完整原始快照，**不把“该Provider就是唯一挂起句柄”写成已证事实**。干预记录和原失败全部保留，不将人工收尾后的收集结果当作自然完整PASS。

## 根因边界

可将失败准确分类为“测试Host启动就绪超时”，不能直接判定为“Case业务失败”，也不能直接判定为“CPU压力已确认为根因”或“单纯flaky已解除”。当时存在其它检查/浏览器活动是背景信息；没有当次子Host启动CPU/IO时序和完整stdout/stderr，触发延迟的根因保持UNKNOWN。

本次#166差异未修改Case模块、该测试、Host夹具或10秒门槛。server改动在既有readiness请求处理／settings DTO，mapRejection的模块原已因unwrapToolResult被server导入；新常量是纯值，Actions入口不属于该测试Host的执行入口。本次没有看到直接指向#166修改的启动失败证据，但差异未触达业务不等于已证明所有启动问题均不存在。

此前单项重跑1/1通过和本单实现范围PASS均只证明各自检查，**不能据此关闭首次完整失败或宣称全量门禁已解除**。不以调宽timeout、跳过／改断言、降低并发或换依赖来制造新GREEN。

## 当前完整重跑的有效性

独立检查repeat-shell.pid对应进程104497的实际命令、其测试runner104593、日志开头、候选工作树和固定门禁：

- 实际执行的是原样 `npm run check`，不是定向、test-name-pattern或剔除文件的子集。npm输出仍按同一`check:agent-sessions && test && build`顺序，实际runner为`node --test`加原tests/*.test.ts展开清单。
- runner实际exe为 `/workspace/scratch/visual-ci-toolchain/bin/node`，cwd为本候选工作树；固定HEAD715a9c4。该夹具、Case测试、package/lock及CI相对715无差异，git status为空。
- runner的NODE_OPTIONS为空，未见跳过断言或选择性测试参数；Host仍由原runtimeEnvironment设置隔离/离线及原启动参数，10秒定时器未改。
- 本复核者的4294–4297、4300–4302服务均已关闭，检查时无相应监听；不再启动浏览器或额外产品服务。这样移除了可控的额外UI负载，属于有记录的运行条件变化，**并未证明它就是原失败原因**。
- 全量重跑原输出在 `.local/pm-final/full-check-repeat.log`，截至本次核定仍运行；full-check-repeat-exit.json尚未生成。当前只能判“重跑方案有效、结果待验证”，不能预先记PASS。

结束后应核实际exit、测试总数/FAIL/CANCEL/SKIP、原SM04条目及其全部断言、build是否真正执行和实际候选身份；任何新失败分别解释。即使后续原命令全量PASS，也必须并列保留首次启动超时和人工干预，不追改为首次PASS。#171审计、真实平台、用户截图确认及PR/CI门禁仍单列。

## 原始证据身份与保全

| 文件（.local/pm-final/） | SHA256 |
| --- | --- |
| full-check.log | 3f06a6386040a839970a91551bb185126c0f19d75df8f98adb61a4764a9cecf2 |
| full-check-exit.json | 55631c9100824cc5218957921e3bbb79135eb4f950e14a291158d8cd72847e29 |
| full-check-intervention.json | e6b0ab4df3fba3274d6d47f577574ff51e3bd09704782dc63e6191eb1b5cf3fb |

已核review.md仍匹配原manifest记录哈希，public-evidence-manifest.json本次只读，SHA256为c74c1fe8a564c5efba3f586b8afebee8f91d819b07a72541cc0fd7186ec92231。本补充报告未加入该已冻结清单；后续持久化应单列其新增身份，并在PM最终记录增量复核中处理。
