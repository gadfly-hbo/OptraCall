# Issue #176 R1 完整候选独立复核

结论：**REQUEST_CHANGES**。候选 `1d8ef0ddda33102fdca8c1bf57c73c80d0e36293` 不满足冻结 v0.2；独立实证仍有 3 项 P1、2 项 P2。已及时交 PM，未改产品、测试、规格、冻结件或首审证据，未做 GitHub 写入、PR、merge、真实业务外派或设备操作。

复核者为非作者独立聚焦实例 `/root/issue176_r1_independent`。候选独立 detached 树 `/workspace/OptraCall-176-r1-independent`；基线 main `8bb498fcbc0a756c7a4b7646b000cfb8c3680594`；冻结设计树 HEAD 已核 `ee4afd104a0c3ac1529b772b795653b901598272`。先读候选 AGENTS、工程规范 v1.18、统一接入说明及冻结 spec/tasks/demo-guide，再读工单与作者回执。无 codebase graph 工具，代码发现降级 rg。完整身份及 21 个变更路径的长度/hash 见 `inputs/identities.json`。

## 已证阻断

| ID | 级别 | 可观察反例、影响与修正要求 |
| --- | --- | --- |
| I1 | P1 | `ExternalCloudPull` 起点 `auditOnly=true`，有 UNKNOWN cancel publication 时仍调用 `issue_read/get_comments`，实际取回 `WITHHELD_NEW_DELIVERY_BODY_SYNTHETIC`。原类 + 原可信云端合成 adapter；`sensitiveBodies=1`，preserve/resume=0。`external-cloud-pull.ts:320` 的 unknown cancel 分支只过滤投影，没有限制原评论正文获取。须只核准确取消回执，不获取新业务正文；`raw/audit-unknown-cancel/observations.json`。 |
| I2 | P1 | 同类前4次准入允许，第5次（finish 持久快照后）失权；最终仍 `succeeded`，响应 snapshot 与 record.lastSuccess 都带新交付文件名 `WITHHELD_NEW_CUSTOMER_SEGMENT.csv`。preserve/resume=0 不能证明末端 DTO 与持久化安全。`external-cloud-pull.ts:436–460` 的最终 audit 只阻断保全/续接。须在准确业务写边界及返回末端核权并遮蔽；`raw/audit-race/observations.json`。这是模块层确定性权限变化，不冒称真实 Host 并发时序已命中。 |
| I3 | P1 | 实际 App 打开抽屉填写 `SYNTHETIC_OLD_DRAFT_SUMMARY_176` 后更新 Host 绑定，输入被清空，但退役提示把旧标题原样重新显示。`ExternalDispatchDrawer.tsx:173–176`。旧内容须仅在隐藏内存保全，当前提示不得回显；`raw/ui-focus/observations.json`、`raw/ui-focus/retired-notice-old-summary.png`。 |
| I4 | P2 | 实际 App 六布局均复现：编辑 goal/scope/summary，Escape 关闭重开，goal 为空、scope/summary 回任务默认。`App.tsx:1371` 条件 mount + onClose 卸载使 Drawer 内的 state/ref 无法保留草稿。须由原 owner 生命周期内保留同 epoch 草稿；`raw/product/ui-observations.json`、`raw/ui-focus/observations.json`。 |
| I5 | P2 | 实际390px抽屉宽390，正文 scrollWidth540，输入宽496.375、right518.375；两主题字段、完整预览和 SHA 右端被裁。冻结 Demo 同视口字段正常贴合。`external-dispatch.css:112` grid 内部最小宽度及长内容未约束。须使字段/预览容器在390正常适应；`raw/sdk-ui-r4/observations.json` metrics、`raw/ui-focus/390-{light,dark}-ready-preview.png`。 |

这些反例均为未修改的 R1 产品代码。I1/I2没有把“不保全/不续接”当成“零新正文审计”；I4/I5来自真实 App/Host，未注入 CSS、未静态仿制。Root另行查到的缺 confirmedOutbound/epoch 绑定和缺 selectionDigest 准入问题不算作本报告的独立实跑发现，须由 PM 的独立原证据并入最终裁定。

## 主要通过范围

