# v0.5 准备证据索引

2026-11-29 · 保管责任：PM Agent Codex；本目录是任务工作树中的精确副本，尚未提交或推送。用户确认三件后随同确认件纳入同一 Issue 的固定提交；此前保留本工作树与原始目录，不销毁唯一现场。

本目录仅证明合成 Demo 与设计准备，不能证明产品、云端接单器、MCP、真实账号、模型或专业验收。旧 v0.3／v0.4 和旧两审不改写；本次未写 Issue、未部署、未开 PR。

- [PM 原型检查](pm/results.json)：最终 HTML `702fcc05…` 的 18 项实际浏览器检查通过，保存每次 HTTP 输入摘要，页面错误及外部请求均为空。[检查脚本](pm/check.cjs)使用 Playwright 与 Chromium，原本地静态入口和写入目录保留在脚本中，复跑应使用自己的隔离输出目录，不能覆盖原证据。
- [PM 关键画面](pm/screens/)来自最终重跑；`smoke-claimed.png`、`manual-390.png`和`results-before-reason-text.json`是最终原因文案修订前的原准备观察，不用来冒充最终完整检查。目录不包含真实运行产品截图。
- [非作者文本最终报告](independent-spec/final-report.md)、[逐项矩阵](independent-spec/final-matrix.md)、[原因文案增量](independent-spec/pending-reason-increment.md)及[准备元数据增量](independent-spec/final-preparation-metadata-increment.md)分别覆盖其固定输入；原 NEEDS_REVISION 与中途缺口均保留。文本复核未浏览实际画面或测试真实产品。
- [非作者 UI 报告](independent-ui/report.md)、[109 行矩阵](independent-ui/matrix.tsv)、[原图阅读记录](independent-ui/viewed-images.json)、[冻结标记](independent-ui/READ_ONLY_AFTER.json)：实际 Chromium 三宽亮暗和关键交互。132 张原图保留，复核者实际查看 43 张；原发现与修后复核分开，验证器定位／日期口径错误见其分类记录。
- [旧输入保全](pm/old-input-preservation.json)、[只读远端核对](pm/final-readback.json)分别记录原件身份和最终远端观察。

接收方 PM 已实际读取两路报告、矩阵及必要原图（包括最终领取快照、云端接收/本地保存时间、按时晚拉取的准确待处理原因），并核对复制文件逐字节相同；源文件只读，证据可由本目录相对路径访问。最终 UI 报告摘要 `a76441b9…`，三件摘要见上级[确认清单](../../confirmation-manifest.json)。

`.gitattributes` 仅对列明的原始浏览器捕获保留尾随空白，不改字节或放宽产品检查。[完整字节清单](manifest.json)覆盖本目录全部文件（清单自身除外）。绝对 `.local` 路径是当时运行身份，持久副本按此索引访问；下载确认包仅含确认件和预览，不包含全部原始证据。
