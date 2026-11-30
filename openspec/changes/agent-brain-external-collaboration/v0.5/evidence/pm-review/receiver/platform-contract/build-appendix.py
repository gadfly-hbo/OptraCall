import json,pathlib,hashlib,datetime,csv,subprocess
R=pathlib.Path('/workspace/OptraCall/.local/issue155-v05-review-3459/receiver/platform-contract'); C=pathlib.Path('/workspace/OptraCall-review-155-v05'); SHA='1a3b6a7a9151343200f3566ac24ea5db29f7319e'; base='https://github.com/github/github-mcp-server/blob/'+SHA+'/'
src=lambda f,line:base+f+'#L'+str(line)
docs={
 'jobs':'https://docs.github.com/en/rest/actions/workflow-jobs?apiVersion=2026-03-10',
 'runs':'https://docs.github.com/en/rest/actions/workflow-runs?apiVersion=2026-03-10',
 'logs':'https://docs.github.com/en/actions/how-tos/monitor-workflows/use-workflow-run-logs',
 'signature':'https://docs.github.com/en/authentication/managing-commit-signature-verification/about-commit-signature-verification#signature-verification-for-bots',
 'gitCommit':'https://docs.github.com/en/rest/git/commits?apiVersion=2026-03-10',
 'repoCommit':'https://docs.github.com/en/rest/commits/commits?apiVersion=2026-03-10#get-a-commit',
 'token':'https://docs.github.com/en/actions/concepts/security/github_token',
 'contexts':'https://docs.github.com/en/actions/reference/workflows-and-actions/contexts',
 'rerun':'https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs',
 'trees':'https://docs.github.com/en/rest/git/trees?apiVersion=2026-03-10',
 'refs':'https://docs.github.com/en/rest/git/refs?apiVersion=2026-03-10'}
