# #166 最终记录增量 · 独立核定

2026-12-01 · Codex `/root/issue166_r2_final_review`，独立于完整候选所有作者。本次仅核定PM暂存记录增量及完整检查最终结果，不修改原review.md/publicmanifest、产品源码、测试、依赖或构建产物；不重跑全量／浏览器，不创建PR或放行合并。

**结论：所核72文件记录增量 PASS，可沿用715a9c4的产品实现复核、实跑及截图范围。Linux完整原命令重跑已实际通过；首次失败仍为FAIL且启动延迟根因UNKNOWN。工程未结案，审计、真实平台、用户截图确认和PR/CI门禁均未解除。**

## 暂存范围与运行输入

受验产品提交为 `715a9c406a38b1b5ceec0b02d8eea3d4076e5469`，原树 `45f6f7749573b263bdcc7b64a92fc43093dd0633`。当前分支codex/issue-166-pm-final，HEAD仍715；没有unstaged变化。

独立以`git diff --cached`列出并读取全部72路径：69个文件位于本单evidence/pm-final，另新增pm-final-review.md并更新result.md、tasks.md。没有范围外文件。具体逐文件路径、字节数和SHA256在本地final-record-delta-facts.json；该72文件列表的规范JSON摘要为 `82f4a5ba2870feef99d00e935bab29e02b132b2bc4ec336424f0e245d92d9968`。这只标识所核暂存快照，不冒充尚未生成的最终提交SHA。

源码／测试／extensions／scripts／package与lock／tsconfig／.github／index.html相对715的暂存差异均为空，冻结v0.5 spec/tasks/Demo同样未变。此次result/tasks只追加当前状态、证据入口和门禁，没有改变验收目标或重写作者历史记录。

归档含`.mjs/.ts/.test.ts/.html`，但它们是原始证据副本，不进入默认运行选择：

- npm test明确执行`node --test tests/*.test.ts`；新增档案全部位于openspec，不在该展开集合。
- tsconfig include仅src、tests；新增脚本未被源树导入。
- 会话边界扫描明确仅遍历src/extensions/scripts/tests；不扫描openspec归档。
- frontend构建以src/host/ui/main.tsx、固定资源及index.html为入口，未引入新增归档；stamp-build只枚举dist并记录Git身份。

因此新增记录不改变产品代码、测试输入、依赖、UI配置或构建资源。可复用715的行为检查及未修图截图，不必为了这些记录重跑产品；最终记录提交自己的Git tree/commit会不同，**不能把715的构建stamp伪称为最终记录提交已重新构建或已部署**。

## 归档逐字节核对

独立读取暂存Git blob，而非只比较工作目录文件名：

| 内容 | 核定结果 |
| --- | --- |
| public-evidence-manifest.json | 与原.local字节完全相同；SHA256 c74c1fe8a564c5efba3f586b8afebee8f91d819b07a72541cc0fd7186ec92231 |
| manifest列25份记录 | 暂存blob、原.local字节及manifest SHA256三方一致，缺失／差异0 |
| manifest列27张图 | 同上全部一致，缺失／差异0；仍为此前亲自查看的原图，不借文件复制声称新浏览器运行 |
| 原review.md | 原字节保全，仍是当时完整重跑未结束的历史报告；不删除其中待验证状态，当前结果由本增量与PM记录补充 |
| full-check-failure-review.md | 与原.local完全相同，SHA256 5ea36d26502bcee71f925de03a6b5675326e2ce0369ad6183055f77890f60123 |
| 两个gzip | 均能解压，解压原字节与PM原始日志一致；gzip和raw摘要、大小均符合verification-summary.json |
| 原退出／干预记录 | 原始exit1、定点SIGTERM、首次不可计PASS均保留 |
| PM说明/结果/任务链接 | 新作者Markdown相对链接独立检查无缺失；归档脚本保留原执行路径要求，未伪造为归档深目录可直接执行 |

两份日志准确身份：

| 日志 | raw SHA256 | gzip SHA256 |
| --- | --- | --- |
| 首次完整 | 3f06a6386040a839970a91551bb185126c0f19d75df8f98adb61a4764a9cecf2 | df5eeea6db1f7c45c444e70e7e363424cb3abe297e716ea48ea97f030a818eaf |
| 完整重跑 | af3e178c03cfd2fa92af22cac3a154a5a6f90044cb2e3e40e9b2be879538b95f | 26875e88b769ee6bc1f11260b5ba4a4b2663d6cad13c983adbfd3e932efafdb9 |

必要公开内容仍限公开源码、合成身份/状态、受控日志和未修图原图；没有加入运行凭据库、cache、npm归档或profile。保留的合成令牌文本不是实际凭据，平台替身不冒充真实GitHub。原.local和原工作树继续保全。

## 完整重跑及构建最终结果

已读完整重跑原日志末尾、对应SM04条目、退出JSON、verification-summary、tested-build，并与暂存归档核对：

- 原命令npm run check，Linux／Node25.9.0，实际exit0，完成时间2026-12-01T07:56:24.393736Z。
- 4368 tests、4169 PASS、0 FAIL、0 CANCEL、199 SKIP，duration1471126.626083ms。原来失败的SM04/SM07测试本次完整运行明确PASS（4909.939799ms）；不是以单项绿色替代整份检查。
- SDK边界检查通过；测试通过后实际执行了`tsc --noEmit && node scripts/frontend.mjs build && node scripts/stamp-build.mjs`，末尾为Trial build:0.1.0-mvp.4 715a9c4。
- tested-build.json记录完整715 SHA、树45f6f7749573b263bdcc7b64a92fc43093dd0633、dirty=false、builtAt2026-12-01T07:56:24.047Z；与当前dist/optracall-build.json完全相同。
- 构建清单四个dist文件的实际大小与SHA256独立全部匹配，未发现用错误构建或不同dirty树替换记录。

首次完整运行仍为4368／4168P／1F／199SKIP、exit1，有人工诊断SIGTERM；具体超时阶段已证明为10秒等待Host就绪，触发启动延迟的根因仍UNKNOWN。PM记录明确“重跑不追改首次FAIL，不证明根因已修复”，没有宣称修复了共有Host测试基础设施的清理缺口。199条件跳过不扩大为所有平台／真实模型已验。

## 仍未放行的门禁

- audit-final.json与audit-final-exit.txt实际仍为exit1、3 critical＋1 moderate；最初审计也同样保留。Pi1.4.0/pi-ai1.4.0/MCP1.32.2固定官方来源与原字节证据未改，未升级、降级、改override或降低阈值。
- 真实GitHub安装／权限／保护／issue_comment首次登记＋产品ready仍NOT_RUN；本地HTTP平台事实和原连接合成路径没有被改称真实平台联调。
- PR前针对具体候选的截图用户明确确认仍待完成；PR、实际head Check、合并及main push Check均未发生。没有把本地audit失败写成已发生的GitHub CI失败。
- 既有Demo1440/1024左三卡右后续范围 vs 产品1440 2×2／1024与390单列、连接上下文、即时ready与缓存ready的字段差异、原因中文映射等仍保留，未宣称整页一致。
- 最终完整SHA尚待PM提交后提供；后续应核最终提交与所核72文件及本报告原字节的对应关系，并核产品源目录零增量。尚未发生的推送／远端证据回读也不能预先写为完成。

唯一非阻断措辞建议已处理并独立回读暂存行：PM说明改为“所有本轮真实产品截图来自715源码…”，明确区别同目录冻结Demo参考图。仅此措辞澄清，无需新运行；上列72文件快照摘要已按澄清后的暂存字节更新。
