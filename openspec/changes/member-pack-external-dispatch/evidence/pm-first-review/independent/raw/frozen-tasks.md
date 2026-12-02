# v0.2 目标清单与实施验收

设计包状态与实际证据见[result.md](result.md)。当前只设计；下列产品验收均为后续实施要求，不提前PASS。

## 设计交付

- [x] P01 用户转派PM、保留fd3原稿/首审/证据、整合main c637。
- [x] P02 推荐组合与历史再准入、读写副作用、证据范围、权威/绑定/撤权合同落实spec。
- [x] P03 可点击Demo与原完整renderer字节对照、三宽亮暗及正反路径验证。
- [x] P04 新完整候选非作者复核及四原则检查，旧FAIL/UNKNOWN不追改。
- [ ] P05 向用户展示完整spec/tasks/Demo与已知限制，取得明确确认。
- [ ] P06 确认后结清#170设计阶段，按授权发布独立实施Issue；当前仅草稿。

## 产品验收（实施单冻结要求）

| ID | 必须满足的可观察结果/正反例 |
| --- | --- |
| AC01 | 外派可选，受限项目原内部查询/分析/报告不增逐条审批；无GitHub连接仍可内部完成。缺企业资格/allowlist给准确原因，不引导启用被禁的个人工具 |
| AC02 | 原grantAuthority在同一ResourceGrantStore授/撤独立external-work-zero-excerpt资格，仅绑定本enterprise/project/期限；该操作不授任何data读取权。未知操作拒绝，不落入detail默认分支 |
| AC03 | Host-only绑定统一覆盖Publisher/Receiver/CloudPull/kickoff/port/options/invalidate/policy及新repositoryFact；受限task.serviceConnections和全部个人账号工具仍403/空工具，跨owner/账户/仓拒绝 |
| AC04 | 当前deny-detail且外派资格有效才能建新grant；allowlist/过期/撤回/无法核对拒绝。public/private事实准确；unknown/确认值不一致/发布前漂移拒绝，零grant/work/预留/传输副作用，草稿保留 |
| AC05 | 无摘录选项，assetRefs/disclosures恒空；目标/summary/范围/禁做/验收及账户/期限/额度全部可看、必填校验；原renderExternalWorkIssue全字节预览=冻结=发布，改1字节/额外机器段拒绝 |
| AC06 | 新policy完整且同当前资格的work可读；无元数据旧工单、旧高权限goal/summary/criteria/模板/交付/评语/引用不能经列表、分页、Agent工具、HTTP、UI、自动恢复重新流入当前上下文。原件不改，普通项目合法历史不误伤 |
| AC07 | 真实高权任务→读明细并生成旧work→收窄deny-detail→新工具读旧记录反例拒绝；原contextStartAt/compact/tree/history屏障正例仍通过。缺元数据/归属变化/重启/资格恢复不自动把旧work标安全；旧高权草稿退役保全，不因再授资格重载 |
| AC08 | 每项I/O前后/分页/并发权限变化核当前资格。Agent核验能保存本地review并发固定control，reason不出站；受限自由文本issue-comment/个人comment路径拒绝，扩大目标/披露须新确认 |
| AC09 | 撤权/到期/新建包/连接与企业归属变化及时退役对应owner，清派生缓存、停externalResume、阻断resume-resume及taskAvailable的新续接/读取/非cancel写；同进程其他owner不被停止 |
| AC10 | 首次确认含有限自动cancel；撤权在线尝试一次，不放宽原owner/account/repo/bytes检查；离线、403、失败、UNKNOWN分别呈现，未知不盲重发，重复撤权不得重置已有取消事实；发布UNKNOWN后撤权先审计原发布锚点再有限取消。显式核对及安全重试保留原operation幂等 |
| AC11 | 撤权后pull只审计取消receipt/状态，不读新交付正文或触发Agent；云端ACK与本地冻结、外部进程UNKNOWN、已发不可追回分开。rollback仍允许有限cancel而不复活读取/新外派 |
| AC12 | 原v2离线领取/lease/CAS/交付保全/hash/原Agent核验/报告锁及userQuoteEligible边界不退化；WorkBuddy与远端资产MCP仍延期 |
| AC13 | task/policy/history及抽屉按确认Demo骨架/内容/默认/失败恢复/焦点返回实现，1440/1024/390亮暗；新权限正常业务流不要求UUID或维护日记。开工先实际读Demo并留映射，PR前展示真实产品截图取得用户确认 |
| AC14 | Interface v3原owner/profile/统一Runtime与官方Pi1.4.0/MCP1.32.2不改，完整适用check+audit+受影响真实SDK路径+独立逐项复核，实际PR head及main push CI；真实平台/模型/macOS/设备另列，NOT_RUN不冒充PASS |

## 实施切片（均待新Issue领取）

| 切片 | 工作 | 验收 |
| --- | --- | --- |
| E01 | 授权操作显式类型/Store/UI/权责与有效期，不动原合法内部资料资格；梳理CE证据分层 | AC01–02 |
| E02 | 单一Host绑定解析器、原连接失效、准确metadata读取、新窄profile | AC03–04 |
| E03 | 冻结新policy、所有历史读再准入/遮蔽/兼容、真实迁移反例 | AC05–07 |
| E04 | Agent工具与固定control写语义、撤权/取消/审计/恢复/回退 | AC08–11 |
| E05 | 原云端链/本地保全复测、UI按冻结设计落地 | AC12–13 |
| E06 | 完整复核、用户真实图确认、PR/CI/获授权合并/工程结案 | AC14 |

E01–E04共享权限/绑定/会话文件，单领取方串行闭合再UI集成；独立复核只读固定完整候选。不要拆成同时改server.ts的多份竞写Issue。
