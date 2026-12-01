# 命令与证据复现索引

全部检验使用 `PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH`（Node25.9.0）。只读源 `/workspace/OptraCall-170-review`；所有写入在本根内。没有Git/GitHub修改，没有真实模型或账号出站。

| 命令/入口 | cwd | 结果与保留输出 |
|---|---|---|
|git status --short; git rev-parse HEAD; git diff --name-status 52024598..HEAD|只读源|开尾clean，固定fd3ea；24文件；evidence-manifest.json|
|gh issue view 170/165 --repo gadfly-hbo/OptraCall --json number,title,body,state,comments|workspace|exit0，inputs/issue170.json,issue165.json|
|git diff --quiet 7cc59ea..HEAD -- openspec/changes/agent-brain-external-collaboration/v0.5; sha256sum .../{spec.md,tasks.md,ui-demo.html}|只读源|exit0；报告列完整三hash|
|git archive fd3ea1d... / c6372fc... 经tar导入自有candidate/current-main|只读源→自有根|保留真实源码副本；源不写依赖|
|cp -a /workspace/OptraCall-167-pm-sdk/node_modules 到自有两副本|自有根|已核源/副本lock hash相同；不修改官方包|
|node --test openspec/changes/member-pack-external-dispatch-design/counterexamples/reproduce-counterexamples.ts|candidate|exit0，6/6，logs/candidate-ce.log|
|同上一命令、旧反例文件放当前main同层|current-main|exit1，5/6，logs/current-main-ce-original.log（CE01 repositoryFact缺失）|
|node --test .../counterexamples/current-main-adapted.ts|current-main|exit0，6/6，logs/current-main-ce-adapted.log；只补合成repositoryFact callback|
|node --test --test-name-pattern=CE-02 .../counterexamples/ce02-ordinary-control.ts|current-main|exit0，1/1，logs/ce02-ordinary-control.log；同原material普通semantic读正控|
|node --test review-probes.ts|current-main|exit0，2/2，logs/review-probes.log；旧work-read+review出站+Demo preview解析|
|node --test tests/external-agent-port-v2.test.ts|current-main|exit0，10/10，logs/current-main-original-port.log|
|node --test --test-name-pattern=R1/R2/R4/R5 tests/member-operations-pack-runtime.test.ts|current-main|exit0，1/1，logs/current-main-member-history-runtime.log|
|node --test --test-name-pattern=Round-8 tests/member-operations-pack-runtime.test.ts|current-main|exit0，1/1，logs/current-main-context-expiry-runtime.log|
|npm run check:agent-sessions|candidate|exit0，logs/candidate-session-boundary.log；官方archive完整性另算|
|python3 -m http.server 8874 --bind 127.0.0.1 --directory /workspace/OptraCall-170-review/openspec/changes|源只读静态内容|仅回环浏览器读取，logs/demo-server.log|
|node browser-review.mjs|本根|最终exit0，logs/browser-run-3.log + browser-review.json；截图screenshots/|
|node decision-probe.mjs|本根|最终exit0，logs/decisions-run-2.log + decisions-probe.json；源码回读字段frozenBody|
|node frozen-inspect.mjs|本根|exit0，logs/frozen-run-2.log，冻结task/drawer原图|

保存的失败/失效证据：logs/browser-run.log（file URL策略拒绝）；logs/browser-run-2.log及first-pass-misnavigation（自有脚本hash导航没有切新Demo内部state，不能作为三视图覆盖）；logs/decisions-run.log（自有probe误用frozenText字段，随后改frozenBody）；current-main-ce-original.log（真门禁变化导致旧fixture FAIL）。这些不删除、不写成产品RED。

`browser-review.mjs`/`decision-probe.mjs`/`frozen-inspect.mjs`直接使用 `/opt/codex/cua_node/lib/node_modules/playwright/index.mjs` 和 `/usr/bin/chromium`。最终浏览器检查使用真实nav按钮或移动菜单；不要以初版无效hash sweep复现覆盖结论。本文截图全部为合成Demo，未声称真实产品截图。

必要repro文本在repro/；原相对导入路径依其原层次运行：`review-probes.ts`放current-main根；另两文件放`openspec/changes/member-pack-external-dispatch-design/counterexamples/`。先运行浏览器生成logs/demo-preview-default.txt再跑review-probes。完整产品源码可按固定SHA重新archive，不需把node_modules或全部副本纳入交接证据包。

NOT_RUN：真实GitHub/Actions/账号/模型/macOS/设备；全量产品npm check与真实产品截图用户门禁；PR/CI/merge。高危audit本轮未重复，作者原audit仅作为原固定证据读取，不能称本轮新audit通过。
