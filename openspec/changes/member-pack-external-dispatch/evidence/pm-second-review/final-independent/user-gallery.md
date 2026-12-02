# 最终真实产品代表图

以下均为固定 **a26e44dd51f96e6dec1552a2e1935250218e1c9a** 的真实原 App、原 Host 和合成资料截图；已实际查看。独立 clean 构建与 `/api/health` 对应 tree `bf47e18d8b79cdc0b0d79f2e9bba6e18e1c4f607`。没有 CSS 注入、静态仿制、真实账号/模型或 GitHub业务操作。

| 可展示状态 | 原图 |
| --- | --- |
| 原企业资源授权：独立零摘录资格不授资料读权 | [1440 授权原页面](raw/final-representatives/1440-light-authority-form.png) |
| Task 资格、四页签、常驻内部完成 | [1440 Task](raw/final-representatives/1440-light-task.png) |
| 原 Host-only 绑定入口和可信连接选择 | [1440 绑定抽屉](raw/final-representatives/1440-light-host-binding.png) · [390 绑定](raw/final-representatives/390-light-host-binding.png) |
| 完整真实标题、正文、字节/hash；正文可滚到底 | [1440 完整预览](raw/final-representatives/1440-light-confirmation.png) · [登记机器段末尾](raw/final-representatives/1440-light-register.png) |
| 390 全宽抽屉与完整预览，亮/暗 | [390 亮](raw/final-representatives/390-light-confirmation.png) · [390 暗](raw/final-representatives/390-dark-confirmation.png) |
| 实际撤权、历史遮蔽、本地冻结/云端取消待核分开 | [1440 撤权与失败状态](raw/final-representatives/1440-light-masked.png) · [390 暗历史详情](raw/final-representatives/390-dark-masked-detail.png) |
| 绑定/全局连接变化使打开中的草稿退役，无旧内容提示 | [全局断开后 390](raw/final-binding-sdk-v5/global-invalidated-draft-390.png) · [跨客户端重绑](raw/final-binding-first-open/open-across-other-client-bind.png) |
| 原用户原话保留，Host 自动通知与旧工具内容按当前权限遮蔽 | [实际聊天读回](raw/final-api-dom-readback-v2/real-human-kept-host-auto-masked.png) |

完整三宽亮暗图片在 `raw/final-representatives`。授权/Task/抽屉图的实例身份在 `runtime.json`；遮蔽图使用另一个全合成 fixture 实例，身份在 `masked-runtime.json`，两者 commit/tree/clean 构建完全相同。已关闭全部验证 Host/Browser，图片不是当前在线服务承诺。

此代表图的 3931 B 是一次独立草稿预览，各视口重新预览的 UUID/期限/hash不同。实际 SDK 成功发布使用另一个 3851 B 冻结正文，DOM=冻结=Transport 的 SHA256 为 `9f1f85f80c164c1fcce7a0607326034cd8e176b91fa55f47e0002ede6db3ea77`，证据在 `raw/final-binding-sdk-v5/byte-context-observations.json`。两者不混用 hash。

用户对该最终候选的真实截图确认尚待执行；这些文件路径和独立复核不替代用户确认。PR/head CI/main CI/合并也尚未执行；workflow_dispatch 完整检查另行核定。

已知可见差异，需随图明确确认：冻结Demo把“查看外派确认”设为紫色主按钮、内部完成次按钮；实际Task图沿原产品把内部完成设主按钮、外派确认次按钮。两条动作及抽屉底部确认仍可用。这不是完全视觉一致PASS，也没有已有用户接受记录；详见matrix的AC13与差异行。workflow_dispatch完整检查现已通过，仍不替代此用户确认或实际PR/main CI。
