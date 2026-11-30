# 9404b2e 运行时独立复核与1098159增量核定

本子范围 **PASS（限定下述实测范围）**。最终受验SHA `9404b2ecf96c1941f0ba3c019ce0765881911701`；上一检查点 `1098159e61035c0c80eb6e7c3b313932792c5b58` 的N1/P2、N2/P3原始FAIL已固定在REPORT-1098159.md，不改原字节或旧3459 FAIL。

本人从根AGENTS、工程规范v1.18（四原则/官方包/IN01–07/独立复核）、统一会话说明与冻结7cc59ea v0.5 spec/tasks/Demo源码及指南导出预期，固定三hash一致。未从作者总PASS导出结论。只写指定隔离证据根；两个detached工作树tracked源码/测试/冻结三件零修改；依赖仅链接PM已安装目录，未运行npm ci/build。真实账号、模型、业务、设备和远端写操作均未做。

## 已闭反例和真实闭环

1. R1：先真实正常runHost→原Store准确企业修订→标准localMCP→Pi工具结果，后将该准确正文放入零disclosures needs-supplement reason。1098159和9404都未将正文出站；本地理由完整，合成transport收到的control仅已有确认criteria。任意reason外发未恢复。这是合法但指导较弱的已批准反馈，不将它另判AB14失败；新增资料/范围仍须人的决定。
2. R2：两个候选都通过原注册工具和人读HTTP拒绝保存后字节变动，分别typed工具错误和HTTP409，模型没有收到新坏正文。正常文件正控实际读到独有内容/hash。
3. R3：合法34196-byte评论的大facts不再挤掉正文和文件。独立metadata流5页重组34588字符，sha256完全匹配；首块/续块/文件均真实可读。9404再跑同原反例通过。
4. 1098159 N1/P2：原固定Skill digest排除cache/pyc，旧reader仍读其正文。9404同源成员谓词用于hash和每段读取；自有真实data-analysis包fixture保持同approved hash，两个原unhashed文件现在均task_skill_file_unavailable；正常SKILL.md、同包reference和原Skill计算没有退化。
5. 1098159 N2/P3：原Skill HTTP路径错误generic500、负/NaN offset200。9404原请求均typed400；缺件404由新增实际Host测试确认；错Task404、未启用Skill无正文、关闭后撤权/恢复同version、错误固定version409，原native指针未变。

自有完整链在两候选都实际走`scripts/host-entry.mjs→main.runHost`，原Task无GitHub/WB/远端MCP仍通过官方Pi/MCP真实tools/call查原Store和固定Skill，client/server计数一致；原write_report确实保存内部报告。新增external_work_propose由原SDK注册工具在原native保存准确owner/request/session/call回执，work/grant均空，零授权/发布/额度副作用。外部保全内容8000首块+2012续块+文件进入真实SDK工具结果，Agent选accepted，再原write_report真实保存060_reports任务核验成果；同精确原native，userQuoteEligible=false。

## 影响分析及检查

9404相对1098159只有3个源文件（skill-catalog、task-skill-read、server的Skill GET）及2项测试/进度文档；未改UI、SDK、localMCP协议、external控制/正文/metadata/公共AgentSession生命周期或冻结三件。本次除受影响反例外，又在9404完整跑自有normal闭环、原R1-R3、HTTP撤权版本正反例；因此1098159其它受验实质代码和输入没有被本次diff影响。所引用117项原固定检查及范围仍有效，不是按提交相邻自动继承。

1098159定向14文件117项：116 PASS/0 FAIL/1 SKIP；9404受影响4文件24项：23 PASS/0 FAIL/1 SKIP，新增2文件2项全PASS。两次SKIP都是同macOS受管保护测试，不能相加当不同缺口。覆盖公共会话和第三消费者、原Task/source-reader/sealed/无能力、原Pi Skill真实计算/脚本自测/保存、真实Store/SAP/Studio、MCP故障/取消/close/late、auto=false/busy/暂停/stop/重启/UNKNOWN、实际Host pull+preserve+原SDK核验。候选测试与自有反例相互补充。

纯AST边界两候选均0违规；完整boundary命令在1098159因node_modules依赖symlink与治理脚本固定安装路径要求不符退出1，原日志保留，明确是此复核环境布局限制，不改成总PASS。物理根pinned安装/发行归档和完整Check由PM提供共享证据。源码复核与真实测试未发现官方方法/实例/原型覆写或第二Runtime，Pi/MCP声明与锁无diff。

一项自有9404缓存探针首次已正确收到拒绝，汇总器却假定每次都有成功result而TypeError；原脚本/失败stdout保留。只改隔离探针汇总器以处理error后重跑，通过，非产品失败也不删除原错误。没有修改候选测试或断言。

## 四原则、IN与未验边界

Host继续只管理真实owner/权限/字节/预算/取消与通信；业务review由Agent调用，不用文件数量代判专业通过。未强制资产调用/方法/顺序，无独立模型或分析循环，原Pi加载/工具/会话/native及公共生命周期继续复用。proposal只提供可编辑建议，不把普通读取逐项交人审批；MCP自动装配，人的新动作围绕披露授权和可选查看。新helper拒绝未被固定包摘要覆盖的文件属于版本/权限治理，没有禁止正常Skill脚本或参考。

Interface3/原project-tasks普通unmanaged及source-reader既有子集保持；公共域构造/跨owner管理仍Host持有，业务未获管理器/凭据。IN01–07本次受影响接缝、公共消费者和取消/恢复证据在矩阵逐项列出。完整跨平台/全产品消费者不能从本子复核单独盖章。

环境未具备：真实graph Host缺显式获准S3 fixture/固定Python，NOT_RUN；未读取未知业务配置。平台限制：Linux不具macOS sandbox-exec，managed ordinary测试SKIP，未放宽保护。范围未验：本人没有浏览器视觉确认（Demo源码/指南已读，视觉由UI专项），六用途全UI/Case返回/焦点、真实GitHub/Actions安装/权限/保护/ref、真实模型专业质量、真实业务/设备采用、旧二进制回退、完整Check/CI/PR/合并和用户截图确认均各自登记，不自动PASS。AB20两完整总链须合并云端复核结论；本报告证明内部全链及外部原Agent读取/判断/原Task报告闭环，不以seed或HTTP200冒充所有外部阶段。

完整逐项矩阵：matrix-9404.csv/json。原始证据在本隔离根及recheck-9404子目录；公开安全子包public-evidence单列，排除raw native、原Provider请求和凭据。PM复制到持久公开目录后，需由独立方实际读回核对清单/摘要，不能仅以本路径存在声称移交完毕。
