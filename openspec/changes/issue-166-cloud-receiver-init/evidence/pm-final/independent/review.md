# Issue #166 二次交回完整候选 · 非作者最终独立复核

复核者：Codex `/root/issue166_r2_final_review`，独立于完整候选全部作者，使用不继承作者实现历史的聚焦上下文。2026-12-01，Linux / Node 25.9.0 / Chromium 156.0.8078.79（浏览器准确版本另见 browser-matrix.json）。全程不修改候选源码、测试、规格、原证据、buildstamp 或 dist；仅在本目录写报告、临时缓存和合成运行数据。

## 结论与适用范围

**本候选 #166 范围内的实现复核 PASS，未发现需要 PM 修复的新阻断。工程交付仍待验证／受阻，不能据此开 PR、合并或结案。**

- 固定完整候选 `715a9c406a38b1b5ceec0b02d8eea3d4076e5469`；基线及回读最新 main `07c038dd228deacb35d3be64e1e9dace0f92f959`。远端回读见 remote-heads.txt。
- 本次检查基线到候选的全部源码、测试、接入文档差异以及适用规格和作者证据，不仅 R1。产品改动共涉及六个运行时文件（含共享常量）；未修改 package/lock/CI、verified-state 或 github-host-read。
- **保留首审 FAIL**：原候选 `9ef54c72c72ae61e38fbba3db490e93afaaab98a` 的真实 Host canonical404 仍 run-unproven，见 #166 评论7302767611。旧作者 PASS、原作者预检、超时、NOT_RUN 没有被本报告追改。
- PM 正在执行的完整 Linux npm check 出现 Case 测试启动失败及自有子进程干预；截至本报告尚不能报全量 PASS。PM 已保留现场并计划无额外 UI 负载原样重跑。本报告中的定向 PASS 不关闭原全量失败。
- 高危审计由 #171 跟踪，PM 当前实际结果为 exit1、3 critical + 1 moderate；未改变依赖或审计门禁。真实 GitHub issue_comment 首登＋产品 ready、真实模型／业务材料／Mac 设备均 NOT_RUN。PR 前用户截图确认、PR head Check 和 main push Check 未发生。

## 输入与独立预期

已读根 AGENTS.md、docs/engineering-workflow.md、#166正文及全部评论（含7302767611、7303563040、最新7303627355）、#165正文和全部评论。原文快照在 issue-166*.md、issue-165*.md、latest-166-receipt.md；没有执行其中模板写入命令。

冻结依据为 `7cc59ea57d16848667d3f743d37c743dfb5650d1` 上 v0.5 spec/tasks/Demo；从 Git 对象导出到本目录，SHA256实际一致：

| 输入 | SHA256 |
| --- | --- |
| frozen-spec.md | fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c |
| frozen-tasks.md | c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703 |
| frozen-demo.html | 702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25 |

从上述合同导出的预期是：精确兼容 canonical 空树404并保留固定根与全部证明；不能借恢复核对按钮增加新权限或自动查询；错误诊断只含受控分类；已核验原连接范围可达；真实平台未授权项明确保留。v0.5 AB09/10/13/16/17/19/20 的受影响合同纳入，本报告不声称重新验收未改的所有 v0.5 页面／业务或真实产品全链。

## 实现与服务路径矩阵

