from pathlib import Path
import json,csv,hashlib,datetime
p=Path('/workspace/OptraCall/.local/issue155-v05/ui-independent'); rows=[]
def row(k,e,a,ev,status='UI准备通过',gap='仅合成原型；真实产品/服务仍待工程验收'):
 rows.append({'基准版本/条目':k,'预期':e,'实际Demo入口/代码':a,'证据':ev,'差异/限制':gap,'结论':status})
row('v0.5 spec §1/§12','新决定：云端自动接单，本地手动拉；三件待确认；v0.4保留','顶部合成/待确认标记；新STORE；只读准备','expectations-before-browser.md; input-initial-identity.json; input-final-identity.json','准备边界通过','v0.4三件摘要与前轮固定版一致；无Git/Issue/推送/产品源码/真实服务操作')
row('spec §2 Host','云端接单器仅环境治理；专业判断归原Agent','work/云端登记与本地核验分区','r01-local-accepted-cloud-delivered.png; raw/r01-results.json','设计层通过','实际Actions/Host/Pi职责与代码合规未验证')
row('spec §2 Agent/Pi/减少操作','查读可选、原Pi复用、正常默认/一次授权/按需拉取','Task internal/资产页/授权/一键pull','raw/r02-results.json six-internal-zero-work/no-gh-local-assets; r02-task-analysis-1440-light.png','设计层通过','没有实际SDK/Runtime检查；首次仓库维护明确，普通用户不填技术身份')
row('spec §3.1','六类Task内部可继续，外部无配置也不强迫外派','project→六Task→internal→四入口','raw/r02-results.json independent-task-*/draft-*/report-unknown-*/six-internal-zero-work')
row('spec §3.2','云端登记/本地拉取/原Agent判断分别推进','publish→simulate→simulate-start→pull→review/control','raw/r01-results.json cloud-claim-not-local-snapshot/cloud-register-not-local-preservation/pull-before-independent-review')
row('spec §4.1 语义/图/Skill','精确版本原文/身份/同包参考/图来源','assets→read-*→Skill reference/graph','r02-skill-identity.png; r02-skill-reference.png; r02-graph.png; raw/r02-results.json')
row('spec §4.2 故障','空、目录失败、离线、精确版缺失/撤回分开并可恢复','asset query/四种资产场景','raw/r02-results.json empty-is-success/asset-retry/mcp-retry/asset-missing-no-read/asset-revoked-no-read')
row('spec §4.2 权限/兼容','owner/run/profile/前后复核/原内部其他目标不删','Demo说明及本地失败保护','spec.md §4.2','工程待执行','真正权限负例/分页/返回前撤权/Case个人参考等原工具兼容未跑')
row('spec §5 范围字段','可改目标/片段/禁做/验收，可信账户/仓库/期限，读写分开','authorize/summary/snapshot/Issue','raw/r04-results.json snapshot-readonly/cloud-and-local-claim-b-only/zero-excerpts-no-unstated-basis; r04-b-only-zero-snapshot.png')
row('spec §5 企业','缺归属时名称关联，不填ID；取消零发单','enterprise-unlinked→associate-enterprise','raw/r02-results.json enterprise-returns-auth/enterprise-cancel-zero; r02-enterprise-name-selector.png')
row('spec §5 自动核验授权','仅拉取新交付后可独立运行，false待单次，未允许自动轮询','auth-auto=false→pull→pending→manual review；busy/pause','raw/r01-results.json auto-false-waits-*/manual-does-not-enable-auto-*; raw/r04-results.json manual-paused-stays-pending/resume-no-new-pull-or-publish')
row('spec §5 首次云端接入','GitHub连接不等于接单就绪；未就绪阻新单，内部可继续','helper-offline→settings→synthetic enable','raw/r03-results.json helper-offline-preserves-internal-and-blocks-new/synthetic-helper-enable-auth-only; r03-helper-offline.png')
row('spec §6.1 离线/唯一权威','本地关闭云端仍领取/开工/交付；恢复只旧快照','offline-cloud→toggle-local→manual pull','raw/r01-results.json offline-cloud-claim/offline-cloud-delivery-not-local/restore-no-auto-pull; r01-offline-cloud-claimed.png')
row('spec §6.1 信任/CAS/存储/ACK','受审workflow/写者/提交历史/持久条件；不能仅相信机器人','仅文档合同与合成标签','cloud-receiver-research.md; tasks E12','工程待执行','真实云端切片、权限、可信证明、并发/丢ACK/事件补扫均NOT_RUN')
row('spec §6.2 claim/start/progress','领取只待开工，开工独立回执；本地直到pull才知','simulate→pull claimed；simulate-start→pull running','raw/r01-results.json claimed-is-not-running/start-is-independent; r01-pulled-claimed.png; r01-pulled-running.png')
row('spec §6.2 协议v2/排队/重领','Issue v2；队列无有效claim；已交付不能重领','Issue machine segment；workflow-delay→resume-cloud','raw/r01-results.json issue-machine-protocol-v2/queued-not-effective-claim/queue-recovery-explicit-pull; r01-issue-v2.png')
row('spec §6.2 renew/release/question/编辑/伪造','按稳定身份/新评论/版本核；云端不答业务','文档合同，无逐动作真实协议','spec.md §6.2; cloud-receiver-research.md','待工程/未逐一UI模拟','真实账户/lease/攻击负例、评论编辑者身份与恢复不可由Demo证明')
row('spec §6.2 deliver','云端登记不等于本地字节保全','cloud delivered但local仍旧running；pull后保存','raw/r01-results.json cloud-register-not-local-preservation; r01-cloud-delivered-local-old-running.png')
row('spec §6.2/§6.4 控制确认','本地请求不等于云端确认，后续手动pull导入匹配request','cancel/accepted/supplement→controlPending→pull','raw/r01-results.json cancel-request-not-cloud-confirm/old-inflight-snapshot-not-control-ack/cancel-next-pull-confirms/manual-pull-confirms-feedback')
row('spec §6.3 无隐式读取','启动/打开/焦点/在线/计时/恢复不自动同步','reload/navigation/focus/online/toggle-local','raw/r01-results.json reload-open-focus-online-no-auto-pull/restore-no-auto-pull/network-recovery-no-auto-pull','UI准备通过','观察及Demo源码范围；不等于实际产品后台零网络验证')
row('spec §6.3 一次有界/取消/重叠','按钮同步中禁重入；取消旧响应不能覆盖新轮','pull→disabled/cancel→new pull','raw/r01-results.json single-sync-disabled/sync-cancel-preserves-old/close-during-sync-prevents-import; raw/r04-results.json new-round-keeps-current-claim/cancelled-response-cannot-revert-new')
row('spec §6.3 失败保旧/恢复','已知成功时间/版本/事件失败不丢；恢复再点击','toggle-sync-failure/recover-sync','raw/r03-results.json failure-keeps-known-time-version-events/recover-waits-for-click/explicit-retry-imports-new-claim; r03-failed-pull-keeps-known-snapshot.png','UI准备通过（补覆盖入口）','初稿只能失败于尚未拉取状态；现新增故障开关，不清已有work')
row('spec §6.3 去重/快照','单次开始固定快照；重复不核验/发单/重保存','running期间cloud变delivered；ACK/重复pull','raw/r01-results.json repeat-pull-no-review-or-publish; raw/r03-results.json control-ack-keeps-preserved-time/repeat-pull-keeps-preserved-time')
row('spec §6.3 UNKNOWN/资格变化','只读核定不重发；变号停止不改旧记录','unknown/identity scenes','raw/r01-results.json unknown-pull-no-republish/scene-identity; r01-scene-identity.png')
row('spec §6.3 字节保全','链接/hash失败不保全/不判断/不执行','link-only/bad-hash→pull→delivery','raw/r01-results.json link-only-no-preservation/bad-hash-no-model-buttons; raw/r03-results.json failed-preservation-has-no-saved-time; r03-failed-preservation-time-empty.png')
row('spec §6.3 时间分开/晚拉取','acceptedAt与本地preservedAt分别展示；晚取不改按时事实','on-time-delivery→pull pending→manual','raw/r03-results.json cloud-distinct-accepted-submitted-no-local-preserved/local-preserved-time-after-cloud-acceptance; raw/r04-results.json rendered-localized-time-values; r04-pending-reason-on-time-delivery.png','UI准备通过（UI05-TIME已修）','合成时间；真实Actions排队跨期、可信acceptedAt与小时级离线未运行')
row('spec §6.4 分层状态','published/unpulled、cloud snapshot、local saved/review、pending控制分开','workPage / collab上次取得 / project已保存','r02-unpulled-work-1440-light.png; r01-local-accepted-cloud-delivered.png; r03-task-unpulled-cloud-claim.png')
row('spec §7 独立核验/续接','pull本身不创建模型；新交付后独立原Agent、busy/paused guard','pull→review延后；auto false/manual、busy/idle、pause/resume','raw/r01-results.json pull-before-independent-review/manual-respects-busy; raw/r04-results.json manual-paused-stays-pending/resume-no-new-pull-or-publish')
row('spec §7 判断/补充','同Issue补充新revision、旧不足保留；控制未确认不本地加版本','supplement→receive-v2 guard→cloud r2→manual pull','raw/r03-results.json no-local-revision-increment-before-ack/cloud-supplement-one-increment/supplement-r2-same-work-preserves-history')
row('spec §7/§8 准确待处理原因','未授权/忙/暂停/已到期按时交付原因真实','pendingReason用于工作说明/交付','r04-pending-reason-normal.png; r04-pending-reason-busy.png; r04-pending-reason-paused.png; r04-pending-reason-on-time-delivery.png','UI准备通过（UI05-REASON已修）','busy原断言“原任务忙”未容纳“原任务正忙”；原图/DOM显示正确，单列验证器误报')
row('spec §8 终态/迟到/冲突','已发生保留、不盲重派；取消外部停止待核；真正迟到隔离','expired/late/conflict；cancel explicit confirmation','raw/r01-results.json scene-expired/scene-late/scene-conflict; r01-cancel-confirmed-later-pull.png','UI准备通过','真实资格收回/跨期原子性/对方进程停止未证明')
row('spec §8 兼容/回退/旧远端','旧资料/UNKNOWN/native不重放、不自动迁协议','文档合同，原Task草稿/报告合成保留','raw/r02-results.json; spec.md §8','兼容UI通过；工程待执行','旧远端工作模式/真实回退/配置变化/归档未逐一模拟')
row('spec §9 导航与主骨架','180侧栏/310Task右栏，同边界四入口/Case四tabs/六Task/准确返回','Task/Case/project','raw/r02-results.json case-four-tabs/case-exact-return/independent-task-*; dom/r02-task-analysis-1440-light.json')
row('spec §9 三宽亮暗/滚动','1440×1000/1024×900/390×844，窄屏单列局部表滚，无整页横溢','Task/Case/assets/setup/work/delivery','raw/r02-results.json no-overflow-*/local-table-scroll-*/unpulled-work-no-overflow-*; raw/r03-results.json times-no-page-overflow-*')
row('spec §9 授权键盘','540px/窄屏全宽；初始/Tab/ShiftTab/Escape返回','native dialog drawer','raw/r02-results.json initial-focus-*/drawer-width-*/tab-contained-*/shift-tab-wrap-*/escape-return-*')
row('spec §9 设置/演示','连接与云接单就绪分开；本地MCP自动管理；WB/远端MCP后续','setup及显著合成栏','r02-setup-1440-light.png; r03-helper-offline.png; r02-setup-390-light.png')
row('spec §10/§11/§12','新旧问题分列；所有工程门禁后续；不把静态通过当真实Actions','三件及research、准备记录','input-final-identity.json; package-metadata-identity.json','准备边界符合','PM preparation-result仅汇总/NOT_RUN声明，不改合同；本复核未独立查外部官方链接')
for i in range(1,22):row(f'spec AB{i:02}','按spec工程验收的完整可观察条件','本轮静态原型对应UI行；无产品实施/真实服务','raw/input-final-spec.md; 上述UI矩阵行','工程待执行','全部AB的实际工程结果NOT_RUN；UI准备不转写为AB PASS')
for k,st in [('P01','只核规范/输入，Git/Issue非本UI复核范围'),('P02','文档方向符合'),('P03','UI准备通过'),('P04','UI准备通过'),('P05','待用户确认'),('P06','确认后待执行；当前禁止')]:row('tasks '+k,'按本版准备清单','只读Demo准备复核','package-metadata-identity.json; raw/tasks-metadata.diff',st,'作者收尾仅勾选P03/P04，未改要求、产品、构建、配置或UI；P05/P06仍未完成')
for k in [f'E{i:02}' for i in range(1,13)]+[f'D{i:02}' for i in range(1,5)]+[f'L{i:02}' for i in range(1,5)]:row('tasks '+k,'按确认后工程/交付/后续范围执行','本轮未实施/未安装/未发布','raw/package-tasks.md','待执行/后续范围','含E12真实云端接单/CAS/证明/安装探针；无实际Actions、账号、模型或设备')
scene_results={'waiting':'发布尚未拉/手动取得等待','normal':'云登记不本地变；pull后独立核验','claimed':'领取仅待开工','offline-cloud':'本地关闭云端继续，恢复不拉','sync-failure':'失败保旧/恢复须再点','helper-offline':'新外派阻断/内部可用','workflow-delay':'claim-pending无有效领取；恢复再拉','no-github':'内部可用/外派未就绪','mcp-offline':'原内部可继续；资产恢复','asset-error':'错误非空结果，重试恢复','unknown':'手动只读核定，发布一次','duplicate':'同一有效领取，第二份拒绝','supplement':'同work/Issue r2，原不足保留','busy':'已保存pending，空闲按许可核验','link-only':'未保全无核验/读正文','bad-hash':'未保全无核验/读正文','identity':'读取错误/保旧，不切身份','expired':'云端拒绝真实过期提交','on-time-delivery':'按时接受晚拉取不改迟到；当前权限手动核验','late':'云取消后迟到另存','conflict':'同键变内容拒绝/原有效记录保持','human':'超范围阻断/未披露额外资料','enterprise-unlinked':'按已有企业名称关联/取消','asset-missing':'不返正文不改latest','asset-revoked':'不返正文/参考/不生成成功'}
for n,e in scene_results.items():row('Demo 场景 '+n,e,'顶部场景+指南正常入口','raw/r01-results.json; raw/r02-results.json; raw/r03-results.json; raw/r04-results.json','UI准备通过','仅所测合成状态；无真实协议/权限/模型/后台证明')
with (p/'matrix.tsv').open('w') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]),delimiter='\t');w.writeheader();w.writerows(rows)
(p/'matrix.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
viewed='''initial-home-1440-light
r01-cloud-claim-local-unpulled
r01-pulled-claimed
r01-cloud-delivered-local-old-running
r01-local-accepted-cloud-delivered
r01-ontime-late-pull-pending
r01-cancel-old-snapshot-not-ack
r01-cancel-confirmed-later-pull
r01-offline-cloud-claimed
r02-unpulled-work-1440-light
r02-claimed-work-1440-dark
r02-pending-work-1024-light
r02-pending-work-1024-dark
r02-pending-work-390-light
r02-pending-work-390-dark
r02-auth-bottom-390-light
r02-auth-bottom-390-dark
r02-auth-top-1440-light
r02-auth-bottom-1440-dark
r02-auth-top-1024-light
r02-auth-bottom-1024-dark
r03-ontime-delivery-times-1440-light
r03-failed-preservation-time-empty
r03-failed-pull-keeps-known-snapshot
r03-delivery-times-1440-dark
r03-delivery-times-1024-light
r03-delivery-times-1024-dark
r03-delivery-times-390-light
r03-delivery-times-390-dark
r04-pending-reason-busy
r04-pending-reason-on-time-delivery
r04-pending-reason-normal
r04-pending-reason-paused
r02-task-analysis-1440-light
r02-task-analysis-1024-dark
r02-task-analysis-390-light
r02-case-projects-390-dark
r02-setup-1440-light
r02-setup-1024-dark
r02-setup-390-light
r03-helper-offline
r02-skill-reference'''.splitlines();(p/'viewed-images.json').write_text(json.dumps({'method':'Actual functions.view_image output inspected by independent reviewer','images':['screenshots/'+s+'.png' for s in viewed]},ensure_ascii=False,indent=2))
summary={}
for n in ['r01','r02','r03','r04']:
 a=json.loads((p/'raw'/(n+'-results.json')).read_text());summary[n]={'checks':len(a),'false_ids':[x['id'] for x in a if not x['ok']]}
(p/'raw/run-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
(p/'finding-history.json').write_text(json.dumps([
 {'id':'UI05-TIME','before':'FAIL: cloud/local time fields missing in r01; state.delivery only submittedAt.','evidence':'dom/r01-ontime-late-pull-pending.state.json; screenshots/r01-ontime-late-pull-pending.png','after':'PASS: cloud acceptedAt vs local preservedAt visible; ACK/repeat preserves first saved time.','retest':'raw/r03-results.json; raw/r04-results.json rendered-localized-time-values; screenshots/r04-pending-reason-on-time-delivery.png'},
 {'id':'UI05-REASON','before':'FAIL: pending caused by auto permission/expiry still said busy or paused.','evidence':'screenshots/r03-ontime-delivery-times-1440-light.png; corresponding DOM/state','after':'PASS: four real reasons now separate; screenshots individually viewed.','retest':'screenshots/r04-pending-reason-{normal,busy,paused,on-time-delivery}.png; raw/r04-results.json'},
 {'id':'COVERAGE-SYNC-FAIL','before':'Preparation gap: initial sync-failure resets work before first successful timestamp.','after':'Author added demo failure toggle without resetting work; known time/version/events preserved and explicit retry tested.','retest':'raw/r03-results.json failure-keeps-known-time-version-events/recover-waits-for-click/explicit-retry-imports-new-claim'}
],ensure_ascii=False,indent=2))
(p/'corrected-validator-findings.json').write_text(json.dumps([
 {'raw':'r01 queued-and-helper=false','classification':'Validator strict selector matched main plus hidden old dialog internal button.','resolution':'r03 scopes main; helper offline block/internal recovery assertions passed.'},
 {'raw':'r03 visible-accepted-local-preserved-times=false','classification':'Validator demanded raw ISO strings from localized visible date fields.','resolution':'r04 rendered-localized-time-values computes browser-localized expected dates and passed; original TIME finding remains separate.'},
 {'raw':'r04 pending-reason-busy=false','classification':'Validator literal expected 原任务忙 and did not allow 原任务正忙.','resolution':'Directly viewed r04-pending-reason-busy.png and DOM/state: scene busy, pending, visible 原任务正忙; semantic UI result PASS. No source change.'}
],ensure_ascii=False,indent=2))
print(json.dumps({'matrix_rows':len(rows),'screenshots':len(list((p/'screenshots').glob('*.png'))),'viewed':len(viewed),'runs':summary},ensure_ascii=False,indent=2))
