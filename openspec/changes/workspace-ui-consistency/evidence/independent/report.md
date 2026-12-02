# Issue #181 非作者独立 UI 复核

结论：最终产品候选 C3 6670ed4537af3b37f0e5849921e1e64a3249748c 在本次合成 UI／差异复核范围内 PASS。初候选 C1 2686ad0c0bc637c6bb7e28d2a4c7de50f5bc12ce 的两个实际样式 FAIL 保留，不能将其原结论改为通过。用户针对 C3 实际产品图的确认、PR、head CI、合并及 main CI 均 NOT_RUN，本复核不替代这些门禁。

复核者：Codex /root/ui181_independent，独立于全部作者；PM Codex /root 是唯一作者。复核仅写自有隔离证据根，产品、测试、规格及旧冻结件未修改。没有 GitHub 写入、真实模型、业务账号或设备操作。

## 固定输入与复核顺序

先读根 AGENTS、工程规范 v1.18、Issue181 正文／评论和候选 spec，导出 [expectations.md](expectations.md)，再审完整差异、实际产品及作者证据。图发现 MCP 不可用，使用 rg 降级。完整差异在 [input/final.diff](input/final.diff)，后修差异在 [input/c1-c3.diff](input/c1-c3.diff)。

- 公共视觉基准：main 9cb05ba732b55413fbdb3fff095860de95cb93d0 的实际战略选择。用户明确统一要求更新公共180px旧例外；旧冻结 Demo 未改。本次既有设计纠错不另拟 Demo，独立核定适用。
- Issue：[当前正文快照](input/issue-181.json)；规格：[固定 spec](input/spec.md)，SHA256 09ac3e5ce57657e3a2bc3874f8c52a13a7f5de69ab0bfdf2b21b36a5a173b8ef。
- C3 git tree：69d799ccb79960449a6fa33c61ffdbed1bd90448。AGENTS SHA256 6444be652979ada8284d5eda7fbd2ebf836a8e94204adb4d1d5c42ac1dc95b98；工程规范 SHA256 52acc3fd2fc770a47892f38a118dd8d2423925fc01ce5678c68b34e5c6de16f9。
- 实际工具：Node25.9.0、npm11.12.1，Chromium156.0.8078.79、Playwright1.57.0，Linux；三宽1440／1024／390，高1000，亮暗各态。
- C1 原锁标准 npm ci 在自有 source；C3 是 git worktree add --detach 的固定 checkout，复用相同原锁安装包。package.json／lock 未变。
- C3 首次原 npm run build 时顶级 node_modules symlink 被 Git 识别为 untracked，原 stamp 正确报 dirty=true，见 [c3-build.log](c3-build.log)。只把依赖链接改为 ignored node_modules 目录内同包只读链接后，git status 完全 clean；对相同 bundle 执行未改的原 scripts/stamp-build.mjs，生成 dirty=false，见 [c3-stamp-clean.log](c3-stamp-clean.log)。没有手改 manifest。全部正式 C3 截图在原 clean stamp 之后；实际 health 与 HTTP 各资产字节 SHA 匹配，见 [candidate-c3/audit.json](candidate-c3/audit.json)。
- 基线 UI 只读复用作者 immutable baseline-r2/dist，其原9cb清洁 manifest／资产逐项核对，再由独立 Host／数据／浏览器实际渲染。服务后端采用独立 C1 源码；完整 diff 证明后端与9cb相同，未将 C1 服务代码冒称基线源码构建。

项目A／B、Case、目标、两事项和关联首先走正常 Host HTTP 创建，配置只有不可连接的本机合成地址和未使用的合成模型名。为可见状态覆盖，停独立 Host 后用既有 Store 公开方法补两条合成选择轮次、一个合成完成态，再恢复同根 Host；它们不代表真实模型完成。两条明确绑定事项的分析任务走正常 HTTP 创建。详见 [seed-states.json](seed-states.json)、[bound-tasks.json](bound-tasks.json)。真实配置、认证／Cookie、数据库与项目根均不在发布清单中。

## 发现及修复复核

