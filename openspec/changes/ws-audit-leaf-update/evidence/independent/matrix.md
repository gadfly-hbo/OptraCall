# #177 验收矩阵

基准：Issue177 当前正文/评论7332566181；候选2493cbbc3b70a8d10cc33e5afcadc3b425099b73的spec/result；main c6372fcf1ea80d151ec98c5cd17cb216de7d3f92 的工程规范v1.18。无适用Demo。

| 基准与条目 | 独立预期 | 实际入口/状态 | 证据 | 差异及结论 |
| --- | --- | --- | --- | --- |
| A01 原失败/公告 | 原ws8.22.0命中high，失败保留 | 基线package-lock隔离副本独立audit | raw/baseline-audit.txt、audit-comparison.json | exit1，1high/2moderate，公告<8.23.0；PASS |
| A01 父链及来源 | 官方精确8.23.0，父范围接受 | genai dependencies ^8.18；openai optional peer ^8.21实际resolve | raw/installed-resolution-corrected.txt、registry-ws-8.23.0.json | 同一物理ws8.23.0；PASS |
| A02 最小维护 | 仅叶子三字段+允许记录；无直接依赖/overrides变化 | 比较完整候选及482个packages项 | raw/structural.json、candidate-state.txt | 仅ws三字段；其他23个文件均维护记录；PASS |
| A02 探索保全 | 中间尝试不能冒充采用或偷偷扩大范围 | 归档8.23.1与最终8.23.0区分；最终根声明与基线一致 | raw/author-raw-verification.json、structural.json | 原始探索仍保全；PASS |
| A03 原包/版本 | 官方Pi1.4.0、MCP1.32.2不改写；来源/锁/实装分别验证 | registry归档SHA512和本包逐文件对照 | raw/official-installed-archive-comparison.json、files-*.json.gz | Pi/MCP3231+ws19个文件无差异；PASS |
| A03 标准采用 | npm ci与实际安装互证 | 原ci stdout、现物理安装及父包实际require | raw/author-npm-ci.txt、author-raw-verification.json、installed-resolution-corrected.txt | 没有手改包、别名或替代实现增量；PASS |
| A03 ws连接 | 正常消息和自动pong不能回归 | 独立真实127.0.0.1双向WS | raw/ws-independent.txt、ws-independent.mjs | 文本/二进制echo、双向自动pong、close1000；PASS |
| A03 原Pi/MCP路径 | 仍走既有公开接口和真实MCP调用 | 原local-asset-mcp16项，ProjectAgent最小1项 | raw/pi-mcp-protocol.txt、pi-mcp-runtime.txt | 17/17 PASS；合成Provider/内存MCP非外部平台；PASS |
| A03 适用检查 | 不削弱boundary/build/test；保留skip | 审阅原boundary/build/92用例输出及原条件源码 | raw/author-boundary.txt、author-build.txt、author-compatibility.txt、author-skip-excerpt.txt | exit0；91pass/0fail/1既有macOS条件skip；本次非独立全量运行；PASS（记录复核） |
| A03 high审计 | 新high消失且moderate保留 | 独立candidate audit | raw/current-audit.txt、audit-comparison.json | exit0，0high/critical，两个moderate对象原样；PASS |
| 四原则/IN01–07 | 环境治理；Agent自主；复用Pi；无新增人工作业 | 产品源码、Interface v3、owner/profile与基线无差异 | raw/structural.json、guidance-identity.json；report.md影响分析 | 无新Runtime/生命周期/权限/内部例外/用户动作；PASS（本次范围） |
| UI及PR前截图 | 依据真实影响核定，不凭目录免验 | 完整diff无UI/流程/权限/配置变化；正常WS实跑 | raw/structural.json、ws-independent.txt | 有依据N/A；不替代#168自己的UI门禁 |
| 回退/保全 | 只恢复锁叶子，无业务数据改写 | 可重建基线三字段；不执行服务切换 | raw/structural.json、baseline-audit/package-lock.json | 高危会恢复，须明确决定；方案PASS，实际回退NOT_RUN |
| A04 完整候选非作者复核 | 独立于作者；预期先行；源只读 | 本报告及矩阵，首尾干净 | expectations.md、raw/final-readonly-state.txt、manifest.json | PASS（此候选） |
| A04 PR/full CI/main/结案 | actual head完整Check及main push分别验证 | 本复核阶段尚未发生 | Issue原任务/当前报告 | PENDING；不预填PASS，不关闭Issue |
| 外部/设备/产品采用 | 授权边界清楚，不冒充真实采用 | 未用真实模型/账号/业务/设备 | commands.jsonl、report.md | NOT_RUN，不影响本次局部维护复核 |
