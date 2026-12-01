# 任务市场 v0.5 接单器接入说明

这是实现接入说明，不更改用户确认的 spec／任务清单／Demo。当前工程环境只使用合成账号、模型和资料；没有在真实仓库安装接单器、创建状态分支、变更权限或配置凭据。这些真实安装和联调仍为 NOT_RUN，不能据本说明宣称某个仓库已经就绪。

## 维护者的一次性设置

1. 在目标仓库安装本变更受审的 `.github/workflows/optracall-work-receiver.yml` 及其固定源提交。仓库变量 `OPTRACALL_RECEIVER_CODE_SHA` 指向已复核的完整源码提交 C；实际运行工作流 W 的字节必须与 C 中相同路径完全一致。C 由变量指定，源码文件不嵌入自己的 SHA。
2. 显式创建专用状态分支 `optracall-work-state`，登记空树 genesis 提交 G。正常运行不会自动新建或重建缺失的 ref，也不会 force 更新。可信写者提交的签名及实际作者须满足校验。不要把普通用户、管理员、团队或 GitHub 签名服务账号加入业务写者白名单。
3. 证明分支不能删除、不能强推且只能由登记写者快进更新，同时允许接单器直接写入。锁定分支、必须 PR／检查才能更新等不兼容策略会阻断就绪，不会先显示就绪再依赖写失败。
4. 组织仓库可使用受支持的 classic 保护：禁止删除／强推、管理员也受约束，精确限制可信用户／App，无未知团队。个人仓库不假定支持组织专属的 push restrictions；使用有效仓库 ruleset 的 App 独占更新规则，及**另一条无 bypass 的删除／非快进禁止规则**。App 在更新规则中获准 bypass，不得同时 bypass 删除与强推限制。完整规则含 `bypass_actors` 必须可读取；缺字段不等于无 bypass。继承组织或未知规则不能可靠证明时保持未就绪。
5. 默认 `GITHUB_TOKEN` 只提供工作流列明的 contents:write、issues:write、actions:read。若使用专用 GitHub App，设置 `OPTRACALL_RECEIVER_APP_ID`、`OPTRACALL_RECEIVER_INSTALLATION_ID`，以及 secret `OPTRACALL_RECEIVER_APP_PRIVATE_KEY`。入口按固定 App／installation／numeric repository 校验身份并即时签发短期安装令牌，权限仅 contents:write、issues:write、actions:read。私钥不写入本地配置、评论、状态或日志。真实安装令牌签发和该 App 的提交签名须另行联调。
6. 用 secret `OPTRACALL_RECEIVER_READ_TOKEN` 提供证明读取凭据；代码只将它用于 GET，不用于状态／评论写入。它必须能读取完整保护／有效 ruleset 与 bypass actors、提交签名、受审工作流原字节、run／attempt／完整 jobs 与日志。`GITHUB_TOKEN` 无法读取 classic 分支保护；仅声称 Administration:read 不能证明完整 ruleset bypass 可见。维护者按目标平台实际返回验证最小权限，产品缺证即阻断，不能扩大权限静默绕过。

### 固定 genesis 根建立与校验（维护者模板）

以下命令只供已获目标仓写入和维护授权的维护者复制、逐项替换后执行；产品不会运行它们。使用专用合成测试仓和现有受信 Git 身份，不要在业务仓试做。模板不修改权限、保护或 workflow，也不读取私钥。

```sh
# 在已获授权的干净测试仓克隆中执行；不要带任何业务文件。
TREE="$(git mktree </dev/null)"
test "$TREE" = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
G="$(printf '%s\n' 'OptraCall receiver maintainer-installed empty genesis' | git commit-tree "$TREE")"
git cat-file -p "$G"
# 显式创建一次性状态 ref；正常运行不会重建或重置它。
git push origin "$G:refs/heads/optracall-work-state"
```

`git cat-file` 必须显示该精确空树且没有 `parent` 行。登记返回的完整 `$G` 为 `genesisCommit`。随后用真实远端回读，不以本地输出代替：

```sh
REPO='owner/repository'       # 替换为测试仓
G='替换为实际完整 genesis SHA'
gh api "repos/$REPO/git/commits/$G" --jq '{sha:.sha,tree:.tree.sha,parents:[.parents[].sha]}'
test "$(gh api "repos/$REPO/git/commits/$G" --jq '.tree.sha')" = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'
test "$(gh api "repos/$REPO/git/commits/$G" --jq '.parents | length')" = '0'
```