| 标识 | C1 实际差异 | C3 实际结果 |
| --- | --- | --- |
| F1 必修 | expanded Case 准备页主动作白字白底，亮色三宽 contrast=1:1；home专用覆盖未命中准备页。[C1原图](candidate/images/prepare-action-1440-light.png)、[基线](baseline/images/prepare-action-1440-light.png) | 删除私有前景／背景／边框角色，继承公共 primary。亮色246,245,250／101,80,201，暗色23,22,30／183,167,255，六态可读。[C3原图](candidate-c3/images/prepare-action-1440-light.png) |
| F2 必修 | 项目详情“最近运行完成”与“尚无运行记录”均 muted/surface；亮色两行均88,86,104／白，丢失原绿／黄语义。[C1原图](candidate/images/supp-task-statuses-1440-light.png)、[基线](baseline/images/supp-task-statuses-1440-light.png) | 完成态 success/success-bg、其他态 warning/warning-bg。亮暗六态保留差异。[C3亮](candidate-c3/images/supp-task-statuses-1440-light.png)、[C3暗](candidate-c3/images/supp-task-statuses-1440-dark.png) |
| 角色细化 | C1 准备字段标签采用 accent，普通字段与链接层级混用；作者后续自查修正 | C3 字段与背景说明为 muted，可点击 summary 为 accent；已亲看顶部及底部原图。 |

## UI01–UI06 矩阵

| 条款与预期 | 实际代码／入口／状态与证据 | 差异与结论 |
| --- | --- | --- |
| UI01 全入口同源导航、顶栏、桌面252与同起点；窄屏原抽屉 | styles.css／workspace-visual.css 移除 Task180例外，daily-workspace.css 删除路由壳覆盖；C3 100张主矩阵逐项比较 baseline战略的sidebar／brand／topbar背景、文字、字号、padding及token，[c3-coherence.json](c3-coherence.json) | 所有展开桌面 main x=252、导航252；390 main x=0。无比较差异，PASS |
| UI02 同源主题角色、可读性与状态语义 | daily相关CSS／workspace-home别名；100入口＋准备动作6态＋保存历史／任务状态，见原图、targeted-c3及supplemental-c3 | C1 F1／F2 FAIL保留；C3修复PASS。当前历史标记亮accent101,80,201／旧206,203,224，暗183,167,255／旧70,67,91，区分保持 |
| UI03 内部布局／搜索筛选／草稿／数据范围与操作保持 | 全量diff无业务TS／TSX、API或存储变化；Case两事项列表／树图、历史只读原轮、项目任务范围、ProjectBoard查询／独立筛选；正常绑定任务A只1、B只2、整案两行，排除未绑定任务和项目B，[bound-audit](candidate-c3/bound-audit.json) | 18态范围核对PASS；准备草稿返回6态、Task草稿跨页刷新6态PASS。未逐个执行全部业务写操作，依靠完整CSS-only差异与既有回归限定证明无接线变更 |
| UI04 三宽亮暗、展开收起、焦点／Escape、滚动／无新增整页横溢 | 100入口＋36状态＋18绑定范围＋6准备动作。Task桌面rail310／drawer540；390drawer390、rail按原响应式362。手机焦点留在导航、ShiftTab仍在dialog，Escape关闭并返回展开按钮 | pageerror0、document overflow0；桌面Case收起main x=0；原内部表格横向滚动保留。PASS |
| UI05 默认亮色合同、准备／设置／帮助同壳；四原则与无Runtime等变更 | dark系统 fresh仍light，手动dark跨页保持，reload light；完整11文件差异仅10 CSS＋新spec，原后端、依赖锁、权限、业务与设备不改 | 范围内四原则PASS：没有新运行时、Host业务判断、Pi重复机制或新增必做步骤；无数据契约／权限改变。默认主题与各入口PASS |
| UI06 原红、构建、既有回归、独立复核、截图确认及后续交付 | 修前图及独立baseline实际渲染保留；作者shell RED／GREEN日志只读核对（GREEN属于初轮未提交candidate-r1，非固定C1或C3），自己的C1 F1／F2原图保留；C1／C3各40项焦点既有测试PASS、构建成功，见对应日志；本报告和160行入口状态矩阵 | 工程UI复核PASS。用户C3截图确认、PR、head全量Check、合并、main全量Check均NOT_RUN；不可据此开PR／结案。Issue176旧确认不转用 |

[route-matrix.csv](route-matrix.csv) 是160行逐状态证据索引，包含固定输入、条款、预期、入口／状态、代码映射、截图、差异与结果；[matrix.json](matrix.json) 是条款与后续门禁的机器可读索引。

