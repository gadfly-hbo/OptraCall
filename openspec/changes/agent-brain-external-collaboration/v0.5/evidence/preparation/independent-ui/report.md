# v0.5 静态 Demo 独立 UI 准备复核

2026-11-29 UTC · 非作者 `/root/issue155_v04_ui_review`（沿同实例承担 v0.5 独立复核）· 源工作树全程只读。

**结论：限定 UI 准备通过，可将当前版本交用户确认。** 所测范围无遗留准备阻塞。云端/本地状态分离、一键拉取、离线恢复、错误/取消/重复、控制请求确认及继承 UI 符合本轮预期；发现的时间展示和待处理原因问题已修正并补验。本结论不表示产品已实施或真实 GitHub Actions/本地 MCP/模型链路通过。

## 范围与固定身份

先完整读 v0.5 spec、tasks、demo-guide、cloud-receiver-research，再写 [浏览前预期](expectations-before-browser.md)，随后浏览实际静态 Demo。根 AGENTS.md 与工程规范 v1.18 摘要与前轮已读版本一致，继续执行独立只读、实际看图、DOM/CSS 与逐项矩阵要求；未复用 v0.4 PASS 代替本轮操作。未委派 Agent，未改三件、产品源码、旧证据、Git/Issue、仓库设置、真实服务或设备。

工作树 HEAD `7dbfee3fd09915c9209aef3a720ac53ecee0f0ef` 只是记录基线；新目录尚未提交，文件身份另列：

| 文件 | 当前 SHA256 |
| --- | --- |
| spec.md | `fe868a7fac2199e77d2c2caea7a0b469b1a6b9ca59041250ce22de0f22e88e7c` |
| tasks.md（运行受验） | `584cc3075a7434c6216ad68f2896dbd9ea478157b25e56d6bb6dfda83af5e43e` |
| tasks.md（仅 P03/P04 收尾勾选） | `c9b43e4b09014068441635467b551bcf06aaa7a26251bd8fcc1b315326b44703` |
| ui-demo.html | `702fcc05759dfee86fc21a84079e9429900177be5a8b25b8fefedfdd1e199c25` |
| demo-guide.md | `0c66e3361289f38d1b59e27c0bd597e821d1eb213e6a4254c3d70b1c2700585f` |
| cloud-receiver-research.md | `0997440027b1f7caa0eaf10e68d76a07e752560bce1a47e1be16a1f30afb760f` |

最终加载的运行脚本与源码脚本同为 `e524dc1f2355664bc1314e0d45831e58155e6062849576835478be17215a3f0b`。见 [初始输入](input-initial-identity.json)、[最终运行输入](input-final-identity.json)、[确认包元数据映射](package-metadata-identity.json)；原始输入、每阶段实际 DOM/状态和脚本都保留。已实际 diff P03/P04 仅勾选变化，P05/P06 与所有工程项未完成，不改合同/产品/构建/配置/运行 UI，原证据继续适用。新增 preparation-result 已只读核对为汇总和 NOT_RUN 声明，不构成本轮新的运行输入或工程通过。

v0.4 spec/tasks/Demo 仍分别为 `94735ea7…` / `10867947…` / `f4c59835…`，与原准备包相同；v0.5 使用独立 `optracall.task-market.v05.confirmation` 命名空间。

## 实际操作与观察

使用 Node Playwright、`/usr/bin/chromium` 真正渲染及操作 `127.0.0.1:4190` 静态文件。路由仅放行该 loopback，未请求外部地址。全部企业/账户/素材/回执均为合成。截图前正常回顶，DOM 记录视口、时间、window scroll、矩形、computed style、可见文本及独立 local/cloud sessionStorage 状态。没有注入业务状态或临时样式来制造通过。

保留 132 份原图；实际 `view_image` 查看 43 份，详见 [图像阅读清单](viewed-images.json)。[109 行矩阵](matrix.tsv)（另有 [JSON](matrix.json)）逐项列 spec、全部 AB、全部任务与场景的预期、实际入口/代码、证据、差异和结论。每阶段命令/检查器在 `review-r01.cjs` 至 `review-r05.cjs`，原始输出及 manifest 在 `raw/`，DOM/状态在 `dom/`。