GitHub 已观察到对这个 canonical 空树的 `GET /git/trees/...?recursive=1` 返回 404。适配器只对**该精确树 SHA**兼容此行为，并由既有验证继续要求固定 `$G`、零父和空树；其它 404、非空占位树、错误 `$G`、缺 ref 或不明响应都不是可接受的初始化。不要添加 `optracall-work-state-genesis` 等占位文件，也不要为了让核对通过而重建、强推或换根。保护规则和受信写者设置完成前保持未就绪。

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

### 维护者测试 Issue 与首次 v2 登记（模板）

维护者须以受信源在准确测试 Issue 发布 v2 register，并由真实 **issue_comment** 事件完成至少一次接单状态提交；空 G、只有 workflow_dispatch 或 HTTP 200 不算接单就绪。设置页点一次“核对云端接单器”读取当前受保护历史、签名、C/W、run/attempt/job 与最终标记。核对成功后才允许确认外派。启动、页面查看、焦点变化与重启不会自动查 GitHub；平时用户按需点击“拉取 GitHub 状态”。

先完成上面的根、配置、保护和本地注册表，再用合成内容建立独立测试 Issue。下面所有 ID、仓名和时间都必须替换；`publisherAccountId` 必须等于测试 Issue 实际 `issue.user.id`，评论账户必须在 `allowedGitHubAccounts` 内。示例不是产品授权，不包含真实业务资料。

`register.md`：

````markdown
# OptraCall 接单器维护者核定（合成）

仅验证受审接单器初始化和首次登记，不执行真实业务工作。

```optracall-work/v2
{"protocol":"optracall-work/v2","action":"register","workId":"receiver-setup-check-001","revision":1,"projectId":"maintainer-setup","taskId":"readiness-check","repository":"owner/repository","publisherAccountId":"123456789","allowedGitHubAccounts":["123456789","987654321"],"goal":"验证首次可信状态登记","scope":"仅限本合成测试 Issue","forbidden":"不读取业务资料，不修改产品或权限","criteria":"真实 issue_comment 形成可验证的首笔状态与回执","disclosures":[],"validFrom":"2026-12-01T00:00:00.000Z","validUntil":"2026-12-31T00:00:00.000Z","resourcePolicy":{"maxWorks":1,"windowHours":24}}
```
````

`claim.md`（`workId/revision` 与上面一致，`requestId` 只用于这一次合成核定）：

````markdown
```optracall-work/v2
{"protocol":"optracall-work/v2","action":"claim","workId":"receiver-setup-check-001","revision":1,"requestId":"receiver-setup-claim-001"}
```
````

```sh
REPO='owner/repository'
WORKFLOW='.github/workflows/optracall-work-receiver.yml'
ISSUE_URL="$(gh issue create --repo "$REPO" --title 'OptraCall 接单器维护者核定（合成）' --body-file register.md)"
gh issue comment "$ISSUE_URL" --repo "$REPO" --body-file claim.md
gh run list --repo "$REPO" --workflow "$WORKFLOW" --event issue_comment --limit 5
```

这只是维护者测试模板，不会由产品自动发单或评论。若测试账户/安装令牌没有 Issue 创建或评论权限，保持阻塞并记录实际阶段，不能改从普通未就绪外派工单绕过。真实运行成功后，再从产品既有设置入口选择该已登记测试仓并显式点击一次“核对云端接单器”。只有返回 ready 才说明本次产品核定通过；完整外派仍另行验收。

### C／W、签名、保护及运行证明清单

- **C／W**：C 是 `reviewedCodeSha` 的完整受审源码提交，W 是实际默认分支执行的 `workflowPath`。读取 run 的 `head_sha/path/event/run_attempt`，并逐字节比较 run 对应 W 与 C 中相同路径；只比较版本号、文件名或 HTTP 200 不够。
- **写者与签名**：`trustedWriterIds` 是实际业务作者数字 ID，`trustedAppIds` 是 App ID。读取新状态 commit 的 author/committer/verification 和父提交；机器人显示名、GitHub 签名服务身份或正文自报 writer 不能代替受信作者与有效签名。
- **保护**：专用 ref 禁止删除和非快进，只允许登记写者更新；完整读取有效 ruleset/classic protection 及 `bypass_actors`。无法读取、未知继承、额外团队/管理员 bypass、锁死写入或允许强推都保持未就绪。
- **真实 trigger 与封口**：至少一条 `issue_comment` run 的 attempt/job 日志含本受审入口生成的精确最终标记，state commit/seq/request/原状态字节/run/attempt 相互一致。只有 `workflow_dispatch`、register 文本、ACK 评论或 job 绿色不能替代该证明。