cap=[]
def add(id,question,fact,current,conclusion,sources):cap.append(dict(id=id,question=question,officialFact=fact,candidate3459=current,conclusion=conclusion,sources=sources))
add('PC01','工具名称和合并 aliases','实际注册 actions_list、actions_get、actions_run_trigger、get_job_logs。旧list_workflow_jobs/get_workflow_run等名称只由服务配置别名解析为新工具，不会把新版目录恢复成旧schema。','REMOTE_SERVICE_TOOL_POLICY按准确name白名单，仅列旧Actions名称/get_job_logs；actions_list/actions_get被catalogServiceTools过滤。HostReadRequest/dispatchHostRead仅五个工具，未含jobs/logs。','现有候选不具备该Host-only证明读取；修正范围是原连接层准确工具/方法映射和窄读能力，不是新Runtime或证明服务。',[src('pkg/github/tools.go',354),src('pkg/github/deprecated_tool_aliases.go',12),src('docs/tool-renaming.md',12),'source-seams.txt'])
add('PC02','按run/attempt定位job','actions_list(method=list_workflow_jobs,resource_id=runId字符串,workflow_jobs_filter.filter=all,page,perPage)逐页取所有attempt的jobs。官方投影保留job.id/run_id/run_attempt/head_sha/name/status/steps/起止时间/total_count。REST还另有attempt_number专用端点，但此MCP方法未暴露该入参。','原连接层只识别旧list_workflow_jobs工具名且HostRead不支持；不能直接用REST扁平形状冒充官方MCP。','可通过all+有界分页后按job.run_attempt筛准确attempt；不得用latest充当旧attempt，也不得缺run_attempt时猜1。',[src('pkg/github/actions.go',232),src('pkg/github/actions.go',782),src('pkg/github/minimal_types.go',387),docs['jobs']])
add('PC03','job日志输入和归属','get_job_logs单job模式使用job_id、failed_only=false、return_content=true、tail_lines；run_id在单job模式不被用于交叉归属验证。返回job_id/logs_content/original_length，不含run/attempt。','get_job_logs虽然在远端工具白名单，未在HostRead窄入口；当前receiver proof没有读取日志。','必须先从受审run的准确attempt取得job metadata，必要时actions_get(method=get_workflow_job,resource_id=jobId)，匹配job.run_id/attempt/head_sha；再以同jobId读日志。不能信请求里同时带了run_id就已有绑定。',[src('pkg/github/actions.go',128),src('pkg/github/actions.go',571),src('pkg/github/actions.go',622),src('pkg/github/actions_types.go',432)])
add('PC04','日志能否有界和完整续页','tail_lines默认500；实际返回尾部min(tail_lines,服务contentWindowSize)，缓冲最多100000行；单行超过10MiB会截断并附TRUNCATED标记；original_length是截断前行数。工具没有offset/游标/按行区间继续读取。实现会先下载到日志末尾，http.Get没有绑定传入ctx或显式HTTP超时。','原RemoteServiceBackend有超时/取消与响应字节预算，但它限制Host请求/接收，不保证官方远端get_job_logs内部下载总字节或服务端处理随取消停止。','可有界读取返回尾部窗口；不能声明按tail_lines对上游总网络IO有界，也不能声称可分页取回被丢弃旧行。固定短marker不在窗口/被截断则unproven保旧；一次点击预算用尽停止。',[src('pkg/github/actions.go',165),src('pkg/github/actions_types.go',649),src('pkg/buffer/buffer.go',11),'source-seams.txt'])
add('PC05','失败run的已落账marker','日志读取与run/job conclusion没有success限定；官方工具按jobId读取。GitHub允许从失败run查看/下载日志。','候选proof只借用run身份，不读本次提交marker。','接受精确marker时可允许已completed但failure/cancelled等结果，前提受审handler确实在成功CAS及最终时间重核后、ACK前输出；不能单凭整个job success/failed决定每个已提交事务。无marker即未证，不由失败日志推断提交不存在。',[src('pkg/github/actions.go',113),src('pkg/github/actions.go',128),docs['logs']])
add('PC06','日志是否不可变永久账本','公开REST提供下载与删除workflow run logs；管理者可删除，日志受保留期约束，rerun产生新attempt。未发现允许一般仓库调用者把既有已完成job日志内容原位编辑的公开REST操作。','没有日志证据治理。','只能将来自准确GitHub job的既有日志视为该job执行输出；不能称永久不可删除或签名账本。缺失/过期/权限变化/截断均unproven保旧；新attempt不能改写旧commit归属。',[docs['logs'],docs['runs'],docs['rerun']])
add('PC07','能否抵抗RC09借旧run自证','run metadata和job metadata提供平台归属；固定受审handler的准确日志可携带exactCommit/stateDigest/seq/issue/work/run/attempt/code/finalizationTime。普通Actions输出仍可受攻击者影响，官方工具为一般日志加untrusted IFC完整性标签。','verifyStateProof只把state自报字段与某run相等，没有commit到本次job输出的绑定。','有条件可证明：只有固定受审workflow/代码与可信执行源、无外部代码/正文回显、准确job/attempt、严格完整marker、固定commit实际bytes digest一致、前一可信state已先核、保护及签名/写者另核均成立时，旧run日志无新commit的匹配marker，RC09攻击被拒。此为平台可行性结论，未实施或实装验收。',[src('pkg/github/actions.go',638),src('pkg/github/minimal_types.go',346),src('pkg/github/minimal_types.go',387),docs['contexts']])
add('PC08','事件SHA、workflowSHA与实际代码SHA','github.sha表示触发事件commit，github.workflow_sha表示workflow文件commit；run/job head_sha是事件/执行元数据，重跑沿原GITHUB_SHA/GITHUB_REF。固定checkout/可复用workflow可能有自己的实际代码SHA。','当前assert要求GITHUB_SHA==config.reviewedCodeSha，并把run.head_sha当reviewedCodeSha。','修正证明时须分别核事件/受审workflow源/实际handler code，不能只比较路径或把marker.code字段自报当代码来源。旧attempt不能强行要求等于run当前最新attempt，须核job自身attempt及精确日志。',[docs['contexts'],docs['rerun'],src('pkg/github/minimal_types.go',346)])
add('PC09','GITHUB_TOKEN不填author/committer是否可自动签名','官方说明GITHUB_TOKEN是GitHub App installation access token；bot签名验证的条件是请求真实认证为App/bot，且没有自定义author、committer、signature。Git commit REST支持App installation令牌并返回verification对象。','createCommit目前提交message/tree/parents，未自定义author/committer/signature，符合文档必要条件；但此复核未实际用GITHUB_TOKEN创建提交。','官方合同支持此路径，仍须读取实际response核verified=true/reason=valid及签名/payload，不能把省略字段写成已证自动签名。真实目标仓库的签名/权限/保护均NOT_RUN。',[docs['token'],docs['signature'],docs['gitCommit'],'src/host/cloud-work-receiver/github-rest.ts:273-282'])
add('PC10','签名与稳定写者的官方REST形状','GET/POST /repos/{owner}/{repo}/git/commits/{sha}的verification位于顶层；author/committer为name/email/date，没有稳定GitHub账户ID。GET /repos/{owner}/{repo}/commits/{sha}的commit.verification含verified/reason/signature/payload/verified_at，顶层author/committer是账户对象，可含id/login/type，也可能null。','readCommit只保留sha/tree/parents/message；原MCP get_commit进一步投影为MinimalCommit，保留账户id/login但省略verification/tree/parents。','签名+稳定ID可从官方REST分别核，不能靠/user、显示名或run.actor猜writer。普通原MCP get_commit目前拿不到完整签名验证对象；若产品要求消费者核签名，原连接层需可取该官方验证对象的窄读接缝。相同Actions bot签名不区分具体workflow/run，仍需PC07。',[docs['gitCommit'],docs['repoCommit'],src('pkg/github/minimal_types.go',236),src('pkg/github/minimal_types.go',280),src('pkg/github/repositories.go',126)])
add('PC11','finalization时间能否证明精确CAS时刻','Git reference REST响应只有ref/object等，无ref更新时间或事务服务器时间。commit.committer.date属于commit对象创建；verification.verified_at属于签名核验。job起止/日志时间也不是Git ref CAS服务器时间。','原反例RC03在createBlob/tree/commit await之后越界仍使用pre-CAS acceptedAt。','受审handler在成功CAS回读后做最终有效期重核并报告post-CAS时刻，可作为保守按时性上界；平台元数据不能把旧pre-CAS acceptedAt变成精确CAS时刻。marker中的finalizationTime本质仍为受审执行者陈述，须与状态字段语义明确区分。',[docs['refs'],docs['gitCommit'],docs['jobs']])
add('PC12','真实Git tree及丢ref语义','GET git/trees/:sha不带recursive只返回一层；目录是type=tree/path=子目录。recursive响应有truncated标志和条目/字节上限。创建reference是单独写入动作，不自动创建保护。','readTree未加recursive且过滤掉所有tree项，实际optracall-cloud-work/目录内Issue文件会不可见；updateRef遇404自动POST新ref。原本地Git ls-tree -r正控不覆盖REST此形状。','需要真实REST形状回归：保留并正确遍历嵌套状态树，截断拒绝；生产受保护ref丢失应待维护，不应自动创建未证明保护的新运行ref。此为新增平台源核对，未改初复核报告。',[docs['trees'],docs['refs'],'src/host/cloud-work-receiver/github-rest.ts:233-245,285-295'])
conditions=[
 '可信起点先固定仓库稳定身份、workflow路径/来源版本、受审handler实际code SHA；仅路径或机器人名不足。',
 '原连接器按准确run取metadata，以filter=all有界分页jobs，按job.run_id/run_attempt/head_sha及固定receiver job/step核归属。缺字段或预算未完成即unproven。',
 '按已核jobId调用get_job_logs(return_content=true,failed_only=false,固定tail_lines)。不由模型/评论传任意日志URL，不以failed_only聚合或latest代准确历史job。',
 '只接受完整固定版本marker，准确绑定已拉取不可变commit、原始state UTF-8字节sha256、Issue/work/seq/run/attempt/code/最终时间。严格按整行解析，禁止拿正文、quoted marker、子串或截断行代替。',
 'handler应只执行受审代码，输入不作为脚本；marker只输出固定安全元信息，日志不得回显外部正文或凭据，避免其他可控输出仿造marker。一般Actions IFC=untrusted不能自动升级为可信。',
 '写状态前先核前一可信state及历史，防非受审写入被后续正常run洗白；日志证明本次执行不自动证明读取的base可信。',
 '状态ref保护/写者限制/签名身份独立验证。GitHub签名证提交来源但不证具体workflow/run，也不证当前保护仍在；verified_at不是接受时点。',
 'marker必须在持久成功及最终时间重核后、ACK前。已completed的失败run若准确marker齐备可证明先前提交；无marker/日志丢失/截断只保留待核，不重分资格或补造通过。',
 '只核此次读到的固定snapshot；未来cloud更新不覆盖本轮版本事实。日志保留期失效只导致此证明不可得，不能宣称原合法事实被撤销或平台永久存证。']
