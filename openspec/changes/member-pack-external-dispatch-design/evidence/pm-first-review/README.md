# Issue #170 首次设计复核证据归档

固定候选 fd3ea1d017c2beaa8685345586838ebce1062460；原基线52024598549d400f12a2d693ab17897dd76f7edb；另核current-main c6372fcf1ea80d151ec98c5cd17cb216de7d3f92。本目录仅附加证据，未修改候选原有24文件或任何产品源码/测试/冻结件。

- `independent/report.md`：非作者完整复核结论REQUEST_CHANGES，F1/P1、F2–F4/P2。`matrix.md`、`commands.md`为逐项矩阵与原始成功/失败索引。
- `pm/pm-r1.md`：PM首审裁定原件（实际GitHub退回由PM随后操作）。PM原脚本、JSON、日志、exit及7张原图在同层，均未改字节。
- `copy-manifest.json`：每个原件绝对路径→本目录相对路径、bytes/SHA256及复制时逐字节一致核验。
- `independent/evidence-manifest.json`：原候选24文件及独立原输出身份；独立原件中绝对路径保留原意，未为归档改写报告或脚本。

复现时先按固定SHA重新建立隔离git archive及官方锁依赖，将 `independent/repro/review-probes.ts` 放current-main根，其余两个反例放原 `openspec/changes/member-pack-external-dispatch-design/counterexamples/` 相对层级。浏览器脚本的源/输出绝对路径保留，需在同布局运行或在自有副本显式调整根目录；调整属于新的执行版本，不能覆盖本归档原件。原静态服务只回环127.0.0.1:8874，实际截图为合成Demo，绝非产品截图。

`commands.md`记载的初版错误导航截图原件仍保留在现场；PM另逐字节补存于 `independent/first-pass-misnavigation/`，并纳入copy-manifest。它们不用于最终三视图覆盖，不能把错误hash导航当已读compare/setup。本目录同时保留相应失败/运行日志。全源码、node_modules、Host合成数据及PM进度checkpoint不归档。所有账号/Provider值均为合成测试值；没有真实账号/模型/业务/设备外发、产品放权、PR或合并。

本归档由独立复核者准备并只暂存；提交/推送/Issue R1由PM在复读后执行。不得把本归档或合成验证当作用户D01–D07确认或正式实施授权。