1. **云端变化没有偷改本地。** 授权发布后本地为“已发布，尚未拉取”，没有上次成功时间。云端模拟领取后本地对象、可见快照、执行者、时间保持原样；手动拉取后才显示“已领取，待开工”。独立 start 回执才显示执行中。云端交付登记时本地仍无交付文件，直到再点击拉取。
2. **本地关闭/恢复不自动读取。** 演示关闭本地时云端仍确认领取及登记交付；恢复保留旧发布快照。reload、页面往返、focus/online 事件与短时等待均不触发拉取。关闭进行中的本次同步使旧 token 失效，恢复后仍须手动读取。这是合成“本地关闭”交互；真正关闭浏览器后没有云端 JS 服务，未把它当真实 Actions 离线证明。
3. **单次拉取有边界。** 同步中按钮禁重入，可取消。旧响应不覆盖新一轮；拉取开始时固定的 running 快照可在云端已 delivered 后仍准确显示该次 running，不冒称实时。成功后的明确时间/版本/事件在下一次故障中保持；演示网络恢复后不自动拉，再次点击才导入新状态。重复拉取不重发 Issue、重复判断或重置已保全字节时间。
4. **本地保全、核验与云端控制分开。** 新交付拉取完成先可观察到已保全但未作原 Agent 判断；随后自动核验是独立演示运行。关闭许可则 pending，手动单次不改后续许可，busy/paused 仍阻止。接受/不接受/补充/取消保留本地结论或立即暂停本地处理，但云端快照不随控制请求改写；仅下一次拉取匹配 requestId 的确认才清 pending。提交控制后立即开始的旧快照不能冒认 ACK。
5. **云端按时事实不被本地晚取抹除。** 晚拉取仍保留合成 onTime，当前外派期结束不会把已接受交付重判迟到；依原 Task 当前权限可手动核验。云端 acceptedAt 与本地 preservedAt 分别展示；仅链接/错摘要不生成保存时间、不提供正文或核验入口。真实跨小时/跨期事实与证明未验证。
6. **控制和失败状态可区分。** 未启用接单器阻新外派，内部和本地资产仍可用，启用按钮显著是模拟。排队无有效 claim，不显示开工，队列恢复后本地仍须拉取。已交付不能重领。同 Issue 补充控制未确认前不能本地增加 revision；云端确认后第二版只增加一次，旧不足、原 work/Issue 和额度保留。UNKNOWN、重复领取、链接/hash不足、身份变化、过期/迟到、同键冲突、超范围补充均操作留证。
7. **原 UI 和准确授权保留。** 六类 Task 内部选择、四入口往返、每 Task 草稿、原报告 UNKNOWN、Case 四页签/事项范围/准确返回与焦点通过。本地资产精确正文、Skill v1.0.0/同包参考/来源图、空/故障/缺失/撤回和企业名称关联均复核。b-only 与零摘录贯穿云端/本地 claim 和交付示例，不冒称采用未发资料。设置没有 WB/外部资产 MCP 启用入口。
8. **三宽亮暗及键盘符合所测范围。** 1440×1000、1024×900、390×844 操作 Task/Case/资产/设置/工作/交付和授权，无整页横溢；180px 侧栏、310px Task 右栏、标题/来源/tabs/主区同边界；窄屏单列、任务表局部滚动。授权桌面 540px、窄屏全宽，初始焦点、Tab 圈定、Shift+Tab 环回、Escape 返回触发通过。时间字段增量又补六组合交付截图；原因文案最终增量按四种状态补验，不改变结构/运行逻辑。

设计层四原则符合所测范围：云端只是 Host 治理，不代专业判断；Agent 查读/方法不强制固定步骤；原 Pi/资产权威的职责仍保持；日常无需本机常开、维护端口或搬运回执，首次受审接单器维护与日常手动拉取目的明确。实际 Runtime/官方包/权限等未检，不能从设计声明推出工程符合。

## 原发现与修后结论

| 记录 | 原始事实 | 修后独立证据 | 当前结论 |
| --- | --- | --- | --- |
| UI05-TIME | r01 无 acceptedAt/preservedAt 明确展示，仅 submittedAt/lastSyncAt；无法核对两个时点 | r03 独立时点/ACK保留检查；r04 localized-time-values；`r04-pending-reason-on-time-delivery.png` | 已修，限定 UI 通过 |
| UI05-REASON | 按时晚拉取/未授权自动核验的 pending 却一律解释为忙或暂停 | `r04-pending-reason-{normal,busy,paused,on-time-delivery}.png`，四张均实际查看 | 已修，限定 UI 通过 |
| 故障覆盖入口 | 初稿 sync-failure 场景从未成功拉取状态开始，无法体验非空旧时间故障保留 | r03 `failure-keeps-known-time-version-events` / `recover-waits-for-click` / `explicit-retry-imports-new-claim` | 已补入口并通过 |

详见 [发现历史](finding-history.json)。原 FAIL 观察、截图和输入保留，不反写成原版 PASS。

原始运行输出另有三条验证器错误，详见 [分类记录](corrected-validator-findings.json)：r01 未限定 main 的 internal 定位器匹配隐藏旧对话框，r03 用 ISO 字符串匹配已本地化的显示日期，r04 把“原任务正忙”误判为不含“原任务忙”。分别以正确限定入口、浏览器同口径日期和真实原图/DOM/状态复核；这些不是 Demo 缺陷，不用作产品 RED，也不删除原输出。总检查数量不能代替逐项矩阵。

## 未覆盖项及交接

- 全部 AB01–AB21 的**实际工程验收仍待执行**。未运行真实 GitHub/Actions、仓库 workflow 安装/权限/保护/状态 ref、CAS/丢 ACK/队列丢事件补扫/可信证明、实际外部 Agent、MCP/Store/SDK/Pi native、模型、持久字节保全或专业效果。research 只完整阅读，未另请求其外部官方链接。
- 真正断进程/关浏览器后的云端执行、真实限流/分页/重启、评论编辑删除/攻击者身份/租约续期释放、超限文件、云端几小时按时/迟到、跨主体幂等/权限撤销、配置/归档/目标/Case 准入变化、旧远端资料兼容回退未作实际验证。部分没有逐动作 UI 模拟，矩阵保留文档合同与 NOT_RUN。
- 无实际产品截图一致性、用户三件确认、产品回归/CI/PR/合并/部署或设备采用。屏幕阅读器/跨浏览器/完整 WCAG/缩放未做，本轮为 Chromium 规定视口可读与明确键盘路径。
- 文件只写指定 `.local/issue155-v05/ui-independent`。PM 应实际读取报告、矩阵及必要原图/DOM，记录可访问并维护持久证据索引。本复核不执行上传/推送/清理；准备结论不能替代确认后工程和未来 PR 前真实产品截图确认。
