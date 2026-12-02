# 独立终审命令及范围

只读候选 `/workspace/OptraCall-170-pm-design-r2` HEAD `cd509277e078dcfc0e631e8bb07240fb23d95faa`。独立输出本目录；Node v25.9.0、`/usr/bin/chromium`、Playwright `/opt/codex/cua_node/lib/node_modules/playwright/index.mjs`。全部合成/loopback，无实际GitHub、模型、凭据或产品资源。未运行会覆盖候选证据的作者build/verify，未安装依赖。

1. `git rev-parse HEAD` / `git status --short` / `git diff --stat 0a1d818…...HEAD`，读完94对象diff分类和11个非归档对象实际差异。全部在v0.2，源干净。
2. Python按首轮独立manifest逐项核归档84对象+manifest本身；无缺失/额外/改字。原fd3的24件、作者116项manifest、renderer-source-map/HTML/app/CSS/原bundle、12原图均逐个读取比对。最终另用git ls-tree核持久提交：归档85本地对象中83跟踪，browser-run.log/supplement-run.log两份重复stdout未跟踪；M1如实记录，不能由工作树干净推断全已入Git。结果 `inputs/{r1-archive-check,candidate-check,visual-continuity}.json`。
3. `git diff --name-only c6372fcf…...HEAD -- src tests extensions package.json package-lock.json .github docs openspec/changes/agent-brain-external-collaboration/v0.5`：输出为空，无产品/一期/依赖/CI变更。
4. `node --check openspec/changes/member-pack-external-dispatch-design/v0.2/demo-src/app.js` exit0。
5. `git diff --check 0a1d818…...HEAD` exit0，原始 `logs/diff-check.txt`。首轮记录的fd3 EOF空行没有被追改。
6. 独立原12组复验，只把自己的首轮script中的候选路径、输出根和SHA换成r2，保留原断言：
   ```sh
   export PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH
   node /workspace/issue170-v02-independent-r2/scripts/review.mjs > /workspace/issue170-v02-independent-r2/logs/browser-run.log 2>&1
   ```
   exit0，12/12 PASS，30布局，0页面错误/外呼。F1/F2原反例转绿，完整renderer/Unicode/hash和普通同资格保稿仍通过。结果 `logs/browser-review.json`。
7. 补9组独立组合边界：
   ```sh
   export PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH
   node /workspace/issue170-v02-independent-r2/scripts/boundaries.mjs > /workspace/issue170-v02-independent-r2/logs/boundary-run.log 2>&1
   ```
   有效结果exit0、9/9 PASS、0页面错误/外呼。覆盖全部五字段权责撤回/再授予、UNKNOWN/failed/sent重复撤权与expired/unknown事件、确定失败显式重试、UNKNOWN禁止重试、冻结发布UNKNOWN原锚点审计、offline恢复原连接再审计、已发布offline显式取消、旧work不复活、4个task tabs及390暗抽屉。
8. 补脚本首试使用给`DemoTemplates.renderExternalWorkControl`赋值的观察器计数。生成bundle通过不可写/不可配置的getter导出，赋值未生效，故7条`0!==1`是**观察器失败**，不是Demo行为失败。保留 `scripts/boundaries-first-observer.mjs`、`logs/boundary-{review,run}-first-observer.*`及boundary-failure原图。纠正为不修改导出对象，核UI前后状态/控制体与真实app的work级门闩后再运行；没有削弱目标行为要求，没有宣称真实传输次数。有效通过结果只引用第7项JSON。
9. 实际`view_image`查看新退役表单、UNKNOWN取消保留、原锚点取消/offline恢复、报告/草稿页签、390暗viewport与正文收尾授权原图；初始12张task/drawer本轮重新生成并与首轮逐字节相同，CSS与初始内容未变，沿首轮实看布局证据。未改DOM/CSS伪装产品图，全部明确是Demo。
10. 完成核源仍干净、HEAD不变；生成本目录报告/矩阵/清单后停写供PM复制。没有产品check/audit/真实SDK/平台/模型/macOS/产品截图/PR/CI；纯设计无新产品变更，这些由后续实施单验收。

原首轮REQUEST_CHANGES及三条真实FAIL保留在候选归档与本轮inputs历史报告/矩阵，不更改。父PM负责按现有授权将本轮原样保全到持久设计记录；独立复核者不commit或写GitHub。
