# 修复前真实产品观察（用于因果对照）

- 时间：2026-12-01（产品运行端口 64645，修复 `enforceGithubRepository` 前）
- 页面：任务「四店资料一致性核查」→「通过 GitHub 外派」授权抽屉
- DOM 实测（来自 Playwright evaluate，非截图）：
  - `可见性：可见性未知（Host 未能核实）（Host 按可信连接读取实际 repository 元数据；未能核实即未知，不猜 private）`
  - `synthetic-team/product-shots · 可见性未知（Host 未能核实）`
- 原因：`search_repositories` 被通用仓库范围校验按 owner/repo 参数拒绝，Host 读不到元数据，按合同记 `unknown`（不猜 private）。
- 修复后持久证据：`product-drawer-facts.json` 与 `product-drawer-facts-1440-light.png` 显示 `public` 与真实额度行。
