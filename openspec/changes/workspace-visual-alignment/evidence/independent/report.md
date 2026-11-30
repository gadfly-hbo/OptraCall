# 非作者独立复核：工作台首页视觉一致性

结论：本轮 V01–V05 的代码与已验证真实产品路径通过，未发现本次引入的阻断问题。用户对最终实际产品截图的明确确认仍待取得；本报告不授予开 PR、合并或设备切换权限，不表示完整工程结案。

复核者 `/root/home_visual_review`，独立于完整产品候选的作者；未修改源码、测试、spec或作者证据。先读 AGENTS、工程规范§4、候选 spec 中 V01–V05/T01–T04，再核差异及真实产品。临时输出仅本隔离目录；UI草稿仅写获准独立合成数据根并恢复原值。图工具不可用，代码发现用 rg。

## 身份与范围

- 产品候选 `fabf342955e1b1e259a56677224259e848ad88a6`，基线 `bf070f0820f5cbac7b264ba3d46695b148fdc5f6`。产品范围仅 App.tsx 的 home 壳选择/初始亮色、WorkspaceHome.tsx 两个根的作用域类、case-daily-home.css 末尾作用域主题角色别名；没有依赖、模型、SDK、权限、数据或业务调用变化。
- 实际入口：正常 Host `http://127.0.0.1:52604`，不可变 `dist-fixed-fabf342`，独立合成数据根。Chromium `/usr/bin/chromium`，Playwright实际导航和控件操作，无样式注入、静态仿制或真实模型/账号。网络观察未出现外部请求；独立交互中唯一非 GET 是本地合成准备草稿 PUT。
- `identity.json` 证明实际 HTTP index、CSS、JS、favicon 与不可变副本逐字节一致。副本 stamp：完整候选 SHA，tree `3e2de12514a84d40cc0c333a8c16f6e379f55419`，builtAt `2026-11-30T15:57:37.628Z`，dirty=false。Host不公开 stamp 路径；本报告以实际资产字节相等加本地 stamp 核运行身份。
- 基线52602也逐字节匹配其不可变副本。其 stamp 为 bf070f0/tree `47e2cbe7a8d3c885c68bd9c6e192c1d4ab7773c2`、dirty=true。作者说明当时唯一 dirty 项是 node_modules 未跟踪符号链接、产品 tracked 源码未变；复核者未独立重建该基线，不将它称为 clean。
- 本轮是以现有战略页为准的视觉纠错，未新增布局或设计方向，独立核定无需另做设计 Demo。复核者未取得用户原附图文件，未宣称看过；实际在基线和候选战略入口读取/看图对照。

## 逐项矩阵

