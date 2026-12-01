# R1 真实产品对照 · 可见性确认门禁

日期：2026-12-01 · 执行者：QoderCN（当前主会话） · 运行身份：隔离 `createHost` + 合成 GitHub MCP（仅回环，不访问真实 GitHub/模型）。

## 场景

- 预览：Host 事实 `private`，抽屉显示 `可见性：private…`（`product-r1-preview-private-1440-light.png`）。
- 确认时：合成上游第 2 次读取返回 `public`。
- 结果：authorize 抛 `external_repository_visibility_changed`，UI 显示「仓库可见性已变化（或本次无法核实）…请重新核对仓库可见性并确认新的外派范围」，并重新读取事实、把 `可见性：public…` 重新展示（`product-r1-visibility-error-1440-light.png`）。
- 重新确认：以新事实 `public` 再次确认成功，抽屉关闭。

DOM 实测（修复后）：

```
error=仓库可见性已变化（或本次无法核实）：本次未发布任何内容，原确认不再覆盖当前披露范围；请重新核对仓库可见性并确认新的外派范围。
visibility=可见性：public（Host 按可信连接读取实际 repository 元数据；未能核实即未知，不猜 private）
```

## 测试覆盖

- `tests/external-repository-facts.test.ts`：R6.1 private/public/unknown/403/断线/形状不符的 authorize 与 publish 正负例，零 grant/work/额度/transport。
- `tests/external-dispatch-facts-ui.test.ts`：R6.1 抽屉确认被拒后重读事实并重新展示。
- `tests/external-proposal-state.test.ts`：R6.2 旧失败→新轮 none、同轮成功后失败、失败后修正成功、跨任务/迟到。
