# Issue #171 首轮CI失败续修后的完整候选独立终审

**PASS：候选可继续 PR 验证；禁止在新 head 全量 CI 未通过时合并，不宣称工程完成。**

候选 `a05b6b753889266117a970d47ad4544d7123bdd0`；原基线 `07c038dd228deacb35d3be64e1e9dace0f92f959`；前受审候选 `f504a50030abb38247345e0442e9c85754b20887`。复核者：非作者 Codex `/root/issue171_final_review`，2026-12-01。本报告重新核定完整最终候选，保留[前次完整报告](../REVIEW.md)及其[永久回执](https://github.com/gadfly-hbo/OptraCall/issues/171#issuecomment-7306656477)，不把旧 PASS 用作新增测试修改的结论。

## 基准、范围与完整性

沿前次已读且未变的根 AGENTS、工程规范及 agent-session-integration.md执行。本轮先读最终 spec/tasks，导出新增 D171-06：原FAIL必须保全；须证明第二笔真实 preparing 拒绝发生在第一笔gate释放前；一次准备、一次review及精确错误断言保持；迟到旧FAIL/新PASS、去保护变异FAIL；不改产品逻辑/SDK/权限/审计/CI。再独立审全部增量、完整候选清单和所有固定证据。

从 f504a50 到 a05b6b7，共21个文件变化：现有 `tests/subagent-runtime.test.ts` 16 additions/5 deletions；spec/tasks/result与manifest，以及16份新压缩证据。`git diff --exit-code f504a50 a05b6b7 -- src scripts package.json package-lock.json .github AGENTS.md docs`退出0：生产源码、配置、包、CI、工程规则无变化。相对原main完整候选共42个文件，逐文件SHA256清单在 [final-candidate-manifest.json](output/final-candidate-manifest.json)。固定源HEAD吻合、工作树干净，完整diff格式检查通过。

独立读取了 [Issue新增范围回执7307318754](https://github.com/gadfly-hbo/OptraCall/issues/171#issuecomment-7307318754)：同步修正作为解除本单实际CI阻塞的最小续修，未批准放宽产品保护。按工程规范，在已有“直接解决171”授权内处理直接阻塞，范围记录与实施一致。

固定源码/测试/spec/证据全程只读。本轮自己的源码副本、对照变异、报告、缓存、安装和实跑输出全部在 `/workspace/issue171-independent-review/review-after-ci`；所有npm命令设置 `npm_config_cache=/workspace/issue171-independent-review/review-after-ci/npm-cache`。没有真实模型/账号/业务资料/设备调用，没有GitHub写入或提交/合并。

## 首轮CI事实与根因

独立读取 [Check46616190640](https://github.com/gadfly-hbo/OptraCall/actions/runs/46616190640)及job steps，head确为f504a50，结论failure：`npm ci`成功，`npm run check`失败，`npm audit --audit-level=high`为skipped。压缩完整CI原文解压723189字节，SHA256 `be0d292fd79b9dde8a380679d6ded3a3f475ffc45edb9d4a5ad530b74179001c`；实际4361项，4160PASS、1FAIL、200SKIP。唯一FAIL为RCR03 simultaneous preparations：期望 `report_calculation_preparing`，实际第二笔收到 `report_calculation_already_attempted`。这轮不是完整check或audit PASS。

已独立读原产品 `project-session.ts` 的真实状态转换：在首次await Host prepare之前同步检查 `reportReviewDelegated` 与 `reportReviewPreparing`，然后置preparing=true；Host准备返回后，在实际子review阶段置delegated=true、preparing=false。第二笔在准备中到达应拒绝preparing，首次准备完成后到达应拒绝already_attempted。这两种到达时间都维持单次review限制。

旧测试仅看到第一笔Host准备回调便释放gate；这不证明第二笔从codemode跨工具接缝已经到达worker。在第一笔已切到delegated之后才到达第二笔时，产品按合同正确拒绝already_attempted，而测试错误地限定了未保证的时序。该测试在此前相对原main并无变更，不能归因于cross-spawn7.1.0在Linux改变转义；本轮也不把并发保护的合法拒绝误改为产品缺陷。

## 同步修正与断言灵敏性

当前测试由第二笔真实工具调用的catch构造 `{error:String(error)}`，调用**现有公开** `tools.write` 将该拒绝写入唯一合成fixture的 `020_clean/parallel-preparation-rejected.json`。测试端等这个真实文件内容含精确 `report_calculation_preparing` 后才释放第一笔；没有直接操作worker内部标记、没有伪造SDK返回或替换加载器。

保留并实际检查的断言包括：hold期间仅选择first.md、仅有初次父请求；最终父运行与review均completed；最终文本含preparing及ONE_PARALLEL_REVIEW；全程选择仍仅first.md；真实review请求计数仍为1。没有把错误放宽成 preparing 或 already_attempted，没有增加timeout，没有删除原次数断言。`finally { release(); }` 在等待/断言失败时释放合成gate，使fixture的原关闭流程可完成；不把失败变为成功。

独立建立三个完整副本，使用同一官方SDK/产品版本；只有下面列出的受控差异。各副本执行 `node --test --test-name-pattern='RCR03 simultaneous preparations' tests/subagent-runtime.test.ts`。

| 独立对照 | 唯一受控变化 | 预期 / 实际 | 证据 |
| --- | --- | --- | --- |
| old-late | 前候选旧测试，在第二笔调用前经真实公开bash执行sleep0.2 | exit1 / exit1；同一already_attempted与preparing不匹配，单review仍出现 | [log](output/independent-old-late.log)、[patch](output/independent-old-late.diff)、.exit |
| fixed-late | 最终新测试，相同bash sleep0.2 | exit0 / exit0；真实拒绝marker保证首笔仍hold | [log](output/independent-fixed-late.log)、[patch](output/independent-fixed-late.diff)、.exit，实际peer/requests/native在fixed-late/.local |
| fixed-mutant | 最终新测试；仅在隔离自有project-session.ts移除preparing guard，官方SDK未改 | exit1 / exit1；等待实际preparing拒绝失败，变异被杀；不是语法/安装错误 | [log](output/independent-fixed-mutant.log)、[patch](output/independent-fixed-mutant.diff)、.exit |

上述独立结果与作者固定对照吻合，不只接受作者的总PASS。迟到sleep只用于隔离复现，不进入最终测试或产品；变异只在独立副本，固定候选无产品源码改变。

## 最终逐项矩阵

| 最终基准 | 预期→实际证据 | 结论 |
| --- | --- | --- |
| D171-01 / S03 | 原7.0.6 audit RED保留；独立真实npm ci --ignore-scripts exit0；三消费链解析7.1.0，Pi1.4.0/pi-mcp1.4.0/MCP1.32.2不变。初次安装/全目录实例扫描在前报告，本轮重新读lock闭包并读实际npm ls | PASS，限定npm安装解析实例，非内嵌bundle已修 |
| D171-02 / S02–S03 | 完整生产依赖diff与前候选逐字一致，仅根override及lock同一实例三字段；重新把本轮fresh install五包对已独立验证官方SHA512的原始tgz逐文件比对：9/1279/76/845/701文件，均零差异 | PASS；官方源/版本/上游变更核验引用前报告原始证据，输入无变更且本轮实际字节重核 |
| D171-03 / S04 | 重新跑完整subagent-runtime+cross-spawn-compatibility+sdk-network-compat三文件：44项、38PASS、0FAIL、6SKIP；含真实公共spawn错误/退出/取消、公共MCP stdio、Pi原stdio工具调用/子进程关闭及本次并发状态路径。前报告100项其他消费者证据只用于未变接缝 | PASS于已测范围，6项既有managed平台保护分支未测，未当PASS |
| D171-04 / S05 | 本轮独立高危audit exit0：0critical/0high、2moderate；typecheck与真实安装后的boundary exit0。首轮全量CI明确FAIL/audit SKIP；新head全量尚在跑 | 本地适用检查PASS；完整npmcheck/PR全量CI待成功，不勾工程完成 |
| D171-05 / S06–S07 | 本报告独立复核完整a05b6b7；四原则/UI适用性重核如下；PR173存在，新head Check46621154135读回in_progress | 本轮独立复核PASS；新PR Check、获授权合并、main push Check与结案待执行 |
| D171-06 / S08 | 首轮失败原文、31份证据全解压核manifest；原产品状态机独立核定；marker按真实拒绝同步，原次数/精确错误断言保持；独立old-late FAIL/fixed-late PASS/mutant FAIL；44项回归及静态检查通过 | 本轮实现/对照/独立复核PASS，新head全量CI仍待执行；S08整体不能提前全勾 |
| S01 / 范围授权 | 前轮实施授权仍有效；新增最小阻塞修正已在同Issue记录并独立读回，未碰其他任务或升级SDK | PASS于本次复核范围 |

作者与独立回归中的相同6项SKIP均为既有managed保护能力分支：managed read/bash/write、并行子调用ID、越界读写、父取消回收、执行结果丢失、间接write权限。没有新增skip条件。本次CI原200SKIP亦原样保留，不以本地38PASS覆盖其未测范围。

## 四原则、UI与剩余风险

**四原则继续PASS，UI/Demo/真实产品截图/PR前用户截图确认继续有依据N/A。** 完整最终差异核定：除已复核的依赖覆盖外，本轮只加测试同步；真实产品入口、Host API/事件投影、前端组件/布局/状态/默认值/权限与owner/profile/Interface均无变化。合成marker写入是测试编排的可观察同步，不进入产品流程或用户界面；没有给用户增加确认步骤或维护义务。

Host仍只管理原环境/资源/权限/取消；Agent仍自主选工具及方法；继续原Pi统一SDK运行、原tools.write及codemode组合；无新Runtime、SDK对象/方法改写、模块加载替换、包字节修改、白名单扩充/收窄或额外人工操作。测试并发保护验证的是已批准的单次review资格，不新增产品侧流程限制。

前报告的保留风险原样有效：官方Pi1.4.0 CLI/rpc-entry bundle仍内嵌旧cross-spawn，root override不修内嵌代码；当前产品集成使用公开`.`→dist/index.js及独立pi-mcp/公共MCP npm消费链，但Agent授权shell仍能主动调用CLI/外部命令，不能称绝对不可达或所有shell安全。真实Windows批处理、macOS设备、真实模型/业务试用均NOT_RUN。minimatch moderate保留，未擅自升降Pi。回旧lock会恢复已知审计失败，不作安全正常回退。本轮测试修正不改变上述风险或回退约束。

未发现最终候选新增P0/P1/P2缺陷；原CI失败根因有源码状态转换、独立迟到正反对照及保护变异共同支持，未见以弱化断言掩盖产品缺陷。

## 执行命令与证据可访问性

工具链为Linux Node25.9.0/npm11.12.1，PATH前置 `/workspace/scratch/visual-ci-toolchain/bin`。以下输出均在本报告相邻output目录，固定作者31份原文的解压副本也在此。

| 命令/操作 | 结果与证据 |
| --- | --- |
| git archive a05b6b7至source；完整diff/源status/最终清单 | fixed源只读、干净；42文件身份见final-candidate-manifest.json |
| 对全部31个.gz解压，校SHA256与raw_bytes | 全匹配；[manifest-verification.json](output/manifest-verification.json) |
| 独立三对照各跑RCR03单测 | 1/0/1退出，失败原文与独立patch均保留，见上表 |
| node --test tests/subagent-runtime.test.ts tests/cross-spawn-compatibility.test.ts tests/sdk-network-compat.test.ts | exit0，44/38PASS/6SKIP；[independent-affected.log](output/independent-affected.log)及.exit，真实测试数据在source/.local |
| npm run typecheck | exit0；independent-typecheck.log/.exit |
| npm run check:agent-sessions（初次node_modules为只读复用symlink） | exit1：既有来源检查拒绝package metadata unavailable/substituted；[原失败](output/independent-boundary-symlink.log)及.exit保留。是复核安装布局问题，未改候选或放宽检查 |
| 移除仅独立source中的依赖symlink；专用cache npm ci --ignore-scripts | exit0，413包；[independent-npm-ci.log](output/independent-npm-ci.log)及.exit；随后相同边界命令exit0，[independent-boundary.log](output/independent-boundary.log)及.exit |
| fresh install五包逐文件对照官方tgz | 零差异；[fresh-official-bytes.json](output/fresh-official-bytes.json)。运行用原独立官方依赖与fresh目录字节均一致，未改包 |
| npm ls cross-spawn及Pi/Pi-AI/Pi-MCP/MCP | 三链7.1.0，原版本不变；[independent-resolution.log](output/independent-resolution.log) |
| npm audit --audit-level=high --json | exit0，0critical/0high/2moderate；[independent-audit.json](output/independent-audit.json)及.exit |
| GitHub connector独立读范围回执、首轮run/job steps、新head关联Check | scope-decision.json、first-ci.json、first-ci-jobs.json、current-ci.json；首轮FAIL和audit SKIP得到服务端确认；新Check46621154135当时in_progress |
| 远端固定a05b6b7读取manifest及pr-first-failure.log.gz(base64) | 全manifest逐内容一致；远端gzip实际解压与本地CI原文逐字相同，723189字节/指定SHA一致；remote-manifest.json、remote-first-ci.json |

本地全部必要证据可读，远端候选的manifest与完整首轮CI日志也由复核者亲自读取。新增独立报告/实跑原文目前在本专用目录，PM接收后须实际读回并按已有授权作永久回执/必要证据保全；未获清理授权，不删除唯一副本。前轮未限定npm通用缓存的过程偏差仍保留于旧报告，本轮未重复该偏差。

## 阶段结论

本次完整候选独立复核PASS，D171-06测试修正有确定因果与变异灵敏性证据。新head `a05b6b753889266117a970d47ad4544d7123bdd0` 的 [Check46621154135](https://github.com/gadfly-hbo/OptraCall/actions/runs/46621154135)仍需实际成功，不能用首轮部分4160PASS或本地38PASS替代完整npmcheck/构建/audit。PR已存在不豁免门禁；新全量CI与本轮复核未齐备前禁止合并。获授权合并、main push Check、适用归档与工程结案也均待真实证据；设备采用/真实模型质量/用户业务验收未发生。