| 实际入口 | 六态及补充状态 |
| --- | --- |
| 工作台首页 | 三宽亮暗、轻输入／准备返回；原信息布局保留 |
| 战略选择 | 基线六态、C3六态，公共参考 |
| Case总览 | 非空卡片六态，查询无结果、状态筛选及恢复 |
| Case当前工作 | 两事项列表／树状图，已保存当前轮六态 |
| Case历史 | current＋两保存轮次／只读详情／返回当前六态 |
| Case项目与任务 | 两事项分别1行／整案2行六态，保留原任务归属 |
| Case准备 | 表单顶部六态、滚动到底部主动作六态、原草稿返回 |
| 全部项目／详情 | A／B非空、查询／独立筛选、四任务含完成／未运行状态 |
| Task | 原310右栏／540外派抽屉，手机原响应式，Escape关闭与草稿刷新 |
| 基础建设总览 | 有Case／已采纳目标状态，亮暗表面及原布局 |
| 目标管理 | 已采纳合成G/S六态 |
| 语义／分析资产 | 两类企业归属入口六态，本夹具无企业，保持真实空态 |
| 设置／帮助 | 六态同壳、默认主题合同、桌面收起／手机导航焦点 |

## 命令、实际失败与边界

主要命令：原锁 npm ci；原 npm run build；C3原 scripts/stamp-build.mjs；node --test 加七个焦点既有测试文件；真实Chromium执行 browse、targeted、supplemental、bound-browse 脚本。原命令、脚本与stdout保留；没有改产品测试、删断言或加超时凑通过。40测试为 workspace-home-v5／action-scope／first-case、case-daily-current、daily-case-history、daily-case-projects-external-inset、case-preparation。

原始失败分别保留：

1. 环境传输在初次detached工作树创建时中断，恢复后继续，不当产品FAIL。
2. 初次source摘取不全，build缺extensions；补全固定git archive后原构建通过。build.log原件保留。
3. 补全archive后的一个build误在作者主树cwd运行，已终止但主树ignored dist重生成、stamp未生成；立即通知作者。源码／规格／测试／旧封存证据未写。作者确认其实际immutable构建不受影响且不沿用该dist。build-r2.log及此事故保留，不隐去。
4. browse-fixture1错将“全部项目”定位sidebar，实际是顶部tabs；原30秒定位超时保留，改真实入口后完成。
5. targeted-fixture1错误等空输入“整理查找”启用，实际应等待“直接准备新 Case”ready；原超时保留。初audit准备返回的瞬时空值，正常等待水合后baseline＋C1共12态、C3六态均还原；不当产品丢稿。
6. 首个C3 targeted与sweep同时写同一合成草稿，定位超时结果无效；原日志／partial JSON保留，结束并发后独立顺序执行六态全部成功。
7. C3 supplemental／bound早期驱动在Case返回或首次进入当前工作尚未水合时立即切页，一次等范围控件超时；失败原件保留。最终等待实际.current-phase“已记录取舍”后，原超时与原断言不变，六态历史返回、18态任务范围均通过；没有产品修改。具体首次超时的底层事件时序未完整录制，不声称其因果已被完全证明。

没有执行真实模型、真实外派发布、账号连接、原生设备更新或全库重型套件；故不证明真实专业分析质量、外部服务成功、全部历史数据迁移、全站任意未选状态或所有业务写操作。两类资产为真实无企业空态，非空资产内部业务未全量体验；完整diff没有改其业务源码。UI通过范围限Issue181公共壳／主题及上述可见状态。

截图均来自实际产品组件与正常Host静态服务，无注入样式／仿制页面。复核者亲看基线战略六态、C1／C3全入口contact sheets、C3所有补充状态contact sheets及关键原图；基线卡片、F1动作、F2状态、Case历史和Task抽屉均另看原尺寸。contact sheets只用于查看索引，原PNG保留。

## 证据保管与后续

发布仅按 MANIFEST.json 的显式文件清单。它包含合成原图、脚本、脱敏测量、公开输入及原失败日志；不包含source checkout／node_modules／dist源码产物／private-data／private-projects／auth／Cookie／数据库。PM可读取此包并复制到获准持久仓库，复制后按manifest逐项校验；不得扩大数据出口。

本报告通过不等于用户确认。按工程规范“开PR前由用户确认”门禁，PM须实际展示C3产品原图、已知差异与复核结论并取得明确确认；本复核未执行PR／合并。后续若仅加入结果／证据文件、产品代码／构建输入与配置不变，可以另核其纯证据适用性；若产品变化，重新固定候选并重验影响。


封存前已只读核对作者 result.md 和 spec 进度差异：验收文字保持，UI01–05勾选、UI06待执行；作者明确92项来自初轮，不与本复核40项相加，未将初轮shell GREEN绑定固定C1/C3。当前纯记录与复核结论一致；后续真实Git blob提交身份另核。
