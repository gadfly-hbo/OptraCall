# 固定0a1d818完整设计逐项矩阵

基准：v0.2 spec/tasks/Demo及最新用户“设计结案后另发实施单”决定；完整候选 `0a1d8182c9dc1e553f88d35a8601b65349729b5e`。**D-PASS只表示设计明确/演示符合；P-NOT_RUN表示未来产品未验**。所有产品真实入口仅作实施定位，不运行产品。证据简写：B=`logs/browser-review.json`；C=`logs/canonical-preview.txt`；F1/F2/F3见report对应原始JSON/截图；V=`screenshots/<宽>-<theme>-<view>.png`。下表无产品已实施PASS。

## Spec与原合同

| 基准条目 | 独立预期 | 候选实际/未来入口 | 证据 | 差异/结论 |
|---|---|---|---|---|
| 原Issue条件1 | 原合同/因果/未知分开 | spec2 CE01–06/F1，首审保留 | report已读来源，原Issue快照 | D-PASS |
| 原Issue条件2 | 四原则、单一Runtime/权限 | spec4.1/7 | 原Store/Interface说明比对 | D-PASS；产品P-NOT_RUN |
| 原Issue条件3 | 可确认具体推荐/取舍 | spec1 D01–D07、compare | V compare、B | D-PASS；确认待用户 |
| 原Issue条件4/新用户阶段 | 只设计，确认后另发实施 | spec8/P05–06/草稿 | 完整文件manifest | D-PASS |
| README版本身份 | 新稿不覆盖旧结论 | 推荐v0.2、原稿/首审固定链接 | inputs/candidate-manifest.json | 原24件不变D-PASS |
| §1目标 | 抽象片段、内部可选、不自动附材料 | task对话/右栏；未来原Task UI | B internal/blocked，V task | D-PASS |
| D01 | Host窄出口，个人工具禁用 | spec4.1/AC03 | 真实旧guard及port只读检查 | D-PASS；P-NOT_RUN |
| D02 | 当前deny-detail，不能声称历史未读 | spec4.2/AC06–07 | 原会员包合同/首审 | D-PASS；P-NOT_RUN |
| D03 | disclosures/assetRefs空，无MCP披露 | 原fixture/完整renderer | C、B renderer/parser | D-PASS；P-NOT_RUN |
| D04 | 原权责方项目授权+每单用户确认，不给读权 | spec4.1、policy页 | V policy/抽屉 | D-PASS；P-NOT_RUN |
| D05 | Agent核验本地写+固定control写 | spec3/AC08、workCard | B review/supplement；原control source | D-PASS；P-NOT_RUN |
| D06 | 首次同意有限自动cancel，失败不盲重发 | spec5/抽屉收尾授权 | V preview-consent，F2/F3 | **D-FAIL F2/F3** |
| D07 | owner原合同，不冒窄出口保护 | owner场景/无操作 | B blocked/compare | D-PASS |
| §1 A/B2/C延期 | 一个固定组合，不出现无效策略选择 | compare说明，场景与设置分离 | V compare、DOM源码 | D-PASS |
| §2 CE01 | 自由文本敏感风险仍在 | spec2/7/抽屉提醒 | C/preview-consent | D-PASS |
| §2 CE02 | 普通enabled内读不等三层越权 | 明确fixture局限与普通正例 | 首审原始对照报告、spec2 | D-PASS；未重造已证漏洞 |
| §2 CE03 | 人为授port说明风险，不说Host已开放 | 明确区分 | 原首审/port权限定义 | D-PASS |
| §2 CE04 | 源码/seed与完整撤权链分开 | 完整真实撤权路径仍未证 | result未验、spec2 | D-PASS；UNKNOWN保留 |
| §2 CE05/06/F1 | scope历史不推断，工具新结果需再准入 | §4.2/AC07 | 原context屏障/旧port只读检查 | D-PASS；P-NOT_RUN |
| §3.1企业资格 | 同Store原权责、可期限 | policy/未来member-pack UI | V policy、spec4.1 | D-PASS |
| §3.2建议/内部 | Agent自主，资格准确提示 | task/right rail | B blocked/internal | D-PASS |
| §3.3完整字段 | 全必填可改、完整正文无隐藏自由文本 | 抽屉5字段/全renderer | B/C，V drawer | D-PASS |
| §3.4收尾/提醒 | 不能承诺自动脱敏、已发不可追回 | 抽屉正文/首次授权 | 390 preview-consent原图 | D-PASS |
| §3.5发布 | v2固定字节，legacy/comment拒绝，事实漂移拒绝 | spec4.1/AC04–05/08 | B visibility drift；原renderer | D-PASS；P-NOT_RUN |
| §3.6云端/拉取 | 原CAS/lease，手动拉取无轮询 | workCard/pull | B manual delivery、0外呼 | D-PASS；真实云端P-NOT_RUN |
| §3.7核验 | 原Agent专业判断，reason不出站，固定控制 | workCard/原control | B review/supplement字节对照 | D-PASS；P-NOT_RUN |
| §4.1 Store/kind/op | 明确项目、空scope、不混读、unknown拒绝 | 原resource-grant-store/enterprise-pack待增 | spec/实施草稿与现类型对照 | D-PASS；P-NOT_RUN |
| §4.1 owner豁免 | 外派grant不能改变资料subjectGrants判断 | spec明确独立过滤；原member-pack-host | 原projectGrants/fingerprint/旧scope检查 | D-PASS；P-NOT_RUN |
| §4.1指纹 | authority/期限/操作/current scope/绑定修订派生 | spec4.1第3点 | 原fingerprint缺项已识别 | D-PASS；P-NOT_RUN |
| §4.1 Host-only绑定 | 不把凭据/Manager交Agent | externalDispatchBinding/统一resolver | 现Task/service连接接缝、实施草稿 | D-PASS；P-NOT_RUN |
| §4.1最新#167 | repositoryFact(s)也用新resolver | 明列事实读取/缺capability重核验 | server.ts:2391/4449原路径 | D-PASS；P-NOT_RUN |
| §4.1 Runtime | v3/original owner/profile/Pi1.4.0/MCP1.32.2 | 不增加Runtime、按IN06文档接缝 | 规范/接入说明、无src差异 | D-PASS |
| §4.2 policy | Host写本地metadata，不入register | 字段/owner/version/digest明列 | C register无policy | D-PASS；P-NOT_RUN |
| §4.2每次I/O | 所有read/list/page/template/delivery/review/pull/resume | spec枚举；AC06–09 | tasks/实施草稿一致 | D-PASS；P-NOT_RUN |
| §4.2旧记录 | 无metadata/旧高权不返回正文，原件保全 | history页拒绝、旧work遮蔽 | B old work/legacy，V history | D-PASS；真实存储P-NOT_RUN |
| §4.2审计 | 无勾选解锁，当前权威核读 | history说明 | V history/spec4.2 | D-PASS |
| §4.2恢复 | 恢复资格不复活旧work/草稿 | work有epoch，draft无epoch | B work no revival、F1 | **D-FAIL F1** |
| §4.2旧Pi屏障 | 原contextStartAt/compact/tree/history保留 | 明写不替换；AC07 | 原规范/首审源证据 | D-PASS；真实SDK P-NOT_RUN |
| §5退役 | 当前owner资源关闭、cache清、resume/taskAvailable拦 | spec75/AC09/草稿 | 旧源码接缝与合同比对 | D-PASS；P-NOT_RUN |
| §5cancel例外 | 仅policy失效例外，原owner/account/repo/bytes不豁免 | spec77/AC10/草稿4 | 原control/publisher/现cancel检查 | D-PASS文字；P-NOT_RUN |
| §5仅一次 | 同work同冻结意图，UNKNOWN/failed不自动重发 | freeze每次重调cancelAttempt | F2 | **D-FAIL F2** |
| §5离线/失败 | 原连接恢复显式处理，no account fallback | offline/restore/retry | B offline cancel | D-PASS Demo单路径 |
| §5UNKNOWN核对 | 原operation回执，冻结后也能核锚点 | frozen抢先阻断publicationUnknown分支 | F3 | **D-FAIL F3** |
| §5审计边界 | 不读新交付、不onDeliveryPulled/no resume | frozen pull只状态；status明确 | B revoked work/read | D-PASS边界；恢复F3 |
| §5云端/进程 | ACK不等进程停，已发不可追回 | workCard警示/状态 | V failure-8、offline | D-PASS |
| §6骨架 | 4 tabs，180导航/310右栏/540抽屉，窄屏可读 | base.css/grid/drawer | B30布局，三宽亮暗实看 | D-PASS |
| §6生产映射 | 评审nav/模拟栏不搬，资格入原授权UI | demo-guide映射6行 | 全文/草稿一致 | D-PASS |
| §6操作量 | 无UUID强填，无七开关/摘录checkbox | 固定fixture事实/表单 | B/C/V | D-PASS |
| §6原renderer | 完整字节/hash，不手写缩略 | templates.ts直接导入、bundle | C/B，manifest源hash | D-PASS |
| §7四原则 | 治理不代专业，不增加流程/Runtime | §7与正常流程一致 | report四原则检查 | D-PASS |
| §7限制 | 不把零摘录/模型自律当DLP证明 | 明确自由文本/LLM/环境限制 | spec101/抽屉提醒 | D-PASS |
| §8回退 | 默认关、保留普通合同/数据/cancel审计 | spec/草稿一致 | tasks AC11/14 | D-PASS；P-NOT_RUN |
| §8设计完成 | 非作者/用户确认再关#170和发实施 | P04–06未打勾、草稿不可领 | README/result/tasks | D-PASS状态；本轮REQUEST_CHANGES |

