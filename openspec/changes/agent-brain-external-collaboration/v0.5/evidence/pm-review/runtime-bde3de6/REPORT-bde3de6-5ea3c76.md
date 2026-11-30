# Modal / 测试归属 / 持久归档限定独立复核

复核者 `/root/v05_3459_runtime_review`，非实现作者。受验产品/测试 `bde3de6cdcf4da38476a91068ae42921dff7d6b3`，后续 `5ea3c76e2a0f90df22e99fcd5111f27fd99aff95`；归档文档读回固定 `81a942aafe5855d032d10cc74ac3a4b7df08f6a5`，AB20 更正另读 `8e14aea6cea9e11e96383fe0e739ae4a5c983cb1`。**Modal 数据生命周期、测试搬运与档案子范围有明确通过证据；本报告不作总体产品/UI/完整检查 PASS。两次原87项运行均86通过/1失败，原失败保留。**

此前已独立完整读取 AGENTS、工程规范v1.18/四原则/IN01–07/官方包规则、统一会话说明及冻结v0.5四件。本轮重新读取当前AGENTS及实际增量。MCP图发现工具列表仍为空，使用rg读源码。只读固定detached源码/测试/冻结件，只有PM依赖symlink untracked；没有修改实现、测试、冻结输入或远端。所有合成脚本/临时输出在本人隔离证据根，未用真实账号/模型/业务/设备。

## 实际产品数据与生命周期

e53之后的行为源只增加/调整 ExternalReadDialog、ExternalAssetAccessPanel、ExternalDeliveryPanel 和CSS；原Server、owner/资格Store、localMCP、图、原Pi/runtime/native/工具/依赖及CNRhelper未变。5e6后两个生产文件恰删除末尾一个LF，不改变解析后行为；5ea测试只把旧320px常数改冻结310px并在断言说明加frozen。不是降低双栏/断点断言。源码清单与逐字节事实见source-facts、terminal-lf-only-facts及5ea3c76-source-facts。

本人把实际组件独立bundle，在分组件hook frame中运行，以deferred合成HTTP故意忽略AbortSignal。11项通过：准确原asset target/version/hash/body展示；关闭及owner切换时abort并丢弃迟到asset正文；准确固定Skill及同包reference按原GET读取、卸载abort；已有图modal没有新请求；交付文件按原owner/path和显式offset续读；关闭及owner key切换时abort并丢弃迟到文件；deliveryId/logicalPath/offset错配拒绝；21个请求全部是原读取HTTP。没有messages/command/模型/GitHub/新MCP调用。此探针验证客户端实际分支，HTTP本身是明确合成，不能替代真实后端字节hash/权限实跑；后者只沿原9404/81等已有限定证据。DOM refs刻意为null，native dialog真实showModal、焦点/inert、Escape/Tab/视觉由独立UI复核者负责，本报告未亲验这些浏览器结果。

modal-lifecycle-probe初版两次自身树遍历把undefined当根递归导致RangeError，未进入有效断言，原脚本和stderr分别保留；修正只在本人的探针，不是产品修复，不能算产品RED。有效8项初跑和扩展11项stdout保留，最终facts对应11项。

## 人类历史预览与Agent当前准入

资产HTTP仍先核当前project borrower和准确project/task pair，以原`audience:'human'`语义服务读取。既有人类合同允许标明disabled/known-error的准确历史正文，不因此授予Agent当前资格。Agent/requirement读同一Store另有启用/已知问题/来源范围再准入；原实际MCP撤权/跨owner/current-run/graph handle负例继续适用。本轮没有把人看disabled旧正文误报新越权。

Skill HTTP仍核当前assignment的准确id/version/hash、taskServiceEligibility、同包成员谓词、路径/offset，读取后再次核assignment/资格；脚本仅plain text，无执行权。已保存图来自原Task native当时回包，经原SemanticGraphEvidence被动呈现，明确“当时返回/不代表正确采用”；没有激活旧handle或发起新查询。人看旧历史、当前新查读、Agent采用和确认外发是不同合同。关闭或重开不自动模型/云拉取，外发仍需原准确披露许可。

## 测试搬运与实测失败

关闭屏障fixture和两个test块从e53独立文件搬入原获审agent-sessions.test.ts词法块，正文5628字节及16个assert完全相同，SHA256 `62d450c0ad3104406c48feca80139bed5f2326dcced501cef8210db03b48695b`；原agent-sessions测试正文也完全相同，仅合并imports/加外层词法块。checker/白名单/CI未变。本人原checker扫描全部src/extensions/scripts/tests得到0个源码边界违规、自然exit0；未把依赖symlink布局当官方包完整性证明，官方归档结论沿PM既有逐文件核验。