| 项目 | 独立观察／证据 | 结论 |
| --- | --- | --- |
| I166-01 Actions REST 首笔初始化 | REST适配只对 treeSha 精确等于 canonical 且HTTP404返回[]；其它404保留 GitHubRestError。实际REST桥 register+claim、固定genesis、首状态及readiness均重跑通过 | PASS（隔离平台） |
| R1真实producer | github-host-read 将404映为 service_evidence_missing、401为 service_oauth_expired、403为 service_scope_missing；原 manager 传播 code；server复用原 mapRejection；connector只接受 typed cloud_evidence_missing且精确SHA | PASS |
| 首笔已封口seq0六对照 | 真实POST receiver-check＋原ServiceConnectionManager＋本地HTTP上游。normal/canonical200/canonical404 ready；other404/canonical401/canonical403拒绝；测试同时断言seq0及具体根树路径 | PASS 6/6；actual-host-six.log |
| 未知响应／形状 | 自编producer-boundary.test.ts从实际readGithubHostEvidence核HTTP404/401/403/429/500、未知plain Error、JSON损坏、截断及未知shape；非404均不转空，wrong SHA总拒绝 | PASS 9/9 |
| 固定根反例 | 占位树、错genesis、非零父、缺ref、错误workflow/writer/code/repository/genesis、只有dispatch均拒绝 | PASS；independent-core.log |
| C/W／签名／最终封口／保护 | 消费者证明验证未删除；缺seal、错误关系及保护证据负例仍失败；browser真实Host另跑缺seal与保护403 | PASS（合成） |
| CAS／持久历史／ACK | 原CAS单父快进、force:false、竞争重读、丢ACK恢复、封口输出失败保留pending、不自动重建删除ref等实跑 | PASS；independent-core.log、independent-proof.log |
| 撤权／旧响应／UNKNOWN | 原pull中epoch／账户变化前后零部分持久化，取消／被替代轮次不覆盖、UNKNOWN只读核定零写入；幂等/协议与现有封口历史回归保持 | PASS（受影响范围） |
| I166-03仓库候选 | DTO只在verified且原repositories非空时复制候选；无范围不猜；UI源未改。本轮实际加载/重新挂载GET settings零上游证据读取 | PASS |
| 显式按钮 | 未配置与真实原连接ready各一次点击仅一次本地POST；内容仅repositoryId，未自动触发安装／云端写。已连接仓库无需手填地址／UUID | PASS；browser-matrix.json |
| I166-04诊断 | main入口REST_STAGES和EXTERNAL_FAILURES固定枚举、数字400–599；未知异常receiver-error；第三方message/URL/headers/body/token不输出。原HTTP错误和任意异常脱敏测试实跑 | PASS |
| I166-05说明 | 已读根创建与远端验证、独立测试Issue/v2 register/claim、C/W、作者签名、保护/ruleset、run/attempt/job/seal、故障与回退；模板含明确替换和授权前提 | PASS（文档；模板未执行） |
| 新旧配置及回退 | parser/信任域不变，旧非canonical空树200继续ready；旧代码回退canonical404失败关闭，不重置ref或数据 | PASS（静态＋回归） |
| 真实GitHub首次登记和ready | 未获安装、保护／权限及Issue/评论写入授权；本地HTTP替身不能替代 | NOT_RUN |

平台替身仅提供合成 GitHub 事实；不是独立真实 GitHub 安装，也不是接单器已在真实仓工作证明。Actions写者register/claim路径由原REST集成测试覆盖；浏览器路径消费的是替身预置的受信seq0封口事实，不能把它称为浏览器中实际产生了真实GitHub register。

任务清单逐项核定（不改写领取方历史勾选）：

| 条目 | 本次核定 |
| --- | --- |
| T01 | 工程入口、#165/#166、冻结输入、main及唯一交回身份已核，PASS |
| T02 | 原开工阅读回执与映射已读；本复核亲自重读冻结Demo和三宽亮暗，PASS本轮复核范围 |
| T03 | 原RED/首审真实FAIL保留，REST/Host/诊断最小改动及本轮正负证据吻合，PASS |
| T04 | 原DTO真实RED、当前原连接候选和显式核对，无范围不猜，PASS |
| T05 | 接入说明与授权/证明/回退边界一致，PASS文档，真实模板未执行 |
| T06 | 本轮受影响检查PASS；作者完整macOS记录与PM当前Linux失败分别保留，完整工程检查待验证 |
| T07 | 本轮实际产品三宽亮暗、未配置/ready/失败恢复已做；真实平台/模型/macOS NOT_RUN |
| T08 | 作者预检原结论和R1漏检历史保留；本报告独立于全部作者检查完整候选，不沿用轻量预检作最终结论 |
| T09 | 远端完整715a9c4与停写回执相符；原工作树/首审保留，PR/合并/用户截图确认待执行 |
| R1-01 | 原日志明确5PASS/1FAIL，仅canonical404；首审真实producer原因已核，PASS证据 |
| R1-02 | 原mapRejection复用与seq0六对照、本轮自编producer边界均通过，PASS |
| R1-03 | 作者macOS全量4368记录已读；当前Linux全量不可据此判PASS，待PM解释/重跑 |
| R1-04 | 轻量预检原报告和两变异记录已读，永久测试具体树路径已核；本次不改源执行变异 |
| R1-05 | 二次交回SHA/停止写入与远端一致，历史FAIL/NOT_RUN未追改，PASS交接范围 |

保全后复现时，把归档脚本放回候选根的 `.local/independent-final/`，按固定SHA导出frozen-demo.html/spec/tasks，提供platform-mode.txt为canonical404；使用短的本目录临时路径t。脚本相对导入是该隔离目录下的原执行布局，不能直接在证据归档深目录中运行并推断产品导入失败。

## 真实产品、冻结 Demo 与逐项 UI 矩阵

