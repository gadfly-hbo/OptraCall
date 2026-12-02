# 命令、环境与原始结果

固定候选0a1d8182c9dc1e553f88d35a8601b65349729b5e；只读源 `/workspace/OptraCall-170-pm-design`。独立输出此目录。Node v25.9.0，Chromium `/usr/bin/chromium`，Playwright `/opt/codex/cua_node/lib/node_modules/playwright/index.mjs`。所有UI数据合成，本地loopback随机端口，无真实连接/凭据/Provider。未在候选运行作者build/verify脚本，未安装依赖。

执行记录（2026-12-02 UTC）：

1. `git rev-parse HEAD`、`git status --short`、`git diff --stat c6372fcf1ea80d151ec98c5cd17cb216de7d3f92...HEAD`：SHA正确，源干净，57对象都在设计目录。结尾状态仍干净。
2. `cat AGENTS.md`，分段`sed`/`rg`读取工程规范、统一接入、产品职责、会员包原合同、一期v0.5、v0.2全spec/tasks/guide/草稿/result/demo-src/作者验证脚本、首审原始报告与Issue170快照。graph MCP元数据搜索无可用工具，采用rg，不将缺图工具当任务阻塞。
3. `rg`/`sed`核原接缝：`member-pack-host`的projectGrants/permission fingerprint/owner权责，`resource-grant-store`现kind/op显式列表，`server`的repositoryFact(s)、原连接资格，`external-agent-port`、`external-dispatch.cancelWork`、`external-work-issue/control`。只读定位设计可实施边界，未声称已修权限。
4. Python读取 `git ls-tree fd3ea1d…`、`git show fd3ea1d…:<path>`对原24文件逐字节比较；31个作者manifest对象逐个SHA256比较；完整57对象独立hash见 `inputs/candidate-manifest.json`。全部匹配，原24件未改。
5. 独立UI脚本：
   ```sh
   export PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH
   node /workspace/issue170-v02-independent/scripts/review.mjs > /workspace/issue170-v02-independent/logs/browser-run.log 2>&1
   ```
   进程exit0（脚本捕获每组断言并保留结果，不以exit0判全PASS）；12组10PASS/2FAIL，30布局，0pageerror/0outsideRequests。实际断言结果 `logs/browser-review.json`。两个FAIL是真实Demo差异，分别保留F1/F2 JSON及failure-7/8原图。
6. 补组合探针：
   ```sh
   export PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH
   node /workspace/issue170-v02-independent/scripts/supplement.mjs > /workspace/issue170-v02-independent/logs/supplement-run.log 2>&1
   ```
   exit0，观测到发布UNKNOWN→撤权后审计无法找原发布锚点，原始输出 `logs/unknown-publish-revoked.json`/图。另生成390亮暗viewport抽屉及滚动到首次收尾授权/完整预览的原图。
7. `view_image`实际查看三宽×亮暗 task/drawer共12张、F1/F2原图、F3原图、390暗viewport/consent及亮preview底部；非任务页在浏览器真实导航操作并留24项布局数据与18张页图。窄屏fullPage抽屉截图包含页面滚动偏移，另留`390-*-drawer-viewport.png`体现实际视口；这不是页面错位结论。
8. `git diff --check c6372fcf…...HEAD` exit2，仅原保全稿 `counterexamples/reproduce-counterexamples.ts:796`、根`result.md:90`新增末尾空行；均是fd3原对象，不涉及v0.2，不为此篡改原件。该继承格式Minor仅记录，非本轮阻断理由。
9. 未运行产品npm check/audit/SDK/真实UI/平台/模型/设备/CI。纯设计且无产品变更，未来实施单分别验收；未到阶段不强造PASS。

首轮shell交互：一处`write_stdin`在进程已退出后返回Unknown process id，脚本实际产物已完成并从日志确认；不是产品失败或UI验收依据。未删除/覆盖作者失败或独立失败。

证据为合成数据，父PM与复核者在共享workspace可直接读此目录；由父PM按已有授权保全/发布长期副本。当前独立输出未commit、未上传GitHub。
