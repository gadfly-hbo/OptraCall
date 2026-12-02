# [功能实施] 企业会员包消费项目的受控零摘录外派

**当前仅草稿，尚未发布、不可领取。** 发布时PM填入用户确认回执、固定提交SHA与Issue170结案链接；去掉本提示后才可领取。用户已决定设计#170结案后另发本实施单，由其他Agent领取。不得把草稿或旧作者PASS视为产品开工授权。

## 问题与结果

现有会员包受限消费任务按旧合同禁止个人账号连接和外派，不能简单删除guard。将已确认方案实现为Host受控窄出口：企业权责方一次授权项目零摘录外派，任务用户逐工单确认完整出站字节，原Agent在范围内自主发布和核验。个人账号任意工具仍禁用，内部完成始终可选；历史高权工单不能经新工具重新流入收窄后的会话。

## 唯一验收基准（发布前补全）

- 用户确认回执：**待PM填入**。
- 冻结设计提交完整SHA：**待PM填入确认的v0.2提交**；main已核到`c6372fcf1ea80d151ec98c5cd17cb216de7d3f92`，领取时核最新main并整合。
- 同一固定提交下`openspec/changes/member-pack-external-dispatch-design/v0.2/`的[spec](spec.md)、[tasks AC01–AC14/E01–E06](tasks.md)、[可点击Demo](ui-demo.html)、[阅读/生产映射](demo-guide.md)和[result](result.md)。发布时将以上相对链接替换为固定SHA的GitHub链接，并给出可下载打开的单文件Demo入口。
- #170原稿`fd3ea1d017c2beaa8685345586838ebce1062460`、[首审](https://github.com/gadfly-hbo/OptraCall/issues/170#issuecomment-7329621251)、[证据f1a78](https://github.com/gadfly-hbo/OptraCall/tree/f1a78c985ca1dbd8d89a6afffea60191f885e705/openspec/changes/member-pack-external-dispatch-design/evidence/pm-first-review)保留；它们是因果/历史材料，发生冲突以用户确认v0.2为准。原一期冻结v0.5不修改。

## 实施范围与完成条件

完整实施AC01–AC14，不把“后续再做”替代本单历史/权限/撤权边界。共享文件由一个领取方串行闭合E01–E04，再集成UI。

1. 同一ResourceGrantStore加明确`external-work` kind及`external-work-zero-excerpt` operation，只对原权责方验证后的项目授权。新操作不暗授读权、不改变建设owner旧scope、不走detail默认分支。
2. Host-only可信连接绑定与统一resolver接入所有调用，包括#167准确repositoryFact(s)、选项/发布/收件/kickoff/pull/会话profile/轮换/invalidate/affectedTasks；受限个人账号port仍拒绝。
3. 新v2冻结policy＋所有新旧读取再准入：工具/列表/分页/HTTP/UI/模板/交付/评语/恢复上下文，权限收窄立即退役。缺元数据不返回正文、不得回填安全标记；普通项目合法历史保持。
4. 固定issue-create与review/supplement/cancel控制；任意issue-comment和本地review.reason出站拒绝。撤权有限cancel例外只豁免会员包资格，不豁免owner、原连接/仓库或字节门禁。离线/失败/UNKNOWN和幂等审计恢复分别验收，pull不再接收正文或续接。
5. 实现确认Demo的任务卡片/抽屉/授权条目/历史遮蔽与失败恢复，亮暗三宽；Demo评审导航/合成回复/模拟栏不进入产品。云端原CAS/lease/交付核验保持，不增加后台轮询。

优先修改既有接缝：

- `src/host/server.ts`、`member-pack-host.ts`、`resource-grant-store.ts`、`project-store.ts`；`extensions/business-plugins/studio/enterprise-pack.ts`的授权类型/显式判定及原授权路由。
- `src/host/external-agent-port.ts`、`external-dispatch.ts`、`external-work-{types,store,proposal,issue,control}.ts`以及原service-connection-manager接线；根据实际调用链补同源适配，不复制第二套运行时。
- 原ProjectAgent工具注册/profile、统一`agent-sessions`业务适配和原权限退役生命周期；受影响共享接缝按IN01–IN07/Interface v3记录。
- `src/host/ui/{external-dispatch-client.ts,external-dispatch.css,member-pack-client.ts,project-types.ts}`与实际所属页面；相应权限、历史、真实SDK、云端协议、UI回归；`docs/agent-session-integration.md`和本任务结果记录。

领取时先定位真实路径，列最小实际改动范围；发现必须扩大权限/公共合同先报PM，不借可改路径改变冻结产品设计。**不改官方Pi/MCP原包或import白名单、不升级依赖、不降审计标准、不改一期v0.5、不启用WorkBuddy/外部远端资产MCP，不做全企业DLP承诺。**

## 领取与交付

- 先读最新根AGENTS、工程规范、统一会话接入、本单和#170最新记录。留言“领取 · 实际Agent/实例 · 独立分支 · 最新main完整SHA”，回读确认唯一写入归属；本单由PM以外Agent领取。
- 开工前实际在浏览器阅读冻结Demo，提交DOM/CSS/生产入口映射；从AC导出正反例，保留因果RED/原FAIL/UNKNOWN及原件。普通内部合法读取正例不可删，不把旧fixture失配标产品漏洞。
- 沿四原则复用官方Pi1.4.0/MCP1.32.2和原会话。Mock的GREEN只证明对应隔离层；真实模型/平台/macOS/设备分别标明未验范围。
- 受影响全量检查、audit、真实SDK权限转换与历史读回归、v2链、实际UI三宽亮暗对照及非作者完整独立复核。必须针对完整候选逐条映射spec/tasks/Demo，不能仅交总PASS。
- 完成后推送、回读完整SHA并停止写入，交PM spec/tasks/result/证据/原图/失败和回退。**领取方不开PR、不合并**；PM审核后按工程规范完成用户真实截图确认、PR实际head全量Check、获授权squash及main push全量Check。用Refs，不自动关单。
- 原件与新成果保全，默认关闭新能力；回退关受限新外派但保留安全cancel/审计、普通合同和已证收口，不覆盖数据。
- 不授权读取凭据或私有业务资料、真实业务外派、目标仓工作流安装/权限修改、设备启停部署或未获准模型调用。需要真实环境时列具体范围交PM按现有用户授权处理。
