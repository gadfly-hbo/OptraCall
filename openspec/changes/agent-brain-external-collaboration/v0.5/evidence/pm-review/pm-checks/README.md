# PM 原检查与修后回归

全部材料由 PM /root 保管，COPY-INDEX 逐件记录原路径、字节、SHA256；仅白名单合成测试 stdout／状态／官方原包完整性与受控因果探针，不含原始 native、Provider messages、凭据、私有配置、运行数据根或依赖二进制。真实账号／模型／业务／设备未运行。

原3459完整检查FAIL、81完整FAIL和ef完整FAIL分别保留，原源串行通过不覆盖原FAIL。ef末轮为诊断运行：MC01启动失败后provider监听泄漏，经明确记录的唯一失败worker清理才结束；进程、socket事实与动作单独存档。两次更早中止的完整检查只按已存状态判定未完成。

MC01故障探针只延迟测试自己的Host child、没有载入／改写产品SDK；原3459在10秒失败后持续挂起，修后331同样保留10秒失败但自然退出。green字样仅代表清理性质得到验证，真实正常MC01另有通过日志。

CNR初版synthetic callback／adapter错误及其日志保留，它们不是有效产品反例；legacy-close-state-attempt-notes解释首次red/green边界。正确red-2稳定重现关闭中的原缺陷；1544后来仍有live-idle反例（legacy-live-idle-red），e53修后69项65通过／4原平台跳过。独立报告见相邻runtime-1544fb1和runtime-e53ddef，不把单组绿色称作全产品完整通过。

最终模态回归使用原准确读取与文件保全端口。reader-modal-ui-final是ad9源前的完整未提交实现、67项通过，build-reader-modal-final同一实现构建通过；它们不是最终fixed SHA构建。bde后的独立真实浏览器构建、最终完整check与CI分别记录，不能由本目录推断。d53完整check第一门禁因新测试不在公共域注册属主中失败；不放宽checker，回归完整块原字节迁入既有agent-sessions测试属主后边界及69项通过。

当前bde3de6完整check正在专用物理node_modules工作树执行，运行中日志未复制；结束后补原输出及准确状态、更新清单。本公开包不是当前工程完工凭证。

原始失败stdout含断言缩进空行与npm结尾空行；初次git diff --check如实报告这些格式（未判通过），未修剪证据字节。此证据目录仅对*.log关闭Git空白格式提示，源码／测试／规范与CI选择逻辑不变；COPY-INDEX哈希继续严格校验原日志。
