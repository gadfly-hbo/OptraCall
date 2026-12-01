# PR #175 首次 CI 失败诊断保全

固定失败候选 74d824716cbca5f3066a55773d825473469578ab，对照 main52024598549d400f12a2d693ab17897dd76f7edb。此目录只归档诊断和 PM 实跑，不是新的运行产品。完整结论见 report.md；它证明原保护的并发窗口及测试等待问题，不能替代 be2406a 实施后的非作者验收或实际 CI。

copy-manifest.json 的 84 份载荷逐字节复制，记录来源、字节数及 SHA256；原 manifest.json 和原报告未修改。原报告指向 candidate/baseline 的隔离源码树未整体复制，只保留该 manifest 明列的 .local 重放测试、probes 的调度补丁/脚本和必要 native/project/gate。重放须从精确 SHA 另建隔离完整树、安装原锁依赖、按脚本映射路径，不直接运行本证据目录以免覆盖原件。所有数据/Provider/密钥均为合成替身，无真实模型或业务访问；未复制 Host auth/settings、数据库或 node_modules。

先读 connector-byte-clarification.md：logs/pr175-attempt1-original.log 是初次收到的副本，735350 字节，尾部多一个 LF；原件保留。logs/pr175-attempt1-exact-connector.log 是连接器返回字符串的精确 UTF-8，735349 字节，SHA256 c241ee8e0803e1c5471b4687a81af78fcebabb1c963f48ba9ac06cc2e5c33891。前者没有丢内容，但不能声称精确连接器字节。两者和 JSON 返回原字符串都保留；不是篡改旧日志换绿。

PM 未改 74d 的单跑尝试 01–04 PASS、第05同一第三轮409 FAIL；只有05失败的原native/project由独立报告固定。pm/ 另存各次日志及 be2 实施前目标11PASS日志（当时源未提交，因此不能把运行时身份写成已提交be2）。独立报告的确定性原断言 FAIL、假设 helper 结果、baseline “恰好一次”错误脚手架 FAIL及后续纠正都各自保存，不把诊断 exit0 或绿色对照当产品全量PASS。CI 容器瞬间底码未记录，不能追认；受控真实追加/读取是匹配机制的直接证据。

本归档只保全原字节；不为末尾空行、原patch空格等格式检查修剪历史。新增索引自身单独检查。be2 相对74d只有 tests/case-project-declarations-runtime.test.ts 和结果记录，产品源/依赖/构建/配置/冻结输入不变；最终无影响映射、完整候选非作者复核、新head CI和main CI另行记录。
