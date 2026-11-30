# 任务市场 v0.5 接单器接入说明

这是实现接入说明，不更改用户确认的 spec／任务清单／Demo。当前工程环境只使用合成账号、模型和资料；没有在真实仓库安装接单器、创建状态分支、变更权限或配置凭据。这些真实安装和联调仍为 NOT_RUN，不能据本说明宣称某个仓库已经就绪。

## 维护者的一次性设置

1. 在目标仓库安装本变更受审的 `.github/workflows/optracall-work-receiver.yml` 及其固定源提交。仓库变量 `OPTRACALL_RECEIVER_CODE_SHA` 指向已复核的完整源码提交 C；实际运行工作流 W 的字节必须与 C 中相同路径完全一致。C 由变量指定，源码文件不嵌入自己的 SHA。
2. 显式创建专用状态分支 `optracall-work-state`，登记空树 genesis 提交 G。正常运行不会自动新建或重建缺失的 ref，也不会 force 更新。可信写者提交的签名及实际作者须满足校验。不要把普通用户、管理员、团队或 GitHub 签名服务账号加入业务写者白名单。
3. 证明分支不能删除、不能强推且只能由登记写者快进更新，同时允许接单器直接写入。锁定分支、必须 PR／检查才能更新等不兼容策略会阻断就绪，不会先显示就绪再依赖写失败。
4. 组织仓库可使用受支持的 classic 保护：禁止删除／强推、管理员也受约束，精确限制可信用户／App，无未知团队。个人仓库不假定支持组织专属的 push restrictions；使用有效仓库 ruleset 的 App 独占更新规则，及**另一条无 bypass 的删除／非快进禁止规则**。App 在更新规则中获准 bypass，不得同时 bypass 删除与强推限制。完整规则含 `bypass_actors` 必须可读取；缺字段不等于无 bypass。继承组织或未知规则不能可靠证明时保持未就绪。
5. 默认 `GITHUB_TOKEN` 只提供工作流列明的 contents:write、issues:write、actions:read。若使用专用 GitHub App，设置 `OPTRACALL_RECEIVER_APP_ID`、`OPTRACALL_RECEIVER_INSTALLATION_ID`，以及 secret `OPTRACALL_RECEIVER_APP_PRIVATE_KEY`。入口按固定 App／installation／numeric repository 校验身份并即时签发短期安装令牌，权限仅 contents:write、issues:write、actions:read。私钥不写入本地配置、评论、状态或日志。真实安装令牌签发和该 App 的提交签名须另行联调。
6. 用 secret `OPTRACALL_RECEIVER_READ_TOKEN` 提供证明读取凭据；代码只将它用于 GET，不用于状态／评论写入。它必须能读取完整保护／有效 ruleset 与 bypass actors、提交签名、受审工作流原字节、run／attempt／完整 jobs 与日志。`GITHUB_TOKEN` 无法读取 classic 分支保护；仅声称 Administration:read 不能证明完整 ruleset bypass 可见。维护者按目标平台实际返回验证最小权限，产品缺证即阻断，不能扩大权限静默绕过。

配置变量 `OPTRACALL_RECEIVER_CONFIG_JSON` 与本地注册表使用同一对象；示例数字和 SHA 都必须替换为实际已核定身份，不能直接使用：

```json
{
  "repository": "owner/repository",
  "repositoryId": "123456789",
  "workflowPath": ".github/workflows/optracall-work-receiver.yml",
  "reviewedCodeSha": "cccccccccccccccccccccccccccccccccccccccc",
  "genesisCommit": "1111111111111111111111111111111111111111",
  "stateRef": "refs/heads/optracall-work-state",
  "trustedWriterIds": ["987654321"],
  "trustedAppIds": ["123456"],
  "leaseMinutes": 30,
  "maxCasAttempts": 8
}
```

`trustedWriterIds` 是实际业务作者的 GitHub 数字账号 ID；`trustedAppIds` 是 App ID，两者不可互换。GitHub 可用固定 `web-flow` 身份作为签名提交的 committer，但实际 author 仍须是登记业务写者；签名服务本身不能发布工单、领取或更新受保护状态。

## 本地正常入口与首次核定

在实际 data root 放置 `cloud-work-receivers.json`，内容为上述单对象，或 `{"schema":1,"receivers":[上述对象]}`。文件须是当前用户拥有的普通单链接文件，无组／其他用户写权限，建议 `0600`。也可用启动参数 `--cloud-receiver-config=/绝对路径/配置.json` 指定。文件仅存非秘密信任配置，不能放令牌。

本地仍使用原 GitHub 连接的账号和仓库范围。该连接除了 MCP 的 Issue 读写，还须实际能读取上述证明；Host 不暗中换用云端 App 凭据。未配置或证明读取失败时，仅阻断新的外派，内部工作与本地资产 MCP 继续可用。

维护者须以受信源在准确测试 Issue 发布 v2 register，并由真实 **issue_comment** 事件完成至少一次接单状态提交；空 G、只有 workflow_dispatch 或 HTTP 200 不算接单就绪。设置页点一次“核对接单器”读取当前受保护历史、签名、C/W、run/attempt/job 与最终标记。核对成功后才允许确认外派。启动、页面查看、焦点变化与重启不会自动查 GitHub；平时用户按需点击“拉取 GitHub 状态”。

## 故障与恢复边界

状态先 CAS 提交，再于最终期限／身份重核后在同一 run 输出精确 commit、原字节摘要、run／attempt 的封口标记，最后回复 ACK。提交后越过门闩或标记前进程终止，历史保持待核；消费者不会导入交付、触发 Agent 或从该未封口 tip 派生新状态。此时共享分支上的其他工单也可能被阻塞，须由维护者核查原始事实后安排恢复；本实现不自动重建分支、换请求号或补造成功证明。

已封口仅丢 ACK 可按同一事务补回同一回执，不再领取／交付一次。本地以整个信任域共享的持久 head 检查历史，不允许首次拉取另一工单绕过已观察的回退／分叉。取消评论只是控制意图，拉回精确对应的可信云端收据后才确认；不能据此宣称外部 Agent 进程已经停止。
