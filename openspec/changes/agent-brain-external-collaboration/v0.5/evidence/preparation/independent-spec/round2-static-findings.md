# 第二轮静态缺口保全

初见受影响Demo输入SHA-256：`5c7811af42fb55f873a440c9439c06f62508571cd2814fde8ec8bb8d1d266408`。本文件保留修正前发现，不把后补结果说成原先通过。

- F04：spec已定义`optracall-work/v2`，当时Demo `issuePreview()`仍为v1，机器段与新合同不一致。作者随后改为v2，最终静态重核一致。
- F05：当时`workflow-delay`分支仅写日志返回，没有把云端状态置`claim-pending`；`resume-cloud`只处理该状态，因此排队恢复路径不闭合。作者随后补入该状态，恢复时先waiting再走claim准入，且本地须显式拉取后才更新。最终静态已重核，未由本复核执行浏览器验证。

最终输入身份与结论见final-input-manifest.json/final-report.md；真实队列/停用/补扫和恢复仍待E12工程实测。