## Tasks逐项

| 项 | 预期/映射 | 证据/实际 | 差异/结论 |
|---|---|---|---|
| P01 | 转派与原稿/main身份保全 | README、manifest原24件不变 | D-PASS |
| P02 | 推荐/历史/权威/证据明确 | spec1–8全读及上述映射 | D-PASS文字 |
| P03 | 可点Demo、字节/三宽/正反路径 | B/C/V/F1–F3 | **未完整满足，D-FAIL** |
| P04 | 非作者完整复核 | 本report/matrix/原始证据 | 已执行，REQUEST_CHANGES，不能勾PASS |
| P05 | 用户确认固定包 | result明确待执行 | PENDING，有依据非当前缺陷 |
| P06 | 确认后结设计/发独立实施 | 草稿未发布 | PENDING，有依据非当前缺陷 |
| AC01 | 内部不加审批/准确原因 | spec3，B internal/blocked | D-PASS；P-NOT_RUN |
| AC02 | 新op同Store不授读权 | spec4.1，原Store读取 | D-PASS；P-NOT_RUN |
| AC03 | 全绑定接缝/个人port禁用 | spec4.1含#167；草稿2 | D-PASS；P-NOT_RUN |
| AC04 | 当前deny-detail/有效期/准确仓事实 | spec3–4，B visibility/blocked | D-PASS；P-NOT_RUN |
| AC05 | 零摘录/全字段/全字节 | B/C；原模板对照 | D-PASS；P-NOT_RUN |
| AC06 | 全历史新读再准入 | spec4.2、B old work、F1 | 文字D-PASS，Demo F1；P-NOT_RUN |
| AC07 | 高权迁移/屏障保留 | spec4.2明列真实反例；F1 | 文字D-PASS，Demo F1；真实SDK P-NOT_RUN |
| AC08 | I/O资格/review写/reason禁出站 | spec3/4、B/control源码 | D-PASS；P-NOT_RUN |
| AC09 | 退役/缓存/resume/other owner | spec5明列；F1 | 文字D-PASS；退役Demo F1；P-NOT_RUN |
| AC10 | 一次cancel/UNKNOWN/显式核对 | B offline、F2/F3 | **Demo D-FAIL F2/F3**；P-NOT_RUN |
| AC11 | 审计不读/no resume/rollback cancel | spec5/8，B revoked，F3 | 边界D-PASS；恢复F3；P-NOT_RUN |
| AC12 | 旧v2/CAS/lease/hash/报告锁/userQuote | spec3/5与原v0.5沿用 | D-PASS要求；产品P-NOT_RUN |
| AC13 | UI骨架/三宽亮暗/冻结一致/焦点 | B30布局/V；F1–F3 | 布局D-PASS，状态D-FAIL；产品截图P-NOT_RUN |
| AC14 | Runtime/官方版本/check/audit/CI | spec4.1/8与实施草稿交付 | D-PASS要求；产品检查P-NOT_RUN |
| E01 | 授权类型/Store/UI/证据 | 对应AC01–02且待实施 | D-PASS切片；P-NOT_RUN |
| E02 | 单绑定/metadata/profile | 对应AC03–04 | D-PASS切片；P-NOT_RUN |
| E03 | policy/历史再准入/迁移反例 | 对应AC05–07 | D-PASS切片；P-NOT_RUN |
| E04 | 固定control/撤权/审计/回退 | 对应AC08–11，F2/F3需补组合 | D-PASS方向；当前Demo D-FAIL |
| E05 | 原云端/UI冻结落地 | 对应AC12–13 | D-PASS切片；P-NOT_RUN |
| E06 | 全候选/截图确认/PR/CI结案 | 对应AC14；新实施单验收 | D-PASS阶段划分；P-NOT_RUN |

