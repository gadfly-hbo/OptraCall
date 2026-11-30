# ef8b3fa 小增量及9b归档独立复核

固定 `ef8b3fa7fcefc94948e1b816c579f06b533cf723`；复核者 `/root/v05_3459_runtime_review`。仅本次小增量/归档接收范围 **PASS**，**不作总体产品或fullcheck PASS**。原3459/109 FAIL、9404/c506/81/9b限定报告原字节和适用边界保持；9b浏览器延迟accepted但交付页旧状态的FAIL也不被覆盖。

此前已独立实际读取AGENTS、工程规范v1.18/四原则/官方包/IN01–07、统一会话说明和固定7cc59ea v0.5 spec/tasks/Demo源码/指南；本轮固定Git核对输入和关键后端/Runtime/图/权限/依赖无差异。只读detached源码、测试、冻结件，tracked零修改；唯一untracked为PM同版本依赖链接。未实施产品或测试修复，无Git/Issue/PR/远端写入；工程GitHub只读接收按明确授权完成，没有产品真实模型/账号/业务/设备操作。

## 最小产品差异与验证

9b→ef只有App向ExternalDeliveryPanel传递既有dispatchNonce、Panel optional refreshToken默认0并纳入原effect依赖，以及一项因果回归。它补齐已安装Panel没有收到原native异步完成刷新信号的接线；不是新取证协议、运行循环或账本。

App原snapshot/native publish或review执行结束/run.settled/显式observe读回产生的nonce传入交付页。effect仅执行原readTaskExternalDeliveries的本地owner GET，清理时abort旧请求；原render不会轮询，变更token才重读已保存状态。没有GH pull、模型turn、授权/披露或Agent专业判断变化。optional/default0保留独立旧调用方式。Host提供状态环境，Agent继续原业务核验；复用Pi/原事件及原Store，减少返回/切页，四原则及IN01–07受影响接缝未见新增越界。原后端、Store、公共生命周期/owner/profile、图、Skill、官方包与版本无变，先前运行时41条、c506门禁、81 graph/rollback、9b DTO工程证据只在原范围继续适用，不机械重跑长链。

实际执行 `node --test --test-concurrency=1 tests/external-delivery-ui.test.ts tests/external-work-panel-v2-ui.test.ts`：38/38 PASS、0SKIP、exit0，保留stdout。新增因果回归在同一个已挂载交付页从未接受变为原账本已接受；普通render不发新GET，token变化后仅一个原delivery本地GET。App透传与Panel消费因果已查，但这仍是harness/源码核查；真实3.5秒Provider延迟、原review实际落账、浏览器留在交付页刷新效果由独立UI复核者实际验证，本人不冒认浏览器实测。作者RED历史不冒称本人执行RED。

## 两份9b证据永久副本与远端接收

固定Git对象中runtime-9b4f719 13件、receiver-9b4f719 11件（另各manifest）逐一读回，bytes/SHA256均匹配各manifest及各独立方原public-export，Git树无未列附加文件。runtime manifest为 `fe8394ae0607aae644216ba0104162fafdeec95f448d5865b8d630e57f464b3d`；receiver manifest为 `fe243be9aa3ad78bf60837ee94ccb5aaa6463e072ba67ff1b8688bab434f00ed`。

又实际调用GitHub fetch_file，固定完整ef SHA以base64远端读取两份manifest和两报告，共4件；解码字节与Git blob身份和固定本地对象相同。实际读了两报告的限定、receiver原始typed观察JSONL/停止日志/完整探针、矩阵及事实：其合成DTO读不冒称真实平台proof，原native0→0、原ledger/hash/version不变、owner隔离和56项定向测试结论仅归原执行者。runtime9b原报告也明确浏览器行为另验，没有暗升为UI完整PASS。

这24件均实际UTF8读取且无NUL，无额外二进制、原始SDK native、Provider完整请求、凭据配置、真实资料或运行目录。receiver命名raw/*.jsonl的文件实际是一条合成typed DTO事实，不是原始native；stderr只是3条正常停止回执。脚本中的假credential明确synthetic、网络替身属于自有验证夹具。必要原文永久路径为v0.5/evidence/pm-review/runtime-9b4f719/及receiver-9b4f719/，原报告不改。archive-readback.json、remote-facts.json保留每件实际接收证据。

## 全量FAIL与未验范围

本任务开始时PM明确通报：81全量4349项为4146PASS、4FAIL、199SKIP；原断言不改的同源串行复跑全PASS。ef全量仍在进行，已有不同时间窗口FAIL。上述原FAIL不能由串行PASS、38项绿或本归档PASS替代；原因保持未知/NOT_PROVED，不推断“只是超时”“产品已修”或总体PASS。其白名单原日志和最终检查/结果文档待固定后另审，本人此处未声称已读这些尚未纳入固定归档的原始检查日志。

macOS OS保护、真实账号/模型/公网平台/业务图采用、设备、数据库回退、浏览器事件/视觉、CI/部署和用户产品体验继续按各自实际执行者/原NOT_RUN边界登记。
