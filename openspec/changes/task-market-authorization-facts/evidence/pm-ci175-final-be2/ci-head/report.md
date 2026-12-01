# be2406a 实际 PR head 全量 CI 独立增量核验

2026-12-01 UTC · 非作者 `/root/issue167_ci_final_review`。只读GitHub与精确本地日志，不重跑产品、不修改既有报告/矩阵/日志，不参与merge写入。

**PR175实际head be2406a8a6a1806428176e8533073d43f402944d 的 full Check46689548003 / job142792818118 通过，独立核验PASS。** 同一head的完整候选、测试等待、原产品截图/确认无影响映射维持此前结论。GitHub现已读回PR merged=true，squash SHA c6372fcf1ea80d151ec98c5cd17cb216de7d3f92；该提交tree与be2完全一致。main push CI46693875809另待最终结果，不提前通过。

## GitHub与日志交叉核对

- 独立connector按精确be2查commit workflow runs，得到run46689548003 completed/success；按run查jobs，唯一check job142792818118 completed/success。单独查该job steps，全部10个实际步骤success。
- 步骤为checkout、scope、Node setup、`npm ci --ignore-scripts`、`npm run check`、`npm audit --audit-level=high`及setup/post/cleanup；无check/build/audit跳过。原工作流选择规则与工程规范v1.18未改。
- 独立connector再次下载该job decoded log，恢复UTF-8原bytes后与PM提供的 `.local/pm-final/pr175-be2-ci.log` **逐字相同**：735032 bytes，SHA256 **31b8e4808f3d69f421ef90afce620533309250a367498248ccf002508963e2d4**。原独立响应0/1/2/3、精确decoded.log、PM原run/job JSON、verification.json均保留。
- 日志checkout/ref/HEAD均为完整be2，而非GitHub合成merge ref；EVENT_NAME=pull_request，EVENT_BASE=main5202459，明确 `Validation scope: full`，Node25.9.0/npm11.12.1。PM原run/job JSON中的head_sha、event、run_attempt=1与这些独立读证一致。
- `check:agent-sessions` PASS，完整runner计数 **4429 tests / 4227 PASS / 0 FAIL / 202 SKIP / 0 cancelled / 0 todo**；原日志恰有202条skip标记，条件SKIP不计为执行PASS。
- DW-FINAL-PROJECT-01为真实PASS（7305.869844ms），原Provider5次，retiringHistoryConflicts=0。这次自然CI没有触发冲突；实际冲突恢复的证明来自此前独立真SDK确定性交错PASS/旧74d负对照FAIL及14边界，不能用此次0冲突倒推竞态不存在。
- 测试后实际执行 `tsc --noEmit && node scripts/frontend.mjs build && node scripts/stamp-build.mjs`，产出 `Trial build: 0.1.0-mvp.4 be2406a`。audit实际执行并成功，报告2 moderate，无high/critical；npm建议的SDK1.7.0升级未执行，原指定版本保持。

## 合并映射与旧失败

独立GitHub PR metadata读回closed/merged=true，head_sha=be2、base_sha=5202459、merge_commit_sha=c6372fc；本地不可变Git对象核c637唯一父为5202459，tree **be7c1bec4980e7cafd5ccdb56b2d3b49f95f193d** 与be2完全相同，完整diff零字节。规则blob4f397e875fc60f06387a4495d84b9b438b44ca41、规范blob e86c4401d811564df962846d518c82b58a2ed438均相同。PR描述中的“CI运行中”等是合并前检查点原文，不作为本增量的最新状态依据。

原74d CI46682367426仍FAIL：4429/4226PASS/1FAIL/202SKIP，409!==200，audit未运行；本轮原日志仍在，没有追改成PASS。PM原decoded日志735349 bytes，SHA256 c241ee8e0803e1c5471b4687a81af78fcebabb1c963f48ba9ac06cc2e5c33891；原独立诊断副本735350 bytes，SHA256 0003ec3730541c0dc546ae691bddf0f801715ba1b4f6c0f8ed76019145f0c658，差异恰为历史副本多一个末尾换行。两份均原样保留，不能把它们声称为逐字相同。初次本增量审计脚本直接assert两份bytes相等而失败，随后精确定位此1字节历史复制差异，未修改任何原日志；映射记录于old-failure-and-merge-map.json。

592本地完整4429/4228PASS/0FAIL/201SKIP与本次实际PR CI4429/4227PASS/0FAIL/202SKIP分别保留实际环境身份，不混配数量。817旧SDK FAIL/中断UNKNOWN、69c边界FAIL及本次74d确定性负对照FAIL均不被后续CI绿色覆盖。

## 当前限定

本增量仅核实际PR head CI及已经发生的同树squash映射；c637 main push CI仍待独立核验。无新的产品/UI/输入差异，原592产品图与用户7316372804确认继续有效。真实GitHub召回/账号、真实模型/业务、Mac实机与设备采用仍NOT_RUN；没有部署或服务切换。先前报告/矩阵“CI待定”的原时间点结论不覆盖，本文件作为后续事实增量。
