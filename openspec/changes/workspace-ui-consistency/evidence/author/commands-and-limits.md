# 作者实跑及复现说明

固定产品源 C3 `6670ed4537af3b37f0e5849921e1e64a3249748c`，原基线 `9cb05ba732b55413fbdb3fff095860de95cb93d0`。Linux、Node25.9.0/npm11.12.1、Chromium `/usr/bin/chromium`，Playwright `/opt/codex/cua_node/lib/node_modules/playwright/index.mjs`。全部隔离合成业务；用户经营截图、live数据目录、配置、认证及cookie不在本归档。

## 命令与身份

作者工作目录 `/workspace/OptraCall-ui-consistency`，工具链PATH `/workspace/scratch/visual-ci-toolchain/bin`。

1. `npm ci --ignore-scripts`：exit0，见npm-ci.log，原锁未变。
2. 正常原`npm run build`：原main9cb、初候选及C3分别构建。baseline-build.log与c3-build.log为原日志；C3构建`dirty=false`。将各版本dist只读副本分别留在baseline-r2/dist及candidate-c3/dist；归档只含build manifest，不复制bundle。C3最终HTTP逐资源字节/hash与manifest匹配，见http-build-verification.json。
3. 在初轮CSS候选（提交C1前）上执行以下既有定向检查，exit0、92 PASS /0 FAIL /0 SKIP（targeted-ui.log）。其后C2/C3仅修CSS颜色角色；JS/TS、测试、配置与锁未变，这92项用于既有业务/呈现接线回归，最终颜色正确性另由C3实跑及独立复核负责，不冒称92项是在C3重跑。

```
node --test tests/workspace-home-v5.test.ts tests/workspace-home-action-scope.test.ts tests/case-daily-current-ui.test.ts tests/daily-case-history-ui.test.ts tests/daily-case-projects-external-inset.test.ts tests/case-preparation-ui.test.ts tests/case-action-draft-recovery-ui.test.ts tests/external-dispatch-ui.test.ts tests/external-work-panel-v2-ui.test.ts
```

4. 原`createHost`隔离启动及原HTTP/API播种见host.mjs和seed-extra.mjs。后端源码与main完全相同；C3 UI仅从固定dist读取；没有静态仿制页/注入CSS/模型输出。`UI_PORT=52617 node host.mjs candidate-c3`，`node seed-extra.mjs candidate-c3`（需Node25原TS支持）。原fixture已建过时不重播种；端口及新数据目录自选，绝不删除未知锁。脚本引用本次checkout绝对路径，异机复现需只调整驱动中的源码路径及独立fixture根，不改产品文件。合成Provider localhost:1从未发起模型turn。
5. baseline-r2实际11路由读图及audit.json；`python3 assert-coherence.py baseline-r2/audit.json` FAIL（shell-red.log）。同判据初轮未提交candidate-r1/audit.json PASS（shell-green.log）。原baseline h1样本选中了隐藏h1宽0，未用于公共壳判据；后续驱动只采可见元素。
6. `node sweep.mjs candidate-c3 > c3-sweep-r2.log 2>&1`，exit0。18入口×1440/1024/390×亮暗=108场景，18次草稿保留检查（准备返回、Case页签返回、Task导航/重载各6态），无pageerror或整页横溢。事实、所有原图在candidate-c3/sweep/。截图UTC时间取原文件mtime列于manifest.json，不等同归档时间。桌面公共导航252、主起点252；手机主起点0/导航抽屉286，Escape等待原rAF完成后焦点回原按钮。系统暗色仍初始亮色，手动主题跨页保持，重载默认亮色再按需切暗。

## 原失败及处理（不覆盖、不当成产品成功）

- baseline-host.log：首次夹具误用不存在的Task draft PUT，404；failed-host-draft-route.mjs保留。改用原UI草稿路径，不是产品缺陷RED。
- first-sweep-service-interrupted.log：环境/exec服务重置后连接拒绝；candidate-fixed-resume-host.log：旧fixture锁仍在。未删锁/强接管，改用新的candidate-fresh隔离根。
- fresh-sweep.log与sweep-before-async-focus.mjs：Escape后立刻采样还在BODY。focus-rAF-diagnosis.json证明原控件用requestAnimationFrame回焦；等待原焦点完成后原判据成立，没有改产品/延长超时或放宽验收。
- c3-sweep.log与sweep-c3-wrong-back-selector.mjs：驱动猜错`.case-prepare-back`，实际原按钮为`.daily-preparation-back`。按真实DOM修驱动，保持原30秒及返回保留验收，c3-sweep-r2.log最终通过。
- 独立复核在C1发现F1准备页主按钮白字白底、F2完成/未运行任务色义塌缩；保留独立原图及报告，C2/C3修正后的实际6态重新核定。不是main旧故障，也不能以C1首轮11页公共壳PASS抹掉。

## 验证边界

仅本次公共样式及受影响交互，不声称每个业务弹窗/专业结果/外部连接全覆盖。真实模型、GitHub业务联调、MCP业务调用、Mac及双端部署均NOT_RUN；未读取用户经营数据。当前无PR/CI/main合并，无用户当前候选截图确认。独立复核另见../independent/；作者92与独立40存在可能重叠，不相加为唯一测试数。
