# 原失败和采样界限

- 初次独立HTTP身份核对使用旧52603时，index引用main-CUW36KER.css，而final dist已换main-ZWV7KT4N.css；读盘遇ENOENT。该工具输出在复核会话，explore-home.png保留为旧采样，排除最终证据。本次不把运行中替换dist要求扩大为产品热更新需求。随后改52604不可变副本，HTTP逐字节身份通过。
- review-run.log/v2/v3/v4/v5保留复核脚本定位/状态等待错误。第一次误用“收起侧栏”点击被drawer遮罩挡住的顶栏，应点实际“关闭侧栏”；其后刷新/resize组合后续scope导航定位等待失败。未据此宣称产品回归；最终review.mjs仅处理稳定的主题/视口/drawer矩阵，scope用独立desktop context另跑baseline-and-scope.mjs成功，手机导航mobile.mjs成功。
- interactions初次等待“banner不存在”过早，把loading截图当recovered；实际看图发现后修复夹具，等待“工作台首页”region再采样，最终interactions-run-v2.log退出0，recovered原图显示完整正常首页。未修改产品恢复逻辑。
- 一次临时mobile脚本用不存在的.foundation-overview locator等待错误；改读真实“基础建设总览”region，保存mobile.mjs后成功。原工具会话保留，未作为产品FAIL。
- 作者夹具缺ui-root/client_rejected、占用dataRoot/project_store_locked、草稿水合前采样、旧52603缓存asset等已在结果记录保留。复核未以作者后来通过覆盖原失败。