可用的只读检查入口（替换实际 ID；输出先检查再分享）：

```sh
C='替换为受审完整源码 SHA'
RUN='替换为实际 run 数字 ID'
ATTEMPT='替换为实际 attempt'
JOB='替换为实际 job 数字 ID'
STATE='替换为实际状态 commit SHA'
gh api "repos/$REPO/actions/runs/$RUN" --jq '{id,event,run_attempt,path,head_sha}'
RUN_SHA="$(gh api "repos/$REPO/actions/runs/$RUN" --jq '.head_sha')"
# 两个摘要必须一致：实际 run 的 W 与受审 C 中同路径原字节。
for REF in "$C" "$RUN_SHA"; do
  gh api "repos/$REPO/contents/$WORKFLOW?ref=$REF" --jq '.content' | openssl base64 -d | shasum -a 256
done
gh api "repos/$REPO/actions/runs/$RUN/attempts/$ATTEMPT/jobs"
gh api "repos/$REPO/commits/$STATE" --jq '{sha,author:.author.id,committer:.committer.id,parents:[.parents[].sha],verification:.commit.verification}'
gh api "repos/$REPO/branches/optracall-work-state/protection"
gh api "repos/$REPO/rules/branches/optracall-work-state"
# 诊断日志只在获准环境查看；公开粘贴前再次脱敏。
gh api "repos/$REPO/actions/jobs/$JOB/logs"
```

## 故障与恢复边界

状态先 CAS 提交，再于最终期限／身份重核后在同一 run 输出精确 commit、原字节摘要、run／attempt 的封口标记，最后回复 ACK。提交后越过门闩或标记前进程终止，历史保持待核；消费者不会导入交付、触发 Agent 或从该未封口 tip 派生新状态。此时共享分支上的其他工单也可能被阻塞，须由维护者核查原始事实后安排恢复；本实现不自动重建分支、换请求号或补造成功证明。

已封口仅丢 ACK 可按同一事务补回同一回执，不再领取／交付一次。本地以整个信任域共享的持久 head 检查历史，不允许首次拉取另一工单绕过已观察的回退／分叉。取消评论只是控制意图，拉回精确对应的可信云端收据后才确认；不能据此宣称外部 Agent 进程已经停止。

### 受控诊断与排查

Actions 日志只输出固定分类、已知 REST 阶段和数字 HTTP 状态，例如 `failed: github-object-missing stage=git.tree.read http=404`。不输出第三方 message、URL、请求头、令牌或 Issue/评论正文；错误码本身不是就绪证明。

| 日志/现象 | 含义与维护者动作 |
| --- | --- |
| `config-missing` / `config-invalid` / `token-missing` | 配置、固定信任域或令牌前置条件不完整；在授权环境修正，不读取或粘贴私钥 |
| `github-permission-denied ... http=401/403` | 按 stage 核实际读取/写入权限；不能扩大权限或把 403 当对象缺失 |
| `github-object-missing stage=git.tree.read http=404` | 非 canonical 树缺失仍拒绝；若是 canonical 空树仍出现本行，核实际受审代码版本和 G，不重建 ref |
| `github-object-missing stage=actions.run.read http=404` / `run-identity-invalid` | 核 run、attempt、workflow、C/W 和受信写者，不能把普通 run 当证明 |
| `github-payload-invalid` / `state-corrupt` / `state-parent-unproven` | 响应或历史不符合合同；保留原状态，核固定根和父链，不重置或强推 |
| `state-cas-exhausted` / `state-cas-conflict` | 条件更新持续竞争；保留 UNKNOWN，查并发与真实 tip，绝不 force |
| `finalization-*` / `proof-unconfigured` | 最终封口或证明缺失；状态待核，不发新授权、不自动重放 |
| `receiver-error` | 未识别失败的受控兜底；在原授权日志/运行上下文继续定位，不关闭脱敏 |

原真实失败 run [46563878247](https://github.com/gadfly-hbo/optracall-task-market-trial/actions/runs/46563878247) 和 [46564299034](https://github.com/gadfly-hbo/optracall-task-market-trial/actions/runs/46564299034) 保留为修前证据。修复后的合成/真实结果另列，不能改写原失败。