- **真实 Host→原 Pi 1.4.0→合成 Provider**：五窄工具 propose/read/publish/delivery-read/review 全部实际执行；issue-create 与固定 review 控制 succeeded，个人 `service_*` 工具为0，local review.reason 不出站。原模板发布逐字节等于冻结正文。`raw/sdk-ui-r4/observations.json`、provider-requests.json、byte-confirm-observations.json。UI实际展示正文=冻结=发布，3847 UTF-8 bytes，SHA `f2e0a8288754d949166ea0b6ac45cccad04a62fc77c9a9d5ffdda26103bd5aad`。交付经原 Store 公开 API 合成 seed，仅证明 Host/Pi 消费与控制，不当云端保全闭环。
- **高权真实迁移反例**：普通轮真实 read 合成 CSV；生成无 memberPackPolicy 旧 work；关联有会员包企业并收窄 deny-detail、授原权责外派资格后，新轮存在 `external_work_read`，列表遮蔽、准确旧 workId 返回 `external_work_policy_unverified`，新 Provider 请求不含旧 customer/goal/summary。`raw/migration-r2/observations.json`。原 grant 完全相同且仍无补填 policy；旧 work 仅正常退役 status/updatedAt 改变，正文身份不改。wide/native 与 narrow/native 文件在探针结束才抓取，均为同一最终 native 流；不能把它们当成两个时点不可变快照，分轮证据以 Provider 请求切片及状态日志为准。
- **真实 Host撤权**：已发布 v2 工单自动有限 cancel 恰1次；重复撤权未重发；resume-resume403；GET task 不回旧 review.reason；六布局 settled UI 不含旧标题/评语，显示历史遮蔽、取消待核、云端/本地区分。`raw/revoke/observations.json`、`raw/revoke-settled/`。当前合成上游未实现 issue_read，手动 pull 的 connector_failed 是夹具能力缺口，不能据此证明真实取消审计已通过。外部进程停止未验证。
- **UI实读/实操**：冻结 Demo 及实际 App 均运行1440×1000、1024×900、390×844亮暗六布局；四页签、310右栏/窄屏下移、540抽屉/390全宽、固定头尾与滚动、summary独立字段、零摘录、完整renderer预览、原授权入口、历史遮蔽。六布局焦点初始summary、inert背景、Tab/Shift+Tab圈定、Escape返回触发按钮通过。Host已核验绑定入口实际点击成功。已亲自查看全部六组抽屉与最终预览原图，并抽看任务/原授权/遮蔽状态的桌面及窄屏原图；其余原图和DOM仍可复核，不把未逐张目视的所有状态宣称全面视觉通过。I3–I5使 AC13 不通过。
- **原测试**：14份受影响长期测试单批 taskset0-3：148PASS/0FAIL/0SKIP，33.67s；补齐 AC12 的6份 v2/CAS/lease/协议测试：65PASS/0FAIL/0SKIP，1.26s。完整原输出见 raw/focused-tests.log、raw/v2-protocol-tests.log。build、check:agent-sessions、npm ci --ignore-scripts exit0；high审计 exit0，0high/critical，2moderate保留。
- **原包**：本次标准安装的7个 Pi1.4.0 包与 MCP1.32.2 共3231文件，对首审封存且与本候选未改锁文件 SRI 一致的registry归档逐文件 hash 完全一致，无缺/多/改。`raw/official-packages/comparison.json`列当前安装绝对路径与逐文件 SHA。package/lock/白名单/冻结v0.2与v0.5均无变更。`git diff --check` 仍报新增测试 EOF 空行，为格式项，不当功能阻断。

## 保留的失败与未验范围

原探针失败未删除：sdk-ui attempt1 用错绑定按钮定位器；attempt2/3 使用初始手工合成 catalog，缺 metadataFingerprint 被产品正确拒绝，且未给新 task 显式选当前配置，原 project 固定旧配置导致未命中合成 Provider。按原公开 catalogServiceTools helper 和显式 configurationId 修正夹具后 attempt4 才通过。前三轮日志、脚本和截图均保留，**不是产品 RED**。首次 revoke 截图抓到 loading，保留在 raw/revoke；补抓明确等待遮蔽文本的 settled 图在 raw/revoke-settled，不以 loading 图冒充完成状态。

本次完整 `npm run check` **NOT_RUN**：已证产品阻断后与 PM 明确协调，完整重型套件留修正后的最终完整组合一次执行，未沿用首审 PASS。当前记录无 PR/CI/main CI、用户真实产品截图确认、真实GLM/LLM、真实GitHub业务外派、私有资料/凭据、macOS或设备运行。这些均待执行，不用合成成功代替。expiry/新建包/进程重启后的全部实 Host 组合与完整 compact/tree 现场路径本轮未穷尽，矩阵明确 PARTIAL。

## 证据边界与交接

`matrix.md`逐条映射 AC01–AC14/E01–E06、四原则及Demo骨架；`commands.md`给执行记录。封存 manifest 仅收必要可公开合成证据与脱敏 HTTP 导出；排除 live data/projects、原运行目录、cookie/authority/config/credentials文件。原日志仍留获准本地位置，不扩大分享。源/测试/spec/冻结件/首审封存证据保持只读；最终 seal 后本目录停写。待 PM 给新完整 SHA 时另建最终复核根，不追改这次 FAIL。
