# 1098159 独立 UI/交互复核：FAIL

候选 **1098159e61035c0c80eb6e7c3b313932792c5b58**。只读 detached checkout；产品源码、测试、规格未修改。冻结输入 **7cc59ea57d16848667d3f743d37c743dfb5650d1**，三件及 guide 摘要见 inputs.json。旧3459复核和原图保持不变。本报告只适用于1098159；9404/32aefd及后续修复不改写本结论。

按 AGENTS/工程规范 v1.18 §3/§4，先重新读取规格、清单、guide及同字节Demo，导出 pre-expectations.md，再实际操作冻结Demo与候选产品。原171条要求均在 matrix.json / matrix.md 逐项保留：40 PASS、17 FAIL、106 NOT_RUN、8历史/延期 N/A。PASS仅在行内所列范围，不推为未测分句通过；复合条目未完整验证保留NOT_RUN。AB21没有通过。

## 五项确定差异

1. **UI109-01 / P2**：报告有真实文件后，TaskReportDesk采用独立页头/返回条/四入口和396px读者栏，缺共同来源条及310px保留卡。冻结报告仍沿Task共同骨架。见 `screenshots/repro-case-after-report.png`、`screenshots/demo-report-1440-light.png`、`screenshots/product-canonical-report-390-dark.png`。
2. **UI109-02 / P2**：从Case“项目与任务”全部范围打开原分析行，经报告或资产返回，原页签/范围保留，但焦点落Case标题而非原任务触发。`normal-suite-results.json` 的case-return与 `report-repro.log` 的RETURN为实测；原图 `screenshots/repro-case-report-return.png`。
3. **UI109-03 / P2**：资产类型仅过滤服务器已取当前页。通过原API创建/发布/企业绑定12个合成方法后，选择语义在第一页显示范围无匹配，点下一页却出现原企业资料。见 `asset-pagination-results.json`、两张 `screenshots/product-filter-semantic-*.png`。
4. **UI109-04 / P2**：授权auto=false保存正确，实际拉取及浏览Provider请求5→5，没有自动核验；工作页仍承诺到达后自动核验并提供暂停。限定为UI许可文案差异，未声称后台绕过授权。`cloud-delivery-view-zero-model.json`、`dom/cloud-work-inspect-1440-light.txt`。
5. **UI109-05 / P2**：实际原Agent读正文/固定文件后accepted，真实receiver处理并pull verified accepted后，工作卡仍只有查看进展，缺内部继续/重新确认新片段入口。`agent-read-review-facts.json`、`screenshots/cloud-v4-terminal-task-no-new-choice-1440-light.png`。

## 实际已验路径

- 无外配正常runHost：六类Task逐个点击内部完成，works均0→0；原六draft逐字保留。原项目用户保存报告SHA保持`66bc885358266b8a23d3bf8c90d85a9f47525c00cc0bf36b89d5b4a488ebdf5f`。这是项目用户保存文件，不冒称已验证所有原生Task报告所有权历史。实际native external_work_propose产生建议；候选网络失败重试保留编辑goal和auto=false，未选披露为0。
- 实际资产组件在无GitHub/grant/work/claim下可读取原Store企业正文、固定data-analysis的SKILL.md及同包references/method.md。网络失败/恢复、无匹配和无已保存图状态真实可见。没有造图成功；图查询、撤回/缺版/所有权限负例未验。现有approved reference最长133行，未遇实际截断，Skill UI缺continuation仅登记未证明风险。
- 6组抽屉实测初焦点ed-goal、背景inert、32次Tab不逃逸、Escape返回原外派按钮；宽540px/窄屏全宽。快照回看0 editable控件。
- 配置正控走**原normal runHost的默认私有配置发现**，没有fake ready constructor。MCP为官方schema/ACK形状；接单器实际入口、REST和本地真实Git CAS；平台签名/Actions/rules元数据是显式合成，使用classic branch protection，不宣称109 personal路径或真实GitHub已部署。
- 实际UI点击发布和手动pull：未拉取、claimed待开工、start后running；proof不明和网络失败保留旧成功时间/快照；恢复后真实交付正文和固定SHA文件保全。页面浏览/打开附件不会调用模型。
- 本人打开result.txt，界面真实显示独有正文。原Pi工具随后真实获得评论及文件正文，再accepted；发出控制后仍pending，receiver处理且再手动pull才显示cloud accepted。`agent-read-review-facts.json`是白名单摘录，不含原生session/raw模型流。短文件正控不证明大文件分页、补充/拒绝/取消等全部反例。
- Case四页签、事项与全部Case范围、Task四入口、交付/资产/设置均实际渲染。1440×1000、1024×900、390×844亮暗均有原图和DOM/computed CSS；viewport-audit.json无整页横溢、无主题文件名误标。并非每张原图均由本人view；实际查看清单46张见viewed-originals.json。部分探索图保留导航原滚动位置；canonical图显式滚回真实头部，无CSS/DOM美化。
- 设置4区展示未连接/就绪/本地MCP真实会话状态与延期说明；WB/远端MCP/远程Skill没有启用入口。