shapes={
 'note':'以下是从固定公开源码推导的最小合成合同投影，不是任何真实账号/仓库运行响应。',
 'actionsListJobsRequest':{'name':'actions_list','arguments':{'method':'list_workflow_jobs','owner':'synthetic','repo':'receiver','resource_id':'123','workflow_jobs_filter':{'filter':'all'},'page':1,'perPage':100}},
 'modernStructuredJobs':{'method':'list_workflow_jobs','workflow_jobs':{'total_count':1,'jobs':[{'id':456,'run_id':123,'run_attempt':2,'name':'Receive work protocol comments','status':'completed','conclusion':'failure','head_sha':'c'*40}]}},
 'legacyJobsTextJson':{'jobs':{'total_count':1,'jobs':[{'id':456,'run_id':123,'run_attempt':2,'name':'Receive work protocol comments','status':'completed','head_sha':'c'*40}]}},
 'singleJobLogsRequest':{'name':'get_job_logs','arguments':{'owner':'synthetic','repo':'receiver','job_id':456,'failed_only':False,'return_content':True,'tail_lines':500}},
 'jobLogsContentVariant':{'job_id':456,'logs_content':'<timestamp> <fixed short marker>','message':'<platform success message>','original_length':250},
 'gitCommitRestProjection':{'sha':'a'*40,'author':{'name':'<API bot>','email':'<API bot email>','date':'<object creation time>'},'committer':{'name':'<API bot>','email':'<API bot email>','date':'<object creation time>'},'tree':{'sha':'b'*40},'parents':[{'sha':'d'*40}],'verification':{'verified':True,'reason':'valid','signature':'<signature>','payload':'<signed Git commit payload>','verified_at':'<verification time>'}},
 'repositoryCommitRestProjection':{'sha':'a'*40,'commit':{'verification':{'verified':True,'reason':'valid','signature':'<signature>','payload':'<signed payload>','verified_at':'<verification time>'}},'author':{'id':900,'login':'<registered bot>','type':'Bot'},'committer':{'id':900,'login':'<registered bot>','type':'Bot'}},
 'ordinaryGetCommitMcpMissingFields':['commit.verification','commit.tree','parents'],'ordinaryGetCommitDetailChoices':['none','stats','full_patch']}
