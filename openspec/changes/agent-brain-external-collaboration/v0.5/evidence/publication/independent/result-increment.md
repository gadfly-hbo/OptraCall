# v0.5 已发布结果记录 · 非作者限定增量复核

2026-11-29 · 复核者`issue155_v04_spec_review`。仅追加本结果复核与输入摘要；原[发布报告](report.md)、[原件保全补核](preservation-addendum.md)、原独立最终报告/矩阵和全部源文件保持原样。

**结论：通过。** 五份发布结果记录与已复核模板、固定F和相互快照对应；P05/P06发布完成与E/AB工程待执行分开，没有新增产品要求、权限或运行影响。没有网络/账号/浏览器/产品/模型/服务调用，没有GitHub写入、Git提交/推送或源文件修改。

## 限定逐项对应

| 项目 | 本地独立核对结果 | 结论/边界 |
| --- | --- | --- |
| 已复核模板 | 模板SHA-256`6fcbfb3426092bcbcbf2d3b309f1c1947bb0881a96493bb296db4f24d88cb7d8`与原发布复核输入相同，恰14个占位 | 没有夹带正文变更 |
| 正文实际替换 | 只以F替换全部14个`__FROZEN_SHA__`后，字节精确等于published-issue.md；无占位遗留 | 通过 |
| 正文/评论回执 | published-issue.md的13217字节和receipt.issue_body相同；published-comment.md的2318字节和receipt.publication_comment.body相同 | 通过；评论ID 7256683413、Issue155/Open身份一致 |
| 固定三件回读记录 | remote-verification.ref与receipt均为F；三件bytes/SHA-256/blob逐项与本地F Git对象及用户确认摘要相同 | 通过元数据/本地对象对应，未重新访问GitHub |
| 原产品续接 | 原候选C和已核main M对F的祖先检查均exit0；C→F共1570条差异，全部位于本变更记录目录 | 通过；没有产品代码、依赖、构建或运行配置变化 |
| 阶段状态 | publication-result明示P05/P06完成，冻结三件快照不回写；E01–12/AB01–21及后续产品交付待执行 | 通过，不把发布完成写成工程完成 |
| 旧事实/领取归属 | receipt记录旧27评论不变、回读时0新领取；结果记录明确只代表该时刻，后续看最新Issue有效回执；旧FAIL不改 | 内容准确界定时刻；未重新在线证明27条或未来无领取 |
| 原型/CI/运行采用 | 未开始产品、未部署云端接单器、未PR/合并/关单/模型业务设备；旧FAIL及产品全量Check未跑边界保留 | 通过；未宣称产品/PR head/main CI通过，也不把本复核解释为CI无运行 |
| 后续结果docs提交 | 本组文件只补记已发生发布事实；正文/评论/receipt锁定F，三件不因后续结果提交重绑 | 通过；不扩大到产品/PR/合并/部署授权 |

固定身份：F=`7cc59ea57d16848667d3f743d37c743dfb5650d1`，C=`2f6907bd0becb7d72ad52187259f051c2e1875a3`，M=`418a8f8a2d6c627cd1984a4e87924b1349228bb2`。发布分支`codex/issue-155-v05-confirmed`。确认三件仍为spec `fe868a7f…`、tasks `c9b43e4b…`、Demo `702fcc05…`；本地F对象的完整摘要和Git blob详见输入摘要文件。

## 精确输入摘要

| 本次结果输入 | SHA-256 |
| --- | --- |
| publication-result.md | `c4e645afaa466b4d1f8fa7bc298105b13149179cda0f030e22e86819afaddcce` |
| publication-receipt.json | `8a3ae4b3c6c72eef44547c773a96f5f140270177cef2160b0fbdd262376d85e1` |
| published-issue.md | `8cb723623343ef5d74deb1a0aeee28fca4c292c166ed78debc87f3952f92d36d` |
| published-comment.md | `0a1fc9b9bb7cfb4d16491ce7318d4680b7e8364abf583cc46c31b6a126c2d595` |
| evidence/publication/remote-verification.json | `784063d6a8bfe5d30299b54ff7e96711510f5c716e912fee08b67ad6e6d30bf9` |

完整输入大小、模板来源、14处精确替换、快照相等、Git祖先/差异和三件blob对应见[result-increment-inputs.json](result-increment-inputs.json)。

远端读取/实际发布/旧评论保全由PM已执行并形成所读记录，本复核只检查其内容一致性和本地Git证据，遵令不重连账号。发布结果文件只是历史事实与可读索引，没有进入产品运行输入；无需因这组记录重跑产品或浏览器。真实云端/CAS/证明、专业核验、完整工程/CI/实际产品截图确认及运行采用仍按原合同待验。

本结果将作为后续独立docs记录提交，Issue继续绑定F确认三件；本报告不替代PM的后续提交/推送回读，也不要求额外用户审批。到此停止。
