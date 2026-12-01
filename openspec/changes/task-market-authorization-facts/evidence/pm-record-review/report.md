# Issue167 证据副本与记录核对

2026-12-01 · 复核者Codex `/root/issue167_r2_final_review`。本轮只读记录/副本/清单/Git状态，不运行产品、测试、浏览器、安装或外部服务；输出仅在本目录。

已完成范围：证据工作树`/workspace/OptraCall-167-pm-evidence`，HEAD `c5a0a11c1f9445f93247559ba1b5f4e4f2caa47c`。baseline817包已在该HEAD；fixed592、PMchecks、PMdemo与兼容索引为未提交记录。产品源`/workspace/OptraCall-167-pm-sdk`保持59236f6e13d89fd56ed346326fd68ab1e6e7bf32、clean；新增记录没有进入产品工作树。

## 已核定

|对象|范围|结果|
|---|---|---|
|pm-r2-baseline-817|archive-manifest列出的247份原报告/矩阵/JSON/PNG/native/脚本/日志/输入/build|全部与`/workspace/issue167-r2-independent`对应原件逐字相同，bytes/SHA256与清单全匹配，无缺项|
|pm-r2-fixed-592|archive-manifest列出的143份原报告/矩阵/JSON/50 PNG/native/脚本/build|全部与原`pm-fix-review`对应原件逐字相同，bytes/SHA256与清单全匹配，无缺项|
|pm-r2-checks|39份gzip|压缩文件长度/hash与manifest匹配；解压后与每项source原件逐字相同且raw长度/hash匹配；gzip头mtime均0|
|pm-demo-reading|manifest列出的19份原型截图/脚本/日志/JSON|全部与原SDK工作树`.local/pm-final`原件和清单逐字相同，明确标为冻结Demo阅读、不是实际产品或用户截图确认|
|相对链接|两组原report/matrix、PMcheck README、兼容report/matrix入口，共42处本地Markdown链接|当前全部目标存在；不需修改原报告/矩阵字节|
|来源与结论|817原FAIL、592新独立范围PASS|两个archive-manifest的candidate/结论分开，原F1关闭仅属于592；真实平台/模型/业务/设备NOT_RUN、用户待确认及PR/CI边界未改|

两个archive-manifest的列举范围准确：baseline除247份原件外只有新README及manifest本身；fixed除143份原件外只有新manifest。明确排除可重建源码/node_modules/registry归档/合成服务器DB，不误称它们均已复制；原native依据native-manifest单独保全。排除说明与实际目录一致，不删除唯一原现场。

相对链接曾发现fixed/matrix.md的`../matrix.md`缺失。PM新增`evidence/matrix.md`纯导航后关闭；`fixed/report.md`的`../report.md`经既有兼容导航到baseline原报告。两份导航只添加外层索引，原report/matrix逐字比较仍全匹配。

PMchecks的`associated_candidate`仅用于归档分组，`run_identity`另写817未修产品、817加回归RED、提交前局部修复、69c标准boundary失败、69c加测试迁移等实际阶段。没有把这些局部结果冒称固定592完整检查。69c测试归属失败及后续不扩白名单的迁移保留，原探针1PASS/2FAIL提前409与另存3PASS拒绝阶段断言分列。已核对其原日志内容和退出码。

592 `full-check-02`仍在运行；本次39份归档中没有full-check-02，manifest/README明确未完成、不提前PASS。以后新增该完整输出及退出码，应另核准确运行SHA、原字节与结论，不沿用本报告覆盖未出现的记录。

## 原817全量记录的补充发现

原817 full-check-01确实为未完成日志，末尾明确`Interrupted while running`；interruption JSON记录只对已证任务后代发送SIGTERM及中断理由。退出143来自PM记录的工具实际回执，不是把部分结果当全量退出0。相同未变issue-121-round2文件后续6/6PASS、exit0可在归档原日志/exit确认，初因仍UNKNOWN。

另从原归档完整log逐行发现：**共有8条✖失败标记**，不仅是先前聚焦的issue-121三条：SDK-04两条、issue-121三条、A1/R2 user-carryover两条、G/S跨目标版本一条，均约10秒。已保存[逐行索引](full817-failure-headers.json)。PMcheck README当时只说明“出现3个issue121”并非虚假，但范围不完整；应明确其余5条同样保留UNKNOWN，6PASS控制仅覆盖issue121文件，不能据此解释/关闭所有817失败。已及时通知PM补充记录；没有运行产品或试图解释根因，也未修改原817/592报告。

## 结论与后续范围

**已完成的副本、清单、压缩保真、身份分组、相对链接和验收边界核对通过。** 原817全量8条失败的摘要范围补充，待PM在外层说明记录；原日志本身已完整保全，无遗漏/改写。

本报告不覆盖尚未完成的592完整full-check-02、不覆盖未来最终docs→产品源映射或记录提交后的Git身份，也不替代用户对最终592真实截图的明确确认。后续只需对新增full02、8条失败摘要补充及最终docs源映射做小增量记录复核，无需再跑相同产品路径。

机器核对证据：[verification.json](verification.json)、[demo-verification.json](demo-verification.json)、[核对脚本](verify-records.py)。原8条失败逐行索引独立保留。本轮不进行GitHub写入、PR、合并或产品/设备操作。

## 追加小增量核对：旧失败摘要缺口已关闭

2026-12-01。仅核PM后补README、manifest追加说明及第40份gzip `sdk-fix-592/baseline-eight-failures-clarification.json.gz`；没有再运行产品或测试。此前发现和本报告原段落作为当时记录保留。

- 当前README明确原817共有8条FAIL，分组2＋3＋2＋1；6PASS控制只覆盖issue121文件，不解释其余5条或全部8条，全部旧根因仍UNKNOWN。
- manifest保留原说明并追加范围纠正；新artifact的run_identity明确“只读旧日志和592逐例结果说明，不是完整run结论”，associated_candidate仅归档分组。
- 40份gzip均再次核对压缩长度/hash、解压长度/hash及source原字节，全匹配；没有修改原报告、原日志或interruption.json。
- 新JSON八项old_line与归档817原失败header逐条匹配，八项592_pass_reported也与当前592 full-check-02已出现的逐例PASS header逐条匹配。只保存读取时的相关行和日志摘要，不把仍在运行的整份full02提前归档或标PASS。

**记录摘要缺口现已关闭；本轮已完成的纯记录/副本范围通过。** 592完整检查结束后的日志/退出码/候选身份，以及后续最终docs源映射仍待各自小增量核对。旧817八条初因UNKNOWN、原143中断、原FAIL、新592独立范围PASS、NOT_RUN及用户截图待确认边界均保持。

新增可复核结果见[delta-verification.json](delta-verification.json)。
