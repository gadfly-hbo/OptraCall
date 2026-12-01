# #166/#169 最终记录增量复核

**PASS；未发现阻断。** Codex /root/issue169_final_review，2026-12-01。固定受审记录提交：2c077c04e880658ad39b92d5b5c1bcfacbb8f41f，/workspace/OptraCall-166-169-evidence，HEAD吻合且clean。

本次仅只读复核886316e→2c的9文件记录增量及远端实际CI/合并/工单事实；未改源或公开记录，未运行产品测试、截图、构建或依赖安装。全部新报告/JSON仅在/workspace/issues166169-record-review。

## 九文件与原件

增量准确为4份完整CI gzip、2个CI manifest、集成结果、证据索引追加、原review-886316.md副本。路径全部位于openspec/changes，没有产品代码、测试、配置、依赖、构建输入、规格或验收要求变化。旧886包的106份原件及PNG结论不被本次修改。

逐份验证：
- gzip压缩长度/SHA256、解压长度/SHA256全部与manifest一致；mtime=0。
- 解压UTF-8日志是LF、恰一个末尾换行；计数、full scope、精确完整head与构建短SHA全部吻合。
- 重新通过GitHub连接器获取四个job的完整解码日志，按manifest声明的CRLF→LF及恰一个末尾换行处理后，UTF-8字节数与SHA256分别完全相同。没有归档删节或日志替换。记录只承诺这种规范化后的原文，不冒称原网络字节从未变化。
- 复制的review-886316.md与/workspace/issues166169-record-review/review-886316.md逐字节相同，保留末尾空行。全diff --check仅对此副本给“new blank line at EOF”警告；新写的索引/结果/两manifest单独格式检查退出0。原件空行不是应修阻断，不为美化而改原文。

本地摘要验证在final-ci-local-verification.json；远端run/job/步骤及重新获取的日志摘要在final-remote-ci.json。

## 四条精确CI独立读回

| 工单/阶段 | run / job | 远端head / event | 全量计数 | 结果 |
| --- | --- | --- | --- | --- |
| #166 PR172 | 46651983504 /142658280513 | a9a0e97c50e39e65ca583c9899183f6b99e3a16b /pull_request | 4374 tests/4174 PASS/0 FAIL/200 SKIP | completed/success |
| #166 main | 46657530364 /142677903879 | 09220f4120a50588cf2bf58c8a5873d74b05b862 /push | 同上 | completed/success |
| #169 PR174 | 46658168466 /142680171385 | 1ce798fe1e959bd23b981d403f628542b945705e /pull_request | 4389 tests/4187 PASS/0 FAIL/202 SKIP | completed/success |
| #169 main | 46662654450 /142696064074 | 52024598549d400f12a2d693ab17897dd76f7edb /push | 同上 | completed/success |

四个对应check job均实际读回npm ci、npm run check、npm audit --audit-level=high步骤success；原日志均scope full，并有相应实际构建。没有用#171/#166成功替代#169实际head，也没有把SKIP记PASS。

解压日志SHA256依次：
1. a2711c41f1349493e1e99bea4b72dd3e2d0d35512881bae3c96b981bcfedf26c（727829 bytes）
2. d044ccdad6c3e8bc55714fc3328c0735e51e7f562fbbffecc56894d6103961ff（728844 bytes）
3. 22bab768dd824ed370031deb6ebfbcb1c27e579c1c32498b01fcb7a53534c8d1（729270 bytes）
4. 0ca0b1ffeedd5affde4b1bb5998e1bd3d867c4fab506176b5e2e38643134b3e0（729276 bytes）

## 最终映射与记录表述

已从GitHub实际读回PR172 merged、head a9、merge_commit09220；PR174 merged、head1ce、merge_commit5202459，均与两manifest和结果表一致。另独立执行全范围diff：a9→09220退出0，1ce→5202459退出0；最终5202459的tree为3b7af18325f8a4e5f3a467236270528ad2747e54。648截图→2096组合复跑→1ce最终head→5202459等价映射没有把旧图冒充新截图。

实际Git blob核对5202459：
- .github/workflows/check.yml：4f397e875fc60f06387a4495d84b9b438b44ca41
- docs/engineering-workflow.md：e86c4401d811564df962846d518c82b58a2ed438

与结果记录一致。本轮不改工作流/门禁；旧“当时pending”由索引末尾当前成功事实追加解释，没有追改旧FAIL/UNKNOWN或原受验身份。结果没有将2c证据提交写成产品交付版本。

## 真实平台与Open边界

结果及索引明确：
- #166真实GitHub issue_comment首次可信登记→产品ready仍NOT_RUN。
- #169真实Mac /tmp、/var与原Task恢复/交付专项仍NOT_RUN。
- 无设备更新/服务切换/真实模型或私有业务验证；代码squash及四CI成功不等于平台验收或工程关单。
- 保留moderate审计节点、官方Pi CLI/rpc bundle旧实现风险、原FAIL/UNKNOWN/SKIP和已知视觉差异。

本轮GitHub GET再次确认Issue166和169均Open（快照在final-issue-pr-state.json）。因此记录对“已授权代码集成完成”与“仍待真实平台验收/不关单”的区分准确，没有把未测项升级为验收完成。

## 后续纯副本归档的身份适用性

PM后续将本独立目录的报告和相关JSON原件按字节复制到既有issues-166-169-resume-record-review/，属于本次独立证据的归档副本。可通过长度/SHA256及原件字节对应核对，继续引用本次受审记录基准2c及本报告，不需重跑未变产品测试/截图、重新安装依赖或重复用户确认。

新增副本会使证据分支后续提交身份/树发生记录层变化，不能称其整树仍等于2c；应准确写“2c受审记录＋本次独立结论/JSON的逐字副本”。如只增加这些准确副本和索引链接、不改原事实/产品输入，其不改变验证结论或已确认UI。**实际产品交付仍是52024598549d400f12a2d693ab17897dd76f7edb**，证据副本提交不是新产品版本，也不替代其四条CI和平台NOT_RUN边界。

后续若改变实质结论、CI身份/计数、平台状态或原证据字节，应按新差异再核；本PASS不自动覆盖这种事实变化。

