# Issue #176：PM 最终产品候选非作者复核

**固定产品 A26 的受影响功能、安全边界与四原则复核通过，最终完整 workflow 通过。Task 按钮主次层级有已记录的继承差异，UI 最终接受待用户截图确认；不能记为工程结案或 PR/main CI 通过。** 产品为 `a26e44dd51f96e6dec1552a2e1935250218e1c9a`，tree `bf47e18d8b79cdc0b0d79f2e9bba6e18e1c4f607`；用户对该最终候选的真实截图确认也待执行。逐条 AC01–AC14、E01–E06、原问题与四原则见 matrix.md。

复核者 `/root/issue176_r1_independent` 独立于 R1 及 PM 全部作者。只改独立证据根，不编辑 tracked 产品源、测试、spec、冻结件或首审证据，不做 GitHub 写入、PR 或 merge。独立树标准安装并构建，实际 Host health/stamp 均为 clean A26。所有资料/Provider/MCP上游/凭据均为明确合成，只有loopback服务交互，无真实账号、专业LLM、GitHub业务、设备或私有数据。验证 Host/Browser 现已全部关闭，41079 无监听。

原 R1 候选 `1d8ef0ddda33102fdca8c1bf57c73c80d0e36293` 的 REQUEST_CHANGES 已封存于 `/workspace/issue176-r1-independent`，manifest SHA256 `ffb436f971008612fd863d74b49b97ed02daae6b951ca658c0eded50cdb0c439`，212载荷/65,591,845字节，保持停写。原 3P1/2P2、旧 FAIL/UNKNOWN 与首次审查证据不追改。PM 各中间候选新发现也保留其原身份、日志和修复前后证据；`raw/lineage/source-identities.json` 是现在只读 git 派生的历史源码字节/hash，不冒充历史运行捕获。

独立先读候选 AGENTS、工程规范 v1.18、Interface v3 接入说明及冻结 `ee4afd104a0c3ac1529b772b795653b901598272` v0.2 的 spec/tasks/Demo，再看作者自述。冻结 Demo 与实际原产品均真浏览器操作/目视，按1440×1000、1024×900、390×844亮暗对照。graph工具不可用，rg加原调用链降级。未注CSS、未静态仿制或改冻结Demo，也不把“下载/生成了截图”冒充实际查看。最终推荐图已逐张查看，见 user-gallery.md。

已独立验证的核心结果：

