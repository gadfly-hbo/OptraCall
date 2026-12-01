# #168 PM 首审原件归档

固定受审源码：`618786714696a65cdb1b834339efc4d9e4e50766`；基线 `52024598549d400f12a2d693ab17897dd76f7edb`；冻结输入 `7cc59ea57d16848667d3f743d37c743dfb5650d1`。原完整复核结论 **3×P2 FAIL**，见 [report.md](report.md)、[matrix.md](matrix.md)。本归档不修源码、不重记旧 PASS/FAIL/UNKNOWN/NOT_RUN，不证明真实 GLM 或设备采用。

本目录所有标记 byte-identical-copy 的原件逐字节复制；报告、矩阵、命令、预期、脚本和 raw 原输出未改链接、时间、SHA、失败或措辞。manifest.json 为每个载荷文件记录相对路径、bytes、SHA256、原绝对路径及复制身份。`verify-manifest.py` 可脱离原工作区校验归档；带 `--check-origins` 时还逐字节回核现场原件。manifest 自身和 `manifest-self-check.json` 是根元数据，避免自引用，不列入载荷清单；自检记录 manifest 的 SHA256。

## 内容与边界

- screenshots/：73 张成功场景原图（冻结12、设置42、资产18、准确读1），另保留1张旧 locator 失败的原始诊断图 asset-navigation-failure.png，不冒充成功场景。contact-sheets/ 7张是审查联系表；只有 screenshots/ 原图用于原件核对。
- raw/：相关真实命令输出、最终请求广告/注册 schema/SDK错误、native观测、三项反例、所有旧失败/范围声明、官方依赖 tar 与2993文件字节比较。6个 tgz 是官方registry发行归档，没有 node_modules 或本地依赖安装树。
- probe-native/、zai-probe-native/、responses-native/、budget/、ui-data/projects/：本轮 synthetic 项目/任务/native 证据。ui-data/enterprise-business-materials/ 是准确正文读取的 synthetic 原 Store 输入。
- pm-independent/：PM 原 budget-probe.ts/json/log/exit 与21份输入，逐字节保留；预期断言 exit1 不能写成产品通过。
- candidate-files/：受审13文件的必要快照，保持相对源码路径。它不是完整可运行源码树。
- demo/：仅冻结 spec/tasks/ui-demo/demo-guide 4件，未复制44MB历史 Demo evidence。

## 路径与复现

报告内相对链接和 raw/screenshots 路径在本目录可访问。原报告中 `/workspace/issue168-first-independent/` 等绝对路径、JSON中的合成路径与脚本导入是当时实际运行身份，**原样保全**，不改写成归档后曾运行过。原完整运行 checkout 是 `/workspace/issue168-first-independent/source/`（git archive 自618），原固定只读 checkout 是 `/workspace/OptraCall-168-review`；它们没有复制进归档。复现时另在自有隔离目录导出精确618全树，按原锁文件安装官方依赖，再依据 commands.md / scripts 的原路径映射运行。不要把 candidate-files 当完整执行树，也不要直接在此证据目录运行会写输出的探针。UI的 ui-host.ts 先建立合成依据与历史，asset-ui.ts 读实际入口，host-budget.ts 后续新建20空会话再重启；原数据现状和各阶段 JSON 时间分别保留，重跑应新建独立合成数据根。

不归档：node_modules、完整源码/archive源树、npm缓存、tmp、旧 Demo evidence、Host auth.json、Host settings.json、数据库/服务连接存储及任何真实凭据。原运行仅使用 synthetic fake Provider key；原 public工单评论/官方发行tar/合成正文不属于真实经营资料或真实凭据。官方组件和原候选源文件都未改。

工程边界：此归档为 evidence-only，原作者分支/原只读源 worktree 不动。后续 R1 新候选须重核，旧复核/截图不能自动沿用。用户对#168的PR前截图确认、真实GLM、PR/CI/合并及设备验收仍分别待执行。

暂存检查说明：`git diff --cached --check` exit2 的原输出见 packaging-checks.json。它报告2个原测试快照已有EOF空行及 raw/full.diff 原上下文空白；按原件逐字节保全要求不作格式修正，不关闭检查。该结果不是新增产品失败，也不冒称该检查PASS。暂存差异限定本证据目录，未提交或推送。

PM裁定原件：[pm-r1.md](pm-r1.md)，逐字节复制自 `/workspace/issue168-pm-review/pm-r1.md`，是PM首审/R1决定，与独立复核报告分开保留。
