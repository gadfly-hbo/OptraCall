# Issue #155 v0.5 非作者运行时/原资产/原Agent闭环复核

固定候选 `3459f7650e98cc1336132b857416e6746d050055`，冻结确认件 `7cc59ea57d16848667d3f743d37c743dfb5650d1`。本子范围结论 **不通过**：已复现 R1 未选原资料可经补充理由外发、R2 已保全文件变动仍配旧摘要给 Agent、R3 合法较大元数据使正文及文件永久不可读取。正向真实链路与原失败均保留，不能用长期测试绿色替代这些反例。

复核者 `/root/v05_3459_runtime_review` 未参与候选作者工作；只读工作树 `/workspace/OptraCall-review-155-v05`。本报告、脚本、日志与合成数据仅写指定 runtime 根。未实施修复、未 npm ci/build、未 Git/Issue/PR/远端写入，未使用真实账号/模型/业务资料/公网调用。PM已单独安装依赖及构建；本人使用 Node v25.9.0、Linux x86_64、实际官方SDK+loopback合成Provider。真实图/Python/平台专有保护边界另列。

## 依据及先导预期

先读根 AGENTS、工程规范 v1.18 的四原则/官方包/IN01–07/独立复核、统一会话说明；再完整读本固定 v0.5 spec/tasks/ui-demo.html 与同目录 demo-guide，然后查候选实现和作者测试。已读实际 Issue 正文和全部38条评论，v0.3旧FAIL与v0.5授权/写入归属/作者自称PASS均只作历史证据。三冻结文件hash与确认值完全相同（manifest列全值）。图MCP工具精确搜索无可用项，按入口允许回退rg。

由spec导出的关键预期：正式runHost正常Task无需外派授权实际经标准MCP查准确原Store正文；原Skill仍沿Pi执行；Host只提供owner/profile/current-run环境与权限，不选方法/代业务判断。外发必须限确认的确切材料，新增原资料正文须决定。手动拉取与模型独立；原Agent工具能分块实际读评论/固定文件，读后由Agent判断并用原Task工具保存；保留原native、取消/暂停/busy/配置/UNKNOWN和历史兼容。

## 已证实发现

### R1 / P1 / AB07、E03、E08：补充理由可把未选原资料正文发到GitHub

`external-agent-port.ts:286`只校验reason文本长度；`:305-314`将其交给同Issue r2模板并自动dispatch。`external-work-issue.ts:189`原样插入reason；`external-publish.ts:108-115`根据包含该新reason的最新ReviewDecision重新推导模板，因此“模板逐字节一致”未保证这部分来源已获披露批准。

独立两步反例：先确认任意新字符串会出站（`supplement-disclosure-facts.json`，只证参数行为）；再用`EnterpriseMaterialsStore.readRevision(...,{readOnly:true})`取得本人先前正常runHost经MCP实际进入SDK的准确企业资料修订全文，grant的disclosures=[]且首Issue不含该正文。将准确全文放入needs-supplement reason，真实ExternalDispatch→ExternalPublisher→只记录调用的合成transport发一条r2评论，包含该原文，工具返回`published:succeeded`。`supplement-source-facts.json`记录store/material/revision/bodySHA、首发不含、先前SDK实际已读及完整出站评论；这是原资料正文披露反例，不把普通生成反馈当成新增资料。无需语义专业判断即可按准确来源/字节确认新披露。

本反例transport为合成接缝，没有真实GitHub/网络；证明产品发布适配器会放行该出站请求，不冒称供应商已真实发送。

### R2 / P2 / AB11、AB12、E06：保全后文件变化仍以旧摘要回传新字节

`server.ts:235-241`只按相对路径读文件；`external-agent-port.ts:247-262`未比对实际Buffer长度/hash，就使用ledger旧sha256/bytes与`preservation=preserved`返回。

本人正常runHost/真实SDK注册工具正向读到`ORIGINAL_FIXED_DELIVERY_BYTES_7C93`（34字节）后，仅修改隔离runtime根中的已保全文件为`CORRUPTED_BYTES_DIFFERENT_FROM_FIXED_HASH_418D`（46字节）。下一普通Task turn调用同注册`external_delivery_read`，模型真实工具结果包含新坏正文，却宣称旧hash `377de752d478245e9d40352622bd77605505ff18e88850cde0bd20a6b06d9608`及bytes34；实际hash为`2e0f7ecffaba7f99329331a06adcd5650a70f24deaec1e0c9b15597c25e6410a`。`runhost-facts.json`、provider请求、原native及原始日志留存。反例前提是保存后本地字节改变；不推导远端交付最初保存校验失败，也不把它描述为已证明外部越权攻击。

### R3 / P2 / AB12、E06：合法元数据挤掉所有正文，无法继续读取

`external-agent-port.ts:222-236`每次正文/文件响应重复全部facts等meta；`:57-59`当总长超过30000字符时直接替换成仅有IDs/hash/preservation/truncated的fallback。正文分块路径`:277`与文件路径`:262`都如此。

独立合法反例是34196 UTF-8字节v2交付评论（48条done，每条约700字符；小于64KiB，实际parser接受），Store实际保存preserved。普通body读取、明确bodyOffset=0、logicalPath文件读取三者均只返fallback，没有body/file，也没有可恢复元数据分页；19字符独有正文仍进不了工具content。`delivery-metadata-budget-facts.json`保留完整三回包。此测试使用真实parser/Store/port和合成文件reader，不冒称已过connector下载阶段；已实跑正常SDK路径确实调用该同一port。

## 需解释的实际观察（不擅自新增禁止条件）