| 基准与预期 | 代码与真实入口/状态 | 实跑/原图证据 | 差异与结论 |
| --- | --- | --- | --- |
| V01 首页与战略公共侧栏/顶栏一致 | App home退出daily全局壳；52604首页与战略选择，三宽亮暗 | findings.json；interactions.json；final-home/strategy-{1440,1024,390}-{light,dark}.png | 桌面252px、品牌/工作区卡片/导航/顶栏颜色、尺寸、间距相等。选中项仅位置随当前导航行变化，选中角色一致；非选中hover实值相等。通过 |
| V02 首页沿战略主题令牌、文字可读且保留信息布局 | WorkspaceHome两根加class；CSS别名均限定workspace-home-page | 六张首页原图、final-focus-and-draft.png、两张390底部图；源码角色映射 | 明暗主标题/正文/辅助文字可读，输入及焦点清楚；待处理、继续工作、进展、基础提醒原布局/入口保留。通过 |
| V03 1440/1024/390亮暗与手机drawer可用 | 52604两个页面、三视口；390展开/关闭/导航 | findings.json、mobile-bottom.json；六对视口原图、四张drawer原图、两张390底部图 | 未见整页横溢；底部区域可滚动到达，drawer关闭及导航后收起可用。通过 |
| V04 system dark首开light、手动dark切页保留、刷新light | App state初值light，无新增持久化；独立colorScheme=dark新context | findings.json 的两条V04；中间12页观察包含dark切页 | 首开light；手动dark到战略再回首页保留；刷新light。通过 |
| V05 功能/数据/权限/接线不变，Foundation/Case局部不扩散 | 三源完整diff；52604草稿/原入口/Case读失败和重试；52602/52604 Foundation及Case亮暗 | interactions.json、scope.json、targeted-tests.log；focus、error/recovered、before/final-foundation/cases-scope原图 | 草稿切页+重载准确读回后恢复；直接准备Case/全部项目/全部Case/按需查看入口可用；受控500真实错误可见，移除失败后重试回正常首页；非首页无home scope，基础/Case原布局及计算属性无差异。25既有定向回归通过。通过（限上述范围） |
| T01/T02 基准及最小修正 | 已读用户方向记录、spec及实际基线战略；完整候选diff | identity.json、baseline/scope原图、git diff | T01作者前置记录可核；本复核未代作用户原图阅读。T02范围闭合。通过 |
| T03 适用检查及真实路径 | 独立浏览器四脚本、5个既有测试文件 | 成功运行日志/typed facts/原图；targeted-tests.log | 定向25/25、无跳过、浏览器pageerror为空；非完整npm check/CI，真实模型与设备未跑。通过（限定） |
| T04 固定候选/独立复核/用户确认/Git交付 | 产品SHA固定；另核当前spec进度、result.md和作者23项manifest | 本报告及manifest；作者manifest实读哈希全匹配、六PNG实际看图 | 独立复核通过；截图用户确认、PR/head CI/main CI/合并结案均待执行。不可标整项完成 |

## 发现与边界

1. 无本次引入的阻断发现。四原则检查限本次diff：Host/Agent/Pi职责及既有Runtime调用未动，未新增分析编排、权限扩大、重复会话机制或用户步骤；默认亮色减少启动偏差。
2. 范围外既有线索：基础建设总览在dark下仍有浅底/近白字，可读性差；52602与52604均复现，见 before/final-foundation-scope-1440-dark.png。未被本次home样式扩散造成；本次不能表述为全站主题统一，也不顺手扩大修复。
3. 夹具失败及失效采样保留，见 fixture-notes.md。旧52603缓存index/被替换CSS的图和错误不作为final候选证据。早期重试恢复截图曾过早拍到loading，随后已等待真实首页region恢复，最终图为正常首页。
4. 2026-11-30 收尾只读审查了最新未提交 spec进度更新、result.md及evidence/author的23项清单：未更改验收要求、运行代码、构建、配置或输入；作者manifest字节/摘要全部匹配，六张作者最终PNG已实际view。只要后续提交仅原字节复制本证据及这些结果记录，原产品浏览器结论可引用；最终交付SHA与本受验产品SHA对应关系仍须记录。

## 实际检查及证据保管

独立运行 `node review.mjs`、`node interactions.mjs`、`node baseline-and-scope.mjs`、`node mobile.mjs`；最终各退出0。Node25.9命令运行 `--test tests/workspace-home-v5.test.ts tests/workspace-home-action-scope.test.ts tests/workspace-first-case.test.ts tests/case-daily-current-ui.test.ts tests/daily-case-history-ui.test.ts`，TMPDIR指向隔离目录，25/25通过。完整候选 `git diff --check` 通过，三个产品源文件相对fabf342无未提交差异。

本目录选入manifest的PNG均为未加工真实浏览器原图、合成资料，复核者已实际view关键三宽亮暗、drawer、下半页、focus/error/recovered及基础/Case对照；不是仅检查文件存在。作者六张原PNG另已实际view核内容。其余原始失败保留在本地原位，未改写为产品PASS。

本报告和manifest列明最小安全持久副本；源证据保管 `/root/home_visual_review`，交接接收及后续持久保管 PM `/root`。PM需实际读取并核原字节复制后记录接收。用户最终截图确认另行取得，本报告不代用户确认。
