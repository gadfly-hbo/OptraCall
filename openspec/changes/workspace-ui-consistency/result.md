# 全站公共 UI 一致性修正结果

Refs [#181](https://github.com/gadfly-hbo/OptraCall/issues/181)。基线及用户既有视觉基准为`9cb05ba732b55413fbdb3fff095860de95cb93d0`实际战略选择；固定最终产品源码C3为`6670ed4537af3b37f0e5849921e1e64a3249748c`。最终交接提交如仅增加本记录和合成证据，须另核可沿用该产品身份，不把证据提交冒称截图的运行源码。

## 结果与范围

Case／项目根样式仍覆盖公共侧栏、根色板和顶栏，Task另有180px侧栏例外。删除这些路由覆盖后统一采用原战略选择的252px公共导航及对应主区；daily/home组件的文字、表面、分隔、焦点和强调改接同一亮暗语义令牌。Task右栏310px、外派抽屉540px及Case内部事项区保持原业务布局。只改10个CSS文件；无JS/TS/测试/依赖/SDK/Host业务流程及存储改动。

用户此前“以战略选择为准”与本次全面统一要求构成原设计输入，无新增布局或视觉方向，适用简化纠错而不另做Demo。旧冻结180px公共壳例外由此次明确决定更新，原冻结文件和原#163仅首页范围的结论保持。

## 验收矩阵

| 基准条目 | 预期及实现映射 | 实际产品状态与证据 | 差异／结论 |
| --- | --- | --- | --- |
| UI01 公共壳 | daily-workspace.css移除路由根色板/字号/品牌/侧栏/顶栏覆写；workspace-visual.css移除Task180px例外，沿原公共252px | 作者[candidate-c3/sweep/facts.json](evidence/author/candidate-c3/sweep/facts.json)与全套原图；独立矩阵另列同视口基线对照 | 桌面主区起点252、手机0；原子页面业务内部结构保持，PASS |
| UI02 色义 | workspace-home.css的desk角色接公共令牌；daily相关CSS/graph按文字、表面、边线、强调及状态语义映射；styles.css补既有成功状态亮暗令牌 | 亮暗首页、Case、准备、项目、Task、基础建设、目标/资产/设置/帮助；C3准备按钮与战略主按钮实测同色，成功/警告任务分开；独立补充图见其报告 | 首轮C1曾引入F1白字白底和F2状态色塌缩，C2/C3修复并重新实跑，旧失败保留；最终受验范围PASS |
| UI03 原行为与归属 | 无产品JS/TS/权限/存储改动，Case事项切换/页签、原Task右栏/抽屉及业务作用域保持 | 作者18次草稿检查；92项既有回归；独立非空历史、事项绑定任务范围、Task抽屉/草稿实跑 | 在本次受影响接缝PASS；不据CSS差异推断全部专业结果或真实外部联调已验证 |
| UI04 三宽亮暗 | 1440×1000、1024×900、390×844各亮暗，正常18入口、手机导航/Escape回焦、无整页横溢 | 作者108场景、18次草稿检查、0pageerror/overflow；独立同宽亮暗原图及补充历史/任务状态/抽屉 | PASS；驱动早期错误及环境中断另列，不删除失败原件 |
| UI05 默认/边界 | 保持既有默认亮色，手动切换跨页保持，刷新回亮；准备/设置/帮助同公共壳；不扩产品/验证权限 | sweep启动系统设dark仍light，原按钮切换，深链重载回light；差异只含CSS和人读记录/证据 | PASS；真实模型、业务账户、Mac/双端服务采用NOT_RUN |
| UI06 完整交付 | 基线读图/因果RED→受影响检查/构建→非作者逐项复核→展示当前候选实际图→用户确认→PR/CI/合并 | 原开工回执、作者原件、独立报告及本次会话截图 | 工程检查部分已执行；用户当前候选确认及PR/CI/合并/main push CI待执行，不标完成 |

## 检查及原件

- 原基线实际11入口差异为FAIL：[shell-red.log](evidence/author/shell-red.log)。初轮未提交候选的同判据11入口公共壳PASS：[shell-green.log](evidence/author/shell-green.log)，不替代随后独立发现的F1/F2。
- 初轮CSS候选的9份既有回归：92 PASS／0 FAIL／0 SKIP，[原日志](evidence/author/targeted-ui.log)。其后只改CSS颜色角色，业务及测试源码不变；最终颜色和交互由C3浏览器重核，未伪称92项在C3重跑。独立40项既有检查与作者可能重叠，不相加。
- C3原构建命令exit0、clean：[c3-build.log](evidence/author/c3-build.log)、[build manifest](evidence/author/candidate-c3/dist/optracall-build.json)。实际HTTP的4份资源全部与build SHA256匹配：[逐资源核对](evidence/author/candidate-c3/http-build-verification.json)。C3真实Host身份见[identity.json](evidence/author/candidate-c3/identity.json)。
- C3作者实际产品108场景、18次草稿保留检查PASS：[原日志](evidence/author/c3-sweep-r2.log)、[完整事实与测量](evidence/author/candidate-c3/sweep/facts.json)。原图不是Demo/仿制页/注入样式，均由原组件和Host从隔离合成业务渲染。记录UTC截图时间、大小和SHA256于[manifest](evidence/author/manifest.json)。
- 独立于包括PM在内全部作者的`/root/ui181_independent`从固定验收先导出预期，实跑原main、C1及C3；最终C3的100主入口状态＋36保存/任务/抽屉状态＋18绑定范围状态＋6准备动作=160原图状态，全部三宽亮暗，0pageerror/整页横溢；40项既有焦点回归PASS。逐项结论与封存原件见[报告](evidence/independent/report.md)、[160行矩阵](evidence/independent/route-matrix.csv)。UI01–05和UI06独立工程部分PASS，当前候选用户确认与后续CI/合并NOT_RUN。

作者命令、原失败及限制见[commands-and-limits.md](evidence/author/commands-and-limits.md)。夹具404、错误返回按钮选择器、环境连接中断/旧fixture锁，以及rAF/异步hydration过早采样均单列保留。独立C1 F1/F2是真实引入回归，已在C3重新验证，不将驱动问题与产品缺陷混记。

## 四原则专项核对

1. Host管环境：只改视觉CSS；没有Host分析步骤、业务判断或新流程。
2. Agent自主执行：任务、工具选择、授权、领取/交付及原生会话接线无变化。
3. 复用Pi：沿原Pi1.4.0、MCP及Interface能力；无SDK导入/包/接口/依赖修改或新Runtime。
4. 减少人的操作：用户原入口、草稿保存、主题切换及窄屏返回保持，没有新增产品操作或审批；PR截图确认是工程交付规范，非产品使用步骤。

本次既有回归、实跑及独立核定只覆盖上述呈现范围。未调用真实模型、GitHub业务连接、MCP业务或设备服务；没有部署Mac mini/MacBook。当前未开PR、未跑本Issue PR/main CI、未合并，等待本候选实际截图确认。

## PR首轮CI的后续发现

上文为Q封存时点。用户随后已确认实际截图并授权PR/CI/合并，记录见[7348142661](https://github.com/gadfly-hbo/OptraCall/issues/181#issuecomment-7348142661)。PR182的首轮全量CI在唯一旧180px侧栏断言失败，4473 total／4270 PASS／1 FAIL／202 SKIP，构建/审计未执行。按本Issue明确252px合同更新既有RU2-09，保留原布局保护并检查旧路由覆盖被拒绝；没有改产品源码或确认基准。完整原失败、10项整文件GREEN与两个反向对照见[CI跟进记录](ci-followup/result.md)。新实际head全量CI、合并及main push CI仍待执行。

## 后续工程交付完成

此前“待确认/未开PR/未合并”为Q封存时点。用户随后确认本候选，PR182及合并提交两类全量CI均已通过；main为`f08b597a09995f9c87080af9c1f8858fbc264144`。完整后续记录与原日志见[最终工程回执](delivery/result.md)。原产品范围、失败与未验证项不变。
