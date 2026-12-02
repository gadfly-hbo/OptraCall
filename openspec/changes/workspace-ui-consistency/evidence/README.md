# Issue181 证据索引

产品源C3 `6670ed4537af3b37f0e5849921e1e64a3249748c`，基线main `9cb05ba732b55413fbdb3fff095860de95cb93d0`。全部产品画面为隔离合成数据，用户经营截图未上传。

- [作者实跑/限制与复现](author/commands-and-limits.md)：108入口状态、18次草稿检查、92项既有定向回归的来源和适用范围、clean C3构建/实际HTTP身份、因果RED与原失败日志。原图及文件时间见[作者manifest](author/manifest.json)。
- [独立复核报告](independent/report.md)、[160行逐态矩阵](independent/route-matrix.csv)、[机器矩阵](independent/matrix.json)：先从固定输入导出预期，非作者实际浏览基线/C1/C3并目视原图；C1 F1/F2失败、修复复核、40项既有回归及限制分别记录。
- 独立封存包[MANIFEST.json](independent/MANIFEST.json)：466载荷／54,194,471字节；清单SHA256 `4e8ac1750c71fe1401172db9891ef71303b69e6c6f387adbebbb7ed7ad295a6f`。此目录已按其显式清单逐项复制和核hash，未复制live数据/配置/认证/cookie/数据库/依赖/source checkout。
- 顶层[manifest.json](manifest.json)封存本目录全部载荷（不包括它自身及manifest.sha256）。提交后可在仓库根执行 `python3 openspec/changes/workspace-ui-consistency/evidence/verify.py <交接SHA>`，核对实际Git对象、完整路径集合、大小与hash，不只验证本地文件。

本索引不表示用户截图确认或PR/CI/合并已执行。未验证的真实模型、外部业务联调、Mac/双端服务采用仍为NOT_RUN。子目录的旧FAIL、partial输出和驱动/环境错误原件保留，最终受验范围见报告，不把图片文件存在当作全部产品功能通过。

归档时发现仓库默认text=auto会把原CSV的CRLF规范化，原diff上下文空格和失败日志末尾空行也触发格式检查：[首次归档格式检查](archive-format-check.log)。保留CRLF后还需识别其合法行尾：[CSV行尾原检查](archive-csv-crlf-check.log)。本目录.gitattributes仅对原log/diff/csv保留字节，对log/diff保留原空白、对CSV允许标准CRLF并继续检查其他空白；不改原件来凑检查，也不影响产品代码的格式或CI标准。重新暂存后以实际Git blob核完整hash。
