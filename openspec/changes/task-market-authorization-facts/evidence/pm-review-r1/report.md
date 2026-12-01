# Issue167 PM 首审：退回一次修正

2026-12-01 · PM Codex /root。审核对象为领取方交回的完整候选`eb013967f3ad826c7d22fecb764062c1b43f9c29`，代码候选fb99a0d。远端分支SHA已核一致。最新main已为`418e9f4e2a1451172d3b575dec84a13aeea437ba`，#171已通过PR/main全量CI并关闭；本候选仍基于07c038d，尚未整合修复。

**结论：首审不通过，按同Issue流程退回原领取方一次R1；未开PR、未合并，也未接手修改产品实现。** 原报告、原PASS/FAIL/SKIP与交回记录均保留。此为PM因果审核，不是最终完整独立验收或用户UI确认。

## F1 · P1：准确仓库事实没有成为用户确认与发布的共同门禁

位置：`src/host/external-dispatch.ts:383–384`、`:571–576`。约束来自Issue验收首条及spec R1：确认/发布时发生实质变化必须失效原确认、重新展示，unknown不得猜private，不得外发未经准确披露确认的内容。

### 反例A：预览private，确认时public，旧确认仍可发布

通过真实ExternalDispatch/ExternalWorkStore/ExternalPublisher公开入口（仅注入合成可信连接、仓库事实与记录调用的合成GitHub transport）：

1. `repositoryFacts()`返回private，代表用户实际看到并确认的预览。
2. 确认前仓库事实变public；提交的仍是所展示的private。
3. authorize不拒绝、不要求重确认，直接把输入改为public并创建授权/工作。
4. publish复核到public，与已被改写的grant相同，于是成功出站一次。

实际日志：`displayed=private, submitted=private, recorded=public, publish=succeeded, outbound=1`。客户端不能自报事实不等于可以悄悄扩大其确认范围。`App.tsx:1383`的onAuthorized直接关抽屉并提示原Agent自主推进，流程没有第二次强制披露确认来补这个缺口。现有单测反而把private提交被自动改记public当作成功正例，漏检确认边界。

### 反例B：unknown保持unknown即可发布

同公开入口注入持续unknown：authorize记unknown，publish读unknown；因为只比较两值是否相等，实际仍`publish=succeeded, outbound=1`。旧已核验连接缺search_repositories、403、断线等路径都可能得到unknown。它们当前不是“拒绝外派”的fail-safe，不能把未知记录可读等同于允许新外派。

### 修正验收

- Host仍是事实源；确认携带的已展示事实与新读取事实不符时拒绝原确认，在原错误/重试/重确认路径重新展示；不能静默改成public再沿用旧确认。
- 新v2授权/发布在可见性未知、事实读取失败或所需能力未核验时不得出站；缺少事实seam也不得成为新v2发布绕过。保留旧unknown/legacy台账的可读性，不删除/改写历史。
- 确认变化/读取失败不得创建有效外派授权/工作或占额度；publish拒绝不得预留publication或调用transport。private/public稳定准确确认的正常路径仍各出站一次。
- 回归需覆盖预览→确认、确认→发布两阶段的private↔public、known↔unknown，客户端伪填、403/旧能力表，以及原零摘录、取消零出站和未知副作用保护。
- 旧连接缺能力需给出准确原因与沿原连接核验入口的恢复提示，不能继续标“已核验”却让用户猜如何恢复，也不能自动扩大冻结权限。

## F2 · P2：上一轮失败被当成本轮失败

位置：`src/host/external-agent-port.ts:407–419`、`src/host/ui/external-proposal-state.ts:51–54`，UI文案`TaskWorkModeCard.tsx:111–112`。

用真实`createExternalAgentPort`在`previous-run`调用propose制造结构化失败，再将原toolResult交给helper，当前`lastRunRequestId`为一个未调用propose的新运行。失败payload没有request/session/toolCall身份，helper错误分支也不检查本轮身份，直接返回failed。UI因此显示“本轮外派建议未准备成功”，而本轮根本尚未准备。

实际：`failedRun=previous-run, currentRun=new-run-with-no-proposal, actualView.state=failed`；预期当前应为未准备，旧失败只作为真实历史保留。原单“本轮成功/失败/未准备及旧建议”要求尚未闭合。

修正：复用原context/native稳定请求身份关联失败与成功，不能新造运行权威或推断业务内容；旧/无可验证请求身份的错误不得冒充本轮失败。补旧失败→新轮未准备、同轮成功后失败、失败后同轮修正成功、旧成功和跨任务/迟到结果正负例，保留原会话、消息和错误历史。

## 实跑与证据

Linux Node25.9.0工具链，清洁`npm ci --ignore-scripts`成功。作者三项新增测试文件实跑26/26、0FAIL/0SKIP；它们的绿色不能覆盖上述反例。PM额外三个验收反例均失败，分别对应F1A、F1B、F2，没有改产品/测试源码来复现，也没有真实GitHub/模型/账号/业务访问。

- 原始输出及退出码：[manifest](manifest.json)，`gzip -dc counterexamples.log.gz`可读完整结果。
- 可复现源码：[privacy-confirmation.test.ts.txt](privacy-confirmation.test.ts.txt)、[old-failure-state.test.ts.txt](old-failure-state.test.ts.txt)。固定候选根下创建`.local/pm-review`，将这两个txt分别复制为同名去掉`.txt`的测试文件；运行`node --test .local/pm-review/privacy-confirmation.test.ts .local/pm-review/old-failure-state.test.ts`。其中导入路径按该位置编写，fixture只使用真实公开产品入口。
- 定向原命令：`node --test tests/external-repository-facts.test.ts tests/external-proposal-state.test.ts tests/external-dispatch-facts-ui.test.ts`。
- 未重复跑无关全量检查、未做PM浏览器视觉最终验收、未展示用户截图；本次有已复现核心缺陷，不进入PR/合并阶段。原领取方UI和独立报告保持其历史范围，不被改写为已覆盖本次缺陷。

## 续修边界与交接

R1从原交回候选eb013967继续，保留原分支/候选与证据，再整合届时最新origin/main（当前418e9f4），不能从新main丢弃原候选重做。保持#171的cross-spawn7.1.0覆盖及其并发测试修正，Pi/MCP版本与官方包不改，审计阈值不变。按R1范围重验原受影响路径及完整检查，重新交回并停写；真实平台联调、设备和真实模型权限仍未授予，NOT_RUN保留。

继续已确认的错误/恢复/重新确认交互；若有实质新设计，先补适用Demo交PM/用户确认再实施相应UI。修正后PM再组织完整非作者复核和真实截图展示/用户确认，门禁齐备才可开PR；本次不要求尚未创建的PR提前有CI。

PM记录分支只新增本目录的审核材料，不是新的产品交付候选；原执行者按同Issue R1领取/返工回执明确写入归属后续修。PM释放本轮审核归属，不代其开始产品修复。二审再按工程规范终审/接手规则处理。
