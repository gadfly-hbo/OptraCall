from pathlib import Path
import json, shutil, hashlib, subprocess

workspace = Path('/workspace/OptraCall-181-final-receipts')
source = Path('/workspace/ui181-delivery')
meta = json.loads((source/'final-meta.json').read_text())
assert all(meta[k]['conclusion'] == 'success' for k in ['prRun','mainRun'])
assert meta['prRun']['head_sha'] == meta['prHead']
assert meta['prRun']['event'] == 'pull_request'
assert meta['mainRun']['event'] == 'push'
assert meta['mainRun']['head_sha'] == meta['mergedMain']
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=workspace,text=True).strip() == meta['mergedMain']
folder = workspace/'openspec/changes/workspace-ui-consistency/delivery'
folder.mkdir(parents=True,exist_ok=True)
for name in ['pr-ci.log','main-ci.log','final-meta.json','user-approval.json','independent-approval-review.md','independent-n-review.md','independent-pr-ci-review.md','observer-cli401.log','archive-final.py']:
    shutil.copy2(source/name,folder/name)
(folder/'.gitattributes').write_text('# Preserve original CI log bytes and whitespace only in this record directory.\n*.log -text -whitespace\n')
record = f'''# Issue181 最终工程交付回执

用户确认、PR及两类CI均已完成。本文件为后续纯记录收口；产品固定受验C3 `6670ed4537af3b37f0e5849921e1e64a3249748c`，原完整交接Q `78323d2430c1a50f0cc3d6ca67005136a87759d2`，实际交付head `{meta['prHead']}`，实际squash main `{meta['mergedMain']}`。main完整tree与实际PR head一致；后续仅测试合同维护与工程记录，产品呈现与C3相同。原C3截图/独立UI与四原则结论通过已记录的纯记录适用性核定沿用，不冒称设备运行或重新拍摄main。

- 用户在本会话回复“确认”，针对已展示的C3真实产品截图及继续PR/全量CI/squash；[原确认记录](https://github.com/gadfly-hbo/OptraCall/issues/181#issuecomment-7348142661)与原文[快照](user-approval.json)。[独立对应关系核定](independent-approval-review.md)保留当时CI仍pending的原结论。
- [PR182](https://github.com/gadfly-hbo/OptraCall/pull/182) 实际head `{meta['prHead']}` 通过全量[Check]({meta['prRun']['html_url']})；{meta['prSummary']}，原[日志](pr-ci.log)。实际head、full范围、构建身份及审计分别核对。
- squash main `{meta['mergedMain']}` 的push全量[Check]({meta['mainRun']['html_url']})通过；{meta['mainSummary']}，原[日志](main-ci.log)。
- main远端工作流、工程规范、受影响CSS及结果/证据blob已读回匹配；本地main只作无占用、祖先成立的安全快进，原工作树/WIP保留。

原UI01–05的逐项验收见[结果矩阵](../result.md)和[独立160行矩阵](../evidence/independent/route-matrix.csv)。UI06最终链路为：基线实际RED、92既有定向检查、clean C3构建/实际HTTP、作者108场景/18草稿、非作者160场景/40既有检查、Q685原始载荷逐Gitblob核定、用户当前候选截图确认、首次CI旧180断言失败的原件保留与按既定252合同维护后的独立核定、PR实际head全量Check、获授权squash、main push全量Check，均已按实际身份完成。不同来源可能重叠的测试数量不相加。

措辞更正：N的ci-followup/result.md末段“产品与所有构建输入未变”过宽。准确结论是产品运行源码、生产bundle入口、依赖及构建/CI配置未变，测试作为tsc校验输入已经更新，须由N新实际head的全量CI重新验证；本次已满足。C3截图确认仅按相同产品呈现输入沿用，不拿C3原构建替代N实际构建。更正已在[Issue正式记录](https://github.com/gadfly-hbo/OptraCall/issues/181#issuecomment-7348970185)及[PR记录](https://github.com/gadfly-hbo/OptraCall/pull/182#issuecomment-7348973175)明确，N原文及封存保留；[独立N复核](independent-n-review.md)核定此限定可以后续纯记录澄清，无需改N产品或重拍UI。

观察工具曾因CLI短期凭据过期401退出，原[观察日志](observer-cli401.log)保留；随后用GitHub连接工具核对实际run/job，不能把观察工具exit1当作CI结果，也没有因此重跑CI。

本目录及spec/result进度更新均为人读工程记录，不改任何产品/测试/构建/依赖/CI配置及冻结输入。原685载荷封存、旧C1 F1/F2 FAIL、夹具/环境失败、历史NOT_RUN和相应后续核定完整保留。实际Gitblob清单见manifest.json；完整meta含run/job身份、结果和版本对应。

真实模型、外部业务账号联调、非空资产内部业务全体验、Mac mini/MacBook运行采用及部署均NOT_RUN。工程合并/结案不代表设备已更新或用户完整产品验收。需要回退呈现时应另获对应Git/设备授权；本次未改数据契约或迁移原始资料。
'''
(folder/'result.md').write_text(record)
result = workspace/'openspec/changes/workspace-ui-consistency/result.md'
result.write_text(result.read_text()+f'\n## 后续工程交付完成\n\n此前“待确认/未开PR/未合并”为Q封存时点。用户随后确认本候选，PR182及合并提交两类全量CI均已通过；main为`{meta["mergedMain"]}`。完整后续记录与原日志见[最终工程回执](delivery/result.md)。原产品范围、失败与未验证项不变。\n')
spec = workspace/'openspec/changes/workspace-ui-consistency/spec.md'
text = spec.read_text().replace('- [ ] UI06','- [x] UI06')
text = '\n'.join(('进度只更新完成状态，不改变以上验收要求。固定产品源C3 `6670ed4537af3b37f0e5849921e1e64a3249748c`；UI01–05的实现与原件见[result.md](result.md)。UI06后续用户截图确认、PR新实际head全量CI、获授权合并及main push CI现均完成，见[最终工程回执](delivery/result.md)。原Q/N时点未完记录及首轮旧180断言失败保留于对应提交，验收要求不变。' if line.startswith('进度只更新完成状态，') else line) for line in text.split('\n'))
spec.write_text(text)
items=[]
for path in sorted(folder.rglob('*')):
    if not path.is_file() or path.name=='manifest.json':continue
    raw=path.read_bytes();items.append({'path':str(path.relative_to(folder)),'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()})
manifest={'schema':1,'productSource':'6670ed4537af3b37f0e5849921e1e64a3249748c','prHead':meta['prRun']['head_sha'],'mergedMain':meta['mergedMain'],'payloadCount':len(items),'payloadBytes':sum(x['bytes']for x in items),'files':items}
(folder/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({k:manifest[k]for k in ['payloadCount','payloadBytes']}))
