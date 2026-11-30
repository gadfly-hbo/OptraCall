# 发布原始字节保全及元数据 · 限定补充复核

2026-11-29 · 非作者`issue155_v04_spec_review`。本文件补充[原发布内容报告](report.md)，原报告/checks/input manifest保持原文；先前v0.4/v0.5独立最终报告和矩阵均未修改。

**结论：通过。** 两份新增父级.gitattributes仅作用于43条确切原始合成证据路径；原始字节保全及待发模板/检查元数据不改变产品代码、运行输入、行为、授权或工程验收合同。未发现通配符、产品路径、全局空白规则、官方包或CI放宽。本复核只读源和Git索引/对象，未运行产品/浏览器/账号/服务，未提交/推送/写Issue或修改索引。

## 精确规则与原件

| 新增文件 | 确切路径规则数 | SHA-256 |
| --- | --- | --- |
| openspec/changes/agent-brain-external-collaboration/v0.4/.gitattributes | 23 | `7e1b3f5c0139b4567d9a823f8b37aff170e0047107b60c0c7f48425334c7e561` |
| openspec/changes/agent-brain-external-collaboration/v0.5/.gitattributes | 20 | `ea6de81af551f13495c58a250382fbf9de5db6f40a9b82a1681e7691e888926b` |

只有两份各自的`evidence/preparation/independent-ui/matrix.tsv`使用`-text whitespace=cr-at-eol`，以避免根text=auto/eol=lf规范化CRLF原矩阵。其他规则仅对逐个列明的原DOM捕获放宽blank-at-eol检查；v0.5还对原始tasks-metadata.diff列明blank-at-eol/blank-at-eof。路径无glob，全部存在，均在相应原始证据目录；不是要求改写原捕获取绿，也不扩大到运行文件或一般测试/源码。

| 独立核对 | 实际结果 |
| --- | --- |
| 暂存对象与工作区原始字节 | 1413个逐一以`blob <len>\0<raw bytes>`重新计算sha1，与索引blob相同；0不匹配，不依赖text过滤后的hash |
| 暂存范围 | 0条路径位于本变更目录之外；没有产品代码/依赖/全局属性文件改动 |
| 原证据manifest | v0.4/v0.5逐条核bytes和SHA-256，全部匹配（见下表），包含原始matrix/捕获/已有属性文件，不改原manifest以迁就新值 |
| 空白检查 | 实际`git diff --cached --check`退出0，保全规则局限确切原件路径 |

| 原manifest | 条目数 | 原manifest SHA-256 | 不匹配数 |
| --- | --- | --- | --- |
| v0.4原manifest | 655 | `e1eea17bad14c472f0638256bf16f82ff5f92fa0b1482979649b77dddd200787` | 0 |
| v0.5原manifest | 736 | `71e6881efb054297abdc0bb8798098fb6e48ed3a889de8bfdf29735b25711280` | 0 |

上述仅证明被核原件/当前索引的字节保全，不重新证明图像内容、UI或产品已通过，也不覆盖未来修改后的索引。后续复制报告/固定提交按相同原始字节原则执行即可，无新增用户批准要求。

## 发布元数据

仓库中的`v0.5/evidence/publication/inputs/issue-body-template.md`与仓库外待发模板完全一致，两者SHA-256均为`6fcbfb3426092bcbcbf2d3b309f1c1947bb0881a96493bb296db4f24d88cb7d8`。此副本为可持续审查输入，不宣称已将占位替成正式SHA或已发布。

`v0.5/evidence/publication/pm-checks.json`摘要为`ddbe9bc4e5e302a2b283cef1d5f8d9f6e2cdd4b884384bb853f83744d8f0c4a6`。已完整查读：它记既有基线/候选、三件未改、原manifest验证、原始暂存字节检查和局部diff check，明确product Check未运行及旧失败不变；没有新产品要求/运行策略/权限变化。“before_this_record”计数是原PM核验时刻，本补核另记当前1413个对象，不将元数据记录当产品CI或真实工程PASS。

本轮仍未commit/push；当前分支`codex/issue-155-v05-confirmed`、HEAD `7dbfee3fd09915c9209aef3a720ac53ecee0f0ef`。新增副本/属性/pm-checks不修改已确认三件；原发布登记、历史JSON/正文、模板与原报告的所有输入摘要重核均保持一致。

详细实际结果见[preservation-checks.json](preservation-checks.json)，精确新增输入及原输入未改对应见[preservation-input-manifest.json](preservation-input-manifest.json)。原[report.md](report.md)关于最新用户确认、其他Agent领取、旧FAIL保留、独立新分支续接、不抢旧工作树、原型/工程界限和发布执行待完成的结论继续适用。

到此停止；只交回报告，不写GitHub。
