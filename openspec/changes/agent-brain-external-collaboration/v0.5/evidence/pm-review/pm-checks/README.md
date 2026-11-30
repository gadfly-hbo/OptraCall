# PM 原检查与修后回归

全部材料由 PM /root 保管，COPY-INDEX 逐件记录原路径、字节、SHA256；仅白名单合成测试 stdout／状态／官方原包完整性与受控因果探针，不含原始 native、Provider messages、凭据、私有配置、运行数据根或依赖二进制。真实账号／模型／业务／设备未运行。

原3459完整检查FAIL、81完整FAIL和ef完整FAIL分别保留，原源串行通过不覆盖原FAIL。ef末轮为诊断运行：MC01启动失败后provider监听泄漏，经明确记录的唯一失败worker清理才结束；进程、socket事实与动作单独存档。两次更早中止的完整检查只按已存状态判定未完成。

MC01故障探针只延迟测试自己的Host child、没有载入／改写产品SDK；原3459在10秒失败后持续挂起，修后331同样保留10秒失败但自然退出。green字样仅代表清理性质得到验证，真实正常MC01另有通过日志。

CNR初版synthetic callback／adapter错误及其日志保留，它们不是有效产品反例；legacy-close-state-attempt-notes解释首次red/green边界。正确red-2稳定重现关闭中的原缺陷；1544后来仍有live-idle反例（legacy-live-idle-red），e53修后69项65通过／4原平台跳过。独立报告见相邻runtime-1544fb1和runtime-e53ddef，不把单组绿色称作全产品完整通过。

最终模态回归使用原准确读取与文件保全端口。reader-modal-ui-final是ad9源前的完整未提交实现、67项通过，build-reader-modal-final同一实现构建通过；它们不是最终fixed SHA构建。bde后的独立真实浏览器构建、最终完整check与CI分别记录，不能由本目录推断。d53完整check第一门禁因新测试不在公共域注册属主中失败；不放宽checker，回归完整块原字节迁入既有agent-sessions测试属主后边界及69项通过。

bde3de6完整check已在专用物理node_modules工作树自然结束：4355总／4155通过／1旧320px断言失败／199条件跳过，exit1。原log及result已复制，不把新310px原断言及67目标通过当完整绿；最终实际head完整CI待PR后执行。本公开包不是当前工程完工凭证。

原始失败stdout含断言缩进空行与npm结尾空行；初次git diff --check如实报告这些格式（未判通过），未修剪证据字节。此证据目录仅对*.log关闭Git空白格式提示，源码／测试／规范与CI选择逻辑不变；COPY-INDEX哈希继续严格校验原日志。

后续83件复制清单增加冻结输入Git字节读回、四处仅末尾LF清理事实、310px回归与root实际查看记录。final-source-whitespace-check.log是清理前四个多余末尾LF的失败原输出，不能按其文件名当最终绿；清理后源码／测试／规范范围排除不可改历史evidence的git diff --check实际通过。全历史第三方／stdout空白保留，并未宣称整仓所有原证据通过空白格式检查。

最终COPY-INDEX共85件，bde原输出及结束状态均在repairs；无失败worker清理。独立bde清洁build/实际UI身份在相邻ui-bde3de6包，不能将npm check因测试失败未执行的build改称执行过。