## 身份、入口和复现

Node25.9.0构建PASS，immutable `dist/`：tree99a8e2f34e7c6ac8f9332293d51251d7d22dfc45、dirty=false、builtAt2026-11-30T08:46:56.824Z。第一次依赖符号链接使build stamp dirty，仅为验证环境错误；保留build.log，正式clean build为build-final.log。Chromium156.0.8078.79、Playwright1.62.1，真实React组件+原Host服务。浏览器和Host均阻断非loopback真实外部访问；没有真实模型/账户/业务操作。

- 52455：normal/READY.json，原六Task/Case/资产/默认未接单配置。52456：冻结单文件Demo静态服务，仅供对照，不当产品证据。
- 52457：cloud-v3/READY.json，原配置云正控；52458为自身fixture控制入口。当前已交付未核验，auto=false。打开Task→外部协作→交付与原Agent核验→“查看已保全内容 · result.txt”。
- 52459：cloud-v4/READY.json；52460自身fixture控制。当前原Agentaccepted且已可信拉取确认，打开Task即可复现终态无新选择。控制入口只驱动本地合成平台，不是产品接口；脚本cloud-v4-review.mjs保存操作。
- Case焦点：52455→Decision Case→会员资料治理·合成→项目与任务→全部Case→原分析行→报告与成果→返回来源Case；检查activeElement。

所有项目根、config/data、裸Git和Provider均在本证据隔离根。相关源码/原测试/规格git status clean。无外部GitHub/Issue/PR写入。

## 未验证及验证器错误

完整云端权限/CAS负例、跨期、重启、账号撤权、未知ACK、实际取消进行中的pull、busy/暂停/停止等生命周期、旧格式迁移、长Skill参考续段和图正控，本人UI未全测，矩阵保持NOT_RUN。同行receiver/runtime报告可以另作独立证据，不冒认本人已跑。真实账户/模型/专业效果/设备采用均未做。

保留所有夹具/定位器失败：cloud初次worktree字符串路径遗漏致verify502；v2 claim默认账户200而授权100被真实拒绝；v3模拟Provider误假设external_work_read带deliveries数组导致未核验（实际只给计数），v4改夹具按明确deliveryId调用真实工具后成功。normal-suite早期只认report统一testid、隐藏help select、设置按钮旧名称及API请求缺client header导致脚本失败，已修验证器并保留日志。没有把它们当产品RED，也没有伪造产品状态绕过。

公开证据包许可见 PUBLIC-PACKAGE.json。排除data/config、裸Git运行态、原生session、Provider原始请求/steps以及凭据存储。合成正文白名单摘录可公开；原图和DOM不改字节，清单以相对路径和sha256标身份，不能只依赖本机绝对路径。