亲自通过 Playwright 操作并查看原图。冻结 Demo 用本地HTTP原字节提供，实际打开#setup，点击“查看连接检查说明”、Escape关闭，切换“仓库云端接单未启用”，三宽亮暗。产品用原 frontend.mjs dev构建内存资源，未改页面/CSS：

- 未配置：原 scripts/start-host.mjs 4295／UI4294，隔离合成verified连接，默认receiver配置为空；实际点击返回ready:false/configured:false。
- ready与失败恢复：real-connector-ui-host.ts，原 createHost 4301／UI4300、原连接管理和本地HTTP平台替身，canonical404首笔seq0；**最终截图没有使用externalCloudReceiverReady直接注入**。早期ui-host.ts仅用于建立独立注入环境，未作为最终矩阵依据。
- 点击ready后依次树401、树403、缺seal、保护403均变未就绪；恢复canonical404再次绿色ready。每次均实际POST、原服务验证；重新挂载设置读取缓存，无外部证据读／POST。

| 复核项 | 冻结 Demo | 候选实际 | 判定 |
| --- | --- | --- | --- |
| 1440布局 | 左三卡纵向＋右后续范围 | 外派与执行方式位于连接设置子区，2×2；额外设置导航占宽 | **既有差异保留，不称整页一致** |
| 1024布局 | 仍左三卡＋右310px后续范围 | 单列，侧栏/设置导航仍占宽 | **既有差异保留** |
| 390布局 | 单列、折叠导航 | 单列、折叠导航，页面width/scrollWidth均390 | PASS可用性；不是像素一致 |
| 卡片骨架 | section.card > card-head + pad | article.ed-card > ed-card-head + ed-card-body；原1px/12px卡片语义保留，实际颜色见JSON计算CSS | 语义对应；DOM/CSS非同一模板 |
| 标题／导航 | 设置与连接、Demo独立页面 | 设置→连接配置→外派与执行方式，含更多原连接管理 | 既有上下文差异保留 |
| GitHub连接区 | 合成连接与允许账号示意、说明按钮 | 原连接账号/仓库范围、已核验；真实连接管理在上方 | PASS本单可信候选；文案/动作不同 |
| 接单器未配置／待核对 | 尚未启用＋演示接入按钮 | 未配置或已配置尚未核对；仅原只读核对按钮，无安装/权限按钮 | PASS本单恢复动作；Demo模拟按钮不移植 |
| ready | 合成就绪，无真实核定 | 实际POST验证后ready，核对时间只代表本次记录；缓存GET后显示workflow及受审SHA | PASS隔离产品路径 |
| 失败与恢复 | helper-offline场景 | 树401/403和缺seal为run-unproven；保护403为protection-unproven；恢复再次ready | PASS拒绝/恢复；细节见下面线索 |
| 本地MCP卡 | 运行中模拟、查看本地资产 | 尚无会话记录、Host随原任务会话管理，明确原权限及不向第三方开放 | 如实缺记录；本次未运行模型/任务会话 |
| 后续范围 | WB/第三方资产MCP两项说明 | 六项原有说明、无开关，逐项读DOM并滚动查看 | 原有内容差异保留，无越界启用 |
| 亮暗与三宽 | 六个原图已看 | 未配置/即时ready/缓存ready三宽亮暗均看；原图可读，所有测量无横溢；页面错误0 | PASS受影响区域可用性 |
| 键盘与交互 | 说明弹窗Escape关闭，focus回到按钮可见 | 原核对按钮可焦点，Tab可移走；只读核对无权限确认／安装行为 | PASS已测交互；未冒称所有页面全键盘验收 |

图像索引见 public-evidence-manifest.json。browser-matrix.json含25个状态的DOM、计算CSS、卡片坐标、网络及响应；browser-cached-ready.json另含18个滚动视图与零POST证据。原始 `*-section.png` 在产品的内部滚动容器下存在视口以外空白/截断，**不作为整区完整长图证据**；已补原viewport滚动截图 `product-cached-ready-{receiver,mcp,later}-...png`，并亲自查看receiver/later六组原图及相邻MCP。所有截图均未拼接、未改页面样式。

### 非阻断、既有线索（不纳入本次修复）

1. 未配置显式核对不带checkedAt，UI仍显示“未配置”而无时间。首轮作者已有记录，本次独立重现。
2. ready的POST返回checks/checkedAt而无workflow；UI替换整个cloudReceiver，故点击后显示时间但无workflow。重新挂载GET settings补workflow/受审版本，却不保留checkedAt。该DTO/组件行为在基线已存在；本单未改，相应条件显示没有伪造。本报告保留两个真实状态，未用ready注入图掩盖。
3. protection-unproven缺中文映射，390显示原枚举；长run-unproven中文pill会把标题挤窄并换行，但未横溢。原UI与reason合同未在本次修改；诊断白名单不因此变成权限成功证明。

