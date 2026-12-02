# v0.2 Demo 阅读与生产映射

这是#170 PM接手后的**固定推荐方案**，没有七个可选但不生效的策略开关。[规格](spec.md)、[任务验收](tasks.md)。全部人物、账户、仓库和时间是合成数据；所有状态在内存，刷新重置，CSP禁止连接。不能据演示宣称产品权限门禁、真实GitHub或撤权已经落地。

## 正常路径

1. 默认亮色、资格齐备。任务对话可选“在OptraCall内完成”；外派不是强制。
2. “查看外派确认”：编辑标题、目标、范围、禁做、验收。零摘录没有勾选项。查看真实原renderer生成的**全部**出站正文、账户/仓库事实/有效期/额度、完整SHA256与UTF-8字节数。任何必填项为空，或正文含不能通过原register解析的机器段，不能确认。
3. 检查自由文本敏感信息提醒和有限自动cancel收尾授权。“取消”或“改为内部完成”不登记；重新打开保留同轮草稿。Escape关闭并返回触发按钮，背景inert、焦点在抽屉内。
4. 确认后只冻结，不等于已发布。顶部“模拟原Agent发布”用于区分确认与实际Agent行动，**不是产品额外用户审批**。
5. 模拟云端交付，本地不自动刷新。一键拉取后才出现可核验交付。模拟Agent接受或需补充，会显示原固定control；本地reason不出站，明确“保存本地review＋固定评论”是写操作。

## 拒绝、失败及恢复

- 模拟场景逐一检查：缺企业资格、有明细权、历史权限未知、仓库unknown/变为public、过期、撤回、原连接不可用、建设owner。建设owner只说明沿原合同，不能从本Demo窄入口操作。
- 在确认后切换仓库变化/unknown：旧授权发布被拒，原字节不静默更新。回到资格齐备可重新起草确认；旧work不自动复活。
- “历史工单”读取旧记录返回拒绝；读取本次新work需当前epoch一致。撤回后已显示工具结果被清除，正文不再展开；再次授予资格也不能读回旧work，撤权前旧草稿退役保留、重开不自动加载。
- 在线撤回：先本地冻结，再模拟一次cancel；一键拉取区分云端ACK和外部进程UNKNOWN。不会获取新交付或恢复原Agent。
- 离线撤回：先显示连接不可用，不生成已发送事实；模拟恢复**原连接**后，显式处理取消。不会恢复资料权或换账户代发。
- 顶部“模拟出站结果”是演示传输故障注入，不是权限设置。取消结果UNKNOWN时重试禁用，手动核对仍保留UNKNOWN；确定未提交时允许显式重试。发布UNKNOWN不能重发，可模拟一键拉取找到原发布回执；若已撤权，也只能审计原operation/回执，核到锚点才发送有限cancel，不读正文或续接。重复撤权不重置UNKNOWN或重发取消。
- 更细的403、并发撤权、进程重启、真实SDK上下文隔离、分页与持久化原件保全，由实施AC验收；内存Demo不证明它们。

## DOM/CSS与生产接线

| 演示部分 | 冻结的产品预期 | 实施入口 |
| --- | --- | --- |
| `.grid`、`.tabs`、外部协作卡片 | 原任务四页签，主内容与状态右栏，准确资格、内部完成入口，状态不混为“已完成” | `src/host/ui/external-dispatch-client.ts`、`external-dispatch.css`及原任务页面 |
| `#drawer`、`.dhead/.dbody/.dfoot` | 540px右抽屉、滚动正文、固定操作，窄屏全宽；完整字段/正文、取消零登记、焦点管理 | 原外派授权UI及Host授权/Publisher |
| 企业项目资格评审页 | 在**原企业资源授权入口**增加外派资格，不另建权限页面或Store，普通用户不能自授 | `member-pack-client.ts`、`member-pack-host.ts`、原grantAuthority |
| 历史工单评审页 | 旧台账/对话/报告/外部卡片均应用当前资格DTO，来源未知遮蔽、原件保留 | 原工作台账、外派读取API/Agent port、会话恢复 |
| 方案取舍与顶部模拟栏 | 仅评审工具，不进入生产导航或业务必填步骤 | 不搬进产品 |
| 180px演示导航、58px顶栏 | 示意现有紫灰亮暗主题与布局，**评审导航项目不替换真实产品全局导航** | 沿原应用壳与实际项目/任务名 |

1440×1000、1024×900、390×844均验亮暗；窄屏右栏下移，抽屉全宽，表格在自身容器滚动。新权限条目嵌入既有授权UI；实施前须读实际冻结Demo并做生产映射，PR前另展示实际产品截图。

## 生成与验证

`demo-src/templates.ts`直接导入main的`renderExternalWorkIssue`、`renderExternalWorkControl`与v2解析器。`build.mjs`把其打包入单文件HTML；浏览器仅有设计构建用SHA256/Buffer.byteLength兼容层，Node比较使用真正`node:crypto`和原产品源码。不是SDK替换、业务实现或新Runtime。

在既有Node25/esbuild/Chromium/Playwright环境：

```sh
node openspec/changes/member-pack-external-dispatch-design/v0.2/demo-src/build.mjs
node openspec/changes/member-pack-external-dispatch-design/v0.2/evidence/verify-demo.mjs
```

脚本使用临时loopback端口离线查看，生成[验证结果](evidence/demo-verification.json)、[原renderer来源摘要](evidence/renderer-source-map.json)与[三宽亮暗原图](evidence/screenshots/)。构建路径依赖现有环境，换环境按正式依赖解析，不复制工具目录到产品。
