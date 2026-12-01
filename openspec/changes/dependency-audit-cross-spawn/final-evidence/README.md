# #171 最终证据归档

2026-12-01 · PM Codex /root。产品交付是 [PR173](https://github.com/gadfly-hbo/OptraCall/pull/173) 的受审 head `a05b6b753889266117a970d47ad4544d7123bdd0` 和 squash main `418e9f4e2a1451172d3b575dec84a13aeea437ba`。两者文件树完全相同。此分支只存放后续取得的验证记录，不作为新的产品交付版本，不改变 main 的源码、依赖、CI或运行输入；工单最终结案状态与回执见 [Issue171](https://github.com/gadfly-hbo/OptraCall/issues/171)。

main 中 spec/tasks/result 保留 PR 前及首轮CI续修时的固定快照，其 result 已明确指定同Issue的后续回执为最终CI/合并/结案来源；不能将当时未勾的后续项误读成当前验证未执行，也不能把记录分支的提交写成产品受验head。

## 完整范围与结果

| 目标 / 任务 | 实际完成及证据 |
| --- | --- |
| D171-01 / S01、S03 | 用户明确“你直接接受解决171”；原诊断及audit RED保留。官方cross-spawn7.1.0显式root override，清洁npm ci，Pi/Pi-MCP/MCP三链安装解析为7.1.0，无旧npm解析嵌套实例；原基线main07c038d，唯一PM写入归属可追溯 |
| D171-02 / S02、S03 | lock仅改该包版本/官方tar/integrity；Pi/Pi-MCP/Pi-AI1.4.0与MCP1.32.2原版本、官方包字节保持。两轮独立清洁安装/五包逐文件一致，未改SDK或加载器/白名单；原及独立raw见本目录和父目录evidence |
| D171-03 / S04 | 公共spawn argv/错误/非零退出/取消，公共MCP与原Pi stdio工具调用/子进程退出、既有消费者接缝实际通过。作者88项、首次独立100项、续修后三文件44项38PASS/6既有SKIP分别保留，不重复累计为更大的测试总数 |
| D171-06 / S08 | 首轮PR CI4361项中1FAIL、audit SKIP原文保留在main的evidence。原并发测试未保证第二调用到达再释放首笔gate；最小同步修正保留精确preparing与一次执行断言。双方各自复现迟到旧FAIL/新PASS/去保护变异FAIL；生产逻辑不改；新head独立复核及全量CI均通过 |
| D171-04 / S05 | [PR actual-head Check46621154135](https://github.com/gadfly-hbo/OptraCall/actions/runs/46621154135) SUCCESS；[精确main push Check46626650386](https://github.com/gadfly-hbo/OptraCall/actions/runs/46626650386) SUCCESS。两轮都scope full，4361项/4161PASS/0FAIL/200SKIP；npm ci、完整npmcheck/build及audit(high)步骤均success。日志完整gzip附下，不把SKIP变PASS |
| D171-05 / S06、S07 | 非作者完整终审PASS绑定a05b6b7；四原则、UI/Demo/截图有依据N/A。实际head CI通过且main未变化后，按用户直接解决授权squash；合并SHA及main CI已服务端读回。工作流仍PR和main push产出Check，未改阈值。安全快进本地main，tree与受验head一致；工程结案由同Issue最终回执与关闭状态记录 |

首次及续修后完整非作者报告、必要原始输出在 [review/REVIEW.md](review/REVIEW.md) 和 [review/review-after-ci/REVIEW.md](review/review-after-ci/REVIEW.md)。报告历史原文保留其当时“CI待执行”等阶段结论，后续CI结果以上表为准。原专用复核目录及WIP/失败现场不清理。

四原则核定：Host原环境/权限/资源职责保持；Agent自主选工具保持；复用原统一Pi/MCP；用户不新增步骤。UI无新增合同/布局/默认值/状态/权限变化；测试marker只存在于合成fixture，不进入产品流程。

## 原始证据与读取

- [PR成功完整日志](pr-46621154135.log.gz)、[main成功完整日志](main-46626650386.log.gz)，`gzip -dc <file.gz>`可直接读取。
- [manifest](manifest.json)列原始解压字节数/摘要、固定产品身份及所有归档文件身份。日志仅将GitHub已解码输出CRLF归一为LF并保留一个尾换行，没有筛掉失败、跳过或警告。
- 首轮失败和作者对照的31份原始gzip在父目录 [evidence/manifest.json](../evidence/manifest.json)，已随main提交保全；两轮独立复核均实际解压各阶段全部证据核对manifest，并从GitHub读回对应固定manifest及代表性完整日志。首轮当时15份，续修后31份，不宣称两轮分别远端读取全部31份。两次独立报告和关键原文的永久Issue回执分别为 [7306656477](https://github.com/gadfly-hbo/OptraCall/issues/171#issuecomment-7306656477)、[7307508372](https://github.com/gadfly-hbo/OptraCall/issues/171#issuecomment-7307508372)。

责任方为PM；本证据只含公开依赖及隔离合成测试，不含真实模型/账号/业务资料。后续读回须核固定提交，不只确认路径存在。源码、原报告、原FAIL与独立复核自身的缓存/安装布局偏差均保留。

## 限制与回退

本次解除的是公共npm审计阻塞及产品现有独立依赖消费链，不是所有内嵌代码的安全结案。官方Pi1.4.0 CLI/rpc-entry bundle仍内嵌旧cross-spawn，root override不重写它；当前产品SDK链不调用该入口，但授权shell可主动运行CLI/外部命令，Windows CLI风险仍保留。后续官方SDK目标版本由用户指定，不自行改包/升降级/禁止Agent正常工具方法。

minimatch同一公告及Pi传播的两个moderate节点仍在，high/critical为0；不降低审计阈值。真实OptraCall Windows/Node25、Mac设备、真实模型/业务试用均NOT_RUN；官方上游Windows CI只作有限兼容证据。设备运行采用未执行。其它分支须整合修好后的main，按各自授权和剩余验收重跑CI，不因本单关闭自动合并。

移除override/恢复旧lock会恢复已知受影响npm解析及审计失败，不能作为正常安全回退；兼容异常保留候选与数据，不自动降SDK或覆盖历史。