## Demo逐页、布局、导航与状态

| 页面/交互基准 | 独立预期 | 实际入口/证据 | 差异/结论 |
|---|---|---|---|
| 应用壳/主题 | 原紫灰主题，180px示意壳，模拟标识清楚 | V 1440/1024/390亮暗task | D-PASS；壳不是生产全局改造 |
| 顶部模拟栏 | 场景/传输注入只为评审，不成为产品步骤 | 所有V顶部标识、guide | D-PASS |
| 桌面导航 | task/policy/history/compare实际切换 | B四页×三宽亮暗 | D-PASS |
| 移动导航 | 按钮弹出同4项，无横溢 | B390 nav实际点击 | D-PASS |
| task默认 | 对话tab、内部/确认并列、右栏事实 | V task三宽亮暗 | D-PASS |
| task报告tab | 保全外部成果、不自动执行/覆盖锁定报告 | content report字句/实际浏览 | D-PASS示意；产品P-NOT_RUN |
| task草稿tab | 同资格保留、失效不装旧正文 | 说明与F1 regrant实际 | **D-FAIL F1** |
| task外协空 | 无work可内部完成/准备外派 | B取消零登记 | D-PASS |
| policy页 | 原权责方身份，不暗示普通自授；同Store | V policy三宽亮暗 | D-PASS说明 |
| history页旧工单 | 无metadata不返回原文，保全原件 | B read-legacy/V history | D-PASS Demo |
| history当前work | 当前epoch可读，收窄清已读结果 | B old work/read no revival | D-PASS Demo |
| compare页 | 一固定组合，A回退/B2/C延期 | V compare亮暗三宽 | D-PASS |
| drawer形态 | 540/390px、头尾固定、body滚动 | B boundingBox、V drawer/viewport | D-PASS |
| drawer字段 | summary/goal/scope/forbidden/criteria显式可改 | B Unicode/required，V drawer | D-PASS |
| drawer完整正文 | 完整原renderer/byte数/全SHA/0摘录 | C/preview-consent；B byte/hash | D-PASS |
| drawer提醒 | 敏感自由文本/不可追回/首次cancel授权 | 390 preview-consent亮暗原图 | D-PASS |
| drawer取消/内部 | 无登记/外发，同资格草稿保留 | B第3组 | D-PASS |
| drawer Escape/inert/focus | 背景不可操作、焦点在框内/返回触发按钮 | B第3/12组、原DOM inert | D-PASS |
| 资格失败9场景 | 外派拒绝而内部可用，owner不冒受窄保护 | B第4组 | D-PASS |
| 确认/发布分离 | 冻结后Agent行动不变额外用户审批 | B confirm/publish、guide | D-PASS |
| 确认后unknown/drift | 拒旧发布，不静默改字 | B第9组 | D-PASS |
| 已发布后unknown/drift | 保守冻结，cancel仍须原绑定；不扩账户 | freeze模拟沿原work固定control，spec77 | Demo单连接有限示意；真实绑定P-NOT_RUN；重复问题F2 |
| 云端交付 | 本地未拉不核验，无后台轮询 | B第5组 | D-PASS |
| 本地手动拉取 | 一次有限动作，保存不等接受 | B第5组/notice | D-PASS |
| 接受/需补充 | 本地review+固定control写，reason不出站 | B字节对照/原control源码 | D-PASS；拒绝决策由原协议沿用 |
| 在线首次撤权 | 正文/已读清、cancel显示云端待核 | B第6组、F2 before | 首次D-PASS，重复D-FAIL |
| 重新授予 | 旧work不复活，旧draft也应不复活 | B第6组/F1 | work D-PASS；draft D-FAIL |
| 离线撤权 | 不说已发送，原连接显式恢复cancel | B第10组 | D-PASS |
| 取消UNKNOWN | 重试禁用，核对保留未知 | B第8组before/F2 repeated | **D-FAIL重复事件** |
| 取消确定未提交 | 显式才可安全重试，不恢复读权 | 现handler/作者场景说明；独立offline显式 | 单路径可行；重复事件F2 |
| 发布UNKNOWN未撤权 | 禁重复发，手动找原回执 | B第11组 | D-PASS |
| 发布UNKNOWN后撤权 | 仍可仅核原operation，锚定后cancel | F3 supplemental | **D-FAIL F3** |
| 云端ACK | 与本地冻结/外部进程UNKNOWN分开 | V failure-8、workCard | D-PASS文字 |
| 三宽亮暗 | 可读、无整页横溢、表格局部滚动 | B30布局、V全量 | D-PASS |
| Demo/产品边界 | 合成状态/无凭据/无模型/无外呼 | CSP/0outsideRequests/guide/result | D-PASS；不证明产品权限 |