- 原 Host→官方 Pi1.4.0→合成 Provider→官方 MCP1.32.2 connector→本地合成上游，五窄工具实际成功执行，个人 service 工具0。完整显示正文=原renderer冻结=实际Transport，title=实际Transport title=summary；最终3851B，SHA256 `9f1f85f80c164c1fcce7a0607326034cd8e176b91fa55f47e0002ede6db3ea77`。本地 review.reason 不出站；交付经原Store API合成seed，此证据只证明实际消费/核验/固定control，不冒称cloud保全或真实平台。
- 缺完整确认、篡一字节、旧permission/binding epoch精确拒且新work0；preview原Store version0→0/works0，无新业务副作用。普通/建设owner保持原无新增确认合同，旧mp缺bindingSelectionDigest failclosed。520+合法summary原样通过；textarea/max4000恢复，非法换行/边缘空白保留输入、清旧预览、禁确认，可恢复。冻结Demo的summary本身未校验换行，不伪称Demo拒绝；Host原字段合同才是该拒绝依据。
- 真高权CSV读取→生成旧普通work→收窄deny-detail，原Pi有资格后的新窄工具准确 `external_work_policy_unverified` 拒读旧work；新Provider不含旧customer/goal/summary。不是缺工具或更早cancel保护的假PASS，旧grant不回填policy，原件保留。
- 原Store文件锁等待与tmp/rename提交窗口内撤权、最后canPreserve await内cancel，修复后均无新delivery row/body/file；末端并发失权DTO不回新正文/文件名。使用原公开transaction/文件锁/回调，不改或替换SDK方法。core facade在Store读后再取policy拒绝；独立synthetic callback仍有eligible字样，只断言readable=false，不冒称reason准确。
- auditOnly含本地UNKNOWN cancel仍不拉全量comments/新交付正文，0保全/0resume/0新filename投影。精确verified原cancel receipt能核定停止，publication UNKNOWN保持原样；错ID/hash/principal不确认，真实24h额度仍429，25h后精确已证停止才释放新执行槽，不捏造publication bodyHash。
- 最终真实重绑定后下一Pi请求无旧goal/summary/review.reason，原work/delivery工具均实际存在且精确policy拒绝；原native前缀字节保持。首次挂载不填旧建议；跨客户端改绑定使options1→3并清稿；numeric原native timestamp>=原contextStartAt的新建议仍可正常填入。不是把全部提案删掉造PASS。
- 原管理HTTP `/api/service-connections/github/disconnect` 触发原global invalidate：另一个已绑定无work Task的打开中旧稿清空、通用提示不回显旧内容，原floor退休为null；旧主任务下一Pi请求无失效前新proposal/旧goal。没有重新配置Provider来掩盖上下文退役。
- 完整API与DOM再读：绑定后11个原GET整包（不限snapshot.messages），并重读task/summary/options三路200，旧Host自动授权通知goal、summary、review.reason均不出现；实际chat/history DOM同样不出现。原Hostrun回执明确userQuoteEligible=true的用户原话在整个Task payload和chat DOM均保留。false/unknown仅表示不足以提升旧原话豁免，不推断机器人身份、不按正文前缀猜测。相关原native started回执与消息已必要脱敏导出。
- 同epoch取消复开保稿；变epoch旧稿仅隐藏内存保全，无旧标题提示；六布局正常focus/inert/Tab/ShiftTab/Escape返回已实操，后续差异未改该焦点逻辑。最终六布局重新实拍、390 client/scroll390/390，完整body/hash折行可滚至register末尾。原授权grant撤回/重复撤回后cancel总调用仍1、resume403、Task无旧reason。云端取消待核、本地冻结、已发不可追回分开；真实connector_failed是失败证据，不拿提前连接失败冒充准确零新正文审计PASS。

本轮新增并修复的实际问题均有原反例：原Store提交锁窗口撤权仍保全、最后policy await内cancel漏检、summary input静默改字/max500、预览title不等实际title、精确cancel ACK后UNKNOWN执行槽永久阻断、绑定变动不退休原Pi上下文/首次mount旧建议回填/跨客户端不刷新，以及Host自动kickoff因originalUserText豁免而经HTTP/UI显示旧授权文本。最后一项在ba54055仍FAIL，有原native false回执和实际“展开全文”原图；A26沿既有可信run标记与原floor修复，原件未删。修复复用原Store/原.policy/contextStartAt/Task SSE与观察重连，不建新权限库或Runtime，不侵入Agent专业判断，不增加逐步审批。

工程验证与未跑范围分别核定：