report={
 'title':'Issue155 v0.5 平台契约只读补充核对','date':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'candidate':'3459f7650e98cc1336132b857416e6746d050055','originalReview':'原report.json/matrix.csv/manifest-final.json及所有原始产物冻结；本附录不改写FAIL/PASS。',
 'upstreamPinned':{'repository':'github/github-mcp-server','commit':SHA,'dateOfCommit':'2026-11-27','evidence':'mcp-server-head.json；sources.json中12个源文件本地gitBlobSha均与上游blob SHA相等'},
 'conclusion':'有条件可证明：固定受审receiver的准确job日志中短marker可把本次commit及stateDigest绑定到run/attempt，拒绝RC09借用旧run自证；无需新建证明服务。但当前3459原connector缺合并工具/Host-only日志接缝，签名验证对象未暴露，尚不能写成工程已就绪。',
 'scope':'仅公开GitHub官方文档、github/github-mcp-server固定源码与候选已有源码；没有读取真实仓库配置、账号或运行日志，没有实施代码/patch/安装。',
 'capabilityMatrix':cap,'proofConditions':conditions,
 'timeCaveat':'平台不提供精确ref CAS服务器时间；post-CAS最终重核可形成可信受审执行者的保守上界，不能与pre-CAS acceptedAt混写。',
 'signatureCaveat':'不填自定义author/committer/signature符合官方bot签名条件，但实际verified/signature/稳定ID必须从实际官方响应核；此轮真实GITHUB_TOKEN写入与签名均NOT_RUN。',
 'connectorShapeCaveat':'公开官方源码不是当前已连接部署tools/list的现场回执。支持协议2026-07-28及以上和旧/未知协议的返回包形状不同；固定Pi1.4.0实际协商版本未在本附录调用真实服务验证，不借研究要求升级官方包。',
 'notProved':['真实目标仓库日志/Actions/规则/保护/签名权限及服务端部署版本','未找到标准公开REST允许一般调用者原位编辑完成job日志，但这不构成永远不可改/不可删除的官方保证','官方MCP get_job_logs不能按offset取回被尾部窗口丢掉的marker','官方MCP get_commit在该固定版本不返回签名verification/tree/parents，不能凭本地normalizer补造','精确Git ref CAS服务器时刻；签名verified_at/commit date/job start-complete不替代此时刻'],
 'recommendedVerificationScope':['按真实官方合并工具与现代/旧协议两类输出做原connector本地HTTP契约测试，包括name过滤和method/resource_id参数。','jobs分页(all)含多attempt、旧job/newrun错配、run_id不由get_job_logs验证、job缺attempt拒绝。','短marker准确/缺失/同run不同commit/不同stateDigest/重复冲突/被引号包裹/长行截断/尾部丢失/日志404/过期/限流/取消。','CAS成功→最终时间重核→marker→ACK；ACK抛错但已completed失败job带marker仍只证明原提交，不生成第二claim。','前一state未证/被篡改时受审下一run禁止写入，防洗白；保护撤销/签名不符/错误workflow source独立拒绝。','Git tree真实目录type/非递归/recursive截断；已受保护ref丢失不自动初始化。'],
 'sources':docs,'sourceFiles':'sources.json','contractShapeFile':'contract-shapes.json'}
