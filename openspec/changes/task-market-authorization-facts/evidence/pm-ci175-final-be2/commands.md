# 实际命令与原件

全部命令的工作区为本目录自有archive副本，原PM仅git只读。Node PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH。

- git -C /workspace/OptraCall-167-pm-sdk archive be2406a8a6a1806428176e8533073d43f402944d | tar -x -C source（replay同SHA、control为74d）；git diff --binary main520 be2；git diff 592 be2；git diff 74d be2。
- source: node --test tests/case-project-declarations-runtime.test.ts tests/native-session-readonly.test.ts → logs/targeted.log/exit。
- source: node --test tests/external-repository-facts.test.ts tests/external-proposal-native-identity.test.ts tests/external-proposal-state.test.ts tests/external-agent-port-host.test.ts tests/external-dispatch-facts-ui.test.ts → logs/product-key-paths.log/exit。
- python probes/prepare.py；replay/source和control/source分别 node --test tests/case-project-declarations-runtime.test.ts → logs/replay.log/exit、control.log/exit。需新gate目录重放，不复用已有writer-ready。
- python probes/prepare-helper.py；source: node --test .local/helper-boundaries.test.ts → logs/helper-boundaries.log/exit（11例）与helper-boundaries-14.log/exit（新增3边界，最终14）。.local原件已复制probes供核对。
- source: npm run check:agent-sessions → boundary-symlink-fail（原软链接失败保留），自有node_modules实体cp后→boundary-copy PASS。
- python probes/audit.py → source-map.json、HTTP/native摘要、runs原始数据保全；python probes/verify-evidence.py →50图与包映射。
- GitHub connector只读 fetch_issue + fetch_issue_comments，fetch_commit_workflow_runs；Issue评论原文logs/issue-comments.json。新CI46689548003仍运行。

本轮未执行完整npmcheck/build/audit，不将592已执行结果改写为be2。本轮未新建产品截图；view_image独立查看已确认的7张原592图。