bde原四文件87项=86PASS/1FAIL、exit1：external-work-panel-v2-ui:529仍断言320px，而冻结Demo和产品现为310px。这是确定回归预期不同步，已及时报告，原日志未动。5ea唯一该测试差异恰为正则320→310及说明frozen，未删断言/放宽断点；本人再跑原同87项，310回归及关闭屏障两项通过，但external-delivery-ui:21的原Host启动10秒超时，仍86PASS/1FAIL、exit1。随后只把同源external-delivery-ui单文件原样串行复验一次，16PASS、0FAIL、17.9秒，未改原10秒deadline/断言，未继续循环。该串行通过不能覆盖87项FAIL，未证明负载是唯一因果。

d53原完整check首门禁FAIL仍保留，后续test/build未执行；bde完整check由PM继续收集。本人的局部实测不是完整check/build或CI成功。

## 归档实际读回及文档

从固定Git对象逐件读回并核长度/SHA256：runtime-1544fb1为11件、runtime-e53ddef为10件、ui-history为111件、pm-checks为77件，全部与各自manifest/COPY-INDEX匹配；runtime原公开包以及UI COPY-INDEX109个原件、PM77个原件均与源字节相同。实际读取1544原残余FAIL报告、e53限定PASS报告、c419的153限定PASS/5FAIL报告，未用新报告覆盖旧结论。UI历史仅最小公开子集，旧完整manifest仅溯源；不能把未导出的私有运行根称已公开。

UI REFERENCE-CORRECTION仅把旧错误引用runtime/9404/revoke-facts.json指到实际skill-http-revoke-facts.json，目标15194字节和SHA exact，原矩阵/FAIL未改。另实际GitHub fetch_file远端d53的1544/e53两manifest和两报告、引用更正共5件，解码字节与本地Git对象及Git blob SHA全部一致。详见remote-readback-facts。

PM77件为55个log、21个JSON和1个仅延迟本测试Host child的因果preload，非SDK/产品覆写。UI111含37张原PNG、必要报告/事实/脚本；PNG字节与原件exact，像素隐私/实际渲染复核属于原独立UI方。本轮对全部文本做凭据、私钥、原生逐消息/Provider messages形状扫描，零标记，并核对白名单/合成身份；不宣称自动扫描足以证明任意内容安全。未包含native、完整Provider、凭据/私有配置、真实业务、运行根、依赖或venv。绝对路径只为溯源。

实际读PM状态、总索引及检查说明，历史3459/81/ef/d53 FAIL、CNR1544残余、MC01诊断worker清理、bde RUNNING、最终UI/截图用户门禁、实际PR head/main CI、真实平台/模型/macOS/设备及SQLite范围均有保留。81a942 COPY-INDEX的scope仍误写d53 RUNNING，我已报告；5ea只纠正该元数据，77个复制记录和原文件不变。`.gitattributes`仅在证据目录加`*.log -whitespace`，保留不可trim的原stdout；源码/测试/规则/CI未被该属性放宽，不能称整仓历史stdout格式全绿。

AB20原总表把receiver链与9404 Store.seed→原报告切片合称单次receiver→最终报告，是范围过度表述；8e14aea已明确更正为相邻组合，单次贯通仍待独立补验。本人的本地资产→MCP→原Pi→报告正控有效，但不能把两份不同启动/交付证明拼成同一次receiver到最终报告。当前不判该尚缺单链通过。

## 四原则/IN及有效范围

Host继续只提供原owner/资格/字节/环境状态；modal选择展示资料，不安排Agent推理、业务review或固定工具顺序。原Pi loop/工具/native/公共MCP客户端复用，无第二Runtime、SDK方法/实例/原型覆写、依赖改写、轮询或自动模型。人类常规阅读不增确认步骤，关闭回原入口的真实UI表现等独立浏览器结论。IN01–07受影响消费者是人读组件及原已获审测试属主，原Interface/配置快照/owner/取消/权限/业务差异/共同协议/正常异常回归不变；新增abort/key/result归属分支有本轮实际反例验证。

原9404的41行运行时矩阵、c506准入、81图与旧main隔离只读保全、9b DTO/ef刷新、e53 CNR缺陷关闭继续按各原报告范围适用；产品小delta未机械重跑不变长链。不扩展为真实平台部署、专业正确、操作系统跨平台或设备采用。旧3459 R1–R3、109 Skill FAIL、1544 FAIL及所有旧全量/UI FAIL均留原字节。最终UI矩阵/截图确认、完整check、实际PR/main CI、AB20单链和最终文档还需各自证据。本报告及matrix逐项结果不能被一个总PASS替代。
