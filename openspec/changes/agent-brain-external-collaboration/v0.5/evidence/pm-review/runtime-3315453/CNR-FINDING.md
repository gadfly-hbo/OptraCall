# CNR-P2 · legacy ready 与 task 范围关闭占用不同步

固定 `331545370bd75e8dd5004a3d969a6bba28a19c99`，相关实现与ef相同，本发现不是52/331引入的新Runtime变更。严重度P2；结论为已证可执行公共生命周期窗口，与ef实际HTTP失败相符，但不冒称已经记录到历史失败瞬间的具体domain occupancy或唯一成因。不能将其笼统归为时限失败，也不能据单次串行通过抹掉原FAIL。

冻结CNR08要求：“旧操作正常结束或按原生命周期明确停止且收尾可证后，才切换对应 owner。”

源因果：

1. `verification-sessions.ts:296` legacy initial的finally执行`await domain.close(ref)`；此前record已写completed。
2. `agent-sessions.ts`正常idle资源关闭时，slot.resource被移入closingResources，只有busy/未知清理才closeBlocksOwner=true。`busy(ref)`只看slot/operation/opening/agent/pendingUI及closeBlocksOwner，所以正常idle close未结束时可能false。
3. `verification-sessions.ts:403` legacyState逐record读取domain.busy(ref)及保存状态；这些为终态时transition可ready。
4. 同文件`:165`新review准入则用domain.busyInScope按task检查；该公共查询包括所有closingResources。因此同一窗口新POST仍按原guard返回session_busy。

独立 `cnr-public-close-probe.ts`只用原createAgentSessionDomain/open/close及其公开synthetic-runtime工厂（不加载/改写官方SDK），把close Promise作为显式barrier；createAnalysisReviewTransition沿原legacyState公式读取。实测close未完成时`recordBusy=false/taskBusy=true/transition=ready`；release且awaitclose后两busy均false。没有增加产品队列、改guard或以sleep制造业务完成。

ef全量原保留合成Host回执run-fU7tCK实际读回：3模型请求；旧verification completed200→transition ready200→preview200→新review POST409 session_busy，正好是失败行195。其摘要和原receiptSHA在cnr-historic-receipt-summary.json，未公开完整Provider/native。实际Host当时未直接记录两个domain busy值，因此保留因果限定。

不建议仅在fixture等automatic/status：该GET只读projectSessions，不能观察independent-verification关闭；preview同样不检查此task-wide domain closing。反复新POST直到不busy会掩盖ready合同，不能把它当作首个POST202的原断言已保持。

建议最小状态修正是让legacyState的busy同时采用已有公共`domain.busyInScope({projectId}, record => record.taskId === taskId && record.mode !== 'conclusion-review')`，保留原preparing/running/UNKNOWN及全部现有admission guard。这样只是等待既有public occupancy真正清空，不重放UNKNOWN、不另造Runtime/清理、不给新权限。永久回归应包含关闭barrier时仍waiting、release后ready及第一个明确新review202。此处仅建议，复核者未实施修复。