- 独立 `npm ci --ignore-scripts`，最终 `npm run build` exit0、clean A26 stamp及真实health相符。官方七Pi包1.4.0+MCP1.32.2实际安装3231文件/SRI逐件对首审封存registry原归档一致。最终独立 `npm audit --json --audit-level=high` exit0，0high/critical、2moderate；不改锁或升级SDK造通过。
- R1相关213原回归已封存。PM方向回归原日志已只读导入：binding82/共享87/provenance51全部PASS及typecheck0，存在重叠，不相加冒称唯一总覆盖，也不称本复核者独立执行这些suite。
- 此前a6过期候选的完整run因后续UI源码修正被PM中断，原分析报告短观察窗FAIL保留在PM原日志；限定34PASS不覆盖原FAIL、不算该旧run整体PASS。
- d424原完整 `npm run check`：4470tests、4268PASS、1FAIL、201SKIP、exit1，唯一DA08为原固定10秒Test Host启动超时。原log SHA256 `30d71f1936d739292bfa10a076f5f4c6d0fec9291c617e5a4419896f99ce6f75`；测试失败后该次check的build阶段未执行。停全部合成Host/Browser后同源码未改测试单文件1PASS只作限定诊断，不覆盖原FAIL，也不据单次绿诊断声称确定资源根因。
- 最终A26完整验证为 workflow_dispatch run **46855974854** / job **143372505150**：https://github.com/gadfly-hbo/OptraCall/actions/runs/46855974854 。本复核者用GitHub官方连接独立GET run/jobs/完整decoded日志，核head精确A26/tree一致、Validation scope:full、Node25.9.0/npm11.12.1、标准npm ci、完整check含boundary/test/typecheck/build stamp a26，以及high audit均success。实际4473tests/4271PASS/0FAIL/202SKIP，DA08也PASS；全部202条skip保留，比D424多一条PPT渲染Python/pypdfium2能力探测未通过，条件见原test:90，未算PASS。原decoded日志743,932B/722,677字符，SHA256 `46be6efba506e74aceebadf6bfbb2cb8e691b149ffb7244de5966d2f80c34003`，与PM独立下载逐字节一致，见raw/final-ci。它不是PR head CI或main push CI，原D424失败不追改，独立未重跑重型suite。
- 真实GLM/真实GitHub业务/真实账号、macOS、设备与专业结果验证NOT_RUN；用户最终截图确认、PR/实际PR head CI/main push CI/合并待执行，不模拟完成。

独立夹具失败亦未删或改写：A26扩展global探针v1在旧cancel待核任务上找不存在的新授权入口；v2合成上游复用时number802却URL801，Publisher正确UNKNOWN，Store正确拒领取；v3未等原发布Pi turn settled即发review，Host正确409/accepted=false；v4复用跨work固定交付幂等key，Store正确409 foreign。各原log/HTTP/provider与fixture-failure-explanation保留，未重放旧UNKNOWN。v5在新隔离根使用一致合成标识、work专属seed key及原idle事实同步后整条exit0，未改产品/SDK/断言门槛或测试timeout。只读DOM读回初版因计数badge使exact按钮名失配，API/chat事实已取得；v2按实际可见名称导航成功，原失败保留。file-URL读取Demo的浏览器阻拦、只读定位的缺路径/一次exec-server断联、一次gallery patch格式错误也有执行记录，未伪称相关执行成功。

最终证据仅纳入必要原图、日志、脚本、输入hash/长度、脱敏导出与报告。live配置、credentials、cookie、data/projects和原运行目录不纳入manifest；保留在本机不等于获准归档。seal前会核manifest载荷数量/总字节/最大单件，seal后停写。


HTTP/provider 与原 native 必要来源回执的获准版本统一位于 `exports/`（见 `exports/index.md`、`redaction-index.json`、`native-provenance-index.json`）。同名 `raw/*/http.json`、`provider-requests.json`、live data/projects/config/cookie不属于归档载荷；正文提到 raw 目录时，观测/原图/字节文件保留，HTTP/provider请转到 exports 同目录名读取。


已知视觉层级差异：冻结Demo右栏/主区的“查看外派确认”为紫色主按钮、内部完成为次按钮；实际A26沿main既有TaskWorkModeCard，让“在OptraCall内完成”为紫色主按钮、外派确认次按钮。两条动作及抽屉底部确认主按钮均存在，功能/权限不受损；spec§6与guide接线强调外派可选/原任务入口，未另定按钮优先级字句，故不作功能/安全阻断，但也不称完全视觉一致PASS。继承不等于已获用户接受：AC13保留PARTIAL，必须随最终截图明确列给用户；若用户不接受则修正，当前没有接受记录。