## 实施Issue草稿与证据

| 对象 | 预期 | 实际/证据 | 结论 |
|---|---|---|---|
| 草稿身份 | 不可领取，发布前填确认/SHA/设计结案 | 草稿首段/唯一基准 | D-PASS |
| 最小范围 | 原Store/连接/外派/Agent/UI/统一接入 | 明列src接缝及测试，含#167 | D-PASS |
| 接缝写入归属 | 一领取者串行共享文件，非作者只读 | tasks/草稿明确 | D-PASS |
| 验收/交付 | 冻结完整AC，Demo开工读、产品截图/CI在实施 | 草稿末节 | D-PASS |
| 权限排除/回退 | 官方包不改，真实业务/设备另授权，安全cancel保留 | 草稿末节/spec8 | D-PASS |
| result真实性 | 原FAIL/UNKNOWN保留，产品NOT_RUN，用户未确认 | result全读/首审对照 | D-PASS；当前新F1–F3须追加不覆盖 |
| demo-src/build | 原产品renderer直接导入，浏览器仅设计SHA适配 | templates.ts/build/独立C | D-PASS；环境绝对构建路径已说明 |
| 作者证据 | 文件hash准确不等权限证明 | manifest实核31对象，原截图/日志 | D-PASS身份；作者总PASS不替代本轮FAIL |
| 原稿差异格式 | 保留旧候选不追改 | diff --check两条原稿EOF空行 | 继承Minor，仅记录，不要求改保全件 |
