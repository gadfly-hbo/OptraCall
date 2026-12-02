# 证据索引与复现

完整候选 `5c0c8d24ed06bbf7531e759fa9ecffe8bcc597e6`；冻结 `ee4afd104a0c3ac1529b772b795653b901598272`。结论、优先级、源码行号见 [report.md](report.md)，冻结条目映射见 [matrix.md](matrix.md)。所有人物/账号/企业/业务正文均为合成。

| 证据 | 入口与性质 |
| --- | --- |
| 真实新SDK主阻断F1 | `migration-probe.mjs`、`raw/migration-r2/observations.json`、去合成认证字段的`provider-requests.sanitized.json`、`wide-state.json`、`narrow-state.json`及native字节。高权read成功，旧work由真实HTTP创建；收窄后原上下文无旧正文，但新5工具缺失 |
| 确认/丢稿F2/F6 | `product-review.mjs`、`raw/product/ui-observations{,-ready}.json`与同名DOM；完整body另在`outbound-body.txt`，真实UI确认201见`ui-authorize.json` |
| 历史再准入F3 | `raw/pm-supplement/host-dto-response.json`与原探针/FAIL；`read-policy-probes.*`的原1PASS/2FAIL。PM执行，本实例读原件/核代码，不称自己重跑 |
| 审计正文F4 | `audit-probe.mjs`、`raw/audit-probe.log`、`raw/audit-probe/observations.json`；原Store/原平台fixture，auditOnly开始即true，读评论且返回新交付文件名，preserve/resume均0 |
| 绑定UIF5 | `unbound-ui.mjs`、`raw/product/*unbound*`及图；同一有效资格项目新建无绑定task，正常UI无Host绑定控件且转向禁用个人连接 |
| 默认开启F7 | `raw/product/bootstrap-http.sanitized.json`的未传开关policy，以及`raw/pm-supplement/default-flag-probe.*`的3对照/原FAIL |
| 正常Host安全路径 | `product-states.mjs`、`raw/product/states-http.sanitized.json`、`upstream.json`、`revoked-summary.json`；实际UI授权、同renderer原字节MCP发布、撤权单次固定cancel、暂停与遮蔽。pull上游缺该工具导致connector_failed，未说云端验收成功 |
| 原企业边界 | `enterprise-change-probe.mjs`、`raw/product/enterprise-change.json`：不同企业重归属409，旧内容未解锁；这是原边界正例，不是新漏洞 |
| 焦点/布局 | `focus-probe.mjs`、`raw/product/focus-observations.json`；三宽初始焦点/inert/Escape返回。`ui-details-observations.json`记录三宽文档无横向溢出，但不代替视觉阅读 |
| 全量工程检查 | `raw/check/full-check.log` / `.exit` / `ui-build-identity.json`；4450总/4249PASS/0FAIL/201SKIP，原脚本一次运行，完整build通过 |
| 原包/audit | `official-integrity.py`、`raw/official-packages/`归档及comparison、`raw/npm-audit.json`、`raw/npm-resolved.json` |

实际产品截图在 `raw/product/screenshots/`。同视口亮暗每种都有 task、ready抽屉上下、unknown抽屉上下、空external、授权页/授权表单、legacy-history、revoked及revoked-card；另外1440有真实已授权/已发布/pull失败。390/1440亮暗有无绑定抽屉及禁用个人连接区域。冻结对照原图在 `raw/demo/`，与实际产品分开。亲自查看了代表性的三宽亮暗、抽屉、授权表单、历史、撤权和无绑定画面；未将生成文件或DOM文本单独当成UI一致性证据。

可先查看这些完整原图：

- 冻结 `raw/demo/1440-light-task.png`、`1440-dark-drawer.png`、`390-light-frozen.png`。
- 产品 `raw/product/screenshots/1440-light-task.png`、`1024-dark-ready-drawer-bottom.png`、`390-light-drawer-top.png`。
- 产品 `1440-light-unbound-drawer.png`、`390-dark-unbound-connections.png`、`1024-light-policy-form.png`。
- 产品 `1440-dark-revoked-card.png`、`390-dark-legacy-history.png`。

复现只使用新的隔离运行根。Node25.9.0标准安装后，构建并stamp候选，运行`product-host.mjs`（它仅建立合成fixture与回环上游）；其首次工具目录种子有意保留曾观察到的metadata缺项状态，先运行`refresh-fixture.mjs`补齐产品真实catalogServiceTools元信息再跑ready/正常发布探针。其他脚本依赖它生成的新fixture身份，不使用交接时的认证cookie。绝不将排除的运行根或合成认证状态拷入真实用户数据根。

所有被排除的原认证字段都只属于此次自建合成Host。交接副本的redaction-index记录原字节hash/长度与脱敏结果；上下文/工具/业务正文、响应code、对照身份和请求序列保持。必要原失败完整日志仍在；迁移首试大量重复轮询用gzip无损保存，未用摘要取代原件。manifest仅列交接payload，不包括运行配置/连接凭据根、node_modules、全量测试自生的`.local`或未使用的临时文件。

自建Host已正常关闭，41077不再监听；原候选tracked工作树仍干净。此包无GitHub写入、PR、合并或设备采用动作。
