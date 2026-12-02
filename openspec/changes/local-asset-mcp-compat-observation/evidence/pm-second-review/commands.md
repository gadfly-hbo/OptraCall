# 二审命令与退出索引

所有Node命令使用 `export PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH`（Node25.9.0/npm11.12.1）。源码工作目录为 `/workspace/OptraCall-168-r1-second-review`；新增脚本/证据在本目录。只用获准合成数据、synthetic fake keys及loopback Provider，没有真实模型/账号/设备。未安装新依赖。

| 命令/动作 | 结果/原输出 |
|---|---|
| git fetch origin main work/antigravity/issue-168-local-asset-mcp | 对象取得；本仓fetch refspec未生成origin/work名字，rev-parse该ref失败保留初始工具结果；随后ls-remote独立核实际远端SHA |
| git ls-remote origin refs/heads/main refs/heads/work/antigravity/issue-168-local-asset-mcp | 0；raw/remote-refs.txt |
| git worktree add --detach /workspace/OptraCall-168-r1-second-review ec141ece... | 0；保留其他工作树，无checkout/reset已有树 |
| 首次 ln -s 官方既有node_modules; npm run check | 1；边界拒绝整根symlink/实际解析替代；logs/full-check-symlink.log/exit |
| unlink自己新建symlink；cp -a --reflink=auto 原官方node_modules至新工作树 | 0；物理复用459MiB，未修改原安装或源码 |
| npm run check（物理依赖） | PARTIAL/CANCELLED exit1；logs/full-check.log/exit与pre-cancel快照；2446成功报告行/117跳过行/4原FAIL（含nested，不是完整总数）；PM要求停止退役候选，仅终止自己的runner后代；raw/full-check-cancellation.json |
| npm run build（UI需要） | 0；logs/ui-build.log/exit；raw/ui-evidence.json含原build身份 |
| node /workspace/issue168-r1-second-independent/probes.ts | 0；logs/independent-probes.*；raw/independent-probes.json；行为失败独立写JSON，不把exit0当全PASS |
| node .../response-wire.ts | 0；真实官方SDK responses最终HTTP；raw/responses-wire.json/logs/responses-wire.*；沿用首审公开取证helper，改为当前只读源/新输出根 |
| node .../scan-errors.ts | 0；raw/scan-errors.json、logs/scan-errors.log；多项拒读→null反例；取消计时未命中不算实证 |
| node .../cache-probe.ts | 0；raw/cache-probe.json、logs/cache-probe.*；真实Host+明确synthetic native fixture，partial缓存恢复反例 |
| node .../ui-probe.ts | 0；logs/ui-probe.*；真实生产Host/API/22任务/42图；raw/ui-evidence.json |
| node .../asset-ui.ts | 0；早期目录/弹窗抓图存在loading；原81图中的旧图片及raw/assets-evidence.json保留；不作为已完成准确读 |
| node .../asset-ui-verified.ts | 0；等待目录/alert后3宽×2主题×3场景；raw/assets-verified-evidence.json；仍保留早dialog JSON加载采样 |
| node .../asset-exact.ts | 0；明确等准确正文后截图；raw/assets-exact-verified.json；Escape/焦点通过 |
| node --test --test-concurrency=1 --test-name-pattern='AV07 changing settings\|CD05/07 human HTTP choice\|DW16: credential\|DW-PI-SECOND-01' tests/automatic-verification-flow.test.ts tests/case-decision-host.test.ts tests/case-declaration-config-change.test.ts tests/case-declarations-pi-second-review.test.ts | 0；logs/failure-isolation.*，3PASS/1既定Linux保护能力SKIP；原full失败保留，不能改称全量通过 |
| python3 scripts/verify-official-pi.py --root 当前候选 --output 本目录/raw/official-pi.json | 0；7官方Pi包2530发行文件匹配，registry材料在raw/official-archives；未导入/编辑官方源码 |
| 原同一脚本compare_archive对首审MCP官方tar+当前物理安装比较，重算sha512与当前lock核 | 0；raw/official-mcp.json，701发行文件一致 |
| npm audit --audit-level=high --json | 1；raw/audit-candidate.json/exit，1high/2moderate |
| npm ls ws --all --json | 0；raw/ws-chain.json，ws8.22.0两父链 |
| npm view ws@8.23.0 version engines dist.integrity --json | 0；raw/ws-fixed-metadata.json，只读metadata，不安装/改lock |
| 精确main的package.json/package-lock.json通过git show导出main-audit/；npm --prefix main-audit audit --package-lock-only --audit-level=high --json | 1；raw/audit-fixed-main.json/exit；与候选同漏洞集合、同锁SHA |
| 早期在#170工作树npm audit相同锁 | 1；raw/audit-main.json/exit；该树实际HEAD ee4afd...，不能冒充固定main；后续用精确main lock对照补足 |
| git diff --check c6372fcf HEAD | 2；logs/diff-check.log/exit，原始RED日志尾空白+测试EOF空行；未改原件取绿 |

截图为真实PNG；10张联系表为审查辅助，没有替代原图。早期加载/滚动不完整采样原样保留并在report解释。新依赖副本/构建/测试产物被gitignore，最终tracked状态需回读为空；不清理既有环境、不覆盖旧证据。完整check、原FAIL和审计分开裁定。
