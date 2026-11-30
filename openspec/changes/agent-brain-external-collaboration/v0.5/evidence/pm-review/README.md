# PM 接手复核证据索引

本目录保存允许公开的合成工程证据。保管责任方为本 Issue 的 PM Agent Codex；接收方为用户、后续 PM 及有权访问本公开仓库的复核者。原始 native、完整模型请求、凭据／私有配置及运行数据根不在公开包内。报告中保留的原绝对路径仅用于溯源，公开必要事实以本目录的相对文件为准；各包 README／manifest 列复制范围，不宣称未导出的私有文件已公开。

## 固定基准与结论身份

- 确认件：`7cc59ea57d16848667d3f743d37c743dfb5650d1` 的 spec、任务清单、Demo，原摘要及旧二审不变。
- 原交回：`3459f7650e98cc1336132b857416e6746d050055`，初审 FAIL 保留。
- 当前受验产品／测试：`bde3de6cdcf4da38476a91068ae42921dff7d6b3`。归档／结果后续文档与最终交付 head 另核；最终UI已限定核定；完整bde本地检查已结束（1旧断言FAIL已定向修正）；最终head CI及用户截图确认待完成，不自动继承旧结论。当前收尾总状态见 [PM状态](../../pm-delivery-status-2026-11-30.md)。

| 范围 | 持久位置 | 当前结论 |
| --- | --- | --- |
| 原运行时初审 | [原报告](original-runtime-3459/report.md)、[复制身份](original-runtime-3459/COPY-INDEX.json) | 3459 的 R1／R2／R3 FAIL 保留 |
| 本地资产／原 Agent | [9404报告](runtime/REPORT-9404.md)、[41行矩阵](runtime/matrix-9404.csv)、[c506增量](runtime-c506/manifest.json) | 原 Skill109反例及9404限定修后通过；不是最终全产品 PASS |
| 图与旧二进制 | [81补验](runtime-graph-rollback-81a478/REPORT-81a478.md)、[manifest](runtime-graph-rollback-81a478/manifest.json) | 正常Host／官方Semantica／标准MCP／原Pi实际链与隔离旧main只读保全通过；真实业务、macOS、SQLite回退等不涵盖 |
| 云端接单与手动拉取 | [原包](receiver/README.md)、[c506](receiver-c506/manifest.json)、[81修后完整链](receiver-81a478/README.md)、[9b只读增量](receiver-9b4f719/README.md) | 原FAIL保留；真实receiver／bareGit CAS／原connector／正常Host／原native的合成完整链与终态负例限定通过；未安装真实平台 |
| 后续运行时／清理 | [9b](runtime-9b4f719/README.md)、[ef](runtime-ef8b3fa/README.md)、[331](runtime-3315453/README.md) | 对应delta及档案读回限定通过；331的CNR OPEN保留 |
| CNR关闭窗口 | [1544原FAIL](runtime-1544fb1/REPORT-1544fb1.md)、[e53修后](runtime-e53ddef/REPORT-e53ddef.md) | 保留pre-close残余FAIL；e53独立waiting／waiting／ready与原firstPOST202限定通过 |
| 原实际UI失败 | [历史原包](ui-history/README.md)、[真实公开子集](ui-history/COPY-INDEX.json)、[引用更正](ui-history/REFERENCE-CORRECTION.json) | 原3459／109／81／9b／ef／52／c419原图与FAIL不覆盖；原完整manifest仅溯源，不等于私有包全部已公开 |
| PM检查 | [说明](pm-checks/README.md)、[复制清单](pm-checks/COPY-INDEX.json) | 原完整FAIL、因果RED／修后GREEN和夹具错误分别保存；bde完整4355项4155P／1旧320断言FAIL／199SKIP已复制，修后310定向绿不覆盖原FAIL，最终head CI待执行 |
| 最终运行时delta | [bde/5ea限定报告](runtime-bde3de6/REPORT-bde3de6-5ea3c76.md) | 11模态生命周期／AST／原测试搬运／合法预期与档案限定通过；87项原FAIL及16串行PASS分开 |
| 同交付至原报告 | [新独立单链](receiver-bde3de6-report-chain/README.md)、[源适用／文档审阅](receiver-final-delta-81a942/README.md) | bde同receiver交付→pull→原Pi真读→接受→write_report→原Task持久读回；不拼接81/9404为同次实跑 |
| 最终UI | [独立报告](ui-bde3de6/final/report.md)、[171矩阵](ui-bde3de6/final/matrix.json)、[165件manifest](ui-bde3de6/manifest.json) | 158限定通过／7N/A／6NOT_RUN，0未关闭确定UI差异；三宽亮暗及关键失败重拍，限定源适用明确 |
| 实际展示／后续交付 | [PM实际展示原图](root-shown-bde3de6/README.md)、[24图事实](root-shown-bde3de6/VIEWED.json) | PM已实际view并输出24原图；尚无用户候选特定确认、实际PR head Check／main push Check，当前不得据展示自行开PR或结案 |

最终固定候选接收补件：[非作者332条内容审阅／7必要远端GET](runtime-final-handoff-040fd5a/README.md)、[receiver原包与3必要远端GET](receiver-final-handoff-040fd5a/README.md)、[PM五件实际远端读回](pm-final-handoff-040fd5a/README.md)。这些只追加接收事实，不将原FAIL、用户确认或CI改为通过。

`.gitattributes` 禁止归档证据换行转换，保留 CSV 等原字节摘要。原始清单与本次复制清单分别保存，已发生的 FAIL／中间错误不会因后续修复被改为 PASS。全量命令、退出结果和必要诊断输出将在完成后补入 PM 检查目录。

本次全部实际模型／GitHub 接单平台事实均为明确的隔离合成设施。真实 GitHub App 安装、真实仓库权限／保护／运行 ref、真实账号／模型／业务数据及两台设备更新均 NOT_RUN；不属于本目录工程证据所证明的结果。WorkBuddy 自动触发和第三方资产 MCP 继续延期。
