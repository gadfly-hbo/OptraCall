# 执行记录

可重放命令、cwd、环境、UTC、退出码和原stdout/stderr文件均逐条保存在 `commands.jsonl`。环境为Linux、Node25.9.0、npm11.12.1；PATH前置 `/workspace/scratch/visual-ci-toolchain/bin`，缓存/TMPDIR/PI资源全部指向本复核目录。

| 命令名 | 命令概要 | 退出码 |
| --- | --- | --- |
| candidate-state | git固定HEAD/完整diff/工作树/格式及Node/npm版本 | 0 |
| independent-verification | python verify.py：锁递归差异、最新规范字节、18项原证据hash、9包官方归档/安装逐文件 | 0 |
| current-audit | npm audit --json --audit-level=high --registry=https://registry.npmjs.org | 0 |
| baseline-audit | 相同audit，在git show精确导出的原package文件副本 | 1（预期high RED） |
| pi-mcp-protocol | node --test 原tests/local-asset-mcp.test.ts | 0，16/16 |
| pi-mcp-runtime | node --test --test-name-pattern='ordinary unmanaged task routes read_semantic_context find/read/trace' 原runtime test | 0，1/1 |
| ws-independent | node ws-independent.mjs | 0 |
| installed-resolution | 首次探针误假定OpenAI是dependencies | 1（复核工具错误，原输出保留） |
| installed-resolution-corrected | node resolution.mjs：遍历dependency及peer，实际父路径resolve | 0 |
| final-readonly-state | git HEAD/main/status/diff-check/ls-remote origin main | 0 |

准备阶段只读：读取根AGENTS、完整工程规范/统一接入、维护导航及有关原结果、Issue177正文/最新领取、spec/result、作者raw-index和实际日志、CI工作流、原Pi/MCP测试和相关公开接缝。GitHub只读工具：fetch_issue(repository_full_name,177)、fetch_issue_comments(repo_full_name,177)、fetch_file(AGENTS.md、docs/engineering-workflow.md、docs/agent-session-integration.md,ref=main)。原始成功返回保存raw/issue177*.json与latest-*.json。首次评论读取参数名校验失败，无GitHub写入，改为schema要求的repo_full_name后成功。

`verify.py` 直接HTTPS读取每个精确registry版本及其官方tarball，校验SHA512后在内存读取tar成员，保存元数据、归档hash与gzip文件hash表；未安装/改动任何包。其输出中3250为9包自己的发行文件总数（Pi/MCP3231、ws19），排除嵌套node_modules；不是作者3698安装树统计。

运行测试的cwd为本目录runtime-root，只读链接原src/scripts/skills/package及已验证安装；所有fixture写入该根.local、TMPDIR或私有资源目录。没有在原候选运行会生成构建产物的命令，也没有重复全量check。作者build身份c6372fc+local-changes保留原文，对应提交前同一锁叶子变更；本报告固定的实际独立运行身份为2493cbbc。

后处理：JSONDecoder读取audit原JSON并断言两个moderate对象逐字段不变，写raw/audit-comparison.json；manifest生成脚本记录基准/完整变更文件/原证据/交付物摘要，不将未发生的CI填PASS。
