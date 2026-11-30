# 81a478 图工程链与旧版回退补充独立复核

复核者 `/root/v05_3459_runtime_review`。固定产品 `81a478d11a95d509e1be205d4d925dcc5a9df209`；旧版正常入口 `7f87aa8c1454a36e811c3a62929ac14050507ee6`。本补充的 AB03/AB04 图读取、AB20 本地图完整工程子路径及 AB17 旧二进制隔离回退范围 **PASS**。原3459/1098159 FAIL和9404/c506限定报告均保持原字节；旧NOT_RUN不被回写为当时已验证，而由本次实际补验另行关闭具体工程缺口。没有从作者总PASS推导结论。

此前已独立完整读取AGENTS、工程规范v1.18/四原则/官方包/IN01–07、统一会话说明及冻结7cc59ea v0.5 spec/tasks/Demo源码/指南。本轮重核Semantica官方包要求、实际README/锁文件/fixture/构建/查询入口与AB03/04/17/20；这些固定输入对c506无变化。两detached工作树tracked源、测试、冻结件无修改；仅node_modules为PM安装的同版本目录链接。与old main相比package.json/package-lock.json没有差异。源代码、SDK、包版本及系统Python均未改。

## 私有同版本环境及fixture

初检具体缺口是：有CPython3.12.14但无Semantica/NetworkX/PyYAML，无既有获准S2 venv/S3 run，仓库仅macOS-arm64锁。经PM在已有隔离工程授权内明确核准后，完全在本证据根新建venv --copies/wheelhouse。70个版本逐项沿原锁的name==version，不用latest、不解算其他版本或源码构建。70个Linux wheel均从官方PyPI获得，各自文件名、长度、SHA256与官方版本JSON匹配，Semantica0.7.0 wheel为2,691,390bytes，SHA256 `faf27d6259ae813ddb44c5213e2f8867592f27e6e3d6b47cea10f1844513799f`。私有Linux锁与macOS二进制hash分开，不能称为macOS环境复现。

实际安装70/70分发版本精确相等，pip check exit0。Semantica安装491个wheel payload逐字节比对通过（安装生成RECORD除外），使用图能力后再次491件无差异。全局Python仍无Semantica，没有升级已有环境、SDK或仓库锁。原包提示未装可选openai extra被原样保留；本验证不用LLM extra，不补装或调用真实模型。来源、版本、私有锁、安装身份和原始stdout均列manifest。

使用仓库公开脱敏定义+明确合成SC-01S输入，经原prepareSemanticAdoptionAssets在隔离原SAP/方法/企业/M2 Store实际发布准确引用；未读raw corporate、业务根或凭据。原离线builder的NativeAuthority默认Node路径为macOS专用，因此自有fixture preparer显式使用其已有node_binary构造参数，并复用原图投影、原来源检查/冻结和SnapshotStore以及官方OntologyEngine；没有替换模块、覆写SDK或改候选。最终fixture以原公开S3输入和明确gross_amount_yuan字段M2映射形成154节点/155边，实际Semantica→pyshacl约束conforms，新UUID固定快照。只是工程fixture，不是业务判断或语义资产采用。

## 两项实际Host测试与独立正常启动完整链

原封运行 `node --test --test-concurrency=1 tests/local-asset-mcp-graph-host.test.ts`，显式提供上述fixture及私有Python：2/2 PASS，0SKIP，exit0。断言没有删改。实际Host创建的SemanticGraphService、原Store权限、真实Python和标准MCP完成definition、分页/续页、source、impact；原run/owner handle拒绝及同轮企业撤权回读也通过。

另以非作者脚本实际启动 `scripts/host-entry.mjs → runHost`，没有用createHost替代这一证据。普通Task的原SDK工具经标准localMCP→原Host读端口→原SemanticGraphService→固定官方Python→原Store资格核对，5次client和5次serverHandler调用、5个原native图回执及5个来源交付回执精确对应。固定snapshot身份进入真实Provider工具消息与native；原文解码后逐字比对，独立分页前进，impact包含2边/1路径且方向/来源自洽，结果预算均<=24KiB。然后原write_report实际保存正文及snapshot，报告hash可回核。

