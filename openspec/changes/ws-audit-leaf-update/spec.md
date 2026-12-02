# #177 ws高危审计最小叶子更新

PM：Codex /root；[工单](https://github.com/gadfly-hbo/OptraCall/issues/177)，[领取](https://github.com/gadfly-hbo/OptraCall/issues/177#issuecomment-7332566181)。原main c6372fcf1ea80d151ec98c5cd17cb216de7d3f92；不含#168修正。

目标：移除GHSA-37g9-w4hg-h9qr带来的公共high审计阻塞。仅node_modules/ws传递叶子8.22.0→官方8.23.0，父genai/openai范围均兼容；保持package.json、其余锁条目、overrides、Pi1.4.0/MCP1.32.2及源码原样，不改官方实现或审计阈值。源为registry.npmjs.org/ws/-/ws-8.23.0.tgz，锁integrity与registry及标准npm ci实际安装一致。允许路径仅package-lock.json和本记录目录。

- [x] A01 精确main与#168相同原锁审计1high/2moderate，保存原失败和公告/依赖链。
- [x] A02 最终差异仅ws的version/resolved/integrity三字段，其他package/root/父包及package.json不变。
- [x] A03 标准npm ci实际采用、官方SDK安装字节不变、受影响91PASS/1条件SKIP、build/boundary及WebSocket echo/自动pong通过；audit high退出0，保留2moderate。
- [ ] A04 固定完整候选非作者复核、PR实际head全量Check，按有效授权交付与main push Check，回填结案。

四原则：这是Host依赖治理，不代Agent作判断/改变工具方法；复用既有Pi/MCP与连接，不建新Runtime/权限库或用户步骤。纯锁文件维护无UI/交互变化，Demo及PR前产品截图不适用，由非作者核定。普通CI按全量，不能走纯文档快速检查。

原失败/中间尝试保留，不改记录取绿。初次npm update选择8.23.1，被目标检查拒绝，未安装；--save=false不写锁，亦未采用。随后标准npm生成精确8.23.0元数据，撤回仅用于选择版本的临时根声明/根锁字段，确认最终只有ws叶子后才npm ci安装。没有增加正式直接依赖/overrides或更新SDK。最终锁经npm ci与audit验证。原始输出按raw-index.json以gzip保全字节，JSON与脚本可直接读取。

回退只恢复本锁叶子（会重新带回已知high风险，须有明确决定），不覆盖业务数据；不部署/切换设备，不调用真实模型或业务账号。
