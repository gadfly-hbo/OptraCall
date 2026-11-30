# 1544fb1 实际helper、CNR交接与残余关闭窗口独立复核

固定 `1544fb14c3f970825b533e60243ddea837b35658`。复核者 `/root/v05_3459_runtime_review`。结论：**CNR-P2仍OPEN，当前不能通过该完整收尾合同或总体验收**。原active-close窗口已修；实际helper探针又证明pre-close窗口。65PASS/4SKIP与正常首POST202保留，不能覆盖新反例；331原OPEN报告原字节不改。

本轮只读固定detached源/测试/冻结输入；只有PM依赖链接untracked，未修实现/测试、未Git/Issue/PR/远端写入，未用产品真实账号/模型/业务/设备。此前已独立完整读取根规则/统一会话/四原则/官方包/IN01–07/固定v0.5三件和CNR08；本轮核实际helper/公共close/legacy finally/原准入guard。无SDK、第二Runtime或公共Interface更改。

## 已通过的部分

readVerificationLegacyState现在是实际业务helper；原接口直接转调。它经原Store读取legacy记录、原public domain.busyInScope按准确project/task/旧mode检查closing，并保留逐record状态/UNKNOWN。prepareReview原guard、transition原机制没有放松，未加POST重试或持久新标志。它是环境资源状态读取，不选Agent方法或代业务判断，四原则/IN接缝结构无新增越界。

本人直接调用新helper，接原公共domain及真实transition，以显式synthetic close Promise作barrier，完全未改SDK/产品对象。close进入后transition确为waiting/legacy_running，release后ready；其它task/project/new-contract closing不串入当前legacy，UNKNOWN保持legacy_cleanup_unknown，模型及命令调用0。此处是公共API合成资源语义证明，不冒称真实SDK关闭故障。

本人原封执行五文件verification-legacy-close-state、conclusion-review-handoff、conclusion-review-transition、conclusion-review-sessions、agent-sessions：69项=65PASS/4既有平台SKIP/0FAIL，exit0。原CNR自然完成实际Host/SDK回执也实际读回：4个合成模型请求，preview200后首个新review POST202，最终completed；无POST重试。原UNKNOWN/stop/new-mode/历史保全断言未改。

已实际读author修正记录和red-2：首轮callback签名错、adapter缺startCommand/managementPorts及typecheck FAIL保留，不算两个有效RED。合法red-2确为两因果FAIL（ready≠waiting、实际oldtask busy=false≠true）；自己的65PASS日志另留，不继承作者摘要当实测。

## 残余P2：close开始前的收尾空窗

实际helper-phases-probe.ts在同一旧completed记录上，先用原public open并结束public withSession，再在close尚未调用时读实际helper：resource仍live=true，而refBusy=false/scopedBusy=false/helper.busy=false，transition=ready。随后没有新任务/模型/命令，只启动同一旧资源close，transition反而成为waiting；close resolve后才稳定ready。该脚本exit1及事实原样保留。

生产legacy initial在withSession完成后，finally还先await writes、eventFile.close，再开始domain.close；此处存在可调度的pre-close窗口。新增busyInScope只覆盖已加入closingResources的阶段，不能覆盖“原lease已完成但旧idle SDK仍live、close尚未开始”。因此未完全实现CNR08“收尾可证后才切换”，仍可能让ready后首POST看到随后启动的旧close并409。历史ef瞬间没有直接记录此phase，不把本反例当作原HTTP409唯一成因；但新helper允许此状态是确定事实。

建议最小补齐：在legacy记录的busy判断同时使用原public domain.live(ref)，配合scoped closing，或在原lease释放之前完成原close；前者只扩同一只读状态投影，现有接口已有live，不建新Runtime/队列，不改guard/UNKNOWN、不重放POST。应有pre-close live→closing→resolved三阶段回归，前两阶段均waiting。复核者仅提出建议，未实施修复。

## 原证据与其余边界

runtime-3315453在本固定Git对象23/23+manifest均与原public-export/manifest bytes及SHA精确相同，原CNR-P2 OPEN result和报告已读、未回写。manifest为dfc1b4900d43cc8de6122b27059cedfbf44b49a5abfe2152a9a09bfc08ec5f90。旧fullcheck FAIL、自己的旧分类器FAIL和故障startup FAIL均保存。

原backend/localMCP/graph/Skill/原native等无变化部分只沿之前限定证据适用。当前UI另有非作者报告的内联预览偏离冻结modal等5FAIL，PM正修且不属本复核实测；不能借本CNR绿色或前次UI范围PASS宣称总体通过。完整新check、固定PM日志/结果文档、真实浏览器/用户门禁、macOS/真实平台/专业及设备采用均分开等待实际版本证据。