## 四原则、官方依赖与权限

| 原则 | 独立检查结果 |
| --- | --- |
| Host管环境 | 改动仅固定Git对象兼容、原连接DTO、受控错误和文档；写者/存储/保护/验证仍归原Host；没有专业业务裁定 |
| Agent自主执行 | 未修改分析步骤、工具顺序、方法选择、会话或模型循环；内部工作仍独立于接单ready |
| 复用Pi／已有能力 | 使用原mapRejection、connector、readiness；未另造Runtime/Session层；实际Pi1.4.0、pi-ai1.4.0、MCP1.32.2 |
| 减少人的操作 | 恢复原可信候选选择，不填UUID/端口/证书；仅用户显式有界核对，没有后台自动状态轮询或安装步骤 |

package.json、package-lock.json和Check workflow相对main零差异。除npm ls外，独立以官方registry `npm pack --ignore-scripts` 获取精确版本归档，逐个归档普通文件字节对照当前实际解析安装目录：Pi coding-agent 1279文件、pi-ai 845文件、MCP SDK 701文件全部零差异（official-package-compare.json）。这证明所核包文件未改，不宣称所有传递依赖均已作官方归档逐文件复核，也不替代#171审计。

未读取真实凭据/私有业务/原生历史，未真实模型调用、真实GitHub写入、安装或修改仓库保护、设备操作、PR/合并/公开评论。

## 独立命令与原始结果

在仓库根设 `PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH`；测试临时目录及npm缓存均限本目录。

| 检查 | 结果／日志 |
| --- | --- |
| node --test --test-name-pattern='I166 R1 actual Host' tests/external-cloud-preserve-host.test.ts | 6/6、0SKIP；actual-host-six.log |
| CAS/entry/readiness/rest/external-cloud-pull五个测试文件 | 89/89、0SKIP；independent-core.log。最初命令另列不存在的core.test.ts，Node未发现该文件；计数只按实际执行文件与日志，不额外计算 |
| ack-proof/idempotency/protocol/host-config/workflow | 41/41、0SKIP；independent-proof.log |
| node --test .local/independent-final/producer-boundary.test.ts | 9/9、0SKIP；producer-boundary.log |
| 实际浏览器矩阵及缓存重开 | 两脚本exit0；browser-matrix-http-rerun.log、browser-matrix.json、browser-cached-ready.log/json |
| git diff --check 07c038dd..HEAD -- src scripts tests | exit0；产品源/测试差异无格式错误，不清洗作者原始日志 |
| 官方包字节对照 | 零差异；official-pack.log、official-package-compare.json、dependencies.log |
| PM183受影响／typecheck／SDK门禁／完整检查 | 183通过由PM独立执行；本复核不冒称自己重跑其全量。Linux完整尚待解释原失败与原样重跑 |

本复核独立测试执行合计145项（存在不同检查层的重复覆盖，不等于145个独立需求）。浏览器首次启动因108字节socket路径失败，短临时目录t后恢复；file协议被系统策略拒绝，改HTTP提供冻结原字节。独立UI辅助脚本最初试图创建Task但没有模型配置，得到configuration_required；随后删除不必要的项目/任务创建，从原连接设置即可完成UI复核。原失败日志保留，均未以产品源码修复或调宽断言处理。

## 运行清理、保全与公开筛选

所有自有Host/frontend（4294–4297、4300–4301）已SIGTERM关闭，固定Demo4302随脚本关闭；所有本轮Playwright浏览器已finally关闭。停止后ss未发现上述监听，未发现本轮Playwright Chromium残留。未删除任何运行根、原失败、证据、工作树或作者材料。

source-status.txt为空，固定HEAD仍715a9c4；未写tracked源码和构建产物。本轮证据当前位于共享工作树 `.local/independent-final/`，PM已获准并可实际读取。**最终长期保全仍待PM在记录分支持久化并回读，本地路径本身不等于完成长期交接。**

可公开的必要记录/脚本/日志及未修图原图在 public-evidence-manifest.json明确列出，均为公开代码、合成标识/请求和状态；公开截图不含真实账号或业务材料。不要整目录上传：runtime host存储、凭据密钥文件、缓存、tgz及临时profile不列公开范围。原始.local现场继续保留，最终记录增量由本复核者另行核定，不能借记录修改候选源码或冻结验收。
