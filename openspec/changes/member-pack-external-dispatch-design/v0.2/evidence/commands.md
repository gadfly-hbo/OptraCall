# 作者设计验证命令与范围

首轮工作树 `/workspace/OptraCall-170-pm-design`；修正工作树 `/workspace/OptraCall-170-pm-design-r2`；Node25.9.0，已安装esbuild/Chromium/Playwright。只用合成数据、临时loopback入口，无真实账号或模型调用。

```sh
export PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH
node openspec/changes/member-pack-external-dispatch-design/v0.2/demo-src/build.mjs
node --check openspec/changes/member-pack-external-dispatch-design/v0.2/demo-src/app.js
node openspec/changes/member-pack-external-dispatch-design/v0.2/evidence/verify-demo.mjs
git diff --exit-code origin/main -- src tests extensions package.json package-lock.json .github docs/agent-session-integration.md openspec/changes/agent-brain-external-collaboration/v0.5
```

最终浏览器结果：13组PASS、30项布局、0 pageErrors/外呼；结果JSON、12张原图见同目录。首次非法换行夹具/异步焦点/文案断言FAIL保留，原因见result，不当产品RED。全量产品回归与CI未执行：本阶段仅设计、未开PR/未合并。原v0.1 24文件通过逐文件git blob读取比较保留，摘要见design-manifest.json。