同一原native显式新run复用旧handle返回semantic_graph_invalid_continuation；另一Task owner复用同handle也拒绝且无正文。再在同run由原企业Store停用准确资料，已准备的source被拒绝为semantic_graph_source_handle_unavailable，后续definition为0节点；原native不换、累计9次MCP调用。没有手写graphReader callback替代原图服务。结果在normal-graph-final2-facts.json；最后原始命令输出是normal-graph-final3.stdout.txt。

## AB17旧main正常入口与新资料副本保全

81a478先用正常runHost创建合成Task/真实SDK native、未发送草稿和原报告。关闭后以原ExternalWorkStore建立新v2 work/grant、autoResumeAllowed=false、内部方式历史和合成UNKNOWN发布意图（仅账本fixture，没有真实出站）。完整复制到另一隔离根；仅为合法重定位，将副本project.json绝对native指针及native header cwd改为副本路径，两件前后hash及映射逐项保留，原现场未改，不宣称重定位前后native字节相同。

随后旧main7f87aa8以自己的实际host-entry/runHost正常启动，只做被动公共GET。原project/Task/native/草稿/报告可读；新external-dispatch和local-assets入口均404 not_found，明确旧版不支持。旧读取期间模型请求0；关闭后11件原有regular files长度/hash全相同，原project/native/草稿/报告、新ledger、UNKNOWN、auto=false、内部方式历史均保留。原现场全部文件也精确不变。没有自动迁移新市场记录、重派、回滚覆盖或设备采用。本fixture的before快照中无SQLite原有文件；脚本保留活库排除规则但本场景未触发，不能据此声称数据库回退兼容。数据根无真实业务。

最终事实：rollback-unknown/rollback-facts.json。此项证明该固定新资料与该固定旧入口的隔离回退边界，不声称旧版理解新市场功能或所有历史版本兼容。

## 失败与未知保留

首轮adoption-v0.2 fixture是paid_amount_yuan，而旧S3测试查gross_amount_yuan：前4次图读成功，impact的undefined nodeId被SDK schema真实拒绝，测试1FAIL/1PASS。本人初探针同样字段失配失败。后另建准确原S3字段fixture；没有keys别名、改测试或迁就产品源码。自有fixture初版field statement缺pointer，被原Store严格拒绝；新fixture明确指针后通过。

自有正常链曾在成功读图/保存后，用JSON.stringify全文包含原多行body作错误断言，改新脚本为解码工具JSON逐字比对后通过；另一次fixture10秒Host启动超时保留，原因NOT_PROVED，随后同一最终脚本用全新隔离根成功，不将原超时抹成PASS。回退初探针误将原文content200作JSON解析，另版按原文读取后通过。以上原脚本/stdout与新的事实分开保留；不把fixture错误冒称产品RED，也不删失败。

## 四原则、接缝与限制

Host仍核环境/当前来源资格、owner/run、版本/预算和文件；业务内容接受与分析路径留原Agent。原Pi承担会话/工具/native；本次没有第二Runtime、SDK对象改写或新增分析步骤/普通读取审批。原Graph无需外派grant/claim，人工离线fixture准备只是工程验证，不新增产品必做操作。81a478相对c506只改原Store atomic-save单读有界重开和报告CSS；8次inode nlink=0重开是原子rename环境竞态治理，不接受硬链接或坏JSON、不为Agent重放外部动作，不代业务判断。其并发量化实证归独立receiver，本人不冒认为己测。

IN01输入/职责已读；IN02原Host owner资格注入；IN03原公共生命周期；IN04业务判断仍原Agent/适配器；IN05本轮旧handle/跨owner/撤权实际拒绝、固定Python不接凭据/业务根；IN06无公共Interface/官方包/新内部导入例外变化；IN07本轮补足真实图Host和旧入口范围，其他无变消费者沿原9404/c506限定证据，不宣称本轮全部重跑。

macOS普通分析保护/真实设备未跑，Linux不替代macOS OS沙箱；真实账号/公网接单/模型质量/业务图采用、CI、部署和用户产品体验仍在本范围之外。AB20云端接单→手动拉取子路径由另一独立范围验收，本报告只关闭本地图子路径缺口，不以HTTP200、模块存在或工程PASS宣称整体经营/产品验收。
