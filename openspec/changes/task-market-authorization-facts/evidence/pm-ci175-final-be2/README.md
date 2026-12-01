# be2406a 独立终验证据

完整候选be2406a8a6a1806428176e8533073d43f402944d；非作者 `/root/issue167_ci_final_review`。原件位于 `/workspace/issue167-ci-final-independent`，本目录逐字复制必要报告、矩阵、命令、完整路径/blob映射、完整main文本diff、be2/592/74d差异、冻结4件、目标/边界/真SDK重放及旧74d负对照日志/exit和原synthetic native。archive-manifest记录每份原路径/bytes/SHA256；本README与manifest为归档新索引，其余保持原件bytes。

阅读report.md/matrix.md，按commands.md复现。plain source、replay和control均由git archive隔离导出；重放前必须使用新的gate根，否则现有writer/reader ready会影响调度。probes中脚本固定原隔离根路径，不在PM产品源或证据目录运行。实体依赖复制不改SDK；boundary初次目录软链接拒绝原FAIL也在本包。

包含的raw native只来自回环合成测试，位于runs/replay/original-native.jsonl及runs/control/original-native.jsonl；不包含真实或合成Host auth/settings、整个Host数据根、node_modules或全源码树。logs/replay.log及control.log是原始HTTP/runner输出，保留原响应和FAIL，不替换body。完整main二进制diff原件仍在复核根，归档采用完整文本diff（含二进制差异路径说明）及source-map全blob，避免重复搬运旧截图内容。原592的50张产品图在既有pm-r2-fixed-592包，7张确认继续有效，不重复拷贝冒充新图。

独立目标与边界复核通过；Check46689548003在本报告时仍in_progress，最终CI增量另核。本包不证明实际head全量/合并/mainCI或真实平台/模型/设备通过。PM审核后决定提交/推送；本轮复核者只stage本subtree，不commit/push或写GitHub。
