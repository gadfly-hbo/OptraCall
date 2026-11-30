# bde3de6 非作者 UI 与交互复核

固定候选 `bde3de6cdcf4da38476a91068ae42921dff7d6b3`，复核者 `/root/v05_3459_ui_review`。本轮受影响 UI/隔离工程范围 **PASS_SCOPED**：171 行为 158 PASS_SCOPED、7 N/A、6 NOT_RUN。没有整体产品/PR/采用 PASS；AB21 仍 NOT_RUN，候选特定用户截图确认、完整适用检查、PR head/main push CI 分别等待其实际结果。旧3459、109、81、9b、ef、52、c419 FAIL及原图不回写。本报告中的“本人”只指本复核者。

## 身份与边界

冻结 `7cc59ea57d16848667d3f743d37c743dfb5650d1` 的完整 spec/tasks/ui-demo/guide，四摘要及字节数见 `inputs.json`；候选四件逐字节相同。原171行ID、baseline、expected保持，与109原矩阵核对。本人此前已完整读冻结文本、在真实Chromium操作各Demo场景并view原图；本轮仍从这些冻结要求及既存DOM/CSS骨架核对，不能以复用原组件免除设计差异。`pre-expectations.md`保留历次前置预期的沿用记录，开头旧版本标题是历史内容，末段为本轮modal与310/17要求；不把历史131字符串当当前SHA。AGENTS、工程规范v1.18 §§3–4、四原则/IN01–07按适用范围阅读。代码图工具不可用，使用rg；未委派他人。

本人detached源码tracked零修改，Node25.9.0 clean build成功；immutable dist已复制，Host实际uiRoot指向该副本。tree `5247140ac3e7e2facee28e12903dfeb5b6592238`，build `2026-11-30T11:42:44.407Z`，dirty=false；各bundle hash见 `dist-manifest.json`，`service-identity-facts.json`核9个实际Host静态响应（3Host×index/JS/CSS）逐字节与该immutable dist相同。浏览器为真实 `/usr/bin/chromium`156/Playwright1.62，辅助Node24；原PNG未编辑，无CSS/DOM美化或静态仿制产品。数据全为本地合成，真实出站在fixture/浏览器拦截；合成平台签名/App/run/protection元数据不能证明真实安装。

隔离服务：normal `http://127.0.0.1:52565`、冻结Demo52566、configured normal runHost52567/control52568、真实已有图normal Host52575。数据分别为本证据根normal2、cloud2、graph-current，与其它Agent/真实业务隔离。configured使用默认0600私有配置发现、官方MCP schema/ACK、原receiver及真实本地裸Git/CAS；不用fake-ready hook。Graph复制独立runtime合成资产，用原SemanticGraphService/真实固定Semantica Python/标准MCP/原Pi/native得到definition/source/impact，再从实际产品打开已保存结果。截图metadata用UTC，浏览器日期显示Asia/Shanghai，主题由computed data-theme/色值核实，不以文件名推断。

## 本候选实际操作

* 资产、固定Skill、同包参考、已有真实图、保全文件均恢复原生居中模态。桌面570px，390px宽356px，固定header/footer、正文独立滚动，符合冻结modal骨架；准确标题/版本/hash/状态/来源仍来自原读取端口。c419内联两项FAIL保持历史原件，不用未来用户截图批准追认为旧PASS。
* 三宽1440×1000、1024×900、390×844，亮/暗逐一实际打开Skill/参考/企业正文/已有图/真实保全文件。初焦点在关闭按钮；30Tab没有落入页面背景，原生:modal为真。Escape、footer及backdrop关闭恢复准确原目录触发点，嵌套参考也返回原Skill目录按钮。正文region tabindex0的ControlHome/PageDown/Arrow实际滚动；已有图内部overflow pre也能真实Tab进入，并用PageDown滚动原来源，无需鼠标或DOM注入。24场景首次采样有1次graph1440暗PageDown尚0、随后Arrow已748；保留原事实，以更充分稳定/滚动时间重验711/751通过，非修改产品或断言。`keyboard-read-results.json`与followup都保留。
* Skill真实HTTP失败/重开恢复；受控延迟原请求，关闭时abort，迟回不重开且焦点不跳。文件同样关闭中止、迟回无重开。另在原Pi真实running期间打开文件，Escape关闭后同request仍running，最后completed，0 stop请求。原报告准确引用drawer是既有专业合同，仍独立原生drawer，不能把资产模态与其混为一谈。
* 实际receiver固定36906B result.txt，原manual pull校验保全，UI分0/16000/32000三段读取至独有EOF。拼接字节数和SHA `2e050e2985ce69e6db77a877c5465318eae02ddbb98c5d4c85aee540dd72ee1c`完全匹配manifest。网络失败仍标明上次成功预览，保留原正文/offset/hash；恢复后原文件可读。错owner/path/负offset实际HTTP404/400，不以伪JSON测试代替。人工读取前后Provider5/RPC3/REST519均相同，0额外模型/GitHub调用。
* 三个外部页面三宽亮暗18场景，公共标题、来源、四tabs、主标题及grid边界完全同界；1440为213..1407、1024为213..991、390为16..374。无整页X溢出；返回按钮不缩成竖排。桌面/中屏原侧栏310px，gap17；Task聊天与报告新build也实测310/gap17，手机单列，未用旧320截图代最终。`layout-facts.json`、`shared-layout-facts.json`及对应原图。
* 新build重跑Case四tabs、当前/全Case事项范围、浏览原任务4tabs及依据页、返回原Case精确task行焦点；6类Task分别内部0work→0work，原草稿/报告保留。抽屉3宽亮暗初焦点ed-goal、背景inert、32Tab未逸出、Escape返回触发点。报告3宽亮暗及桌面准确来源展开/390drawer、原保存报告SHA保持；设置实际滚到本次四区，未连接阻断只影响外派，本地MCP状态与延后WB/远端MCP不可启用可见。
* 为新布局重拍关键失败，实际新Task由原Pi提案、原UI准确授权/auto=false、官方MCP发布Issue102、真实receiver claim，UI明确“已领取，待开工”；坏hash文件真实登记后原pull，0新Delivery、0Review、0失败核验按钮。工作与交付两页中文说明“交付未保全，不能验收”，正确亮/暗红色。未拉取标签、同页延迟review刷新/SSE、mixed旧成功+新失败、UNKNOWN/控制pending/暂停取消/终态选择等使用本人52/ef/81既有实际工程事实；源等价边界见下文，不声称在bde全部重跑。

