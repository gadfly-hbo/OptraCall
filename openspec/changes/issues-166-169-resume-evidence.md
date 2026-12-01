# #166 / #169 恢复集成证据索引

2026-12-01 · PM Codex /root。用户本会话要求“#166 #169前面阻塞无法合并，现在可以了”，已记录为继续集成、CI和代码合并授权。此分支只存独立复核报告、合成测试原文、真实产品截图及其元数据；不是产品交付版本，不替代实际head或main CI。原两工单的最终状态及截图确认以同Issue回执为准。

| 工单 | 受审产品候选 | 原候选及整合基线 | 固定证据 |
| --- | --- | --- | --- |
| #166 / PR172 | a9a0e97c50e39e65ca583c9899183f6b99e3a16b | 原1f7a763 + main418e9f4（#171已修） | [独立整合报告](issue-166-cloud-receiver-init/evidence/resume-main-418/review.md)、[manifest](issue-166-cloud-receiver-init/evidence/resume-main-418/manifest.json) |
| #169 | 6480471dda0b62c8f1ad8012bfe4dc53357abf82 | 原60140d7 + 同main418e9f4 | [独立完整候选报告](macos-tmp-native-history/evidence/resume-main-418/report.md)、[manifest](macos-tmp-native-history/evidence/resume-main-418/manifest.json) |

#166本轮独立188+1+1项分组通过，类型/边界/高危审计通过，原UI代码/API/DTO和生产bundle与原715截图输入一致，核定原用户截图确认7305356144可沿用。新head全量Check46651983504当时进行中，不把局部通过写成全量通过；真实GitHub首登→ready仍NOT_RUN，使Issue保持Open。

#169本轮独立23项相关和5项spawn检查通过，2项真实Mac按平台SKIP；Linux原Host/官方SDK/合成Provider已完成同一Task的建议准备、声明交付、Host重启、原草稿/native/报告保全、坏JSON拒绝和准确测试字节恢复，零外部业务请求。14张真实产品与6张冻结Demo图由screenshot-manifest分类，不能混用。真实产品构建6480471、dirty=false，截图时间/视口/运行身份见ui-results。辅助file://读取Demo失败原log保留，专用HTTP渲染后成功，不伪写原脚本整体PASS。用户PR前截图确认及新head/main CI尚待同Issue后续回执。

PM已实际展示#169的正常恢复1440、未知状态拒绝重发1440、窄屏草稿390、原Agent建议1440及报告工作台1440；合并授权不替代这组图片的明确确认。确认结果由同Issue记录；不能因本索引存在便推定已获确认。

两单的#171审计阻塞已在精确整合安装上解除，cross-spawn7.1.0，Pi/Pi-MCP/Pi-AI1.4.0、MCP1.32.2保持原包。官方Pi CLI/rpc bundle内嵌旧实现与minimatch中危限制继续保留。真实GitHub平台/实际Mac/真实模型/业务与设备采用没有发生，不从合成结果推断通过。原FAIL/UNKNOWN/SKIP、缓存和辅助脚本偏差原文保留。

平台专有验收未完成与代码合入分别记录，工单须保持Open。已有合并授权内的代码交付仍须先满足适用独立复核、截图确认和actual-head CI，再squash并核main push CI；不为缺平台回执发明新权限，也不撤销原平台验收。

证据均为本任务公开源码、官方依赖或明确隔离合成材料。PM为保管责任方；原工作树/复核目录/原始记录不清理。原始.log/.txt按字节保留，格式空白不得美化成不同原文；Markdown/JSON及manifest另行校验。脚本中的独立路径/临时端口属于原复现环境，不是用户设备部署指令。

组合预验另见 [2096增量报告](macos-tmp-native-history/evidence/combined-with-166/report.md) 与其独立manifest：原648已确认的Task范围在2096实际重跑后7张同场景PNG逐字相同，UI/JS/CSS字节不变，可沿用原确认。2096/tree3b7af183是预验身份；最终同步实际main后须核树等价并分别运行最终head/main CI。此子包与原648包平行保存，不修改原648报告或图片。

用户已明确确认648所展示截图并同意开PR（Issue169评论7312308483）。#166 actual-head全量Check46651983504成功并squash到main09220f4120a50588cf2bf58c8a5873d74b05b862；#169最终实际head1ce798fe1e959bd23b981d403f628542b945705e已独立核定全树等于2096，详见[最终映射确认](macos-tmp-native-history/evidence/combined-with-166/final-head-confirmation.md)。原记录中的当时待执行保留历史；实际PR/main CI与当前工单状态由同Issue后续回执记录。

最终集成阶段：PR172与PR174均已squash，实际main为52024598549d400f12a2d693ab17897dd76f7edb，四条精确PR/main全量CI均SUCCESS；完整计数、原始日志与仍Open的平台验收边界见[集成结果](issues-166-169-resume-result.md)。本段补充当下结果，前文当时pending记录不回写。

最终新增记录2c077c04e880658ad39b92d5b5c1bcfacbb8f41f已获[独立内容复核PASS](issues-166-169-resume-record-review/review-final.md)：四条CI完整日志经独立重新获取后摘要均吻合，PR合并/IssueOpen边界准确。此后追加仅为该报告与相关JSON的逐字副本及本索引链接，[manifest](issues-166-169-resume-record-review/manifest.json)列原件映射；不把后续证据提交当作新产品版本。