(R/'appendix.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));(R/'contract-shapes.json').write_text(json.dumps(shapes,ensure_ascii=False,indent=2))
with (R/'platform-matrix.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=['id','question','officialFact','candidate3459','conclusion','sources']);w.writeheader();w.writerows([{**r,'sources':' | '.join(r['sources'])} for r in cap])
freeze=json.loads((R/'original-freeze-sha256.json').read_text()); changed=[]
for name,meta in freeze['frozenArtifacts'].items():
 p=R.parent/name
 if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=meta['sha256']:changed.append(name)
current=hashlib.sha256((R.parent/'manifest-final.json').read_bytes()).hexdigest()
check={'originalArtifactCount':len(freeze['frozenArtifacts']),'changedOriginalArtifacts':changed,'originalManifestUnchanged':current==freeze['manifestSha256'],'candidateHead':subprocess.check_output(['git','rev-parse','HEAD'],cwd=C,text=True).strip(),'candidateGitStatus':subprocess.check_output(['git','status','--porcelain=v1','--untracked-files=all'],cwd=C,text=True),'publicOnly':True}
(R/'freeze-check.json').write_text(json.dumps(check,ensure_ascii=False,indent=2))
files={str(p.relative_to(R)):{'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in R.rglob('*') if p.is_file() and p.name!='appendix-manifest.json'}
(R/'appendix-manifest.json').write_text(json.dumps({'candidate':report['candidate'],'upstream':SHA,'freezeCheck':check,'artifacts':files},ensure_ascii=False,indent=2));print(json.dumps({'rows':len(cap),'files':len(files),'freezeCheck':check},ensure_ascii=False,indent=2))