`viewed-originals.json`只列本人确实view_image的原图。未列的生成截图不能自动称已目视。必要最终图与各图source/build/入口/viewport/theme/time在公开清单；原DOM HTML保留私有根，公开只导计算布局/主题事实，禁止原HTML及native/Provider记录外泄。

## 全171与源适用性

`matrix.json/csv/md`逐原spec行、task与Demo页面/状态/交互标出实际、证据、执行者与限制。`source-applicability.json`核定52→bde仅新modal及原读状态/abort、CSS骨架与CNR legacy helper；App/WorkMode/Case/授权/设置、原拉取保全台账、原Skill/SDK及依赖路径不变。旧52/ef/81/9b实际运行保持原SHA/时间/模型/图事实，不改称bde重跑；旧页面整体布局不能当新310/17原图，本轮均有新相关原图。LF/文档/测试-only后续提交不是本build，适用性由各后续审阅另记。

后端引用均明确是同伴本人实跑：runtime9404原Store/Skill→标准MCP→原Pi→原报告、typed缺失/撤权/版本/profile/run/cancel/迟到；graph/rollback81的真实Semantica/原来源/5MCP及旧main被动读回，receiver81正常私有配置/官方MCP→receiver真Git→manual pull/保全→Pi读核验与4320GET/1800写/6严格负控；runtime/receiver9b owner DTO及纯localGET原因。CNR e53由非作者原public domain/helper/原Host/Pi实证waiting→waiting→ready、首POST202及owner/UNKNOWN保全；本人浏览器不冒认该runtime实跑。其完整固定版本与限制见各公开报告。

AB20云端“receiver→原报告”另由receiver同伴在同一bde真实单链闭合，work `c87c7979-2c6f-4cf8-bb95-bee1b75d24ce` / delivery-round1，原receiver/CAS→原connector manual pull→同Task/Pi正文3块及固定文件→accepted→write_report→HTTP持久读回56173B、SHA `d14761c33f8c14bd97413835156e3903a471413d1a0697d91b201bb847be488b`，见独立receiver-bde报告。没有把81“receiver至读核验”与9404“seed至报告”拼成一条实跑。

## 保留边界与未验

当前没有本复核发现的未关闭确定UI合同缺陷。PASS_SCOPED仅上述合成工程及真实产品界面路径，不证明真实GitHub安装/权限/签名创建/Actions队列、真实模型/业务/专业质量、macOS沙箱/物理设备/数据库全版本回退或部署采用。真实平台故障恢复只在合成negative范围成立。AB21/E10/E11/D04/S12-L212/L04 NOT_RUN；历史准备/延期条目7 N/A，不以此豁免实际可运行工程路径。

本人未执行当前完整npm check/CI/PR/merge/Issue写入，作者或同伴定向测试不替代它们。PM当前完整check及旧超时FAIL/串行重跑分别保存，不由本报告覆写。真实产品截图仍须PM逐张查看并向用户展示，获得当前候选具体确认后才满足截图门禁。

初始夹具/定位器失败脚本及已捕获日志保留；仅在工具结果出现的定位器失败以typed说明记录，不伪装成原始stdout：tsx不可用启动、heading/p匹配二义、错误“读取原文”按钮名、文件只取第二段就等第三段EOF、不存在delivery-tab、Case hydration时过早点tab、fixture claim早于实际publication完成。最后一项继续同Task/Issue，无重发。原生run开始事件刷新可能移除尚未加载的读取面，忙阶段检查改在开始事件稳定后显式打开；未把前次无正文定位超时当产品FAIL。详见export-notes与实际脚本。只读源码与旧证据，未改产品/测试/冻结输入，无远端写入。
