# c506f9f 运行时增量及公开副本独立读回

复核者 `/root/v05_3459_runtime_review`；产品候选 `c506f9fe1dab3b521c86e78ebd2e5fb181dc8d0c`，归档候选 `9e094909c6eb52a86c98f735ed7eb8554b3601f4`。相对已独立实跑的 `9404b2ecf96c1941f0ba3c019ce0765881911701`，本增量范围 **PASS**，原9404报告仅其限定实测范围继续适用。原3459及1098159的FAIL报告原字节保留，不重写为PASS。未将PM全量check或其他复核者结果冒认为本人实测。

## 输入与范围

此前已完整读取根AGENTS、工程规范v1.18/四原则/官方包/IN01–07、统一会话说明和固定7cc59ea的v0.5 spec/tasks/Demo源码/指南，从规格导出预期，正常runHost真实链及独立反例已有原报告。本轮核对这些输入与9404逐字节无差异，重读四原则、IN01–07及spec§6/§7/§8的云端终态、Agent业务核验与UNKNOWN/额度条款。只写获准隔离证据根；detached c506源/测试/冻结三件tracked零修改，唯一untracked为PM依赖目录链接。无真实账号、模型、业务、设备、出站或远端写入。Node25.9.0、Linux x86_64。

`source-equivalence.json`给出实际Git差异：Agent源码、公共会话、原Agent port/resume、Skill reader/catalog、原交付文件读取、所有Extension、依赖与边界检查均无变化。本轮不重复无影响的完整长链；原runHost→原Store/Skill→标准本地MCP→官方Pi→原报告、原native交付正文/文件分块→review→原报告、proposal零grant/work/发布和R1–R3/N1/N2修正证据沿原9404矩阵适用，不宣称在c506重跑这些全部链路。新增UI的视觉、焦点、实际点击由独立UI范围验收，本人不替代。

## 运行时增量实测

独立 `gate-probe.ts`直接调用产品ExternalDispatch与隔离ExternalWorkStore，未复用作者fixture/断言：四种同revision verified云终态accepted/rejected/expired/cancelled允许记录内部继续，同一窗口仍429，25小时后必须创建独立新grant/work，旧发布历史保留；unproven、错revision、delivered三种仍409 active；verified终态但发布UNKNOWN在25小时后仍409 pending_verification且历史原样；仅本地accepted业务核验无云落账时不会释放外派槽位。9个场景全部断言通过，网络/Provider调用0。

实际运行 `node --test --test-concurrency=1 tests/external-dispatch-v2.test.ts tests/external-cloud-preserve-host.test.ts`：27/27 PASS、0SKIP、exit0。其实际Host→原连接器→合成loopback GitHub形状路径证明classic protection404保留类型并继续核对有效rulesets，可信通过后拉取和保全实际完成；403权限错误不被当成缺策略，也不进入rulesets绕过。这是收窄增量回归，不能替代原完整runHost链。AST实际扫描当前源得到0边界违规；完整官方包物理路径检查在本依赖symlink布局下仍不可独立宣称通过，沿原报告限制，由PM独立实体安装校验负责。

## 四原则与IN01–07增量

Host新增门禁核的是work/revision、云证明、外派额度/UNKNOWN与权限事实，不代Agent判断接受条件或编排分析步骤。原ReviewDecision仍由原Agent决定；本地accepted不是云端控制已落账的证据。chooseInternal只记录工作方式，不启动或取代原Agent；正常原Task聊天/原工具链未改。新外派仍需人的新范围授权，普通读取无需逐项审批。UI目录filter使用原SemanticQueryInput.kinds在原权限/分页前筛选，首读及续页同种类，无新增读取或执行资格；当前11种原Target均明确分配到分析/语义，all沿原默认。

没有新增SDK导入、会话管理、Runtime/运行循环、原型或方法覆写，没有改官方包/依赖版本。IN01输入与界面合同原位；IN02原Host注入/owner不变；IN03公共生命周期不变；IN04业务判断仍留Agent和原适配器；IN05连接器typed404不扩大credential/owner/读取范围，403不绕过；IN06无公共Interface变化或新内部导入例外；IN07受影响门禁/连接器实际正反例已跑，未变化消费者以前次9404真实链证据适用，不宣称所有历史消费者本轮全部重跑。

## 从Git对象读回持久证据

初次在c506读回发现manifest37件仅35可访问，缺两份AST `.log`，`readback.json`保留此真实失败。PM随后仅补归档，9e094909没有产品/配置/依赖/固定输入差异。本人重新通过 `git show <SHA>:<path>`取得实际对象并解析内容：37/37均可访问，每件长度/SHA256与manifest及原公开导出逐字节一致；manifest自身SHA256为 `d349b3a7442a909723c90cf3a8dd4f18eee260f7a339c2455d2fe69cd0c69c2f`。两原报告、原结果和CSV字节精确保全，实际读取runHost/MCP/proposal、R2hash拒绝、R3重组hash与N1修前/修后事实，非仅列hash。证据在 `readback-9e0949.json`。

另对持久 `original-runtime-3459/COPY-INDEX.json`列出的13件逐一从Git读回，与原隔离目录和索引字节/hash全匹配；实际读原报告、result与R1来源facts，结论仍FAIL，R1/P1、R2/P2、R3/P2及O1 NOT_PROVED保留。原manifest不代表私有原始native/Provider/运行根都已公开，COPY-INDEX明确仅13件必要合成材料。证据在 `original-3459-readback.json`。

公开持久目录：`openspec/changes/agent-brain-external-collaboration/v0.5/evidence/pm-review/runtime/`；原3459在相邻`original-runtime-3459/`。本报告及附件为新核验，不更改这些原报告。

## 未验边界

本轮未跑真实模型/账号/业务/设备、公网GitHub/真实云接单、macOS普通分析sandbox、缺获准S3 fixture/固定Python的两项真实图Host、浏览器视觉/点击、旧二进制回退采用、CI/部署及用户产品体验。原9404报告的全部限制继续保留；全量check、官方安装归档校验及其他独立方证据分别归其实际执行者。