O1 / AB15目标与native变化仍NOT_PROVED。自有正式runHost隔离探针中，项目stage从OLD_GOAL改为NEW_GOAL后，重启扫描仍对旧授权/交付自动发模型1次并settled；官方/fork改变同Task当前sessionFile后，重启又在新native发模型1次并settled。`gates2/facts.json`和两个准确native留存。taskAvailable当前仅检查归档和原配置可用（server.ts2208-2211），grant未捕获native或stage目标资格。

这说明不能从当前测试宣称“目标/native变化均已验过”。项目阶段目标是否等于AB15的目标、合法原生fork沿同Task当前指针是否允许自动续接，需要PM依据原合同解释；统一会话原合同本来允许/fork更新指针，本报告不自造“禁止任何合法fork”规则。第一轮2秒观察尚未收敛原样保留，第二轮6秒才作为上述事实依据。

配置线路变化是明确正控：同配置ID改baseUrl后，重启6秒零新模型/零resume receipt，原Task native保留，无旧模型fallback（gates2）。

## 真实正向、反向与检查

- 自有`runhost-probe.ts`沿`tests/fixtures/host-process.ts`启动真正`scripts/host-entry.mjs→main.runHost`，不是直接createHost构造器。无GitHub/WB/远端资产连接；原企业Store准确修订和固定Skill同包参考经官方McpClient/McpServer/InMemoryTransport两次tools/call进入真实SDK工具结果（clientCalls=serverHandlerCalls=2），原write_report保存内部Task报告。
- 同原owner与精确同sessionFile，外部交付工具首块8000/续块2012字符及文件实际进入模型；合成Provider选择accepted，再调用原write_report保存独立Task核验报告。native.started的userQuoteEligible=false，ReviewDecision与原项目成果分开；这是实际读取/判断协议/Task保存工程证据，非真实模型专业接受质量。
- 独立重跑9个固定候选长期测试文件：62项，59通过/0失败/3跳过，含真实runHost SAP指标/方法/企业/Studio正式来源、MCP传输故障/取消/close/late、source-reader/封闭资格、原native续接、auto=false/busy/暂停/停止/重启/UNKNOWN/外部身份、分块正文和跨Task拒绝、无官方方法覆写。
- 相邻7文件77项全通过，含公共AgentSession消费者、data-analysis真实SDK原Skill计算/自测/报告保存、战略与普通会话Skill边界、语义准确旧版本/撤回/空/不可得/分页/取消，以及v2授权/披露候选。
- 独立边界脚本通过；无候选源代码/测试/规格修改。长期测试绿色与新反例FAIL并存。自有探针为描述性记录，进程退出0表示执行完成，其JSON的FAIL是预期对照后的行为失败，不应当解释为产品PASS。

命令及原始输出索引见manifest。没有重跑作者总npm check；PM另行负责完整适用Check及官方发行归档逐文件比对。本子复核静态核对新MCP只用官方公开注册/客户端/transport，实例方法/原型无覆写；实际SDK1.4.0/MCP1.32.2包完整性使用PM共享证据，不把它说成本人重复独立下载过。

## 四原则与IN01–07

| 检查 | 本范围结论 |
| --- | --- |
| Host管环境 | 环境、owner/current-run和原Store权限继续原接缝；专业review由Agent工具触发。R1准确外发环境治理失败，R2/R3字节交付不可靠，不能整项通过 |
| Agent自主执行 | 无新增必须先查MCP/固定调用次数/方法配额；正向计划中多次查读与零资产任务原能力均可；未发现Host代算/代判通过 |
| 优先复用Pi | 原project-tasks/owner/native与公共会话占用；桥仅协议适配，无第二Agent循环/Runtime。无官方方法覆写测试和边界检查通过；原Skill计算回归通过 |
| 减少人的操作 | 内部MCP自动随worker能力装配、无需外派claim/手填端口/账户；UI默认/企业选择由UI复核，未在本报告声称已视觉验过 |

Interface v3/project-tasks普通unmanaged沿用，source-reader仅原子集、managed ordinary仅graph且Linux未实跑、sealed/fixed-input无桥。IN02/03/05接线仍由Host静态注入原port/owner，业务未拿管理域；IN04查询/保存差异留业务适配。IN06代码变动主要是project-session及MCP薄桥，agent-sessions公共生命周期源码无本期变化，边界白名单仅精确合法文件/测试，未见tests全目录豁免。IN07已跑上述公共消费者与定向取消/恢复；完整跨平台/全部消费者范围仍以PM总矩阵及明确NOT_RUN补齐，不从本报告局部通过外推全部合规。

## 未运行与平台限制（分别列出）

环境未具备：真实SemanticGraphService两个Host测试缺显式隔离S3 fixture及固定S2 Python，明确NOT_RUN，不复用未知业务配置；未验证Semantica组件采用。

平台不适用/未跑：Linux不具macOS sandbox-exec受管边界，managed ordinary内部graph MCP测试skip。没有删除断言或放宽保护；macOS/Windows实际路径未验。

范围未验：本人未浏览器亲看冻结Demo/实际产品（已完整读源码和指南，视觉由另位独立UI复核）；六用途全UI/Case返回/焦点/三宽亮暗、真实GitHub connector输出/安装workflow/存储保护/ref/真实账号、真实模型质量、真实业务、设备运行采用、旧二进制回退、PR/CI/合并/截图用户确认均非本人执行。外部下载/云端治理由云端权限复核者，不能把本人seeded交付当下载保全端到端证明。AB20两完整链不能由本子报告单独盖PASS。

逐项矩阵`matrix.csv`/`matrix.json`覆盖assigned AB01–07/11/12/14/15/17/19/20及对应spec条款，其他AB/E/D范围明确分工或未运行。证据均为隔离合成资料；由PM负责持久汇总与用户截图/后续工程门禁。
